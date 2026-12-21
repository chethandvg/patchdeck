// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The words on the built page (the part "words"; Chromium and Firefox with analysed tracks and a stand-in MIDI device, WebKit
// without sound): every word the app shows or speaks comes from its text table (src/text). The page is opened with
// ?text=marked, which marks what came from the table (src/text.js), and walked through STATES: every option of the level
// choice, Free, edit mode, every panel open, and `work` on the modules: each option of each choice, each slider at both ends,
// each key twice. From the first word on, every text that comes onto the page, every spoken attribute and every announcement is
// taken down as it changes (listen), so a word that stood there only between two steps is read too. No letter may be among them
// that is neither the table's nor data (a name that a person, a device or a file gave: DATA, and a state's own). Words planted
// on the page, one shown, one spoken, and two gone again before the next reading, must be found, and nothing else.
// The mark carries each text's key, so the walk also says which keys it reached: in Chromium every key but the RARE ones.
// A lane that adds a panel or a dialog adds a state that opens it: { name, open(page, h), data? }.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { KIT_TEXT } from '@chethandvg/design-system/text.js';
import { MATCH } from '../beat-track.mjs';
import { standIn } from '../stand-in-midi.mjs';
import { bareWords, keysOf, openNames } from '../text-check.mjs';
import { toSaved } from '../../src/free.js';
import { mappingOf } from '../../src/mapping.js';
import { controlWords, moduleWords, typeOf } from '../../src/names.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { toLink, toText } from '../../src/share.js';
import { themeFileOf } from '../../src/theme-file.js';
import en from '../../src/text/en.json' with { type: 'json' };

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const TRACKS = MATCH.slice(0, 2).map((m) => m.name);
/** Six seconds of one note at full scale: no steady beat in it, so its deck has no beat grid, and it clips with Gain up. */
const TONE = 'one-note.wav';
const BROKEN = 'broken.mp3';
const EAC3 = 'song-eac3.m4a';
const NOTES = 'notes.txt';
/**
 * What people, devices and files named: the tracks (with and without the file's ending), the MIDI device, a mapping, a take,
 * the properties of a mapping file, and a module and controls this version does not know, all as they stand in the file; and
 * the sound formats, which are web-audio-kit's names.
 */
/** A body colour of one's own (putty's light and character, blue): one a person may wear. */
const LAGOON = { '--seed-body': 'oklch(0.875 0.02 200)', '--seed-ink': 'oklch(0.29 0.035 220)', '--seed-light': '1', '--seed-lit': '0.46', '--dj-rest-l': '0.76', '--dj-light-c': '0.13', '--seed-radius': '10px', '--seed-thick': '7px', '--seed-grain': '0.5', '--seed-drop': '0.15', '--seed-slow': '260ms', '--seed-spring': 'cubic-bezier(0.3, 1.5, 0.5, 1)' };
const DATA = [...[...TRACKS, TONE, BROKEN, EAC3].flatMap((n) => [n, n.replace(/\.[^.]+$/, '')]), 'Stand-in controller', 'Two desks', /take-\d{4}-\d\d-\d\d-\d{4}-\d\d(-\d+)?/, /"(version|name|binds)"/, /zebra(:1)?/, 'stripes', 'zoom', 'Dolby Digital Plus (E-AC-3)'];

/**
 * The app's keys are pressed by what they are (their module and name), never by their words: the words are marked. The press
 * waits until the key shows (one that is hidden would take it and do nothing), and goes to one marked disabled too: it says why.
 */
async function key(page, module, part) {
  const button = page.locator(`[module="${module}"] dj-button[name="${part}"] button`);
  await button.waitFor();
  await button.press('Enter');
}
const option = (page, module, part, i) => page.locator(`[module="${module}"] dj-choice[name="${part}"] [role="radio"]`).nth(i).click();
const cell = (page, module, grid, i) => page.locator(`[module="${module}"] dj-grid[name="${grid}"] .dj-cell`).nth(i).click();
const power = (page, module) => page.locator(`[module="${module}"] .dj-power`).click();
/** Values of controls set on the rig, as a hand on them would: where the state needs them and what they say is not the question. */
const set = (page, ...values) => page.evaluate((all) => all.forEach((v) => window.patchdeck.rig.set(...v)), values);
const mapping = (page, text) => page.setInputFiles('dj-controller input[name="file"]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(typeof text === 'string' ? text : JSON.stringify(text)) });
/** The i-th option of the level choice (from the end when it is below 0), and the desk as it stands after it. */
async function level(page, h, i) {
  const at = page.locator('#level [role="radio"]').nth(i);
  if ((await at.getAttribute('aria-checked')) === 'true') return;
  await at.click();
  await page.evaluate(() => window.patchdeck.sound?.follow());
  await h.sleep(700); // a module that arrives or leaves has finished
}
/** Two frames: what is drawn from the last change is drawn. */
const drawn = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
/** A module in view: one that is out of view draws nothing. */
async function show(page, h, module) {
  await page.evaluate((id) => document.querySelector(`[module="${id}"]`).scrollIntoView({ block: 'center' }), module);
  await h.sleep(120); // a window of a few frames: the module draws again once its observer sees it in view, and what it shows is read
}
/**
 * What a hand can do to a module, all of it, so that it says every word it has for it: each option of each choice (the last
 * one the one it had), each slider and knob at both ends and a quarter of the way (and back), each key pressed twice (on and
 * off again, or asked and answered). `not`: names left alone. Each control is in view, and two frames pass after each change.
 */
async function work(page, h, module, not = []) {
  await show(page, h, module);
  const names = await page.evaluate(async ([id, leave]) => {
    const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))));
    const all = (/** @type {string} */ sel) => [...document.querySelectorAll(`[module="${id}"] :is(${sel})[name]`)].filter((el) => el.getClientRects().length && !el.closest('[inert]') && !leave.includes(el.getAttribute('name')));
    /** The control as it stands now: a module may build itself anew. @param {Element} el */
    const now = (el) => /** @type {any} */ (document.querySelector(`[module="${id}"] ${el.localName}[name="${el.getAttribute('name')}"]`));
    for (const el of all('dj-choice')) {
      now(el)?.scrollIntoView({ block: 'center' });
      await frames();
      const was = [...el.group.children].findIndex((k) => k.getAttribute('aria-checked') === 'true');
      for (const i of [...el.group.children].map((_k, at) => at).concat(Math.max(0, was))) {
        now(el)?.group.children[i]?.click();
        await frames();
      }
    }
    for (const el of all('dj-knob, dj-fader')) {
      now(el)?.scrollIntoView({ block: 'center' });
      await frames();
      const was = el.value;
      for (const v of [el.min, el.max, el.min + (el.max - el.min) / 4, was]) {
        now(el)?.set(v);
        await frames();
      }
    }
    return all('dj-button').map((el) => el.getAttribute('name'));
  }, [module, not]);
  for (const name of names) {
    for (let i = 0; i < 2; i += 1) {
      await key(page, module, name);
      await drawn(page);
    }
  }
}
/** A track of the list onto a deck; `grid`: once its beat grid is there too. */
async function load(page, h, name, deck, grid = true) {
  await h.rowOf(page, name).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
  await h.until(page, ([d, n, g]) => ((t) => t.loaded && t.title === n && (!g || t.grid))(window.patchdeck.rig.get(d).deck.track), [deck, name.replace(/\.[^.]+$/, ''), grid], 30000);
}
/** A mapping's bind; `from`: a note's number, or a source. @param {number | object} from @param {string} module @param {string} part @param {number} [at] */
const bind = (from, module, part, at) => ({ from: typeof from === 'number' ? { kind: 'note', channel: 1, number: from } : from, to: { module, part, ...(at !== undefined && { cell: at }) } });
/** Keeps a free desk on the device, as the page keeps its own. */
const keepDesk = (page, modules) => page.evaluate((desk) => new Promise((ok, fail) => {
  const open = indexedDB.open('patchdeck');
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const put = open.result.transaction('settings', 'readwrite').objectStore('settings').put(desk, 'desk:free');
    put.onerror = () => fail(put.error);
    put.onsuccess = () => (open.result.close(), ok(undefined));
  };
}), { format: 'patchdeck.setup', version: 1, name: 'Kept', modules });
const hasSound = (page) => page.evaluate(() => !!window.patchdeck.sound);

