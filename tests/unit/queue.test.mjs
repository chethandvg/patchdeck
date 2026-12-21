// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The queue of the browser checks (tests/browser/queue.mjs) with stand-in parts and no browser: what runs beside what,
// the memory it waits for, a part that fails, the picture of a failed check, a browser that does not close, a part that
// stands still.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { NEED_MB, item, launch, pictureOfFailure, runItems } from '../browser/queue.mjs';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const PLENTY = 1e6;
/** Runs the items; gives what the queue gave and the failures it said, as [title, words]. */
const runAll = async (items, options = {}) => {
  const failures = [];
  const log = [];
  const run = await runItems(items, { jobs: 3, margin: 100, free: () => PLENTY, log: (l) => log.push(l), fail: (i, words) => failures.push([`${i.browser} ${i.part}`, words]), ...options });
  return { run, failures, log };
};

test('the queue: parts side by side up to the limit, the long one first, then the alone list with nothing beside; each keeps its own results', async () => {
  const now = new Set();
  const seen = [];
  const part = (name, alone, long) => ({
    browser: 'chromium',
    part: name,
    alone,
    long,
    run: async () => {
      now.add(name);
      seen.push([name, [...now]]);
      for (let k = 0; k < 3; k += 1) {
        item().results.push(`${name} ${k}`); // the part whose code this is, also after a wait
        await pause(20);
      }
      now.delete(name);
    },
  });
  const items = [part('a', ''), part('b', 'frames'), part('c', ''), part('d', ''), part('e', '', true), part('f', 'late blocks')];
  const { failures } = await runAll(items);
  assert.deepEqual(failures, []);
  assert.equal(seen[0][0], 'e');
  assert.equal(Math.max(...seen.map(([, beside]) => beside.length)), 3);
  for (const name of ['b', 'f']) assert.deepEqual(seen.find(([n]) => n === name)[1], [name]);
  assert.deepEqual(seen.slice(-2).map(([n]) => n), ['b', 'f']);
  assert.deepEqual(items.flatMap((i) => i.results), ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((n) => [0, 1, 2].map((k) => `${n} ${k}`)));
});

test('the queue: a part waits until its browser has the memory it needs, one that needs less may go first, and one that never gets it fails by name', async () => {
  let free = NEED_MB.webkit + 100; // enough for WebKit alone
  const begun = [];
  const part = (browser, name) => ({ browser, part: name, alone: '', run: async () => void begun.push(`${browser} at ${free}`) });
  setTimeout(() => (free = PLENTY), 1200);
  const { failures, log } = await runAll([part('firefox', 'x'), part('webkit', 'y')], { free: () => free });
  assert.deepEqual(failures, []);
  assert.deepEqual(begun, [`webkit at ${NEED_MB.webkit + 100}`, `firefox at ${PLENTY}`]);
  assert.ok(log.some((l) => /firefox x wait for memory: -?\d+ MB free, \d+ MB needed/.test(l)), log.join('\n'));
  const never = await runAll([part('firefox', 'x')], { free: () => 10, patience: 500 });
  assert.equal(never.failures.length, 1);
  assert.equal(never.failures[0][0], 'firefox x');
  assert.match(never.failures[0][1], /^not started: the free memory stayed under/);
});

test('the queue: a part that throws fails by name, its browser is closed, and the others run on', async () => {
  const closed = [];
  const type = { launch: async () => ({ newContext: async () => ({}), contexts: () => [], close: async () => void closed.push(item().part) }) };
  const ran = [];
  const { failures } = await runAll([
    { browser: 'chromium', part: 'x', alone: 'frames', run: async () => { await launch(type); throw new Error('the browser closed'); } },
    { browser: 'webkit', part: 'z', alone: 'frames', run: async () => void ran.push('z') },
  ]);
  assert.deepEqual(failures.map(([who]) => who), ['chromium x']);
  assert.match(failures[0][1], /the browser closed/);
  assert.deepEqual([closed, ran], [['x'], ['z']]);
});

test('the queue: a failed check takes a picture of every open page, and the browser closes only once they are written', async () => {
  const done = [];
  const page = (n) => ({ screenshot: async ({ path }) => { await pause(50); done.push([n, path]); } });
  const type = { launch: async () => ({ newContext: async () => ({}), contexts: () => [{ pages: () => [page(1)] }, { pages: () => [page(2)] }], close: async () => void done.push('closed') }) };
  await runAll([{ browser: 'chromium', part: 'x', alone: '', run: async () => { const b = await launch(type); pictureOfFailure('shots/x'); await b.close(); } }]);
  assert.deepEqual(done.slice(0, 3), [[1, 'shots/x-1.png'], [2, 'shots/x-2.png'], 'closed']);
});

/**
 * A browser type whose browser is a real process (Node runs `code`, which prints one line once it stands) with the pipes
 * Playwright gives its browsers. As in Playwright, its close and the answers of its page wait for the process's "close",
 * which comes only once every process that has those pipes has let go of them.
 */
