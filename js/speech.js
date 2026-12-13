// The only file that talks to speech APIs:
//   speak()  — text to speech
//   listen() — speech to text
//
// In a normal browser tab it uses the Web Speech API (SpeechSynthesis and
// SpeechRecognition). Published as a Claude artifact, the page runs in a
// sandboxed frame where the browser's microphone API is blocked; there the
// platform's own "dictation" and "tts" capabilities are used instead.

import { settings } from './store.js';

const synth = globalThis.speechSynthesis ?? null;
const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

const userAgent = globalThis.navigator?.userAgent ?? '';
// Safari, and every browser on iPhone and iPad (they all use Safari's engine).
const appleWebKit = /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Edg\/|Android/.test(userAgent);
// iPhone and iPad (an iPad calls itself a Mac, but it has a touch screen).
const appleMobile = appleWebKit && (/iPhone|iPad|iPod/.test(userAgent) || (globalThis.navigator?.maxTouchPoints ?? 0) > 1);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const host = typeof globalThis.claude?.use === 'function' ? globalThis.claude : null;
let dictation = null; // host speech to text; arrives a moment after the page loads
let hostVoice = null; // host text to speech
let hostVoiceUsed = false;
let synthFailed = false;

const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

/** Run `fn` when voices or the microphone become available (or go away). */
export function onSpeechChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---- a short log, shown under Settings to find out why speech does not work ----

export const speechLog = [];
const logListeners = new Set();

function log(message) {
  const now = new Date();
  speechLog.push(`${now.toTimeString().slice(0, 8)}.${Math.floor(now.getMilliseconds() / 100)}  ${message}`);
  if (speechLog.length > 120) speechLog.shift();
  logListeners.forEach((fn) => fn());
}

export function onSpeechLog(fn) {
  logListeners.add(fn);
  return () => logListeners.delete(fn);
}

const problemListeners = new Set();

/**
 * Run `fn(code)` when the learner should be told something about the voice:
 *   'no-sound'     a word was sent to the voice but nothing seems to play
 *   'mic-closing'  the word will play in a moment, when the microphone has closed
 */
export function onSpeechProblem(fn) {
  problemListeners.add(fn);
  return () => problemListeners.delete(fn);
}

// ---- what is available ------------------------------------------------------------

export const langOf = () => (settings.accent === 'us' ? 'en-US' : 'en-GB');
export const canListen = () => (host ? !!dictation : !!Recognition);
export const canSpeak = () => !!synth || !!hostVoice;

/** Why the microphone check is missing, in words for the learner. */
export const listenHelp = () =>
  host
    ? 'The microphone check is not available in this view. Open this page in Chrome or Edge on a computer, or in the Claude desktop app.'
    : 'This browser cannot check your pronunciation. Open the app in Chrome, Edge or Safari to use the microphone.';

/** Who turns speech into text here: 'claude', 'browser' or null. */
export const listenEngine = () => (host ? (dictation ? 'claude' : null) : Recognition ? 'browser' : null);

// ---- voices -----------------------------------------------------------------

let voices = [];

function refreshVoices() {
  const next = synth ? synth.getVoices() : [];
  if (next.length === voices.length) return;
  voices = next;
  notify();
}

if (synth) {
  refreshVoices();
  if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refreshVoices);
  else synth.onvoiceschanged = refreshVoices;
  // Some browsers never fire the event, so also look again a few times.
  [250, 1000, 3000].forEach((ms) => setTimeout(refreshVoices, ms));
}

const langTag = (voice) => voice.lang.replace('_', '-').toLowerCase();

// Apple ships joke and robot voices alongside the real ones.
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|fred|grandma|grandpa|junior|kathy|ralph|reed|rocko|sandy|shelley/i;

function quality(voice) {
  let score = 0;
  if (/natural|neural|premium|enhanced|siri/i.test(voice.name)) score += 4;
  if (/google|samantha|daniel|karen|aria|jenny|libby|sonia|serena|kate|arthur|martha|ava|allison/i.test(voice.name)) score += 2;
  if (NOVELTY.test(voice.name)) score -= 6;
  if (voice.default) score += 1;
  return score;
}