/**
 * The states the walk goes through, one after the other, on a page with the stand-in controller and, in Chromium and
 * Firefox, the sound on and analysed tracks. `sound`: only where there is sound. One may give back the texts of another page.
 * @type {{ name: string, sound?: boolean, data?: (string | RegExp)[], open: (page: any, h: any) => Promise<any> }[]}
 */
export const STATES = [
  { name: 'the page as it opens', open: async () => {} },
  {
    name: 'the settings: Learn on, Motion paused and on, each body colour, the knobs',
    open: async (page) => {
      await page.click('#settings summary');
      for (const id of ['learn', 'pause', 'pause']) await page.click(`#${id} button`);
      for (const [id, options] of [['theme', [1, 2, 3, 4, 0]], ['controls', [1]]]) for (const i of options) await page.locator(`#${id} [role="radio"]`).nth(i).click();
      await page.press('#controls [role="radio"][aria-checked="true"]', 'Escape');
    },
  },
  {
    name: 'the Rotate key in an upright window: the desk turned to landscape and back (said each time)',
    open: async (page, h) => {
      await page.setViewportSize({ width: 390, height: 844 });
      for (const words of ['turn.on⫶', 'turn.off⫶']) {
        await page.locator('#turn button').click();
        await h.until(page, (w) => (document.querySelector('[role="status"].dj-sr')?.textContent ?? '').includes(w) && !window.patchdeck.turn.busy, words, 5000);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
    },
  },
  {
    name: 'the track list with its messages: files left out, found again, two that cannot be read, the boxes chosen and removed, Remove all asked',
    sound: true,
    open: async (page, h) => {
      const add = (/** @type {string[]} */ ...names) => page.setInputFiles('pd-tracks input[name="pick"]', names.map((n) => `${FILES}/${n}`));
      const told = (/** @type {string} */ k) => h.until(page, (x) => document.querySelector('pd-tracks [name="msg"]').textContent.includes(`⟦${x}`), k);
      const onto = (/** @type {string} */ name) => h.rowOf(page, name).locator('button[data-act="load"]').first().click();
      await add(BROKEN, NOTES);
      await told('tracks.skipped');
      await add(BROKEN);
      await told('tracks.found.again');
      await onto(BROKEN);
      await told('load.unreadable');
      await add(BROKEN, EAC3);
      await told('tracks.found⫶');
      await onto(EAC3);
      await told('load.unreadable.');
      await page.check('pd-tracks input[name="all"]');
      await page.click('pd-tracks button[name="clear"]');
      await page.uncheck('pd-tracks input[name="all"]');
      for (const name of [BROKEN, EAC3]) await h.rowOf(page, name).locator('input[type="checkbox"]').check();
      await page.click('pd-tracks button[name="chosen"]');
      await told('tracks.removed⫶');
    },
  },
  {
    name: 'the Library: Fits with no track to fit and with one, the Keep switch, a list made, filled, shown, emptied, named again and deleted, the order, a search that finds one track and none, a copy freed and kept again, a kept track removed',
    sound: true,
    data: ['Set one', 'Set two'],
    open: async (page, h) => {
      const part = (/** @type {string} */ n) => page.locator(`pd-tracks [name="${n}"]`);
      const told = (/** @type {string} */ k) => h.until(page, (x) => document.querySelector('pd-tracks [name="msg"]').textContent.includes(`⟦${x}`), k);
      const box = (/** @type {string} */ n) => h.rowOf(page, n).locator('input[type="checkbox"]');
      const kept = (/** @type {string} */ n) => h.until(page, (x) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === x)?.stored !== undefined, n, 30000);
      const named = async (/** @type {string} */ key, /** @type {string} */ name) => {
        await part(key).click();
        await part('named').fill(name);
        await part('named').press('Enter');
      };
      for (const n of TRACKS) await kept(n);
      for (const fits of ['lead', 'deck:A', '']) await part('fits').selectOption(fits); // no deck holds a track yet
      await part('keep').uncheck();
      await part('keep').check();
      await named('newCrate', 'Set one');
      await told('library.crate.made');
      for (const n of TRACKS) await box(n).check();
      for (const said of ['library.to.added', 'library.to.none']) {
        await part('toCrate').click();
        await told(said);
      }
      await part('crate').selectOption({ index: 1 });
      await h.rowOf(page, TRACKS[0]).locator('button[data-act="out"]').click();
      await told('library.out.done');
      await box(TRACKS[1]).check();
      await part('outChosen').click();
      await h.until(page, () => !document.querySelector('pd-tracks li'));
      await named('rename', 'Set two');
      await told('library.crate.renamed');
      await part('rename').click();
      await part('unnamed').click();
      for (let i = 0; i < 2; i += 1) await part('dropCrate').click();
      await told('library.crate.deleted');
      await part('sort').selectOption('tempo');
      await part('down').check();
      await part('down').uncheck();
      await part('sort').selectOption('added');
      for (const text of [TRACKS[1].slice(0, 9), 'zzzz', '']) await part('search').fill(text);
      await box(TRACKS[1]).check();
      for (const [key, said] of [['freeChosen', 'library.freed⫶'], ['freeChosen', 'library.freed.none'], ['keepChosen', 'library.keeping⫶']]) {
        await part(key).click();
        await told(said);
      }
      await kept(TRACKS[1]);
      await part('keepChosen').click();
      await told('library.keeping.none');
      await box(TRACKS[1]).uncheck();
      await page.setInputFiles('pd-tracks input[name="pick"]', `${FILES}/${BROKEN}`);
      await kept(BROKEN);
      await h.rowOf(page, BROKEN).locator('button[data-act="remove"]').click();
      await told('library.removed.freed');
      await load(page, h, TRACKS[0], 'deck:A');
      await part('fits').selectOption('lead');
      await h.until(page, () => document.querySelector('pd-tracks li .pd-tr-beat')?.textContent.includes('⟦library.fit⫶'));
      await part('fits').selectOption('');
    },
  },
  ...Array.from({ length: 7 }, (_x, i) => ({ name: `level ${i + 1}`, open: (/** @type {any} */ page, /** @type {any} */ h) => level(page, h, i) })),
  {
    name: 'level 7, what a deck says: everything on it worked, the cue points and a loop by hand, with a track with a beat grid, one without, and none; Sync alone and to another deck; a track that clips and one that ends',
    sound: true,
    open: async (page, h) => {
      await level(page, h, 6);
      await load(page, h, TRACKS[0], 'deck:A');
      await key(page, 'deck:A', 'sync'); // no other deck has a track
      await load(page, h, TRACKS[1], 'deck:B');
      await show(page, h, 'deck:B');
      await key(page, 'deck:B', 'sync'); // both tempos as analysed, both decks at rest
      await h.until(page, () => window.patchdeck.rig.get('deck:B').controls.sync);
      await h.sleep(300); // a window: Sync's line and its announcement (written 60 ms after it is asked for) are read
      await key(page, 'deck:B', 'sync');
      /** @param {string} deck @param {boolean} [track] it has one */
      const hand = async (deck, track = true) => {
        await show(page, h, deck);
        await key(page, deck, 'out'); // before In
        await key(page, deck, 'half'); // no loop yet
        for (const part of ['set', 'at', 'clear']) await (part === 'clear' ? key(page, deck, 'clear') : cell(page, deck, 'cues', 0));
        await cell(page, deck, 'cues', 0);
        if (!track) for (const name of ['play', 'sync', 'in', 'keep', 'match']) await key(page, deck, name);
        if (!track) return;
        await work(page, h, deck, ['unload', 'reading']); // the reading after Sync: another tempo may be out of its reach
        await key(page, deck, 'play');
        await key(page, deck, 'in');
        await h.sleep(400); // a window: the loop's In and the deck's line after it are read
        for (const name of ['out', 'half', 'double', 'loop', 'loop', 'loop', 'cue']) await key(page, deck, name);
      };
      await hand('deck:A');
      for (const deck of ['deck:A', 'deck:B']) await key(page, deck, 'play');
      await show(page, h, 'deck:B');
      await key(page, 'deck:B', 'sync');
      await h.until(page, () => window.patchdeck.rig.get('deck:B').controls.sync);
      await h.sleep(400); // a window: Sync's line and its announcement are read
      await key(page, 'deck:B', 'sync');
      for (const i of [1, 0]) {
        await option(page, 'deck:B', 'reading', i);
        await h.sleep(500); // a reading is taken once the choice rests
      }
      await set(page, ['deck:B', 'tempo', 0.8]);
      await drawn(page); // the key moves with the tempo
      await page.setInputFiles('pd-tracks input[name="pick"]', [{ name: TONE, mimeType: 'audio/wav', buffer: h.wavOf(6, (/** @type {number} */ t) => Math.sin(2 * Math.PI * 440 * t)) }]);
      await load(page, h, TONE, 'deck:C', false);
      await h.analysed(page, TONE);
      await hand('deck:C');
      await hand('deck:D', false);
      await set(page, ['ch:C', 'gain', 1]);
      await page.evaluate(() => window.patchdeck.rig.get('deck:C').deck.seek(0));
      await option(page, 'pads', 'mode', 2);
      await key(page, 'deck:C', 'play');
      await cell(page, 'pads', 'pads', 8); // a loop roll of a deck with no beat grid
      await option(page, 'pads', 'mode', 0);
      await show(page, h, 'ch:C');
      await h.sleep(500); // a window: what the pads say of a roll on a deck with no beat grid, and the channel drawn in view, are read
      await show(page, h, 'deck:C');
      await h.until(page, () => window.patchdeck.rig.get('deck:C').deck.ended);
      await h.sleep(200); // a window: the deck's "the track has ended" and its announcement are read
      await key(page, 'deck:C', 'unload');
      await h.rowOf(page, TONE).locator('button[data-act="remove"]').click();
      await load(page, h, TRACKS[1], 'deck:A'); // onto a deck that plays
    },
  },
  {
    name: 'from level 7 down with loops on and the channels silent: the decks that left their loops, and those that were paused',
    sound: true,
    open: async (page, h) => {
      await level(page, h, 6);
      for (const deck of ['deck:A', 'deck:B']) {
        if (!(await page.evaluate((d) => window.patchdeck.rig.get(d).deck.playing, deck))) await key(page, deck, 'play');
        await key(page, deck, 'len4');
      }
      await set(page, ['ch:A', 'level', 0], ['ch:B', 'level', 0]);
      await level(page, h, 3);
      await level(page, h, 1);
    },
  },
  {
    name: 'levels 7 and 6, what the players say: the pads in each mode and bank, with a deck for each pad and without, sounds of your own, the drum machine, the synth',
    open: async (page, h) => {
      const sound = await hasSound(page);
      for (const i of [6, 5]) {
        await level(page, h, i);
        await work(page, h, 'pads', ['own']);
        if (sound) await key(page, 'deck:A', 'play');
        for (const mode of [1, 2, 0]) {
          await option(page, 'pads', 'mode', mode);
          for (const n of [0, 2, 2, 12]) await cell(page, 'pads', 'pads', n);
          for (let k = 0; k < 2; k += 1) await page.evaluate(() => document.querySelectorAll('[module="pads"] .dj-cell')[1].click()); // as a screen reader presses: a roll stays on
        }
        if (sound) await key(page, 'deck:A', 'play');
      }
      await option(page, 'pads', 'bank', 1);
      await cell(page, 'pads', 'pads', 2);
      if (sound) {
        const short = { name: TONE, mimeType: 'audio/wav', buffer: h.wavOf(1, (/** @type {number} */ t) => 0.2 * Math.sin(2 * Math.PI * 440 * t)) };
        for (const [name, files] of [[TONE, [short]], [TRACKS[0], [`${FILES}/${TRACKS[0]}`]]]) {
          await page.setInputFiles('[module="pads"] input[name="file"]', files);
          await h.until(page, (n) => window.patchdeck.rig.get('pads').sounds[18].name === n, name.replace('.wav', ''));
        }
      }
      await work(page, h, 'drums');
      await work(page, h, 'synth');
      await page.locator('[module="synth"] .dj-cell').first().click();
      await h.sleep(300); // a window: the synth's note and its key's words are read
    },
  },
  {
    name: 'level 7, the looper: each key with nothing there, a take cancelled, one that waits, records and is heard, a layer over it, the length refused, another tempo, Undo and Clear, switched off while a take waits',
    open: async (page, h) => {
      await level(page, h, 6);
      await work(page, h, 'looper', ['record']);
      if (!(await hasSound(page))) return key(page, 'looper', 'record');
      const still = () => h.until(page, () => ((l) => l.ready && !l.fading)(window.patchdeck.rig.get('looper')));
      const heard = async (/** @type {number} */ n) => {
        await h.until(page, (at) => window.patchdeck.rig.get('looper').layers[at]?.state === 'heard', n);
        await h.sleep(150); // a window: the looper's line for the layer heard is read
      };
      await still();
      await key(page, 'deck:A', 'play');
      await option(page, 'looper', 'bars', 0);
      await show(page, h, 'looper');
      for (const name of ['record', 'record', 'overdub', 'undo']) await key(page, 'looper', name);
      await still();
      await key(page, 'looper', 'record');
      await power(page, 'looper');
      await h.sleep(300); // a window: the looper's line (it waits for its turn, or says why not) is read
      await power(page, 'looper');
      await still();
      await key(page, 'looper', 'record');
      await heard(0);
      await option(page, 'looper', 'bars', 1);
      for (const name of ['record', 'overdub', 'overdub']) await key(page, 'looper', name);
      await heard(1);
      await set(page, ['deck:A', 'tempo', 0.8]); // the desk's tempo moves, the loop keeps its own
      await key(page, 'looper', 'play');
      await h.sleep(300); // a window: the looper's line after Play, with the desk's tempo moved, is read
      await key(page, 'looper', 'play');
      await key(page, 'looper', 'undo');
      await h.sleep(100); // a window: Undo's line is read
      await key(page, 'looper', 'clear');
      await h.sleep(500); // a window: Clear's line, and the line back to its rest, are read
      await key(page, 'looper', 'clear');
      await key(page, 'deck:A', 'play');
    },
  },
  {
    name: 'level 7, the mixer: everything on the effects unit, a strip, the crossfader and the master worked, and a module switched off and on',
    open: async (page, h) => {
      await level(page, h, 6);
      for (const module of ['fx:1', 'eq:A', 'filter:A', 'ch:A', 'cross', 'master']) await work(page, h, module);
      for (let i = 0; i < 2; i += 1) await power(page, 'ch:A');
      await h.sleep(300); // Find outputs has its answer
    },
  },
  {
    name: 'a take of a second in each format, with a marker, each Delete asked',
    sound: true,
    open: async (page, h) => {
      await level(page, h, 6);
      await work(page, h, 'recorder', ['record']); // no take yet: Marker says so
      for (let i = 0; i < 3; i += 1) {
        await option(page, 'recorder', 'format', i);
        await key(page, 'recorder', 'record');
        await h.until(page, () => !!window.patchdeck.recorder.take);
        await key(page, 'recorder', 'marker');
        await h.sleep(1100); // a window of a second: the take's time and the marker's line are read as the time passes
        await key(page, 'recorder', 'record');
        await h.until(page, (n) => ((r) => !r.take && !r.stopping && r.list.length === n)(window.patchdeck.recorder), i + 1);
      }
      await option(page, 'recorder', 'format', 0);
      for (let left = 2; left >= 0; left -= 1) {
        for (let press = 0; press < 2; press += 1) await page.locator('dj-recorder button[data-act="delete"]').first().click();
        await h.until(page, (n) => window.patchdeck.recorder.list.length === n, left);
      }
    },
  },
  {
    name: 'the controller: Map with none plugged in, a knob and a key joined, what it cannot work, a file refused, one that replaces the mapping and names modules and controls that are not on this desk',
    data: [/patchdeck-mapping-[\w.-]+\.json/],
    open: async (page, h) => {
      await level(page, h, 6);
      await show(page, h, 'controller');
      if (!(await page.locator('dj-controller dj-button[name="map"]').isVisible())) return; // no Web MIDI here: the module says so
      await h.until(page, () => !!window.patchdeck.control.ports?.input);
      const send = async (/** @type {number[]} */ ...bytes) => {
        await page.evaluate((b) => window.standInMidi.send(b), bytes);
        await h.sleep(40); // a window: the stand-in's message reaches the page as a task of its own, and what it does is read
      };
      const plug = (/** @type {boolean} */ on) => page.evaluate((x) => window.standInMidi.plug(x), on);
      const bound = (/** @type {number} */ n) => h.until(page, (k) => window.patchdeck.control.binds.length === k, n);
      const says = (/** @type {string} */ part) => h.until(page, (p) => window.patchdeck.control.status.includes(p), part);
      await plug(false);
      await says('⟦device.midi.unplugged⫶');
      for (let i = 0; i < 2; i += 1) await key(page, 'controller', 'map');
      await plug(true);
      await says('⟦device.midi.connected⫶');
      await key(page, 'controller', 'map');
      await page.click('[module="master"] .dj-m-name');
      await page.click('[module="eq:A"] dj-knob[name="low"]');
      for (const v of [10, 20, 34, 50, 70]) await send(0xb0, 7, v);
      await bound(1);
      await page.click('[module="fx:1"] dj-button[name="engaged"] button');
      await send(0x90, 40, 100);
      await bound(2);
      await page.click('[module="eq:A"] dj-knob[name="mid"]');
      await send(0x90, 41, 100); // a key cannot move a slider
      await says('⟦control.refused.note.range⫶');
      await page.keyboard.press('Escape');
      await show(page, h, 'controller');
      for (const bytes of [[0x90, 40, 100], [0x80, 40, 0], [0x90, 99, 100], [0xb0, 7, 1]]) await send(...bytes); // mapped, let go, not mapped, a knob that stands elsewhere
      await key(page, 'controller', 'export');
      await mapping(page, 'not JSON');
      await says('⟦control.mapping.notjson⫶');
      await mapping(page, '{"format":"x"}');
      await says('"version"');
      const away = {
        format: 'patchdeck.mapping',
        version: 1,
        name: 'Two desks',
        binds: [
          bind(1, 'looper:2', 'record'), bind(2, 'pads:2', 'pads', 4), bind(3, 'fx:3', 'engaged'), bind(4, 'eq:E', 'cut-low'), bind(5, 'drums:2', 'steps', 17), bind(6, 'synth:2', 'keys', 3), bind(7, 'zebra:1', 'stripes'), bind(9, 'visuals', 'zoom', 0), // none of them here
          bind(8, 'eq:A', 'low'), // a key on a knob: it does nothing
          bind({ kind: 'cc14', channel: 1, number: 3 }, 'deck:A', 'tempo'), bind({ kind: 'bend', channel: 2 }, 'cross', 'value'), { ...bind({ kind: 'cc', channel: 1, number: 20 }, 'deck:B', 'jog'), form: 'offset' },
          bind(1, 'cross', 'power'), // the first one's key again
        ],
      };
      await mapping(page, away);
      await key(page, 'controller', 'keep');
      await mapping(page, away);
      await key(page, 'controller', 'replace');
      await bound(12);
      await page.locator('dj-controller button[data-remove]').last().click();
      await bound(11);
    },
  },
  {
    name: "the visuals: each picture and source, the second screen's window and the whole screen",
    open: async (page, h) => {
      await level(page, h, 6);
      await work(page, h, 'visuals', ['full', 'second']);
      const opens = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);
      await key(page, 'visuals', 'second');
      const screen = await opens;
      h.popupAddress = screen?.url() ?? '';
      let there = [];
      if (screen) {
        await screen.waitForFunction(() => !!window.patchdeckScreen);
        await h.sleep(500); // a window: the second screen draws its first frames and its words are read
        there = await textsOn(screen);
        await screen.close();
      }
      await key(page, 'visuals', 'full');
      await h.sleep(300); // a window: full screen asked for, and its words, are read
      await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
      await h.sleep(200); // a window: leaving full screen, and its words, are read
      return there;
    },
  },
  {
    name: 'save and share: the panel with each kind saved, linked and drawn as a QR code, its picture saved and read; a desk, a body colour and a mapping each asked about, kept and used; a desk with what this version does not know; a take recording; files and links that cannot be opened',
    data: ['The full rig', 'Lagoon', 'Dim', 'Putty', 'Shared', /patchdeck-(setup|theme|mapping)-[^ ]+\.(json|png)/, 'zebra', 'code.png', 'blank.png', /^q$/, /binds\[\d+\]\.from\.number|\bname\b/],
    open: async (page, h) => {
      const before = await page.locator('#level [role="radio"]').evaluateAll((all) => all.findIndex((r) => r.getAttribute('aria-checked') === 'true'));
      await level(page, h, -1); // at Free: a desk that opens there takes the place of this one, so the dialog offers Save mine as a file first
      const panel = (/** @type {string} */ k) => page.click(`pd-share button[name="${k}"]`);
      const asked = () => h.until(page, () => document.querySelector('pd-share dialog[name="ask"]').open);
      const said = (/** @type {string} */ k) => h.until(page, (x) => document.querySelector('pd-share [name="msg"]').textContent.includes(`⟦${x}`), k);
      const open = (/** @type {string} */ text) => page.evaluate((x) => window.patchdeck.share.open(x), text);
      await page.click('pd-share summary');
      const [own] = await Promise.all([page.waitForEvent('download'), page.click('pd-share button[name="save"]')]);
      const mine = JSON.parse(readFileSync(/** @type {string} */ (await own.path()), 'utf8')); // the page's own desk, its name in the table's words
      for (const i of [1, 2, 0]) {
        await page.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(i).click();
        for (const k of ['save', 'link', 'qr']) await panel(k);
        await said('share.qr.about');
      }
      const [picture] = await Promise.all([page.waitForEvent('download'), panel('picture')]);
      await page.setInputFiles('pd-share input[name="file"]', { name: 'code.png', mimeType: 'image/png', buffer: readFileSync(/** @type {string} */ (await picture.path())) });
      await asked();
      await page.keyboard.press('Escape');
      await said('share.kept');
      await page.setInputFiles('pd-share input[name="file"]', { name: 'blank.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64') });
      await said('share.picture.none');
      const full = toSaved(new Rig(setupOf(7)), { level: 7 });
      // a desk with a module a later version has, and no level (it opens at Free): what is left out is said; a take recording
      // holds it back; Save mine as a file first; then Keep mine
      const { level: _at, ...fullFree } = full;
      await open(toText({ ...fullFree, modules: [...full.modules.map((m) => (m.id === 'master' ? { ...m, in: ['fx:1', 'zebra'] } : m)), { id: 'zebra', type: 'zebra', in: ['fx:2'] }] }));
      await asked();
      await page.evaluate(() => (window.patchdeck.recorder.state.recording = true));
      await panel('yes');
      await page.evaluate(() => (window.patchdeck.recorder.state.recording = false));
      await panel('first');
      await panel('no');
      await open(toText(toSaved(new Rig(setupOf(1)), { level: 1, name: 'Shared' })));
      await asked();
      await panel('yes');
      await said('share.loaded.setup');
      await open(/** @type {string} */ (await toLink('theme', themeFileOf(LAGOON, 'Lagoon'), 'http://127.0.0.1/')));
      await asked();
      await panel('yes');
      await said('share.loaded.theme');
      await open(toText(themeFileOf(LAGOON, 'Putty', 'putty')));
      await asked();
      await panel('yes');
      await open(toText(themeFileOf({ ...LAGOON, '--seed-ink': 'oklch(0.8 0.03 190)', '--seed-body': 'oklch(0.55 0.03 190)' }, 'Dim')));
      await said('share.theme.cannot');
      const mapping = mappingOf([{ from: { kind: 'note', channel: 1, number: 1 }, to: { module: 'deck:A', part: 'play' } }], { name: 'Shared', port: '' });
      await open(toText(mapping));
      if (await page.evaluate(() => window.patchdeck.caps.midi)) {
        await asked();
        await panel('no');
      } else await said('share.mapping.nomidi');
      for (const [text, k] of [
        ['{ "format": ', 'share.not.json'],
        [toText({ format: 'another.app' }), 'share.not.ours'],
        [toText({ ...full, version: 2 }), 'share.later'],
        [toText({ ...full, name: 'x'.repeat(81) }), 'schema.long'],
        [`${toText(full)}${' '.repeat(262144)}`, 'share.too.large'],
        [toText({ ...mapping, binds: [{ from: { kind: 'cc', channel: 1, number: 120 }, to: { module: 'deck:A', part: 'tempo' } }] }), 'share.mapping.cannot'],
        [toText({ ...full, modules: full.modules.map((m) => (m.id === 'ch:A' ? { ...m, in: ['filter:A', 'ch:A'] } : m)) }), 'desk.own.sound'],
        [toText({ ...full, modules: [...full.modules, full.modules.find((m) => m.id === 'synth')] }), 'desk.same.name'],
        [toText(themeFileOf({ ...LAGOON, '--seed-lit': '0.35', '--dj-light-c': '0.15' }, 'Dim')), 'share.theme.red'],
        [toText({ ...themeFileOf(LAGOON, 'Dim'), seed: { ...themeFileOf(LAGOON, 'Dim').seed, lit: { $type: 'number', $value: 0.05 }, slow: { $type: 'duration', $value: { value: 400, unit: 'ms' } }, spring: { $type: 'cubicBezier', $value: [1.5, 0, 0, 1] } } }), 'share.theme.span'],
        [toText({ ...themeFileOf(LAGOON, 'Dim'), seed: { ...themeFileOf(LAGOON, 'Dim').seed, body: { $type: 'color', $value: { colorSpace: 'oklch', components: [1.2, 0.5, 90] } }, ink: { $type: 'color', $value: { colorSpace: 'oklch', components: [1.2, 0.5, 90] } } } }), 'share.theme.colour.body'],
        ['http://127.0.0.1/#setup.z.ab+', 'share.link.characters'],
        ['http://127.0.0.1/#setup.z.abcd', 'share.link.damaged'],
        ['http://127.0.0.1/#zebra.z.abcd', 'share.link.form'],
        ['http://127.0.0.1/#setup.q.abcd', 'share.link.packing'],
        ['  ', 'share.empty'], // last: what stays in the status line is the table's
      ]) {
        await open(text);
        await said(k);
      }
      // the page's own desk without its level: it would open at Free, in place of the person's own desk there; kept. So what
      // stays in the dialog and the panel's line is the table's words
      delete mine.level;
      await open(toText(mine));
      await asked();
      await page.keyboard.press('Escape');
      await said('share.kept');
      await page.evaluate(() => (document.querySelector('pd-share details').open = false)); // closed, whatever it stood at
      await level(page, h, before); // the walk goes on at the level it stood at
    },
  },
  { name: 'Free', open: (page, h) => level(page, h, -1) },
  {
    name: 'edit mode, the Add list open, a module added, its move keys shown, moved and removed, the pads moved by their keys and by a drag, Map asked for',
    open: async (page, h) => {
      await page.click('#edit button');
      await page.evaluate(() => (document.querySelector('.pd-add').open = true));
      const add = page.locator('.pd-add-list button:not([aria-disabled])');
      if (await add.count()) await add.last().click();
      const full = page.locator('.pd-add-list button[aria-disabled]');
      if (await full.count()) await full.first().press('Enter'); // it says why this device cannot hold it
      await h.sleep(700); // a window: what the Add list says (why this device cannot hold it) is read
      const module = page.locator('.pd-play [module]').last();
      await module.locator('.dj-grip').click();
      for (const by of [-1, 1, 1]) await module.locator(`.dj-move[data-by="${by}"]`).click();
      await module.locator('.dj-grip').click();
      await module.locator('.dj-remove').click();
      await h.sleep(700); // a window: the moves and the removal are said; the focus moves a frame after the removal
      const grip = page.locator('[module="pads"] .dj-grip');
      await grip.click();
      for (const by of [1, -1]) await page.locator(`[module="pads"] .dj-move[data-by="${by}"]`).click();
      await grip.scrollIntoViewIfNeeded();
      const [from, to] = [await grip.boundingBox(), await page.locator('[module="synth"] .dj-m-name').boundingBox()];
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
      await page.mouse.up();
      await h.sleep(150); // a window: where the dropped module went is said
      if (await page.locator('dj-controller dj-button[name="map"]').isVisible()) await key(page, 'controller', 'map');
      await page.click('#edit button');
    },
  },
  {
    name: 'a kept desk that does not load, with what is wrong with it in words',
    open: async (page, h) => {
      const deck = { id: 'deck:A', type: 'deck', deck: 'A', on: true };
      const master = { id: 'master', type: 'master', in: ['deck:A'], on: true };
      for (const modules of [
        // a second visuals under a number (an id named twice is refused before anything else: the part "save and share" opens one)
        [deck, { ...master, controls: { level: 9 } }, { id: 'visuals', type: 'visuals', in: ['master'] }, { id: 'visuals:2', type: 'visuals', in: ['master'] }],
        [deck, { id: 'cross', type: 'crossfader', left: ['deck:A'], right: [], in: ['deck:A'], controls: { curve: 'wide', stripes: 1 } }, { ...master, in: ['cross'] }],
        [deck, { id: 'zebra', type: 'zebra' }, { id: 'fx:2', type: 'fx', in: ['fx:9'] }, master],
      ]) {
        await level(page, h, 0);
        await keepDesk(page, modules);
        await level(page, h, -1);
        const said = await page.locator('#status').textContent();
        if (!said.includes('⟦desk.cannot⫶')) throw new Error(`the desk loaded: ${said}`);
      }
    },
  },
  {
    name: 'every panel open, a knob with its track open',
    open: async (page, h) => {
      await level(page, h, 6);
      await page.evaluate(() => {
        for (const d of document.querySelectorAll('details')) d.open = true;
      });
      await page.click('[module="eq:A"] dj-knob[name="mid"]');
      await h.sleep(100); // a window: the knob's track opens and its value is said
    },
  },
];

