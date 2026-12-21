// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Library and offline use (the part "library" of tests/browser/run.mjs), on level 2's desk, the smallest that shows it
// with two decks. In Chromium and Firefox:
//   - a file added through the plain file input gets a kept copy (its row says so, library/<fingerprint> holds its bytes);
//     with the Keep switch off a file gets none; after a reload, with the network off, the track loads with no file
//     question and plays: the engine's place moves 0.9 to 1.1 s a second over 2 s; the lock screen's controls name it;
//   - removing a track frees its copy: the file in library/ is gone, the "kept here" sum falls by exactly its bytes (in
//     Chromium the browser's own figure falls by at least nine tenths of them; Firefox's is reported), the deck that plays
//     it plays on, and the file on the device is untouched (size, time, SHA-256);
//   - a copy the browser deleted is said once, its track stays on the list and takes its file again by Pick file;
//   - full storage: a copy that would leave less than the settings table's margin is not kept, and (Chromium, the site's
//     quota set 1 MiB over what it uses, the margin taken away) neither is one whose write the browser refuses: the row and
//     a message say why, library/ holds no part of it, and the track still loads from its own file;
//   - the lasting-storage words follow what the browser answers (stubbed: promised, not promised), and no word of the
//     Library names a browser, a maker or a system;
//   - every control of the Library by a mouse, by the keys and (Chromium, a touch screen) by a finger, with the same
//     result each way: Keep, New list, the name, Add chosen to, the list shown, Take out (a row's and the chosen ones'),
//     Rename, Delete (two presses), Sort by, Reverse, Search, Fits (the tracks library.js says fit the playing deck), Free
//     and Keep copies of chosen; the keyboard walk reaches each of them, with its focus ring;
//   - 500 tracks (their records and copies put on the device, then the page loaded again), three times: from the list
//     being read to its last row drawn, each order both ways and a search as the page's own work (script, style and
//     layout) and to the frame after, the orders and the search's finds held against library.js in Node, and (Chromium;
//     reported in Firefox, whose headless frames come unevenly while any page starts) the longest gap between two frames
//     from the list's reading on; then the same 500 with no analysis kept and each too long to analyse here: the list is
//     drawn a few times as it opens, not once a track (no kept copy is read for an analysis that cannot come);
//   - a new version of the app while a deck plays: Update says to stop first, a tap loads no page in 5 s and the deck's
//     place moves on by 4.5 s or more; the drum machine alone holds it too; once everything has stopped, the tap loads
//     the new version within 10 s; a tap taken while all is quiet with Play pressed at once after it, before the new
//     version takes over, loads no page while the deck plays (it moves on by 4.5 s or more), and Update stays and says to
//     stop first, until a tap once the deck stopped loads the new version.
// In all three browsers (WebKit: the layout only, with no sound): with the 500 tracks at every size of the runner, at
// levels 1 and 4 (in Chromium and Firefox with analysed tracks on the decks): no sideways scroll, no target under the
// least, the Library's own choices and fields included, and on the long form at level 1 the page does not scroll while
// the list scrolls by itself.
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
import { TABLE } from '../../src/device.js';
import { fitOf, matches, order, query } from '../../src/library.js';
import en from '../../src/text/en.json' with { type: 'json' };
import { MATCH, beatTrack } from '../beat-track.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const MIB = 1048576;
/** No word of the Library may tell a browser, its maker or a system by name. */
const NAMED = /chrome|firefox|safari|\bedge\b|webkit|android|iphone|\bios\b|apple|google|mozilla|microsoft/i;
/** The track that is kept, played offline and removed; the two of known tempo for Fits; one that fits neither. */
const KEPT = 'test-track.wav';
const [A, B] = MATCH.map((m) => m.name);
const SLOW = 'library-100.wav';
/** How many tracks the large library has. */
const MANY = 500;
/** The most the page may take, in ms: to show the list (from reading it to its last row drawn), to put it in another order, to answer a keystroke of the search. */
const MOST = { open: 1000, sort: 150, search: 100 };

const pick = (page, ...names) => page.setInputFiles('pd-tracks input[name="pick"]', names.map((n) => `${FILES}/${n}`));
const part = (page, name) => page.locator(`pd-tracks [name="${name}"]`);
const said = (page) => page.locator('pd-tracks [name="msg"]').textContent();
/** Waits until the list's message matches `re` (a message comes a moment after what it tells of), and gives it. */
const told = async (page, re) => (await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('pd-tracks [name="msg"]').textContent), re.source, { timeout: 10000 }), said(page));
const names = (page) => page.$$eval('pd-tracks li .pd-tr-name', (els) => els.map((e) => e.textContent));
const idOf = (page, name) => page.evaluate((n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n)?.id, name);
/** The tracks of the list with a kept copy, by name, with its bytes. */
const kept = (page) => page.evaluate(() => Object.fromEntries([...window.patchdeck.tracks.list.values()].filter((e) => e.stored !== undefined).map((e) => [e.name, e.stored])));
/** What lies in library/ of the origin's private files: each file's size by its name. */
const copies = (page) => page.evaluate(async () => {
  const out = {};
  for await (const [name, handle] of (await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true })).entries()) out[name] = (await handle.getFile()).size;
  return out;
});
/**
 * Waits for a state of the Library as the runner's until does; a wait that runs out says where the Library stood: its
 * copies, what was not kept, what is being written, the Keep switch, the room the browser gives, the lists, what is
 * shown, a name being typed, the focus and the last message.
 */
const copied = async (page, fn, arg, ms = 30000) => {
  try {
    await page.waitForFunction(fn, arg, { timeout: ms });
  } catch (err) {
    const stood = await page.evaluate(async () => { const t = window.patchdeck.tracks; const e = await navigator.storage.estimate(); const l = document.querySelector('pd-tracks'); return { tracks: [...t.list.values()].map((x) => [x.name, x.stored ?? null]), unkept: [...t.unkept], copying: [...t.copying], keepNew: t.keepNew, held: t.held, margin: t.limits.margin, room: e.quota - e.usage, crates: [...t.crates.values()].map((c) => [c.name, c.ids.length]), view: l.view, rows: l.parts.list.children.length, naming: l.parts.naming.hidden ? null : l.parts.named.value, focus: document.activeElement?.getAttribute('name') ?? document.activeElement?.localName, said: l.parts.msg.textContent }; }).catch(() => null);
    throw new Error(`${err.message.split('\n')[0]}; the Library stood at ${JSON.stringify(stood)}`);
  }
};
const usage = (page) => page.evaluate(async () => (await navigator.storage.estimate()).usage);
/** The engine's place of a deck in seconds of its track, and the clock, read together. */
const placeOf = (page, id) => page.evaluate((i) => { const p = window.patchdeck; return [p.sound.engine.reading(p.sound.made.get(i).blocks[0]).position / p.rig.get(i).deck.track.sampleRate, performance.now()]; }, id);

