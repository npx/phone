// Turns what the speech recogniser heard into a verdict and a hint.
// Pure functions only — no browser APIs — so this file can be tested in Node.

import { LEX, formsOf, ipaOf, keyOf } from './data/lexicon.js';

const NUMBERS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 8: 'eight', 9: 'nine', 10: 'ten' };

/** "The Goal's!" -> "goals", "4" -> "four", "Fish fish" -> "fish" */
export function normalize(text) {
  const t = String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(a|an|the|uh|um) (?=\S)/, '');
  // A learner who repeats the word ("fish fish fish") still said that one word.
  const words = t.split(' ');
  const one = words.every((word) => word === words[0]) ? words[0] : t;
  return NUMBERS[one] ?? one;
}

const VOWELS = ['iː', 'ɪ', 'ʊ', 'uː', 'e', 'ə', 'ɜː', 'ɔː', 'æ', 'ʌ', 'ɑː', 'ɒ', 'ɪə', 'eɪ', 'ʊə', 'ɔɪ', 'əʊ', 'oʊ', 'eə', 'aɪ', 'aʊ', 'i', 'u'];
const CONSONANTS = ['p', 'b', 't', 'd', 'tʃ', 'dʒ', 'k', 'ɡ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'm', 'n', 'ŋ', 'h', 'l', 'r', 'w', 'j'];
export const SYMBOLS = new Set([...VOWELS, ...CONSONANTS]);
const VOWEL_SET = new Set(VOWELS);
const TWO_CHAR = new Set([...SYMBOLS].filter((s) => s.length === 2));

/** Split a transcription into phonemes: "ɡəʊlz" -> ["ɡ", "əʊ", "l", "z"] */
export function tokenize(ipa) {
  const s = ipa.replace(/[ˈˌ.\s]/g, '');
  const out = [];
  for (let i = 0; i < s.length; ) {
    const two = s.slice(i, i + 2);
    if (TWO_CHAR.has(two)) {
      out.push(two);
      i += 2;
    } else {
      out.push(s[i]);
      i += 1;
    }
  }
  return out;
}

const subCost = (a, b) => (a === b ? 0 : VOWEL_SET.has(a) === VOWEL_SET.has(b) ? 1 : 2);

/**
 * Align the phonemes of the target word with those of the heard word.
 * Returns the differences, seen from the target:
 *   { op: 'sub', want, got, at }  a sound was replaced
 *   { op: 'del', want, at }       a sound of the target is missing
 *   { op: 'ins', got, at }        an extra sound was added
 */
export function diffIpa(target, heard) {
  const a = tokenize(target);
  const b = tokenize(heard);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + subCost(a[i - 1], b[j - 1]));
    }
  }
  const ops = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + subCost(a[i - 1], b[j - 1])) {
      if (a[i - 1] !== b[j - 1]) ops.unshift({ op: 'sub', want: a[i - 1], got: b[j - 1], at: i - 1 });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.unshift({ op: 'del', want: a[i - 1], at: i - 1 });
      i--;
    } else {
      ops.unshift({ op: 'ins', got: b[j - 1], at: i });
      j--;
    }
  }
  return { ops, length: a.length };
}

/** Words that differ from `word` by exactly one sound: the likely mix-ups. */
export function neighbors(word, accent = 'uk') {
  const ipa = ipaOf(word, accent);
  return Object.keys(LEX).filter((other) => {
    if (other === word) return false;
    const otherIpa = ipaOf(other, accent);
    return otherIpa !== ipa && diffIpa(ipa, otherIpa).ops.length === 1;
  });
}

/**
 * Compare the recogniser's guesses with the target word.
 *
 *   perfect   the first guess is the target
 *   good      the target is among the guesses, and the first guess is no rival
 *   confused  the first guess is a rival (a word we know is easily mixed up)
 *   miss      the target was not heard at all
 */
export function judge(target, alternatives, rivals = []) {
  const heard = alternatives.map(normalize).filter(Boolean);
  const resolve = (form) => {
    if (formsOf(target).includes(form)) return target;
    return rivals.find((r) => formsOf(r).includes(form)) ?? keyOf(form);
  };
  const keys = heard.map(resolve);
  const top = keys[0] ?? null;
  const at = keys.indexOf(target);

  let verdict;
  if (!heard.length) verdict = 'miss';
  else if (at === 0) verdict = 'perfect';
  else if (top && rivals.includes(top)) verdict = 'confused';
  else if (at > 0) verdict = 'good';
  else verdict = 'miss';

  const pass = verdict === 'perfect' || verdict === 'good';
  return {
    verdict,
    pass,
    heardText: (alternatives[0] ?? '').trim(),
    heardKey: verdict === 'perfect' ? target : top !== target ? top : null,
  };
}

const position = (at, length) => (at === length - 1 ? 'final ' : at === 0 ? 'first ' : '');

/**
 * Explain, sound by sound, how the heard word differs from the target.
 * Returns { lines, focus } where focus is the IPA symbol to work on.
 */
export function explain(target, heardKey, accent = 'uk') {
  const none = { lines: [], focus: null };
  if (!heardKey || heardKey === target) return none;
  const { ops, length } = diffIpa(ipaOf(target, accent), ipaOf(heardKey, accent));
  if (!ops.length || ops.length > 2) return none;

  const lines = ops.map((o) => {
    if (o.op === 'sub') return `You said /${o.got}/ where the word needs /${o.want}/.`;
    if (o.op === 'del') return `The ${position(o.at, length)}/${o.want}/ is missing.`;
    return VOWEL_SET.has(o.got) ? `You added an extra vowel, /${o.got}/.` : `There is an extra /${o.got}/ sound.`;
  });
  const first = ops.find((o) => o.want) ?? null;
  return { lines, focus: first ? first.want : null };
}
