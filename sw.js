// The service worker: it keeps a copy of the app on the device, so that the
// app opens without a connection and can be installed to the home screen.
// js/offline.js is the page's side of it.
//
//   the app itself        stored when this worker is installed, as one set per
//                         version, so that files of two versions are never mixed
//   the recorded words    stored when first played (js/offline.js fetches the
//                         rest in the background), kept from version to version
//   the speech library    stored when first used (iPhone, iPad, Firefox); the
//                         model itself is kept by the library
//
// On every deploy: change VERSION here and in js/speech.js (npm test compares
// them). The browser then stores the new files and uses them from the next
// time a screen is opened.

const VERSION = '2026-12-14 e';

const APP = `phone-app-${VERSION}`;
const WORDS = 'phone-words-1'; // also in js/offline.js; count up when recordings are replaced
const LIBRARY = 'phone-library';
const LIBRARY_HOST = 'https://cdn.jsdelivr.net';

// Every file the app needs to start; npm test compares this list with the folders.
const FILES = [
  './',
  'manifest.webmanifest',
  'css/styles.css',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/app.js',
  'js/asr-worker.js',
  'js/audio.js',
  'js/offline.js',
  'js/practice.js',
  'js/recognizer.js',
  'js/recorder-worklet.js',
  'js/recorder.js',
  'js/routes.js',
  'js/score.js',
  'js/speech.js',
  'js/store.js',
  'js/ui.js',
  'js/data/contrasts.js',
  'js/data/lexicon.js',
  'js/data/phonemes.js',
  'js/views/challenges.js',
  'js/views/chart.js',
  'js/views/lesson.js',
  'js/views/settings.js',
];

const ROOT = new URL('./', self.location.href).pathname; // "/phone/" on the live site

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP);
      // "reload": ask the server, not the browser's own short-lived copy.
      await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [APP, WORDS, LIBRARY];
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith('phone-') && !keep.includes(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith(ROOT)) {
    const path = url.pathname.slice(ROOT.length);
    if (path.startsWith('audio/')) event.respondWith(word(request, url));
    else event.respondWith(appFile(request, path));
  } else if (url.origin === LIBRARY_HOST) {
    event.respondWith(library(request));
  }
  // Everything else (the speech model's files) goes to the network as usual.
});

const found = (cache, what) => cache.match(what, { ignoreSearch: true, ignoreVary: true });

async function appFile(request, path) {
  const cache = await caches.open(APP);
  const start = request.mode === 'navigate' && (path === '' || path === 'index.html');
  return (await found(cache, start ? './' : request)) ?? fetch(request);
}

async function library(request) {
  const cache = await caches.open(LIBRARY);
  const stored = await found(cache, request);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function word(request, url) {
  const cache = await caches.open(WORDS);
  const address = url.origin + url.pathname;
  let whole = await found(cache, address);
  if (!whole) {
    // The whole file, also when only a part was asked for. "reload": not the
    // browser's own copy, which may be a part kept from an earlier playback.
    whole = await fetch(address, { cache: 'reload' });
    if (whole.status !== 200) return whole;
    await cache.put(address, whole.clone());
  }
  const range = request.headers.get('range');
  return range ? part(await whole.arrayBuffer(), range, whole.headers.get('content-type')) : whole;
}

/**
 * The answer to a request for a part of a file ("Range: bytes=0-1"). Safari
 * asks for sound files this way and does not play them when it gets the whole
 * file instead.
 */
function part(bytes, range, type) {
  const size = bytes.byteLength;
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let first = 0;
  let last = size - 1;
  if (asked?.[1]) {
    first = Number(asked[1]);
    if (asked[2]) last = Math.min(Number(asked[2]), size - 1);
  } else if (asked?.[2]) {
    first = Math.max(0, size - Number(asked[2])); // "the last so many bytes"
  }
  if (!asked || (!asked[1] && !asked[2]) || first > last) {
    return new Response(null, { status: 416, statusText: 'Range Not Satisfiable', headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(bytes.slice(first, last + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type ?? 'audio/mpeg',
      'Content-Length': String(last - first + 1),
      'Content-Range': `bytes ${first}-${last}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}
