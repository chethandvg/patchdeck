// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The worker that writes the Library's copies (src/read.worker.js), in Node, with the origin's private files and the room
// the browser gives held in memory: a copy is written piece by piece; one that the room cannot hold with the margin to
// spare is not begun (no file made, no piece read); one under which the room runs out leaves nothing behind.
import assert from 'node:assert/strict';
import { fileWorker } from '../../src/reader.js';
import { test } from 'node:test';

/** The private files (library/), what was made there, and the room: `quota` less what the files take. */
const files = new Map();
const made = [];
const room = { quota: Infinity, onWrite: () => {} };
const used = () => [...files.values()].reduce((n, b) => n + b.length, 0);
const folder = {
  getFileHandle: async (name) => {
    made.push(name);
    files.set(name, new Uint8Array(0));
    return {
      kind: 'file',
      getFile: async () => new File([files.get(name)], name),
      createWritable: async () => ({
        write: async (bytes) => {
          const was = files.get(name);
          const now = new Uint8Array(was.length + bytes.length);
          now.set(was);
          now.set(bytes, was.length);
          files.set(name, now);
          room.onWrite();
        },
        close: async () => {},
      }),
    };
  },
  removeEntry: async (name) => void files.delete(name),
};
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => folder }), estimate: async () => ({ quota: room.quota, usage: used() }) } } });
globalThis.self = globalThis;
/** What the worker answered. */
const answers = [];
globalThis.postMessage = (m) => answers.push(m);
await import('../../src/read.worker.js');

const noise = (n) => Uint8Array.from({ length: n }, (_, i) => Math.imul(i + 7, 2654435761) >>> 24);
/** One copy asked for; gives the shares told and the last answer. */
async function keep(id, bytes, piece, margin) {
  await self.onmessage({ data: { id, keep: new Blob([bytes]), name: `t${id}`, piece, margin } });
  const mine = answers.filter((a) => a.id === id);
  return { shares: mine.filter((a) => a.share !== undefined).map((a) => a.share), end: mine.at(-1) };
}

test('a copy is written in pieces, its share told after each, and is the file byte for byte', async () => {
  room.quota = 1e6;
  const bytes = noise(10000);
  const { shares, end } = await keep(1, bytes, 4096, 1000);
  assert.deepEqual(shares, [0.4096, 0.8192, 1]);
  assert.deepEqual(end, { id: 1, kept: 10000 });
  assert.deepEqual(files.get('t1'), bytes);
});

test('a copy the room cannot hold with the margin to spare is not begun: no file is made, no piece written', async () => {
  room.quota = used() + 5999; // 5000 bytes leave 999, under the margin of 1000
  const { shares, end } = await keep(2, noise(5000), 4096, 1000);
  assert.deepEqual(shares, []);
  assert.equal(end.full, true);
  assert.deepEqual([made.includes('t2'), files.has('t2')], [false, false]);
});

test('the room shrinks while a copy is written: no further piece is read, and what was written is deleted', async () => {
  room.quota = used() + 20000;
  room.onWrite = () => (room.quota -= 12000); // another page takes room after each piece
  const { shares, end } = await keep(3, noise(10000), 4096, 1000);
  room.onWrite = () => {};
  assert.deepEqual(shares, [0.4096]);
  assert.equal(end.full, true);
  assert.equal(files.has('t3'), false);
});

test('a file worker that cannot start (a file of the app that did not load) fails its jobs with the code "worker", so the page says that and not that the file cannot be read', async () => {
  const worker = { terminated: false, onmessage: null, onerror: null, postMessage() { setTimeout(() => this.onerror({ message: '', preventDefault() {} })); }, terminate() { this.terminated = true; } };
  const reader = fileWorker(() => /** @type {any} */ (worker));
  await assert.rejects(reader.read(new Blob(['x'])), (e) => /** @type {any} */ (e).code === 'worker');
  assert.equal(worker.terminated, true);
});
