// One sound: how to make it, advice for the learner's language, practice words.

import { h, fill, icon, L1_NAMES } from '../ui.js';
import { PHONEMES, phonemeById, parseWord, symbolOf } from '../data/phonemes.js';
import { CONTRASTS } from '../data/contrasts.js';
import { display } from '../data/lexicon.js';
import { canListen, listenHelp } from '../speech.js';
import { to } from '../routes.js';
import { neighbors } from '../score.js';
import { settings, markWord, wordStatus, isLearned, setLearned } from '../store.js';
import { feedback, ipa, listenButtons, listeningStatus, micButton } from '../practice.js';

/** How many practice words must be said correctly before a sound counts as learned. */
const needed = (phoneme) => Math.min(3, phoneme.words.length);

function wordRow(phoneme, marked, onPass) {
  const { word, parts } = parseWord(marked);
  const shown = display(word);
  // Re-apply the capital letter of proper nouns to the highlighted spelling.
  const spelled = parts.map(([text, hot], i) => {
    const value = i === 0 && shown[0] !== word[0] ? shown[0] + text.slice(1) : text;
    return hot ? h('mark', null, value) : value;
  });

  const status = h('span', { class: 'word-status' });
  const result = h('div', { class: 'word-result' });
  const showStatus = () => {
    fill(status, wordStatus(phoneme.id, word) ? icon('check') : '');
    row.classList.toggle('passed', !!wordStatus(phoneme.id, word));
  };

  const row = h(
    'li',
    { class: 'word' },
    h('div', { class: 'word-main' }, h('span', { class: 'word-text' }, h('span', null, spelled), status), h('span', { class: 'ipa' }, ipa(word))),
    h(
      'div',
      { class: 'word-actions' },
      listenButtons(word),
      canListen() &&
        micButton({
          target: word,
          rivals: neighbors(word, settings.accent),
          onState: (state) => fill(result, listeningStatus(state, word)),
          onResult: (verdict) => {
            if (verdict.pass) markWord(phoneme.id, word, verdict.verdict);
            fill(result, feedback(verdict, word, { lesson: phoneme.id }));
            showStatus();
            if (verdict.pass) onPass();
          },
        }),
    ),
    result,
  );
  showStatus();
  return row;
}

export function lessonView({ params: [id] }) {
  const phoneme = phonemeById(id);
  if (!phoneme) return h('div', { class: 'view' }, h('p', null, 'This sound does not exist.'), h('a', { href: to.home }, 'Back to the chart'));

  const index = PHONEMES.indexOf(phoneme);
  const previous = PHONEMES[index - 1];
  const next = PHONEMES[index + 1];
  const symbol = symbolOf(phoneme, settings.accent);
  const languages = settings.l1 === 'both' ? ['ja', 'zh'] : [settings.l1];
  const related = CONTRASTS.filter((c) => c.focus.includes(phoneme.id));
  const passed = () => phoneme.words.filter((w) => wordStatus(phoneme.id, parseWord(w).word)).length;

  const state = h('div', { class: 'lesson-state' });
  const showState = () => {
    const learned = isLearned(phoneme.id);
    fill(state,
      learned
        ? h('p', { class: 'learned-note' }, icon('check'), 'You have learned this sound.')
        : h(
            'p',
            { class: 'quiet' },
            canListen()
              ? `Say ${needed(phoneme)} of the words correctly to complete this sound (${passed()} so far).`
              : 'Listen and repeat each word, then mark the sound as learned.',
          ),
      h(
        'div',
        { class: 'lesson-next' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn ghost',
            onclick: () => {
              setLearned(phoneme.id, !learned);
              showState();
            },
          },
          learned ? 'Mark as not learned' : 'Mark as learned',
        ),
        next
          ? h('a', { class: `btn ${learned ? 'primary' : ''}`, href: to.sound(next.id) }, 'Next sound ', h('span', { class: 'ipa' }, `/${symbolOf(next, settings.accent)}/`), icon('right'))
          : h('a', { class: `btn ${learned ? 'primary' : ''}`, href: to.challenges }, 'Go to the challenges', icon('right')),
      ),
    );
  };
  const onPass = () => {
    if (!isLearned(phoneme.id) && passed() >= needed(phoneme)) setLearned(phoneme.id, true);
    showState();
  };
  showState();

  return h(
    'article',
    { class: `view lesson ${phoneme.group}` },
    h(
      'nav',
      { class: 'crumbs', 'aria-label': 'Lesson navigation' },
      h('a', { class: 'btn ghost small', href: to.home }, icon('left'), 'All sounds'),
      h('span', { class: 'quiet' }, `${index + 1} / ${PHONEMES.length}`),
      h(
        'span',
        { class: 'pager' },
        previous ? h('a', { class: 'btn-round', href: to.sound(previous.id), 'aria-label': 'Previous sound' }, icon('left')) : h('span', { class: 'btn-round off' }, icon('left')),
        next ? h('a', { class: 'btn-round', href: to.sound(next.id), 'aria-label': 'Next sound' }, icon('right')) : h('span', { class: 'btn-round off' }, icon('right')),
      ),
    ),

    h(
      'header',
      { class: 'hero' },
      h('div', { class: 'hero-symbol ipa', 'aria-hidden': 'true' }, symbol),
      h(
        'div',
        { class: 'hero-text' },
        h('p', { class: 'kind' }, phoneme.kind),
        h('h1', null, 'The sound ', h('span', { class: 'ipa' }, `/${symbol}/`)),
        h('ul', { class: 'chips' }, phoneme.chips.map((chip) => h('li', null, chip))),
      ),
    ),

    h(
      'section',
      { class: 'card' },
      h('h2', null, 'How to make it'),
      h('p', null, phoneme.how),
      settings.accent === 'us' && phoneme.usNote && h('p', { class: 'note' }, phoneme.usNote),
      languages.map((l1) => h('p', { class: 'l1-tip' }, h('strong', null, `For ${L1_NAMES[l1]}: `), phoneme[l1])),
    ),

    h(
      'section',
      { class: 'card' },
      h('h2', null, 'Practice words'),
      h('p', { class: 'quiet' }, canListen() ? 'Listen first. Then tap the microphone, wait for “Listening”, and say the word once. It stops by itself and tells you what it heard.' : 'Listen, then repeat each word aloud.'),
      !canListen() && h('p', { class: 'note' }, listenHelp()),
      h('ul', { class: 'words' }, phoneme.words.map((marked) => wordRow(phoneme, marked, onPass))),
      state,
    ),

    related.length > 0 &&
      h(
        'section',
        { class: 'card' },
        h('h2', null, 'Challenges with this sound'),
        h(
          'ul',
          { class: 'links' },
          related.map((c) => h('li', null, h('a', { href: to.challenge(c.id) }, h('strong', null, c.groups[0].map(display).join(' · ')), h('span', { class: 'quiet' }, c.label), icon('right')))),
        ),
      ),
  );
}