/** On a small device: the levels it leaves out, a kept desk of four decks, and the Add list until it turns everything away. @type {(typeof STATES)[number]} */
const SMALL = {
  name: 'a small device: the levels it does not hold, a kept desk larger than it holds, and a free desk filled until nothing more fits',
  data: ['Kept'],
  open: async (page, h) => {
    const letters = ['A', 'B', 'C', 'D'];
    await keepDesk(page, [...letters.map((deck) => ({ id: `deck:${deck}`, type: 'deck', deck, on: true })), { id: 'master', type: 'master', in: letters.map((l) => `deck:${l}`), on: true }]);
    await level(page, h, -1);
    if (!(await page.locator('#status').textContent()).includes('⟦share.free.left⫶')) throw new Error('the kept desk of four decks loaded whole on a small device');
    await page.click('#edit button');
    await page.locator('[module="deck:B"] .dj-remove').click(); // its rest holds the two decks the device holds: one goes, so a deck's socket shows
    await h.sleep(700); // a window: the removal is said and the deck's socket shows
    await page.evaluate(() => (document.querySelector('.pd-add').open = true));
    const add = page.locator('.pd-add-list button:not([aria-disabled])');
    for (let i = 0; i < 30 && (await add.count()); i += 1) await add.first().click();
    const full = page.locator('.pd-add-list button[aria-disabled]');
    for (let i = 0; i < (await full.count()); i += 1) await full.nth(i).press('Enter');
  },
};

