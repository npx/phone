// Home screen: the chart of all 44 sounds, with progress.

import { h, icon, meter, segmented } from '../ui.js';
import { to } from '../routes.js';
import { GROUPS, PHONEMES, parseWord, symbolOf } from '../data/phonemes.js';
import { settings, saveSettings, isLearned, isStarted } from '../store.js';

function setupCard(rerender) {
  return h(
    'section',
    { class: 'card setup' },
    h('h2', null, 'Set up your practice'),
    h(
      'div',
      { class: 'field' },
      h('span', { class: 'field-label' }, 'I want to sound'),
      segmented('Accent', [['uk', 'British'], ['us', 'American']], settings.accent, (accent) => {
        saveSettings({ accent, voice: '' });
        rerender();
      }),
    ),
    h(
      'div',
      { class: 'field' },
      h('span', { class: 'field-label' }, 'My first language is'),
      segmented('First language', [['ja', '日本語'], ['zh', '中文'], ['both', 'Other']], settings.l1, (l1) => saveSettings({ l1 })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'btn primary',
        onclick: () => {
          saveSettings({ setupDone: true });
          rerender();
        },
      },
      'Start learning',
    ),
  );
}

function cell(phoneme) {
  const state = isLearned(phoneme.id) ? 'learned' : isStarted(phoneme.id) ? 'started' : 'new';
  const keyword = parseWord(phoneme.words[0]).word;
  const stateLabel = { learned: ', learned', started: ', started', new: '' }[state];
  return h(
    'a',
    {
      class: `cell ${phoneme.group} ${state}`,
      href: to.sound(phoneme.id),
      'aria-label': `${phoneme.kind}, as in ${keyword}${stateLabel}`,
    },
    state === 'learned' && h('span', { class: 'cell-badge' }, icon('check')),
    h('span', { class: 'cell-symbol ipa' }, symbolOf(phoneme, settings.accent)),
    h('span', { class: 'cell-word' }, keyword),
  );
}

export function chartView({ rerender }) {
  const learned = PHONEMES.filter((p) => isLearned(p.id)).length;
  const next = PHONEMES.find((p) => !isLearned(p.id));

  const summary = h(
    'section',
    { class: 'card summary' },
    h(
      'div',
      { class: 'summary-text' },
      h('h1', null, 'The 44 sounds of English'),
      h('p', { class: 'quiet' }, `${learned} of ${PHONEMES.length} learned`),
      meter(learned, PHONEMES.length, 'Sounds learned'),
    ),
    next
      ? h(
          'a',
          { class: 'btn primary', href: to.sound(next.id) },
          learned ? 'Continue with ' : 'Start with ',
          h('span', { class: 'ipa' }, `/${symbolOf(next, settings.accent)}/`),
          icon('right'),
        )
      : h('a', { class: 'btn primary', href: to.challenges }, 'All learned — try the challenges', icon('right')),
  );

  return h(
    'div',
    { class: 'view chart' },
    !settings.setupDone && setupCard(rerender),
    summary,
    GROUPS.map((group) =>
      h(
        'section',
        { class: 'chart-group' },
        h('header', null, h('h2', null, group.title), h('p', { class: 'quiet' }, group.hint)),
        h('div', { class: 'grid' }, PHONEMES.filter((p) => p.group === group.id).map(cell)),
      ),
    ),
  );
}
