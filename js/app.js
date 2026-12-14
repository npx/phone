// Entry point: a tiny hash router. Each view is a function returning a DOM node.

import { h, icon, toast } from './ui.js';
import { to } from './routes.js';
import { startOffline, updateReady } from './offline.js';
import { canListen, onSpeechChange, onSpeechProblem, stopListening, stopSpeaking } from './speech.js';
import { chartView } from './views/chart.js';
import { lessonView } from './views/lesson.js';
import { challengesView, challengeView } from './views/challenges.js';
import { settingsView } from './views/settings.js';

// Matched against the hash without its "#". See routes.js for the addresses.
const ROUTES = [
  { pattern: /^(?:sounds)?$/, view: chartView, tab: 'sounds' },
  { pattern: /^sound-([a-z]+)$/, view: lessonView, tab: 'sounds' },
  { pattern: /^challenges$/, view: challengesView, tab: 'challenges' },
  { pattern: /^challenge-([a-z-]+?)(?:-(speak))?$/, view: challengeView, tab: 'challenges' },
  { pattern: /^options$/, view: settingsView, tab: 'settings' },
];

const TABS = [
  ['sounds', to.home, 'Sounds', 'grid'],
  ['challenges', to.challenges, 'Challenges', 'pairs'],
  ['settings', to.settings, 'Settings', 'sliders'],
];

const main = document.getElementById('app');
const nav = document.getElementById('nav');
nav.append(...TABS.map(([id, href, label, iconName]) => h('a', { href, 'data-tab': id }, icon(iconName), h('span', null, label))));

let cleanups = [];
let lastName = null;

function render() {
  const name = location.hash.replace(/^#/, '');
  let match = null;
  // An unknown address shows the chart.
  const route = ROUTES.find((r) => (match = name.match(r.pattern))) ?? ROUTES[0];

  stopListening();
  stopSpeaking();
  cleanups.forEach((fn) => fn());
  cleanups = [];

  const params = (match ?? []).slice(1).filter((p) => p !== undefined);
  main.replaceChildren(route.view({ params, rerender: render, onLeave: (fn) => cleanups.push(fn) }));
  for (const link of nav.children) {
    const on = link.dataset.tab === route.tab;
    link.classList.toggle('on', on);
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (name !== lastName) window.scrollTo(0, 0);
  lastName = name;
}

window.addEventListener('hashchange', () => {
  // A newer version has been stored meanwhile: going to another screen is a
  // good moment to switch to it.
  if (updateReady()) location.reload();
  else render();
});
render();
startOffline();

// The microphone can become available a moment after the page has loaded
// (or go away if the viewer refuses it): show or hide the mic buttons then.
let listening = canListen();
onSpeechChange(() => {
  if (canListen() === listening) return;
  listening = canListen();
  render();
});

// The voice was asked to speak but nothing started: say so once, with the usual causes.
let warned = false;
onSpeechProblem(() => {
  if (warned) return;
  warned = true;
  toast('No sound? Switch off silent mode, turn the volume up, and try again. You can also choose another voice under Settings.');
});
