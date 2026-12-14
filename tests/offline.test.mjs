// The service worker (sw.js): its list of files, its version, and its answer
// to a request for a part of a recording.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

// Run the worker's script with stand-ins for the browser, to look at what it defines.
const worker = vm.createContext({ self: { addEventListener() {}, location: { href: 'https://example.org/phone/sw.js', origin: 'https://example.org' } }, URL, Response, Request });
vm.runInContext(read('sw.js'), worker);
const inWorker = (name) => vm.runInContext(name, worker);

const filesIn = (folder) => readdirSync(new URL(folder, root), { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath.slice(new URL('.', root).pathname.length)}/${entry.name}`);

test('the worker stores every file of the app', () => {
  const expected = ['./', 'manifest.webmanifest', ...filesIn('css'), ...filesIn('icons'), ...filesIn('js')].sort();
  assert.deepEqual([...inWorker('FILES')].sort(), expected);
});

test('the worker has the same version and the same store of recordings as the page', () => {
  const quoted = (path, name) => new RegExp(`const ${name} = '([^']+)'`).exec(read(path))?.[1];
  assert.equal(inWorker('VERSION'), quoted('js/speech.js', 'VERSION'));
  assert.equal(inWorker('WORDS'), quoted('js/offline.js', 'WORDS'));
});

test('the manifest names icons that exist', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  for (const { src } of manifest.icons) assert.ok(inWorker('FILES').includes(src), src);
});

test('a part of a recording is answered as Safari expects', async () => {
  const part = inWorker('part');
  const bytes = Uint8Array.from({ length: 10 }, (_, i) => i).buffer;
  const got = async (range) => {
    const response = part(bytes, range, 'audio/mpeg');
    return [response.status, response.headers.get('content-range'), [...new Uint8Array(await response.arrayBuffer())]];
  };
  assert.deepEqual(await got('bytes=0-1'), [206, 'bytes 0-1/10', [0, 1]]);
  assert.deepEqual(await got('bytes=0-'), [206, 'bytes 0-9/10', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
  assert.deepEqual(await got('bytes=7-99'), [206, 'bytes 7-9/10', [7, 8, 9]]);
  assert.deepEqual(await got('bytes=-3'), [206, 'bytes 7-9/10', [7, 8, 9]]);
  assert.deepEqual(await got('bytes=12-'), [416, 'bytes */10', []]);
  assert.deepEqual(await got('lines=1-2'), [416, 'bytes */10', []]);
});
