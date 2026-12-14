// Building blocks shared by lessons and challenges:
// "listen" buttons, the microphone button and the feedback box.

import { h, icon, L1_NAMES } from './ui.js';
import { to } from './routes.js';
import { sayWord, listen, stopListening, canListen } from './speech.js';
import { judge, explain } from './score.js';
import { MODEL_SIZE } from './recognizer.js';
import { ipaOf, display } from './data/lexicon.js';
import { phonemeBySymbol } from './data/phonemes.js';
import { settings } from './store.js';

export const say = (word, slow = false) => sayWord(word, { slow, text: display(word) });
export const ipa = (word) => `/${ipaOf(word, settings.accent)}/`;

/** Speaker button plus a "slow" button for one word. */
export function listenButtons(word) {
  return [
    h('button', { type: 'button', class: 'btn-round', 'aria-label': `Listen to "${display(word)}"`, onclick: () => say(word) }, icon('speaker')),
    h('button', { type: 'button', class: 'btn-chip', 'aria-label': `Listen to "${display(word)}" slowly`, onclick: () => say(word, true) }, 'slow'),
  ];
}

const ERRORS = {
  'no-speech': 'I did not hear anything. Tap the microphone, wait for “Listening”, then say the word once.',
  'not-allowed': 'The microphone is blocked. Allow the microphone (and speech recognition, if asked) for this site, then try again.',
  'service-not-allowed': 'Speech recognition is switched off on this device. On an iPhone or iPad, turn on Dictation in Settings → General → Keyboard, then reload this page.',
  'audio-capture': 'No microphone was found on this device.',
  network: 'Speech recognition needs an internet connection. Check your connection and try again.',
  'language-not-supported': 'This browser cannot recognise English speech.',
  dismissed: 'The microphone request was closed. Tap the microphone again and allow it.',
  unsupported: 'The microphone check is not available here.',
  model: 'The speech check could not be loaded. Check your internet connection, then try again.',
};

/** What the microphone is doing right now, as a line for the learner. */
export function listeningStatus({ state, text, progress }, target) {
  if (state === 'cancelled') return null;
  const word = h('strong', null, `“${display(target)}”`);
  const line =
    state === 'starting'
      ? 'Starting the microphone… If your browser asks, allow it.'
      : state === 'thinking'
        ? progress == null
          ? 'Checking what you said…'
          : `Getting the speech check ready (downloaded once, about ${MODEL_SIZE}): ${Math.round(progress * 100)}%`
        : state === 'hearing' && text
          ? ['I hear: ', h('strong', null, `“${text}”`)]
          : state === 'hearing'
            ? 'I can hear you…'
            : ['Listening — say ', word, ' once.'];
  return h('p', { class: `status ${state}`, role: 'status' }, h('span', { class: 'bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', null, line));
}

/**
 * A microphone button. One tap starts listening; it stops by itself when the
 * word has been heard, and a second tap stops it early.
 * `onState` receives { state: 'starting' | 'listening' | 'hearing' | 'thinking', text, progress } while it runs.
 * While it listens the button grows a ring with the loudness of the voice.
 * `onResult` receives the verdict from judge(), or { verdict: 'error', message }.
 */
export function micButton({ target, rivals = [], onResult, onState = () => {}, large = false }) {
  const label = `Say "${display(target)}"`;
  const button = h(
    'button',
    { type: 'button', class: `mic${large ? ' large' : ''}`, 'aria-label': label, 'aria-pressed': 'false', disabled: !canListen() },
    icon('mic'),
  );
  let busy = false;

  button.addEventListener('click', async () => {
    if (busy) return stopListening({ graceful: true });
    busy = true;
    button.classList.add('listening');
    button.setAttribute('aria-pressed', 'true');
    button.setAttribute('aria-label', 'Listening — tap to stop');
    onState({ state: 'starting' });
    try {
      onResult(judge(target, await listen({ onState, onLevel: (level) => button.style.setProperty('--level', level.toFixed(2)) }), rivals));
    } catch (error) {
      if (error.code !== 'aborted') {
        onResult({ verdict: 'error', pass: false, message: ERRORS[error.code] ?? 'Speech recognition did not work this time. Please try again.' });
      } else {
        onState({ state: 'cancelled' }); // another microphone button took over
      }
    } finally {
      busy = false;
      button.style.removeProperty('--level');
      button.classList.remove('listening');
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', label);
    }
  });
  return button;
}

/**
 * Advice for the learner's first language(s) on one IPA symbol.
 * Inside the lesson of that same sound the advice is already on screen, so nothing is added.
 */
export function tipsFor(symbol, { lesson = null } = {}) {
  const phoneme = phonemeBySymbol(symbol);
  if (!phoneme || phoneme.id === lesson) return null;
  const languages = settings.l1 === 'both' ? ['ja', 'zh'] : [settings.l1];
  return h(
    'div',
    { class: 'tips' },
    languages.map((l1) => h('p', null, h('strong', null, `Tip for ${L1_NAMES[l1]}: `), phoneme[l1])),
    h('a', { class: 'more', href: to.sound(phoneme.id) }, `Open the /${phoneme.sym}/ lesson`),
  );
}

const quote = (text) => `“${text}”`;

/** The box that tells the learner what was heard and what to change. */
export function feedback(result, target, { lesson = null } = {}) {
  const box = h('div', { class: `feedback ${result.verdict}`, role: 'status' });
  const { verdict, heardKey, heardText } = result;

  if (verdict === 'error') {
    box.append(h('p', null, result.message));
    return box;
  }
  if (verdict === 'perfect') {
    box.append(h('p', null, h('strong', null, 'Perfect! '), `I heard ${quote(display(target))}.`));
    return box;
  }
  if (verdict === 'good') {
    box.append(
      h('p', null, h('strong', null, 'Good. '), `${quote(display(target))} was one of the matches, but my first guess was ${quote(heardText)}. Try once more for a clean hit.`),
    );
    return box;
  }

  const heard = heardKey ? [quote(display(heardKey)), ' ', h('span', { class: 'ipa' }, ipa(heardKey))] : [quote(heardText || '…')];
  box.append(
    h('p', null, h('strong', null, 'Not yet. '), 'I heard ', heard, ', not ', quote(display(target)), ' ', h('span', { class: 'ipa' }, ipa(target)), '.'),
  );
  const { lines, focus } = explain(target, heardKey, settings.accent);
  if (lines.length) box.append(h('ul', null, lines.map((line) => h('li', null, line))));
  else box.append(h('p', { class: 'quiet' }, 'Listen to the word again, then say it slowly and clearly.'));
  const tips = focus && tipsFor(focus, { lesson });
  if (tips) box.append(tips);
  return box;
}
