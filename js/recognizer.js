// The page's side of asr-worker.js: start the worker, follow the download of
// the speech model, and ask for a recording to be turned into text.

export const canRecognize = () => typeof Worker === 'function' && typeof WebAssembly === 'object';

/** About how much is downloaded the first time, for the notice on screen. */
export const MODEL_SIZE = '50 MB';

function fail(code, message = code) {
  return Object.assign(new Error(message), { code });
}

let worker = null;
let state = 'idle'; // 'idle' | 'loading' | 'ready'
let progress = null; // 0…1 while the model is being downloaded
let nextId = 1;
const waiting = new Map(); // id → { resolve, reject }
const watchers = new Set();
let log = () => {};

/** Lines for the troubleshooting log go to `fn`. */
export function setRecognizerLog(fn) {
  log = fn;
}

/** Run `fn({ state, progress })` whenever loading moves on. Returns a function that stops it. */
export function onRecognizerChange(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

export const recognizerState = () => ({ state, progress });

function tell() {
  watchers.forEach((fn) => fn({ state, progress }));
}

function reset(message) {
  log(`model: failed (${message})`);
  worker?.terminate();
  worker = null;
  state = 'idle';
  progress = null;
  for (const { reject } of waiting.values()) reject(fail('model', message));
  waiting.clear();
  tell();
}

function start() {
  if (worker) return;
  worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' });
  state = 'loading';
  let lastShown = -1;
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') {
      progress = data.total ? data.loaded / data.total : null;
      const tenth = Math.floor((progress ?? 0) * 10);
      if (tenth !== lastShown) {
        lastShown = tenth;
        log(`model: downloading, ${Math.round((progress ?? 0) * 100)}% of ${(data.total / 1e6).toFixed(0)} MB`);
      }
      tell();
    } else if (data.type === 'ready') {
      state = 'ready';
      progress = null;
      log(`model: ready after ${data.seconds.toFixed(1)} s`);
      tell();
    } else if (data.type === 'result') {
      const shown = data.guesses.map((g) => `"${g.text}" ${Math.round(g.p * 100)}%`).join(', ');
      log(`model: heard ${shown || 'nothing'} (took ${data.seconds.toFixed(1)} s)`);
      waiting.get(data.id)?.resolve(data.guesses);
      waiting.delete(data.id);
    } else if (data.type === 'note') {
      log(`model: ${data.message}`);
    } else if (data.type === 'error') {
      if (state !== 'ready') return reset(data.message);
      log(`model: error (${data.message})`);
      waiting.get(data.id)?.reject(fail('model', data.message));
      waiting.delete(data.id);
    }
  };
  worker.onerror = (event) => reset(event.message || 'the worker could not start');
  log('model: loading');
  worker.postMessage({ type: 'load' });
  tell();
}

/** Begin loading the speech model now, so it is ready when the recording is. */
export function warmUp() {
  if (canRecognize()) start();
}

/**
 * Turn a recording of one word (Float32Array, 16 000 samples per second) into
 * the model's guesses, best first: [{ text, p }], p being how sure it is (0…1).
 */
export function transcribe(samples) {
  if (!canRecognize()) return Promise.reject(fail('unsupported'));
  start();
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ type: 'transcribe', id, samples }, [samples.buffer]);
  });
}
