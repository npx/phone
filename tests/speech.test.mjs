// The microphone on iPhone and iPad: js/speech.js must read the word out
// first, start the recogniser when the voice has finished, and never end a
// session with stop() or abort() (see the comment above listenGently()).
// The browser is replaced by small stand-ins, and the clock is driven by hand.

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({ apis: ['setTimeout', 'Date'] });

/** Let `ms` milliseconds pass, running timers and promise callbacks on the way. */
async function advance(ms) {
  for (let passed = 0; passed < ms; passed += 50) {
    mock.timers.tick(50);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }
}

// ---- stand-ins for the browser ------------------------------------------------

const spoken = [];
const synth = {
  speaking: false,
  pending: false,
  paused: false,
  now: null,
  getVoices: () => [],
  addEventListener() {},
  speak(utterance) {
    spoken.push(utterance.text);
    this.speaking = true;
    this.now = utterance;
    setTimeout(() => this.now === utterance && utterance.onstart?.(), 10);
    setTimeout(() => {
      if (this.now !== utterance) return;
      this.speaking = false;
      this.now = null;
      utterance.onend?.();
    }, 600);
  },
  cancel() {
    const utterance = this.now;
    this.speaking = false;
    this.now = null;
    utterance?.onerror?.({ error: 'canceled' });
  },
  resume() {},
};

class Utterance {
  constructor(text) {
    this.text = text;
  }
}

const recognisers = [];
class Recogniser {
  stops = 0;
  aborts = 0;
  open = false;
  constructor() {
    recognisers.push(this);
  }
  start() {
    this.open = true;
    setTimeout(() => {
      this.onstart?.();
      this.onaudiostart?.();
    }, 20);
  }
  hear(text, isFinal = false) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ results: [result] });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.onend?.();
  }
  stop() {
    this.stops++;
    this.close();
  }
  abort() {
    this.aborts++;
    this.onerror?.({ error: 'aborted' });
    this.close();
  }
}

const pageListeners = {};
const page = { hidden: false, addEventListener: (name, fn) => (pageListeners[name] = fn) };

Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 },
});
globalThis.document = page;
globalThis.speechSynthesis = synth;
globalThis.SpeechSynthesisUtterance = Utterance;
globalThis.webkitSpeechRecognition = Recogniser;

const { listen, speak, stopListening, speechSummary } = await import('../js/speech.js');

const latest = () => recognisers.at(-1);
const cuts = () => recognisers.reduce((sum, r) => sum + r.stops + r.aborts, 0);
/** Start a recording and note down what happens to it. */
function record(word) {
  const seen = { states: [], result: null, error: null };
  listen({ prompt: word, onState: ({ state }) => seen.states.push(state) }).then(
    (guesses) => (seen.result = guesses),
    (error) => (seen.error = error.code),
  );
  return seen;
}

// The tests run in order and share one page, like a learner going from word to word.

test('the iPhone microphone mode is on', () => {
  assert.match(speechSummary(), /iPhone microphone mode/);
});

test('the word is read out first, and the recogniser starts when the voice has finished', async () => {
  const first = record('fish');
  assert.deepEqual(spoken, ['fish']);
  assert.deepEqual(first.states, ['prompt']);
  assert.equal(recognisers.length, 0);

  await advance(500);
  assert.equal(recognisers.length, 0, 'the voice is still speaking');
  await advance(300);
  assert.equal(recognisers.length, 1);
  assert.deepEqual(first.states, ['prompt', 'listening']);

  latest().hear('Fish');
  await advance(1200);
  assert.deepEqual(first.result, ['Fish'], 'a guess that stays the same is the answer');
  assert.equal(cuts(), 0, 'the session was not ended by the page');
  assert.equal(latest().open, true);
});

test('the next recording waits until Safari has closed the last session', async () => {
  const second = record('sit');
  await advance(2000);
  assert.deepEqual(spoken, ['fish'], 'nothing is said while the last session is open');
  assert.equal(recognisers.length, 1);

  latest().close();
  await advance(100);
  assert.deepEqual(spoken, ['fish', 'sit']);
  await advance(700);
  assert.equal(recognisers.length, 2);

  latest().hear('sit', true);
  await advance(50);
  assert.deepEqual(second.result, ['sit']);
  assert.equal(cuts(), 0);
  latest().close();
});

test('a silent session gets a second chance, and only then is it cut', async () => {
  const third = record('ship');
  await advance(800);
  assert.equal(recognisers.length, 3);
  await advance(7100);
  assert.equal(third.error, 'deaf');
  assert.equal(cuts(), 0);

  const fourth = record('ship');
  await advance(100);
  assert.equal(recognisers.length, 3, 'the open session is used again');
  assert.deepEqual(spoken, ['fish', 'sit', 'ship']);
  assert.deepEqual(fourth.states, ['listening']);
  await advance(7100);
  assert.equal(fourth.error, 'deaf');
  assert.equal(latest().aborts, 1);
});

test('a speaker button waits for the microphone to close', async () => {
  const fifth = record('big');
  await advance(800);
  latest().hear('big');
  await advance(1200);
  assert.deepEqual(fifth.result, ['big']);

  speak('big');
  await advance(500);
  assert.equal(spoken.at(-1), 'big');
  assert.equal(spoken.length, 4, 'not said again yet');
  latest().close();
  await advance(100);
  assert.equal(spoken.length, 5);
  await advance(700);
});

test('a second tap takes the guess so far, and another button takes over', async () => {
  const sixth = record('milk');
  await advance(800);
  latest().hear('milk');
  stopListening({ graceful: true });
  await advance(50);
  assert.deepEqual(sixth.result, ['milk']);
  latest().close();

  const seventh = record('pin');
  const eighth = record('bin');
  await advance(50);
  assert.equal(seventh.error, 'aborted');
  await advance(1500);
  latest().hear('bin', true);
  await advance(50);
  assert.deepEqual(eighth.result, ['bin']);
  latest().close();
});

test('a recording that gives up while waiting does not cut the last session', async () => {
  const waiting = record('thin');
  await advance(800);
  latest().hear('thin');
  await advance(1200);
  assert.deepEqual(waiting.result, ['thin']);

  const impatient = record('thick');
  assert.deepEqual(impatient.states, ['closing']);
  await advance(1000);
  stopListening();
  await advance(16000);
  assert.equal(impatient.error, 'aborted');
  assert.equal(latest().aborts, 0, 'nobody cut the open session');

  const patient = record('thick');
  await advance(10000);
  assert.equal(latest().aborts, 0, 'ten seconds of waiting is fine');
  latest().close();
  await advance(800);
  latest().hear('thick', true);
  await advance(50);
  assert.deepEqual(patient.result, ['thick']);
  latest().close();
});

test('going to another app closes the microphone', async () => {
  const ninth = record('win');
  await advance(800);
  const before = latest().aborts;
  page.hidden = true;
  pageListeners.visibilitychange();
  await advance(50);
  assert.equal(ninth.error, 'aborted');
  assert.equal(latest().aborts, before + 1);
  page.hidden = false;
});
