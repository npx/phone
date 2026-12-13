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
  speechLog.push(`${new Date().toTimeString().slice(0, 8)}  ${message}`);
  if (speechLog.length > 40) speechLog.shift();
  logListeners.forEach((fn) => fn());
}

export function onSpeechLog(fn) {
  logListeners.add(fn);
  return () => logListeners.delete(fn);
}

const problemListeners = new Set();

/** Run `fn('no-sound')` when a word was sent to the voice but nothing seems to play. */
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
const busy = () => !!synth && (synth.speaking || synth.pending);

function speakViaHost(text, slow) {
  hostVoiceUsed = true;
  Promise.resolve()
    .then(() => hostVoice.speak(text, { rate: slow ? 0.7 : 1, language: 'en' }))
    .catch(() => {});
}

export function speak(text, { slow = false } = {}) {
  if (usesHostVoice()) {
    speakViaHost(text, slow);
    return true;
  }
  if (!synth) return false;

  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice ? voice.lang.replace('_', '-') : langOf();
  utterance.rate = slow ? 0.55 : 0.9;
  utterance.volume = 1;

  let started = false;
  let stopped = false;
  utterance.onstart = () => {
    started = true;
    log('voice: started');
  };
  utterance.onend = () => {
    stopped = true;
    log('voice: finished');
  };
  utterance.onerror = (event) => {
    stopped = true;
    log(`voice: error "${event.error}"`);
    if (event.error === 'interrupted' || event.error === 'canceled') return;
    if (hostVoice) {
      // The browser refused to speak: use the host's voice from now on.
      synthFailed = true;
      speakViaHost(text, slow);
      notify();
    } else {
      problemListeners.forEach((fn) => fn('no-sound'));
    }
  };

  const start = () => {
    if (current !== utterance) return; // a newer word has taken over
    if (synth.paused) synth.resume();
    log(`voice: say "${text}" with ${voice ? `${voice.name} (${utterance.lang})` : `the system voice (${utterance.lang})`}`);
    synth.speak(utterance);
    setTimeout(() => {
      if (current !== utterance || started || stopped) return;
      log('voice: nothing started after 3 seconds');
      problemListeners.forEach((fn) => fn('no-sound'));
    }, 3000);
  };

  current = utterance;
  // Safari drops a word that is spoken right after cancel(), so cancel only
  // when something is really playing, and then wait a moment.
  if (busy()) {
    synth.cancel();
    setTimeout(start, 150);
  } else {
    start();
  }
  return true;
}

export function stopSpeaking() {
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
 * Resolves with the recogniser's guesses, best first; rejects with an Error
 * whose `code` is 'no-speech', 'not-allowed', 'aborted', …
 * Must be called directly from a click handler.
 */
export function listen({ timeout = 7000, onState = () => {} } = {}) {
  stopListening();
  stopSpeaking();
  if (host) return dictation ? listenViaHost(timeout, onState) : Promise.reject(fail('unsupported'));
  return Recognition ? listenViaBrowser(timeout, onState) : Promise.reject(fail('unsupported'));
}

// How long the guess must stay unchanged before we take it as the answer.
// Safari often never says "final" by itself, so we do not wait for that.
const SETTLE_MS = 1100;
// How long to wait for the microphone to open (the browser may be asking for permission).
const OPEN_MS = 30000;

function listenViaBrowser(timeout, onState) {
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    rec.lang = langOf();
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    let guesses = [];
    let error = null;
    let open = false;
    let settle = null;
    let limit = setTimeout(() => stop('the microphone did not open'), OPEN_MS);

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

    rec.onstart = () => opened('start');
    rec.onaudiostart = () => opened('audio');
    rec.onspeechstart = () => {
      log('mic: speech detected');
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
      if (guesses.length && error !== 'aborted') resolve(guesses);
      else reject(fail(error || 'no-speech'));
    };

    active = rec;
    try {
      log(`mic: starting (${rec.lang})`);
      rec.start();
    } catch (problem) {
      clearTimeout(limit);
      active = null;
      log(`mic: could not start (${problem?.name ?? 'error'})`);
      reject(fail('start-failed'));
    }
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
  ]
    .filter(Boolean)
    .join(' · ');
