// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder and the visuals of level 7 (the part "recvis" of tests/browser/run.mjs), on level 6's desk with the
// recorder and the visuals added (level 7 itself is checked by the part "rig7"), with two analysed tracks of known tempo on the decks.
// In Chromium and Firefox:
//   - a 65 s take while the decks play, with seeks, pauses, crossfader, master and EQ moves, levels 6 to 5 and back, a
//     1 s pause of the sound and bursts of work on the page: downloaded with the app's own Download key and compared
//     in Node (compare.mjs) with a capture of what the speakers got (the engine's channels 1 and 2), frame by frame:
//     the float take bit for bit, the 16-bit take as signal-core's writer makes it from those frames; no gap, no
//     double. Chromium takes the 65 s take in float and a 12 s take in 16-bit, Firefox the other way round;
//   - what was played (each deck's start and stop in the take, within 0.1 s) and the markers (where the sound was heard
//     at the press: between the press less the reported delay and 50 ms, and the press), and a marker where the sound stopped;
//   - the small file (the browser's own recorder): its type is one of the settings table's, and it decodes to 8 s +- 0.5;
//   - full storage: Chromium with the site's quota set to 4 MiB more than it uses (the write is refused), Firefox by the
//     settings table's margin: the take stops by itself within 15 s, the page says why, and the file is a whole WAV
//     whose frames are all exact; Chromium also a 16-bit take with 2 MiB of room, its last piece cut short, every
//     frame as the sidecar's rule makes it, and room too tight even for the sidecar: the page says why in plain words;
//   - two takes started in the same second keep two names;
//   - the visuals: no flashing (lights.mjs: no cell of 96 px of the picture, no stripe of the strip, moves by a tenth)
//     with 2, 4 and 8 events a second for Rings, Field and Ribbons at Strength 100 % on the desk at 1280 by 800, with 2
//     and 8 a second full screen (Chromium at 1920 by 1080, 2560 by 1440, 3840 by 1080 and 3840 by 2160; Firefox's
//     headless full screen keeps its own size) and with 8 in the second screen's window (lit within 2 s of opening);
//     a key held on Picture and on Source (30 presses a second) makes no cell of the picture flash more than once in any
//     second (the cross-fade of a second allows no more); Pause
//     motion pressed with the visuals scrolled out of view stops the second screen; in silence no pixel changes in a
//     second and the picture is as dark as unlit (within 0.002 of luminance); playing, at least 0.02 lighter; with
//     less motion the place in the bar stands still;
//   - the take being recorded is in the list, and its row says so, also when its sidecar is written late (held back 300 ms);
//   - a take recording while the page reloads is mended at the next visit (its header matches its size); the list of
//     takes is kept; Delete asks for a second press, by the keys too, and the focus goes on to the next take and stays
//     there; an ask left unanswered runs out after 4 s, the focus kept on its key;
//   - at every size with the analysed tracks on the decks: no sideways scroll, no target of the two modules under the
//     least; the page's height at 3440 by 1080; the keyboard walk reaches every new control with its focus ring;
//   - Chromium also a finger: Record, Marker, Picture, Strength and Full screen on the tall form.
// WebKit (no sound on Windows): the two modules render, say what this browser can do, and raise no error.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TABLE } from '../../src/device.js';
import { setupOf } from '../../src/setups.js';
import { frameBytes, headerBytes, readHeader } from '../../src/take.js';
import { MATCH } from '../beat-track.mjs';
import { compareTake, downloadTake, endCapture, startCapture, takeWritten } from './compare.mjs';
import { MIN_FRAMES, judge, lightsOver } from './lights.mjs';

const here = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const FILES = here('tests/results/files');
const OUT = here('tests/results/recvis');
const MIB = 1048576;
/** Sizes measured: the phone, the laptop, the long display and the tall one. */
const SIZES = [[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920]];
/** The tracks of the flashing check, by events a second. */
const RATE_FILES = { 2: 'test-track.wav', 4: 'beats-4.wav', 8: 'beats-8.wav' };
/** Full screen at these sizes (Chromium; Firefox's headless full screen keeps a size of its own). */
const FULL_SIZES = [[1920, 1080], [2560, 1440], [3840, 1080], [3840, 2160]];
const PRESETS = ['rings', 'field', 'ribbons'];

/** Level `n`'s setup with the recorder and the visuals of level 7. */
const watched = (n) => ({ ...setupOf(n), modules: [...setupOf(n).modules, { id: 'recorder', type: 'recorder', in: 'master' }, { id: 'visuals', type: 'visuals', in: 'master' }] });

/** The relative luminance of a picture's pixels over its well, and a hash of them. */
const pictureNow = (page, sel = 'dj-visuals pd-picture canvas') => page.evaluate((s) => {
  const canvas = document.querySelector(s);
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const lin = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const probe = document.createElement('canvas').getContext('2d');
  probe.fillStyle = getComputedStyle(canvas.parentElement).backgroundColor;
  probe.fillRect(0, 0, 1, 1);
  const [br, bg, bb] = probe.getImageData(0, 0, 1, 1).data;
  const behind = 0.2126 * lin(br) + 0.7152 * lin(bg) + 0.0722 * lin(bb);
  let sum = 0;
  let hash = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    sum += a * (0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2])) + (1 - a) * behind;
    hash = (Math.imul(hash, 31) + d[i] + 7 * d[i + 1] + 13 * d[i + 2] + 17 * d[i + 3]) | 0;
  }
  return { mean: sum / (d.length / 4), behind, hash, size: `${canvas.width}x${canvas.height}` };
}, sel);

/**
 * The recorder and the visuals in one browser.
 * @param {string} name
 * @param {any} type
 * @param {any} launch
 * @param {any} h The runner's helpers.
 */