/** Browser voices for the chosen accent, best first. Falls back to any English voice. */
export function voicesForAccent() {
  const lang = langOf().toLowerCase();
  let list = voices.filter((v) => langTag(v) === lang);
  if (!list.length) list = voices.filter((v) => langTag(v).startsWith('en'));
  return [...list].sort((a, b) => quality(b) - quality(a));
}

function pickVoice() {
  const list = voicesForAccent();
  const chosen = list.find((v) => v.voiceURI === settings.voice);
  if (chosen) return chosen;
  // Safari chooses a good voice for the language by itself, which is more
  // reliable there than naming one. Other browsers need to be told.
  return appleWebKit ? null : (list[0] ?? null);
}

/** True when words are read by the host's voice instead of a browser voice. */
export const usesHostVoice = () => !!hostVoice && (synthFailed || !synth || voicesForAccent().length === 0);

// ---- text to speech -----------------------------------------------------------

let current = null; // keeps the utterance alive until it has finished
let hasSpoken = false; // true once the browser has really started a word
let ticket = 0; // goes up with every word, so a word that had to wait knows it is out of date
const busy = () => !!synth && (synth.speaking || synth.pending);
const flags = () => `speaking=${synth.speaking} pending=${synth.pending} paused=${synth.paused}`;

function speakViaHost(text, slow) {
  hostVoiceUsed = true;
  Promise.resolve()
    .then(() => hostVoice.speak(text, { rate: slow ? 0.7 : 1, language: 'en' }))
    .catch(() => {});
}

/** Wait until the voice has stopped (but never longer than `max` ms). */
async function whenQuiet(max) {
  const until = Date.now() + max;
  while (busy() && Date.now() < until) await sleep(100);
}

/**
 * Say `text` with the browser's voice. `onDone` is called exactly once, when
 * the word is over — or after `limit` ms if the browser never says so.
 */
function utter(text, { slow = false, rate = slow ? 0.55 : 0.9, onDone = null, limit = 0 } = {}) {
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice ? voice.lang.replace('_', '-') : langOf();
  utterance.rate = rate;
  utterance.volume = 1;

  let started = false;
  let stopped = false;
  let told = false;
  const done = (how) => {
    if (told) return;
    told = true;
    onDone?.(how);
  };
  utterance.onstart = () => {
    started = true;
    hasSpoken = true;
    log('voice: started');
  };
  utterance.onend = () => {
    stopped = true;
    log('voice: finished');
    done('finished');
  };
  utterance.onerror = (event) => {
    stopped = true;
    log(`voice: error "${event.error}"`);
    if (event.error === 'interrupted' || event.error === 'canceled') return done('cancelled');
    if (hostVoice) {
      // The browser refused to speak: use the host's voice from now on.
      synthFailed = true;
      speakViaHost(text, slow);
      notify();
    } else {
      problemListeners.forEach((fn) => fn('no-sound'));
    }
    done('error');
  };

  const start = () => {
    if (current !== utterance) return done('replaced'); // a newer word has taken over
    if (synth.paused) synth.resume();
    log(`voice: say "${text}" with ${voice ? `${voice.name} (${utterance.lang})` : `the system voice (${utterance.lang})`} [${flags()}]`);
    synth.speak(utterance);
    setTimeout(() => {
      if (current !== utterance || started || stopped) return;
      log('voice: nothing started after 3 seconds');
      problemListeners.forEach((fn) => fn('no-sound'));
    }, 3000);
    if (limit) {
      setTimeout(() => {
        if (told) return;
        log(`voice: not finished after ${limit / 1000} s, going on without it`);
        if (current === utterance && busy()) synth.cancel();
        done('timeout');
      }, limit);
    }
  };

  ticket++;
  current = utterance;
  // Safari drops a word that is spoken right after cancel(), so cancel only
  // when something is really playing, and then wait a moment. Until the first
  // word has played we must not wait: Safari only lets a tap start the voice.
  if (busy()) {
    log(`voice: cancelling what was queued [${flags()}]`);
    synth.cancel();
    if (hasSpoken) setTimeout(start, 150);
    else start();
  } else {
    start();
  }
}

