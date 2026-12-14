// Checks the lesson data for mistakes:  node tools/check-data.mjs

import { existsSync } from 'node:fs';
import { LEX, has, ipaOf } from '../js/data/lexicon.js';
import { PHONEMES, parseWord } from '../js/data/phonemes.js';
import { CONTRASTS } from '../js/data/contrasts.js';
import { SYMBOLS, tokenize } from '../js/score.js';

const problems = [];
const problem = (message) => problems.push(message);

// Every transcription uses only known symbols.
for (const [word, entry] of Object.entries(LEX)) {
  for (const accent of ['uk', 'us']) {
    const unknown = tokenize(entry[accent]).filter((symbol) => !SYMBOLS.has(symbol));
    if (unknown.length) problem(`${word} (${accent}) /${entry[accent]}/ has unknown symbols: ${unknown.join(' ')}`);
  }
}

// No spelling belongs to two different words.
const owner = new Map();
for (const [word, entry] of Object.entries(LEX)) {
  for (const form of entry.forms) {
    if (owner.has(form)) problem(`"${form}" is listed for both "${owner.get(form)}" and "${word}"`);
    owner.set(form, word);
  }
}

// Every lesson has words that exist and contain its sound.
if (PHONEMES.length !== 44) problem(`expected 44 phonemes, found ${PHONEMES.length}`);
if (new Set(PHONEMES.map((p) => p.id)).size !== PHONEMES.length) problem('duplicate phoneme id');
for (const p of PHONEMES) {
  for (const field of ['how', 'ja', 'zh', 'kind']) if (!p[field]) problem(`/${p.sym}/ has no "${field}"`);
  for (const marked of p.words) {
    const { word, parts } = parseWord(marked);
    if (!parts.some(([, hot]) => hot)) problem(`/${p.sym}/ word "${marked}" has no highlighted letters`);
    if (!has(word)) {
      problem(`/${p.sym}/ word "${word}" is not in the lexicon`);
      continue;
    }
    // US transcriptions may spell the sound differently (əʊ -> oʊ, ɒ -> ɑː, ɪə -> ɪr).
    if (!tokenize(ipaOf(word, 'uk')).includes(p.sym)) problem(`"${word}" /${ipaOf(word, 'uk')}/ does not contain /${p.sym}/`);
    if (p.us && !ipaOf(word, 'us').includes(p.us)) problem(`"${word}" (us) /${ipaOf(word, 'us')}/ does not contain /${p.us}/`);
  }
}

// Every challenge uses known words and sounds, and its groups can be told apart.
const ids = new Set(PHONEMES.map((p) => p.id));
for (const set of CONTRASTS) {
  for (const id of set.focus) if (!ids.has(id)) problem(`${set.id}: unknown phoneme "${id}"`);
  for (const group of set.groups) {
    for (const word of group) if (!has(word)) problem(`${set.id}: "${word}" is not in the lexicon`);
    for (const accent of ['uk', 'us']) {
      const seen = new Map();
      for (const word of group.filter(has)) {
        const ipa = ipaOf(word, accent);
        if (seen.has(ipa)) console.warn(`note: ${set.id}: "${seen.get(ipa)}" and "${word}" sound the same in ${accent} (/${ipa}/)`);
        seen.set(ipa, word);
      }
    }
  }
}

// Every word should have a recording; without one the browser's voice reads it.
const silent = Object.keys(LEX).flatMap((word) => ['uk', 'us'].filter((accent) => !existsSync(new URL(`../audio/${accent}/${word}.mp3`, import.meta.url))).map((accent) => `${accent}/${word}`));
if (silent.length) console.warn(`note: ${silent.length} recordings are missing (tools/make-clips.mjs makes them): ${silent.slice(0, 12).join(', ')}${silent.length > 12 ? ', …' : ''}`);

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`✓ ${PHONEMES.length} phonemes, ${Object.keys(LEX).length} words, ${CONTRASTS.length} challenges — all consistent`);
