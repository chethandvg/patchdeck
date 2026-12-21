// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The part "desk" of the browser runner (level 7's frame, the free desk and edit mode). In Chromium and
// Firefox, muted, at Free: Edit desk shows the Add list and the empty sockets; decks C and D come in by a socket (a
// mouse) and by the list (the keys); four analysed tracks play on four decks; the channels stand C, A, B, D on the
// page and the shared strip's rows too; every kind of module is added, switched off and removed while the decks play,
// by a mouse and by the keys, and the engine follows (each module's blocks are made, or gone), with no late block and
// nothing refused; the pads moved past the drum machine with a grip's arrow key, and the whole free desk, are the same
// after a reload. The full rig of level 7 (four decks, two on Keep key, two effects units engaged, the players at their
// heaviest, the looper playing a layer and recording a second, the recorder taking the master) is timed on the audio
// thread from the engine's running totals (Engine.work): its mean block must stay within a quarter of a block. With analysed tracks on the four
// decks, edit mode off and on, at every size of the runner and 3840 by 1080: no sideways scroll, no target under the
// least, no key over another, no word cut and nothing past its module's frame. No light flashes
// (Chromium judged; Firefox draws too few frames headless, so it is reported). WebKit on Windows has no audio: there
// the same free desk with four empty decks is measured at every size. First, in Chromium and Firefox, nothing on the
// desk moves while tracks come and go on a deck (playStill), and in Chromium Start sound stands still while the page
// starts on a slowed processor (startStill).
import { fileURLToPath } from 'node:url';
import { MATCH } from '../beat-track.mjs';
import { judge, lightsOver } from './lights.mjs';
import { TABLE, engineLimits } from '../../src/device.js';
import { CHANNEL_ORDER, freeOf, fromSaved } from '../../src/free.js';
import { setupOf } from '../../src/setups.js';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
/**
 * The runner's sizes (run.mjs), the widest long display, and the edges of four strips in one row (forms.js, FOUR.strip:
 * 1019 two by two, 1020 one row; 964 by 1200 and 1000 by 800 had each channel run past its frame with strips of 210 px).
 */
const SIZES = [[320, 700], [390, 844], [601, 900], [768, 1024], [834, 1112], [964, 1200], [1000, 800], [1019, 800], [1020, 800], [1280, 800], [2560, 1000], [3000, 1010], [3440, 1080], [1080, 1920], [3840, 1080]];
/** The same file as MATCH[0] under a library's long name (run.mjs writes it): a deck's title must not grow the desk. */
const LONG_NAME = 'Somebody and Somebody Else - A Really Quite Long Track Title From A Real Library (Extended Club Mix, 2026 Remaster).wav';
/** Each deck's track: the long name on A and D, the 124 BPM track on B and C. */
const ON = { A: LONG_NAME, B: MATCH[1].name, C: MATCH[1].name, D: LONG_NAME };
/** Level 7 as a free desk (the full rig: four decks, both effects units, the players, the looper, the watchers). */
const FULL = freeOf(setupOf(7));
/**
 * Where the desk is watched while tracks come and go on one deck: level 7 two by two (964 by 1200, and the tall form)
 * and four across (1280 by 800; deck C, over the strips and players below it), levels 4 and 5 beside the mixer, level 5
 * on the long display (a cell of a set height), and levels 1, 5 and 6 on a phone (deck B at level 6, over the players).
 */
const STILL = [
  { level: 7, w: 964, h: 1200, deck: 'deck:A' },
  { level: 7, w: 1080, h: 1920, deck: 'deck:A' },
  { level: 7, w: 1280, h: 800, deck: 'deck:C' },
  { level: 4, w: 1280, h: 800, deck: 'deck:A' },
  { level: 5, w: 1280, h: 800, deck: 'deck:A' },
  { level: 5, w: 3440, h: 1080, deck: 'deck:A' },
  { level: 1, w: 390, h: 844, deck: 'deck:A' },
  { level: 5, w: 390, h: 844, deck: 'deck:A' },
  { level: 6, w: 390, h: 844, deck: 'deck:B' },
];
/**
 * What happens to the deck, in order: the long name loaded on the empty deck and analysed while it is watched (120 BPM:
 * seven tempo readings), the 124 BPM track in its place once that is analysed (six readings: double, 248, is over 240),
 * Unload, then, with Learn on, a track that is not analysed (`bare`: as where the browser cannot analyse), so it has no
 * beat grid and the deck's caption says its longer sentence.
 */
const CHANGES = [
  { what: 'a track loads on the empty deck and is analysed (a 113-character name, seven tempo readings)', file: LONG_NAME },
  { what: 'an analysed track replaces it (six tempo readings for seven)', file: MATCH[1].name },
  { what: 'the track is unloaded' },
  { what: 'a track without a beat grid loads with Learn on (the caption\'s longer sentence)', file: 'test-track.wav', bare: true },
];

/**
 * A deck keeps one height whatever its track, so nothing on the desk moves when a track comes or goes. From the press
 * of Load (or Unload) until a second after the deck holds the new track with its analysis (or none), every deck's Play
 * key and every module's place and height are read in every frame (a read lays the page out as it is at that moment,
 * so it also sees a state that is never drawn), in a fresh context for each size, so that the tracks are analysed anew.
 * @param {string} name @param {any} browser @param {any} h @param {(what: string, ok: boolean, detail?: any) => void} say
 */