export function speak(text, { slow = false } = {}) {
  if (usesHostVoice()) {
    speakViaHost(text, slow);
    return true;
  }
  if (!synth) return false;

  // On iPhone the voice makes an open microphone session go deaf, so the
  // person at the microphone gives up and the voice waits for it to close.
  if (gentle && live) {
    const session = live;
    const mine = ++ticket;
    caller?.cancel();
    log('voice: waiting for the microphone to close');
    problemListeners.forEach((fn) => fn('mic-closing'));
    // A session that has its answer closes soon; one that heard nothing does not.
    Promise.race([session.ended, sleep(session.guesses.length ? GENTLE_VOICE_WAIT_MS : 2500)]).then(() => {
      if (mine !== ticket) return;
      if (live === session) log('voice: the microphone is still open, speaking anyway');
      utter(text, { slow });
    });
    return true;
  }
  utter(text, { slow });
  return true;
}

export function stopSpeaking() {
  ticket++;
  if (busy()) synth.cancel();
  current = null;
  if (hostVoiceUsed) {
    Promise.resolve()
      .then(() => hostVoice.stop())
      .catch(() => {});
  }
}

// ---- speech to text -------------------------------------------------------------

function fail(code) {
  return Object.assign(new Error(code), { code });
}

let active = null; // the running browser recognition, if any
let session = null; // the running host dictation, if any

/** Stop the microphone. `graceful` keeps whatever was heard so far. */
export function stopListening({ graceful = false } = {}) {
  if (gentle) {
    // The session itself is left alone: see listenGently().
    if (graceful) caller?.early();
    else caller?.cancel();
    return;
  }
  if (session) {
    session.aborted = !graceful;
    session.stop();
  }
  if (!active) return;
  try {
    if (graceful) active.stop();
    else active.abort();
  } catch {
    // already stopped
  }
}

/**
 * Listen for one short utterance.
 *
 * `onState` is told what is going on, so the screen can show it:
 *   { state: 'listening' }             the microphone is open
 *   { state: 'hearing', text: 'fish' } speech is coming in; text is the guess so far
 *
 *   { state: 'prompt' }                the word is being read out first (iPhone and iPad)
 *
 * Resolves with the recogniser's guesses, best first; rejects with an Error
 * whose `code` is 'no-speech', 'not-allowed', 'aborted', …
 * `prompt` is the word to read out before listening, where that is needed.
 * Must be called directly from a click handler.
 */
export function listen({ timeout = 7000, onState = () => {}, prompt = '' } = {}) {
  if (gentle) return listenGently(timeout, onState, prompt);
  stopListening();
  if (busy()) log(`mic: the voice was still busy, cancelling it [${flags()}]`);
  stopSpeaking();
  if (host) return dictation ? listenViaHost(timeout, onState) : Promise.reject(fail('unsupported'));
  return Recognition ? listenViaBrowser(timeout, onState) : Promise.reject(fail('unsupported'));
}

// How long the guess must stay unchanged before we take it as the answer.
// Safari often never says "final" by itself, so we do not wait for that.
const SETTLE_MS = 1100;
// How long to wait for the microphone to open (the browser may be asking for permission).
const OPEN_MS = 30000;

// Safari is unreliable when every word gets a new recogniser, so the page
// keeps one and uses it again and again.
let recognizer = null;
let lastEnd = Promise.resolve(); // settles when the running session has closed

