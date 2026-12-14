// Settings: accent, first language, voice, and resetting progress.

import { h, fill, icon, segmented } from '../ui.js';
import { canListen, canSpeak, engineChoices, listenEngine, listenHelp, onSpeechChange, onSpeechLog, speak, speechLog, speechSummary, usesHostVoice, voicesForAccent } from '../speech.js';
import { settings, saveSettings, resetProgress } from '../store.js';
import { MODEL_SIZE } from '../recognizer.js';

export function settingsView({ rerender, onLeave }) {
  // ---- voice picker (voices can arrive late, so it refreshes itself) ----
  const voiceField = h('div', { class: 'field' });
  const showVoices = () => {
    const voices = voicesForAccent();
    const select = h(
      'select',
      { id: 'voice', onchange: (event) => saveSettings({ voice: event.target.value }) },
      h('option', { value: '' }, 'Automatic'),
      voices.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === settings.voice }, `${v.name} (${v.lang.replace('_', '-')})`)),
    );
    fill(voiceField,
      h('label', { class: 'field-label', for: 'voice' }, 'Backup voice'),
      voices.length
        ? h('div', { class: 'row' }, select, h('button', { type: 'button', class: 'btn', onclick: () => speak('She sells three thin shells.') }, icon('speaker'), 'Test'))
        : usesHostVoice()
          ? h('div', { class: 'row' }, h('p', { class: 'quiet' }, 'Words are read by a Claude voice in this view.'), h('button', { type: 'button', class: 'btn', onclick: () => speak('She sells three thin shells.') }, icon('speaker'), 'Test'))
          : h('p', { class: 'note' }, canSpeak() ? 'No English voice was found on this device. Install an English voice in your system settings.' : 'This browser has no speech output.'),
      h('p', { class: 'quiet' }, 'The words are spoken by a generated voice: George for British, Bella for American. The voice of this device is only used when a word cannot be loaded.'),
    );
  };
  showVoices();
  onLeave(onSpeechChange(showVoices));

  // ---- troubleshooting: what the voice and the microphone did last ----
  const logBox = h('pre', { class: 'log', tabindex: '0', 'aria-label': 'Speech log' });
  const showLog = () => {
    logBox.textContent = [speechSummary(), '', ...(speechLog.length ? speechLog : ['Nothing yet. Play a word or use the microphone, then come back here.'])].join('\n');
  };
  showLog();
  onLeave(onSpeechLog(showLog));
  onLeave(onSpeechChange(showLog));
  const copyLog = h(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(logBox.textContent);
          copyLog.textContent = 'Copied';
        } catch {
          // No clipboard access: select the text so it can be copied by hand.
          getSelection().selectAllChildren(logBox);
          copyLog.textContent = 'Selected — now copy it';
        }
      },
    },
    'Copy this log',
  );

  // ---- reset, with a second tap to confirm ----
  let armed = false;
  const reset = h(
    'button',
    {
      type: 'button',
      class: 'btn danger',
      onclick: () => {
        if (!armed) {
          armed = true;
          reset.textContent = 'Tap again to delete all progress';
          return;
        }
        resetProgress();
        rerender();
      },
    },
    'Reset progress',
  );

  return h(
    'div',
    { class: 'view settings' },
    h('header', { class: 'page-head' }, h('h1', null, 'Settings')),

    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field-label' }, 'Accent'),
        segmented('Accent', [['uk', 'British'], ['us', 'American']], settings.accent, (accent) => {
          saveSettings({ accent, voice: '' });
          showVoices();
        }),
        h('p', { class: 'quiet' }, 'Changes the voice, the speech recognition and the phonetic spelling. The 44-sound chart follows British English; American English merges a few of them.'),
      ),
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field-label' }, 'My first language'),
        segmented('First language', [['ja', '日本語'], ['zh', '中文'], ['both', 'Other']], settings.l1, (l1) => saveSettings({ l1 })),
        h('p', { class: 'quiet' }, 'Chooses which tips you see and which challenges come first.'),
      ),
      voiceField,
    ),

    h(
      'section',
      { class: 'card' },
      h('h2', null, 'How the pronunciation check works'),
      h(
        'p',
        null,
        'When you tap the microphone, your speech is turned into text. If it hears the word you were asked to say, the sound was clear. If it hears a different word, the app compares the two words sound by sound and tells you what to change.',
      ),
      h('p', null, 'It is a helpful mirror, not a teacher: background noise or a quiet voice can cause wrong results. Speak clearly, close to the microphone, in a quiet place.'),
      h(
        'p',
        { class: 'quiet' },
        listenEngine() === 'claude'
          ? 'In this view your speech is turned into text by Claude. '
          : listenEngine() === 'device'
            ? `Your speech is turned into text on this device; the recording is not sent anywhere. The first check downloads a speech model of about ${MODEL_SIZE}, which the browser then keeps. `
            : 'Your browser may send the recording to its speech service (for example Google or Apple) to recognise it. ',
        'This app itself stores nothing but your progress, on this device.',
      ),
      engineChoices().length > 1 &&
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field-label' }, 'Speech is recognised by'),
          segmented('Speech recognition', [['browser', 'The browser'], ['device', 'This device']], listenEngine(), (engine) => {
            saveSettings({ engine });
            rerender();
          }),
          h('p', { class: 'quiet' }, `“This device” works without a speech service, after a download of about ${MODEL_SIZE}.`),
        ),
      !canListen() && h('p', { class: 'note' }, listenHelp()),
    ),

    h(
      'section',
      { class: 'card' },
      h('h2', null, 'Troubleshooting'),
      h('p', { class: 'quiet' }, 'If you hear nothing, or the microphone does not react: try it once, then look here. This shows what the voice and the microphone did last.'),
      logBox,
      h('div', { class: 'row' }, copyLog),
    ),

    h('section', { class: 'card' }, h('h2', null, 'Progress'), h('p', { class: 'quiet' }, 'Learned sounds and challenge scores are saved in this browser.'), reset),
  );
}
