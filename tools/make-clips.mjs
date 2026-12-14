// Makes the recorded words in audio/uk and audio/us from the lexicon.
//
// The clips are generated with Kokoro (https://github.com/hexgrad/kokoro), an
// open text-to-speech model, from the phonetic spelling in js/data/lexicon.js.
// A speech recogniser (Whisper) then listens to every clip. A clip it does not
// understand is generated again in a slightly different way, then judged by a
// larger recogniser, and at last spoken by the accent's second voice.
//
// The app itself needs none of this. To run it, install the two libraries in
// this folder without adding them to package.json, and delete node_modules
// again afterwards:
//
//   npm install --no-save kokoro-js @breezystack/lamejs
//   node tools/make-clips.mjs              # only the missing clips
//   node tools/make-clips.mjs --force      # all clips again
//   node tools/make-clips.mjs tile smile   # only these words
//
// The first run downloads the voice model and the recognisers (about 700 MB)
// into node_modules. A report of what was heard is written to clips-report.json
// in the folder the script is started from.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';
import { pipeline } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import { LEX, ipaOf } from '../js/data/lexicon.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Per accent: the voice of nearly all words, then the one that takes over a word
// the first voice cannot say clearly. All four pause before the cut (see below).
const VOICES = { uk: ['bm_george', 'bm_lewis'], us: ['af_bella', 'af_heart'] };
const RATE = 24000;
const FRAME = 240; // 10 ms

// ---- phonetic spelling ------------------------------------------------------

const VOWELS = 'AIWYOQaæɑɒɔəɛɜɪʊʌiuᵊ';

/**
 * The app's IPA -> the alphabet Kokoro was trained on: one capital letter per
 * diphthong, no length marks in American English, and the stress mark directly
 * in front of the vowel (https://github.com/hexgrad/misaki/blob/main/EN_PHONES.md).
 */
export function toKokoro(ipa, accent) {
  let s = ipa.replace(/g/g, 'ɡ').replace(/tʃ/g, 'ʧ').replace(/dʒ/g, 'ʤ').replace(/r/g, 'ɹ');
  s = s.replace(/eɪ/g, 'A').replace(/aɪ/g, 'I').replace(/aʊ/g, 'W').replace(/ɔɪ/g, 'Y');
  if (accent === 'uk') s = s.replace(/əʊ/g, 'Q').replace(/eə/g, 'ɛː').replace(/e/g, 'ɛ').replace(/æ/g, 'a');
  else s = s.replace(/oʊ|əʊ/g, 'O').replace(/e/g, 'ɛ').replace(/ː/g, '');

  const out = [];
  let mark = '';
  for (const ch of s) {
    if (ch === 'ˈ' || ch === 'ˌ') mark = ch;
    else if (mark && VOWELS.includes(ch)) (out.push(mark, ch), (mark = ''));
    else out.push(ch);
  }
  if (!out.includes('ˈ')) {
    // A word of one syllable is stressed too.
    let at = out.findIndex((ch) => VOWELS.includes(ch) && ch !== 'ə' && ch !== 'ᵊ');
    if (at < 0) at = out.findIndex((ch) => VOWELS.includes(ch));
    if (at >= 0) out.splice(at, 0, 'ˈ');
  }
  return out.join('');
}

// ---- cutting the word out of a phrase ---------------------------------------

/** Loudness in dB of consecutive 10 ms frames. */
function loudness(samples) {
  const out = [];
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) {
    let sum = 0;
    for (let j = i; j < i + FRAME; j++) sum += samples[j] * samples[j];
    out.push(10 * Math.log10(sum / FRAME + 1e-10));
  }
  return out;
}

/** Silent stretches of at least 40 ms as [{from, to}], counted in frames. */
function silences(db, floor = -50, shortest = 4) {
  const out = [];
  let start = -1;
  for (let i = 0; i <= db.length; i++) {
    if (i < db.length && db[i] < floor) {
      if (start < 0) start = i;
      continue;
    }
    if (start >= 0 && i - start >= shortest) out.push({ from: start, to: i });
    start = -1;
  }
  return out;
}

// Kokoro garbles a word that it has to say alone, but says it well at the end
// of a phrase. So it says "The word is: tile." and the word is cut out at the
// pause after the colon. Not every voice pauses there; the ones in VOICES do.
const PHRASES = {
  word: (accent) => `ðə wˈɜ${accent === 'uk' ? 'ː' : 'ɹ'}d ɪz: `,
  say: (accent) => `sˈA ðə wˈɜ${accent === 'uk' ? 'ː' : 'ɹ'}d: `,
};

let tts;

async function sayInPhrase(phonemes, accent, voice, { phrase = 'word', speed = 1 } = {}) {
  const { input_ids } = tts.tokenizer(`${PHRASES[phrase](accent)}${phonemes}.`, { truncation: true });
  const raw = (await tts.generate_from_ids(input_ids, { voice, speed })).audio;
  const db = loudness(raw);
  let end = db.length;
  while (end > 0 && db[end - 1] < -50) end--;
  let begin = 0;
  while (begin < end && db[begin] < -50) begin++;

  // The longest silence after the first 0.4 s is the pause before the word.
  const pauses = silences(db.slice(0, end)).filter((gap) => gap.from > begin + 40);
  pauses.sort((a, b) => b.to - b.from - (a.to - a.from));
  const pause = pauses[0];
  if (!pause || pause.to - pause.from < 8) return null;

  const from = Math.max(pause.from * FRAME, pause.to * FRAME - 0.03 * RATE);
  const to = Math.min(raw.length, end * FRAME + 0.08 * RATE);
  const clip = raw.slice(from, to);
  let peak = 0;
  for (const v of clip) peak = Math.max(peak, Math.abs(v));
  const fade = 0.01 * RATE;
  for (let i = 0; i < clip.length; i++) {
    const edge = Math.min(1, i / fade, (clip.length - 1 - i) / fade);
    clip[i] = (clip[i] / (peak || 1)) * 0.89 * edge;
  }
  return clip;
}