function listenViaBrowser(timeout, onState) {
  const previous = lastEnd;
  let closed;
  lastEnd = new Promise((done) => (closed = done));

  return new Promise((resolve, reject) => {
    const rec = (recognizer ??= new Recognition());
    let guesses = [];
    let error = null;
    let open = false;
    let settle = null;
    let limit = null;

    const stop = (why) => {
      log(`mic: stopping (${why})`);
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    };

    // The clock starts when the microphone is really open, not while the
    // browser is still asking for permission.
    const opened = (how) => {
      if (open) return;
      open = true;
      log(`mic: open (${how})`);
      clearTimeout(limit);
      limit = setTimeout(() => stop('time is up'), timeout);
      onState({ state: 'listening' });
    };

    const begin = () => {
      rec.lang = langOf();
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 5;

      rec.onstart = () => opened('start');
      rec.onaudiostart = () => {
        log('mic: audiostart');
        opened('audiostart');
      };
      for (const name of ['soundstart', 'speechend', 'soundend', 'audioend', 'nomatch']) {
        rec[`on${name}`] = () => log(`mic: ${name}`);
      }
      rec.onspeechstart = () => {
        log('mic: speechstart');
        if (!guesses.length) onState({ state: 'hearing', text: '' });
      };
      rec.onresult = (event) => {
        opened('result');
        const result = event.results[event.results.length - 1];
        const texts = [];
        for (let a = 0; a < result.length; a++) {
          const text = result[a].transcript.trim();
          if (text && !texts.includes(text)) texts.push(text);
        }
        if (!texts.length) return;
        guesses = texts;
        log(`mic: heard "${texts.join('" / "')}"${result.isFinal ? ' (final)' : ''}`);
        onState({ state: 'hearing', text: texts[0] });
        clearTimeout(settle);
        if (result.isFinal) stop('final result');
        else settle = setTimeout(() => stop('the guess is stable'), SETTLE_MS);
      };
      rec.onerror = (event) => {
        error = event.error;
        log(`mic: error "${event.error}"`);
      };
      rec.onend = () => {
        clearTimeout(limit);
        clearTimeout(settle);
        if (active === rec) active = null;
        log(`mic: closed, ${guesses.length ? 'with a result' : 'nothing heard'}`);
        closed();
        if (guesses.length && error !== 'aborted') resolve(guesses);
        else reject(fail(error || 'no-speech'));
      };

      active = rec;
      limit = setTimeout(() => stop('the microphone did not open'), OPEN_MS);
      try {
        log(`mic: starting (${rec.lang})`);
        rec.start();
      } catch (problem) {
        clearTimeout(limit);
        active = null;
        log(`mic: could not start (${problem?.name ?? 'error'})`);
        closed();
        reject(fail('start-failed'));
      }
    };

    // If the recogniser is still closing its last session, wait for that
    // (but never longer than a second).
    if (active) {
      log('mic: waiting for the last session to close');
      Promise.race([previous, new Promise((done) => setTimeout(done, 1000))]).then(begin);
    } else {
      begin();
    }
  });
}

// ---- speech to text on iPhone and iPad ---------------------------------------------
//
// Since iOS 27 Safari's recogniser hears the first session and is deaf in the
// ones after it (https://bugs.webkit.org/show_bug.cgi?id=321436). People who
// reported the bug found one way that keeps it working, and this is it:
//   1. say something with the voice before every session, and start the
//      session when the voice has finished;
//   2. never end a session with stop() or abort(): let Safari close it.
// So here the word is read out first, the answer is taken from the running
// guess, and the session is left to close by itself afterwards.

const gentle = appleMobile && !host && !!Recognition;
// A session that nobody closed is cut after this long, so the microphone
// does not stay open.
const GENTLE_CAP_MS = 30000;
// How long a new recording waits for the last session to close by itself.
// Cutting it makes Safari deaf, so waiting is the better choice by far.
const GENTLE_WAIT_MS = 15000;
// How long a speaker button waits for it.
const GENTLE_VOICE_WAIT_MS = 8000;

let live = null; // the open session
let caller = null; // the listen() call that is waiting for an answer

function cut(s, why) {
  if (s.cutting) return;
  s.cutting = true;
  log(`mic: cutting the session (${why}); Safari may not hear the next one`);
  try {
    s.rec.abort();
  } catch {
    // already closed
  }
}