/**
 * The large library: `n` tracks as the list keeps them (names as long as a real library's, tempos, keys and lengths;
 * every 17th not analysed, every 23rd with no key), each with a kept copy of 64 bytes.
 */
const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B', 'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
const WORDS = ['Night', 'Alba', 'Señal', 'River', 'Élan', 'Dust', 'Minor', 'Tide', 'Ashes', 'Quiet', 'Zephyr', 'Halo'];
const many = (n) =>
  Array.from({ length: n }, (_, i) => {
    const j = (i * 7919) % n; // scattered, the same every run
    const facts = i % 17 === 0 ? {} : { bpm: 70 + (j % 110) + (j % 4) / 4, tempoSure: i % 5 === 0, key: i % 23 === 0 ? '' : KEYS[j % 24], keySure: i % 3 !== 0 };
    return { id: i.toString(16).padStart(32, '0'), name: `${WORDS[j % 12]} ${WORDS[(j * 5 + 3) % 12]} ${String(j).padStart(3, '0')}${i % 9 === 0 ? ' (Extended Club Mix, 2026 Remaster)' : ''}.flac`, size: 64, type: 'audio/flac', seconds: 150 + ((j * 37) % 400), added: 1000 + i, stored: 64, ...facts };
  });

/** Puts the large library on the device: its records, an analysis record for each (so none is asked for), and its copies where the browser can write them. */
const seed = (page, entries) => page.evaluate(async (list) => {
  const { store } = window.patchdeck.tracks;
  let copied = true;
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true });
    await Promise.all(list.map(async (e) => {
      const out = await (await dir.getFileHandle(e.id, { create: true })).createWritable();
      await out.write(new Uint8Array(e.size));
      await out.close();
    }));
  } catch {
    copied = false; // no private files to write here: the tracks are listed without a copy
  }
  await store.putAll('tracks', list.map((e) => [e.id, copied ? e : { ...e, stored: undefined }]));
  await store.putAll('analysis', list.map((e) => [e.id, { form: 0 }]));
  return copied;
}, entries);

/**
 * An init script for the large library: notes when the list is first read from the device (IndexedDB's getAll on the
 * tracks), when its last row is in the page, when style and layout are done with it and when the frame after has
 * begun; and from the reading on, the longest gap between two frames and how often the list was drawn (its render).
 */