/** On the demo desk, which makes no sound: a track asked for all the same, and the whole list removed. @type {(typeof STATES)[number]} */
const DEMO = {
  name: 'the demo desk at level 7, a track asked for, the list emptied',
  open: async (page, h) => {
    await page.setInputFiles('pd-tracks input[name="pick"]', TRACKS.map((n) => `${FILES}/${n}`));
    await h.rowOf(page, TRACKS[0]).locator('button[data-act="load"]').first().click();
    await h.until(page, () => document.querySelector('pd-tracks [name="msg"]').textContent.includes('⟦app.demo.silent⫶'));
    await key(page, 'deck:B', 'sync');
    for (let i = 0; i < 2; i += 1) await page.click('pd-tracks button[name="clear"]');
    await h.until(page, () => !document.querySelector('pd-tracks li'));
  },
};

/**
 * On every page, before its first script: `pdTexts(root)` gives every text under an element that a person sees or hears, with
 * where it stands (hidden ones too: they are shown sooner or later), and from the first word of the table on, `pdSeen` holds
 * each text that came or changed since it was last read, as it was then (texts that differ only in their digits once), and
 * `pdSaid` how often the page spoke.
 */
const listen = () => {
  const NAMES = ['aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'title', 'alt', 'placeholder', 'data-n'];
  const shown = (/** @type {Element} */ el) => !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName);
  const where = (/** @type {Element} */ el) => {
    if (el.closest('.dj-sr[role="status"]')) return 'said';
    const module = el.closest('[module]')?.getAttribute('module');
    return `${module ? `${module} ` : ''}<${el.localName}${el.id ? `#${el.id}` : ''}${el.getAttribute('name') ? ` ${el.getAttribute('name')}` : ''}>`;
  };
  const texts = (/** @type {Element} */ root) => {
    const out = [];
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (!shown(el)) continue;
      for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE && node.data.trim()) out.push({ text: node.data.trim(), where: where(el) });
      for (const name of el.hasAttribute('data-t-content') ? ['content'] : NAMES) if (el.getAttribute(name)) out.push({ text: el.getAttribute(name), where: `${where(el)} ${name}` });
    }
    return out;
  };
  /** @type {Map<string, { text: string, where: string }>} */
  const seen = new Map();
  const note = (/** @type {{ text: string, where: string }} */ x) => {
    const like = `${x.where} ${x.text}`.replace(/\d+/g, '0');
    if (!seen.has(like)) seen.set(like, x);
  };
  Object.assign(window, { pdTexts: texts, pdSeen: seen, pdSaid: 0 });
  let on = false;
  new MutationObserver((list) => {
    // the page's own markup holds plain words until text.js, the first module, has filled it
    if (!on && !(on = !!document.querySelector('[data-t]')?.textContent.startsWith('⟦'))) return;
    const spoke = new Set();
    for (const { type, target, addedNodes, attributeName } of list) {
      if (type === 'attributes') {
        const text = target.getAttribute(attributeName);
        if (text) note({ text, where: `${where(target)} ${attributeName}` });
        continue;
      }
      const el = type === 'characterData' ? target.parentElement : target;
      if (!el || !shown(el)) continue;
      for (const node of type === 'characterData' ? [target] : addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) texts(node).forEach(note);
        else if (node.nodeType === Node.TEXT_NODE && node.data.trim()) note({ text: node.data.trim(), where: where(el) });
      }
      if (el.matches('.dj-sr[role="status"]') && el.textContent) spoke.add(el.textContent);
    }
    window.pdSaid += spoke.size;
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NAMES });
};