function openSession(client) {
  const rec = new Recognition();
  const at = Date.now();
  let finish;
  const s = { rec, client, guesses: [], error: null, opened: false, adopted: false, cutting: false, cap: null };
  s.ended = new Promise((done) => (finish = done));

  const opened = () => {
    if (s.opened) return;
    s.opened = true;
    s.client?.opened();
  };

  rec.lang = langOf();
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  rec.onstart = () => {
    log('mic: open');
    opened();
  };
  for (const name of ['audiostart', 'soundstart', 'speechend', 'soundend', 'audioend', 'nomatch']) {
    rec[`on${name}`] = () => log(`mic: ${name}`);
  }
  rec.onspeechstart = () => {
    log('mic: speechstart');
    s.client?.speech();
  };
  rec.onresult = (event) => {
    opened();
    const result = event.results[event.results.length - 1];
    const texts = [];
    for (let a = 0; a < result.length; a++) {
      const text = result[a].transcript.trim();
      if (text && !texts.includes(text)) texts.push(text);
    }
    if (!texts.length) return;
    s.guesses = texts;
    log(`mic: heard "${texts.join('" / "')}"${result.isFinal ? ' (final)' : ''}`);
    s.client?.result(texts, result.isFinal);
  };
  rec.onerror = (event) => {
    s.error = event.error;
    log(`mic: error "${event.error}"${event.message ? ` (${event.message})` : ''}`);
  };
  rec.onend = () => {
    clearTimeout(s.cap);
    if (live === s) live = null;
    const seconds = ((Date.now() - at) / 1000).toFixed(1);
    log(`mic: closed ${s.cutting ? 'after being cut' : 'by itself'} after ${seconds} s, ${s.guesses.length ? 'with a result' : 'nothing heard'}`);
    s.client?.ended();
    finish();
  };

  live = s;
  s.cap = setTimeout(() => cut(s, 'open for too long'), GENTLE_CAP_MS);
  try {
    log(`mic: starting (${rec.lang})`);
    rec.start();
  } catch (problem) {
    clearTimeout(s.cap);
    live = null;
    log(`mic: could not start (${problem?.name ?? 'error'})`);
    finish();
    queueMicrotask(() => client.failed('start-failed'));
  }
  return s;
}

function listenGently(timeout, onState, prompt) {
  caller?.cancel(); // another microphone button was waiting

  return new Promise((resolve, reject) => {
    let over = false;
    let limit = null;
    let settle = null;
    let s = null;
    const me = {};

    const finish = (settleWith, value) => {
      if (over) return;
      over = true;
      clearTimeout(limit);
      clearTimeout(settle);
      if (caller === me) caller = null;
      if (s?.client === me) s.client = null;
      settleWith(value);
    };

    me.cancel = () => finish(reject, fail('aborted'));
    me.early = () => (s?.guesses.length ? finish(resolve, s.guesses) : finish(reject, fail('aborted')));
    me.failed = (code) => finish(reject, fail(code));
    me.opened = () => {
      clearTimeout(limit);
      limit = setTimeout(() => {
        if (s.guesses.length) return finish(resolve, s.guesses);
        log('mic: time is up, nothing heard');
        // It was given a second chance and stayed silent: start afresh next time.
        if (s.adopted) cut(s, 'it heard nothing twice');
        finish(reject, fail('deaf'));
      }, timeout);
      onState({ state: 'listening' });
    };
    me.speech = () => {
      if (!s.guesses.length) onState({ state: 'hearing', text: '' });
    };
    me.result = (texts, final) => {
      onState({ state: 'hearing', text: texts[0] });
      clearTimeout(settle);
      if (final) return finish(resolve, texts);
      settle = setTimeout(() => {
        log('mic: the guess is stable, taking it as the answer; Safari closes the session');
        finish(resolve, texts);
      }, SETTLE_MS);
    };
    me.ended = () => {
      if (s.guesses.length) finish(resolve, s.guesses);
      else finish(reject, fail(s.error && s.error !== 'aborted' ? s.error : s.opened ? 'deaf' : 'no-speech'));
    };
    caller = me;

    const begin = () => {
      if (!over) s = openSession(me);
    };
    const promptThenBegin = () => {
      if (over) return;
      if (!prompt || !synth) return begin();
      onState({ state: 'prompt' });
      utter(prompt, { rate: 0.8, limit: 4000, onDone: () => whenQuiet(3000).then(begin) });
    };

    if (!live) return promptThenBegin();

    if (live.opened && !live.guesses.length && !live.adopted && !live.cutting) {
      // Still open and it has heard nothing yet: carry on listening with it.
      s = live;
      s.adopted = true;
      s.client = me;
      log('mic: still open, listening on');
      return me.opened();
    }

    const last = live;
    log('mic: waiting for the last session to close by itself');
    onState({ state: 'closing' });
    Promise.race([last.ended, sleep(GENTLE_WAIT_MS)])
      .then(() => {
        if (live !== last || over) return null;
        cut(last, 'it did not close by itself');
        return Promise.race([last.ended, sleep(1000)]);
      })
      .then(promptThenBegin);
  });
}

