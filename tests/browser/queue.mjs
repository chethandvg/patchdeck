// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The queue of the browser runner (run.mjs). An item is one part in one browser. First the items that measure no
// time run side by side, at most `jobs` at once; then the others, the alone list, one at a time with nothing beside
// them. An item starts only while the free memory is above what its browser was measured to need plus a margin; until
// then it waits, and the log says so. Each item keeps its own results, pages and pictures, so nothing of one item
// reaches another, and the results are read in the order the items were given, whatever order they ended in.
// Nothing an item waits for can hold the run up for ever: an item that reads no check for STILL_S seconds fails, and a
// browser that does not close within CLOSE_MS is ended, by its process id.
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFile } from 'node:child_process';
import { subscribe, unsubscribe } from 'node:diagnostics_channel';
import { availableParallelism, freemem } from 'node:os';
import { promisify } from 'node:util';

const MB = 1048576;
/**
 * The most that the free memory fell during any part of each browser, in MB, each part run alone (15 Dec 2026, read every
 * 3 s: Chromium 918 in the part "desk", Firefox 1042 in "fx", WebKit 189 in "desk"). Chromium's and Firefox's are rounded
 * up to the next 50 MB; WebKit's, the smallest, is doubled and rounded up to the next 100 MB, since other programs' use
 * moves by as much. A browser starts only with this much free, and MARGIN_MB over it.
 */
export const NEED_MB = Object.freeze({ chromium: 950, firefox: 1050, webkit: 400 });
/** What must stay free beside it: room for the other programs of the computer. */
export const MARGIN_MB = 400;
/** A browser takes most of its memory in its first seconds (15 at most, measured): for this long after its start its whole need counts as not taken yet. */
const GROWS_MS = 20000;
/** An item that has waited this long for memory, with none of ours running, fails: it is never started into low memory. */
const MEMORY_WAIT_MS = 30 * 60000;
/**
 * An item that has read no check for this many seconds stands still, and fails: a step that waits for the page has no
 * limit of its own. The longest a whole part took is 344 s, the longest between two checks of one 81 s (measured over the
 * full runs of 15 Dec 2026). Counted by the queue's own seconds, so the time a computer sleeps is not in it.
 */
const STILL_S = 480;
/** How long a browser gets to close, and what its process has started to end after it: all three need less than 0.5 s (measured). */
const CLOSE_MS = 15000;
/** How many parts run side by side unless PATCHDECK_TEST_JOBS says otherwise: each keeps about four of the processor's threads busy. */
export const DEFAULT_JOBS = Math.max(1, Math.floor(availableParallelism() / 4));

const running = new AsyncLocalStorage();
/** The item whose code this is called from (a part's own steps, also after its awaits). */
export const item = () => running.getStore();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** What `work` gives; if that is not there after `ms`, what `late` gives. */
const within = (ms, work, late = () => {}) => {
  let timer;
  return Promise.race([work, new Promise((r) => (timer = setTimeout(r, ms))).then(late)]).finally(() => clearTimeout(timer));
};

/**
 * Ends what is left of a browser of the item `here`, by process id and never by name (other runs, and whoever sits at the
 * computer, have browsers open too), and lets go of its pipes. Playwright takes a browser for closed only once every
 * process that got its pipes has let go of them, and waits for that without a limit: a helper process of WebKit that
 * never came out of its own exit once held a run for hours. Letting go here also fails every step that still waits for
 * that browser. It fails no check; note() says it in the log and keeps it for the run's record.
 * @param {any} here Its `processes` are those of its open browsers, each with the time it ended (undefined while it runs).
 * @param {import('node:child_process').ChildProcess} child The browser's process.
 */
