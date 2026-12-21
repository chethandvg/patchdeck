// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Level 7's whole path (the part "rig7", Chromium and Firefox with a stand-in MIDI device in the page; WebKit, which
// has no sound on Windows, measures level 7's page in the parts "levels" and "page"). The page opens at level 7, the
// full rig, from the level choice; with analysed tracks on all four decks, at once: the four decks play, two on Keep
// key, a loop on deck A, deck B's channel cued to the headphones on Split, both effects units on, the drum machine
// playing on the desk's beat and a synth note held, the looper keeping a layer and recording a second, the recorder
// taking the master, the visuals drawing, and a hardware control (the stand-in's CC 7) moving channel A's Level as
// the screen's slider does; nothing refused and no late block over the path; the take, downloaded with the app's own
// key, equals the master the engine rendered (its master output, captured: compare.mjs) bit for bit (on Split the
// speakers' two channels are the master in mono and the headphones, so the master output is what is compared).
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MASTER_OUTPUT } from '@chethandvg/web-audio-kit/host.js';
import { abs7 } from '../../src/midi.js';
import { mappingOf } from '../../src/mapping.js';
import { MATCH } from '../beat-track.mjs';
import { standIn } from '../stand-in-midi.mjs';
import { compareTake, downloadTake, endCapture, startCapture } from './compare.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const OUT = fileURLToPath(new URL('../results/rig7', import.meta.url));
/** The one mapping: the stand-in's CC 7 on channel 1 to channel A's Level. */
const MAPPING = mappingOf([{ from: { kind: 'cc', channel: 1, number: 7 }, to: { module: 'ch:A', part: 'level' } }], { name: 'Level 7', port: 'Stand-in controller' });
/** Each deck's track (deck C and D hold the other deck's). */
const ON = [['deck:A', MATCH[0]], ['deck:B', MATCH[1]], ['deck:C', MATCH[1]], ['deck:D', MATCH[0]]];

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function rig7Run(name, type, launch, h) {
  if (name === 'webkit') return;
  const { check, ready, until, soon, sleep, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const browser = await type.launch(launch);
  say('browser (level 7, the whole path)', true, `${name} ${browser.version()}, Playwright, muted`);
  mkdirSync(OUT, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await context.addInitScript(standIn());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const rowOf = (n) => page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: n }) });
  const key = (module, part) => page.click(`[module="${module}"] dj-button[name="${part}"] button`);
  const capturePath = `${OUT}/${name}-capture.bin`;
  try {
    await page.goto(`${URL_}?level=7`);
    await ready(page);
    const opened = await page.evaluate(() => ({ level: window.patchdeck.rig.setup?.level, decks: [...window.patchdeck.rig.modules.values()].filter((m) => m.type === 'deck').length }));
    const offered = await page.getByRole('radio', { name: '7 The full rig', exact: true }).count();
    say('the level choice offers level 7, the full rig, and the page opens at it with four decks', opened.level === 7 && opened.decks === 4 && offered === 1, { ...opened, offered });
    // a small device (it reports 4 GB, the settings table's small row: two decks): level 7 is not offered, the page asked
    // for it opens at level 6, and level 6's skill line says why in words
    const small = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await small.addInitScript(() => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 4, configurable: true }));
    const sp = await small.newPage();
    await sp.goto(`${URL_}?level=7`);
    await ready(sp);
    const onSmall = await sp.evaluate(() => ({ decks: window.patchdeck.row.decks, level: window.patchdeck.rig.setup?.level, levels: [...document.querySelectorAll('#level [role="radio"]')].map((r) => r.textContent.trim()), skill: document.getElementById('skill').firstChild?.textContent, problem: window.patchdeck.problem }));
    await small.close();
    say('a small device (4 GB, two decks): the level choice offers 1 to 6 and Free, not level 7; asked for level 7, the page opens at level 6, whose skill line says why', onSmall.decks === 2 && onSmall.level === 6 && onSmall.levels.join('|') === '1 Play|2 Blend|3 Shape|4 Match|5 Mark and repeat|6 Play along|Free' && /Level 7 needs 4 decks, and this device holds 2 decks at most\./.test(onSmall.skill) && !onSmall.problem, onSmall);
    await page.setInputFiles('pd-tracks input[name="pick"]', MATCH.slice(0, 2).map((m) => `${FILES}/${m.name}`));
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending && window.patchdeck.sound.made.has('looper'), null, 30000);
    // (if the analyses do not finish, the error says where each stands and how long the page has run)
    const t0 = Date.now();
    await until(page, () => { const p = window.patchdeck; return p.tracks.list.size === 2 && [...p.tracks.list.keys()].every((id) => p.analyses.state(id) === 'done'); }, null, 120000).catch(async (err) => {
      const where = await page.evaluate(() => { const p = window.patchdeck; return { states: [...p.tracks.list.entries()].map(([id, e]) => [e.name, p.analyses.state(id) ?? 'none', e.seconds]), load: p.load, problem: p.problem, ctx: p.sound?.ctx.state }; });
      throw new Error(`${err.message} after ${Date.now() - t0} ms | ${JSON.stringify(where)}`);
    });
    // each deck its track; Play needs it loaded (its title and grid come first)
    for (const [deck, m] of ON) {
      await rowOf(m.name).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck.track; return k.loaded && !!k.grid && k.title === t; }, [deck, m.name.replace('.wav', '')], 30000);
    }
    // the controller connects as the page loads; its mapping comes in through the module's Import
    await until(page, () => !!window.patchdeck.control.ports?.input, null, 10000);
    await page.setInputFiles('dj-controller input[name="file"]', { name: 'mapping.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(MAPPING)) });
    await until(page, () => window.patchdeck.control.binds.length === 1, null, 10000);

    // --- the whole path, at once ---
    for (const [deck] of ON) if (!(await page.evaluate((d) => window.patchdeck.rig.get(d).deck.playing, deck))) await key(deck, 'play');
    await until(page, () => ['A', 'B', 'C', 'D'].every((l) => window.patchdeck.rig.get(`deck:${l}`).deck.playing), null, 10000);
    await key('deck:A', 'keep');
    await key('deck:B', 'keep');
    await key('deck:A', 'len4');
    await key('ch:B', 'cue');
    await page.getByRole('radio', { name: 'Split', exact: true }).click();
    await page.evaluate(() => {
      const r = window.patchdeck.rig;
      r.set('fx:1', 'effect', 'echo');
      r.set('fx:2', 'effect', 'reverb');
      r.set('drums', 'swing', 0);
      r.set('synth', 'wave', 'sine');
      r.get('synth').press(4);
    });
    await key('fx:1', 'engaged');
    await key('fx:2', 'engaged');
    await key('drums', 'play');
    await until(page, () => window.patchdeck.sound.leadName() !== '', null, 10000);
    await startCapture(page, MASTER_OUTPUT);
    const s0 = await page.evaluate(async () => (await window.patchdeck.sound.engine.stats()).late); // reading the stats starts them again
    await page.getByRole('radio', { name: 'Exact', exact: true }).click();
    await key('recorder', 'record');
    await until(page, () => !!window.patchdeck.recorder.take, null, 20000);
    const take = await page.evaluate(() => ({ name: window.patchdeck.recorder.take.name, first: window.patchdeck.recorder.take.first, seed: window.patchdeck.recorder.take.seed }));
    await page.evaluate(() => window.patchdeck.rig.set('looper', 'bars', 1));
    await until(page, () => window.patchdeck.rig.get('looper').ready, null, 10000);
    await key('looper', 'record');
    await until(page, () => window.patchdeck.rig.get('looper').layers[0]?.state === 'heard', null, 20000);
    await key('looper', 'overdub');
    await until(page, () => window.patchdeck.rig.get('looper').layers[1]?.state === 'recording', null, 20000);
    // a hardware control: CC 7 at the top catches the Level where it stands (pickup), then moves it to 100
    await page.evaluate(() => window.standInMidi.send([0xb0, 7, 127]));
    await page.evaluate(() => window.standInMidi.send([0xb0, 7, 100]));
    await soon(page, (to) => { const at = window.patchdeck.rig.get('ch:A').controls.level; return Math.abs(at - to) <= 0.0025 && document.querySelector('[module="ch:A"]').parts.level.value === at; }, abs7(100), 300);
    const midi = await page.evaluate(() => ({ rig: window.patchdeck.rig.get('ch:A').controls.level, el: document.querySelector('[module="ch:A"]').parts.level.value }));
    // the visuals draw: their picture changes from moment to moment and is not dark
    await page.locator('dj-visuals').scrollIntoViewIfNeeded();
    const picture = () => page.evaluate(() => {
      const c = /** @type {HTMLCanvasElement} */ (document.querySelector('dj-visuals pd-picture canvas'));
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let [sum, hash] = [0, 0];
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] + d[i + 1] + d[i + 2];
        hash = (hash * 31 + d[i] + 7 * d[i + 1]) | 0;
      }
      return { sum, hash };
    });
    const [p1, p2] = [await picture(), await (async () => { await sleep(700); return picture(); })()]; // (the window the picture must change in)
    const st = await page.evaluate(async () => {
      const p = window.patchdeck;
      const [s, r] = [p.sound, p.rig];
      const v = (id, c) => s.blocks.value(s.made.get(id).blocks[0], c);
      const [out, dr] = [s.engine.reading(0), s.engine.reading(s.made.get('drums').blocks[0])];
      const sixteenth = Math.floor((((out.position * 4) % 16) + 16) % 16); // the step the desk's place is in
      return {
        playing: ['A', 'B', 'C', 'D'].map((l) => r.get(`deck:${l}`).deck.playing),
        keep: ['A', 'B', 'C', 'D'].map((l) => v(`deck:${l}`, 'keep')),
        loop: !!r.get('deck:A').loop,
        cue: r.get('ch:B').controls.cue,
        route: r.get('master').controls.route,
        fx: ['fx:1', 'fx:2'].map((id) => v(id, 'engage')),
        drums: { playing: r.get('drums').controls.play, step: dr.position, desk: sixteenth, same: out.frame === dr.frame },
        synth: s.engine.reading(s.made.get('synth').blocks[0]).rms,
        layers: r.get('looper').layers.map((l) => l.state),
        recording: !!p.recorder.take,
        lead: s.leadName(),
        late: (await s.engine.stats()).late,
        refused: s.engine.refused,
        rejected: s.engine.rejected,
      };
    });
    say('level 7, all at once: four decks play, A and B on Keep key, a loop on A, B cued to the headphones on Split, both effects units on, the drum machine on the desk\'s beat (the step it played last is the one the desk\'s place is in), a synth note sounding, the looper keeping a layer and recording a second, the recorder taking the master; nothing refused, no late block over the path', st.playing.every(Boolean) && st.keep.join() === '1,1,0,0' && st.loop && st.cue && st.route === 'split' && st.fx.join() === '1,1' && st.drums.playing && st.drums.same && (st.drums.step === st.drums.desk || (st.drums.step + 1) % 16 === st.drums.desk) && st.synth > 0 && st.layers[0] === 'heard' && st.layers[1] === 'recording' && st.recording && st.late === 0 && st.refused === 0 && st.rejected === 0, { ...st, lateBefore: s0 });
    say('level 7: a hardware control (the stand-in\'s CC 7, mapped to channel A\'s Level) moves the Level as the screen\'s slider does: the rig and the slider hold the same value, that of CC 100', midi.rig === midi.el && Math.abs(midi.rig - abs7(100)) <= 0.0025, { ...midi, abs7: abs7(100) });
    say('level 7: the visuals draw the music (their picture changes from moment to moment and is not dark)', p1.sum > 0 && p1.hash !== p2.hash, { p1, p2 });
    // the take: stopped, downloaded with the app's own key, and compared with what the speakers got
    await key('recorder', 'record');
    await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 20000);
    const wav = await downloadTake(page, until, take.name, `${OUT}/${name}-`);
    const capture = await endCapture(page, capturePath);
    const sr = await page.evaluate(() => window.patchdeck.sound.ctx.sampleRate);
    const T = await compareTake({ wav, capture, firstFrame: take.first, seed: take.seed, sampleRate: sr });
    say('level 7: the take of the full rig (an exact take) equals the master the engine rendered (its master output), bit for bit', T.headerOk && T.differ === 0 && T.compared === 2 * T.frames && T.frames > sr && capture.gaps === 0 && T.peak > 0.05, T);
    rmSync(wav, { force: true });
  } catch (err) {
    say('the level 7 run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    rmSync(capturePath, { force: true });
  }
  say('no script errors (level 7)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
}