export async function playStill(name, browser, h, say) {
  const { ready, until, analysed, rowOf, URL_ } = h;
  for (const c of STILL) {
    const context = await browser.newContext({ viewport: { width: c.w, height: c.h } });
    const page = await context.newPage();
    const at = `level ${c.level} at ${c.w} by ${c.h}, deck ${c.deck.slice(-1)}`;
    let step = 'the page';
    try {
      await page.goto(`${URL_}?level=${c.level}`);
      await ready(page);
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      const add = (list) => page.setInputFiles('pd-tracks input[name="pick"]', list.map((s) => `${FILES}/${s.file}`));
      await add(CHANGES.filter((s) => s.file && !s.bare));
      await page.locator(`dj-deck[module="${c.deck}"]`).scrollIntoViewIfNeeded();
      const readings = [];
      for (const s of CHANGES) {
        step = s.what;
        if (s.bare) {
          // Learn on (as its key does), and no analysis from here on (as where the browser cannot analyse)
          await page.evaluate(() => { document.body.setAttribute('data-dj-learn', ''); window.patchdeck.analyses.parts.able = false; });
          await add([s]);
          await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), s.file);
        } else if (s.file && readings.length) await analysed(page, s.file); // the track that takes the deck comes with its readings
        await page.evaluate(() => (window.watching = false));
        const watch = page.evaluate(
          ([id, unload, bare]) =>
            new Promise((done) => {
              // A place on the page, against the root's own box, unrounded: a move is any change over 0.01 px, under the
              // least step of a layout (1/64 px in Chromium, 1/60 px in Firefox), so a sub-pixel move counts too; a
              // scroll changes places against the root by about 0.001 px (Firefox, measured), which rounding to whole
              // pixels turned into 1 px "moves" of boxes that stand at a half pixel.
              let page = { left: 0, top: 0 };
              const at = (box) => [box.left - page.left, box.top - page.top];
              const places = () => {
                page = document.documentElement.getBoundingClientRect();
                const m = {};
                for (const el of document.querySelectorAll('.pd-desk [module]')) {
                  if (!el.getClientRects().length) continue;
                  const r = el.getBoundingClientRect();
                  m[el.getAttribute('module')] = [...at(r), r.height];
                  const play = el.matches('dj-deck') ? el.querySelector('dj-button[name="play"]') : null;
                  if (play?.getClientRects().length) m[`${el.getAttribute('module')} Play`] = at(play.getBoundingClientRect());
                }
                return m;
              };
              const off = (a, b) => !a || !b || a.some((v, i) => Math.abs(v - b[i]) > 0.01);
              const said = (p) => (p ? p.map((v) => +v.toFixed(2)).join(', ') : 'none');
              const track = () => window.patchdeck.rig.get(id).deck.track;
              const from = track().id;
              const over = (t) => (unload ? !t.loaded && !t.loading : t.id !== from && t.loaded && !t.analysing && !!t.grid !== bare);
              const t0 = performance.now();
              const first = places();
              const moves = [];
              let [last, frames, ended, seen] = [first, 0, 0, ''];
              window.watching = true;
              const frame = () => {
                frames += 1;
                const now = places();
                const t = track();
                const state = `${t.loading ? 'loading' : t.loaded ? 'loaded' : 'no track'}${t.analysing ? ', analysing' : ''}${t.grid ? ', grid' : ''}`;
                if (!seen.endsWith(state)) seen += `${seen ? ' > ' : ''}${state}`;
                // (x, y and height, against the first frame: a creep of many small steps counts as well)
                for (const k of new Set([...Object.keys(now), ...Object.keys(last)])) {
                  if (off(now[k], first[k]) && off(now[k], last[k]) && moves.length < 8) moves.push({ ms: Math.round(performance.now() - t0), what: k, from: said(last[k]), to: said(now[k]), state });
                }
                last = now;
                if (!ended && over(t)) ended = performance.now();
                const caption = document.querySelector(`[module="${id}"] .dk-main > .dj-m-caption`);
                if ((ended && performance.now() - ended > 1000) || performance.now() - t0 > 60000) done({ moves, frames, seen, over: !!ended, watched: Object.keys(first).length, readings: t.tempo?.readings.length ?? 0, caption: caption?.getClientRects().length ? caption.firstChild.textContent : '', form: Number(document.querySelector(`[module="${id}"] .dk`)?.dataset.form), ms: Math.round(performance.now() - t0) });
                else requestAnimationFrame(frame);
              };
              requestAnimationFrame(frame);
            }),
          [c.deck, !s.file, !!s.bare],
        );
        await until(page, () => window.watching === true);
        if (s.file) await rowOf(page, s.file.slice(0, 40)).locator(`button[data-act="load"][data-deck="${c.deck}"]`).click();
        else await page.click(`dj-deck[module="${c.deck}"] dj-button[name="unload"] button`);
        const r = await watch;
        readings.push(r.readings);
        // the first load is seen through its analysis; the track in its place has another number of readings; the track
        // without a grid has the caption's longer sentence where the deck shows the close-up's caption (form 4 and up, not
        // beside the shared strip of close-ups)
        const shown = s.bare ? r.form < 4 || !r.caption || r.caption.startsWith('No beat grid') : !s.file || (readings.length === 1 ? /analysing/.test(r.seen) : r.readings !== readings[0]);
        say(`the desk holds still while ${s.what} (${at}): no deck's Play key and no module moved or changed its height, read every frame until a second after`, r.over && shown && r.moves.length === 0, { moved: r.moves, watched: r.watched, frames: r.frames, ms: r.ms, states: r.seen, readings: r.readings, caption: r.caption });
      }
    } catch (err) {
      say(`the desk holds still while tracks come and go (${at}): the run finished (at: ${step})`, false, err.stack?.split('\n').slice(0, 3).join(' | '));
    }
    await context.close();
  }
}

