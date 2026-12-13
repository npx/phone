// A background worker that turns a short recording of one word into text with
// a small Whisper speech model. The model runs on this device (WebAssembly);
// the recording never leaves it. The library and the model are downloaded once
// and then kept by the browser.
//
// Messages in:   { type: 'load' }
//                { type: 'transcribe', id, samples }   samples: Float32Array, 16 kHz
// Messages out:  { type: 'progress', loaded, total }
//                { type: 'ready', seconds }
//                { type: 'result', id, guesses: [{ text, p }], seconds }   best guess first
//                { type: 'error', id?, message }

const LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODEL = 'onnx-community/whisper-tiny.en';

// What the model is given before it writes the first word.
const START = [50257, 50362]; // <|startoftranscript|> <|notimestamps|>
const END = 50256; // <|endoftext|>

// A first guess much less likely than the best one is not worth finishing.
const WORTH = 0.1;
const MOST_GUESSES = 6;
// About how many bytes the model files have, so the progress does not jump
// back when the next file is announced.
const EXPECTED_BYTES = 44e6;

let ready = null;

function load() {
  ready ??= (async () => {
    const began = Date.now();
    const library = await import(LIBRARY);
    // Add up the files as they arrive, for one progress number.
    const files = new Map();
    const transcriber = await library.pipeline('automatic-speech-recognition', MODEL, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (event) => {
        if (event?.status !== 'progress' || !event.file || !event.total) return;
        files.set(event.file, [event.loaded ?? 0, event.total]);
        let loaded = 0;
        let total = 0;
        for (const [l, t] of files.values()) {
          loaded += l;
          total += t;
        }
        postMessage({ type: 'progress', loaded, total: Math.max(total, EXPECTED_BYTES) });
      },
    });
    const { tokenizer } = transcriber;
    // The list of guesses needs the model's inner parts. If this version of
    // the library is built differently, fall back to its one plain answer.
    const ranked = tokenizer.decode(START) === '<|startoftranscript|><|notimestamps|>' && typeof transcriber.model?.sessions?.model?.run === 'function';
    postMessage({ type: 'ready', seconds: (Date.now() - began) / 1000 });
    return { transcriber, Tensor: library.Tensor, ranked };
  })();
  ready.catch(() => (ready = null)); // let the next attempt try again
  return ready;
}

const dispose = (tensors) => {
  for (const tensor of Object.values(tensors ?? {})) tensor?.dispose?.();
};

/**
 * The model's guesses for a recording of one word, best first, each with the
 * probability the model gave it.
 *
 * Whisper writes text piece by piece. For one word the first piece decides
 * almost everything, so we look at how likely every possible first piece is,
 * keep the few likely ones, and let the model finish each of them.
 */
async function rankedGuesses({ transcriber, Tensor }, samples) {
  const { model, processor, tokenizer } = transcriber;
  const inputs = await processor(samples);
  const encoded = await model.sessions.model.run({ input_features: inputs.input_features });
  const heard = encoded.last_hidden_state instanceof Tensor ? encoded.last_hidden_state : new Tensor(encoded.last_hidden_state);

  // How likely is each next piece, after the pieces in `ids`?
  const next = async (ids) => {
    const output = await model({
      encoder_outputs: heard,
      decoder_input_ids: new Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    });
    const [, length, vocabulary] = output.logits.dims;
    const scores = Float32Array.from(output.logits.data.subarray((length - 1) * vocabulary, length * vocabulary));
    dispose(output); // each answer carries megabytes of working memory
    return scores;
  };
  const best = (scores) => {
    let at = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[at]) at = i;
    return at;
  };

  try {
    const scores = await next(START);
    const top = scores[best(scores)];
    let sum = 0;
    for (const score of scores) sum += Math.exp(score - top);
    const likely = [];
    for (let id = 0; id < scores.length; id++) {
      const p = Math.exp(scores[id] - top) / sum;
      if (p >= 0.002 && id !== END) likely.push([id, p]);
    }
    likely.sort((a, b) => b[1] - a[1]);

    const guesses = new Map(); // the word in small letters → { text, p }
    let strongest = 0;
    for (const [first, p] of likely.slice(0, 24)) {
      if (!/[a-z]/i.test(tokenizer.decode([first]))) continue; // "[", "(" and the like
      if (p < strongest * WORTH || guesses.size >= MOST_GUESSES) break;
      strongest ||= p;
      // Let the model finish the word.
      const ids = [...START, first];
      for (let i = 0; i < 4; i++) {
        const piece = best(await next(ids));
        if (piece === END || !/[a-z']/i.test(tokenizer.decode([piece]))) break;
        ids.push(piece);
      }
      const text = tokenizer.decode(ids.slice(START.length)).trim();
      const key = text.toLowerCase().replace(/[^a-z' ]/g, '');
      const same = guesses.get(key);
      if (same) same.p += p;
      else guesses.set(key, { text, p });
    }
    return [...guesses.values()].sort((a, b) => b.p - a.p);
  } finally {
    dispose(inputs);
    dispose(encoded);
    if (heard !== encoded.last_hidden_state) heard.dispose?.();
  }
}

async function plainGuess({ transcriber }, samples) {
  const output = await transcriber(samples, { max_new_tokens: 16 });
  const text = (Array.isArray(output) ? output[0]?.text : output?.text) ?? '';
  return text.trim() ? [{ text: text.trim(), p: 1 }] : [];
}

onmessage = async ({ data }) => {
  try {
    const loaded = await load();
    if (data.type !== 'transcribe') return;
    const began = Date.now();
    let guesses;
    if (loaded.ranked) {
      try {
        guesses = await rankedGuesses(loaded, data.samples);
      } catch (problem) {
        loaded.ranked = false;
        postMessage({ type: 'note', message: `ranked guesses failed (${String(problem?.message ?? problem).slice(0, 120)}), using the plain answer` });
      }
    }
    guesses ??= await plainGuess(loaded, data.samples);
    postMessage({ type: 'result', id: data.id, guesses, seconds: (Date.now() - began) / 1000 });
  } catch (problem) {
    postMessage({ type: 'error', id: data.id, message: String(problem?.message ?? problem) });
  }
};
