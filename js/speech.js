// The only file that talks to speech APIs:
//   sayWord() — play the recording of a word
//   speak()   — text to speech
//   listen()  — speech to text
//
// Every word has a recording in audio/ (a generated voice, see
// tools/make-clips.mjs). The browser's voices (SpeechSynthesis) are the backup
// when a recording cannot be played; on a phone they are poor at single words.
// For speech to text there are two engines:
//   'browser'  the browser's own SpeechRecognition (Chrome, Edge, Safari on a Mac)
//   'device'   the app records the word itself and a small speech model in the
//              page turns it into text (recorder.js, recognizer.js). Used on
//              iPhone and iPad, where SpeechRecognition goes deaf after the first
//              word (https://bugs.webkit.org/show_bug.cgi?id=321436), and in
//              browsers without SpeechRecognition, such as Firefox.
// Published as a Claude artifact, the page runs in a sandboxed frame where the
// microphone is blocked; there the platform's own "dictation" and "tts"
// capabilities are used instead.

import { settings, saveSettings } from './store.js';
import { canRecord, startRecording } from './recorder.js';
import { offlineSummary, setOfflineLog } from './offline.js';
import { canRecognize, onRecognizerChange, recognizerState, setRecognizerLog, transcribe, warmUp } from './recognizer.js';

const synth = globalThis.speechSynthesis ?? null;
const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

/** Shown in the troubleshooting log, to tell which version of the app is running. */
export const VERSION = '2026-12-14 e'; // also in sw.js

const userAgent = globalThis.navigator?.userAgent ?? '';
// Safari, and every browser on iPhone and iPad (they all use Safari's engine).
const appleWebKit = /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Edg\/|Android/.test(userAgent);
// iPhone and iPad (an iPad calls itself a Mac, but it has a touch screen).
const appleMobile = appleWebKit && (/iPhone|iPad|iPod/.test(userAgent) || (globalThis.navigator?.maxTouchPoints ?? 0) > 1);

const host = typeof globalThis.claude?.use === 'function' ? globalThis.claude : null;
// One player for all recordings: once a tap has started it, an iPhone lets the
// app play further words by itself (the next question of a listening round).
const player = !host && typeof globalThis.Audio === 'function' ? new Audio() : null;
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

/** Run `fn('no-sound')` when a word was sent to the voice but nothing seems to play. */
export function onSpeechProblem(fn) {
  problemListeners.add(fn);
  return () => problemListeners.delete(fn);
}

// ---- what is available ------------------------------------------------------------

export const langOf = () => (settings.accent === 'us' ? 'en-US' : 'en-GB');
const canUseDevice = !host && canRecord() && canRecognize();
// The browser's recogniser cannot be trusted on iPhone and iPad.
const canUseBrowser = !host && !!Recognition && !appleMobile;

/** Which engines this browser offers, for the choice under Settings. */
export const engineChoices = () => [canUseBrowser && 'browser', canUseDevice && 'device'].filter(Boolean);

function engine() {
  if (settings.engine === 'device' && canUseDevice) return 'device';
  if (settings.engine === 'browser' && canUseBrowser) return 'browser';
  return canUseBrowser ? 'browser' : canUseDevice ? 'device' : null;
}

export const canListen = () => (host ? !!dictation : !!engine());
export const canSpeak = () => !!player || !!synth || !!hostVoice;

/** Why the microphone check is missing, in words for the learner. */
export const listenHelp = () =>
  host
    ? 'The microphone check is not available in this view. Open this page in Chrome or Edge on a computer, or in the Claude desktop app.'
    : 'This browser cannot check your pronunciation. Open the app in a current version of Chrome, Edge, Safari or Firefox to use the microphone.';

/** Who turns speech into text here: 'claude', 'browser', 'device' or null. */
export const listenEngine = () => (host ? (dictation ? 'claude' : null) : engine());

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
const busy = () => !!synth && (synth.speaking || synth.pending);
const flags = () => `speaking=${synth.speaking} pending=${synth.pending} paused=${synth.paused}`;

function speakViaHost(text, slow) {
  hostVoiceUsed = true;
  Promise.resolve()
    .then(() => hostVoice.speak(text, { rate: slow ? 0.7 : 1, language: 'en' }))
    .catch(() => {});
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

  utter(text, { slow });
  return true;
}

// ---- recorded words -----------------------------------------------------------

const SLOW = 0.65; // the "slow" button stretches the recording; the pitch stays the same
const noClip = new Set(); // recordings that could not be played, as "uk/word"
let playing = 0; // counts the recordings started, to tell the newest from older ones

/**
 * Say a word of the lexicon: its recording in the chosen accent, or the
 * browser's voice reading `text` when there is no recording.
 */