// ---- checking and saving ----------------------------------------------------

const EARS = ['onnx-community/whisper-base.en', 'onnx-community/whisper-small.en'];
const ears = [];
const NUMBERS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' };

/** What Whisper hears in a clip, in lower case without punctuation. `which` 1 is the larger model. */
async function hear(clip, which = 0) {
  ears[which] ??= await pipeline('automatic-speech-recognition', EARS[which], { dtype: 'q8', device: 'cpu' });
  const length = Math.floor((clip.length * 16000) / RATE);
  const padded = new Float32Array(length + 16000); // half a second of silence on both sides
  for (let i = 0; i < length; i++) {
    const x = (i * RATE) / 16000;
    const a = Math.floor(x);
    padded[i + 8000] = (clip[a] ?? 0) * (1 - (x - a)) + (clip[a + 1] ?? 0) * (x - a);
  }
  const { text } = await ears[which](padded, { max_new_tokens: 12 });
  return text.toLowerCase().replace(/\d+/g, (n) => NUMBERS[n] ?? n).replace(/[^a-z0-9' -]/g, '').trim();
}

function mp3(clip) {
  const encoder = new Mp3Encoder(1, RATE, 64);
  const pcm = Int16Array.from(clip, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
  const parts = [];
  for (let i = 0; i < pcm.length; i += 1152) parts.push(Buffer.from(encoder.encodeBuffer(pcm.subarray(i, i + 1152))));
  parts.push(Buffer.from(encoder.flush()));
  return Buffer.concat(parts);
}

const ATTEMPTS = [
  { phrase: 'word', speed: 1 },
  { phrase: 'word', speed: 0.9 },
  { phrase: 'say', speed: 1 },
  { phrase: 'word', speed: 1.1 },
  { phrase: 'say', speed: 0.9 },
  { phrase: 'word', speed: 0.8 },
];

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const only = args.filter((arg) => !arg.startsWith('--'));
  const words = only.length ? only : Object.keys(LEX);
  const unknown = words.filter((word) => !LEX[word]);
  if (unknown.length) throw new Error(`not in the lexicon: ${unknown.join(', ')}`);

  tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });

  const reportFile = join(process.cwd(), 'clips-report.json');
  const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {};
  let made = 0;
  let bytes = 0;
  for (const accent of ['uk', 'us']) {
    mkdirSync(join(ROOT, 'audio', accent), { recursive: true });
    for (const word of words) {
      const file = join(ROOT, 'audio', accent, `${word}.mp3`);
      if (!force && existsSync(file)) continue;
      const phonemes = toKokoro(ipaOf(word, accent), accent);
      const right = (heard) => LEX[word].forms.includes(heard);
      const notes = [];
      let kept = null;
      let spare = null; // what is used when no listener understands any clip
      for (const voice of VOICES[accent]) {
        const clips = [];
        for (const attempt of ATTEMPTS) {
          const clip = await sayInPhrase(phonemes, accent, voice, attempt);
          if (!clip) continue;
          const heard = await hear(clip);
          notes.push(heard);
          clips.push(clip);
          spare ??= { clip, voice, by: 'nobody' };
          if (right(heard)) kept = { clip, voice, by: 'the first listener' };
          if (kept) break;
        }
        // Whisper's small model mishears many short words; ask the larger one before giving up on a voice.
        for (const clip of kept ? [] : clips.slice(0, 3)) {
          const heard = await hear(clip, 1);
          notes.push(`${heard} (2nd)`);
          if (right(heard)) kept = { clip, voice, by: 'the second listener' };
          if (kept) break;
        }
        if (kept) break;
        notes.push('—');
      }
      const use = kept ?? spare;
      if (!use) {
        report[`${accent}/${word}`] = { phonemes, failed: true };
        console.log(`✗ ${accent} ${word} /${phonemes}/: no voice paused before the word`);
        continue;
      }
      const data = mp3(use.clip);
      writeFileSync(file, data);
      made++;
      bytes += data.length;
      report[`${accent}/${word}`] = { phonemes, voice: use.voice, understoodBy: use.by, seconds: +(use.clip.length / RATE).toFixed(2), heard: notes };
      const other = use.voice === VOICES[accent][0] ? '' : ` [${use.voice}]`;
      console.log(`${kept ? '✓' : '?'} ${accent} ${word.padEnd(10)} /${phonemes}/${other} ${kept && use.by === 'the first listener' && !other ? '' : `heard: ${notes.join(' | ')}`}`);
      writeFileSync(reportFile, JSON.stringify(report, null, 1));
    }
  }
  const all = Object.entries(report);
  console.log(`\n${made} clips written (${(bytes / 1e6).toFixed(1)} MB). Understood: ${all.filter(([, r]) => r.understoodBy && r.understoodBy !== 'nobody').length} of ${all.length}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