/** Every text on the page now, and every one that came and went since the last reading. @returns {Promise<{ text: string, where: string }[]>} */
export const textsOn = (page) => page.evaluate(() => {
  const gone = [...window.pdSeen.values()];
  window.pdSeen.clear();
  return [...window.pdTexts(document.documentElement), ...gone];
});

/** Where the desk stands, for a state that does not open. */
const standing = () => {
  const { rig, control, recorder } = window.patchdeck;
  const of = (/** @type {string} */ type) => [...rig.modules.values()].filter((m) => m.type === type);
  return {
    status: document.getElementById('status')?.textContent,
    list: document.querySelector('pd-tracks [name="msg"]')?.textContent,
    decks: of('deck').map(({ id, deck: d, controls }) => `${id}: ${d.track.title}, loaded ${d.track.loaded}, grid ${d.track.grid}, ${d.bpm?.toFixed(2)} bpm, at ${d.beat?.toFixed(1)}, playing ${d.playing}, ended ${d.ended}, sync ${controls.sync}`),
    loopers: of('looper').map((l) => `on ${l.on}, ready ${l.ready}, fading ${l.fading}, layers ${l.layers.map((x) => x.state).join(' ')}`),
    takes: `${recorder.list.length}, ${recorder.take ? 'recording' : 'none now'}${recorder.stopping ? ', stopping' : ''}`,
    controller: `${control.status}; ${control.binds.length} binds`,
  };
};