const standIn = (code) => {
  const type = {
    launch: async () => {
      const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
      const closed = once(child, 'close');
      type.said = Number((await once(child.stdout, 'data'))[0]);
      return { contexts: () => [], newContext: async () => ({}), close: () => closed, answer: () => closed.then(() => { throw new Error('the browser has been closed'); }) };
    },
  };
  return type;
};
/** Its process ends, and a helper it has started keeps its pipes; it says the helper's number. */
const LEAVES_A_HELPER = `const h = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit', detached: process.platform === 'win32' });
h.unref(); console.log(h.pid); setTimeout(() => process.exit(), 200);`;
/** Its process runs on, whatever it is asked; it says its own number. */
const STAYS = 'console.log(process.pid); setTimeout(() => {}, 60000)';
const ended = async (pid) => {
  for (let k = 0; k < 100; k += 1) {
    try {
      process.kill(pid, 0); // only asks whether it is there
    } catch {
      return true;
    }
    await pause(50);
  }
  return false;
};
const LIMIT = { timeout: 45000 }; // a queue that waits for ever fails here ...
after(() => setTimeout(() => process.exit(1), 5000).unref()); // ... and does not keep this file open after its last test

test('the queue: a browser whose process has ended while a helper keeps its pipes does not hold the run up: the helper is ended by its number, the record says so, and no check fails', LIMIT, async () => {
  const type = standIn(LEAVES_A_HELPER);
  const items = [
    { browser: 'webkit', part: 'x', alone: 'frames', run: async () => { const b = await launch(type); item().results.push({ check: 'its last check' }); await b.close(); } },
    { browser: 'webkit', part: 'y', alone: 'frames', run: async () => void item().results.push({ check: 'the next part' }) },
  ];
  const { failures, log } = await runAll(items, { closeIn: 1000 });
  assert.deepEqual(failures, []);
  assert.deepEqual(items.map((i) => i.results.length), [1, 1]);
  assert.equal(items[0].notes.length, 1);
  assert.match(items[0].notes[0], /^the browser's process \d+ had ended, but .+ still had its pipes 1 s later: ended from here$/);
  if (process.platform === 'win32') assert.match(items[0].notes[0], new RegExp(`but node\\.exe ${type.said} that it had started still`));
  assert.ok(log.some((l) => l.includes('webkit x: the browser')), log.join('\n'));
  assert.ok(await ended(type.said));
});

test('the queue: a browser that goes in the middle of a part, while a helper keeps its pipes, fails the part by name, and the others run on', LIMIT, async () => {
  const type = standIn(LEAVES_A_HELPER);
  const ran = [];
  const { failures } = await runAll([
    { browser: 'webkit', part: 'x', alone: 'frames', run: async () => (await launch(type)).answer() },
    { browser: 'webkit', part: 'y', alone: 'frames', run: async () => void ran.push('y') },
  ], { closeIn: 1000 });
  assert.deepEqual(failures.map(([who]) => who), ['webkit x']);
  assert.match(failures[0][1], /the browser has been closed/);
  assert.deepEqual(ran, ['y']);
  assert.ok(await ended(type.said));
});

test('the queue: a browser that runs on when it is asked to close is ended by its number, and no check fails', LIMIT, async () => {
  const type = standIn(STAYS);
  const items = [{ browser: 'chromium', part: 'x', alone: '', run: async () => (await launch(type)).close() }];
  const { failures } = await runAll(items, { closeIn: 1000 });
  assert.deepEqual(failures, []);
  assert.deepEqual(items[0].notes, [`the browser's process ${type.said} still ran: ended from here`]);
  assert.ok(await ended(type.said));
});

test('the queue: a part that stands still fails by name with the last check it read, its browser is ended, and the others run on', LIMIT, async () => {
  const [waits, forgets] = [standIn(STAYS), standIn(STAYS)];
  const ran = [];
  const { failures } = await runAll([
    // a step that waits for a page that never answers: without its browser it fails, and the part comes to its own end
    { browser: 'chromium', part: 'x', alone: 'frames', run: async () => {
      const b = await launch(waits);
      for (const check of ['one', 'two', 'three']) {
        item().results.push({ check });
        if (check !== 'three') await pause(3000); // longer than the limit together, not one by one: the part does not stand still
      }
      await b.answer().catch(() => ran.push('x ended'));
    } },
    // a step that waits for something no browser gives
    { browser: 'firefox', part: 'y', alone: 'frames', run: async () => { await launch(forgets); await new Promise(() => {}); } },
    { browser: 'webkit', part: 'z', alone: 'frames', run: async () => void ran.push('z') },
  ], { stillFor: 5, closeIn: 1000 });
  assert.deepEqual(failures, [
    ['chromium x', 'it stood still: no check in 5 s, the last one read was "three"'],
    ['firefox y', 'it stood still: no check in 5 s, and none before'],
  ]);
  assert.deepEqual(ran, ['x ended', 'z']);
  assert.ok(await ended(waits.said));
  assert.ok(await ended(forgets.said));
});
