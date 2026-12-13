// Contrast challenges: the list, and one challenge with a Listen and a Speak round.

import { h, fill, icon, meter, shuffle, L1_BADGES, L1_NAMES } from '../ui.js';
import { CATEGORIES, CONTRASTS, contrastById } from '../data/contrasts.js';
import { display } from '../data/lexicon.js';
import { canListen, canSpeak, listenHelp } from '../speech.js';
import { to } from '../routes.js';
import { settings, bestOf, saveBest } from '../store.js';
import { feedback, ipa, listeningStatus, micButton, say } from '../practice.js';

const titleOf = (set) => set.groups[0].map(display).join(' · ');
const forMe = (set) => settings.l1 === 'both' || set.l1.includes(settings.l1);

function badges(set) {
  return h(
    'span',
    { class: 'badges' },
    set.l1.map((l1) => h('span', { class: 'badge', title: `Often hard for ${L1_NAMES[l1]}` }, L1_BADGES[l1])),
  );
}

function bestLine(set) {
  const parts = [
    ['listen', 'ear'],
    ['speak', 'mic'],
  ]
    .map(([mode, iconName]) => {
      const best = bestOf(`${set.id}:${mode}`);
      return best && h('span', { class: 'best', title: `Best ${mode} score` }, icon(iconName), `${best.score}/${best.total}`);
    })
    .filter(Boolean);
  return parts.length ? h('span', { class: 'bests' }, parts) : null;
}

// ---- the list -----------------------------------------------------------------

export function challengesView() {
  return h(
    'div',
    { class: 'view challenges' },
    h(
      'header',
      { class: 'page-head' },
      h('h1', null, 'Challenges'),
      h('p', { class: 'quiet' }, 'Words that are easy to mix up. First train your ear, then say them and see which word the app hears.'),
    ),
    CATEGORIES.map((category) => {
      const sets = CONTRASTS.filter((c) => c.cat === category.id).sort((a, b) => forMe(b) - forMe(a));
      return h(
        'section',
        { class: 'chart-group' },
        h('header', null, h('h2', null, category.title)),
        h(
          'ul',
          { class: 'sets' },
          sets.map((set) =>
            h(
              'li',
              null,
              h(
                'a',
                { class: `set${forMe(set) ? '' : ' dim'}`, href: to.challenge(set.id) },
                h('span', { class: 'set-title' }, titleOf(set)),
                h('span', { class: 'set-label ipa' }, set.label),
                h('span', { class: 'set-meta' }, badges(set), bestLine(set)),
              ),
            ),
          ),
        ),
      );
    }),
  );
}

// ---- listen round ---------------------------------------------------------------

const LISTEN_QUESTIONS = 10;

function makeQuestions(set) {
  const questions = [];
  let pool = [];
  while (questions.length < LISTEN_QUESTIONS) {
    if (!pool.length) pool = shuffle(set.groups);
    const group = pool.pop();
    questions.push({ group, answer: group[Math.floor(Math.random() * group.length)] });
  }
  return questions;
}

function summary({ score, total, onAgain, extra }) {
  const ratio = score / total;
  const headline = ratio === 1 ? 'Perfect round!' : ratio >= 0.8 ? 'Well done!' : ratio >= 0.5 ? 'Getting there.' : 'Keep practising.';
  return h(
    'div',
    { class: 'summary-box' },
    h('p', { class: 'score' }, `${score} / ${total}`),
    h('h2', null, headline),
    extra,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: onAgain }, 'Play again')),
  );
}

function listenRound(set) {
  const box = h('section', { class: 'card run' });
  let questions = [];
  let index = 0;
  let score = 0;
  let picked = null;

  const intro = () => {
    fill(box,
      h('h2', null, 'Train your ear'),
      h('p', null, `You hear one word and choose which one it was. ${LISTEN_QUESTIONS} questions.`),
      !canSpeak() && h('p', { class: 'note' }, 'This browser has no speech output, so the listening round cannot play any words.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', disabled: !canSpeak(), onclick: start }, icon('ear'), 'Start listening')),
    );
  };

  const start = () => {
    questions = makeQuestions(set);
    index = 0;
    score = 0;
    picked = null;
    show();
    say(questions[0].answer);
  };

  const pick = (word) => {
    const { answer } = questions[index];
    if (picked) return say(word); // after answering, the cards replay their word
    picked = word;
    if (word === answer) score++;
    show();
  };

  const next = () => {
    index++;
    picked = null;
    if (index >= questions.length) return finish();
    show();
    say(questions[index].answer);
  };

  const finish = () => {
    saveBest(`${set.id}:listen`, score, questions.length);
    fill(box,
      summary({
        score,
        total: questions.length,
        onAgain: start,
        extra: h('p', null, 'Now try to say the same words yourself.'),
      }),
      h('div', { class: 'actions' }, h('a', { class: 'btn primary', href: to.challenge(set.id, 'speak') }, icon('mic'), 'Go to the speaking round')),
    );
  };

  const show = () => {
    const { group, answer } = questions[index];
    fill(box,
      meter(index + (picked ? 1 : 0), questions.length, 'Questions answered'),
      h('p', { class: 'quiet step' }, `Question ${index + 1} of ${questions.length}`),
      h(
        'div',
        { class: 'play' },
        h('button', { type: 'button', class: 'btn-play', 'aria-label': 'Play the word again', onclick: () => say(answer) }, icon('speaker')),
        h('button', { type: 'button', class: 'btn-chip', onclick: () => say(answer, true) }, 'slow'),
      ),
      h('p', { class: 'prompt' }, picked ? (picked === answer ? 'Correct!' : `It was “${display(answer)}”.`) : 'Which word did you hear?'),
      h(
        'div',
        { class: 'cards' },
        group.map((word) => {
          const mark = !picked ? '' : word === answer ? ' right' : word === picked ? ' wrong' : '';
          return h(
            'button',
            { type: 'button', class: `word-card${mark}`, onclick: () => pick(word) },
            h('span', { class: 'word-text' }, display(word)),
            h('span', { class: 'ipa' }, ipa(word)),
          );
        }),
      ),
      picked && h('p', { class: 'quiet center' }, 'Tap a word to hear it again.'),
      picked && h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', onclick: next }, index + 1 < questions.length ? 'Next' : 'See result', icon('right'))),
    );
  };

  intro();
  return box;
}