// Leaving the page for another app closes the microphone (and, as it happens,
// also makes Safari hear again).
if (gentle && globalThis.document) {
  globalThis.document.addEventListener('visibilitychange', () => {
    if (!globalThis.document.hidden) return;
    caller?.cancel();
    if (live) cut(live, 'the page went to the background');
  });
}

// The host's dictation is made for continuous speech and returns one text, not
// several guesses. We stop it after the first settled phrase.
function listenViaHost(timeout, onState) {
  return new Promise((resolve, reject) => {
    let done = false;
    let timer = null;
    const me = { finals: [], partial: '', started: false, aborted: false, onState };

    const finish = (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (session === me) session = null;
      const text = (me.finals.join(' ') || me.partial).trim();
      if (code) reject(fail(code));
      else if (me.aborted) reject(fail('aborted'));
      else if (text) resolve([text]);
      else reject(fail('no-speech'));
    };

    me.finish = finish;
    me.stop = () =>
      Promise.resolve()
        .then(() => dictation.stop())
        .catch(() => {})
        .then(() => finish());
    // The clock starts once the microphone is really open, not while the
    // viewer is still answering the permission question.
    me.begin = () => {
      if (me.started || done) return;
      me.started = true;
      timer = setTimeout(me.stop, timeout);
      onState({ state: 'listening' });
    };

    session = me;
    let started;
    try {
      started = dictation.start();
    } catch (error) {
      started = Promise.reject(error);
    }
    Promise.resolve(started).then(me.begin, (error) => {
      const code = String(error?.code ?? error?.message ?? error);
      if (code.includes('not_granted')) {
        // The viewer said no: do not ask again.
        dictation = null;
        notify();
        finish('not-allowed');
      } else {
        finish(code.includes('dismissed') ? 'dismissed' : 'start-failed');
      }
    });
  });
}

if (host) {
  host
    .use('dictation')
    .then((d) => {
      if (!d) return;
      d.onPartial(({ text }) => {
        if (!session) return;
        session.partial = text ?? '';
        session.onState({ state: 'hearing', text: session.partial });
      });
      d.onFinal(({ text }) => {
        if (!session) return;
        if (text) session.finals.push(text);
        session.stop();
      });
      d.onState(({ state }) => {
        if (!session) return;
        if (state === 'listening') session.begin();
        else if (state === 'idle' && session.started) session.finish();
      });
      dictation = d;
      notify();
    })
    .catch(() => {});

  host
    .use('tts')
    .then((t) => {
      if (!t) return;
      hostVoice = t;
      notify();
    })
    .catch(() => {});
}

/** A one-line description of this browser's speech support, for the troubleshooting log. */
export const speechSummary = () =>
  [
    `speech output: ${synth ? `${voices.length} voices, ${voicesForAccent().length} for ${langOf()}` : 'none'}`,
    `speech recognition: ${listenEngine() ?? 'none'}`,
    appleWebKit ? 'Safari engine' : '',
    gentle ? 'iPhone microphone mode' : '',
    `${(userAgent.match(/\(([^)]+)\)/) ?? [])[1] ?? 'unknown device'}${(userAgent.match(/ (Version|Chrome|Firefox|CriOS|FxiOS|EdgiOS)\/[\d.]+/) ?? [''])[0]}`,
  ]
    .filter(Boolean)
    .join(' · ');
