// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The hardware controller in the browsers (the part "controller" of run.mjs), on level 6's desk with the
// controller module (level 7 itself is checked by the part "rig7"), with the stand-in MIDI device of
// tests/stand-in-midi.mjs in the page: there is no controller on this laptop.
// Chromium and Firefox, with two analysed tracks of known tempo on the decks and the sound started:
//   same    twenty screen controls (six sliders at their ends and middle, keys, a held Nudge, two choices,
//           a pad, a step, a cue point, a synth key, a power switch): a hand on the keyboard and the mapped
//           hardware control give the same rig changes and the same engine messages; the Tempo fader at
//           7-bit 100 lands on its own step, and a wrong glue that calls rig.set itself fails that check;
//   keys    Map mode by keys alone (no pointer event): Map on, Escape with the focus on the Map key and with
//           nothing focused, a pick, a control change joined, Escape, Remove; the row's words;
//   guess   a knob turned two notches from its centre detent is mapped as a knob, not an endless knob, and
//           then waits for pickup instead of jumping; a 14-bit pair learnt in each order (the coarse half sent
//           again on every move, and the fine half first) works the Tempo once a move, never backwards, and
//           ends on the controller's own value;
//   import  a mapping imported before Connect, whose file names the controller otherwise, is the connected
//           controller's (kept on the device, and working); a file's binds that cannot work, and a hardware
//           control the file binds twice, are said;
//   mouse   a click picks without moving the control; a key refused for a slider, with words; in Chromium a
//           finger's tap on the tall form;
//   lights  Play from the screen lights its key on the controller within 3 frames and pausing puts it out; a
//           held key lights while held;
//   pickup, an off module (nothing moves; its power switch works), the jog (a playing deck bends as its
//           Nudge does and comes back to exactly its speed within 150 ms; a paused deck moves 4 beats for a
//           turn), keeping across a reload, export and import into a fresh browser, a broken file refused
//           with words, Replace or Keep mine, unplug and plug again;
//   layout  at 320 by 700, 390 by 844, 1280 by 800, 3440 by 1080 and 1080 by 1920: no sideways scroll, no
//           target under the least, no key over another, nothing past the module's frame; the keyboard walk
//           reaches every key of the module; no script errors.
// WebKit (Windows' has no Web MIDI, as Safari): the module says so in words and in its caption, and offers no
// Connect, Map, Export, Import or list.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MIDI_WORDS } from '../../src/device.js';
import { mappingOf } from '../../src/mapping.js';
import { JOG_QUIET_MS, abs14, abs7 } from '../../src/midi.js';
import { setupOf } from '../../src/setups.js';
import { MATCH } from '../beat-track.mjs';
import { standIn } from '../stand-in-midi.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
/** Level 6's desk with the controller: two decks keep this part short (level 7 with its controller: rig7.mjs). */
const DESK = { skill: 'Level 6 with the hardware controller', modules: [...setupOf(6).modules, { id: 'controller', type: 'controller' }] };
const SIZES = [[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920]];

// --- the mapping of the "same message" checks: each screen control, a hardware control, and how a hand on the
// keyboard works it. Ranges are tried at their ends and middle; `points` says which, in the order tried. ---
const cc = (number, more = {}) => ({ kind: 'cc', channel: 1, number, ...more });
const note = (number) => ({ kind: 'note', channel: 1, number });
const RANGES = [
  ['eq:A', 'low', 1, ['top', 'bottom', 'middle']],
  ['ch:A', 'gain', 2, ['top', 'bottom', 'middle']],
  ['ch:A', 'level', 3, ['bottom', 'top']],
  ['cross', 'value', 4, ['top', 'bottom', 'middle']],
  ['deck:A', 'tempo', 5, ['top', 'bottom', 'middle']],
  ['fx:1', 'amount', 6, ['top', 'bottom', 'middle']],
];
/** Keys, cells, choices and a power switch: [module, part, cell, source, what the hand does]. */
const PRESSES = [
  ['deck:B', 'sync', undefined, note(40), 'enter'],
  ['deck:A', 'keep', undefined, note(41), 'enter'],
  ['eq:A', 'cut-low', undefined, note(42), 'enter'],
  ['deck:A', 'cue', undefined, note(43), 'enter'],
  ['deck:A', 'len4', undefined, note(44), 'enter'],
  ['deck:A', 'faster', undefined, note(45), 'hold'],
  ['cross', 'curve', undefined, note(46), 'arrow'],
  ['fx:1', 'effect', undefined, cc(7), 'end'],
  ['pads', 'pads', 0, note(47), 'hold'],
  ['drums', 'steps', 0, note(48), 'space'],
  ['deck:A', 'cues', 0, note(49), 'space'],
  ['synth', 'keys', 0, note(50), 'hold'],
  ['eq:A', 'power', undefined, note(51), 'enter'],
  ['deck:A', 'play', undefined, note(52), 'enter'],
];
const JOG = cc(16, {});
const BINDS = [
  ...RANGES.map(([module, part, n]) => ({ from: cc(n), to: { module, part } })),
  ...PRESSES.map(([module, part, cell, from]) => ({ from, to: { module, part, ...(cell !== undefined && { cell }) } })),
  { from: JOG, form: 'twos', to: { module: 'deck:A', part: 'jog' } },
];
const MAPPING = mappingOf(BINDS, { name: 'Test mapping', port: 'Stand-in controller' });

/** The controller sends these messages, one after the other. */
const send = (page, ...messages) => page.evaluate((list) => list.forEach((m) => window.standInMidi.send(m)), messages);
/** Control changes on channel 1. */
const ccs = (n, ...values) => values.map((v) => [0xb0, n, v]);
/** A 14-bit pair's moves on channel 1, each as two control changes: CC n's value, then its partner's (n plus or minus 32). */
const ccPairs = (n, ...moves) => moves.flatMap(([a, b]) => [[0xb0, n, a], [0xb0, n < 32 ? n + 32 : n - 32, b]]);
/** The 7-bit value that stands for a place (0 to 1) of a slider, within half a step of it (midi.js abs7, turned round). */
const sevenOf = (x) => Math.round(x <= 0.5 ? x * 128 : 64 + (x - 0.5) * 126);
/** What the stand-in heard back: the lights. */
const lightsSent = (page) => page.evaluate(() => window.standInMidi.sent.map((m) => m.join(' ')));

