import test from 'node:test';
import assert from 'node:assert/strict';
import { diffIpa, explain, judge, neighbors, normalize, tokenize } from '../js/score.js';

test('normalize cleans recogniser output', () => {
  assert.equal(normalize(' Pool. '), 'pool');
  assert.equal(normalize("Goal's"), 'goals');
  assert.equal(normalize('4'), 'four');
  assert.equal(normalize('the ghost'), 'ghost');
  assert.equal(normalize("They're"), 'theyre');
  assert.equal(normalize('Fish fish fish.'), 'fish');
  assert.equal(normalize('go all'), 'go all');
});

test('tokenize splits a transcription into phonemes', () => {
  assert.deepEqual(tokenize('ɡəʊlz'), ['ɡ', 'əʊ', 'l', 'z']);
  assert.deepEqual(tokenize('ˈtiːtʃə'), ['t', 'iː', 'tʃ', 'ə']);
  assert.deepEqual(tokenize('həˈləʊ'), ['h', 'ə', 'l', 'əʊ']);
  assert.deepEqual(tokenize('ˈjuːʒuəli'), ['j', 'uː', 'ʒ', 'u', 'ə', 'l', 'i']);
});

test('diffIpa finds substitutions, missing and extra sounds', () => {
  assert.deepEqual(diffIpa('puːl', 'pʊl').ops, [{ op: 'sub', want: 'uː', got: 'ʊ', at: 1 }]);
  assert.deepEqual(diffIpa('ɡəʊlz', 'ɡəʊl').ops, [{ op: 'del', want: 'z', at: 3 }]);
  assert.deepEqual(diffIpa('spɔːt', 'səpɔːt').ops, [{ op: 'ins', got: 'ə', at: 1 }]);
  assert.deepEqual(diffIpa('θɪŋk', 'θɪŋk').ops, []);
});

test('judge: the first guess decides', () => {
  assert.equal(judge('pool', ['pool', 'pull'], ['pull', 'poor']).verdict, 'perfect');
  assert.equal(judge('pool', ['Pull', 'pool'], ['pull', 'poor']).verdict, 'confused');
  assert.equal(judge('pool', ['paul', 'pool'], ['pull', 'poor']).verdict, 'good');
  assert.equal(judge('pool', ['table'], ['pull', 'poor']).verdict, 'miss');
});

test('judge accepts homophones and reports the rival that was heard', () => {
  assert.equal(judge('see', ['sea'], ['she']).verdict, 'perfect');
  assert.equal(judge('poor', ['pour'], ['pool', 'pull']).verdict, 'perfect');
  assert.equal(judge('four', ['4']).verdict, 'perfect');
  const result = judge('right', ['light'], ['light']);
  assert.equal(result.verdict, 'confused');
  assert.equal(result.heardKey, 'light');
  assert.equal(result.pass, false);
});

test('explain names the sound to work on', () => {
  assert.deepEqual(explain('think', 'sink'), { lines: ['You said /s/ where the word needs /θ/.'], focus: 'θ' });
  assert.deepEqual(explain('goals', 'goal'), { lines: ['The final /z/ is missing.'], focus: 'z' });
  assert.deepEqual(explain('goal', 'go'), { lines: ['The final /l/ is missing.'], focus: 'l' });
  assert.deepEqual(explain('sport', 'support').lines, ['You added an extra vowel, /ə/.']);
  assert.deepEqual(explain('pool', 'pool'), { lines: [], focus: null });
  assert.deepEqual(explain('pool', null), { lines: [], focus: null });
});

test('explain follows the chosen accent', () => {
  assert.equal(explain('coat', 'caught', 'us').lines[0], 'You said /ɔː/ where the word needs /oʊ/.');
});

test('neighbors lists words one sound away', () => {
  const near = neighbors('sit');
  assert.ok(near.includes('seat'));
  assert.ok(near.includes('hit'));
  assert.ok(!near.includes('sit'));
  assert.ok(!near.includes('goal'));
});
