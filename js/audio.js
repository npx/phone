// Small audio helpers without any browser API, so they can be tested:
// loudness, finding where the spoken word starts and ends, and resampling.

/** Loudness of a block of samples (root mean square, 0…1). */
export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** Loudness as a number from 0 (silence) to 1 (loud speech), for a level meter. */
export function levelOf(loudness) {
  const decibel = 20 * Math.log10(loudness + 1e-6);
  return Math.min(1, Math.max(0, (decibel + 55) / 40));
}

/**
 * Decides, block by block, when the learner starts and stops speaking.
 *
 * Feed it the loudness of every block with push(); it answers
 *   'waiting'  nothing said yet
 *   'speech'   the learner is speaking (or pausing briefly)
 *   'done'     the word is over
 *   'silence'  nobody spoke for `patienceMs`
 * and range() then gives the first and last block worth keeping.
 *
 * The room's own noise is measured all the time (the quietest moment of the
 * last 1.5 seconds); speech has to be clearly louder than that.
 */
export function createEndpointer({ blockMs, startMs = 60, endMs = 650, patienceMs = 6000, maxMs = 9000, padMs = 300, skipMs = 150 } = {}) {
  const blocks = (ms) => Math.max(1, Math.round(ms / blockMs));
  const windowSize = blocks(1500);
  const recent = [];
  let count = 0;
  let smooth = 0;
  let threshold = 0.012;
  let loudRun = 0;
  let quietRun = 0;
  let from = -1;
  let to = -1;
  let state = 'waiting';

  return {
    get threshold() {
      return threshold;
    },
    push(loudness) {
      const index = count++;
      if (state === 'done' || state === 'silence') return state;
      smooth = index === 0 ? loudness : smooth * 0.5 + loudness * 0.5;

      if (state === 'waiting') {
        recent.push(smooth);
        if (recent.length > windowSize) recent.shift();
        const floor = Math.min(...recent);
        threshold = Math.min(0.15, Math.max(0.012, floor * 3));
        // The first moment after the microphone opens is often a click.
        loudRun = index >= blocks(skipMs) && loudness > threshold ? loudRun + 1 : 0;
        if (loudRun >= blocks(startMs)) {
          state = 'speech';
          from = index - loudRun + 1;
          to = index;
          quietRun = 0;
        } else if (index >= blocks(patienceMs)) {
          state = 'silence';
        }
        return state;
      }

      // Speaking: the word is over after a long enough quiet stretch.
      if (loudness > threshold * 0.7) {
        to = index;
        quietRun = 0;
      } else {
        quietRun++;
      }
      if (quietRun >= blocks(endMs) || index >= blocks(maxMs)) state = 'done';
      return state;
    },
    /** First and last block to keep (with a little room on both sides), or null. */
    range() {
      if (from < 0) return null;
      return { from: Math.max(0, from - blocks(padMs)), to: Math.min(count - 1, to + blocks(padMs)) };
    },
    /** How long the learner spoke, in milliseconds. */
    spokenMs() {
      return from < 0 ? 0 : (to - from + 1) * blockMs;
    },
  };
}

/** Change the sample rate (speech models want 16 000 samples per second). */
export function resample(input, from, to = 16000) {
  if (from === to) return input;
  const step = from / to;
  const output = new Float32Array(Math.floor(input.length / step));
  for (let i = 0; i < output.length; i++) {
    // Average the samples that fall into this output sample.
    const start = Math.floor(i * step);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    output[i] = sum / (end - start);
  }
  return output;
}
