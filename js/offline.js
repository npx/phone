// Makes the app installable and usable without a connection. This is the
// page's side of the service worker (sw.js): it starts the worker, stores the
// recorded words in the background, and notices when a new version has arrived.

import { LEX } from './data/lexicon.js';
import { settings } from './store.js';

const WORDS = 'phone-words-1'; // also in sw.js
const AT_ONCE = 6; // recordings fetched at the same time
const WAIT_MS = 4000; // let the first screen settle before fetching

const container = globalThis.navigator?.serviceWorker ?? null;
// Not inside a Claude artifact: its frame does not allow a service worker.
const hosted = typeof globalThis.claude?.use === 'function';
// While developing, the stored copy would hide the files just edited. Add
// "?offline" to the address to try it out on this computer.
const local = ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);
const wanted = !local || new URLSearchParams(globalThis.location?.search ?? '').has('offline');

let log = () => {};
let state = container && !hosted ? 'starting' : 'unavailable';
let stored = 0;
let updated = false;

const clips = (accent) => Object.keys(LEX).map((word) => new URL(`../audio/${accent}/${word}.mp3`, import.meta.url).href);

/** Lines for the troubleshooting log go to `fn`. */
export function setOfflineLog(fn) {
  log = fn;
}

/** True once a newer version has been stored: the next screen should load it. */
export const updateReady = () => updated;

/** A few words for the troubleshooting log. */
export function offlineSummary() {
  if (state === 'unavailable') return '';
  if (state === 'off') return 'offline copy: off on this computer (add ?offline to the address)';
  if (state === 'starting') return 'offline copy: starting';
  if (state === 'failed') return 'offline copy: failed';
  return `offline copy: app, ${stored} of ${Object.keys(LEX).length * 2} recordings`;
}

/** Fetch the recordings that are not on the device yet, the chosen accent first. */
async function storeWords(accent) {
  const cache = await caches.open(WORDS);
  const all = [...clips(accent), ...clips(accent === 'us' ? 'uk' : 'us')];
  const have = new Set((await cache.keys()).map((request) => request.url));
  const missing = all.filter((address) => !have.has(address));
  stored = all.length - missing.length;
  if (!missing.length) return;
  if (navigator.connection?.saveData) return log(`offline: ${stored} recordings stored; the rest waits, because data saving is on`);
  log(`offline: storing ${missing.length} recordings`);
  let failed = false;
  const one = async () => {
    while (missing.length && !failed) {
      const address = missing.shift();
      try {
        // "reload": ask the server, not the browser's own copy (see sw.js).
        const response = await fetch(address, { cache: 'reload' });
        if (response.status !== 200) continue; // not there: the browser's voice reads this word
        await cache.put(address, response);
        stored++;
      } catch {
        failed = true; // no connection, or no room left: try again next time
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
  log(stored === all.length ? `offline: all ${stored} recordings stored` : `offline: ${stored} of ${all.length} recordings stored, the rest follows next time`);
}

/** Call once when the page starts. */
export async function startOffline() {
  if (state === 'unavailable') return;
  try {
    if (!wanted) {
      state = 'off';
      for (const registration of await container.getRegistrations()) await registration.unregister();
      return;
    }
    let controlled = !!container.controller;
    container.addEventListener('controllerchange', () => {
      if (!controlled) return void (controlled = true); // the very first install
      updated = true;
      log('offline: a new version is stored, the next screen loads it');
    });
    await container.register(new URL('../sw.js', import.meta.url));
    await container.ready;
    state = 'ready';
    log('offline: the app is stored on this device');
    await new Promise((done) => setTimeout(done, WAIT_MS));
    await storeWords(settings.accent === 'us' ? 'us' : 'uk');
  } catch (problem) {
    state = 'failed';
    log(`offline: failed (${String(problem?.message ?? problem).slice(0, 120)})`);
  }
}