// ---- speak round ----------------------------------------------------------------

function speakRound(set) {
  const box = h('section', { class: 'card run' });
  const items = set.groups.flatMap((group) => group.map((target) => ({ group, target })));
  let index = 0;
  let passed = [];
  let last = null;

  const intro = () => {
    fill(box,
      h('h2', null, 'Say it'),
      h('p', null, `Tap the microphone and say the highlighted word once. It stops by itself and shows which word it heard — yours, or the one next to it. ${items.length} words.`),
      !canListen() && h('p', { class: 'note' }, listenHelp()),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', disabled: !canListen(), onclick: start }, icon('mic'), 'Start speaking')),
    );
  };

  const start = () => {
    index = 0;
    passed = items.map(() => false);
    last = null;
    show();
  };

  const next = () => {
    index++;
    last = null;
    if (index >= items.length) return finish();
    show();
  };

  const finish = () => {
    const score = passed.filter(Boolean).length;
    const missed = items.filter((_, i) => !passed[i]).map((item) => item.target);
    saveBest(`${set.id}:speak`, score, items.length);
    fill(box,
      summary({
        score,
        total: items.length,
        onAgain: start,
        extra:
          missed.length > 0 &&
          h(
            'div',
            { class: 'missed' },
            h('p', { class: 'quiet' }, 'Listen to these again:'),
            h(
              'div',
              { class: 'cards' },
              missed.map((word) =>
                h('button', { type: 'button', class: 'word-card', onclick: () => say(word) }, h('span', { class: 'word-text' }, display(word)), h('span', { class: 'ipa' }, ipa(word))),
              ),
            ),
          ),
      }),
    );
  };

  const show = () => {
    const { group, target } = items[index];
    const rivals = group.filter((word) => word !== target);
    const heardRival = last && !last.pass && rivals.includes(last.heardKey) ? last.heardKey : null;
    // Shows the prompt, then what the microphone is doing, then the feedback.
    const status = h('div', { class: 'status-slot' }, last ? feedback(last, target) : h('p', { class: 'prompt' }, 'Tap the microphone and say ', h('strong', null, display(target)), ' once.'));

    fill(box,
      meter(index + (passed[index] ? 1 : 0), items.length, 'Words done'),
      h('p', { class: 'quiet step' }, `Word ${index + 1} of ${items.length}`),
      h(
        'div',
        { class: 'cards' },
        group.map((word) => {
          const mark = word === target ? (last?.pass ? ' target right' : ' target') : word === heardRival ? ' wrong' : '';
          return h(
            'button',
            { type: 'button', class: `word-card${mark}`, 'aria-label': `Listen to "${display(word)}"`, onclick: () => say(word) },
            word === target && h('span', { class: 'tag' }, last?.pass ? 'Heard' : 'Say this'),
            word === heardRival && h('span', { class: 'tag' }, 'I heard'),
            h('span', { class: 'word-text' }, display(word)),
            h('span', { class: 'ipa' }, ipa(word)),
          );
        }),
      ),
      h('p', { class: 'quiet center' }, 'Tap a word to hear it.'),
      h(
        'div',
        { class: 'play' },
        micButton({
          target,
          rivals,
          large: true,
          onState: (state) => fill(status, listeningStatus(state, target)),
          onResult: (result) => {
            last = result;
            if (result.pass) passed[index] = true;
            show();
          },
        }),
      ),
      status,
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: `btn ${passed[index] ? 'primary' : 'ghost'}`, onclick: next }, passed[index] ? (index + 1 < items.length ? 'Next' : 'See result') : 'Skip', icon('right')),
      ),
    );
  };

  intro();
  return box;
}

// ---- one challenge ----------------------------------------------------------------

export function challengeView({ params: [id, mode = 'listen'] }) {
  const set = contrastById(id);
  if (!set) return h('div', { class: 'view' }, h('p', null, 'This challenge does not exist.'), h('a', { href: to.challenges }, 'Back to the challenges'));

  const tab = (name, label, iconName) =>
    h('a', { class: mode === name ? 'on' : '', href: to.challenge(set.id, name), 'aria-current': mode === name ? 'page' : null }, icon(iconName), label);

  return h(
    'article',
    { class: 'view challenge' },
    h('nav', { class: 'crumbs', 'aria-label': 'Challenge navigation' }, h('a', { class: 'btn ghost small', href: to.challenges }, icon('left'), 'All challenges'), badges(set)),
    h('header', { class: 'page-head' }, h('p', { class: 'kind ipa' }, set.label), h('h1', null, titleOf(set)), h('p', null, set.note)),
    h('div', { class: 'segmented tabs' }, tab('listen', 'Listen', 'ear'), tab('speak', 'Speak', 'mic')),
    mode === 'speak' ? speakRound(set) : listenRound(set),
  );
}