/**
 * Where Start sound is watched while the page starts, the processor slowed as on a phone (width, height, how many times
 * slower, level): two phones' sizes, level 7's two-line skill sentence on a phone, and a laptop.
 */
const START = [[390, 844, 4, 1], [390, 844, 6, 5], [390, 844, 6, 7], [320, 700, 6, 3], [1280, 800, 4, 7]];

/**
 * Start sound stands still from the first frame in which its key is shown (and works) until a second after the page is
 * ready: its place on the screen is read in every frame by a script that runs before the page's own, with the processor
 * slowed through the DevTools protocol (Chromium only), so that the page's waits last as long as on a phone. The header
 * has its height from that first frame: the level choice's keys, the skill line's room, the fonts.
 * @param {any} browser @param {any} h @param {(what: string, ok: boolean, detail?: any) => void} say
 */
export async function startStill(browser, h, say) {
  for (const [w, high, rate, level] of START) {
    const context = await browser.newContext({ viewport: { width: w, height: high } });
    const page = await context.newPage();
    const at = `level ${level} at ${w} by ${high}, the processor ${rate} times slower`;
    try {
      await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
      await page.addInitScript(() => {
        const places = (window.startPlaces = []);
        const t0 = performance.now();
        let readyAt = 0;
        const frame = () => {
          const key = document.querySelector('#start button');
          if (key?.getClientRects().length) {
            // unrounded: a move is any change over 0.01 px (under the least step of a layout), as in playStill
            const { left, top } = key.getBoundingClientRect();
            const was = places.at(-1);
            if (!was || Math.abs(left - was.left) > 0.01 || Math.abs(top - was.top) > 0.01) places.push({ ms: Math.round(performance.now() - t0), left: +left.toFixed(2), top: +top.toFixed(2), ready: !!window.patchdeck?.ready, levels: document.querySelectorAll('#level [role="radio"]').length });
          }
          if (window.patchdeck?.ready && !readyAt) readyAt = performance.now();
          if (!readyAt || performance.now() - readyAt < 1000) requestAnimationFrame(frame);
          else window.startWatched = true;
        };
        requestAnimationFrame(frame);
      });
      await page.goto(`${h.URL_}?level=${level}`);
      await page.waitForFunction(() => window.startWatched === true, null, { timeout: 120000 });
      const places = await page.evaluate(() => window.startPlaces);
      say(`Start sound stands still from the first frame its key is shown until a second after the page is ready (${at}): read every frame`, places.length === 1 && !places[0].ready, places);
    } catch (err) {
      say(`Start sound while the page starts (${at}): the run finished`, false, err.stack?.split('\n').slice(0, 3).join(' | '));
    }
    await context.close();
  }
}

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function deskRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, drawn, sizeTo, traceTransport, layoutNow, analysed, rowOf, shot, URL_ } = h;
  const sound = name !== 'webkit';
  const browser = await type.launch(launch);
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  say('browser (level 7\'s frame: four decks, the free desk, edit mode)', true, `${name} ${browser.version()}, Playwright${sound ? ', muted' : ', no sound'}`);
  if (name === 'chromium') await startStill(browser, h, say);
  if (sound) await playStill(name, browser, h, say);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  /** Waits until the engine has followed the rig (each module's blocks made, or gone); says why if it does not. */
  const settled = async (what) => {
    await page.evaluate(() => window.patchdeck.sound?.follow()); // the engine's queue has done what was asked
    try {
      await until(page, () => { const p = window.patchdeck; return !p.sound || (!p.sound.pending && [...p.rig.modules.keys()].every((id) => !['deck', 'eq', 'filter', 'channel', 'crossfader', 'fx', 'master', 'pads', 'drums', 'synth'].includes(p.rig.get(id).type) || p.sound.made.has(id))); }, null, 15000);
    } catch {
      const where = await page.evaluate(() => { const p = window.patchdeck; return { pending: !!p.sound?.pending, missing: [...p.rig.modules.keys()].filter((id) => !p.sound?.made.has(id)), problem: String(p.sound?.problem ?? '') }; });
      throw new Error(`the engine did not follow ${what}: ${JSON.stringify(where)}`);
    }
  };
  const made = (ids) => page.evaluate((list) => list.map((id) => !!window.patchdeck.sound?.made.has(id)), ids);
  /**
   * Waits until the free desk kept on the device (IndexedDB "patchdeck", settings, "desk:free") is the rig's: its modules in its
   * order, their power and controls, as the page reads the file (free.js, fromSaved: a control the file leaves out has its kind's
   * default, a module it does not switch off is on); else says what differs.
   */
  const keptNow = async () => {
    const norm = (list) => JSON.stringify(list.map(({ id, on, controls }) => [id, on, Object.entries(controls ?? {}).filter(([k]) => k !== 'route' && k !== 'sink').sort(([a], [b]) => (a < b ? -1 : 1))]));
    const same = async () => {
      const { rig, kept } = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const rig = [...window.patchdeck.rig.modules.values()].map(({ id, on, controls }) => ({ id, on, controls }));
            const r = indexedDB.open('patchdeck');
            r.onerror = () => resolve({ rig, kept: null });
            r.onsuccess = () => {
              const q = r.result.transaction('settings').objectStore('settings').get('desk:free');
              q.onsuccess = () => {
                r.result.close();
                resolve({ rig, kept: q.result ?? null });
              };
              q.onerror = () => resolve({ rig, kept: null });
            };
          }),
      );
      const read = kept && fromSaved(kept, engineLimits(TABLE.standard, 48000));
      return read && 'setup' in read && norm(read.setup.modules) === norm(rig) ? '' : `kept ${(kept?.modules ?? []).map((m) => m.id).join()}`;
    };
    let differ = 'not looked';
    for (const end = Date.now() + 10000; differ && Date.now() < end; await sleep(100)) differ = await same();
    if (differ) throw new Error(`the free desk was not kept within 10 s (${differ})`);
  };
  const statsNow = () => page.evaluate(async () => { const e = window.patchdeck.sound.engine; return { stats: await e.stats(), refused: e.refused, rejected: e.rejected }; });
  try {
    await page.goto(`${URL_}?level=0`);
    await ready(page);
    if (sound) {
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${LONG_NAME}`, `${FILES}/${MATCH[1].name}`]);
    }
    // --- edit mode: the Add list and the sockets; deck C by its socket (a mouse), deck D by the list (the keys) ---
    await page.click('#edit button');
    const shown = await page.evaluate(() => ({ bar: !document.getElementById('editbar').hidden, edit: document.getElementById('desk').hasAttribute('data-dj-edit'), socket: [...document.querySelectorAll('.pd-socket')].map((s) => s.textContent.trim()), grips: document.querySelectorAll('[data-dj-edit] .dj-grip').length, movable: [...window.patchdeck.rig.modules.values()].filter((m) => !m.still).length, total: window.patchdeck.rig.modules.size, removes: [...document.querySelectorAll('.dj-m-edit button')].filter((b) => b.getClientRects().length && b.textContent.trim() === 'Remove').length, masterRemove: !!document.querySelector('dj-master .dj-remove') }));
    say('Edit desk at Free: the edit bar with Add a module, a socket for deck C and for the players, a grip on each module that can move (the effects unit, the players; a deck, its strip, the crossfader and the master stand where their kind puts them) and Remove on all but the master', shown.bar && shown.edit && shown.socket.some((t) => /Add deck C/.test(t)) && shown.socket.some((t) => /Add pads 2/.test(t)) && shown.grips === shown.movable && shown.grips >= 4 && shown.removes === shown.total - 1 && !shown.masterRemove, shown);
    await page.click('.pd-socket[data-deck="C"] button');
    await settled('deck C');
    await page.click('.pd-add summary');
    await page.focus('.pd-add-list button[data-type="deck"]');
    await page.keyboard.press('Enter');
    await settled('deck D');
    const four = await made(['deck:C', 'eq:C', 'filter:C', 'ch:C', 'deck:D', 'eq:D', 'filter:D', 'ch:D', 'cross~ch:A+ch:C', 'cross~ch:B+ch:D']);
    say('deck C by its socket (a mouse) and deck D by the Add list (the keys), each with a strip like the others; the crossfader sums each side', four.every(Boolean) || !sound, four);
    if (sound) {
      // --- four analysed tracks, playing ---
      for (const file of [LONG_NAME, MATCH[1].name]) await analysed(page, file);
      for (const [letter, file] of Object.entries(ON)) {
        await rowOf(page, file.slice(0, 40)).locator(`button[data-act="load"][data-deck="deck:${letter}"]`).click();
        await until(page, (l) => window.patchdeck.rig.get(`deck:${l}`)?.deck.track.loaded && window.patchdeck.rig.get(`deck:${l}`).deck.track.grid, letter, 30000);
      }
      await traceTransport(page, CHANNEL_ORDER.map((l) => `deck:${l}`));
      for (const letter of CHANNEL_ORDER) await page.click(`dj-deck[module="deck:${letter}"] dj-button[name="play"] button`);
      await until(page, () => ['A', 'B', 'C', 'D'].every((l) => window.patchdeck.rig.get(`deck:${l}`).deck.playing)).catch(async (err) => {
        throw new Error(`${err.message} | ${JSON.stringify(await page.evaluate(() => window.transportLog))}`);
      });
    }
    // --- the order of four ---
    await sizeTo(page, 1280, 800);
    const order = await page.evaluate(() => ({ x: ['C', 'A', 'B', 'D'].map((l) => Math.round(document.querySelector(`dj-channel[module="ch:${l}"]`).getBoundingClientRect().x)), rows: [...document.querySelectorAll('pd-waves .pw-row')].map((r) => r.getAttribute('aria-label')), without: [...document.querySelectorAll('dj-deck[without~="wave"]')].length }));
    say('four decks at 1280 by 800: the channels stand C, A, B, D from the left; the shared strip\'s rows are C, A, B, D and the decks show their close-ups there', order.x.every((x, i) => i === 0 || x > order.x[i - 1]) && order.rows.join() === CHANNEL_ORDER.map((l) => `Deck ${l} waveform`).join() && order.without === 4, order);
    if (sound) {
      // --- every kind added, switched off and removed while the decks play, by a mouse and by the keys ---
      await statsNow(); // the late blocks are counted from here
      const addBy = async (type, how) => {
        const key = page.locator(`.pd-add-list button[data-type="${type}"]:not([aria-disabled])`).first();
        if (how === 'keys') {
          await key.focus();
          await page.keyboard.press('Enter');
        } else await key.click();
      };
      const steps = [];
      for (const [type, id, how] of [['fx', 'fx:2', 'mouse'], ['pads', 'pads:2', 'keys'], ['drums', 'drums:2', 'mouse'], ['synth', 'synth:2', 'keys']]) {
        await addBy(type, how);
        await settled(id);
        const added = (await made([id]))[0];
        // switched off: a mouse on its power switch, or the keys (Space on the switch)
        const power = page.locator(`[module="${id}"] .dj-power`);
        if (how === 'keys') {
          await power.focus();
          await page.keyboard.press('Space');
        } else await power.click();
        await soon(page, (m) => window.patchdeck.rig.get(m).on === false, id, 200);
        const off = await page.evaluate((m) => window.patchdeck.rig.get(m).on === false, id);
        const remove = page.locator(`[module="${id}"] .dj-remove`);
        if (how === 'keys') {
          await remove.focus();
          await page.keyboard.press('Enter');
        } else await remove.click();
        await settled(`${id} gone`);
        const gone = await page.evaluate((m) => !window.patchdeck.rig.get(m) && !window.patchdeck.sound.made.has(m), id);
        // the focus goes on to the grip of the module that followed it (a module that stands where its kind puts it: its
        // Remove key or its power switch; else Add a module), not to the page. It moves a frame after the removal (edit.js),
        // so the wait is for the focus out of the removed module too: its own Remove key, still focused for that frame, is
        // no answer, and a key the test focuses next must not be taken from it by that move
        const left = (m) => document.activeElement !== document.body && !document.activeElement?.closest(`[module="${m}"]`);
        await until(page, left, id, 2000).catch(() => {});
        const focus = await page.evaluate((m) => {
          const el = document.activeElement;
          if (!el || el === document.body || el.closest(`[module="${m}"]`)) return `still ${el?.getAttribute('aria-label') ?? el?.localName ?? 'nothing'}`;
          return el.matches('.dj-grip, .dj-remove, .dj-power') ? el.getAttribute('aria-label') : el.matches('.pd-add summary') ? 'Add a module' : el.localName;
        }, id);
        steps.push({ id, how, added, off, gone, focus });
      }
      // the crossfader out and back, a channel out and back, deck D out (its strip with it) and back
      for (const [id, add] of [['cross', ['crossfader']], ['ch:B', ['channel', 'B']], ['deck:D', ['deck', 'D']]]) {
        await page.click(`[module="${id}"] .dj-remove`);
        await settled(`${id} gone`);
        const gone = await page.evaluate((m) => !window.patchdeck.sound.made.has(m), id);
        await page.click(`.pd-add-list button[data-type="${add[0]}"]${add[1] ? `[data-deck="${add[1]}"]` : ''}`);
        await settled(`${id} back`);
        steps.push({ id, how: 'mouse', gone, added: (await made([id]))[0] });
      }
      const st = await statsNow();
      say('every kind added, switched off and removed while four decks play, by a mouse and by the keys: the engine follows each step, no late block, nothing refused', steps.every((s) => s.added && s.gone && s.off !== false) && st.stats.late === 0 && st.refused === 0 && st.rejected === 0, { steps, late: st.stats.late, maxLateMs: st.stats.maxLateMs, refused: st.refused, rejected: st.rejected });
      say('a module removed by its Remove key (a mouse or the keys): the focus goes on to the next module\'s grip, not to the page', steps.filter((s) => s.focus !== undefined).every((s) => /^Move |^Remove | power$|^Add a module$/.test(s.focus)), steps.map((s) => `${s.id}: ${s.focus}`));
      // deck D came back empty: its track again, playing
      await rowOf(page, LONG_NAME.slice(0, 40)).locator('button[data-act="load"][data-deck="deck:D"]').click();
      await until(page, () => window.patchdeck.rig.get('deck:D').deck.track.grid, null, 30000);
      await page.click('dj-deck[module="deck:D"] dj-button[name="play"] button');
    }
    // --- a grip's move by the keys, kept with the free desk across a reload ---
    const players = () => page.evaluate(() => window.patchdeck.rig.setup.modules.filter((m) => ['pads', 'drums', 'synth'].includes(m.type)).map((m) => m.id));
    const before = await players();
    await page.focus('[module="drums"] .dj-grip');
    await page.keyboard.press('ArrowRight'); // the drum machine past the pads: the pads now stand before it
    await drawn(page);
    const moved = await players();
    const shownOrder = await page.evaluate(() => [...document.querySelectorAll('.pd-play > [module]')].filter((e) => !e.hasAttribute('data-empty')).map((e) => e.getAttribute('module')));
    const focused = await page.evaluate(() => document.activeElement?.closest('[module]')?.getAttribute('module'));
    say('a grip moves its module by the arrow keys: the drum machine past the pads, in the rig and in the page, the grip keeps the focus', moved.indexOf('pads') < moved.indexOf('drums') && before.indexOf('drums') < before.indexOf('pads') && shownOrder.join() === moved.join() && focused === 'drums', { before, moved, shownOrder, focused });
    // a press of a grip (Enter) shows its keys Move back and Move on in place of Remove, for a hand with no arrow keys;
    // each moves the module one place and keeps the focus; a second press (Space) hides them
    const keysOf = (id) => page.evaluate((m) => [...document.querySelectorAll(`[module="${m}"] .dj-m-edit > button`)].filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label')), id);
    await page.focus('[module="pads"] .dj-grip');
    await page.keyboard.press('Enter');
    const pressed = await keysOf('pads');
    const byKey = [];
    for (const by of [1, -1]) {
      await page.focus(`[module="pads"] .dj-move[data-by="${by}"]`);
      await page.keyboard.press('Enter');
      await drawn(page);
      byKey.push({ by, players: (await players()).join(), focus: await page.evaluate((b) => !!document.activeElement?.matches(`[module="pads"] .dj-move[data-by="${b}"]`), by) });
    }
    await page.focus('[module="pads"] .dj-grip');
    await page.keyboard.press('Space');
    const released = await keysOf('pads');
    say('a press of a grip (Enter) shows its keys Move back and Move on in place of Remove; Move on moves the pads one place on and Move back back, each keeping the focus; a second press (Space) hides them', pressed.join() === 'Move Pads,Move Pads back,Move Pads on' && byKey[0].players === ['drums', 'pads', 'synth'].join() && byKey[1].players === moved.join() && byKey.every((k) => k.focus) && released.join() === 'Move Pads,Remove Pads', { pressed, byKey, released });
    // a mouse drags the synth's grip onto the pads: it moves past each player on the way and takes their place (a tall
    // window holds both on screen, so neither is scrolled away between the press and the release)
    await sizeTo(page, 1280, 3200);
    await page.locator('.pd-play').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const box = (sel) => page.locator(sel).boundingBox();
    const [g, t] = [await box('[module="synth"] .dj-grip'), await box('[module="pads"] .dj-m-head')];
    const [from, onto] = [{ x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: t.x + t.width / 2, y: t.y + t.height / 2 }];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(onto.x, onto.y, { steps: 12 });
    await page.mouse.up();
    await drawn(page);
    const dragged = await players();
    say('a grip dragged onto a neighbour: the synth onto the pads takes their place, past the drum machine', dragged.join() === ['synth', 'pads', 'drums'].join(), { moved, dragged });
    await page.setViewportSize({ width: 1280, height: 800 });
    const snapshot = () => page.evaluate(() => [...window.patchdeck.rig.modules.values()].map((m) => ({ id: m.id, type: m.type, inputs: m.inputs, on: m.on })));
    const was = await snapshot();
    await keptNow(); // kept half a second after the last change, once the page is free to do it
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.rig.setup?.level === 0);
    const now = await snapshot();
    say('the free desk is the same after a reload: its modules, their inputs and power, the players in their new order', JSON.stringify(now) === JSON.stringify(was), { modules: now.length, players: now.filter((m) => ['pads', 'drums', 'synth'].includes(m.type)).map((m) => m.id) });
    // the page opened at level 6 (whose modules have their own values), then Free chosen: every module of the kept desk
    // has its kept power and controls, those that stay from level 6 too
    const values = () => page.evaluate(() => [...window.patchdeck.rig.modules.values()].map((m) => ({ id: m.id, on: m.on, controls: Object.fromEntries(Object.entries(m.controls).filter(([k]) => k !== 'route' && k !== 'sink').sort(([a], [b]) => (a < b ? -1 : 1))) })));
    await page.evaluate(() => {
      const r = window.patchdeck.rig;
      r.set('ch:A', 'level', 0.3);
      r.set('eq:A', 'low', 0.1);
      r.power('eq:B', false);
      r.set('cross', 'value', 0.2);
    });
    const keptValues = await values();
    await keptNow();
    await page.goto(`${URL_}?level=6`);
    await ready(page);
    await page.getByRole('radio', { name: 'Free' }).click();
    await until(page, () => window.patchdeck.rig.setup?.level === 0);
    const freeValues = await values();
    const differ = freeValues.filter((m, i) => JSON.stringify(m) !== JSON.stringify(keptValues[i])).map((m) => m.id);
    say('the kept free desk chosen where the page opened at level 6: every module has its kept power and controls, those that stay from level 6 too', freeValues.length === keptValues.length && differ.length === 0, { modules: freeValues.length, differ });
    // an edit, then a level chosen 100 ms later (within the half second the desk waits before it is kept), then Free
    // again: the free desk comes back as edited, never as the level's desk
    const edited = await page.evaluate(() => {
      window.patchdeck.rig.set('ch:A', 'level', 0.55);
      return window.patchdeck.rig.modules.size;
    });
    await sleep(100); // inside the half second the desk waits before it is kept
    await page.getByRole('radio', { name: '3 Shape', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup?.level === 3);
    await sleep(1200); // a window: the save that waited would have run by now, and must not write the level's desk
    await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup?.level === 0);
    const back = await page.evaluate(() => ({ modules: window.patchdeck.rig.modules.size, level: window.patchdeck.rig.get('ch:A')?.controls.level }));
    say('an edit of the free desk, then a level chosen 100 ms later, then Free again: the free desk comes back as edited (a change waiting to be kept is kept before the level loads; a level never writes into the free desk)', back.modules === edited && back.level === 0.55, { edited, ...back });
    // an edit, then the page opened again at once at Free (within the half second the desk waits before it is kept; the
    // page stands at ?level=6, so a plain reload would open level 6): the edit is kept as the page goes (hidden,
    // pagehide), so the free desk comes back with it
    await page.evaluate(() => window.patchdeck.rig.set('ch:A', 'level', 0.65));
    await page.goto(`${URL_}?level=0`);
    await ready(page);
    await until(page, () => window.patchdeck.rig.setup?.level === 0);
    const reloaded = await page.evaluate(() => window.patchdeck.rig.get('ch:A')?.controls.level);
    say('an edit of the free desk, then the page opened again at once: the edit is kept as the page goes, and the free desk comes back with it', reloaded === 0.65, { level: reloaded });
    if (sound) {
      // --- the full rig's time on the audio thread (the files again: a file picked through the plain input is kept for one visit) ---
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${LONG_NAME}`, `${FILES}/${MATCH[1].name}`]);
      await page.evaluate((full) => window.patchdeck.useSetup(full, 0), FULL);
      await settled('the full rig');
      for (const [letter, file] of Object.entries(ON)) {
        await rowOf(page, file.slice(0, 40)).locator(`button[data-act="load"][data-deck="deck:${letter}"]`).click();
        // the title and the grid come before the sound is read: wait for the track to be loaded, or Play is refused
        await until(page, (l) => { const k = window.patchdeck.rig.get(`deck:${l}`)?.deck.track; return !!k?.grid && !!k.loaded; }, letter, 30000);
      }
      const t = await page.evaluate(async () => {
        const p = window.patchdeck;
        const { rig, sound: s } = p;
        for (const l of ['A', 'B', 'C', 'D']) rig.get(`deck:${l}`).play(true);
        rig.get('deck:A').keepKey(true);
        rig.get('deck:B').keepKey(true);
        rig.set('fx:1', 'effect', 'echo');
        rig.set('fx:2', 'effect', 'reverb');
        for (const id of ['fx:1', 'fx:2']) {
          rig.set(id, 'amount', 1);
          rig.set(id, 'engaged', true);
        }
        rig.set('drums', 'steps', [0xffff, 0xffff, 0xffff, 0xffff]);
        rig.set('drums', 'play', true);
        rig.set('pads', 'snap', '0');
        for (let k = 0; k < 8; k += 1) rig.get('synth').press(k);
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const wait = async (ok, ms) => {
          for (const end = performance.now() + ms; !ok() && performance.now() < end; ) await sleep(50);
          return ok();
        };
        // the looper keeps a layer of one bar and records a second while the blocks are timed; the recorder takes the master
        const looper = rig.get('looper');
        rig.set('looper', 'bars', 1);
        const roomed = await wait(() => looper.ready, 10000);
        looper.record();
        const looped = roomed && (await wait(() => looper.layers[0]?.state === 'heard', 15000));
        looper.overdub();
        await p.recorder.start('f32');
        const recording = !!p.recorder.take;
        await sleep(1500); // real time: everything plays before the blocks are timed
        await s.engine.stats();
        const w0 = { ...s.engine.work };
        // five seconds, the pads struck every half second and every deck jumping every two
        for (let i = 0; i < 10; i += 1) {
          for (let pad = 0; pad < 16; pad += 1) rig.get('pads').press(pad);
          if (i % 4 === 3) for (const l of ['A', 'B', 'C', 'D']) { const d = rig.get(`deck:${l}`).deck; d.seek(8 + ((i + l.charCodeAt(0)) % 4) * 4); }
          await sleep(500); // ten of these are the five seconds the blocks are timed over
        }
        const w1 = { ...s.engine.work };
        const st = await s.engine.stats();
        const out = { meanUs: ((w1.ms - w0.ms) / Math.max(1, w1.calls - w0.calls)) * 1000, calls: w1.calls - w0.calls, maxUs: st.workMaxMs * 1000, late: st.late, maxLateMs: st.maxLateMs, lateWorkMs: st.maxLateWorkMs, lateSoundMs: st.maxLateSoundMs, refused: s.engine.refused, rejected: s.engine.rejected, clock: st.clock, budgetUs: (128 / s.ctx.sampleRate) * 1e6, keep: ['deck:A', 'deck:B', 'deck:C', 'deck:D'].map((d) => s.blocks.value(s.made.get(d).blocks[0], 'keep')), load: p.load, looped, layers: looper.layers.length, recording };
        await p.recorder.stop();
        return out;
      });
      say(`the full rig of level 7 on the audio thread, the looper playing a layer and recording one and the recorder taking the master: the mean block within a quarter of a block; no late block, nothing refused`, t.meanUs <= t.budgetUs / 4 && t.late === 0 && t.refused === 0 && t.rejected === 0 && t.keep.join() === '1,1,0,0' && t.calls > 1500 && t.looped && t.recording, { meanUs: +t.meanUs.toFixed(1), share: +(t.meanUs / t.budgetUs).toFixed(3), largestUs: +t.maxUs.toFixed(0), clock: t.clock, calls: t.calls, late: t.late, maxLateMs: +t.maxLateMs.toFixed(1), workMs: +t.lateWorkMs.toFixed(1), soundMs: +t.lateSoundMs.toFixed(1), refused: t.refused, looped: t.looped, layers: t.layers, recording: t.recording }); // workMs: the engine's own work over the stretch it fell behind in, against that stretch's sound (soundMs)
    }
    // --- the four forms, edit mode off and on ---
    for (const edit of [false, true]) {
      if (edit !== (await page.evaluate(() => document.getElementById('desk').hasAttribute('data-dj-edit')))) await page.click('#edit button');
      // in edit mode the pads' move keys are shown (a press of their grip), so every size measures them too
      if (edit && !(await page.evaluate(() => document.querySelector('[module="pads"]')?.hasAttribute('data-moving')))) await page.evaluate(() => document.querySelector('[module="pads"] .dj-grip').click());
      for (const [w, hgt] of SIZES) {
        await sizeTo(page, w, hgt);
        const m = await layoutNow(page); // once the layout stands still (run.mjs, layoutStill)
        await shot(page, `${name}-desk-${edit ? 'edit' : 'play'}-${w}x${hgt}`, { fullPage: true });
        const at = `four decks${sound ? ' (analysed tracks)' : ''}${edit ? ', edit mode' : ''} at ${w} by ${hgt} (${m.form} form)`;
        say(`${at}: no sideways scroll`, m.sw <= m.cw, `${m.sw} / ${m.cw}; height ${m.sh}`);
        say(`${at}: no target under ${m.t.min} px`, m.t.small.length === 0, m.t.small.join('; ') || `${m.t.n} targets`);
        say(`${at}: no key over another, no word cut and nothing past its module's frame`, m.keys.out.length === 0, m.keys.out.join('; ') || `${m.keys.n} keys`);
        // the keys reach the parts of the desk (the shared strip, the decks, the strips, the mixer, the players) in the
        // order they are seen: row by row, each row from the left
        const order = await page.evaluate(() => {
          const parts = [...document.getElementById('desk').children].filter((el) => el.matches('pd-waves, dj-deck, .pd-strip, .pd-mix, .pd-play, .pd-socket') && el.getClientRects().length);
          const named = parts.map((el) => ({ name: el.getAttribute('module') ?? (el.matches('.pd-strip, .pd-socket') ? `${el.classList[0]}:${el.dataset.deck}` : el.matches('pd-waves') ? 'waves' : el.classList[0]), r: el.getBoundingClientRect() }));
          const seen = [...named].sort((a, b) => (Math.abs(a.r.top - b.r.top) < 4 ? a.r.left - b.r.left : a.r.top - b.r.top));
          return { page: named.map((p) => p.name), seen: seen.map((p) => p.name) };
        });
        say(`${at}: the keys reach the decks, their strips, the mixer and the players in the order they are seen`, order.page.join() === order.seen.join(), order.page.join() === order.seen.join() ? order.page.join(', ') : order);
        // the strips side by side line up: each part of a strip (EQ, filter, channel) on one top with its neighbours'
        const strips = await page.evaluate(() => [...document.querySelectorAll('#desk .pd-strip')].filter((e) => e.getClientRects().length).map((e) => {
          const r = e.getBoundingClientRect();
          return { deck: e.dataset.deck, top: r.top, bottom: r.bottom, parts: [...e.children].map((c) => Math.round(c.getBoundingClientRect().top)) };
        }));
        const rows = [];
        for (const s of strips) (rows.find((r) => s.top < r[0].bottom && s.bottom > r[0].top) ?? rows[rows.push([]) - 1]).push(s);
        const uneven = rows.filter((r) => r.some((s) => s.parts.some((top, i) => Math.abs(top - r[0].parts[i]) > 1)));
        say(`${at}: the strips side by side line up (EQ, filter and channel each on one top)`, uneven.length === 0, uneven.length ? uneven.map((r) => r.map((s) => `${s.deck} ${s.parts.join('/')}`).join(', ')).join(' | ') : `${rows.length} rows`);
      }
    }
    if (sound) {
      // --- no flashing with four decks and the shared strip (Firefox headless draws too few frames: reported) ---
      await page.click('#edit button');
      await page.setViewportSize({ width: 1280, height: 800 });
      // the four tracks are about a minute long and have played through the sizes: each deck goes back near its start
      // and plays, so that none ends (its lights falling) while the lights are measured
      const decksPlaying = () => page.evaluate(() => ['A', 'B', 'C', 'D'].map((l) => window.patchdeck.rig.get(`deck:${l}`).deck.playing));
      await page.evaluate(() => {
        for (const l of ['A', 'B', 'C', 'D']) {
          const m = window.patchdeck.rig.get(`deck:${l}`);
          m.deck.seek(8);
          if (!m.deck.playing) m.play(true);
        }
      });
      await sleep(1500); // the lights settle: their slow stages follow the seek by time
      const { ok, detail } = judge(await lightsOver(page, 3));
      const still = await decksPlaying();
      say(`no flashing with four decks playing and the shared strip${name === 'chromium' ? '' : ' (reported: headless Firefox draws few frames)'}`, (name === 'chromium' ? ok : true) && still.every(Boolean), `${ok ? '' : 'over the limits: '}${detail}${still.every(Boolean) ? '' : `; a deck stopped while measured: ${still}`}`);
    }
  } catch (err) {
    say('the desk run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  const deferred = errors.filter((e) => e === 'ResizeObserver loop completed with undelivered notifications.');
  say('desk: no script errors', errors.length === deferred.length && deferred.length <= 2 * SIZES.length, errors.join(' | '));
  await browser.close();
}