export function sayWord(word, { slow = false, text = word } = {}) {
  const accent = settings.accent === 'us' ? 'us' : 'uk';
  const key = `${accent}/${word}`;
  if (!player || noClip.has(key)) return speak(text, { slow });

  if (busy()) synth.cancel();
  current = null;
  const mine = ++playing;
  const backup = (why, forget) => {
    if (mine !== playing) return; // a newer word has taken over
    playing++;
    if (forget) noClip.add(key);
    log(`voice: the recording did not play (${why}), using the browser's voice`);
    speak(text, { slow });
  };
  player.onended = () => log('voice: recording finished');
  player.onerror = () => backup('not loaded', true);
  player.src = new URL(`../audio/${key}.mp3`, import.meta.url).href;
  player.preservesPitch = true;
  player.defaultPlaybackRate = slow ? SLOW : 1; // loading a new file resets playbackRate to this
  player.playbackRate = slow ? SLOW : 1;
  log(`voice: play the recording of "${word}" (${accent}${slow ? ', slowly' : ''})`);
  player.play()?.catch((error) => {
    if (error.name === 'AbortError') return; // replaced by a newer word, or stopped
    backup(error.name, error.name !== 'NotAllowedError');
  });
  return true;
}

export function stopSpeaking() {
  if (player && !player.paused) player.pause();
  playing++;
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
  if (recording) {
    if (graceful) {
      recording.stop();
    } else {
      recording.cancel();
      recording = null; // whoever was waiting for it sees that it is over
    }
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
 *   { state: 'thinking', progress }    the recording is being turned into text;
 *                                      progress is 0…1 while the speech model is
 *                                      still being downloaded, otherwise null
 * `onLevel` is told the loudness (0…1) many times a second, where it is known.
 *
 * Resolves with the recogniser's guesses, best first; rejects with an Error
 * whose `code` is 'no-speech', 'not-allowed', 'aborted', …
 * Must be called directly from a click handler.
 */
export function listen({ timeout = 7000, onState = () => {}, onLevel = () => {} } = {}) {
  stopListening();
  if (busy()) log(`mic: the voice was still busy, cancelling it [${flags()}]`);
  stopSpeaking();
  if (host) return dictation ? listenViaHost(timeout, onState) : Promise.reject(fail('unsupported'));
  const use = engine();
  if (use === 'device') return listenOnDevice(onState, onLevel);
  return use === 'browser' ? listenViaBrowser(timeout, onState) : Promise.reject(fail('unsupported'));
}

// ---- speech to text on this device ---------------------------------------------------

let recording = null; // the running recording, if any
// A guess counts as "close" when the model finds it at least this likely,
// compared with its best guess.
const CLOSE = 0.15;

setRecognizerLog(log);
setOfflineLog(log);
onRecognizerChange(({ state }) => {
  // Remember that the model is on this device, so that it can be loaded
  // before the first recording next time.
  if (state === 'ready' && !settings.modelLoaded) saveSettings({ modelLoaded: true });
});
if (canUseDevice && engine() === 'device' && settings.modelLoaded) setTimeout(warmUp, 1500);

async function listenOnDevice(onState, onLevel) {
  warmUp(); // load the model while the learner speaks
  const mine = startRecording({
    log,
    onLevel,
    onOpen: () => onState({ state: 'listening' }),
    onSpeech: () => onState({ state: 'hearing', text: '' }),
  });
  recording = mine;
  let stopWatching = () => {};
  try {
    const { samples } = await mine.done;
    const show = () => onState({ state: 'thinking', progress: recognizerState().progress });
    show();
    stopWatching = onRecognizerChange(show);
    const guesses = await transcribe(samples);
    if (recording !== mine) throw fail('aborted'); // another microphone button took over
    if (!guesses.length) throw fail('no-speech');
    // Like a browser's recogniser: the best guess, and the others that were close to it.
    return guesses.filter((guess) => guess.p >= guesses[0].p * CLOSE).slice(0, 5).map((guess) => guess.text);
  } finally {
    stopWatching();
    if (recording === mine) recording = null;
  }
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
    `words: ${player ? 'recordings' : 'the voice above'}`,
    `speech recognition: ${listenEngine() ?? 'none'}`,
    `version ${VERSION}`,
    offlineSummary(),
    appleWebKit ? 'Safari engine' : '',
    listenEngine() === 'device' ? 'recognition on this device' : '',
    `${(userAgent.match(/\(([^)]+)\)/) ?? [])[1] ?? 'unknown device'}${(userAgent.match(/ (Version|Chrome|Firefox|CriOS|FxiOS|EdgiOS)\/[\d.]+/) ?? [''])[0]}`,
  ]
    .filter(Boolean)
    .join(' · ');
