// Records one spoken word from the microphone. It notices by itself when the
// learner starts and stops speaking, and reports the loudness while it runs.

import { createEndpointer, levelOf, resample, rms } from './audio.js';

const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null;
const BLOCK = 1024; // samples per block, as sent by recorder-worklet.js

export const canRecord = () => !!(globalThis.navigator?.mediaDevices?.getUserMedia && AudioContextClass && globalThis.AudioWorkletNode);

function fail(code) {
  return Object.assign(new Error(code), { code });
}

const MIC_ERRORS = { NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'audio-capture', NotReadableError: 'audio-capture', OverconstrainedError: 'audio-capture' };

/**
 * Start recording. Must be called directly from a click handler.
 *
 *   onOpen()        the microphone is open
 *   onSpeech()      the learner has started speaking
 *   onLevel(0…1)    loudness, many times a second
 *   log(text)       a line for the troubleshooting log
 *
 * Returns { done, stop, cancel }:
 *   done    resolves with { samples, seconds } (16 000 samples per second, cut
 *           to the spoken part) or rejects with an Error whose `code` is
 *           'no-speech', 'not-allowed', 'audio-capture' or 'aborted'
 *   stop()  ends the recording now and keeps what was said
 *   cancel() ends it and throws it away
 */
export function startRecording({ onOpen = () => {}, onSpeech = () => {}, onLevel = () => {}, log = () => {} } = {}) {
  let finish = () => {};
  let abandon = () => {};
  let cancelled = false;
  let stopEarly = false;

  // Created inside the tap, or iPhones keep it silent.
  const context = new AudioContextClass();
  context.resume?.().catch(() => {});

  const done = (async () => {
    let stream = null;
    let source = null;
    let node = null;
    try {
      await context.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (problem) {
        log(`mic: no access (${problem?.name ?? 'error'})`);
        throw fail(MIC_ERRORS[problem?.name] ?? 'audio-capture');
      }
      if (cancelled) throw fail('aborted');
      if (context.state !== 'running') await context.resume?.();

      const rate = context.sampleRate;
      const endpointer = createEndpointer({ blockMs: (BLOCK / rate) * 1000 });
      const blocks = [];
      source = context.createMediaStreamSource(stream);
      node = new AudioWorkletNode(context, 'tap', { numberOfOutputs: 1 });
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(node).connect(mute).connect(context.destination);
      log(`mic: recording (${rate} Hz)`);
      onOpen();

      const outcome = await new Promise((resolve, reject) => {
        finish = resolve;
        abandon = reject;
        if (stopEarly) return resolve('stopped');
        let state = 'waiting';
        node.port.onmessage = ({ data }) => {
          blocks.push(data);
          const loudness = rms(data);
          onLevel(levelOf(loudness));
          const next = endpointer.push(loudness);
          if (next === state) return;
          state = next;
          if (state === 'speech') {
            log(`mic: speech started after ${((blocks.length * BLOCK) / rate).toFixed(1)} s (louder than ${endpointer.threshold.toFixed(3)})`);
            onSpeech();
          } else if (state === 'done' || state === 'silence') {
            resolve(state);
          }
        };
        // A microphone that sends nothing at all must not hang the page.
        setTimeout(() => resolve('silence'), 12000);
      });

      const range = endpointer.range();
      if (!range) {
        log(`mic: nothing heard in ${((blocks.length * BLOCK) / rate).toFixed(1)} s (${outcome === 'stopped' ? 'stopped by hand' : `quieter than ${endpointer.threshold.toFixed(3)}`}, ${blocks.length} blocks)`);
        throw fail(outcome === 'stopped' ? 'aborted' : 'no-speech');
      }
      const kept = blocks.slice(range.from, range.to + 1);
      const joined = new Float32Array(kept.length * BLOCK);
      kept.forEach((block, i) => joined.set(block, i * BLOCK));
      const samples = resample(joined, rate, 16000);
      log(`mic: speech ended, ${(endpointer.spokenMs() / 1000).toFixed(1)} s spoken`);
      return { samples, seconds: samples.length / 16000 };
    } finally {
      onLevel(0);
      if (node) node.port.onmessage = null;
      source?.disconnect();
      stream?.getTracks().forEach((track) => track.stop());
      context.close?.().catch(() => {});
    }
  })();

  return {
    done,
    stop() {
      stopEarly = true;
      finish('stopped');
    },
    cancel() {
      cancelled = true;
      abandon(fail('aborted'));
    },
  };
}