/** From now on, what changes on the desk: the rig's sets, power switches and cue points, and every engine message (block, control, value). */
const watch = (page) => page.evaluate(() => {
  const p = window.patchdeck;
  if (!window.pdHeard) {
    window.pdHeard = [];
    p.rig.addEventListener('set', (e) => window.pdHeard.push(['set', e.detail.id, e.detail.control, JSON.stringify(e.detail.value)]));
    p.rig.addEventListener('change', (e) => e.detail.what === 'power' && window.pdHeard.push(['power', e.detail.id, p.rig.get(e.detail.id).on]));
    p.rig.addEventListener('cues', (e) => window.pdHeard.push(['cues', e.detail.id, JSON.stringify(e.detail.cues)]));
    const engine = p.sound.engine;
    const send = engine.send.bind(engine);
    engine.send = (messages, options) => {
      for (const m of [messages].flat()) window.pdHeard.push(['engine', m.block, m.control, m.value]);
      return send(messages, options);
    };
  }
  window.pdHeard.length = 0;
});
/**
 * What changed since the last call, as text. The desk clock's own messages (block 0's tempo and beat) are left
 * out: once a deck plays, the clock follows it once a frame, so their number and values come from how long the
 * music ran before the reading, not from the control that was worked.
 */
const taken = (page) => page.evaluate(() => window.pdHeard.splice(0).filter((d) => !(d[0] === 'engine' && d[1] === 0 && (d[2] === 'tempo' || d[2] === 'beat'))).map((d) => d.join(' ')));

/** The rig's value of a control, and the screen control's own value. */
const valueOf = (page, id, part) => page.evaluate(([i, n]) => ({ rig: window.patchdeck.rig.get(i).controls[n], el: document.querySelector(`[module="${i}"]`).parts[n].value }), [id, part]);

/** The page with the desk and the stand-in; with `tracks`, two analysed tracks on the decks and the sound on. */
async function openDesk(page, h, { tracks = false } = {}) {
  await page.goto(h.URL_);
  await h.ready(page);
  await page.evaluate((setup) => window.patchdeck.useSetup(setup, 6), DESK);
  if (!tracks) return;
  await page.setInputFiles('pd-tracks input[name="pick"]', MATCH.slice(0, 2).map((m) => `${FILES}/${m.name}`));
  await h.until(page, () => window.patchdeck.tracks.list.size === 2);
  await page.click('#start button');
  await h.until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('pads') && !window.patchdeck.sound.pending, null, 30000);
  // both analyses finished first (a track's grid rebuilds its deck), then each loaded: its title, grid and sound
  await h.until(page, () => [...window.patchdeck.tracks.list.keys()].every((id) => ['done', 'failed'].includes(window.patchdeck.analyses.state(id))), null, 120000).catch(async () => {
    throw new Error(`the analyses did not finish: ${JSON.stringify(await page.evaluate(() => [...window.patchdeck.tracks.list.keys()].map((id) => window.patchdeck.analyses.state(id))))}`);
  });
  for (const [i, deck] of [[0, 'deck:A'], [1, 'deck:B']]) {
    await page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: MATCH[i].name }) }).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
    await h.until(page, ([d, n]) => { const t = window.patchdeck.rig.get(d).deck.track; return t.loaded && !!t.grid && t.title === n; }, [deck, MATCH[i].name.replace('.wav', '')], 30000);
  }
}