export async function recvisRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, drawn, sizeTo, layoutStill, traceTransport, keyboardWalk, smallTargets, layoutNow, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const browser = await type.launch(launch);
  say('browser (the recorder and the visuals)', true, `${name} ${browser.version()}, Playwright, muted`);
  mkdirSync(OUT, { recursive: true });
  const errors = [];
  if (name === 'webkit') {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(URL_);
      await ready(page);
      await page.evaluate(([s]) => window.patchdeck.useSetup(s, 6), [watched(6)]);
      await soon(page, () => !!document.querySelector('dj-visuals pd-picture canvas') && (document.querySelector('dj-recorder [name="say"]')?.textContent ?? '').length > 10, null, 500);
      const seen = await page.evaluate(() => ({ recorder: !!document.querySelector('dj-recorder .rc'), visuals: !!document.querySelector('dj-visuals pd-picture canvas'), says: document.querySelector('dj-recorder [name="say"]')?.textContent ?? '' }));
      say('WebKit: the recorder and the visuals render and say what this browser can do', seen.recorder && seen.visuals && seen.says.length > 10, seen);
    } catch (err) {
      say('WebKit: the recorder and the visuals render', false, err.stack?.split('\n').slice(0, 3).join(' | '));
    }
    say('no script errors (recorder and visuals, WebKit)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    return;
  }
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const rowOf = (n) => page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: n }) });
  /** Waits until the track called `n` is analysed (or its analysis failed); a timeout says where it stood. */
  const analysedHere = async (n) => {
    try {
      await until(page, (t) => { const e = [...window.patchdeck.tracks.list].find(([, x]) => x.name === t); return !!e && ['done', 'failed'].includes(window.patchdeck.analyses.state(e[0])); }, n, 120000);
    } catch {
      const where = await page.evaluate((t) => { const e = [...window.patchdeck.tracks.list].find(([, x]) => x.name === t); return { listed: !!e, state: e && window.patchdeck.analyses.state(e[0]), progress: e && window.patchdeck.analyses.progress.get(e[0]) }; }, n);
      throw new Error(`the analysis of ${n} did not finish: ${JSON.stringify(where)}`);
    }
  };
  /** Loads a track onto a deck with its row's key and waits until the deck holds it (loaded, not only named). */
  const load = async (n, deck) => {
    await rowOf(n).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
    await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck; return k.track.loaded && k.track.title === t; }, [deck, n.replace(/\.[^.]+$/, '')], 30000);
  };
  const play = async (on = true) => {
    await traceTransport(page, ['deck:A', 'deck:B']);
    for (const d of ['deck:A', 'deck:B']) {
      if ((await page.evaluate((m) => window.patchdeck.rig.get(m).deck.playing, d)) !== on) await page.click(`dj-deck[module="${d}"] dj-button[name="play"] button`);
    }
    // (if the decks do not follow, the error says where each stands and where the sound is)
    await until(page, (o) => ['deck:A', 'deck:B'].every((m) => window.patchdeck.rig.get(m).deck.playing === o), on).catch(async (err) => {
      const where = await page.evaluate(() => ({ log: window.transportLog, sound: window.patchdeck.sound?.ctx.state ?? 'none', pending: !!window.patchdeck.sound?.pending, status: document.getElementById('status')?.textContent, decks: ['deck:A', 'deck:B'].map((d) => { const k = window.patchdeck.rig.get(d); const key = document.querySelector(`dj-deck[module="${d}"] dj-button[name="play"]`); return { d, playing: k.deck.playing, loaded: k.deck.track.loaded, key: key?.pressed, on: k.on }; }) }));
      throw new Error(`${err.message} | ${JSON.stringify(where)}`);
    });
  };
  const recorder = (fn, arg) => page.evaluate(fn, arg);
  /** Presses Record and waits until the take runs; gives its name and first frame. */
  const startTake = async (format) => {
    await page.getByRole('radio', { name: { f32: 'Exact', s16: '16-bit', small: 'Small' }[format], exact: true }).click();
    // the take as it starts, read when the recorder says so (a take that storage stops at once can be over before a
    // later look at it)
    await recorder(() => {
      const r = window.patchdeck.recorder;
      window.__started = null;
      const seen = () => r.take && !window.__started && (window.__started = { name: r.take.name, first: r.take.first, seed: r.take.seed });
      r.removeEventListener('change', window.__seen);
      r.addEventListener('change', (window.__seen = seen));
    });
    await page.click('dj-recorder dj-button[name="record"] button');
    await until(page, () => !!window.__started, null, 20000);
    return recorder(() => window.__started);
  };
  const stopTake = async () => {
    await page.click('dj-recorder dj-button[name="record"] button');
    await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 20000);
  };
  /** The line of the recorder that says why a take stopped; it is drawn once a frame. */
  const saying = async () => (await drawn(page), page.locator('dj-recorder [name="say"]').textContent());
  /** Waits until the take has run `s` seconds (of the take: a pause of the sound does not count). */
  const at = (s) => until(page, (t) => window.patchdeck.recorder.seconds >= t, s, 30000);
  /** A take's file (`list`: its sidecar) through the app's own keys, into tests/results/recvis/. */
  const download = (take, list = false) => downloadTake(page, until, take, `${OUT}/${name}-`, list);
  /** Runs `code` in the page and gives the take's time just before it (seconds). */
  const act = (code, arg) => page.evaluate(([c, a]) => { const before = window.patchdeck.recorder.seconds; new Function('a', c)(a); return before; }, [code, arg]);
  try {
    await page.goto(URL_);
    await ready(page);
    await page.evaluate(([s]) => window.patchdeck.useSetup(s, 6), [watched(6)]);
    await page.setInputFiles('pd-tracks input[name="pick"]', [...MATCH.map((m) => `${FILES}/${m.name}`), ...Object.values(RATE_FILES).map((f) => `${FILES}/${f}`)]);
    for (const m of MATCH) await analysedHere(m.name);
    await load(MATCH[0].name, 'deck:A');
    await load(MATCH[1].name, 'deck:B');
    await play(true);
    // the capture of what the speakers get (the engine's channels 1 and 2), from before the first take to after the last
    await startCapture(page);

    // --- the long take ---------------------------------------------------------------------------------------
    const [longFormat, shortFormat] = name === 'firefox' ? ['s16', 'f32'] : ['f32', 's16'];
    const long = await startTake(longFormat);
    const played = [];
    const marks = [];
    const press = 'const r = window.patchdeck.recorder; document.querySelector(\'dj-recorder dj-button[name="marker"] button\').click(); window.__mark = { delay: r.delayMs, m: r.markers.at(-1) };';
    const mark = async () => {
      const before = await act(press);
      marks.push({ before, ...(await page.evaluate(() => window.__mark)) });
    };
    const transport = async (deck, on) => {
      played.push({ deck, on, at: await act(`document.querySelector('dj-deck[module="${deck}"] dj-button[name="play"] button').click();`) });
    };
    let stopped = 0;
    let stillWhileStopped = -1;
    const steps = [
      [3, () => act("window.patchdeck.rig.get('deck:A').deck.seek(8);")],
      [6, mark],
      [8, () => transport('deck:B', false)],
      [11, () => transport('deck:B', true)],
      [14, () => act("window.patchdeck.rig.set('cross', 'value', 0.2);")],
      [17, () => act("window.patchdeck.rig.set('master', 'level', 0.35);")],
      [20, () => page.evaluate(([s]) => window.patchdeck.useSetup(s, 5), [watched(5)])],
      [24, () => page.evaluate(([s]) => window.patchdeck.useSetup(s, 6), [watched(6)])],
      [27, () => act('const end = performance.now() + 6000; const t = setInterval(() => { const u = performance.now() + 300; while (performance.now() < u); if (performance.now() > end) clearInterval(t); }, 1000);')],
      [30, async () => {
        // the take's time is read 0.3 s and 1 s into the pause: it stands still while the sound is stopped
        const p = await recorder(async () => { const s = window.patchdeck.sound; const r = window.patchdeck.recorder; const before = r.seconds; await s.ctx.suspend(); await new Promise((go) => setTimeout(go, 300)); const held = r.seconds; await new Promise((go) => setTimeout(go, 700)); const moved = r.seconds - held; await s.ctx.resume(); return { before, moved }; });
        [stopped, stillWhileStopped] = [p.before, p.moved];
      }],
      [36, mark],
      [40, () => act("window.patchdeck.rig.get('deck:B').deck.seek(4);")],
      [45, () => transport('deck:A', false)],
      [48, () => transport('deck:A', true)],
      [52, () => act("window.patchdeck.rig.set('eq:A', 'low', 0.2);")],
      [56, mark],
      [60, () => act("window.patchdeck.rig.set('cross', 'value', 0.5); window.patchdeck.rig.set('master', 'level', 0.5);")],
    ];
    for (const [s, step] of steps) {
      await at(s);
      await step();
    }
    await at(65);
    await stopTake();
    const longSide = JSON.parse(readFileSync(await download(long.name, true), 'utf8'));
    const longWav = await download(long.name);
    // what was played: both decks from the start, B out and in again, A out and in again, all to the end
    const want = [
      { deck: 'A', from: 0, to: played[2].at },
      { deck: 'B', from: 0, to: played[0].at },
      { deck: 'B', from: played[1].at, to: longSide.seconds },
      { deck: 'A', from: played[3].at, to: longSide.seconds },
    ];
    const near = (x, y) => x !== null && Math.abs(x - y) <= 0.1;
    const okPlayed = want.every((w) => longSide.played.some((p) => p.deck === w.deck && near(p.from, w.from) && near(p.to, w.to))) && longSide.played.length === 4;
    say('the played list: each deck\'s start and stop in the take, within 0.1 s, with its track', okPlayed && longSide.played.every((p) => p.title && p.fingerprint), { played: longSide.played, wanted: want });
    const okMarks = marks.length === 3 && marks.every((k) => k.m.at <= k.before + 0.01 && k.m.at >= k.before - (k.delay + 50) / 1000);
    say('each marker lies where the sound was heard at the press: between the press less the reported delay and 50 ms, and the press', okMarks, marks.map((k) => ({ press: +k.before.toFixed(3), delayMs: +k.delay.toFixed(1), at: k.m.at })));
    const soundStopped = longSide.markers.find((k) => k.label === 'Sound stopped');
    say('a marker where the sound stopped (the context was suspended)', !!soundStopped && Math.abs(soundStopped.at - stopped) < 0.3, { at: soundStopped?.at, suspended: stopped });
    say('while the sound is stopped, the time of the take stands still (it counts what was recorded)', stillWhileStopped === 0, { movedWhileStopped: stillWhileStopped });
    say('the take\'s sidecar: format, frames, no gap, no double, the strip one column a second, the markers', longSide.format === longFormat && longSide.state === 'done' && longSide.gaps === 0 && longSide.doubles === 0 && longSide.strip.low.length >= 64 && longSide.markers.length === 4 && (longFormat !== 's16' || longSide.dither?.seed === long.seed), { format: longSide.format, frames: longSide.frames, seconds: longSide.seconds, gaps: longSide.gaps, doubles: longSide.doubles, grown: longSide.grown, strip: longSide.strip.low.length, markers: longSide.markers.length });

    // --- the short take in the other format, the small file ---------------------------------------------------
    const short = await startTake(shortFormat);
    await at(12);
    await stopTake();
    const shortWav = await download(short.name);
    const smallType = await page.evaluate(() => window.patchdeck.row.smallTypes.find((t) => MediaRecorder.isTypeSupported(t)) ?? '');
    let small = null;
    if (smallType) {
      const take = await startTake('small');
      await sleep(8000); // the length of the take, by the clock
      await stopTake();
      await takeWritten(page, until, take.name);
      small = await page.evaluate(async (n) => {
        const r = window.patchdeck.recorder;
        const info = r.list.find((t) => t.name === n);
        const file = await (await (await r.folder()).getFileHandle(info.file)).getFile();
        const side = JSON.parse(await (await (await (await r.folder()).getFileHandle(`${n}.json`)).getFile()).text());
        const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer());
        return { seconds: decoded.duration, bytes: file.size, mime: side.mime, recorded: side.seconds };
      }, take.name);
    }
    say('the small file: the browser\'s own recorder, a type of the settings table, 8 s +- 0.5 when decoded (not exact: said)', !!small && TABLE.standard.smallTypes.includes(small.mime) && Math.abs(small.seconds - 8) <= 0.5, small ?? 'this browser has no type of the table');

    // two takes started in the same second (just after a second begins, 150 ms each) keep two names
    const twins = await page.evaluate(async () => {
      const r = window.patchdeck.recorder;
      await new Promise((res) => setTimeout(res, 1020 - (Date.now() % 1000)));
      const names = [];
      for (let i = 0; i < 2; i += 1) {
        await r.start('f32');
        names.push(r.take.name);
        await new Promise((res) => setTimeout(res, 150));
        await r.stop();
      }
      return { names, listed: names.map((n) => r.list.filter((t) => t.name === n).length) };
    });
    say('two takes started in the same second keep two names ("-2" on the second), both listed', twins.names[1] === `${twins.names[0]}-2` && twins.listed.every((n) => n === 1), twins);

    // --- full storage --------------------------------------------------------------------------------------------
    let fullWav = '';
    let full = null;
    let full16 = null;
    if (name === 'chromium') {
      const cdp = await context.newCDPSession(page);
      const origin = new URL(URL_).origin;
      const usage = await page.evaluate(async () => (await navigator.storage.estimate()).usage);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usage + 4 * MIB });
      const take = await startTake('f32');
      const t0 = Date.now();
      await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 15000);
      full = { seconds: (Date.now() - t0) / 1000, reason: await page.evaluate(() => window.patchdeck.recorder.state.reason), says: await saying(), name: take.name, first: take.first };
      fullWav = await download(full.name);
      // a 16-bit take with 2 MiB of room: storage refuses a piece part of the way, so its last piece is cut short
      const usage16 = await page.evaluate(async () => (await navigator.storage.estimate()).usage);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usage16 + 2 * MIB });
      const t16 = await startTake('s16');
      const t1 = Date.now();
      await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 20000);
      full16 = { seconds: (Date.now() - t1) / 1000, reason: await page.evaluate(() => window.patchdeck.recorder.state.reason), ...t16 };
      full16.side = JSON.parse(readFileSync(await download(t16.name, true), 'utf8'));
      full16.wav = await download(t16.name);
      // room too tight even for the take's sidecar: the page says why in plain words, never the browser's own message
      const usageTight = await page.evaluate(async () => (await navigator.storage.estimate()).usage);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usageTight + 128 * 1024 });
      await startTake('f32');
      await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 15000);
      const tight = { reason: await page.evaluate(() => window.patchdeck.recorder.state.reason), says: await saying() };
      say('storage too tight even for the take\'s sidecar: the take stops, and the page says why in plain words, not the browser\'s message', tight.reason === 'full' && /storage for this site is full/.test(tight.says) && !/Failed|execute|FileSystem|Exception|Error|operation/.test(tight.says), tight);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin });
    } else {
      // the settings table's margin: the take stops once the room left falls under it (measured every 10 s)
      const room = await page.evaluate(async () => { const e = await navigator.storage.estimate(); return e.quota - e.usage; });
      await page.evaluate((m) => (window.patchdeck.recorder.row = { ...window.patchdeck.recorder.row, recordMarginMB: m }), (room - 2 * MIB) / MIB);
      const take = await startTake('f32');
      const t0 = Date.now();
      await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 15000).catch(() => {});
      full = { seconds: (Date.now() - t0) / 1000, reason: await page.evaluate(() => window.patchdeck.recorder.state.reason), says: await saying(), name: take.name, first: take.first };
      if (await page.evaluate(() => !!window.patchdeck.recorder.take)) await stopTake();
      await page.evaluate((row) => (window.patchdeck.recorder.row = row), await page.evaluate(() => window.patchdeck.row));
      fullWav = await download(full.name);
    }
    say(`full storage (${name === 'chromium' ? 'the quota 4 MiB over what the site used' : 'the room left under the margin'}): the take stops by itself within 15 s, and the page says why`, full.reason === 'full' && full.seconds <= 15 && /storage for this site is full/.test(full.says), full);

    // the capture, and every take against it in Node
    const capturePath = `${OUT}/${name}-capture.bin`;
    const capture = await endCapture(page, capturePath);
    const pieceFrames = TABLE.standard.recordPieceFrames;
    const sr = await page.evaluate(() => window.patchdeck.sound.ctx.sampleRate);
    const result = async (path, t) => compareTake({ wav: path, capture, firstFrame: t.first, seed: t.seed, pieceFrames, sampleRate: sr });
    const L = await result(longWav, long);
    // the capture may have one gap where the context's clock jumped (Chromium, at the resume after the 1 s pause): no block
    // was rendered there, by the engine or by the capture, and compareTake finds every frame of the take on each side of it
    // by its engine frame (clockJump); any other gap leaves frames missing, and the take is not compared
    const captured = capture.gaps === 0 || (capture.gaps === 1 && L.clockJump > 0);
    say(`the ${longFormat === 'f32' ? 'float' : '16-bit'} take of 65 s (seeks, pauses, crossfader, master and EQ, levels 6 to 5 and back, a 1 s pause, a busy page) equals what the speakers got, ${longFormat === 'f32' ? 'bit for bit' : 'as signal-core\'s writer makes it, piece by piece'}`, L.headerOk && L.differ === 0 && L.compared === 2 * L.frames && L.frames >= 65 * sr && captured && L.peak > 0.05, L);
    const S = await result(shortWav, short);
    say(`the ${shortFormat === 'f32' ? 'float' : '16-bit'} take of 12 s equals what the speakers got, ${shortFormat === 'f32' ? 'bit for bit' : 'as signal-core\'s writer makes it, piece by piece'}`, S.headerOk && S.differ === 0 && S.compared === 2 * S.frames && S.frames >= 12 * sr && S.peak > 0.05, S);
    const F = await result(fullWav, full);
    say('the take that storage stopped is a whole WAV, every frame exact', F.headerOk && F.differ === 0 && F.frames > 0 && F.compared === 2 * F.frames, F);
    if (full16) {
      const F16 = await compareTake({ wav: full16.wav, capture, firstFrame: full16.first, seed: full16.seed, pieceFrames, sampleRate: sr, lastPieceFrames: full16.side.dither?.lastPieceFrames });
      say('a 16-bit take that storage stopped (2 MiB of room) is a whole WAV, its last piece cut short, every frame as its sidecar\'s rule makes it (signal-core\'s writer, the last piece as long as the sidecar says)', full16.reason === 'full' && full16.seconds <= 20 && F16.headerOk && F16.differ === 0 && F16.frames > 0 && F16.lastPiece.kept < F16.lastPiece.made, { seconds: full16.seconds, reason: full16.reason, lastPieceFrames: full16.side.dither?.lastPieceFrames ?? 'not said', ...F16 });
    }
    rmSync(capturePath, { force: true });

    // --- the visuals: no flashing -----------------------------------------------------------------------------------
    const setLook = (preset, source = 'master') => page.evaluate(([p, s]) => { const r = window.patchdeck.rig; r.set('visuals', 'preset', p); r.set('visuals', 'strength', 1); r.set('visuals', 'source', s); }, [preset, source]);
    const measured = [];
    const restart = () => page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
    // Chromium draws 60 frames a second headless; reading a canvas of a large screen every frame slows it (to about 18 to 40 a second past 1920 px)
    const flash = async (where, rate, target = page, least = name === 'chromium' ? 150 : MIN_FRAMES) => {
      for (const preset of PRESETS) {
        await restart(); // the 12 s tracks of 4 and 8 events a second cannot end while the lights are read
        await setLook(preset);
        await sleep(1200); // the lights settle after the seek; another picture has cross-faded (0.4 s)
        const m = await lightsOver(target, 3);
        const j = judge(m);
        const pic = m.lights.filter((l) => / picture, /.test(l.name));
        const most = pic.reduce((a, l) => Math.max(a, l.swing), 0);
        const fps = Math.round(m.frames / m.seconds);
        // every frame shown is read; Firefox's slower drawing is reported (lights.mjs, MIN_FRAMES)
        say(`visuals, ${preset}, ${rate} events a second, ${where}: no cell of the picture moves by a tenth, nothing flashes`, j.ok && pic.length > 0 && m.frames >= least, `${fps} frames a second, ${pic.length} cells, the most a cell moved: ${most.toFixed(3)}; ${j.detail}`);
        measured.push({ where, rate, preset, fps, most });
      }
    };
    /** Full screen (a tap on its key) at each size, measured with the music of `rate` events a second. */
    let fullShown = null;
    const fullScreens = async (rate) => {
      for (const [w, hh] of name === 'chromium' ? FULL_SIZES : [[1280, 800]]) {
        await sizeTo(page, w, hh);
        await page.click('dj-visuals dj-button[name="full"] button');
        const on = await until(page, () => document.fullscreenElement?.localName === 'pd-picture', null, 5000).then(() => true, () => false);
        const at = await page.evaluate(() => ({ element: document.fullscreenElement?.localName ?? null, w: innerWidth, h: innerHeight }));
        fullShown ??= { on, ...at };
        if (on) await flash(`full screen at ${at.w} by ${at.h}`, rate, page, name === 'chromium' && at.w <= 1920 ? 150 : MIN_FRAMES);
        else say(`Full screen at ${w} by ${hh} shows the picture`, false, at);
        await page.evaluate(() => document.exitFullscreen?.().catch(() => {}));
        await soon(page, () => !document.fullscreenElement, null, 500);
        await layoutStill(page);
      }
      await sizeTo(page, 1280, 800);
    };
    /**
     * A hand held on a key of the visuals (30 presses a second for 3 s) while every cell of the picture is read: an arrow
     * key of a choice, or Enter held down on a key (its keydown repeats).
     */
    const heldOn = async (key, label, how = 'arrow') => {
      await page.locator('dj-visuals').evaluate((m) => m.scrollIntoView({ block: 'start' }));
      await key.focus();
      const seen = await page.locator('dj-visuals pd-picture').evaluate((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
      const measuring = lightsOver(page, 3);
      for (let i = 0; i < 90; i += 1) {
        await (how === 'arrow' ? page.keyboard.press('ArrowRight') : page.keyboard.down('Enter'));
        await sleep(33); // the time between two repeats of a held key
      }
      if (how !== 'arrow') await page.keyboard.up('Enter');
      const m = await measuring;
      const pic = m.lights.filter((l) => / picture, /.test(l.name));
      const flashing = pic.filter((l) => l.flashes > 0);
      const most = pic.reduce((a, l) => Math.max(a, l.swing), 0);
      const fastest = Math.max(0, ...pic.map((l) => l.flashes));
      say(`visuals: a key held on ${label} (30 presses a second for 3 s, 8 events a second playing): the picture cross-fades (a second), no cell of it flashes more than once in any second (WCAG allows three)`, seen && pic.length > 0 && fastest <= 1 && m.frames >= MIN_FRAMES, `the picture on screen: ${seen}; ${Math.round(m.frames / m.seconds)} frames a second, ${pic.length} cells, ${flashing.length} of them with a flash (the most flashes in one second: ${fastest}); the most a cell moved in all: ${most.toFixed(3)} (the change the hand asked for)`);
    };
    for (const rate of [2, 4, 8]) {
      // each deck starts as soon as it holds its track, so the master never falls silent: the ribbons' past (on a wide
      // picture tens of seconds of it) holds music, the steady music this check is about, not a gap
      for (const d of ['deck:A', 'deck:B']) {
        await load(RATE_FILES[rate], d);
        if (!(await page.evaluate((m) => window.patchdeck.rig.get(m).deck.playing, d))) await page.click(`dj-deck[module="${d}"] dj-button[name="play"] button`);
      }
      await play(true);
      await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
      await page.locator('dj-visuals').scrollIntoViewIfNeeded();
      await flash('on the desk at 1280 by 800', rate);
      if (rate !== 4) await fullScreens(rate);
    }
    say('Full screen shows the picture over the whole screen', !!fullShown?.on, fullShown);
    // a key held on Picture, then on Source (the master and deck A sound, deck B stands)
    await restart();
    await setLook('rings');
    await sleep(1200); // the lights settle, and another picture has cross-faded
    const radio = (name) => page.locator('dj-visuals').getByRole('radio', { name, exact: true });
    await heldOn(radio('Rings'), 'Picture');
    // the tracks last 12 s, and a slow browser's 90 presses take more than 4 s: from their start again each time
    await restart();
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await setLook('field');
    await sleep(1200); // as above
    await heldOn(radio('Master'), 'Source');
    // Enter held on the power switch: one press switches it once (the kit acts once per press), and off and on go
    // through the picture's cross-fade
    await restart();
    await setLook('field');
    await sleep(1200); // as above
    await heldOn(page.locator('dj-visuals .dj-power'), 'the power switch (Enter held)', 'enter');
    const powered = await page.evaluate(() => window.patchdeck.rig.get('visuals').on);
    say('visuals: Enter held on the power switch switches it once (off), not on every repeat', powered === false, { on: powered });
    await page.locator('dj-visuals .dj-power').click();
    await restart();
    await play(true);
    await setLook('rings');
    // the second screen: a window of its own, lit within 2 s
    await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
    const [popup] = await Promise.all([context.waitForEvent('page'), page.click('dj-visuals dj-button[name="second"] button')]);
    const t0 = Date.now();
    const lit = await until(popup, () => { const p = document.getElementById('picture')?.picture; return !!p && Math.max(p.light.low, p.light.mid, p.light.high) > 0.02; }, null, 2000).then(() => true, () => false);
    say('the second screen\'s window is lit by the desk within 2 s, and says where it can go', lit, { ms: Date.now() - t0, says: await page.locator('dj-visuals [name="say"]').textContent(), readings: await popup.evaluate(() => window.patchdeckScreen?.readings) });
    if (lit) {
      await popup.setViewportSize({ width: 1280, height: 720 }).catch(() => {});
      await flash('in the second screen\'s window', 8, popup);
      // Pause motion pressed in the header while the visuals are scrolled out of view: the second screen stops all the same
      const movingThere = await until(popup, () => !!document.getElementById('picture')?.picture.moving, null, 3000).then(() => true, () => false);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.click('#settings summary');
      await page.click('#pause button');
      const t2 = Date.now();
      const still = await until(popup, () => !document.getElementById('picture').picture.moving, null, 1500).then(() => true, async () => ({ after: Date.now() - t2, moving: await popup.evaluate(() => document.getElementById('picture').picture.moving) }));
      const ms = Date.now() - t2;
      const away = await page.locator('dj-visuals').evaluate((m) => { const b = m.getBoundingClientRect(); return b.bottom <= 0 || b.top >= innerHeight; });
      await page.click('#pause button');
      await page.click('#settings summary');
      say('Pause motion pressed while the visuals are out of view stops the second screen\'s picture within 1.5 s', movingThere && away && still === true, { movingBefore: movingThere, visualsOutOfView: away, stopped: still, ms });
    }
    await popup.close();
    // playing, then silent: the picture is lit, then dark and still
    await setLook('rings');
    const picture = page.locator('dj-visuals pd-picture');
    await picture.scrollIntoViewIfNeeded(); // a picture draws only while it is on screen
    await sleep(1500); // real time: the light of the second picture has risen to the music
    const playing = await pictureNow(page);
    await play(false);
    await picture.scrollIntoViewIfNeeded();
    await sleep(5000); // the picture's slow light has gone out
    const quiet1 = await pictureNow(page);
    await sleep(1000); // the second in which no pixel may change
    const quiet2 = await pictureNow(page);
    say('silent: no pixel of the picture changes in a second, and it is as dark as unlit (within 0.002)', quiet1.hash === quiet2.hash && Math.abs(quiet1.mean - quiet1.behind) <= 0.002, { first: quiet1, second: quiet2 });
    say('playing: the picture differs from unlit by at least 0.02 of luminance (on a light body a light is darker, as ink)', Math.abs(playing.mean - playing.behind) >= 0.02, playing);
    // less motion: the place in the bar stands while the music plays
    await play(true);
    await page.click('#settings summary');
    await page.click('#pause button');
    const phase1 = await page.evaluate(() => document.querySelector('dj-visuals pd-picture').picture.phase);
    await sleep(2000); // the window in which the place in the bar must stand still
    const phase2 = await page.evaluate(() => document.querySelector('dj-visuals pd-picture').picture.phase);
    await page.click('#pause button');
    await page.click('#settings summary');
    say('with less motion the picture\'s place in the bar stands still while the music plays', phase1 === phase2, { phase1, phase2 });

    // --- layout, targets and the keyboard -----------------------------------------------------------------------
    const sizes = [];
    for (const [w, hh] of SIZES) {
      await sizeTo(page, w, hh);
      const l = await layoutNow(page);
      const t = await smallTargets(page, 'dj-recorder, dj-visuals');
      sizes.push({ size: `${w}x${hh}`, form: l.form, sideways: l.sw - l.cw, height: l.sh, small: t.small.length, past: l.keys.out.filter((k) => /^(recorder|visuals):/.test(k)) });
    }
    await sizeTo(page, 1280, 800);
    say('at every size with analysed tracks on the decks: no sideways scroll, no target of the recorder or the visuals under the least, nothing past their frames', sizes.every((s) => s.sideways <= 0 && s.small === 0 && s.past.length === 0), sizes);
    say('the page\'s height at 3440 by 1080 (long form, level 6 with the watchers), reported', true, `${sizes.find((s) => s.size === '3440x1080')?.height} px`);
    const stops = await keyboardWalk(page, 260);
    const ours = stops.filter((s) => /^(recorder|visuals)\|/.test(s.id));
    const need = ['recorder|dj-button|record', 'recorder|dj-button|marker', 'recorder|dj-choice|format', 'recorder|list key', 'visuals|dj-choice|preset', 'visuals|dj-knob|strength', 'visuals|dj-choice|source', 'visuals|dj-button|full', 'visuals|dj-button|second'];
    const reached = need.filter((n) => ours.some((s) => s.id.startsWith(n)));
    say('the keyboard walk reaches every control of the recorder and the visuals, each with its focus ring', reached.length === need.length && ours.every((s) => s.ring), { reached, missing: need.filter((n) => !reached.includes(n)), noRing: ours.filter((s) => !s.ring).map((s) => s.id) });

    // --- a take while the page reloads is mended; the list is kept; Delete asks twice -------------------------------
    const before = await page.evaluate(() => window.patchdeck.recorder.list.length);
    // the list is read from the takes' sidecars: this one's reaches the worker late, so a list read too soon would not have it
    await page.evaluate(() => {
      const w = window.patchdeck.recorder.worker;
      const send = w.postMessage.bind(w);
      w.postMessage = (m, ...more) => (m.type === 'meta' ? setTimeout(send, 300, m, ...more) : send(m, ...more));
    });
    const cut = await startTake('f32');
    const rowSays = (/** @type {string} */ n) => [...document.querySelectorAll('dj-recorder .rc-takes li')].find((li) => li.querySelector('.rc-name').textContent === n)?.querySelector('.rc-len').textContent ?? '';
    await until(page, rowSays, cut.name, 5000).catch(() => {});
    const live = await page.evaluate(rowSays, cut.name);
    say('the take being recorded is in the list of takes and its row says so, also when its sidecar is written late', / · recording$/.test(live), live || 'not in the list after 5 s');
    await at(12);
    await page.reload();
    await ready(page);
    await page.evaluate(([s]) => window.patchdeck.useSetup(s, 6), [watched(6)]);
    await until(page, (n) => window.patchdeck.recorder.list.some((t) => t.name === n && t.state === 'recovered'), cut.name, 15000).catch(() => {});
    const mended = await page.evaluate(async (n) => {
      const r = window.patchdeck.recorder;
      const t = r.list.find((x) => x.name === n);
      const file = t && (await (await (await r.folder()).getFileHandle(t.file)).getFile());
      return { state: t?.state, size: file?.size, head: file ? Array.from(new Uint8Array(await file.slice(0, 58).arrayBuffer())) : [], count: r.list.length };
    }, cut.name);
    const mh = readHeader(Uint8Array.from(mended.head));
    say('a take whose page reloaded while it recorded is mended at the next visit: its header matches its size, whole frames', mended.state === 'recovered' && mh && mh.riff === mended.size - 8 && mh.data === mended.size - headerBytes('f32') && mh.frames >= 10 * sr && mh.data % frameBytes('f32') === 0, { ...mended, head: undefined, frames: mh?.frames });
    say('after a reload the list of takes is kept', mended.count === before + 1, { before, after: mended.count });
    // Delete by the keys: Enter held down (its keydown repeats) asks once and deletes nothing; then Enter again on the
    // key that now asks deletes; the focus goes on to the next take
    const victim = await page.evaluate(() => window.patchdeck.recorder.list.at(-2).name);
    const listed = () => page.evaluate(() => window.patchdeck.recorder.list.length);
    const held = { before: await listed() };
    await page.locator(`dj-recorder button[data-act="delete"][data-take="${victim}"]`).focus();
    const asked = Date.now(); // the first press asks, and its ask runs out 4 s later
    for (let n = 0; n < 30; n += 1) {
      await page.keyboard.down('Enter');
      await sleep(33); // the time between two repeats of a held key
    }
    await page.keyboard.up('Enter');
    await sleep(300); // a window: no take may go in it
    held.after = await listed();
    say('Enter held on the Delete key of a take (30 repeats) only asks: no take is deleted (a held key acts once; a confirmation needs a fresh press)', held.after === held.before, held);
    // Marker pressed while nothing records: the reason stays in the module's line (drawn every frame) for seconds
    await page.evaluate(() => document.querySelector('dj-recorder dj-button[name="marker"] button').click());
    await sleep(2000); // the window the reason must outlast
    const reason = await page.locator('dj-recorder [name="say"]').textContent();
    say('Marker pressed while nothing records: its reason is still in the line of the module 2 s later (not wiped by the next frame)', /press Record first/.test(reason), reason);
    const once = await page.evaluate((n) => ({ listed: window.patchdeck.recorder.list.some((t) => t.name === n), says: document.querySelector(`dj-recorder button[data-act="delete"][data-take="${n}"]`)?.textContent, focus: document.activeElement?.dataset?.take === n }), victim);
    await page.keyboard.press('Enter');
    await until(page, (n) => !window.patchdeck.recorder.list.some((t) => t.name === n), victim, 5000).catch(() => {});
    const twice = await page.evaluate(async (n) => {
      const a = document.activeElement;
      const r = window.patchdeck.recorder;
      return { listed: r.list.some((t) => t.name === n), file: await (await r.folder()).getFileHandle(`${n}.json`).then(() => true, () => false), focus: a?.closest('dj-recorder') ? `${a.dataset.act ?? a.className} ${a.dataset.take ?? ''}`.trim() : a?.localName ?? null, next: r.list.at(-1)?.name };
    }, victim);
    say('Delete asks for a second press (the keys: Enter twice), then the take and its sidecar are gone, and the focus goes on to the next take\'s Delete key', once.listed && once.focus && /Sure/.test(once.says ?? '') && !twice.listed && !twice.file && twice.focus === `delete ${twice.next}`, { once, twice });
    // the answered ask's time-out (4 s after the first press) draws nothing again: the focus stays on the next Delete key
    const focusNow = () => page.evaluate(() => { const a = document.activeElement; return a?.closest('dj-recorder') ? `${a.dataset.act ?? a.className} ${a.dataset.take ?? ''}`.trim() : a?.localName ?? null; });
    await sleep(Math.max(0, asked + 4600 - Date.now()));
    const later = await focusNow();
    say('after a confirmed Delete the focus stays on the next take\'s Delete key past the moment the first press\'s ask would have run out (4.6 s after it)', later === `delete ${twice.next}`, { focus: later, at: `${((Date.now() - asked) / 1000).toFixed(1)} s` });
    // an ask left unanswered runs out after 4 s: the key says Delete again, and keeps the focus (the list drawn again)
    await page.keyboard.press('Enter');
    const deleteKey = (n) => page.evaluate((x) => document.querySelector(`dj-recorder button[data-act="delete"][data-take="${x}"]`)?.textContent, n);
    const asking = await deleteKey(twice.next);
    await sleep(4500); // the ask runs out 4 s after its press
    const ranOut = { asking, says: await deleteKey(twice.next), focus: await focusNow(), listed: await page.evaluate((n) => window.patchdeck.recorder.list.some((t) => t.name === n), twice.next) };
    say('an ask of Delete left unanswered runs out after 4 s: the key says Delete again, the take stays, and the focus stays on the key', /Sure/.test(ranOut.asking ?? '') && ranOut.says === 'Delete' && ranOut.listed && ranOut.focus === `delete ${twice.next}`, ranOut);
  } catch (err) {
    say('the recorder and visuals run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  say('no script errors (recorder and visuals)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
  if (name === 'chromium') await recvisFinger(name, browser, h, say);
  await browser.close();
}

/**
 * A finger (touch input, Chromium) on the tall form: Record, Marker, the picture's choice, Strength and Full screen.
 * @param {string} name
 * @param {any} browser
 * @param {any} h
 * @param {(what: string, ok: any, detail?: any) => void} say
 */
async function recvisFinger(name, browser, h, say) {
  const { ready, until, sleep, layoutStill, fingerDrag, pointOn, URL_ } = h;
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // a tap while the page still moves (a scroll just made, a drag's fling) only stops it: let the page rest first
  const tap = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    await sleep(400); // the time a fling takes to end
    const p = await pointOn(locator);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await page.goto(URL_);
    await ready(page);
    await page.evaluate(([s]) => window.patchdeck.useSetup(s, 6), [watched(6)]);
    await tap(page.locator('dj-recorder dj-button[name="record"] button'));
    await until(page, () => !!window.patchdeck.recorder.take, null, 20000);
    await sleep(1500); // real time: the take runs before its marker
    await tap(page.locator('dj-recorder dj-button[name="marker"] button'));
    const marked = await page.evaluate(() => window.patchdeck.recorder.markers.length);
    await tap(page.locator('dj-recorder dj-button[name="record"] button'));
    await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping && window.patchdeck.recorder.list.every((t) => t.state !== 'recording'), null, 20000);
    await layoutStill(page); // the list of takes has its new row: nothing moves under the next tap
    say('a finger: Record starts a take (and the sound), Marker places one, Record ends it', marked === 1, { marked });
    await tap(page.getByRole('radio', { name: 'Field', exact: true }));
    const s0 = await page.evaluate(() => window.patchdeck.rig.get('visuals').controls.strength);
    const strength = page.locator('dj-visuals dj-knob[name="strength"] .dj-c-body');
    await strength.scrollIntoViewIfNeeded();
    await sleep(400); // the time a fling takes to end
    await fingerDrag(cdp, await pointOn(strength), -80);
    const s1 = await page.evaluate(() => window.patchdeck.rig.get('visuals').controls.strength);
    say('a finger: the picture\'s choice by a tap, Strength by a drag', (await page.evaluate(() => window.patchdeck.rig.get('visuals').controls.preset)) === 'field' && s1 < s0, { preset: await page.evaluate(() => window.patchdeck.rig.get('visuals').controls.preset), strength: [s0, s1] });
    // The automated drag lifts at full speed, so the browser goes on with a fling, and the next touch only stops it
    // (as on a phone: the first tap stops what moves): a touch on the picture, which does nothing, comes first.
    await tap(page.locator('dj-visuals pd-picture'));
    await tap(page.locator('dj-visuals dj-button[name="full"] button'));
    const full = await until(page, () => !!document.fullscreenElement, null, 5000).then(() => true, () => false);
    const said = await page.locator('dj-visuals [name="say"]').textContent();
    await page.evaluate(() => document.exitFullscreen?.().catch(() => {}));
    say('a finger: Full screen', full, said);
  } catch (err) {
    say('the finger run of the recorder and the visuals finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('no script errors (recorder and visuals, finger)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}
