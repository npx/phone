// Finding the spoken word in a recording, and resampling (js/audio.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEndpointer, levelOf, resample, rms } from '../js/audio.js';

const BLOCK_MS = 20;

/** Feed stretches of [milliseconds, loudness] and return the answer after each stretch. */
function run(endpointer, stretches) {
  const answers = [];
  for (const [ms, loudness] of stretches) {
    let last = null;
    for (let t = 0; t < ms; t += BLOCK_MS) last = endpointer.push(loudness);
    answers.push(last);
  }
  return answers;
}

test('rms and levelOf measure loudness', () => {
  assert.equal(rms(new Float32Array(100)), 0);
  assert.ok(Math.abs(rms(new Float32Array(100).fill(0.5)) - 0.5) < 1e-6);
  assert.equal(levelOf(0), 0);
  assert.equal(levelOf(1), 1);
  assert.ok(levelOf(0.05) > levelOf(0.005));
});

test('a word in a quiet room is found, with a little room around it', () => {
  const endpointer = createEndpointer({ blockMs: BLOCK_MS });
  const answers = run(endpointer, [
    [1000, 0.002],
    [500, 0.1],
    [800, 0.002],
  ]);
  assert.deepEqual(answers, ['waiting', 'speech', 'done']);
  const { from, to } = endpointer.range();
  assert.ok(from * BLOCK_MS <= 1000 - 250 && from * BLOCK_MS >= 600, `starts a little before the word (${from * BLOCK_MS} ms)`);
  assert.ok(to * BLOCK_MS >= 1500 + 250 && to * BLOCK_MS <= 1900, `ends a little after it (${to * BLOCK_MS} ms)`);
  assert.ok(Math.abs(endpointer.spokenMs() - 500) <= 60);
});

test('a short pause inside the word does not end it', () => {
  const endpointer = createEndpointer({ blockMs: BLOCK_MS });
  const answers = run(endpointer, [
    [500, 0.002],
    [300, 0.1],
    [300, 0.002],
    [300, 0.1],
    [800, 0.002],
  ]);
  assert.deepEqual(answers, ['waiting', 'speech', 'speech', 'speech', 'done']);
});

test('steady noise is not speech, but a voice above it is', () => {
  const noisy = createEndpointer({ blockMs: BLOCK_MS });
  assert.deepEqual(run(noisy, [[3000, 0.03]]), ['waiting']);
  assert.deepEqual(
    run(noisy, [
      [400, 0.2],
      [800, 0.03],
    ]),
    ['speech', 'done'],
  );
});

test('a click when the microphone opens is ignored', () => {
  const endpointer = createEndpointer({ blockMs: BLOCK_MS });
  assert.deepEqual(
    run(endpointer, [
      [100, 0.4],
      [1000, 0.002],
    ]),
    ['waiting', 'waiting'],
  );
});

test('nobody speaking ends as silence, and endless talking is cut off', () => {
  const silent = createEndpointer({ blockMs: BLOCK_MS });
  assert.deepEqual(run(silent, [[6200, 0.002]]), ['silence']);
  assert.equal(silent.range(), null);

  const endless = createEndpointer({ blockMs: BLOCK_MS });
  assert.deepEqual(
    run(endless, [
      [500, 0.002],
      [9000, 0.1],
    ]),
    ['waiting', 'done'],
  );
});

test('resample changes 48 000 samples per second to 16 000', () => {
  const second = new Float32Array(48000);
  for (let i = 0; i < second.length; i++) second[i] = Math.sin((2 * Math.PI * 440 * i) / 48000);
  const out = resample(second, 48000, 16000);
  assert.equal(out.length, 16000);
  // Still a 440 Hz tone: count the upward zero crossings.
  let crossings = 0;
  for (let i = 1; i < out.length; i++) if (out[i - 1] < 0 && out[i] >= 0) crossings++;
  assert.ok(Math.abs(crossings - 440) <= 1, `${crossings} cycles`);
  assert.equal(resample(out, 16000, 16000), out);
  assert.equal(resample(new Float32Array(44100), 44100, 16000).length, 16000);
});