function endBrowser(here, child) {
  if (!here.processes.has(child)) return; // ended already
  const goneAt = here.processes.get(child);
  here.processes.delete(child);
  here.endings.push(endProcess(here, child, goneAt));
  return here.endings.at(-1);
}
/** endBrowser's work; the item ends only once it is done. `goneAt`: when the process ended by itself, undefined while it runs. */
async function endProcess(here, child, goneAt) {
  const tool = (file, ...args) => promisify(execFile)(file, args, { timeout: CLOSE_MS, windowsHide: true }).then((r) => r.stdout, () => undefined);
  let left = [[child.pid]];
  if (process.platform !== 'win32') {
    try {
      process.kill(-child.pid, 'SIGKILL'); // Playwright gives each browser a process group of its own
    } catch {} // nothing of it is left
  } else {
    if (goneAt) {
      // what it started, of its own time only: Windows gives the number of a gone process to a new one
      const started = await tool('powershell', '-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${child.pid}' | ForEach-Object { "$($_.ProcessId) $(([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()) $($_.Name)" }`);
      left = (started ?? '').split(/\r?\n/).map((l) => l.split(' ')).filter(([, ms]) => ms >= here.started && ms <= goneAt).map(([pid, , ...name]) => [pid, name.join(' ')]);
    }
    left = await Promise.all(left.map(async ([pid, name]) => [pid, name, (await tool('taskkill', '/PID', String(pid), '/T', '/F')) === undefined ? ' (Windows could not end it)' : '']));
  }
  for (const pipe of child.stdio) pipe?.destroy();
  here.note(goneAt
    ? `the browser's process ${child.pid} had ended, but ${left.map(([pid, name, not]) => `${name} ${pid}${not}`).join(', ') || 'something'} that it had started still had its pipes ${here.closeIn / 1000} s later: ended from here`
    : `the browser's process ${child.pid} still ran${left[0][2] ?? ''}: ended from here`);
}

/**
 * Starts `type` for the item that asks, and keeps its browser: a failed check takes pictures of its open pages, and a
 * context or the browser closes only once the pictures asked for are written. A browser that does not close, or whose
 * process goes and leaves others behind, is ended (endBrowser).
 * @param {import('playwright').BrowserType} type
 * @param {object} [options]
 */
export async function launch(type, options) {
  const here = item();
  const own = [];
  // Node tells of every process it starts, so the browser's own is known from its first moment
  const seen = ({ process: child }) => {
    if (item() !== here) return; // another part's
    own.push(child);
    here.processes.set(child, undefined);
    let late;
    child.once('exit', () => {
      if (!here.processes.has(child)) return; // ended from here
      here.processes.set(child, Date.now());
      late = setTimeout(() => endBrowser(here, child), here.closeIn);
    });
    child.once('close', () => {
      clearTimeout(late);
      here.processes.delete(child);
    });
  };
  subscribe('child_process', seen);
  const browser = await type.launch(options).finally(() => unsubscribe('child_process', seen));
  here.opened = browser;
  const after = (thing, close = thing.close.bind(thing)) => {
    thing.close = async (...args) => (await picturesSaved(), close(...args));
    return thing;
  };
  const context = browser.newContext.bind(browser);
  browser.newContext = async (...args) => after(await context(...args));
  const close = browser.close.bind(browser);
  return after(browser, (...args) => {
    const closed = close(...args);
    return within(here.closeIn, closed, async () => {
      if (!own.length) here.note('the browser did not close, and its process is not known');
      await Promise.all(own.map((child) => endBrowser(here, child)));
      await within(here.closeIn, closed);
    });
  });
}

/** Waits until the pictures of this item's failed checks are written: before its page changes size or goes. */
export const picturesSaved = () => Promise.all(item().pictures);

/** Pictures of the item's open pages as they are now (a check failed), at `path`-1.png, -2.png and so on; picturesSaved() waits for them. */
export function pictureOfFailure(path) {
  const here = item();
  const pages = here.opened?.contexts().flatMap((c) => c.pages()) ?? [];
  for (const [i, page] of pages.entries()) {
    const file = `${path}-${i + 1}.png`;
    here.pictures.push(page.screenshot({ path: file, fullPage: true }).then(() => console.log(`     picture of the failure: ${file}`), (err) => console.log(`     no picture of the failure (${err.message.split('\n')[0]})`)));
  }
}

/**
 * Runs every item; gives the times and the memory. An item is { browser, part, alone (why it runs alone, or ''), long, run };
 * it gets its `results`, its `pictures`, its open browser (`opened`), the browsers that had to be ended (`notes`) and its
 * `seconds` here. An item whose code throws, whose browser closes under it, or that stands still has failed: fail(item, words)
 * adds the check that says so.
 * @param {any[]} items
 * @param {{ jobs: number, margin: number, fail: (item: any, words: string) => void, free?: () => number, patience?: number, stillFor?: number, closeIn?: number, log?: (line: string) => void }} options
 * (`free`, the free memory in MB, `patience`, how long memory is waited for in ms, `stillFor`, STILL_S, `closeIn`, CLOSE_MS,
 * and `log` are there for the queue's own test.)
 */
export async function runItems(items, { jobs, margin, fail, free = () => freemem() / MB, patience = MEMORY_WAIT_MS, stillFor = STILL_S, closeIn = CLOSE_MS, log = console.log }) {
  const t0 = Date.now();
  const clock = () => `${Math.round((Date.now() - t0) / 1000)} s`;
  const now = new Set();
  let least = free();
  const watch = setInterval(() => {
    least = Math.min(least, free());
    for (const i of now) {
      i.still = i.results.length > i.read ? 0 : i.still + 1;
      i.read = i.results.length;
      if (i.still >= stillFor) i.giveUp();
    }
  }, 1000);
  const title = (i) => `${i.browser} ${i.part}`;
  const fresh = (i) => Object.assign(i, { started: Date.now(), results: [], pictures: [], notes: [], processes: new Map(), endings: [], closeIn, read: 0, still: 0, seconds: 0 });

  /** Free memory less what the browsers that have just started will still take. */
  const room = () => free() - [...now].reduce((s, i) => s + (Date.now() - i.started < GROWS_MS ? NEED_MB[i.browser] : 0), 0);

  /**
   * Takes the next item off `waiting` once there is a free place and enough memory for one of them (the first in the
   * list that fits); undefined when none of ours runs and the memory never came.
   */
  const next = async (waiting, places) => {
    for (let [since, said] = [Date.now(), 0]; ; await sleep(1000)) {
      while (now.size >= places) await Promise.race([...now].map((i) => i.ended));
      const fits = waiting.findIndex((i) => room() >= NEED_MB[i.browser] + margin);
      if (fits >= 0) return waiting.splice(fits, 1)[0];
      if (now.size) since = Date.now();
      else if (Date.now() - since > patience) return undefined;
      if (Date.now() - said > 60000) {
        said = Date.now();
        log(`.... ${clock()}: ${waiting.map(title).join(', ')} wait for memory: ${Math.round(room())} MB free, ${Math.min(...waiting.map((i) => NEED_MB[i.browser])) + margin} MB needed${now.size ? `; running: ${[...now].map(title).join(', ')}` : ''}`);
      }
    }
  };

  const start = (i) => {
    const stands = new Promise((r) => (i.giveUp = r)).then(() => true);
    fresh(i).note = (words) => (i.notes.push(words), log(`.... ${clock()}: ${title(i)}: ${words}`));
    log(`.... ${clock()}: ${title(i)} starts${i.alone ? ' alone' : ''} (${Math.round(free())} MB free)`);
    now.add(i);
    i.ended = running.run(i, async () => {
      const done = (async () => void (await i.run()))().catch((err) => void fail(i, err.stack?.split('\n').slice(0, 3).join(' | ') ?? String(err)));
      if (await Promise.race([done, stands])) {
        fail(i, `it stood still: no check in ${stillFor} s, ${i.results.length ? `the last one read was "${i.results.at(-1).check}"` : 'and none before'}`);
        await within(closeIn, picturesSaved());
        // without its browser every step that waits for the page fails and the part comes to its end; one that waits for anything else is left behind
        await Promise.all([...i.processes.keys()].map((child) => endBrowser(i, child)));
        await within(closeIn, done);
      }
      await picturesSaved();
      await i.opened?.close().catch(() => {}); // a part that failed may have left it open: nothing of it may run beside the next
      await Promise.all(i.endings);
      i.seconds = (Date.now() - i.started) / 1000;
      now.delete(i);
      log(`.... ${clock()}: ${title(i)} ended after ${i.seconds.toFixed(1)} s`);
    });
  };

  // a rejection nobody waits for would end the whole run without its results: it fails the part it came from (or, where
  // that is not known, every part that runs)
  const lost = (err) => (item() ? [item()] : [...now]).forEach((i) => running.run(i, () => fail(i, `a step nobody waited for failed: ${err?.stack?.split('\n').slice(0, 3).join(' | ') ?? err}`)));
  process.on('unhandledRejection', lost);
  let beside = 0;
  for (const [list, places] of [[items.filter((i) => !i.alone), jobs], [items.filter((i) => i.alone), 1]]) {
    const waiting = list.filter((i) => i.long).concat(list.filter((i) => !i.long)); // the long ones first, so that none is left for the end
    while (waiting.length) {
      const i = await next(waiting, places);
      if (i) start(i);
      else for (const left of waiting.splice(0)) running.run(fresh(left), () => fail(left, `not started: the free memory stayed under ${NEED_MB[left.browser] + margin} MB for ${patience / 60000} minutes`));
    }
    await Promise.all([...now].map((i) => i.ended));
    beside ||= (Date.now() - t0) / 1000;
  }
  process.off('unhandledRejection', lost);
  clearInterval(watch);
  return { seconds: (Date.now() - t0) / 1000, beside, leastFreeMB: Math.round(least) };
}