/**
 * The keys the walk in Chromium need not reach: only a failure, another browser or another device says them, or a path that
 * another part of the checks takes. Their words are the table's all the same (the type check lets no module ask for a text but
 * by a key); this list is all that the walk does not see.
 */
export const RARE = [
  /^kit\.(grid|meter|meter\.sides|module|minus|plus|unit\.time\.hours)$/, // names the app's modules replace, the signs inside numbers, a track of an hour
  /^app\.(noengine|on\.again|or$|route\.|start\.failed|stopped|unfollowed\.|update\.)/, // no audio worklet, a sound the system stopped, an output or an engine that fails, a new version (the part "update")
  /^(control\.caption\.nomidi|device\.(busy|midi\.(denied|noinput|nolights|none)|route\.four))/, // no Web MIDI (WebKit's walk reaches it), other controllers, a card with four outputs
  /^control\.(count$|import\.(more|waits)|map\.more|mapped\.|mapping\.(adopted|mine)|refused\.(absolute|note\.place|relative)|source\.how$)/, // every kind of hardware control in turn (the part "controller")
  /^deck\.(keep\.most|key\.unsure|still\.reading|sync\.(analysing|far|notanalysed|read\.|to))|^facts\.key\.unsure/, // what the analysis finds, and a press while it is at it
  /^desk\.(circle|cross\.|heard|makes|name|needs|needs\.engine|no\.|not\.|sides|strip|twice)|^schema\./, // the other ways a file can be wrong (the unit tests of free.js, mapping.js and schema.js tamper with files)
  /^edit\.(stays\.|still\.letter)|^level\.needs\.engine|^limit\.(engine|eqs|filters)/, // a desk the engine has no room left for
  /^key\./, // the keys the tracks are not in (tests/unit/text.test.mjs holds all 24)
  /^load\.(failed|large|late|long|memory|nodeck|nofile|piece|refused|replaced|room|silent|unmeasured|unreadable\.(damaged|format|reason|unknown)|worker)|^read\.|^unit\.(gib|mb|minutes)/, // files that are too long, too large or broken, each in its own way (the part "audio", tests/unit/app.test.mjs)
  /^library\.(fit\.(double|half)|full|is\.unkept\.(error|full)|keeping\.nofile|key\.(down|relative|unknown|unsure|up)|lasting\.yes|lost)$/, // tracks at half or double tempo and in the other keys (tests/unit/library.test.mjs holds the rules), full storage, a copy the browser deleted and a browser that promises to keep them (the part "library"), a track with no file at hand
  /^looper\.(cancelled\.|fits\.(most|none)|is\.(empty\.short|making)|most|no\.(fading|fit|full|off|ready|sound)|room)/, // a device short of memory, a looper still at its last change, or filled
  /^master\.(find\.(found|none)|late|sink\.named)|^pads\.own\.busy/, // the outputs of this computer; a pad that sounds while its sound is changed
  /^recorder\.(cannot\.|ended\.itself|failed|is\.(mended|stopped)|last\.|marker\.stopped|nosound|notdone|problem|saved|stop\.)/, // takes that stop by themselves (the part "recvis")
  /^tracks\.(added\.(folder|none)|empty$|folder\.|is\.|note\.folder|other|pick)/, // folders, and files asked for again (the parts "audio" and "library": since the Library keeps copies, a later visit asks for none)
  /^visuals\.(full\.(failed|none)|second\.(blocked|drag|none|one|refused|there))/, // what a browser or the screens there are refuse (the part "recvis")
  /^demo\.track$/, // a made-up track with no name of its own: none is on the desk
  /^turn\.(ended|on\.held)$|^unit\.beats\.less$|^kit\.stops$/, // the Rotate key's way (a), with full screen and the lock (the part "turn"); a loop under a hundredth of a beat (tests/unit/text.test.mjs); the stops a text ends in, which are no word of their own
  /^share\.(camera\.?|link\.(nounpack|long|toolong|show)|mapping\.nomidi|rest\.broken|theme\.unreadable|qr\.large|picture\.(cannot|other)|copied|copy\.self|token\.(ink2|ink3|pipe|white|focus|focus2|light)|open\.file|pictures\.none|reader\.failed)/, // a camera (the part "share", Chromium), a browser that cannot unpack, copy or has no MIDI (the part "share"), a desk whose rest has a gap, a link too long (tests/unit/share.test.mjs), a picture that is no picture or holds another code, and the pairs of contrast a theme fails less often
];

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function wordsRun(name, type, launch, h) {
  h = { ...h }; // its own: the walk writes popupAddress here, and parts run side by side
  const { check, ready, until, analysed, URL_ } = h;
  const sound = name !== 'webkit';
  const browser = await type.launch(launch);
  const errors = [];
  /** A page of its own, on a browser that kept nothing; `init`: what it finds there. @param {(() => void)} [init] */
  const opened = async (init) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    if (sound) await context.addInitScript(standIn());
    if (init) await context.addInitScript(init);
    await context.addInitScript(listen);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };
  /** @type {Set<string>} the table's keys shown or spoken so far */
  const reached = new Set();
  /** One state on a page: opened, then read; which of its words are not the table's. @param {any} page @param {(typeof STATES)[number]} state */
  const walk = async (page, { name: what, open, data = [] }) => {
    const t0 = Date.now();
    let there;
    try {
      there = await open(page, h);
    } catch (err) {
      const line = /words\.mjs:\d+/.exec(err.stack)?.[0] ?? '';
      check(name, `words: ${what}: the state opens`, false, `${line} ${err.message.split('\n').slice(0, 3).join(' ')} ${JSON.stringify(await page.evaluate(standing).catch(() => null))}`);
    }
    await h.sleep(120); // an announcement is written 60 ms after it is asked for, the modules a frame later
    const texts = [...(await textsOn(page)), ...(there ?? [])];
    const bare = bareWords(texts, [...DATA, ...data]);
    for (const k of keysOf(texts)) reached.add(k);
    const unfilled = openNames(texts);
    const wrong = [...bare.slice(0, 12).map((b) => `${b.word} in ${b.where}`), ...unfilled.slice(0, 6).map((o) => `{${o.name}} in ${o.where}`)];
    check(name, `words: ${what}: every word is the text table's, and no {name} is left open`, wrong.length === 0 && texts.some((x) => x.text.includes('⟦')), wrong.join('; ') || `${texts.length} texts, ${reached.size} keys so far, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  };
  try {
    const page = await opened();
    await page.goto(`${URL_}?text=marked&lang=en&level=1`);
    await ready(page);
    if (sound) {
      await page.setInputFiles('pd-tracks input[name="pick"]', TRACKS.map((n) => `${FILES}/${n}`));
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      for (const n of TRACKS) await analysed(page, n);
    }
    for (const state of STATES) if (sound || !state.sound) await walk(page, state);
    const said = await page.evaluate(() => window.pdSaid);
    check(name, 'words: the walk heard the page speak', said >= (sound ? 150 : 40), `${said} times`);

    // the check itself: one word planted as text and one as a spoken name are found, and one of each gone before the reading
    await page.evaluate(async () => {
      document.body.insertAdjacentHTML('beforeend', '<p id="planted" aria-label="Quokka">Zebu</p>');
      const p = document.getElementById('planted');
      p.textContent = 'Okapi';
      p.setAttribute('aria-valuetext', 'Narwhal');
      await new Promise((done) => requestAnimationFrame(done));
      p.textContent = 'Zebu';
      p.removeAttribute('aria-valuetext');
    });
    const planted = new Set(bareWords(await textsOn(page), [...DATA, ...STATES.flatMap((s) => s.data ?? [])]).map((b) => b.word));
    check(name, 'words: four words planted on the page, two of them gone again before it is read, are found, and nothing else', [...planted].sort().join() === 'Narwhal,Okapi,Quokka,Zebu', [...planted].join());
    // and a {name} left open in a marked text, as a call whose values the source check cannot read would leave it
    await page.evaluate(() => document.getElementById('planted').setAttribute('aria-label', '⟦kit.cell⫶⟪Kick⟫, {note}⟧'));
    const unfilled = [...new Set(openNames(await textsOn(page)).map((o) => o.name))];
    check(name, 'words: a {name} planted open in a marked text is found, and no other', unfilled.join() === 'note', unfilled.join());

    // the demo desk (its made-up tracks have names and parts of their own) and the second screen are pages of their own
    for (const [state, address] of [[DEMO, '?demo&text=marked&level=7'], [{ name: 'the second screen, with no desk to follow', open: () => h.sleep(200) }, 'screen.html?text=marked']]) {
      await page.goto(`${URL_}${address}`);
      await until(page, () => (document.getElementById('picture') ? !!window.patchdeckScreen : window.patchdeck?.ready));
      await walk(page, state);
    }

    // without the mark the page says the same words with no mark in sight; and what the app calls a module and a control that
    // are not there to say it themselves (names.js) is what the elements that are there call themselves
    await page.goto(`${URL_}?level=7`);
    await ready(page);
    const plain = await page.evaluate(() => window.pdTexts(document.documentElement));
    const plainOpen = openNames(plain);
    check(name, 'words: without ?text=marked no mark shows, no {name} is left open, and the page says its language', !plain.some((x) => /[⟦⟧⟪⟫⫶]/.test(x.text)) && !plainOpen.length && (await page.evaluate(() => document.documentElement.lang)) === 'en', `${plain.length} texts${plainOpen.length ? `; open: ${JSON.stringify(plainOpen)}` : ''}`);
    check(name, 'words: the second screen opens in the language the desk was asked for (?lang=)', /\/screen\.html\?lang=en&text=marked$/.test(h.popupAddress), h.popupAddress);
    const called = await page.evaluate(() => [...document.querySelectorAll('dj-stage [module]:not(dj-controller)')].filter((m) => m.state).flatMap((m) => {
      const id = m.getAttribute('module');
      return [{ id, said: [m.label] }, ...Object.entries(m.parts).filter(([, el]) => /^dj-(knob|fader|button|choice|grid)$/.test(el?.localName)).map(([part, el]) => ({ id, part, said: [el.getAttribute('label'), el.text].filter(Boolean) }))];
    }));
    const wordsFor = ({ id, part }) => (part ? controlWords(typeOf(id), part) : moduleWords(id));
    const other = called.filter((c) => !c.said.some((text) => (c.part ? text.startsWith(wordsFor(c)) : text === wordsFor(c))));
    check(name, 'words: names.js calls every module of level 7 and every control on it as its element does', other.length === 0 && called.length > 100, other.map((c) => `${c.id} ${c.part ?? ''}: ${wordsFor(c)}, the element: ${c.said.join(' / ')}`).join('; ') || `${called.length} names`);
    await page.context().close();

    // a small device (it reports 4 GB: the settings table's small row): what it does not hold, in words
    const small = await opened(() => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 4, configurable: true }));
    await small.goto(`${URL_}?text=marked&level=1`);
    await ready(small);
    await walk(small, SMALL);
    await small.context().close();

    if (name === 'chromium') {
      const all = Object.keys({ ...KIT_TEXT, ...en });
      const missed = all.filter((k) => !reached.has(k) && !RARE.some((r) => r.test(k)));
      const rare = all.filter((k) => RARE.some((r) => r.test(k)));
      check(name, 'words: every key of the table but the RARE ones was shown or spoken on the walk', missed.length === 0, `${reached.size} of ${all.length} keys reached; ${rare.length} are RARE, ${rare.filter((k) => reached.has(k)).length} of them reached${missed.length ? `; not reached: ${missed.join(' ')}` : ''}`);
    }
  } catch (err) {
    check(name, 'words: the run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'words: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
