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

function quality(voice) {
  let score = 0;
  if (/natural|neural|premium|enhanced|siri/i.test(voice.name)) score += 4;
  if (/google|samantha|daniel|karen|aria|jenny|libby|sonia|serena|kate/i.test(voice.name)) score += 2;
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
  return list.find((v) => v.voiceURI === settings.voice) ?? list[0] ?? null;
}

/** True when words are read by the host's voice instead of a browser voice. */
export const usesHostVoice = () => !!hostVoice && (synthFailed || !synth || !pickVoice());

// ---- text to speech -----------------------------------------------------------

let current = null; // keeps the utterance alive until it has finished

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

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice ? voice.lang.replace('_', '-') : langOf();
  utterance.rate = slow ? 0.55 : 0.9;
  utterance.onerror = (event) => {
    // The browser refused to speak (not merely interrupted): use the host's voice from now on.
    if (event.error === 'interrupted' || event.error === 'canceled' || !hostVoice) return;
    synthFailed = true;
    speakViaHost(text, slow);
    notify();
  };
  current = utterance;
  synth.speak(utterance);
  return true;
}

export function stopSpeaking() {
  synth?.cancel();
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
 * Resolves with the recogniser's guesses, best first; rejects with an Error
 * whose `code` is 'no-speech', 'not-allowed', 'aborted', …
 * Must be called directly from a click handler.
 */
export function listen({ timeout = 8000 } = {}) {
  stopListening();
  stopSpeaking();
  if (host) return dictation ? listenViaHost(timeout) : Promise.reject(fail('unsupported'));
  return Recognition ? listenViaBrowser(timeout) : Promise.reject(fail('unsupported'));
}

function listenViaBrowser(timeout) {
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    rec.lang = langOf();
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 8;

    const guesses = [];
    let error = null;
    const timer = setTimeout(() => {
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    }, timeout);

    rec.onresult = (event) => {
      for (let r = 0; r < event.results.length; r++) {
        const result = event.results[r];
        for (let a = 0; a < result.length; a++) {
          const text = result[a].transcript.trim();
          if (text && !guesses.includes(text)) guesses.push(text);
        }
      }
    };
    rec.onerror = (event) => {
      error = event.error;
    };
    rec.onend = () => {
      clearTimeout(timer);
      if (active === rec) active = null;
      if (guesses.length && error !== 'aborted') resolve(guesses);
      else reject(fail(error || 'no-speech'));
    };

    active = rec;
    try {
      rec.start();
    } catch {
      clearTimeout(timer);
      active = null;
      reject(fail('start-failed'));
    }
  });
}

// The host's dictation is made for continuous speech and returns one text, not
// several guesses. We stop it after the first settled phrase.
function listenViaHost(timeout) {
  return new Promise((resolve, reject) => {
    let done = false;
    let timer = null;
    const me = { finals: [], partial: '', started: false, aborted: false };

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
        if (session) session.partial = text ?? '';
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