/** Imports the test mapping as a person does: the module's Import key's file input. */
async function importMapping(page, h, file = MAPPING) {
  await page.setInputFiles('dj-controller input[name="file"]', { name: 'mapping.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await h.until(page, (n) => window.patchdeck.control.binds.length === n, file.binds.length, 5000);
}

/** Every row of the mapped list as it reads: [hardware control, screen control]. */
const rows = (page) => page.$$eval('dj-controller .pdc-row', (els) => els.map((li) => [li.querySelector('.pdc-from').textContent, li.querySelector('.pdc-to').textContent]));
// --- states the page is waited for, as the runner's soon() takes them ---
/** The mapped list has this many rows. */
const LISTED = (n) => document.querySelectorAll('dj-controller .pdc-row').length === n;
/** The module's status begins with these words. */
const STATUS = (words) => document.querySelector('dj-controller [name="status"]').textContent.startsWith(words);
/** The rig and the screen control both hold this value (to a step of a 7-bit control's place). */
const HOLDS = ([id, part, value]) => { const at = window.patchdeck.rig.get(id).controls[part]; return Math.abs(at - value) <= 0.002 && document.querySelector(`[module="${id}"]`).parts[part].value === at; };
const statusOf = (page) => page.locator('dj-controller [name="status"]').textContent();

export async function controllerRun(name, type, launch, h) {
  const { check, sleep, soon, drawn, sizeTo, until, STANDS, waitOn } = h;
  const browser = await type.launch(launch);
  if (name === 'webkit') return noMidi(name, browser, h).finally(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await context.addInitScript(standIn());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const settle = () => sleep(name === 'firefox' ? 450 : 250); // a window: every change and message the control just worked makes, also a late one
  try {
    await openDesk(page, h, { tracks: true });
    await until(page, () => !!window.patchdeck.control.ports?.input, null, 10000);
    check(name, 'controller: the page that may use MIDI connects as it loads, without a question, and asks with system-exclusive messages off', (await statusOf(page)).startsWith(MIDI_WORDS.connected('Stand-in controller')) && (await page.evaluate(() => window.standInMidi.options?.sysex)) === false, await statusOf(page));
    await importMapping(page, h);
    await watch(page);

    // --- same: a hand on the keyboard and the hardware control give the same changes and messages ---
    const unequal = [];
    let compared = 0;
    for (const [id, part, n, points] of RANGES) {
      const input = `[module="${id}"] [name="${part}"] input`;
      for (const point of points) {
        const start = (await valueOf(page, id, part)).el;
        const catchAt = sevenOf(await page.evaluate(([i, p]) => { const el = document.querySelector(`[module="${i}"]`).parts[p]; return el.norm(el.value); }, [id, part])); // where the hardware stands: on the screen's place
        await taken(page);
        await page.focus(input);
        await page.keyboard.press({ top: 'End', bottom: 'Home', middle: 'Delete' }[point]);
        await settle();
        const screen = await taken(page);
        const shown = await valueOf(page, id, part);
        await page.evaluate(([i, p, v]) => document.querySelector(`[module="${i}"]`).parts[p].set(v), [id, part, start]); // back, by the same path
        await drawn(page);
        await taken(page);
        await send(page, ...ccs(n, catchAt, { top: 127, bottom: 0, middle: 64 }[point]));
        await settle();
        const hw = await taken(page);
        const moved = await valueOf(page, id, part);
        compared += 1;
        if (JSON.stringify(screen) !== JSON.stringify(hw) || shown.rig !== moved.rig || moved.rig !== moved.el || !screen.length) unequal.push(`${id} ${part} ${point}: screen ${JSON.stringify(screen)} (${shown.rig}), controller ${JSON.stringify(hw)} (${moved.rig})`);
      }
    }
    await page.evaluate(() => { const d = window.patchdeck.rig.get('deck:A').deck; d.seek(d.beat + 8); }); // away from its cue point, so Cue sets one
    await settle();
    for (const [id, part, cell, from, hand] of PRESSES) {
      const before = await page.evaluate(([i]) => { const m = window.patchdeck.rig.get(i); return { controls: JSON.stringify(m.controls), on: m.on, beat: m.deck?.beat, cue: m.deck?.cue, cues: m.cues && [...m.cues], loop: m.loop ?? null }; }, [id]);
      const sel = part === 'power' ? `[module="${id}"] > .dj-m-head .dj-power` : cell !== undefined ? `[module="${id}"] [name="${part}"] .dj-cell >> nth=${cell}` : hand === 'arrow' || hand === 'end' ? `[module="${id}"] [name="${part}"] [role="radio"][aria-checked="true"]` : `[module="${id}"] [name="${part}"] button`;
      /** A hand on the keyboard. */
      const byHand = async () => {
        await page.locator(sel).focus();
        if (hand === 'enter') await page.keyboard.press('Enter');
        else if (hand === 'space') await page.keyboard.press('Space');
        else if (hand === 'arrow') await page.keyboard.press('ArrowRight');
        else if (hand === 'end') await page.keyboard.press('End');
        else {
          await page.keyboard.down(cell !== undefined ? 'Space' : 'Enter');
          await sleep(300); // the key is held this long
          await page.keyboard.up(cell !== undefined ? 'Space' : 'Enter');
        }
        await page.evaluate(() => document.activeElement?.blur());
      };
      /** The mapped hardware control. */
      const byController = async () => {
        await send(page, ...(from.kind === 'note' ? [[0x90, from.number, 100]] : ccs(from.number, 127)));
        if (hand === 'hold') await sleep(300); // the key is held this long
        if (from.kind === 'note') await send(page, [0x80, from.number, 0]);
      };
      const synced = async () => part === 'sync' && until(page, () => window.patchdeck.rig.get('deck:B').controls.sync, null, 5000).catch(() => {}); // Sync answers later
      /** What it changed, once it has landed. */
      const heard = async () => {
        await settle();
        await synced();
        await settle();
        return taken(page);
      };
      // Back as it was, by the rig and the deck themselves (not the path tried). The engine's copy of a control
      // keeps its last value (a loop's ends), so each way is tried once before, unrecorded: both recorded runs
      // then start from the same copy.
      const back = async () => {
        await page.evaluate(([i, b]) => {
          const p = window.patchdeck;
          const m = p.rig.get(i);
          const controls = JSON.parse(b.controls);
          for (const [k, v] of Object.entries(controls)) if (JSON.stringify(m.controls[k]) !== JSON.stringify(v)) p.rig.set(i, k, v);
          if (m.on !== b.on) p.rig.power(i, b.on);
          if (m.deck) {
            if (m.deck.playing) m.deck.playing = false;
            m.deck.cue = b.cue;
            if (Math.abs(m.deck.beat - b.beat) > 1e-9) m.deck.seek(b.beat);
            if (b.cues) m.setCues(b.cues);
            m.loop = b.loop;
            p.sound.push(m);
          }
        }, [id, before]);
        await soon(page, ([i, beat]) => { const m = window.patchdeck.rig.get(i); const s = window.patchdeck.sound; return !m.deck || Math.abs(m.deck.beatAt(s.engine.reading(s.made.get(i).blocks[0]).position) - beat) < 1e-3; }, [id, before.beat], 500); // a deck's place is back in the engine too
        await drawn(page);
        await taken(page); // what went back is not what is compared
      };
      await byHand();
      await synced();
      await drawn(page);
      await back();
      await byHand();
      const screen = await heard();
      await back();
      await byController();
      const hw = await heard();
      await back();
      compared += 1;
      if (JSON.stringify(screen) !== JSON.stringify(hw) || !screen.length) unequal.push(`${id} ${part}${cell !== undefined ? ` ${cell}` : ''}: screen ${JSON.stringify(screen)}, controller ${JSON.stringify(hw)}`);
    }
    check(name, `controller: ${compared} screen actions (six sliders at their ends and middle, keys, a held Nudge, two choices, a pad, a step, a cue point, a synth key, a power switch): the hand on the keyboard and the mapped hardware control give the same rig changes and engine messages, and land on the same value`, unequal.length === 0 && compared === 17 + PRESSES.length, unequal.join(' | ') || `${compared} compared`);
    if (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.playing)) await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');

    // the Tempo fader at 7-bit 100 lands on the fader's own step (the screen's quantization), and Sync ends
    const tempoAt = async () => {
      await page.evaluate(() => { const p = window.patchdeck; p.rig.set('deck:A', 'sync', true); document.querySelector('[module="deck:A"]').parts.tempo.set(0.5); });
      await settle();
      await send(page, ...ccs(5, 64, 100));
      await settle();
      return page.evaluate(() => { const m = window.patchdeck.rig.get('deck:A'); return { rig: m.controls.tempo, el: document.querySelector('[module="deck:A"]').parts.tempo.value, sync: m.controls.sync }; });
    };
    const right = await tempoAt();
    const good = (r) => r.rig === r.el && r.rig !== abs7(100) && r.sync === false;
    check(name, 'controller: the Tempo fader at 7-bit 100 lands on the fader\'s own step, not the raw value, and a move from the controller ends Sync as a hand\'s does', good(right), JSON.stringify({ ...right, raw: abs7(100) }));
    await page.evaluate(() => { const c = window.patchdeck.control; c.apply = (el, v) => window.patchdeck.rig.set(el.closest('[module]').getAttribute('module'), el.getAttribute('name'), v); });
    const wrong = await tempoAt();
    await page.evaluate(() => delete window.patchdeck.control.apply);
    check(name, 'controller: the same check fails for a wrong glue that calls rig.set itself (it misses the step and Sync)', !good(wrong), JSON.stringify(wrong));
    await page.evaluate(() => document.querySelector('[module="deck:A"]').parts.tempo.set(0.5));

    // --- lights: Play from the screen lights its key within 3 frames, pausing puts it out; a held key lights while held ---
    const lit = async (act, want) => page.evaluate(async ([a, w]) => {
      const m = window.standInMidi;
      const before = m.sent.length;
      if (a === 'play') document.querySelector('[module="deck:A"] [name="play"] button').click();
      else m.send(a);
      for (let frames = 1; frames <= 30; frames++) {
        await new Promise(requestAnimationFrame);
        if (m.sent.slice(before).some((s) => s.join(' ') === w)) return frames;
      }
      return -1;
    }, [act, want]);
    const on = await lit('play', '144 52 127');
    const off = await lit('play', '144 52 0');
    const held = await lit([0x90, 45, 100], '144 45 127');
    const letGo = await lit([0x80, 45, 0], '144 45 0');
    check(name, 'controller: lights: Play from the screen lights its key on the controller within 3 frames, pausing puts it out, and a held Nudge is lit while held', on >= 1 && on <= 3 && off >= 1 && off <= 3 && held >= 1 && held <= 3 && letGo >= 1 && letGo <= 3, `frames: on ${on}, off ${off}, held ${held}, let go ${letGo}`);

    // --- pickup: a hand moved the Gain away from where the controller left it; the screen does not move until the controller passes it ---
    await page.evaluate(() => document.querySelector('[module="ch:A"]').parts.gain.set(0.8));
    await settle();
    await send(page, ...ccs(2, 10, 20));
    await settle();
    const waiting = { ...(await valueOf(page, 'ch:A', 'gain')), say: await statusOf(page) };
    await send(page, ...ccs(2, 110));
    await settle();
    const passed = await valueOf(page, 'ch:A', 'gain');
    check(name, 'controller: pickup: a Gain a hand moved to 0.8 stays while the controller is below it, the module says how to take it over, and it moves once the controller passes it', waiting.rig === 0.8 && /waits for the controller/.test(waiting.say) && Math.abs(passed.rig - abs7(110)) <= 0.0025 && passed.rig === passed.el, `${JSON.stringify(waiting)} then ${JSON.stringify(passed)}`);

    // --- a module switched off: its mapped control does nothing, its mapped power switch works ---
    await page.click('[module="eq:A"] > .dj-m-head .dj-power');
    await until(page, () => !window.patchdeck.rig.get('eq:A').on);
    const low0 = (await valueOf(page, 'eq:A', 'low')).rig;
    await send(page, ...ccs(1, sevenOf(low0), 0, 127));
    await settle();
    const low1 = (await valueOf(page, 'eq:A', 'low')).rig;
    await send(page, [0x90, 51, 100], [0x80, 51, 0]);
    await settle();
    check(name, 'controller: a mapped control in a module switched off does nothing; the module\'s mapped power switch turns it on', low1 === low0 && (await page.evaluate(() => window.patchdeck.rig.get('eq:A').on)), `Low ${low0} -> ${low1}`);

    // --- the jog: a playing deck bends as its Nudge does and comes back to exactly its speed; a paused one moves a bar a turn ---
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.playing);
    const rate = () => page.evaluate(() => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get('deck:A').blocks[0], 'rate'); });
    const base = await rate();
    await page.focus('[module="deck:A"] [name="faster"] button');
    await page.keyboard.down('Enter');
    await sleep(200); // the nudge is held this long
    const nudged = await rate();
    await page.keyboard.up('Enter');
    await page.evaluate(() => document.activeElement?.blur());
    await settle();
    const jog = await page.evaluate(async ([b, quiet]) => {
      const s = window.patchdeck.sound;
      const value = () => s.blocks.value(s.made.get('deck:A').blocks[0], 'rate');
      const tick = () => window.standInMidi.send([0xb0, 16, 1]);
      let during = 0;
      for (let i = 0; i < 15; i++) {
        tick();
        await new Promise((r) => setTimeout(r, 20));
        if (i === 10) during = value();
      }
      // the moment the deck's nudge is let go, from its own call; and the page's own timers: one set for the same moment as
      // the jog's (JOG_QUIET_MS after the last tick) says how late this page ran them then, so that a page held up by other
      // work is told apart from a jog that lets go late
      const state = window.patchdeck.rig.get('deck:A');
      const own = state.nudge;
      let [after, late] = [null, null];
      tick();
      const last = performance.now();
      state.nudge = function (way) {
        if (!way && after === null) after = performance.now() - last;
        return own.call(this, way);
      };
      setTimeout(() => (late = performance.now() - last - quiet), quiet);
      while ((after === null || late === null) && performance.now() - last < 1000) await new Promise((r) => setTimeout(r, 2));
      state.nudge = own;
      return { during, back: value(), after: after ?? 1000, late: late ?? 1000 };
    }, [base, JOG_QUIET_MS]);
    // judged on the jog's own time: the return less how late the page ran a timer set for the same moment
    const own = jog.after - Math.max(0, jog.late);
    check(name, `controller: the jog on a playing deck bends it as holding Nudge does (4 %), and it comes back to exactly its speed within 150 ms of the last tick (the jog lets go ${JOG_QUIET_MS} ms after it; less how late the page ran its timers then)`, jog.during === nudged && nudged !== base && jog.back === base && own <= 150, `speed ${base}, Nudge held ${nudged}, jog ${jog.during}, back to ${jog.back} after ${jog.after.toFixed(1)} ms; the page's timer for that moment ran ${jog.late.toFixed(1)} ms late, so the jog's own ${own.toFixed(1)} ms`);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await until(page, () => !window.patchdeck.rig.get('deck:A').deck.playing);
    await soon(page, STANDS, waitOn('deck:A'), 500);
    await drawn(page);
    const b0 = await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.beat);
    await page.evaluate(() => { for (let i = 0; i < 128; i++) window.standInMidi.send([0xb0, 16, 1]); });
    await sleep(700); // a window: the turn's moves land, and nothing moves the place after them
    const b1 = await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.beat);
    check(name, 'controller: the jog on a paused deck: 128 ticks (one turn) move the place 4 beats (within 0.001)', Math.abs(b1 - b0 - 4) <= 0.001, `${b0.toFixed(4)} -> ${b1.toFixed(4)} (${(b1 - b0).toFixed(5)} beats)`);

    // --- layout, with the analysed tracks on the decks; the keyboard walk ---
    for (const [w, ht] of SIZES) {
      await sizeTo(page, w, ht);
      const m = await h.layoutNow(page);
      const t = await h.smallTargets(page, 'dj-controller');
      const mine = m.keys.out.filter((o) => o.startsWith('controller:'));
      const crowd = await h.crowdedNumbers(page, 'dj-controller');
      await h.shot(page.locator('dj-controller'), `${name}-controller-${w}x${ht}`);
      check(name, `controller at ${w} by ${ht} (${m.form} form): no sideways scroll, no target under ${t.min} px, no key over another, nothing past the frame, no crowded numbers`, m.sw <= m.cw && t.small.length === 0 && mine.length === 0 && crowd.close.length === 0, [`${m.sw} / ${m.cw}`, ...t.small, ...mine, ...crowd.close].join('; ') + `; ${t.n} targets`);
    }
    await sizeTo(page, 1280, 800);
    const stops = await h.keyboardWalk(page, 400);
    const at = stops.filter((s) => s.where === 'controller');
    const bad = at.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const want = ['power switch', 'map', 'export', 'import'];
    const named = at.map((s) => s.id.split('|')[2] || s.kind);
    const removes = at.filter((s) => s.kind === 'button' || s.kind === 'list key').length;
    check(name, 'controller: the keyboard walk reaches its power switch, Map, Export, Import, every row\'s Form and Remove, each with its focus ring', bad.length === 0 && want.every((k) => named.includes(k) || at.some((s) => s.kind === k)) && removes >= BINDS.length && at.filter((s) => s.kind === 'select').length === BINDS.filter((b) => b.from.kind === 'cc').length, bad.join('; ') || `${at.length} stops in the module: ${named.join(', ')}`);

    // --- kept across a reload; export, and import into a fresh browser ---
    const before = await rows(page);
    await page.reload();
    await h.ready(page);
    await page.evaluate((setup) => window.patchdeck.useSetup(setup, 6), DESK);
    await until(page, (n) => window.patchdeck.control.binds.length === n, BINDS.length, 10000).catch(() => {});
    await soon(page, LISTED, BINDS.length, 300);
    const after = await rows(page);
    check(name, 'controller: the mapping is kept on the device: after a reload it is there, row for row, connected without a question', JSON.stringify(after) === JSON.stringify(before) && after.length === BINDS.length, `${after.length} rows`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('dj-controller dj-button[name="export"] button')]);
    const exported = readFileSync(await download.path(), 'utf8');
    check(name, 'controller: Export gives the mapping as its file', JSON.stringify(JSON.parse(exported)) === JSON.stringify(MAPPING) && /^patchdeck-mapping-.*\.json$/.test(download.suggestedFilename()), download.suggestedFilename());
    const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await fresh.addInitScript(standIn());
    const other = await fresh.newPage();
    other.on('pageerror', (e) => errors.push(`fresh page: ${e.message}`));
    await openDesk(other, h);
    await until(other, () => !!window.patchdeck.control.ports?.input, null, 10000);
    await other.setInputFiles('dj-controller input[name="file"]', { name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(exported) });
    await until(other, (n) => window.patchdeck.control.binds.length === n, BINDS.length, 5000).catch(() => {});
    await soon(other, LISTED, BINDS.length, 300);
    const imported = await rows(other);
    await send(other, ...ccs(4, 64, 100));
    await soon(other, HOLDS, ['cross', 'value', abs7(100)], 400);
    const crossed = await valueOf(other, 'cross', 'value');
    check(name, 'controller: imported into a fresh browser, the same rows, and a mapped control works there', JSON.stringify(imported) === JSON.stringify(before) && crossed.rig === crossed.el && Math.abs(crossed.rig - abs7(100)) <= 0.002, `${imported.length} rows; crossfader at ${crossed.rig}`);
    // a broken file is refused with words; over a mapping it asks Replace or Keep mine
    const broken = { ...MAPPING, binds: [{ ...BINDS[0], from: { kind: 'cc', channel: 17, number: 1 } }] };
    await other.setInputFiles('dj-controller input[name="file"]', { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)) });
    await soon(other, () => /^The file was not imported/.test(document.querySelector('dj-controller [name="status"]').textContent), null, 300);
    const refused = await statusOf(other);
    check(name, 'controller: a broken mapping file is refused with its problem in words, and nothing changes', /^The file was not imported: binds\[0\]\.from\.channel is 17: the most is 16/.test(refused) && (await rows(other)).length === BINDS.length, refused);
    const one = mappingOf([BINDS[0]], { name: 'One' });
    const offer = async () => {
      await other.setInputFiles('dj-controller input[name="file"]', { name: 'one.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(one)) });
      await until(other, () => !document.querySelector('dj-controller [name="ask"]').hidden, null, 5000);
    };
    await offer();
    await other.click('dj-controller dj-button[name="keep"] button');
    const kept = (await rows(other)).length;
    await offer();
    await other.click('dj-controller dj-button[name="replace"] button');
    await soon(other, LISTED, 1, 200);
    check(name, 'controller: a file over a mapping asks first: Keep mine keeps it, Replace takes the file\'s', kept === BINDS.length && (await rows(other)).length === 1, `kept ${kept} rows, then ${(await rows(other)).length}`);
    await fresh.close();

    // --- unplug and plug again ---
    await until(page, () => !!window.patchdeck.control.ports?.input, null, 10000);
    await page.evaluate(() => window.standInMidi.plug(false));
    await soon(page, STATUS, MIDI_WORDS.unplugged('Stand-in controller'), 200);
    const out = await statusOf(page);
    await page.evaluate(() => window.standInMidi.plug(true));
    await soon(page, STATUS, MIDI_WORDS.connected('Stand-in controller'), 200);
    const back = await statusOf(page);
    await page.evaluate(() => document.querySelector('[module="cross"]').parts.value.set(0.5));
    await drawn(page);
    await send(page, ...ccs(4, 64, 20));
    await soon(page, HOLDS, ['cross', 'value', abs7(20)], 400);
    const works = await valueOf(page, 'cross', 'value');
    check(name, 'controller: unplugged, the module says so; plugged in again, it is connected and its mapping works again', out === MIDI_WORDS.unplugged('Stand-in controller') && back.startsWith(MIDI_WORDS.connected('Stand-in controller')) && Math.abs(works.rig - abs7(20)) <= 0.002, `${out} / ${back} / crossfader ${works.rig}`);

    await mapByKeys(name, page, h);
    await mapByMouse(name, page, h);
    await mapGuess(name, page, h);
  } catch (err) {
    check(name, 'the controller run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (controller run)', errors.length === 0, errors.join(' | '));
  await context.close();
  await importFirst(name, browser, h);
  if (name === 'chromium') await mapByFinger(name, browser, h);
  await browser.close();
}

/** Map mode's guesses: a knob turned two notches from its centre detent; a 14-bit pair in each order. */
async function mapGuess(name, page, h) {
  const { check, sleep, drawn, until } = h;
  /** Map on, a pick of a control of the desk (the mouse and keys paths are checked above), these messages, Map off: the bind made and the words. */
  const learn = async (id, part, messages) => {
    await page.evaluate(([i, p]) => { const c = window.patchdeck.control; c.map(true); c.pick(document.querySelector(`[module="${i}"]`).parts[p]); }, [id, part]);
    await send(page, ...messages);
    await until(page, () => !window.patchdeck.control.picked, null, 3000).catch(() => {});
    const made = await page.evaluate(() => ({ bind: window.patchdeck.control.binds.at(-1), say: window.patchdeck.control.status }));
    await page.evaluate(() => window.patchdeck.control.map(false));
    return made;
  };
  const setTo = (id, part, v) => page.evaluate(([i, p, x]) => document.querySelector(`[module="${i}"]`).parts[p].set(x), [id, part, v]);

  // a knob at its centre detent turned two notches cannot yet be told from an endless knob: Map says so and waits; one
  // notch more and it is a knob (absolute), so it waits for pickup and the Gain never jumps
  await setTo('ch:A', 'gain', 0.5);
  await page.evaluate(() => { const c = window.patchdeck.control; c.map(true); c.pick(document.querySelector('[module="ch:A"]').parts.gain); });
  await send(page, ...ccs(30, 65, 66));
  await sleep(700); // a window: Map must not guess in it
  const unsure = await page.evaluate(() => ({ picked: !!window.patchdeck.control.picked, binds: window.patchdeck.control.binds.length, say: window.patchdeck.control.status }));
  await send(page, ...ccs(30, 67));
  await until(page, () => !window.patchdeck.control.picked, null, 3000).catch(() => {});
  const knob = await page.evaluate(() => ({ bind: window.patchdeck.control.binds.at(-1), say: window.patchdeck.control.status }));
  await page.evaluate(() => window.patchdeck.control.map(false));
  check(name, 'controller: Map does not guess from two notches of a knob (CC 65, 66): it says so, keeps the pick and asks for one more turn', unsure.picked && /a little more/.test(unsure.say), JSON.stringify(unsure));
  await send(page, ...ccs(30, 67, 68, 69, 68, 67));
  await sleep(300); // a window: the Gain must not jump in it
  const held = { ...(await valueOf(page, 'ch:A', 'gain')), say: await statusOf(page) };
  await send(page, ...ccs(30, 60));
  await drawn(page);
  const passed = await valueOf(page, 'ch:A', 'gain');
  check(name, 'controller: Map reads a knob turned from its centre detent (CC 65, 66, then 67) as a knob, not an endless knob; turned on, the Gain waits for it (pickup) instead of jumping, and follows once it passes the screen\'s place', knob.bind?.from.number === 30 && !knob.bind.form && !/endless knob,/.test(knob.say) && held.rig === 0.5 && /waits for the controller/.test(held.say) && Math.abs(passed.rig - abs7(60)) <= 0.0025 && passed.rig === passed.el, JSON.stringify({ bind: knob.bind, say: knob.say, held, passed }));
  // a knob swept through its middle without sending 64 (61 63 66 68 70: its ticks as offset 64 would turn) is a knob
  await setTo('ch:B', 'gain', 0.5);
  const swept = await learn('ch:B', 'gain', ccs(31, 61, 63, 66, 68, 70));
  check(name, 'controller: Map reads a knob swept through its middle without sending 64 (CC 61, 63, 66, 68, 70) as a knob, not an endless knob', swept.bind?.from.number === 31 && !swept.bind.form, JSON.stringify(swept));

  // a 14-bit pair on Deck A's Tempo, learnt in each order; each move works the Tempo once and never backwards
  /** The Tempo's changes in the rig while the controller sends these messages, from the middle. */
  const moves = async (messages) => {
    await page.evaluate(() => { window.patchdeck.rig.set('deck:A', 'sync', false); document.querySelector('[module="deck:A"]').parts.tempo.set(0.5); });
    await drawn(page);
    return page.evaluate(async (list) => {
      const { rig } = window.patchdeck;
      const sets = [];
      const hear = (e) => e.detail.id === 'deck:A' && e.detail.control === 'tempo' && sets.push(e.detail.value);
      rig.addEventListener('set', hear);
      for (const m of list) window.standInMidi.send(m);
      await new Promise((r) => setTimeout(r, 400));
      rig.removeEventListener('set', hear);
      return sets;
    }, messages);
  };
  const once = (sets, last) => sets.length === 3 && sets.every((v, i) => !i || v > sets[i - 1]) && Math.abs(sets[2] - abs14(last)) <= 0.00125;
  // the coarse half (CC 0) first, sent again on every move (MIDI 1.0 allows it): (64, 40), (64, 80), (64, 120)
  const coarse = await learn('deck:A', 'tempo', ccPairs(0, [64, 0], [64, 10]));
  const coarseSets = await moves(ccPairs(0, [64, 40], [64, 80], [64, 120]));
  // the fine half (CC 33) first: (0, 65), (40, 65), (80, 65), each fine half before its coarse half (CC 1)
  const fine = await learn('deck:A', 'tempo', ccPairs(33, [0, 64], [10, 64]));
  const fineSets = await moves(ccPairs(33, [0, 65], [40, 65], [80, 65]));
  check(name, 'controller: a 14-bit pair on the Tempo, learnt in each order (the coarse half first and sent again on every move; the fine half first): one Tempo change a move, never backwards, ending on the controller\'s own value', coarse.bind?.from.kind === 'cc14' && !coarse.bind.first && fine.bind?.first === 'fine' && once(coarseSets, (64 << 7) | 120) && once(fineSets, (65 << 7) | 80), `coarse first ${JSON.stringify(coarse.bind)}: ${coarseSets.join(', ')}; fine first ${JSON.stringify(fine.bind)}: ${fineSets.join(', ')}`);
  await page.evaluate(() => { const c = window.patchdeck.control; for (let i = 0; i < 3; i++) c.remove(c.binds.length - 1); });
}

/** A mapping imported before Connect (a first visit: MIDI not allowed yet), whose file names the controller otherwise; a file with binds that cannot work, and a control bound twice. */
async function importFirst(name, browser, h) {
  const { check, sleep, soon, until } = h;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(standIn({ permission: 'prompt' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await openDesk(page, h);
    await sleep(300); // a window: nothing may connect by itself in it
    const before = await page.evaluate(() => !!window.patchdeck.control.ports);
    const elsewhere = mappingOf([{ from: cc(4), to: { module: 'cross', part: 'value' } }, { from: note(52), to: { module: 'deck:A', part: 'play' } }], { name: 'Elsewhere', port: 'Stand-in controller MIDI 1' });
    await importMapping(page, h, elsewhere);
    await page.click('dj-controller dj-button[name="connect"] button');
    await until(page, () => !!window.patchdeck.control.ports?.input, null, 10000);
    await sleep(300); // the mapping is kept on the device under the controller's name
    const now = await page.evaluate(async () => { const c = window.patchdeck.control; return { port: c.port, binds: c.binds.length, kept: (await c.store.get('settings', `mapping:${c.port}`))?.binds.length ?? 0, say: c.status }; });
    const rowsNow = (await rows(page)).length;
    await send(page, ...ccs(4, 64, 100));
    await soon(page, HOLDS, ['cross', 'value', abs7(100)], 400);
    const crossed = await valueOf(page, 'cross', 'value');
    check(name, 'controller: a mapping imported before Connect, whose file names the controller otherwise, is the connected controller\'s: listed, kept on the device under its name, and working', !before && now.port === 'Stand-in controller' && now.binds === 2 && rowsNow === 2 && now.kept === 2 && /imported mapping/.test(now.say) && crossed.rig === crossed.el && Math.abs(crossed.rig - abs7(100)) <= 0.002, `${JSON.stringify(now)}; ${rowsNow} rows; crossfader ${crossed.rig}`);
    // a key on a slider cannot work; a control bound twice keeps its last bind, as Map does
    const odd = mappingOf([{ from: note(60), to: { module: 'ch:A', part: 'gain' } }, { from: cc(5), to: { module: 'cross', part: 'value' } }, { from: cc(5), to: { module: 'ch:A', part: 'level' } }], { name: 'Odd' });
    await page.setInputFiles('dj-controller input[name="file"]', { name: 'odd.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(odd)) });
    // over a mapping it asks first (where the first file was lost, nothing is asked: the check above says so)
    await until(page, () => !document.querySelector('dj-controller [name="ask"]').hidden || window.patchdeck.control.status.startsWith('Imported “Odd”'), null, 5000);
    if (await page.evaluate(() => !document.querySelector('dj-controller [name="ask"]').hidden)) await page.click('dj-controller dj-button[name="replace"] button');
    await sleep(300); // a window: the binds that came in, and no others
    const said = await statusOf(page);
    const binds = await page.evaluate(() => window.patchdeck.control.binds.map((b) => `${b.from.kind} ${b.from.number} ${b.to.module} ${b.to.part}`));
    check(name, 'controller: an imported file\'s bind that cannot work is said (a key on a slider), and a hardware control the file binds twice keeps its last bind, said too', JSON.stringify(binds) === JSON.stringify(['note 60 ch:A gain', 'cc 5 ch:A level']) && /1 bind was left out: the file binds the same hardware control again/.test(said) && /1 cannot work and does nothing: Note 60, channel 1 to [^;.]*Gain/.test(said), `${JSON.stringify(binds)}; ${said}`);
  } catch (err) {
    check(name, 'the controller import run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (controller import run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/** Map mode by keys alone: Map on, a pick, a control change joined, Escape, Remove; no pointer event. */
async function mapByKeys(name, page, h) {
  const { check, soon, until } = h;
  await page.evaluate(() => { window.pointers = 0; addEventListener('pointerdown', () => (window.pointers += 1), true); });
  const active = () => page.evaluate(() => { const a = document.activeElement; const m = a?.closest('[module]'); const c = a?.closest('[name]'); return { module: m?.getAttribute('module') ?? '', name: c?.getAttribute('name') ?? '', tag: a?.localName ?? '', remove: a?.dataset?.remove ?? '' }; });
  const tabTo = async (fit, back = false, most = 200) => {
    for (let i = 0; i < most; i++) {
      await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
      const a = await active();
      if (fit(a)) return a;
    }
    throw new Error(`no such stop in ${most} Tabs`);
  };
  await page.focus('dj-controller > .dj-m-head .dj-power');
  await tabTo((a) => a.module === 'controller' && a.name === 'map');
  await page.keyboard.press('Space');
  await until(page, () => window.patchdeck.control.mapping);
  // Escape ends Map wherever the focus is: on the Map key itself, and with nothing focused
  const mapState = () => page.evaluate(() => ({ mapping: window.patchdeck.control.mapping, pressed: document.querySelector('dj-controller dj-button[name="map"]').pressed }));
  await page.keyboard.press('Escape');
  const escOnKey = await mapState();
  if (!escOnKey.mapping) await page.keyboard.press('Space'); // Map on again (where Escape did not end it, it is still on: the check below says so)
  await until(page, () => window.patchdeck.control.mapping);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Escape');
  const escNowhere = await mapState();
  await page.focus('dj-controller dj-button[name="map"] button');
  if (!escNowhere.mapping) await page.keyboard.press('Space');
  await until(page, () => window.patchdeck.control.mapping);
  const target = await tabTo((a) => a.module && a.module !== 'controller' && a.tag === 'input', true);
  const value0 = await valueOf(page, target.module, target.name);
  await page.keyboard.press('Enter');
  const asked = await statusOf(page);
  await send(page, ...ccs(21, 40, 44, 48, 52));
  await until(page, () => !window.patchdeck.control.picked, null, 3000).catch(() => {});
  const words = (await rows(page)).at(-1);
  const value1 = await valueOf(page, target.module, target.name);
  const label = await page.evaluate(([m, n]) => { const el = document.querySelector(`[module="${m}"]`); return `${el.label}: ${el.parts[n].getAttribute('label')}`; }, [target.module, target.name]);
  await page.keyboard.press('Escape');
  const ended = !(await page.evaluate(() => window.patchdeck.control.mapping));
  const n0 = await page.evaluate(() => window.patchdeck.control.binds.length);
  await tabTo((a) => a.remove === String(n0 - 1), false, 400); // the Remove key of the row just made
  await page.keyboard.press('Enter');
  await soon(page, (n) => window.patchdeck.control.binds.length === n, n0 - 1, 200);
  const n1 = await page.evaluate(() => window.patchdeck.control.binds.length);
  const pointers = await page.evaluate(() => window.pointers);
  check(name, 'controller: Map mode by keys alone: Tab and Space turn Map on, Escape ends it with the focus on the Map key and with nothing focused, Shift+Tab and Enter pick a slider, a control change is joined to it, Escape ends Map, Tab and Enter on Remove remove it; no pointer event', !escOnKey.mapping && !escOnKey.pressed && !escNowhere.mapping && !escNowhere.pressed && asked === `Now move a control on the controller for ${label}. Escape ends Map.` && JSON.stringify(words) === JSON.stringify(['CC 21, channel 1', label]) && value1.rig === value0.rig && ended && n1 === n0 - 1 && pointers === 0, `Escape on the Map key ${JSON.stringify(escOnKey)}, with nothing focused ${JSON.stringify(escNowhere)} | ${asked} | row ${JSON.stringify(words)} | ${n0} -> ${n1} binds | ${pointers} pointer events`);
}

/** Map mode by the mouse: a click picks without moving the control; a key on the controller is refused for a slider, with words; a fader is joined. */
async function mapByMouse(name, page, h) {
  const { check, sleep, soon, until } = h;
  await page.click('dj-controller dj-button[name="map"] button');
  await until(page, () => window.patchdeck.control.mapping);
  const body = page.locator('[module="eq:A"] [name="high"] .dj-c-body');
  const v0 = await valueOf(page, 'eq:A', 'high');
  const p = await h.pointOn(body, 0.9);
  await page.mouse.click(p.x, p.y);
  await sleep(450); // a tap on a scale is told after 350 ms: nothing may come
  const v1 = await valueOf(page, 'eq:A', 'high');
  const picked = await page.evaluate(() => window.patchdeck.control.picked?.words ?? '');
  await send(page, [0x90, 60, 100]);
  await soon(page, STATUS, 'A key or a pad cannot move a slider', 100);
  const refused = await statusOf(page);
  await send(page, ...ccs(22, 30, 34, 38));
  await until(page, () => !window.patchdeck.control.picked, null, 3000).catch(() => {});
  const row = (await rows(page)).at(-1);
  await page.click('dj-controller dj-button[name="map"] button');
  check(name, 'controller: Map mode by the mouse: a click on a slider\'s scale picks it and does not move it; a key on the controller is refused for it with words; a control change is joined', v1.rig === v0.rig && picked === 'EQ A: High' && refused.startsWith('A key or a pad cannot move a slider') && JSON.stringify(row) === JSON.stringify(['CC 22, channel 1', 'EQ A: High']) && !(await page.evaluate(() => window.patchdeck.control.mapping)), `${v0.rig} -> ${v1.rig}; ${picked}; ${refused}; ${JSON.stringify(row)}`);
  // edit mode wins (the desk's data-dj-edit, set here as the desk's edit mode sets it): Map ends, and cannot start while it lasts
  await page.click('dj-controller dj-button[name="map"] button');
  await until(page, () => window.patchdeck.control.mapping);
  await page.evaluate(() => document.getElementById('desk').toggleAttribute('data-dj-edit', true));
  await until(page, () => !window.patchdeck.control.mapping, null, 3000).catch(() => {});
  const ended = { mapping: await page.evaluate(() => window.patchdeck.control.mapping), say: await statusOf(page) };
  await page.click('dj-controller dj-button[name="map"] button');
  await sleep(200); // a window: Map must not start in it
  const again = await page.evaluate(() => ({ mapping: window.patchdeck.control.mapping, pressed: document.querySelector('dj-controller dj-button[name="map"]').pressed }));
  await page.evaluate(() => document.getElementById('desk').toggleAttribute('data-dj-edit', false));
  check(name, 'controller: edit mode wins: when the desk shows edit mode, Map ends and says why, and Map does not start while it lasts', !ended.mapping && /^Edit mode is on/.test(ended.say) && !again.mapping && !again.pressed, `${JSON.stringify(ended)} / ${JSON.stringify(again)}`);
}

/** A finger on the tall form (Chromium's touch input): Map on and a pick by taps, the crossfader not moved. */
async function mapByFinger(name, browser, h) {
  const { check, sleep, until } = h;
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  await context.addInitScript(standIn());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await h.pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await openDesk(page, h);
    await until(page, () => !!window.patchdeck.control.ports?.input, null, 10000);
    await tap(page.locator('dj-controller dj-button[name="map"] button'));
    await until(page, () => window.patchdeck.control.mapping);
    const v0 = await valueOf(page, 'cross', 'value');
    await tap(page.locator('[module="cross"] [name="value"] .dj-c-body'), 0.85);
    await sleep(450); // a tap on a scale is told after 350 ms: nothing may come
    const v1 = await valueOf(page, 'cross', 'value');
    const picked = await page.evaluate(() => window.patchdeck.control.picked?.words ?? '');
    await send(page, ...ccs(23, 60, 62, 64));
    await until(page, () => !window.patchdeck.control.picked, null, 3000).catch(() => {});
    check(name, 'controller: a finger on the tall form: a tap on Map, a tap on the crossfader picks it without moving it, and a control change is joined', v1.rig === v0.rig && picked === 'Crossfader: A to B' && JSON.stringify((await rows(page)).at(-1)) === JSON.stringify(['CC 23, channel 1', 'Crossfader: A to B']), `${v0.rig} -> ${v1.rig}; ${picked}`);
  } catch (err) {
    check(name, 'the controller finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (controller finger run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/** A browser without Web MIDI (WebKit, as Safari): the words say so, Connect and Map are not offered; the module's layout. */
async function noMidi(name, browser, h) {
  const { check, drawn, sizeTo } = h;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await openDesk(page, h);
    await drawn(page);
    const shown = await page.evaluate(() => {
      const q = (s) => document.querySelector(`dj-controller ${s}`);
      const offered = Object.fromEntries(['connect', 'map', 'export', 'import'].map((k) => [k, !q(`dj-button[name="${k}"]`).hidden]));
      return { status: q('[name="status"]').textContent, ...offered, list: !q('[name="list"]').hidden || !q('[name="count"]').hidden, caption: q('.dj-m-caption')?.textContent ?? '', midi: window.patchdeck.caps.midi };
    });
    check(name, 'controller: no Web MIDI here: the module says so in words and in its caption, and offers no Connect, Map, Export, Import or list', shown.status === MIDI_WORDS.none && !shown.connect && !shown.map && !shown.export && !shown.import && !shown.list && /in a browser with Web MIDI/.test(shown.caption) && !/^Connect/.test(shown.caption) && shown.midi === false, JSON.stringify(shown));
    for (const [w, ht] of [[390, 844], [1280, 800]]) {
      await sizeTo(page, w, ht);
      const m = await h.layoutNow(page);
      const t = await h.smallTargets(page, 'dj-controller');
      const mine = m.keys.out.filter((o) => o.startsWith('controller:'));
      check(name, `controller at ${w} by ${ht} (no MIDI): no sideways scroll, no target under ${t.min} px, nothing over or past`, m.sw <= m.cw && t.small.length === 0 && mine.length === 0, [`${m.sw} / ${m.cw}`, ...t.small, ...mine].join('; '));
    }
  } catch (err) {
    check(name, 'the controller run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (controller run)', errors.length === 0, errors.join(' | '));
  await context.close();
}