const WATCH = (rows) => {
  const w = (window.libraryOpen = { read: 0, rows: 0, laid: 0, drawn: 0, gap: 0, frames: 0, renders: 0 });
  const define = customElements.define;
  customElements.define = function (name, kind, ...more) {
    if (name === 'pd-tracks') {
      const render = kind.prototype.render;
      kind.prototype.render = function (...args) {
        if (w.read) w.renders += 1;
        return render.apply(this, args);
      };
    }
    return define.call(this, name, kind, ...more);
  };
  const getAll = IDBObjectStore.prototype.getAll;
  IDBObjectStore.prototype.getAll = function (...args) {
    if (this.name === 'tracks' && !w.read) {
      w.read = performance.now();
      let last = w.read;
      const tick = (now) => {
        w.gap = Math.max(w.gap, now - last);
        w.frames += 1;
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    return getAll.apply(this, args);
  };
  const seen = new MutationObserver(() => {
    if (!document.querySelector(`pd-tracks li:nth-child(${rows})`)) return;
    seen.disconnect();
    w.rows = performance.now();
    document.querySelector('pd-tracks').getBoundingClientRect();
    w.laid = performance.now();
    requestAnimationFrame(() => requestAnimationFrame(() => (w.drawn = performance.now())));
  });
  seen.observe(document, { childList: true, subtree: true });
};

/** Sets a control of the Library as a hand's change would, and times the page's work on it: `work` until style and layout are done, `drawn` until the frame after has begun. Gives the names shown, in order. */
const timed = (page, name, value) => page.evaluate(async ([n, v]) => {
  const el = document.querySelector(`pd-tracks [name="${n}"]`);
  const t0 = performance.now();
  if (el.type === 'checkbox') el.checked = v;
  else el.value = v;
  el.dispatchEvent(new Event(el.type === 'search' ? 'input' : 'change', { bubbles: true }));
  document.querySelector('pd-tracks').getBoundingClientRect();
  const work = performance.now() - t0;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { work, drawn: performance.now() - t0, names: [...document.querySelectorAll('pd-tracks li .pd-tr-name')].map((e) => e.textContent) };
}, [name, value]);

/** The Library's own choices and fields under the least a target may be (the runner's smallTargets measures keys and boxes). */
const smallFields = (page) => page.evaluate(() => {
  const min = document.documentElement.hasAttribute('data-dj-touch') ? 56 : 44;
  return [...document.querySelectorAll('pd-tracks select, pd-tracks input[type="search"], pd-tracks input[type="text"]')].filter((el) => el.getClientRects().length && !el.closest('[hidden]')).map((el) => ({ name: el.getAttribute('name'), r: el.getBoundingClientRect() })).filter(({ r }) => Math.min(r.width, r.height) < min - 0.5).map(({ name, r }) => `${name}: ${Math.round(r.width)}x${Math.round(r.height)}`);
});

// --- the three hands: each works a key, a box, a choice and a field its own way --------------------------------
/** A choice's option by the keys: the arrows, from where it stands. */
async function arrowTo(page, select, value) {
  await select.focus();
  const steps = await select.evaluate((el, v) => [...el.options].findIndex((o) => o.value === v) - el.selectedIndex, value);
  for (let i = 0; i < Math.abs(steps); i += 1) await page.keyboard.press(steps > 0 ? 'ArrowDown' : 'ArrowUp');
}
/** Types into a field that has the focus, in place of what it holds. */
async function typeOver(page, text) {
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  if (text) await page.keyboard.type(text);
}
const HANDS = {
  mouse: (page) => ({
    press: (key) => key.click(),
    tick: async (box, on) => ((await box.isChecked()) === on ? undefined : box.click()),
    choose: (select, value) => select.selectOption(value), // the browser's own list of options, opened and clicked
    type: async (field, text) => (await field.click(), typeOver(page, text)),
  }),
  keys: (page) => ({
    press: async (key) => (await key.focus(), page.keyboard.press('Enter')),
    tick: async (box, on) => ((await box.isChecked()) === on ? undefined : (await box.focus(), page.keyboard.press('Space'))),
    choose: (select, value) => arrowTo(page, select, value),
    type: async (field, text) => (await field.focus(), typeOver(page, text)),
  }),
  // a finger's tap on a choice opens the browser's own picker, which no test can work: the tap is made, then the option is set as the picker sets it
  finger: (page) => ({
    press: (key) => key.tap(),
    tick: async (box, on) => ((await box.isChecked()) === on ? undefined : box.tap()),
    choose: async (select, value) => (await select.tap(), select.selectOption(value)),
    type: async (field, text) => (await field.tap(), typeOver(page, text)), // the letters come from the keyboard the screen shows
  }),
};

/**
 * Every control of the Library worked by one hand, on a list of three kept tracks with A on deck A; gives what came of
 * each step, to hold against the other hands' and against what must come of it.
 */
async function workAll(page, hand, h) {
  const until = (_page, fn, arg) => copied(page, fn, arg, 20000);
  const box = (name) => h.rowOf(page, name).locator('input[type="checkbox"]');
  const model = () => page.evaluate(() => { const t = window.patchdeck.tracks; return { crates: [...t.crates.values()].map((c) => [c.name, c.ids.length]), keep: t.keepNew, view: window.patchdeck.list.view }; });
  const crates = (n, count) => until(page, ([want, ids]) => { const c = [...window.patchdeck.tracks.crates.values()]; return c.length === want && (ids === null || c[0]?.ids.length === ids); }, [n, count]);
  const save = page.locator('pd-tracks form[name="naming"] button[type="submit"]');
  const out = {};
  // the Keep switch
  await hand.tick(part(page, 'keep'), false);
  out.keepOff = (await model()).keep;
  await hand.tick(part(page, 'keep'), true);
  out.keepOn = (await model()).keep;
  // a new list, two chosen tracks into it
  await hand.press(part(page, 'newCrate'));
  await hand.type(part(page, 'named'), 'Set one');
  await hand.press(save);
  await told(page, /“Set one” was made/); // a message comes when its action is all done: the next press never meets a half-done one
  const crate = await page.evaluate(() => [...window.patchdeck.tracks.crates.keys()][0]);
  for (const name of [A, B]) await hand.tick(box(name), true);
  await hand.choose(part(page, 'to'), crate);
  await hand.press(part(page, 'toCrate'));
  out.added = { said: await told(page, /Added \d+ track/), ...(await model()) };
  for (const name of [A, B]) await hand.tick(box(name), false);
  // the list shown; a track taken out by its row's key, one by "Take chosen out"
  await hand.choose(part(page, 'crate'), crate);
  out.inList = await names(page);
  await hand.press(h.rowOf(page, A).locator('button[data-act="out"]'));
  await crates(1, 1);
  out.afterOut = { said: await told(page, /Took \d+ track/), rows: await names(page) };
  await hand.tick(box(B), true);
  await hand.press(part(page, 'outChosen'));
  await crates(1, 0);
  await until(page, () => document.querySelectorAll('pd-tracks li').length === 0); // the rows follow once the change is kept
  out.afterOutChosen = { rows: await names(page), library: (await page.evaluate(() => window.patchdeck.tracks.list.size)) };
  // Rename, then Delete with its second press
  await hand.press(part(page, 'rename'));
  await hand.type(part(page, 'named'), 'Set two');
  await hand.press(save);
  out.renamed = { said: await told(page, /now called “Set two”/), crates: (await model()).crates };
  await hand.press(part(page, 'dropCrate'));
  out.deleteAsks = { key: await part(page, 'dropCrate').textContent(), crates: (await model()).crates.length };
  await hand.press(part(page, 'dropCrate'));
  await crates(0, null);
  out.deleted = { said: await told(page, /was deleted/), ...(await model()), rows: (await names(page)).length };
  // the order, and round
  await hand.choose(part(page, 'sort'), 'name');
  out.byName = await names(page);
  await hand.tick(part(page, 'down'), true);
  out.byNameDown = await names(page);
  out.kept = (await model()).view;
  await hand.tick(part(page, 'down'), false);
  await hand.choose(part(page, 'sort'), 'added');
  // a search
  await hand.type(part(page, 'search'), '124');
  await until(page, () => document.querySelectorAll('pd-tracks li').length < window.patchdeck.tracks.list.size);
  out.search = { rows: await names(page), count: await part(page, 'count').textContent() };
  await hand.type(part(page, 'search'), '');
  await until(page, () => document.querySelectorAll('pd-tracks li').length === window.patchdeck.tracks.list.size);
  // Fits: the tracks that fit what deck A plays
  await hand.choose(part(page, 'fits'), 'deck:A');
  out.fits = { rows: await page.$$eval('pd-tracks li', (lis) => lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.querySelector('.pd-tr-beat').textContent])), said: await part(page, 'fitSay').textContent() };
  await hand.choose(part(page, 'fits'), '');
  // the copy of a chosen track freed, then kept again
  await hand.tick(box(SLOW), true);
  await hand.press(part(page, 'freeChosen'));
  await until(page, (n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n).stored === undefined, SLOW);
  out.freed = { said: await told(page, /Freed the cop/), kept: Object.keys(await kept(page)).sort(), copies: Object.keys(await copies(page)).length, row: await h.rowOf(page, SLOW).locator('.pd-tr-state').textContent() };
  await hand.press(part(page, 'keepChosen'));
  await until(page, (n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n).stored !== undefined, SLOW);
  out.keptAgain = { kept: Object.keys(await kept(page)).sort(), copies: Object.keys(await copies(page)).length, row: await h.rowOf(page, SLOW).locator('.pd-tr-state').textContent() };
  await hand.tick(box(SLOW), false);
  return out;
}

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function libraryRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, analysed, rowOf, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `library: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const sound = name !== 'webkit';
  writeFileSync(`${FILES}/${SLOW}`, h.wavOf(40, beatTrack(100)));
  for (const [file, hz] of [['library-full-1.wav', 330], ['library-full-2.wav', 550]]) writeFileSync(`${FILES}/${file}`, h.wavOf(24, (t) => 0.3 * Math.sin(2 * Math.PI * hz * t))); // 4 MiB each
  const browser = await type.launch(launch);
  const errors = [];
  /** A page of its own on a browser that kept nothing, at level 2; `init`: scripts it runs before its own. */
  const fresh = async (options = {}, ...init) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
    for (const [script, arg] of init) await context.addInitScript(script, arg);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page };
  };
  const open = async (page, address = `${URL_}?level=2`) => {
    await page.goto(address);
    await ready(page);
  };
  /** Starts the sound and waits until the engine follows the desk. */
  const start = async (page) => {
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
  };
  const load = async (page, track, deck) => {
    await rowOf(page, track).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
    await until(page, ([d, title]) => { const t = window.patchdeck.rig.get(d).deck.track; return t.loaded && t.title === title; }, [deck, track.replace(/\.[^.]+$/, '')]);
  };
  const play = (page, deck) => page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
  const keptAll = (page, n) => copied(page, (want) => [...window.patchdeck.tracks.list.values()].filter((e) => e.stored !== undefined).length === want, n);
  say('browser', true, `${name} ${browser.version()}, Playwright, muted`);

  try {
    if (sound) {
      // --- a kept track plays with the network off; removing it frees its copy ----------------------------------
      const before = h.state(`${FILES}/${KEPT}`);
      const { context, page } = await fresh();
      await open(page);
      await until(page, () => !!navigator.serviceWorker?.controller, null, 20000); // the app is kept for offline use
      const able = await page.evaluate(() => ({ keepCopies: window.patchdeck.caps.keepCopies, keep: window.patchdeck.tracks.keepNew, box: document.querySelector('pd-tracks [name="keep"]').checked }));
      await pick(page, KEPT, A);
      await keptAll(page, 2);
      const id = await idOf(page, KEPT);
      const size = statSync(`${FILES}/${KEPT}`).size;
      const row = await rowOf(page, KEPT).locator('.pd-tr-state').textContent();
      const lies = await copies(page);
      say('a file added through the plain file input gets a kept copy: its row says so, and library/ holds its bytes under its fingerprint', able.keepCopies && able.keep && able.box && /Kept on this device/.test(row) && lies[id] === size, { ...able, row, copy: lies[id], size });
      // with the Keep switch off a file gets no copy
      await part(page, 'keep').uncheck();
      await pick(page, SLOW);
      await analysed(page, SLOW);
      for (const n of [KEPT, A]) await analysed(page, n);
      const off = await kept(page);
      say('with the Keep switch off a file added gets no copy', !(SLOW in off) && Object.keys(off).length === 2, Object.keys(off).join(', '));
      await part(page, 'keep').check();
      // a later visit, with no network
      await page.reload();
      await ready(page);
      await context.setOffline(true);
      await page.reload();
      await ready(page);
      const later = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.dataset.status])));
      let asked = 0;
      page.on('filechooser', () => (asked += 1));
      await load(page, KEPT, 'deck:A');
      await play(page, 'deck:A');
      await until(page, h.PLAYS, h.waitOn('deck:A'));
      const [p0, t0] = await placeOf(page, 'deck:A');
      await sleep(2000); // the stretch the place is measured over
      const [p1, t1] = await placeOf(page, 'deck:A');
      const speed = (p1 - p0) / ((t1 - t0) / 1000);
      say('a later visit with the network off: the kept track loads with no file question and plays, its place moving 0.9 to 1.1 s a second over 2 s', later[KEPT] === 'stored' && later[SLOW] === 'missing' && asked === 0 && speed >= 0.9 && speed <= 1.1, { statuses: later, asked, speed: +speed.toFixed(3), said: await said(page) });
      const lock = await page.evaluate(() => ({ able: window.patchdeck.lock.able, title: navigator.mediaSession?.metadata?.title, artist: navigator.mediaSession?.metadata?.artist, state: navigator.mediaSession?.playbackState, music: window.patchdeck.musicOn() }));
      say('while it plays, the lock screen\'s controls name the track where the browser has them, and the page knows music is being made', lock.music && (!lock.able || (lock.title === 'test-track' && lock.artist === 'Patchdeck' && lock.state === 'playing')), lock);
      // remove: the copy is freed, the deck plays on, the device's file is untouched
      const room0 = await page.evaluate(() => window.patchdeck.tracks.room());
      const used0 = await usage(page);
      await rowOf(page, KEPT).locator('button[data-act="remove"]').click();
      await until(page, (n) => ![...window.patchdeck.tracks.list.values()].some((e) => e.name === n), KEPT);
      const freedSaid = await told(page, /Removed “test-track/);
      const room1 = await page.evaluate(() => window.patchdeck.tracks.room());
      // the browser's own figure follows a moment later
      await soon(page, async ([was, bytes]) => was - (await navigator.storage.estimate()).usage >= 0.9 * bytes, [used0, size], 5000);
      const fell = used0 - (await usage(page));
      const [q0] = await placeOf(page, 'deck:A');
      await sleep(500); // the window its place must move in
      const [q1] = await placeOf(page, 'deck:A');
      const gone = !(id in (await copies(page)));
      say(`removing a track frees its copy: the file in library/ is gone, the kept sum falls by exactly its bytes${name === 'chromium' ? ", the browser's own figure by at least nine tenths of them," : ''} and the deck that plays it plays on`, gone && room0.used - room1.used === size && room0.count - room1.count === 1 && /copy kept here was freed/.test(freedSaid) && q1 > q0 && (name !== 'chromium' || fell >= 0.9 * size), { gone, keptFell: room0.used - room1.used, size, browserFell: fell, said: freedSaid, place: [q0, q1] });
      const after = h.state(`${FILES}/${KEPT}`);
      say('the file on the device is untouched by the copy and by its removal (size, time and SHA-256)', JSON.stringify(before) === JSON.stringify(after), `${after.size} bytes`);
      // a copy the browser deleted: said once, the track stays and takes its file again
      await page.evaluate(async (i) => (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).removeEntry(i), await idOf(page, A));
      await page.reload();
      await ready(page);
      await until(page, () => !document.querySelector('pd-tracks [name="msg"]').hidden, null, 10000);
      const lost = { said: await said(page), status: await rowOf(page, A).getAttribute('data-status'), row: await rowOf(page, A).locator('.pd-tr-state').textContent(), listed: (await names(page)).includes(A) };
      await page.reload();
      await ready(page);
      await sleep(500); // a window: the message must not come a second time
      const again = await page.evaluate(() => document.querySelector('pd-tracks [name="msg"]').hidden);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, A).locator('button[data-act="find"]').click()]);
      await chooser.setFiles(`${FILES}/${A}`);
      await keptAll(page, 1);
      say('a kept copy the browser deleted: the page says so once, the track stays on the list, and Pick file gives it its file and a copy again', /deleted the kept copy of 1 track/.test(lost.said) && lost.status === 'missing' && /Pick the file again/.test(lost.row) && lost.listed && again && (await rowOf(page, A).getAttribute('data-status')) === 'ready', lost);
      await context.setOffline(false);
      await context.close();

      // --- full storage -----------------------------------------------------------------------------------------
      {
        const { context: c, page: p } = await fresh();
        await open(p);
        await start(p);
        const margin = await p.evaluate(() => window.patchdeck.tracks.limits.margin);
        const tight = { rule: '', write: '' };
        const cdp = name === 'chromium' ? await c.newCDPSession(p) : null;
        const origin = new URL(URL_).origin;
        // the margin: a copy that would leave less room than it is not kept. The margin is set 1 MiB under the room the browser
        // says there is (no test can set that figure: the protocol's quota for a site changes what Chromium lets be written, not
        // what it says is free), so a file of 4 MiB would leave less
        await p.evaluate(async () => { const e = await navigator.storage.estimate(); window.patchdeck.tracks.limits.margin = e.quota - e.usage - 1048576; });
        await pick(p, 'library-full-1.wav');
        await copied(p, () => window.patchdeck.tracks.unkept.size === 1, null, 15000);
        tight.rule = await rowOf(p, 'library-full-1.wav').locator('.pd-tr-state').textContent();
        const ruleSaid = await told(p, /not enough room on this device/);
        if (cdp) {
          // and with the margin taken away and the site's quota 1 MiB over what it uses: the browser refuses the write itself
          await p.evaluate(() => (window.patchdeck.tracks.limits.margin = 0));
          await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: (await usage(p)) + MIB });
          await pick(p, 'library-full-2.wav');
          await copied(p, () => window.patchdeck.tracks.unkept.size === 2, null, 15000);
          tight.write = await rowOf(p, 'library-full-2.wav').locator('.pd-tr-state').textContent();
          await cdp.send('Storage.overrideQuotaForOrigin', { origin });
        }
        const left = await copies(p);
        await load(p, 'library-full-1.wav', 'deck:A');
        const state = await p.evaluate(() => ({ listed: window.patchdeck.tracks.list.size, unkept: [...window.patchdeck.tracks.unkept.values()], stored: [...window.patchdeck.tracks.list.values()].filter((e) => e.stored !== undefined).length, margin: window.patchdeck.row.libraryMarginMB }));
        say(`full storage (the room 1 MiB over the margin${cdp ? '; then no margin and a quota 1 MiB over what the site uses, so the write is refused' : ''}): a file of 4 MiB gets no copy, the row and a message say why, library/ holds no part of one, and the track still loads from its own file`, /Not kept: not enough room/.test(tight.rule) && (!cdp || /Not kept: not enough room/.test(tight.write)) && /not enough room on this device/.test(ruleSaid) && Object.keys(left).length === 0 && state.stored === 0 && state.unkept.every((u) => u === 'full') && margin === TABLE.standard.libraryMarginMB * MIB, { ...tight, said: ruleSaid, left, ...state });
        await c.close();
      }

      // --- the lasting-storage words, by what the browser answers -----------------------------------------------
      {
        const words = {};
        for (const promised of [true, false]) {
          const { context: c, page: p } = await fresh({}, [(yes) => { StorageManager.prototype.persisted = async () => yes; StorageManager.prototype.persist = async () => yes; }, promised]);
          await open(p);
          await pick(p, KEPT);
          await keptAll(p, 1);
          await until(p, () => /1 track/.test(document.querySelector('pd-tracks [name="room"]').textContent));
          words[promised] = { lasting: await part(p, 'lasting').textContent(), state: await part(p, 'lasting').getAttribute('data-lasting'), room: await part(p, 'room').textContent(), panel: await p.locator('pd-tracks').innerText() };
          await c.close();
        }
        say('the lasting-storage words follow what the browser answers: promised, or not (then it may delete what it stored, some after about a week without a visit)', /has promised to keep them/.test(words.true.lasting) && words.true.state === 'granted' && /has not promised/.test(words.false.lasting) && /about a week without a visit/.test(words.false.lasting) && words.false.state === 'refused' && /Kept here: 1 track, \d+ MiB\./.test(words.true.room), { promised: words.true.lasting, not: words.false.lasting, room: words.true.room });
        const table = Object.entries(en).filter(([key]) => /^(library|tracks)\./.test(key)).flatMap(([key, text]) => (typeof text === 'string' ? [text] : Object.values(text)).filter((x) => NAMED.test(x)).map(() => key));
        const shown = [words.true.panel, words.false.panel].filter((x) => NAMED.test(x)).length;
        say('no word of the Library names a browser, its maker or a system: not in the text table, not on the panel', table.length === 0 && shown === 0, table.join(', ') || `${Object.keys(en).filter((k) => /^(library|tracks)\./.test(k)).length} texts`);
      }

      // --- every control by a mouse, the keys and a finger ------------------------------------------------------
      {
        const results = {};
        let walk = null;
        let playing = null;
        let facts = [];
        for (const kind of name === 'chromium' ? ['mouse', 'keys', 'finger'] : ['mouse', 'keys']) {
          const { context: c, page: p } = await fresh(kind === 'finger' ? { hasTouch: true } : {});
          await open(p);
          await start(p);
          await pick(p, A, B, SLOW);
          await keptAll(p, 3);
          for (const n of [A, B, SLOW]) await analysed(p, n);
          await load(p, A, 'deck:A');
          await until(p, () => !!window.patchdeck.rig.get('deck:A').deck.track.grid);
          results[kind] = await workAll(p, HANDS[kind](p), h);
          if (kind === 'keys') {
            // the keyboard walk, with a list shown and a track chosen, so that every key of the Library is there to reach
            await p.evaluate(async () => { const t = window.patchdeck.tracks; await t.toCrate(await t.makeCrate('Walk'), [...t.list.keys()]); });
            await part(p, 'crate').selectOption({ index: 1 });
            await rowOf(p, B).locator('input[type="checkbox"]').check();
            walk = (await h.keyboardWalk(p, 200)).filter((s) => s.where === 'tracks');
            playing = await p.evaluate(() => window.patchdeck.list.playing('deck:A'));
            facts = await p.evaluate(() => [...window.patchdeck.tracks.list.values()].map(({ id, name: n, bpm, key, keySure }) => ({ id, name: n, bpm, key, keySure })));
          }
          await c.close();
        }
        const r = results.mouse;
        const fits = facts.filter((e) => e.id !== playing.id && fitOf(e, playing)).map((e) => e.name);
        say('every control of the Library by a mouse does what it says: Keep, a new list, tracks added to it and taken out, Rename, Delete on its second press, the order, the search, Fits, a copy freed and kept again',
          r.keepOff === false && r.keepOn === true && JSON.stringify(r.added.crates) === '[["Set one",2]]' && /Added 2 tracks to “Set one”/.test(r.added.said) && r.inList.join() === [A, B].join() && r.afterOut.rows.join() === B && /Took 1 track out/.test(r.afterOut.said) && r.afterOutChosen.rows.length === 0 && r.afterOutChosen.library === 3 &&
          JSON.stringify(r.renamed.crates) === '[["Set two",0]]' && /Press again/.test(r.deleteAsks.key) && r.deleteAsks.crates === 1 && r.deleted.crates.length === 0 && r.deleted.view.crate === '' && r.deleted.rows === 3 && /was deleted\. Its tracks stay/.test(r.deleted.said) &&
          r.byName.join() === [SLOW, A, B].join() && r.byNameDown.join() === [B, A, SLOW].join() && r.kept.sort === 'name' && r.kept.down === true && r.search.rows.join() === B && r.search.count === '(1 of 3)' &&
          r.fits.rows.map((x) => x[0]).join() === fits.join() && fits.includes(B) && !fits.includes(SLOW) && r.fits.rows.every((x) => /To fit: /.test(x[1])) && /Tracks that fit deck A/.test(r.fits.said) && /Keep key/.test(r.fits.said) &&
          !r.freed.kept.includes(SLOW) && r.freed.copies === 2 && /Freed the copy of 1 track/.test(r.freed.said) && r.keptAgain.kept.includes(SLOW) && r.keptAgain.copies === 3 && /Kept on this device/.test(r.keptAgain.row), r);
        for (const kind of Object.keys(results).filter((k) => k !== 'mouse')) {
          const differs = Object.keys(r).filter((k) => JSON.stringify(results[kind][k]) !== JSON.stringify(r[k]));
          say(`every control of the Library by ${kind === 'keys' ? 'the keys' : 'a finger (a touch screen)'} gives what the mouse gives`, differs.length === 0, differs.map((k) => `${k}: ${JSON.stringify(results[kind][k])}`).join('; ') || `${Object.keys(r).length} steps`);
        }
        const need = { 'Keep switch': /checkbox\|\|Keep a copy/, 'List': /select\|\|List/, 'New list': /list key\|\|New list/, 'Rename list': /list key\|\|Rename list/, 'Delete list': /list key\|\|Delete list/, 'Sort by': /select\|\|Sort by/, 'Reverse': /checkbox\|\|Reverse/, 'Fits': /select\|\|Fits/, 'Search': /input\|\|Search/, 'Add chosen to': /select\|\|Add chosen to/, 'Add': /list key\|\|Add$/, 'Keep copies': /list key\|\|Keep copies of chosen/, 'Free copies': /list key\|\|Free copies of chosen/, 'Take chosen out': /list key\|\|Take chosen out/, "a row's Take out": /list key\|\|Take .* out of this list/ };
        const unreached = Object.entries(need).filter(([, re]) => !walk.some((s) => re.test(s.id))).map(([what]) => what);
        const bad = walk.filter((s) => !s.ring || !s.shown).map((s) => s.id);
        say('the keyboard walk reaches every control of the Library, each with its focus ring', unreached.length === 0 && bad.length === 0, unreached.concat(bad).join('; ') || `${walk.length} stops in the Library`);
      }
    }

    // --- 500 tracks -----------------------------------------------------------------------------------------------
    {
      const entries = many(MANY);
      const { context, page } = await fresh({}, [WATCH, MANY]);
      await open(page);
      const seeded = await seed(page, entries);
      const figures = { open: [], laid: [], sort: [], sortDrawn: [], search: [], searchDrawn: [], gap: [] };
      const wrong = [];
      if (sound) {
        for (let run = 0; run < 3; run += 1) {
          await page.reload();
          await ready(page);
          await until(page, () => window.libraryOpen.drawn > 0, null, 20000);
          const shown = await names(page);
          if (shown.join('|') !== entries.map((e) => e.name).join('|')) wrong.push(`run ${run + 1}: ${shown.length} rows, not the ${MANY} in the order added`);
          for (const by of ['name', 'tempo', 'key', 'length']) {
            for (const down of [false, true]) {
              const one = down ? await timed(page, 'down', true) : await timed(page, 'sort', by);
              figures.sort.push(one.work);
              figures.sortDrawn.push(one.drawn);
              if (one.names.join('|') !== order(entries, by, down ? -1 : 1).map((e) => e.name).join('|')) wrong.push(`run ${run + 1}: by ${by}${down ? ', turned round' : ''}`);
            }
            await timed(page, 'down', false);
          }
          await timed(page, 'sort', 'added');
          for (const text of ['e', 'el', 'ela', 'elan', 'elan 0', '120-128', 'F#m', '3:30', '']) {
            const one = await timed(page, 'search', text);
            figures.search.push(one.work);
            figures.searchDrawn.push(one.drawn);
            if (one.names.join('|') !== entries.filter((e) => matches(e, query(text))).map((e) => e.name).join('|')) wrong.push(`run ${run + 1}: the search "${text}"`);
          }
          const w = await page.evaluate(() => window.libraryOpen);
          figures.open.push(w.drawn - w.read);
          figures.laid.push(w.laid - w.read);
          figures.gap.push(w.gap);
        }
        const most = Object.fromEntries(Object.entries(figures).map(([k, v]) => [k, +Math.max(...v).toFixed(1)]));
        // The page never stops for long: each order and each keystroke has its frame after it in under MOST_PAUSE_MS. The longest
        // gap between any two frames from the list's reading on is judged in Chromium only: headless Firefox leaves gaps of 110 to
        // 330 ms between frames while the page starts with an empty list too, on the files before the Library as well (measured on
        // the laptop, 20 Dec 2026), so its figure says nothing of the list and is only reported.
        const pause = Math.max(most.sortDrawn, most.searchDrawn);
        if (seeded) {
          // the same 500 with no analysis kept, each too long to analyse here: none is asked for, so no kept copy is read for one
          await page.evaluate(async (list) => {
            const { store } = window.patchdeck.tracks;
            await store.clear('analysis');
            await store.putAll('tracks', list.map((e) => [e.id, { ...e, seconds: 36000 }]));
          }, entries);
          await page.reload();
          await ready(page);
          await until(page, () => window.libraryOpen.drawn > 0, null, 20000);
          await sleep(1500); // a window for what comes after the list is drawn
          const bare = await page.evaluate(() => ({ open: +(window.libraryOpen.drawn - window.libraryOpen.read).toFixed(1), renders: window.libraryOpen.renders, read: [...window.patchdeck.tracks.files.keys()].length }));
          say(`${MANY} kept tracks with no analysis, each too long to analyse here: the list is drawn at most 10 times as it opens (not once a track), from its reading to its last row in ${MOST.open} ms or less, and no copy is read`, bare.renders <= 10 && bare.open <= MOST.open && bare.read === 0, bare);
          // the same 500 short enough to analyse: all are asked for at once (queued) and then analysed one after another; the
          // list is drawn at most once a frame for their analyses' changes, so their queueing draws it once a frame, not 500 times
          await page.evaluate(async (list) => {
            const { store } = window.patchdeck.tracks;
            await store.clear('analysis');
            await store.putAll('tracks', list.map((e) => [e.id, { ...e, seconds: 200 }]));
          }, entries);
          await page.reload();
          await ready(page);
          await until(page, () => window.libraryOpen.drawn > 0, null, 20000);
          await until(page, (n) => [...window.patchdeck.tracks.list.keys()].filter((id) => window.patchdeck.analyses.state(id)).length >= n, MANY, 20000).catch(() => {});
          await sleep(1500); // a window for what comes after they are queued
          const queued = await page.evaluate(() => ({ renders: window.libraryOpen.renders, frames: window.libraryOpen.frames, asked: [...window.patchdeck.tracks.list.keys()].filter((id) => window.patchdeck.analyses.state(id)).length }));
          // at most once a frame from the list's reading on, and the opening's own draws (10, as above)
          say(`${MANY} kept tracks with no analysis, each short enough to analyse: all are asked for, and the list is drawn at most once a frame meanwhile, and 10 times more as it opens (not once a change of an analysis)`, queued.asked === MANY && queued.renders <= queued.frames + 10, queued);
          await seed(page, entries); // as before, for the layouts below
        }
        say(`${MANY} tracks, three times: the list from its reading to its last row drawn in ${MOST.open} ms or less, each order (name, tempo, key and length, both ways) in ${MOST.sort} ms or less and a search's keystroke in ${MOST.search} ms or less of the page's own work, each with its frame after it in under ${h.MOST_PAUSE_MS} ms, in the order and with the finds library.js gives${name === 'chromium' ? `, and no gap of ${h.MOST_PAUSE_MS} ms or more between two frames` : ''}`,
          wrong.length === 0 && most.open <= MOST.open && most.sort <= MOST.sort && most.search <= MOST.search && pause < h.MOST_PAUSE_MS && (name !== 'chromium' || most.gap < h.MOST_PAUSE_MS), wrong.join('; ') || `the largest of three: open ${most.open} ms (rows laid out after ${most.laid} ms), a sort ${most.sort} ms (${most.sortDrawn} ms to the frame after), a keystroke ${most.search} ms (${most.searchDrawn} ms to the frame after), the longest gap between frames ${most.gap} ms${name === 'chromium' ? '' : ' (reported)'}; copies ${seeded ? 'kept' : 'not kept here'}`);
      }
      // --- the four forms with the large library, at levels 1 and 4 ---------------------------------------------
      for (const level of [1, 4]) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await open(page, `${URL_}?level=${level}`);
        await until(page, (n) => document.querySelectorAll('pd-tracks li').length >= n, MANY, 20000);
        if (sound) {
          // analysed tracks on the decks, as a set has them
          await start(page);
          await pick(page, A, B);
          for (const n of [A, B]) await analysed(page, n);
          await part(page, 'search').fill('match-');
          await load(page, A, 'deck:A');
          if (level > 1) await load(page, B, 'deck:B');
          await part(page, 'search').fill('');
          await until(page, () => ['deck:A', 'deck:B'].every((d) => { const m = window.patchdeck.rig.get(d); return !m || !!m.deck.track.grid; }));
        }
        const rows = await page.locator('pd-tracks li').count();
        for (const [w, hh] of h.SIZES) {
          await h.sizeTo(page, w, hh);
          const m = await page.evaluate(() => { const root = document.documentElement; const list = document.querySelector('pd-tracks'); return { sw: root.scrollWidth, cw: root.clientWidth, sh: root.scrollHeight, ch: root.clientHeight, form: document.getElementById('app').dataset.form, listScrolls: list.scrollHeight > list.clientHeight + 1 && getComputedStyle(list).overflowY === 'auto' }; });
          const t = await h.smallTargets(page, 'pd-tracks');
          const fields = await smallFields(page);
          await h.shot(page, `${name}-library-${level}-${w}x${hh}`);
          // (a long box takes the long form at level 4 only from 3440 by 1080 on, forms.js)
          const still = m.form === 'long' && level === 1;
          say(`${rows} tracks at level ${level}: no sideways scroll at ${w} by ${hh} (${m.form} form${still ? '; the page does not scroll, the list scrolls by itself' : ''})`, m.sw <= m.cw && (!still || (m.sh <= m.ch && m.listScrolls)), `${m.sw} / ${m.cw}; height ${m.sh} / ${m.ch}${still ? `; the list scrolls: ${m.listScrolls}` : ''}`);
          say(`${rows} tracks at level ${level}: no target of the Library under ${t.min} px at ${w} by ${hh}, its choices and fields included`, t.small.length === 0 && fields.length === 0, [...t.small.slice(0, 6), ...fields].join('; ') || `${t.n} targets`);
        }
      }
      await context.close();
    }

    if (sound) {
      // --- a new version of the app never lands while music is made ---------------------------------------------
      const v2 = h.newVersion('v2');
      const v3 = h.newVersion('v3', v2);
      const server = await serve(0, undefined, h.CACHE);
      try {
        const url = `http://127.0.0.1:${server.address().port}/`;
        const { context, page } = await fresh();
        await open(page, `${url}?level=6`);
        await until(page, () => !!navigator.serviceWorker.controller, null, 15000);
        await start(page);
        await pick(page, A);
        await analysed(page, A);
        await load(page, A, 'deck:A');
        await play(page, 'deck:A');
        await until(page, h.PLAYS, h.waitOn('deck:A'));
        server.root = v2;
        await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
        await until(page, () => !document.getElementById('update').hidden, null, 20000);
        const offered = { said: await page.textContent('#status'), waits: await page.locator('#update button').getAttribute('aria-disabled') };
        let loads = 0;
        page.on('load', () => (loads += 1));
        const [p0, t0] = await placeOf(page, 'deck:A');
        await page.click('#update button', { force: true }); // the key is marked as not to be used now, and still takes the press: it says why
        await sleep(5000); // the window no page may load in, while the deck plays on
        const [p1, t1] = await placeOf(page, 'deck:A');
        const tapped = { said: await page.textContent('#status'), loads, moved: +(p1 - p0).toFixed(2), seconds: +((t1 - t0) / 1000).toFixed(2), version: await page.evaluate(() => [...document.scripts].some((s) => /\.v2\./.test(s.src))) };
        say('a new version arrives while a deck plays: Update says to stop the music first, a tap on it loads no page within 5 s, and the deck\'s place moves on by 4.5 s or more', /waits while music plays/.test(offered.said) && offered.waits === 'true' && /stop the decks/.test(tapped.said) && loads === 0 && !tapped.version && tapped.moved >= 4.5, { offered, tapped });
        // the deck stopped, the drum machine alone: it holds the update too
        await play(page, 'deck:A');
        await until(page, h.STANDS, h.waitOn('deck:A'));
        await page.click('dj-drums dj-button[name="play"] button');
        await until(page, () => window.patchdeck.musicOn());
        await page.click('#update button', { force: true });
        await sleep(1500); // a window: no page may load in it
        const drums = { waits: await page.locator('#update button').getAttribute('aria-disabled'), loads, said: await page.textContent('#status') };
        await page.click('dj-drums dj-button[name="play"] button');
        await until(page, () => !window.patchdeck.musicOn());
        const quiet = await page.locator('#update button').getAttribute('aria-disabled');
        const t2 = Date.now();
        const loaded = page.waitForEvent('load', { timeout: 10000 });
        await page.click('#update button');
        await loaded;
        const took = Date.now() - t2;
        await ready(page);
        const now = await page.evaluate(async () => ({ v2: [...document.scripts].some((s) => /\.v2\./.test(s.src)), caches: (await caches.keys()).filter((k) => k.startsWith('patchdeck-')).length }));
        say('the drum machine alone holds the update as well; once everything has stopped, a tap on Update loads the new version within 10 s', drums.waits === 'true' && drums.loads === 0 && /stop the decks/.test(drums.said) && quiet === 'false' && now.v2 && took <= 10000 && now.caches === 2, { drums, quiet, took, ...now });
        // a tap taken while all is quiet, and Play pressed at once after it, before the new version has taken over (the
        // page may reload only after its tap was taken): the page stays as it is under the music, until a quiet tap
        await start(page);
        await load(page, A, 'deck:A');
        server.root = v3;
        await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
        await until(page, () => !document.getElementById('update').hidden, null, 20000);
        loads = 0;
        await page.evaluate(() => {
          window.tookOver = false;
          navigator.serviceWorker.addEventListener('controllerchange', () => (window.tookOver = true));
          document.querySelector('#update button').click(); // nothing plays: the tap is taken
          document.querySelector('dj-deck[module="deck:A"] dj-button[name="play"] button').click();
        });
        const [q0, s0] = await placeOf(page, 'deck:A');
        await sleep(5000); // the window no page may load in, while the deck plays on
        const [q1, s1] = await placeOf(page, 'deck:A').catch(() => [NaN, NaN]); // a page that loaded again has no sound to read
        const race = { loads, tookOver: await page.evaluate(() => window.tookOver), moved: +(q1 - q0).toFixed(2), seconds: +((s1 - s0) / 1000).toFixed(2), shown: await page.evaluate(() => !document.getElementById('update').hidden), said: await page.textContent('#status') };
        if (!loads) {
          await play(page, 'deck:A');
          await until(page, h.STANDS, h.waitOn('deck:A'));
          const t3 = Date.now();
          const again = page.waitForEvent('load', { timeout: 10000 });
          await page.click('#update button');
          await again;
          race.took = Date.now() - t3;
          await ready(page);
          race.v3 = await page.evaluate(() => [...document.scripts].some((s) => /\.v3\./.test(s.src)));
        }
        say('Update tapped while all is quiet, and Play pressed at once after it: the new version takes over and no page loads while the deck plays (it moves on by 4.5 s or more); Update stays and says to stop first; once the deck stopped, a tap loads the new version within 10 s', race.tookOver && race.loads === 0 && race.moved >= 4.5 && race.shown && /stop the decks/.test(race.said) && race.v3 && race.took <= 10000, race);
        await context.close();
      } finally {
        server.close();
        rmSync(v2, { recursive: true, force: true });
        rmSync(v3, { recursive: true, force: true });
      }
    }
  } catch (err) {
    say('the run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
