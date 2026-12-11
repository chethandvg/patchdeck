// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The packed app (dist/, `npm run build` first) in real browser engines with Playwright, served on
// port 8892 by scripts/serve.mjs with "Cache-Control: max-age=600", as GitHub Pages sends. In
// Chromium and Firefox (muted): add tracks (file picker, folder, drop, the sound of a video, the
// owner's Genesis render), start the sound, load, play, set the level, move the place, Cue (the
// exact place), change to level 2, crossfade, the curve, the limiter, a power switch, unload; every
// continuous control by keys, a drag, the wheel and a double click (what the engine heard on the
// way); a too large, a too long (by its header) and a broken file get a plain message; the four
// body colours, kept after a reload; no light flashes with fast music; reload and the list comes
// back; remove one, several and all (a track removed from a kept folder stays removed; folders told
// apart by the browser, not by name; a file that left its folder is picked again), and the files
// are untouched; pictures at 320, 390, 601, 768, 834 and 1280 px and on the long and tall forms, with no sideways
// scroll and no target under 44 px (56 px on the long and tall forms) and the master Level's
// numbers apart; a keyboard walk; reduced motion; the offline load after a first visit; a new
// version arriving while pages are open; no script errors. In Chromium also a finger (touch input)
// on the tall form. Level 3, the channel strip (part "strip"): the engine's blocks follow it, the
// EQ's knobs and cuts, the filter, Edge, the channel's Gain and Level by keys, a drag, the wheel and
// a double click (what the engine heard), the meter's number from the engine, levels 2 and 3 back
// and forth while a track plays, pictures at every size, the keyboard walk; in Chromium also a
// finger on the tall form. WebKit on Windows has no audio, so there only the page, its pictures, its
// targets and its message are checked. Tracks are analysed in a worker as they are added (tempo, beat
// grid, key): the level 1 checks wait for the test track's analysis, so its place goes by beats.
// Level 4, Match ("waves", Chromium and Firefox), on level 2's modules with form-4 decks: tracks are
// analysed in the worker while the page keeps drawing (its longest pause measured), a track loaded
// before its analysis takes its grid where it is (a nudge held meanwhile keeps its key and the focus),
// one whose analysis then fails, or that leaves the list while it is analysed, gets the engine's waveform,
// tempo ("as analysed") and key are shown, Sync brings two tracks of known tempo to one tempo with their
// beats together (measured against their true beats; also load, Sync, then Play from the track's
// start), a nudge by pointer, by keys and by two quick taps comes back to the exact speed, a hand on
// the Tempo fader ends Sync, a chosen tempo reading gives the deck its grid and is kept, the close-up
// waveform follows the sound's own clock for 60 s without drifting, no light (the waveform's stripes
// included) flashes, pictures at every size, and a reload uses the kept analyses.
// Results: tests/results/browser.json; pictures: _shots/.
// Usage: npm run build && node tests/browser/run.mjs [chromium] [firefox] [webkit] [audio] [finger] [update] [strip] [waves] [page]
// (no browser named: all three; no part named: every part)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { gainOf } from '@chethandvg/design-system/core.js';
import { LIGHT_FLOOR_DB } from '../../src/levels.js';
import { NUDGE, NUDGE_TAP_MS } from '../../src/rig.js';
import { serve } from '../../scripts/serve.mjs';
import { MATCH, beatTrack, trueOffsetMs } from '../beat-track.mjs';
import { judge, lightsOver } from './lights.mjs';

const here = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const PORT = 8892;
const URL_ = `http://127.0.0.1:${PORT}/`;
const FILES = here('tests/results/files');
const SHOTS = here('_shots');
const GENESIS = 'D:/Projects/Bussiness Projects/beginning of life/code/output/genesis-rust-v0.1.0/genesis.wav';
// the phone, laptop, long and tall forms; 601, 768 and 834 px are narrow laptops (portrait tablets), where two
// decks beside the mixer would leave each deck a thin column (forms.js stacks them), and 2560 by 1000 and
// 3000 by 1010 are long boxes too small for the long row with the channel strips (forms.js, LONG_STRIPS)
const SIZES = [[320, 700], [390, 844], [601, 900], [768, 1024], [834, 1112], [1280, 800], [2560, 1000], [3000, 1010], [3440, 1080], [1080, 1920]];
const PARTS = ['audio', 'finger', 'update', 'strip', 'waves', 'page'];
/** The longest the page may stop between two frames while tracks are analysed, in ms (measured: see the waves run's figures). */
const MOST_PAUSE_MS = 250;
const only = process.argv.slice(2);
const parts = only.filter((a) => PARTS.includes(a));
const browsers = only.filter((a) => !PARTS.includes(a));
const results = [];

function check(browser, name, ok, detail = '') {
  results.push({ browser, check: name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${browser}: ${name}${detail ? ` (${detail})` : ''}`);
}

// --- the test files -----------------------------------------------------------------------------
/** A 16-bit stereo WAV of `seconds`, each sample v(t). */
function wavOf(seconds, v, sr = 44100) {
  const n = Math.round(seconds * sr);
  const data = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-32768, Math.min(32767, Math.round(v(i / sr) * 32767)));
    data.writeInt16LE(s, i * 4);
    data.writeInt16LE(s, i * 4 + 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(sr, 24);
  head.writeUInt32LE(sr * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

/** A low pulse, a mid tone and high ticks, so that every band sounds. */
const wav = (seconds, { mid = 1000, seed = 0 } = {}) =>
  wavOf(seconds, (t) => 0.35 * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-(t % 0.5) * 8) + 0.15 * Math.sin(2 * Math.PI * (mid + seed) * t) + 0.08 * Math.sin(2 * Math.PI * 7000 * t) * Math.exp(-((t + 0.25) % 0.5) * 30));
/** Fast music for the flashing test: `rate` kicks a second (55 Hz, with a mid knock) and hats twice as often. */
const beats = (seconds, rate) =>
  wavOf(seconds, (t) => {
    const k = t % (1 / rate);
    return 0.7 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-k * 14) + 0.25 * Math.sin(2 * Math.PI * 900 * t) * Math.exp(-k * 20) + 0.12 * Math.sin(2 * Math.PI * 7500 * t) * Math.exp(-((t + 1 / rate / 4) % (1 / rate / 2)) * 60);
  });
const RATES = [4, 8];

function makeFiles() {
  mkdirSync(`${FILES}/folder`, { recursive: true });
  writeFileSync(`${FILES}/test-track.wav`, wav(20));
  for (const rate of RATES) writeFileSync(`${FILES}/beats-${rate}.wav`, beats(12, rate));
  writeFileSync(`${FILES}/kept-one.wav`, wav(8, { mid: 1200 }));
  writeFileSync(`${FILES}/folder/folder-a.wav`, wav(4, { mid: 500 }));
  writeFileSync(`${FILES}/folder/folder-b.wav`, wav(5, { mid: 1500 }));
  for (const m of MATCH) writeFileSync(`${FILES}/${m.name}`, wavOf(70, beatTrack(m.bpm, { first: m.first })));
  writeFileSync(`${FILES}/broken.mp3`, Buffer.from(Array.from({ length: 20000 }, (_, i) => (i * 7919) % 251)));
  writeFileSync(`${FILES}/notes.txt`, 'not music\n');
  // the sound of a video: 6 s of black picture (H.264) with the test track's sound (AAC), made by ffmpeg
  if (!existsSync(`${FILES}/clip.mp4`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=10:d=6', '-i', `${FILES}/test-track.wav`, '-t', '6', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '96k', '-shortest', `${FILES}/clip.mp4`]);
  }
  // Apple Lossless in .m4a (the browsers' decoders refuse it; the kit's reader reads it), 7 s, and
  // Dolby Digital Plus (E-AC-3) in .m4a, which no tested browser reads, 4 s: both made by ffmpeg
  if (!existsSync(`${FILES}/alac-track.m4a`)) {
    writeFileSync(`${FILES}/alac-source.wav`, wav(7, { mid: 800 }));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/alac-source.wav`, '-c:a', 'alac', `${FILES}/alac-track.m4a`]);
    rmSync(`${FILES}/alac-source.wav`);
  }
  if (!existsSync(`${FILES}/song-eac3.m4a`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, '-t', '4', '-c:a', 'eac3', '-f', 'mp4', `${FILES}/song-eac3.m4a`]);
  }
  // an MP3 cut after 300 bytes: a format every tested browser plays, in a file none of them decodes
  if (!existsSync(`${FILES}/cut.mp3`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, '-t', '2', '-c:a', 'libmp3lame', `${FILES}/whole.mp3`]);
    writeFileSync(`${FILES}/cut.mp3`, readFileSync(`${FILES}/whole.mp3`).subarray(0, 300));
    rmSync(`${FILES}/whole.mp3`);
  }
  // Apple Lossless at 96 kHz in stereo, 4 s (a deck keeps it at 96 kHz: twice the room of 48 kHz),
  // and in mono at 48 kHz, 7 s (a deck holds twice as long of mono): both made by ffmpeg
  for (const [file, args] of [['alac-96k.m4a', ['-t', '4', '-ar', '96000']], ['alac-mono.m4a', ['-t', '7', '-ar', '48000', '-ac', '1']]]) {
    if (!existsSync(`${FILES}/${file}`)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, ...args, '-c:a', 'alac', `${FILES}/${file}`]);
  }
}

const state = (path) => {
  const s = statSync(path);
  return { size: s.size, mtimeMs: s.mtimeMs, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
};

// --- helpers in the page ------------------------------------------------------------------------
const ready = (page) => page.waitForFunction(() => window.patchdeck?.ready, null, { timeout: 20000 });
const until = (page, fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms });
const rowOf = (page, name) => page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: name }) });
const msg = (page) => page.locator('pd-tracks [name="msg"]').textContent();
/** Waits until the list's message matches `re`, and gives it. */
const told = async (page, re) => (await until(page, (src) => new RegExp(src).test(document.querySelector('pd-tracks [name="msg"]').textContent), re.source), msg(page));
const names = (page) => page.$$eval('pd-tracks li .pd-tr-name', (els) => els.map((e) => e.textContent));
const control = (page, id, name) => page.evaluate(([i, n]) => window.patchdeck.rig.get(i)?.controls[n], [id, name]);
const engineValue = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get(i).blocks[kk], n); }, [id, k, name]);
/** The readings of several modules' last blocks, from one message of the engine. */
const readingsOf = (page, ids) => page.evaluate((list) => { const s = window.patchdeck.sound; return list.map((i) => s.engine.reading(s.made.get(i).blocks.at(-1))); }, ids);
const reading = (page, id, k = -1) => page.evaluate(([i, kk]) => { const s = window.patchdeck.sound; const b = s.made.get(i).blocks; return s.engine.reading(b.at(kk)); }, [id, k]);
/** A deck as the page has it: its place in beats and in seconds of the track, its tempo, its beat grid, its cue point (beats and seconds). */
const deckOf = (page, id) => page.evaluate((i) => { const d = window.patchdeck.rig.get(i)?.deck; return d && { title: d.track.title, loaded: d.track.loaded, seconds: d.track.seconds, beat: d.beat, time: d.time, bpm: d.bpm, grid: d.grid, analysed: d.track.analysed, cue: d.cue, cueTime: d.track.t0 + (d.cue * 60) / d.track.bpm, playing: d.playing }; }, id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The fingerprint of the track of the list called `name`. */
const idOf = (page, name) => page.evaluate((n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n)?.id, name);
/** Waits until the track called `name` is in the list and its analysis has finished (made, or failed); gives its state. */
const analysed = async (page, name, ms = 120000) => {
  await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), name);
  const id = await idOf(page, name);
  try {
    await until(page, (i) => ['done', 'failed'].includes(window.patchdeck.analyses.state(i)), id, ms);
  } catch {
    // say where it stood, so a stall can be told from a slow machine
    const where = await page.evaluate((i) => { const a = window.patchdeck.analyses; return { state: a.state(i), progress: a.progress.get(i), problem: String(a.problem ?? ''), runs: a.runs, worker: !!a.worker, sound: !!window.patchdeck.sound }; }, id);
    throw new Error(`the analysis of ${name} did not finish in ${ms / 1000} s: ${JSON.stringify(where)}`);
  }
  return page.evaluate((i) => window.patchdeck.analyses.state(i), id);
};

/** A mouse drag by (dx, dy) from a place on the element (`at`: 0 to 1 across it, the middle by default), scrolled into view. */
async function drag(page, locator, dx, dy = 0, at = 0.5) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const x = box.x + box.width * at;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

/** The middle of an element (or a place across it, `at` from 0 to 1), scrolled into view. */
async function pointOn(locator, at = 0.5) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  return { x: box.x + box.width * at, y: box.y + box.height / 2 };
}

/** One notch of the wheel (up, or down), after the pointer has rested on the element (the kit waits about a third of a second). */
async function wheelOn(page, locator, up = true) {
  const p = await pointOn(locator);
  await page.mouse.move(p.x, p.y);
  await sleep(450);
  await page.mouse.wheel(0, up ? -100 : 100);
  await sleep(100);
}

/** A finger's drag through the DevTools protocol (Chromium): real touch input, the browser's own pointer events and capture. Taps use page.touchscreen. */
async function fingerDrag(cdp, { x, y }, dx, dy = 0, steps = 12) {
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, id: 1 })) });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) await send('touchMove', [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }]);
  await send('touchEnd', []);
}

/** From now on, every message the page sends to the engine (block, control, value). */
const record = (page) => page.evaluate(() => {
  const s = window.patchdeck.sound;
  if (!s.testSent) {
    const commit = s.blocks.commit.bind(s.blocks);
    s.blocks.commit = (batch) => (batch.forEach((m) => s.testSent.push([m.block, m.control, m.value])), commit(batch));
  }
  s.testSent = [];
});
/** The values sent to `name` of block k of module `id` since record(). */
const sentTo = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; const b = s.made.get(i).blocks.at(kk); return s.testSent.filter((m) => m[0] === b && m[1] === n).map((m) => m[2]); }, [id, k, name]);

/**
 * A double click near one end of a continuous control that goes back to its default: what the engine
 * heard (DESIGN.md section 2: the sound must not pass through the tapped value on its way to the
 * default). Then a single click there: the engine hears it once no second click can come.
 */
async function doubleClickHeard(page, locator, [id, controlName], [k, name], at) {
  const p = await pointOn(locator, at);
  await record(page);
  await page.mouse.dblclick(p.x, p.y);
  await sleep(500);
  const double = await sentTo(page, id, k, name);
  const home = await control(page, id, controlName);
  await record(page);
  await page.mouse.click(p.x, p.y);
  const early = await sentTo(page, id, k, name);
  await sleep(500);
  return { double, home, early, single: await sentTo(page, id, k, name) };
}

/**
 * The numbers of a control's scale that show, as boxes on the page. They are drawn by CSS (::after),
 * so each box is found from its mark and the width of its text in its own font: under the mark on a
 * flat run, to its left on an upright one. Gives the pairs less than 4 px apart (about a space), and
 * the smallest gap.
 */
const crowdedNumbers = (page, sel) => page.evaluate((s) => {
  const probe = document.body.appendChild(document.createElement('span'));
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;line-height:1';
  const boxes = [...document.querySelectorAll(`${s} .dj-ticks i[data-n]`)].flatMap((i) => {
    const after = getComputedStyle(i, '::after');
    if (Number(after.opacity) < 0.5 || after.content === 'none') return [];
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'fontStyle']) probe.style[k] = after[k];
    probe.textContent = i.dataset.n;
    const { width: w, height: h } = probe.getBoundingClientRect();
    const m = i.getBoundingClientRect();
    const [cx, cy] = [m.left + m.width / 2, m.top + m.height / 2];
    return [i.closest('[data-flat]') ? { n: i.dataset.n, l: cx - w / 2, r: cx + w / 2, t: m.bottom + 5, b: m.bottom + 5 + h } : { n: i.dataset.n, l: m.left - 6 - w, r: m.left - 6, t: cy - h / 2, b: cy + h / 2 }];
  });
  probe.remove();
  const close = [];
  let least = Infinity;
  boxes.forEach((p, k) => boxes.slice(k + 1).forEach((q) => {
    const gap = Math.max(q.l - p.r, p.l - q.r, q.t - p.b, p.t - q.b);
    least = Math.min(least, gap);
    if (gap < 4) close.push(`${p.n} and ${q.n} (${gap.toFixed(1)} px)`);
  }));
  return { shown: boxes.map((b) => b.n), close, least };
}, sel);

/** Every target under the size the form asks for (44 px, 56 px where whole hands work it): keys, the continuous controls, the settings summary, the list's boxes (their labels are their targets). */
const smallTargets = (page) => page.evaluate(() => {
  const min = document.documentElement.hasAttribute('data-dj-touch') ? 56 : 44;
  const small = [];
  let n = 0;
  for (const el of document.querySelectorAll('button:not(.dj-native), dj-knob, dj-fader, dj-place, summary, input[type=checkbox]')) {
    const target = el.matches('input') ? (el.closest('label') ?? el) : el;
    if (!target.getClientRects().length || target.closest('[hidden], [inert]')) continue;
    n += 1;
    const r = target.getBoundingClientRect();
    if (Math.min(r.width, r.height) < min - 0.5) small.push(`${el.getAttribute('aria-label') ?? target.localName}: ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { min, n, small };
});

/**
 * Plays `rate` events a second on both decks, so that every cable carries it, and checks the flashing
 * limits (lights.mjs): no light longer than 80 px moves its luminance by 0.1 or more, and the lights
 * that flash more than three times a second cover less than a quarter of a 10 degree field.
 */
async function flashCheck(page, name, rate, where) {
  await analysed(page, `beats-${rate}.wav`); // its analysis rebuilds the decks: it comes before the measurement
  for (const deck of ['deck:A', 'deck:B']) {
    if ((await deckOf(page, deck)).title !== `beats-${rate}`) {
      await rowOf(page, `beats-${rate}.wav`).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => window.patchdeck.rig.get(d).deck.track.title === t && window.patchdeck.rig.get(d).deck.track.loaded, [deck, `beats-${rate}`]);
    }
    if (!(await deckOf(page, deck)).playing) await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
  }
  // both from the start, so the 12 s tracks cannot end while the lights are read
  await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
  await sleep(1500); // the lights settle
  const m = await lightsOver(page, 3);
  const { ok, detail } = judge(m);
  check(name, `no flashing with ${rate} events a second (${where})`, ok, detail);
  return m;
}

/** Every Tab stop from the top: what it is, whether it shows its focus ring, and which module or part it is in. */
async function keyboardWalk(page, most = 90) {
  await page.evaluate(() => {
    // start from the top of the page in every browser: a stop that is there for a moment only
    const mark = Object.assign(document.createElement('span'), { tabIndex: 0 });
    document.body.prepend(mark);
    mark.focus();
    mark.remove();
  });
  const stops = [];
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const range = el.classList.contains('dj-native') ? el.closest('dj-knob, dj-fader, dj-place, dj-ring') : null;
      const power = el.classList.contains('dj-power');
      const kit = range ?? el.closest('dj-choice, dj-grid, dj-button');
      const own = getComputedStyle(el).outlineStyle !== 'none';
      const ring = range ? range.hasAttribute('data-focus') : el.matches(':focus-visible') && (own || (kit && getComputedStyle(el.querySelector(':scope > .dj-cap') ?? el, power ? null : '::after').outlineStyle !== 'none'));
      // a control laid out by its parts (display: contents, as the deck's Tempo fader) is seen by its body, where its ring is drawn
      const r = (range && !range.getClientRects().length ? range.querySelector(':scope > .dj-c-body') : range ?? el).getBoundingClientRect();
      const kind = power ? 'power switch' : el.matches('input[type=checkbox]') ? 'checkbox' : el.localName === 'summary' ? 'summary' : el.classList.contains('pd-key') ? 'list key' : (kit ?? el).localName;
      const where = el.closest('[module]')?.getAttribute('module') ?? (el.closest('pd-tracks') ? 'tracks' : el.closest('.pd-top') ? 'header' : '?');
      const named = (range ?? kit)?.getAttribute('name') ?? ''; // a module's controls are told apart by their names
      return { kind, where, ring: !!ring, shown: r.width > 0 && r.height > 0 && !el.closest('[inert]'), id: `${where}|${kind}|${named}|${range?.getAttribute('label') ?? el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24)}` };
    });
    if (!stop) continue;
    if (stops.some((s) => s.id === stop.id)) break; // round once
    stops.push(stop);
  }
  return stops;
}

// --- one browser ----------------------------------------------------------------------------------
async function audioRun(name, type, launch) {
  const before = Object.fromEntries([`${FILES}/test-track.wav`, `${FILES}/clip.mp4`, `${FILES}/alac-track.m4a`, `${FILES}/alac-96k.m4a`, `${FILES}/alac-mono.m4a`, `${FILES}/song-eac3.m4a`, `${FILES}/cut.mp3`, `${FILES}/broken.mp3`, `${FILES}/notes.txt`, `${FILES}/folder/folder-a.wav`, `${FILES}/folder/folder-b.wav`, ...RATES.map((r) => `${FILES}/beats-${r}.wav`), GENESIS].map((p) => [p, state(p)]));
  const browser = await type.launch(launch);
  check(name, 'browser', true, `${name} ${browser.version()}, Playwright, muted`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  const chromiumLike = name === 'chromium';
  try {
    await page.goto(URL_);
    await ready(page);
    check(name, 'the page loads, with level 1 and an empty list', (await page.locator('dj-deck[module="deck:A"]').isVisible()) && (await page.locator('pd-tracks li').count()) === 0);

    // --- add: the file picker, a folder, a drop ---
    const picked = [`${FILES}/test-track.wav`, `${FILES}/clip.mp4`, `${FILES}/alac-track.m4a`, `${FILES}/alac-96k.m4a`, `${FILES}/alac-mono.m4a`, `${FILES}/song-eac3.m4a`, `${FILES}/cut.mp3`, `${FILES}/broken.mp3`, `${FILES}/notes.txt`, GENESIS];
    if (chromiumLike) {
      // The browser's own pickers cannot be driven by automation: the input behind them takes the
      // files, and pickers that answer with real kept handles (from the browser's private file store) stand in.
      await page.setInputFiles('pd-tracks input[name="pick"]', picked);
      await until(page, () => window.patchdeck.tracks.list.size >= 4);
      const b64 = (p) => readFileSync(p).toString('base64');
      await page.evaluate(async ([one, a, b]) => {
        const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        const root = await navigator.storage.getDirectory();
        const put = async (dir, n, s) => {
          const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
          await w.write(bytes(s));
          await w.close();
        };
        await put(root, 'kept-one.wav', one);
        const dir = await root.getDirectoryHandle('Music test', { create: true });
        await put(dir, 'folder-a.wav', a);
        await put(dir, 'folder-b.wav', b);
        window.showOpenFilePicker = async () => [await root.getFileHandle('kept-one.wav')];
        window.showDirectoryPicker = async () => dir;
      }, [b64(`${FILES}/kept-one.wav`), b64(`${FILES}/folder/folder-a.wav`), b64(`${FILES}/folder/folder-b.wav`)]);
      await page.click('pd-tracks dj-button[name="files"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'kept-one.wav'));
      await page.click('pd-tracks dj-button[name="folder"] button');
    } else {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('pd-tracks dj-button[name="files"] button')]);
      await chooser.setFiles(picked);
      await until(page, () => window.patchdeck.tracks.list.size >= 4);
      const [dirChooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('pd-tracks dj-button[name="folder"] button')]);
      await dirChooser.setFiles(`${FILES}/folder`).catch(() => dirChooser.setFiles([`${FILES}/folder/folder-a.wav`, `${FILES}/folder/folder-b.wav`]));
    }
    await until(page, () => [...window.patchdeck.tracks.list.values()].filter((e) => e.name.startsWith('folder-')).length === 2);
    check(name, 'a whole folder adds its music', true, chromiumLike ? 'a kept folder handle' : 'a folder through the file input, for this visit');
    const dropped = wav(3, { mid: 700 }).toString('base64');
    await page.evaluate((s) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'dropped.wav', { type: 'audio/wav' }));
      const el = document.querySelector('pd-tracks');
      for (const type of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, dropped);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'dropped.wav'));
    const listed = await names(page);
    const want = ['test-track.wav', 'clip.mp4', 'alac-track.m4a', 'alac-96k.m4a', 'alac-mono.m4a', 'song-eac3.m4a', 'cut.mp3', 'broken.mp3', 'genesis.wav', 'folder-a.wav', 'folder-b.wav', 'dropped.wav', ...(chromiumLike ? ['kept-one.wav'] : [])];
    check(name, 'add by picker, folder and drop; a text file is left out', want.every((n) => listed.includes(n)) && !listed.includes('notes.txt'), listed.join(', '));
    await until(page, () => ['test-track.wav', 'alac-track.m4a', 'alac-96k.m4a', 'alac-mono.m4a'].every((n) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n)?.querySelector('.pd-tr-len').textContent), null, 15000).catch(() => {});
    const lengths = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.querySelector('.pd-tr-len').textContent])));
    check(name, 'lengths from the files\' headers (Apple Lossless from its MP4 header, since a media element gives none)', lengths['test-track.wav'] === '0:20' && lengths['clip.mp4'] === '0:06' && lengths['alac-track.m4a'] === '0:07' && lengths['alac-96k.m4a'] === '0:04' && lengths['alac-mono.m4a'] === '0:07', JSON.stringify(lengths));
    const licences = await page.evaluate(async () => {
      const text = async (/** @type {string} */ p) => (await fetch(p)).text();
      const sw = await text('sw.js');
      return { apache: /Apache License\s+Version 2\.0, January 2004[\s\S]*END OF TERMS AND CONDITIONS/.test(await text('licenses/Apache-2.0.txt')), apple: (await text('licenses/NOTICE-web-audio-kit.txt')).includes('Copyright (c) 2011 Apple Inc. All rights reserved.'), kept: sw.includes('./licenses/Apache-2.0.txt') && sw.includes('./licenses/NOTICE-web-audio-kit.txt') };
    });
    check(name, 'the Apache-2.0 text and the notice with Apple\'s copyright line are served with the app and kept offline', licences.apache && licences.apple && licences.kept, JSON.stringify(licences));
    // Tracks are analysed in the worker as they are added; the test track's is the first. (It pulses twice a
    // second, but the tracker may read a related tempo: the checks below follow the grid it gives.)
    const state0 = await analysed(page, 'test-track.wav');
    const beatRow = await rowOf(page, 'test-track.wav').locator('.pd-tr-beat').textContent();
    check(name, 'tracks are analysed once added: the test track\'s row shows its tempo', state0 === 'done' && /^\d+\.\d BPM/.test(beatRow), `${state0}: "${beatRow}"`);

    // --- start, load, play ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    check(name, 'one Start tap starts the sound', true, await page.evaluate(() => `${window.patchdeck.sound.ctx.sampleRate} Hz, module handed over as ${window.patchdeck.sound.engine.handoff}`));
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    const a0 = await deckOf(page, 'deck:A');
    check(name, 'load a generated test track onto deck A', a0.title === 'test-track' && Math.abs(a0.seconds - 20) < 0.01, `${a0.seconds.toFixed(3)} s`);
    const over = await page.evaluate(() => { const t = window.patchdeck.rig.get('deck:A').deck.track; return { columns: t.columns, perBeat: t.columns / t.beats, grid: t.grid, bpm: t.bpm }; });
    check(name, 'with its beat grid at once: the whole-track bar is drawn from the analysis, 24 columns a beat', over.grid && Math.abs(over.perBeat - 24) < 0.05, JSON.stringify(over));
    const per = 60 / over.bpm; // seconds a beat
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await sleep(700);
    const p1 = (await reading(page, 'deck:A')).position;
    await sleep(500);
    const p2 = (await reading(page, 'deck:A')).position;
    const rate = (p2 - p1) / 0.5 / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    check(name, 'Play: the deck plays (its place moves at its speed)', rate > 0.8 && rate < 1.2, `${rate.toFixed(3)} s of track per second`);
    const lit = await page.evaluate(() => window.patchdeck.rig.get('master').out);
    check(name, 'the engine\'s readings light the master', lit.low > 0.3 && lit.mid > 0.3, `low ${lit.low.toFixed(2)}, mid ${lit.mid.toFixed(2)}, high ${lit.high.toFixed(2)}`);
    const awake = await page.evaluate(() => window.patchdeck.awake.held);
    check(name, 'the screen wake lock while playing (measured, not required)', true, awake ? 'held' : 'not held (refused by this browser or not offered)');

    // --- the level: keys, a drag, both skins ---
    const rmsBefore = await page.evaluate(() => window.patchdeck.rig.get('master').rms);
    await page.focus('dj-master dj-knob[name="level"] input');
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
    const lv = await control(page, 'master', 'level');
    const gain = await engineValue(page, 'master', 0, 'gain');
    await sleep(400);
    const rmsAfter = await page.evaluate(() => window.patchdeck.rig.get('master').rms);
    check(name, 'set the level with the keys: the engine follows and the sound is quieter', lv < 0.5 && Math.abs(gain - gainOf(lv)) < 1e-12 && rmsAfter < rmsBefore, `level ${lv.toFixed(3)}, gain ${gain.toFixed(4)}, RMS ${rmsBefore.toFixed(4)} -> ${rmsAfter.toFixed(4)}`);
    const knob = page.locator('dj-master dj-knob[name="level"] .dj-c-body');
    await drag(page, knob, 70);
    const lv2 = await control(page, 'master', 'level');
    check(name, 'the level, slider skin: a drag to the right raises it', lv2 > lv, `${lv.toFixed(3)} -> ${lv2.toFixed(3)}`);
    await page.click('#settings summary');
    await page.getByRole('radio', { name: 'Knobs' }).click();
    const skin = await page.evaluate(() => document.documentElement.getAttribute('data-dj-controls'));
    await drag(page, knob, 40, -40);
    const lv3 = await control(page, 'master', 'level');
    check(name, 'the level, knob skin (a choice): a drag up and right raises it', skin === 'knobs' && lv3 > lv2, `${lv2.toFixed(3)} -> ${lv3.toFixed(3)}`);
    await wheelOn(page, knob, false);
    const lv4 = await control(page, 'master', 'level');
    check(name, 'the level, knob skin: one notch of the wheel down after the pointer rests is one step, and the engine follows', Math.abs(lv3 - lv4 - 0.025) < 1e-9 &&Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(lv4)) < 1e-12, `${lv3.toFixed(3)} -> ${lv4.toFixed(3)}`);
    await page.getByRole('radio', { name: 'Sliders' }).click();
    await page.focus('dj-master dj-knob[name="level"] input');
    await page.keyboard.press('Delete'); // back to the default, 0 dB
    check(name, 'Delete puts the level back to 0 dB', (await control(page, 'master', 'level')) === 0.5);
    await page.click('#settings summary');
    const levelKey = 'dj-master dj-knob[name="level"] input';
    await wheelOn(page, knob);
    const lv5 = await control(page, 'master', 'level');
    check(name, 'the level, slider skin: one notch of the wheel after the pointer rests is one step, and the engine follows', lv5 === 0.525 && Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(lv5)) < 1e-12, `0.5 -> ${lv5}`);
    await page.focus(levelKey);
    await page.keyboard.press('Delete');
    // A double click near the quiet end goes back to 0 dB, and the engine never hears the quiet place on the way (DESIGN.md 2).
    const lvClick = await doubleClickHeard(page, knob, ['master', 'level'], [0, 'gain'], 0.08);
    check(name, 'a double click on the level: back to 0 dB, and the engine never hears the clicked place', lvClick.home === 0.5 && lvClick.double.every((g) => g === 1) && lvClick.early.length === 0 && lvClick.single.length === 1 && lvClick.single[0] < 0.5, `double click sent ${JSON.stringify(lvClick.double)}; then one click sent ${JSON.stringify(lvClick.early)} at once and ${JSON.stringify(lvClick.single.map((g) => +g.toFixed(4)))} after the double-click window`);
    await page.focus(levelKey);
    await page.keyboard.press('Delete');

    // --- the place in the track (by the beats of its grid) ---
    const bar = page.locator('dj-deck[module="deck:A"] dj-wave[name="over"]');
    const bb = await bar.boundingBox();
    const heardAt = async () => (await reading(page, 'deck:A')).position / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2);
    await sleep(600);
    const placed = await deckOf(page, 'deck:A');
    const middle = await page.evaluate(() => { const t = window.patchdeck.rig.get('deck:A').deck.track; return (t.t0 + t.seconds) / 2; }); // the middle of the bar: from the bar start before the track to its end
    const heard = await heardAt();
    check(name, 'a tap on the whole-track bar moves the place (deck and engine agree)', Math.abs(placed.time - middle) < 1.5 && Math.abs(heard - placed.time) < 0.3, `deck ${placed.time.toFixed(2)} s, engine ${heard.toFixed(2)} s, the middle of the bar ${middle.toFixed(2)} s`);
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const k0 = (await deckOf(page, 'deck:A')).beat;
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await sleep(100);
    const k1 = (await deckOf(page, 'deck:A')).beat;
    const said = await page.getAttribute('dj-deck[module="deck:A"] dj-wave[name="over"] input', 'aria-valuetext');
    check(name, 'the arrow keys move the place a beat each, said in bars and beats', k1 - k0 > 4.5 && k1 - k0 < 6 && /^Bar \d+, beat [1-4] of \d+ bars$/.test(said ?? ''), `${(k1 - k0).toFixed(2)} beats; "${said}"`);
    // The wheel moves the place only while the slider has the focus: a seek is heard.
    const wheelPlace = async () => {
      const [b0, t] = [(await deckOf(page, 'deck:A')).time, Date.now()];
      await wheelOn(page, bar);
      await sleep(200);
      return (await deckOf(page, 'deck:A')).time - b0 - (Date.now() - t) / 1000; // what the wheel added to the music's own run, in seconds
    };
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const focusedJump = await wheelPlace();
    await page.evaluate(() => document.activeElement?.blur());
    const restedJump = await wheelPlace();
    check(name, 'the place: one notch of the wheel is a beat while it has the focus, and nothing when it has not', Math.abs(focusedJump - per) < 0.3 && Math.abs(restedJump) < 0.3, `with the focus ${focusedJump.toFixed(2)} s (a beat is ${per.toFixed(3)} s), without ${restedJump.toFixed(2)} s`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    await page.keyboard.press('Home'); // the 20 s track plays on from its start, through level 2's checks

    // --- Cue: paused away from the cue point, Cue sets the cue point on the nearest beat (the track has
    // a beat grid); while playing, Cue goes back there and waits ---
    const playKey = 'dj-deck[module="deck:A"] dj-button[name="play"] button';
    const cueKey = 'dj-deck[module="deck:A"] dj-button[name="cue"] button';
    await sleep(1300);
    await page.click(playKey); // pause
    await sleep(300);
    const stopped = (await deckOf(page, 'deck:A')).beat;
    await page.click(cueKey);
    await sleep(300);
    const cue0 = await deckOf(page, 'deck:A');
    const cueHeard = await heardAt();
    check(name, 'Cue while paused: the cue point is the beat nearest to where the deck stopped, and the engine is there', cue0.cue === Math.round(stopped) && Math.abs(cueHeard - cue0.cueTime) < 0.001, `paused at beat ${stopped.toFixed(4)}; cue point beat ${cue0.cue} (${cue0.cueTime.toFixed(4)} s); engine ${cueHeard.toFixed(4)} s`);
    await page.click(playKey);
    await sleep(1000);
    await page.click(cueKey); // while playing: back to the cue point, and wait there
    await sleep(400);
    const cued = await deckOf(page, 'deck:A');
    const cuedHeard = await heardAt();
    check(name, 'Cue while playing: back to the cue point, and it waits there', !cued.playing && Math.abs(cued.beat - cue0.cue) < 0.01 && Math.abs(cuedHeard - cue0.cueTime) < 0.05, `deck beat ${cued.beat.toFixed(4)}, engine ${cuedHeard.toFixed(4)} s, cue point ${cue0.cueTime.toFixed(4)} s, playing ${cued.playing}`);
    await page.click(playKey); // plays on, through level 2's checks

    // --- a too large file and a broken one: plain messages ---
    await page.evaluate(() => (window.patchdeck.row.maxFileMB = 0.001));
    await rowOf(page, 'folder-a.wav').locator('button[data-act="load"]').first().click();
    await until(page, () => /more than this device reads at once/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    check(name, 'a file larger than the device\'s limit gets a plain message', true, await msg(page));
    await page.evaluate(() => (window.patchdeck.row.maxFileMB = 1024));
    // a track longer than a deck holds is refused by its header's length, before it is read and decoded
    const minutesWere = await page.evaluate(() => [window.patchdeck.row.trackMinutes, (window.patchdeck.row.trackMinutes = 1)][0]);
    const said0 = Date.now();
    await rowOf(page, 'genesis.wav').locator('button[data-act="load"]').first().click();
    await until(page, () => /longer than a deck holds/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    const tookMs = Date.now() - said0;
    await page.evaluate((m) => (window.patchdeck.row.trackMinutes = m), minutesWere);
    check(name, 'a track longer than a deck holds (by its header) gets a plain message, and the deck keeps its track', (await deckOf(page, 'deck:A')).title === 'test-track', `${await msg(page)} (${tookMs} ms)`);
    await rowOf(page, 'broken.mp3').locator('button[data-act="load"]').first().click();
    await until(page, () => /cannot read the sound/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    check(name, 'a file the browser cannot decode gets a plain message', (await deckOf(page, 'deck:A')).title === 'test-track', await msg(page));
    await rowOf(page, 'song-eac3.m4a').locator('button[data-act="load"]').first().click();
    const named = await told(page, /song-eac3\.m4a” holds/);
    check(name, 'a file the browser cannot read is named: Dolby Digital Plus (E-AC-3) in .m4a', named === '“song-eac3.m4a” holds Dolby Digital Plus (E-AC-3), which this browser cannot read. It was not loaded.' && (await deckOf(page, 'deck:A')).title === 'test-track', named);
    await rowOf(page, 'cut.mp3').locator('button[data-act="load"]').first().click();
    const damaged = await told(page, /cut\.mp3” holds/);
    check(name, 'a damaged file of a format the browser plays (MP3 cut short) is not blamed on the browser', damaged === '“cut.mp3” holds MP3, which this browser plays, but its sound could not be read: the file may be damaged or cut short. It was not loaded.' && (await deckOf(page, 'deck:A')).title === 'test-track', damaged);
    // an Apple Lossless file longer than a deck holds is refused by its MP4 header, before it is read or decoded
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }, { minutesWere: window.patchdeck.row.trackMinutes }) && (window.patchdeck.row.trackMinutes = 0.05));
    await rowOf(page, 'alac-track.m4a').locator('button[data-act="load"]').first().click();
    const longAlac = await told(page, /alac-track\.m4a” is longer than a deck holds/);
    const notDecoded = await page.evaluate(() => window.patchdeck.via === '');
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'an Apple Lossless file longer than a deck holds is refused by its header, never decoded', notDecoded && (await deckOf(page, 'deck:A')).title === 'test-track', `${longAlac} (decoded: ${!notDecoded})`);
    // 96 kHz: 4 s fit a deck of 6 s in minutes, not in samples (a deck keeps it at 96 kHz): our reader
    // refuses it by the deck's room before it asks for memory, and the message names the rate
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }) && (window.patchdeck.row.trackMinutes = 0.1));
    await rowOf(page, 'alac-96k.m4a').locator('button[data-act="load"]').first().click();
    const hires = await told(page, /alac-96k\.m4a” does not fit/);
    const hiresNotDecoded = await page.evaluate(() => window.patchdeck.via === '');
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'a 96 kHz Apple Lossless file that fits a deck in minutes but not in samples is refused before decoding, and the message says why', hiresNotDecoded && /^“alac-96k\.m4a” does not fit a deck on this device: at 96 kHz it takes the room of 0\.\d minutes, more than the 0\.1 minutes a deck holds\. It was not loaded\.$/.test(hires) && (await deckOf(page, 'deck:A')).title === 'test-track', hires);

    // --- pictures of level 1, with a deck playing ---
    mkdirSync(SHOTS, { recursive: true });
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(500);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await page.screenshot({ path: `${SHOTS}/${name}-level1-${w}x${h}.png`, fullPage: m.form !== 'long' });
      check(name, `level 1: no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `level 1: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
      const nums = await crowdedNumbers(page, 'dj-master dj-knob[name="level"]');
      check(name, `level 1: the master Level's numbers stand apart at ${w} by ${h}`, nums.shown.length >= 2 && nums.close.length === 0, nums.close.join('; ') || `shown: ${nums.shown.join(' ')}; the closest ${nums.least.toFixed(1)} px apart`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- level 2: two decks and the crossfader ---
    await page.getByRole('radio', { name: '2 Blend' }).click();
    await until(page, () => window.patchdeck.sound.made.has('cross') && window.patchdeck.sound.made.has('deck:B') && !window.patchdeck.sound.pending);
    const kept = await deckOf(page, 'deck:A');
    check(name, 'level 2: deck A keeps its track and keeps playing', kept.loaded && kept.playing, `${kept.title} at ${kept.beat.toFixed(1)} s`);
    const t0 = Date.now();
    await rowOf(page, 'genesis.wav').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 60000);
    const g = await deckOf(page, 'deck:B');
    check(name, 'load the owner\'s Genesis render onto deck B', g.title === 'genesis', `${g.seconds.toFixed(2)} s of sound, read, sent to the engine and measured for the overview in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    for (const [id, at] of [['deck:A', 0.1], ['deck:B', 0.6]]) { // both decks from a place where they sound (Genesis: 185 s on)
      const box = await page.locator(`dj-deck[module="${id}"] dj-wave[name="over"]`).boundingBox();
      await page.mouse.click(box.x + box.width * at, box.y + box.height / 2);
    }
    if (!(await deckOf(page, 'deck:A')).playing) await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await sleep(500);
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Home');
    await sleep(500);
    // The readings of all blocks come from one moment; the crossfader at an end passes that deck's sound exactly.
    const total = (r) => Math.hypot(r.low, r.mid, r.high);
    const same = (r, s) => Math.abs(total(r) - total(s)) <= 0.03 * total(s);
    const say = (r) => `${total(r).toFixed(4)} (low ${r.low.toFixed(4)}, mid ${r.mid.toFixed(4)}, high ${r.high.toFixed(4)})`;
    let [xr, ar, br] = await readingsOf(page, ['cross', 'deck:A', 'deck:B']);
    check(name, 'the crossfader at A (Home key): only deck A is heard', (await engineValue(page, 'cross', 0, 'x')) === 0 && total(ar) > 1e-4 && same(xr, ar) && !same(xr, br), `cross ${say(xr)}; A ${say(ar)}; B ${say(br)}`);
    await page.keyboard.press('End');
    await sleep(500);
    [xr, ar, br] = await readingsOf(page, ['cross', 'deck:A', 'deck:B']);
    check(name, 'the crossfader at B (End key): only deck B is heard, and deck B is above the light floor', (await engineValue(page, 'cross', 0, 'x')) === 1 && total(br) > 10 ** (LIGHT_FLOOR_DB / 20) && same(xr, br) && !same(xr, ar), `x ${await engineValue(page, 'cross', 0, 'x')}; cross ${say(xr)}; A ${say(ar)}; B ${say(br)}`);
    const run = await page.locator('dj-crossfader dj-fader .dj-c-body').boundingBox();
    await drag(page, page.locator('dj-crossfader dj-fader .dj-c-body'), -(run.width - 4), 0, 0.99); // from the B end to the A end, inside the window
    const xv = await control(page, 'cross', 'value');
    check(name, 'the crossfader, a drag toward A', xv < 0.05 && (await engineValue(page, 'cross', 0, 'x')) === xv, `value ${xv.toFixed(3)}`);
    const xFader = page.locator('dj-crossfader dj-fader .dj-c-body');
    await wheelOn(page, xFader);
    const xw = await control(page, 'cross', 'value');
    check(name, 'the crossfader: one notch of the wheel after the pointer rests is one step, and the engine follows', Math.abs(xw - xv - 0.01) < 1e-9 && (await engineValue(page, 'cross', 0, 'x')) === xw, `${xv.toFixed(3)} -> ${xw.toFixed(3)}`);
    const xClick = await doubleClickHeard(page, xFader, ['cross', 'value'], [0, 'x'], 0.3);
    check(name, 'a double click on the crossfader: back to the middle, and the engine never hears the clicked place', xClick.home === 0.5 && xClick.double.every((x) => x === 0.5) && xClick.double.length === 1 && xClick.early.length === 0 && xClick.single.length === 1 && xClick.single[0] > 0.1 && xClick.single[0] < 0.45,`double click sent ${JSON.stringify(xClick.double)}; then one click sent ${JSON.stringify(xClick.early)} at once and ${JSON.stringify(xClick.single.map((x) => +x.toFixed(3)))} after the double-click window`);
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Home');
    await page.getByRole('radio', { name: 'Sharp' }).click();
    const sharp = await engineValue(page, 'cross', 0, 'curve');
    await page.keyboard.press('ArrowLeft');
    const smooth = await engineValue(page, 'cross', 0, 'curve');
    check(name, 'the curve: a tap on Sharp, an arrow back to Smooth', sharp === 1 && smooth === 0 && (await control(page, 'cross', 'curve')) === 'smooth', `after the tap ${sharp}, after the arrow ${smooth}; focus on ${await page.evaluate(() => document.activeElement?.textContent?.trim())}`);

    // --- the limiter, a power switch, the sound of a video, unload ---
    await page.click('dj-master dj-button[name="limit"] button');
    const off = await engineValue(page, 'master', 1, 'on');
    await page.keyboard.press('Enter');
    const on = await engineValue(page, 'master', 1, 'on');
    check(name, 'the Limiter switch (a tap, then Enter)', off === 0 && on === 1);
    await page.click('dj-deck[module="deck:B"] .dj-power');
    await sleep(300);
    const silentB = await reading(page, 'deck:B');
    const powerOff = await engineValue(page, 'deck:B', 0, 'on');
    await page.click('dj-deck[module="deck:B"] .dj-power');
    check(name, 'a deck\'s power switch: off is silent', powerOff === 0 && silentB.low + silentB.mid + silentB.high < 1e-6, `B low ${silentB.low}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause B
    await rowOf(page, 'clip.mp4').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'clip' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000);
    const v = await deckOf(page, 'deck:B');
    check(name, 'the sound of a video file (MP4: H.264 picture, AAC sound) plays on a deck', Math.abs(v.seconds - 6) < 0.1, `${v.seconds.toFixed(3)} s`);
    // Apple Lossless: the browser's decoder refuses it, the kit's reader reads it (in a worker), and it plays
    await rowOf(page, 'alac-track.m4a').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'alac-track' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000);
    const al = await deckOf(page, 'deck:B');
    const alVia = await page.evaluate(() => window.patchdeck.via);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await sleep(300);
    const b0 = (await reading(page, 'deck:B')).position;
    await sleep(700);
    const b1 = (await reading(page, 'deck:B')).position;
    const alPlaying = (await deckOf(page, 'deck:B')).playing;
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause B
    check(name, 'an Apple Lossless (ALAC) .m4a, which the browser cannot read, loads through the kit\'s reader and plays on a deck', alVia === 'alac reader' && Math.abs(al.seconds - 7) < 0.001 && alPlaying && b1 > b0, `read by the ${alVia}; ${al.seconds.toFixed(3)} s; the place moved ${b0} -> ${b1}`);
    // mono: a deck holds twice as long of it; 7 s of mono at 48 kHz load on a deck of 4.5 s (1.56 times its minutes)
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }, { minutesWere: window.patchdeck.row.trackMinutes }) && (window.patchdeck.row.trackMinutes = 0.075));
    await rowOf(page, 'alac-mono.m4a').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'alac-mono' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000).catch(() => {});
    const mono = await deckOf(page, 'deck:B');
    const monoSaid = await msg(page);
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'a mono Apple Lossless file between 1.1 and 2 times a deck\'s minutes loads (a deck holds twice as long of mono)', mono.title === 'alac-mono' && mono.loaded && Math.abs(mono.seconds - 7) < 0.001 && (await page.evaluate(() => window.patchdeck.via)) === 'alac reader', `${mono.seconds?.toFixed(3)} s; ${monoSaid}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="unload"] button');
    check(name, 'Unload takes the track off the deck', !(await deckOf(page, 'deck:B')).loaded);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    check(name, 'Play on an empty deck says so and does not play', !(await deckOf(page, 'deck:B')).playing);
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.loaded);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');

    // --- pictures, sideways scroll, reduced motion, the keyboard walk ---
    mkdirSync(SHOTS, { recursive: true });
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(700);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form, touch: document.documentElement.hasAttribute('data-dj-touch') }));
      await page.screenshot({ path: `${SHOTS}/${name}-${w}x${h}.png`, fullPage: m.form !== 'long' });
      check(name, `no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw, `${m.sw} / ${m.cw}${m.touch ? ', whole hands' : ''}`);
      if (m.form === 'long') check(name, 'the long form: one row, nothing scrolls', m.sh <= m.ch, `${m.sh} / ${m.ch}`);
      const t = await smallTargets(page);
      check(name, `no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    check(name, 'keyboard walk: every stop shows its focus ring and is on screen', bad.length === 0, bad.length ? bad.join('; ') : `${stops.length} stops`);
    const reached = new Set(stops.map((s) => s.where));
    const kinds = new Set(stops.map((s) => s.kind));
    check(name, 'keyboard walk: every module is reached', ['header', 'deck:A', 'deck:B', 'cross', 'master', 'tracks'].every((w) => reached.has(w)), [...reached].join(', '));
    check(name, 'keyboard walk: every kind of control is reached', ['dj-knob', 'dj-fader', 'dj-place', 'dj-button', 'dj-choice', 'power switch', 'list key', 'checkbox', 'summary'].every((k) => kinds.has(k)), [...kinds].join(', '));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sleep(200);
    const calm = await page.evaluate(() => ({ shown: !document.getElementById('system').hidden, pressed: document.querySelector('#pause').pressed }));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    check(name, 'the system\'s reduced motion is followed (the page says so)', calm.shown, JSON.stringify(calm));

    // --- fast music: no light flashes (DESIGN.md section 2); the four body colours ---
    await page.setInputFiles('pd-tracks input[name="pick"]', RATES.map((r) => `${FILES}/beats-${r}.wav`));
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-8.wav'));
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Delete'); // the middle: both decks are heard
    for (const colour of ['Putty', 'Graphite', 'Clay', 'Olive']) {
      await page.click('#settings summary');
      await page.getByRole('radio', { name: colour }).click();
      await page.click('#settings summary');
      const theme = await page.evaluate(() => document.documentElement.dataset.djTheme);
      check(name, `a tap on the body colour ${colour}`, theme === colour.toLowerCase(), theme);
      if (colour === 'Putty' || colour === 'Olive') for (const rate of RATES) await flashCheck(page, name, rate, `${colour}, 1280 by 800`);
    }
    for (const [w, h] of [[3440, 1080], [1080, 1920]]) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(500);
      await flashCheck(page, name, 4, `Olive, ${w} by ${h}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- reload: the list comes back ---
    const beforeReload = await names(page);
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.tracks.list.size > 0);
    const back = await names(page);
    const statuses = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.dataset.status])));
    check(name, 'reload: the list comes back (names, lengths, fingerprints from IndexedDB)', beforeReload.join() === back.join(), JSON.stringify(statuses));
    const colour = await page.evaluate(() => [document.documentElement.dataset.djTheme, document.getElementById('theme').value]);
    check(name, 'reload: the body colour chosen last (Olive) is kept', colour[0] === 'olive' && colour[1] === 'olive', colour.join(', '));
    await page.click('#settings summary');
    await page.getByRole('radio', { name: 'System' }).click();
    await page.click('#settings summary');
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    if (chromiumLike) {
      check(name, 'reload: a file with a kept handle needs no picking', statuses['kept-one.wav'] === 'kept' && ['folder', 'ready'].includes(statuses['folder-a.wav']), `kept-one: ${statuses['kept-one.wav']}, folder-a: ${statuses['folder-a.wav']}`);
      await rowOf(page, 'kept-one.wav').locator('button[data-act="load"]').first().click();
    } else {
      check(name, 'reload: a browser that cannot keep access asks for the file again', statuses['test-track.wav'] === 'missing', `test-track: ${statuses['test-track.wav']}`);
      const [again] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, 'test-track.wav').locator('button[data-act="find"]').click()]);
      await again.setFiles(`${FILES}/test-track.wav`);
      await until(page, () => document.querySelector('pd-tracks li[data-status="ready"]'));
      await rowOf(page, 'test-track.wav').locator('button[data-act="load"]').first().click();
    }
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    check(name, 'after a reload a track loads and plays again', (await deckOf(page, 'deck:A')).playing, (await deckOf(page, 'deck:A')).title);

    // --- remove: one, a playing one, several, all ---
    await rowOf(page, 'dropped.wav').locator('button[data-act="remove"]').click();
    const said1 = await told(page, /Removed “dropped\.wav”/);
    check(name, 'remove one track; the list says the file stays', !(await names(page)).includes('dropped.wav') && /still on your device/.test(said1), said1);
    const onA = (await deckOf(page, 'deck:A')).title;
    await rowOf(page, `${onA}.wav`).locator('button[data-act="remove"]').click();
    await told(page, new RegExp(`Removed “${onA}\\.wav”`));
    const q1 = (await reading(page, 'deck:A')).position;
    await sleep(500);
    const q2 = (await reading(page, 'deck:A')).position;
    check(name, 'a track playing on a deck keeps playing after it is removed from the list', (await deckOf(page, 'deck:A')).playing && q2 > q1, `${onA}: ${q1} -> ${q2}`);
    const boxes = page.locator('pd-tracks li input[type="checkbox"]');
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    const left = (await names(page)).length;
    await page.click('pd-tracks button[name="chosen"]');
    await told(page, /Removed 2 tracks/);
    check(name, 'remove several chosen tracks', (await names(page)).length === left - 2, `${left} -> ${(await names(page)).length}`);
    if (chromiumLike) {
      // A track removed from a kept folder stays removed: after a reload (the folder is read again at
      // once) and a load from that folder. Adding the folder again on purpose brings it back.
      await rowOf(page, 'folder-b.wav').locator('button[data-act="remove"]').click();
      await told(page, /Removed “folder-b\.wav”/);
      await page.reload();
      await ready(page);
      await until(page, () => window.patchdeck.tracks.list.size > 0);
      await rowOf(page, 'folder-a.wav').locator('button[data-act="load"]').first().click();
      await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.title === 'folder-a' && window.patchdeck.rig.get('deck:A').deck.track.loaded);
      const shown = await names(page);
      const stored = await page.evaluate(async () => (await window.patchdeck.tracks.store.all('tracks')).map((e) => e.name));
      check(name, 'a track removed from a kept folder stays removed (a reload, then a load from that folder)', shown.includes('folder-a.wav') && !shown.includes('folder-b.wav') && !stored.includes('folder-b.wav'), shown.join(', '));
      await page.evaluate(() => (window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Music test')));
      await page.click('pd-tracks dj-button[name="folder"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'folder-b.wav'));
      check(name, 'adding that folder again on purpose brings the removed track back', true, (await names(page)).join(', '));
      check(name, 'the same folder picked again (a new handle) is kept once: the browser says it is the same', (await page.evaluate(() => window.patchdeck.tracks.folders.length)) === 1);
      // a different folder with the same name (as on a USB drive) is kept beside the first
      await page.evaluate(async (c) => {
        const root = await navigator.storage.getDirectory();
        const usb = await (await root.getDirectoryHandle('usb', { create: true })).getDirectoryHandle('Music test', { create: true });
        const w = await (await usb.getFileHandle('usb-c.wav', { create: true })).createWritable();
        await w.write(Uint8Array.from(atob(c), (ch) => ch.charCodeAt(0)));
        await w.close();
        window.showDirectoryPicker = async () => usb;
      }, wav(2, { mid: 900 }).toString('base64'));
      await page.click('pd-tracks dj-button[name="folder"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'usb-c.wav'));
      const keptNames = await page.evaluate(() => window.patchdeck.tracks.folders.map((f) => f.name));
      check(name, 'a different folder with the same name is kept beside the first', keptNames.length === 2 && keptNames.every((n) => n === 'Music test'), keptNames.join(', '));
      // folder-a.wav leaves its folder outside the app: after a reload its row says so, and Pick file reads it again
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('Music test')).removeEntry('folder-a.wav'));
      await page.reload();
      await ready(page);
      await until(page, () => document.querySelector('pd-tracks li[data-status="missing"]'));
      const leftSaid = await rowOf(page, 'folder-a.wav').locator('.pd-tr-state').textContent();
      const leftStatus = await rowOf(page, 'folder-a.wav').getAttribute('data-status');
      const [pickA] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, 'folder-a.wav').locator('button[data-act="find"]').click()]);
      await pickA.setFiles(`${FILES}/folder/folder-a.wav`);
      await until(page, () => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === 'folder-a.wav')?.dataset.status === 'ready');
      const rows = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.dataset.status])));
      check(name, 'a file that left its kept folder: after a reload its row says so, and Pick file reads it again', leftStatus === 'missing' && /pick the file again/.test(leftSaid) && rows['folder-b.wav'] === 'ready' && rows['usb-c.wav'] === 'ready', `"${leftSaid}"; then ${JSON.stringify(rows)}`);
      const focusAfter = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? '');
      check(name, 'after Pick file the focus stays on its row (the row\'s new first key)', /^Load folder-a\.wav onto deck/.test(focusAfter), `the focus is on ${focusAfter}`);
    }
    await page.click('pd-tracks button[name="clear"]');
    const armed = await page.textContent('pd-tracks button[name="clear"]');
    await page.click('pd-tracks button[name="clear"]');
    await until(page, () => window.patchdeck.tracks.list.size === 0);
    check(name, 'remove all (asks for a second press)', /Press again/.test(armed), armed);
    await page.reload();
    await ready(page);
    await sleep(500);
    check(name, 'after a reload the removed tracks stay removed', (await page.locator('pd-tracks li').count()) === 0);

    // --- offline after the first visit ---
    const sw = await page.evaluate(async () => {
      if (!navigator.serviceWorker) return 'no service worker';
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10000))]);
      return navigator.serviceWorker.controller ? 'controls the page' : 'registered';
    });
    await context.setOffline(true);
    let offline = '';
    try {
      await page.reload();
      await ready(page);
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound, null, 15000);
      offline = 'the page loaded and the sound started';
    } catch (err) {
      offline = `failed: ${err.message.split('\n')[0]}`;
    }
    await context.setOffline(false);
    check(name, 'offline after the first visit: the app opens and the sound starts', offline.startsWith('the page'), `${sw}; ${offline}`);
  } catch (err) {
    check(name, 'the run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
    await page.screenshot({ path: `${SHOTS}/${name}-failure.png` }).catch(() => {});
  }
  const expected = consoleErrors.filter((t) => /broken\.mp3|decod|Media resource|blob:/i.test(t));
  check(name, 'no script errors', errors.length === 0, errors.join(' | ') || `console: ${consoleErrors.length - expected.length} unexpected, ${expected.length} from the broken test file`);
  if (consoleErrors.length > expected.length) check(name, 'no unexpected console errors', false, consoleErrors.filter((t) => !expected.includes(t)).join(' | '));
  await browser.close();
  const after = Object.entries(before).filter(([p, s]) => JSON.stringify(state(p)) !== JSON.stringify(s)).map(([p]) => p);
  check(name, 'every file used is untouched (size, time and SHA-256)', after.length === 0, after.join(', ') || `${Object.keys(before).length} files`);
}

/** A deck's place as the engine last read it, in seconds of its track. */
const heardOf = (page, id) => page.evaluate((i) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get(i).blocks[0]).position / window.patchdeck.rig.get(i).deck.track.sampleRate; }, id);

/**
 * Both decks from one reading of the engine (the same frame): each one's place in seconds of its track
 * with the true tempo and first beat of its test track, their tempos as they play, and their places in
 * the beats of their own grids. `apart` gives how far their beats are apart, in ms: by the true beats,
 * and by the two grids.
 */
const together = async (page) => {
  const x = await page.evaluate((tracks) => {
    const { sound: s, rig } = window.patchdeck;
    const [a, b] = ['deck:A', 'deck:B'].map((i) => rig.get(i).deck);
    const [ra, rb] = ['deck:A', 'deck:B'].map((i) => s.engine.reading(s.made.get(i).blocks[0]));
    return {
      same: ra.frame === rb.frame,
      a: { time: ra.position / a.track.sampleRate, ...tracks[0] },
      b: { time: rb.position / b.track.sampleRate, ...tracks[1], rate: b.rate },
      tempos: [a.track.bpm * a.rate, b.track.bpm * b.rate],
      grids: [a.beatAt(ra.position), b.beatAt(rb.position), 60 / (b.track.bpm * b.rate)],
    };
  }, MATCH.map(({ bpm, first }) => ({ bpm, first })));
  const d = x.grids[0] - x.grids[1];
  return { ...x, truth: trueOffsetMs(x.a, x.b), grid: (d - Math.round(d)) * x.grids[2] * 1000 };
};

/**
 * Level 4, Match (form-4 decks, each through its EQ, filter and channel to the crossfader and the
 * master): the analysis in its worker while the page keeps drawing, tempo and key, a grid that arrives
 * while its track plays, Sync against the true beats of two tracks of known tempo, the whole path from
 * deck to master in the engine and the master's two meters, the nudge by pointer and by keys, a hand on
 * the Tempo fader, a Tempo reading by click and by arrows, the close-up waveform against the sound's own
 * clock for 60 s, flashing, pictures, the keyboard, a reload that uses the kept analyses, and the
 * waveform of a track whose analysis cannot come.
 */
async function wavesRun(name, type, launch) {
  const browser = await type.launch(launch);
  check(name, 'browser (level 4, Match)', true, `${name} ${browser.version()}, Playwright, muted`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const [A, B] = MATCH;
  const said = () => page.evaluate(() => document.querySelector('[role="status"].dj-sr')?.textContent ?? '');
  // what a deck shows when it is looked at: a module off screen does not draw (the desk of level 4 is taller than the window)
  const shown = async (deck) => {
    await page.locator(`dj-deck[module="${deck}"] dj-readout[name="bpm"]`).scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return page.evaluate((m) => ['bpm', 'tone'].map((n) => document.querySelector(`dj-deck[module="${m}"] dj-readout[name="${n}"] .dj-r-value`).textContent.replace(/\s+/g, ' ').trim()), deck);
  };
  try {
    await page.goto(`${URL_}?level=4`);
    await ready(page);
    const parts = await page.evaluate(() => ['deck:A', 'deck:B'].every((d) => ['tempo', 'slower', 'faster', 'sync', 'wave', 'bpm', 'tone'].every((n) => document.querySelector(`dj-deck[module="${d}"] [name="${n}"]`))));
    check(name, 'form-4 decks: the Tempo fader with its two nudge keys, Sync, tempo, key and the close-up waveform', parts);

    // --- tracks are analysed in a worker while the page keeps drawing: the longest gap between two frames.
    // The sound starts first, so the stretch holds the analyses and the two decks' loading and playing:
    // in Firefox the first start of the sound pauses the page by itself (Patchdeck 0.1 does so too; with
    // nothing else going on, gaps of 191, 94 and 186 ms in three runs, and 265, 252 and 108 ms with a
    // track being added, on 10 Dec 2026) ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    await sleep(500);
    await page.evaluate(() => {
      const p = (window.pauses = { most: 0, frames: 0, longest: 0, stop: false });
      let last = performance.now();
      const tick = (now) => {
        p.most = Math.max(p.most, now - last);
        p.frames += 1;
        last = now;
        if (!p.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) new PerformanceObserver((list) => list.getEntries().forEach((e) => (p.longest = Math.max(p.longest, e.duration)))).observe({ type: 'longtask' });
    });
    const t0 = Date.now();
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${A.name}`, GENESIS]);
    await analysed(page, A.name);
    const running = await page.evaluate((g) => window.patchdeck.analyses.state(g), await idOf(page, 'genesis.wav'));
    // the second track is added while Genesis is analysed, and loaded at once: it plays before its analysis
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${B.name}`]);
    await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), B.name);
    await rowOf(page, A.name).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await rowOf(page, B.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.track.loaded));
    await sleep(300);
    const [a1, b1, shownA, shownB] = [await deckOf(page, 'deck:A'), await deckOf(page, 'deck:B'), await shown('deck:A'), await shown('deck:B')];
    check(name, 'a track with its analysis has its beat grid at once: tempo with one decimal, "as analysed" until a reading is chosen, and the key shown', a1.grid && a1.bpm === 120 && shownA[0] === '120.0 BPM, as analysed' && shownA[1] === 'Am', `deck A: ${shownA.join('; ')}`);
    check(name, 'a track loaded before its analysis says so in words', running === 'running' && !b1.analysed && !b1.grid && /being analysed/.test(shownB[0]), `Genesis ${running}; deck B: ${shownB.join('; ')}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    // The + nudge of deck B is held with the Space key while B's analysis arrives: the deck is not built
    // again, so the key keeps the focus, and letting go ends the nudge (a rebuild had lost both)
    await page.focus('dj-deck[module="deck:B"] dj-button[name="faster"] button');
    await page.keyboard.down('Space');
    const marked = await page.evaluate(() => (document.activeElement.dataset.mark = 'held'));
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.analysed, null, 120000);
    await sleep(300);
    const during = await page.evaluate(() => ({ kept: document.activeElement?.dataset.mark === 'held' && document.activeElement.isConnected, on: document.activeElement?.closest('dj-button')?.getAttribute('name') ?? document.activeElement?.tagName }));
    const rateBheld = await engineValue(page, 'deck:B', 0, 'rate');
    await page.keyboard.up('Space');
    await sleep(300);
    const rateBlet = await engineValue(page, 'deck:B', 0, 'rate');
    check(name, 'its analysis arrives while a nudge is held: the deck keeps the focus on the key, and letting go comes back to the exact speed', marked && during.kept && rateBheld === 1 + NUDGE && rateBlet === 1, `focus on ${during.on}${during.kept ? ' (the same key)' : ' (another element)'}; speed held ${rateBheld}, let go ${rateBlet}`);
    const b2 = await deckOf(page, 'deck:B');
    const heardB = await heardOf(page, 'deck:B');
    check(name, 'its analysis arrives while it plays: the beat grid comes in and the deck stays where it is in the music', b2.grid && b2.bpm === 124 && b2.playing && b2.time > 1 && Math.abs(b2.time - heardB) < 0.1, `${b2.bpm} BPM at ${b2.time.toFixed(3)} s; the engine at ${heardB.toFixed(3)} s`);
    for (const n of ['genesis.wav', B.name]) await analysed(page, n);
    const p = await page.evaluate(() => Object.assign(window.pauses, { stop: true, runs: window.patchdeck.analyses.runs, worker: !!window.patchdeck.analyses.worker }));
    check(name, `three tracks analysed in a worker, one after the other, and the worker ended; the page never stopped for ${MOST_PAUSE_MS} ms or more`, p.runs === 3 && !p.worker && p.most < MOST_PAUSE_MS, `${p.runs} analyses (Genesis, 5 min 8 s, and two of 70 s) done ${((Date.now() - t0) / 1000).toFixed(1)} s after they were added, two decks loading and playing meanwhile; the longest gap between two frames ${p.most.toFixed(0)} ms over ${p.frames} frames${p.longest ? `; the longest task ${p.longest.toFixed(0)} ms` : ' (this browser reports no long tasks)'}`);
    const rows = await page.$$eval('pd-tracks li', (lis) => lis.map((li) => `${li.querySelector('.pd-tr-name').textContent}: ${li.querySelector('.pd-tr-beat').textContent}`));
    check(name, 'the list shows each track\'s tempo and key, in the deck\'s words ("as analysed" until a reading is chosen)', rows.some((r) => r === `${A.name}: 120.0 BPM (as analysed), key Am`) && rows.some((r) => r === `${B.name}: 124.0 BPM (as analysed), key Am`), rows.join('; '));

    // --- Sync: deck B takes deck A's tempo, and its beats are moved onto deck A's ---
    const before = await together(page);
    await page.click('dj-deck[module="deck:B"] dj-button[name="sync"] button');
    await until(page, () => window.patchdeck.rig.get('deck:B').controls.sync);
    await sleep(700);
    const after = await together(page);
    const syncSaid = await said();
    const pressed = await page.evaluate(() => document.querySelector('dj-deck[module="deck:B"] dj-button[name="sync"]').pressed);
    check(name, 'Sync: deck B takes deck A\'s tempo and their beats line up (against the two tracks\' true beats)', after.same && pressed && Math.abs(after.tempos[1] / after.tempos[0] - 1) < 1e-9 && Math.abs(after.grid) < 0.01 && Math.abs(after.truth) < 10 && /Sync to deck A, 120\.0 BPM; beats lined up/.test(syncSaid), `${after.tempos.map((t) => t.toFixed(9)).join(' and ')} BPM; beats apart before ${before.truth.toFixed(1)} ms, after ${after.truth.toFixed(2)} ms by the true beats (${after.grid.toExponential(1)} ms by the two grids); said "${syncSaid}"`);

    // --- the whole path at level 4: each deck through its EQ, filter and channel (two gains) to the crossfader, then the master ---
    const path = await page.evaluate(() => {
      const s = window.patchdeck.sound;
      const of = (id) => s.made.get(id)?.blocks ?? [];
      const ins = (block) => s.blocks.inputs(block);
      const chains = ['A', 'B'].map((d) => {
        const [[deck], [split], [filter], [trim, level]] = [`deck:${d}`, `eq:${d}`, `filter:${d}`, `ch:${d}`].map(of);
        return ins(split)[0] === deck && ins(filter)[0] === split && ins(trim)[0] === filter && ins(level)[0] === trim;
      });
      const [cross] = of('cross');
      const [gain, limiter] = of('master');
      const master = window.patchdeck.rig.get('master');
      return { chains, cross: ins(cross).join() === [of('ch:A')[1], of('ch:B')[1]].join(), master: ins(gain)[0] === cross && ins(limiter)[0] === gain && ins(0)[0] === limiter, rms: master.rms, lr: master.lr };
    });
    check(name, 'level 4: each deck goes through its EQ, filter and channel to the crossfader and the master, and the master\'s two meters show the sound', path.chains.every(Boolean) && path.cross && path.master && path.rms > 0.01 && path.lr?.length === 2 && path.lr.every((v) => v > 0.2), JSON.stringify(path));
    const lowOpen = await bandPower(page, 'ch:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    await sleep(100);
    const lowCut = await bandPower(page, 'ch:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    const lowDepth = 10 * Math.log10(lowOpen / Math.max(lowCut, 1e-24));
    // (the match tracks' clap and chord leave sound near the 250 Hz crossover, which the meter's low band still reads: the test track's 60 Hz pulse went down by more than 30 dB at level 3)
    check(name, 'level 4: Cut Low on deck A\'s EQ takes the low band of what leaves its channel down by more than 10 dB while the decks play in sync', lowDepth > 10 && (await control(page, 'deck:B', 'sync')), `${lowDepth.toFixed(1)} dB down`);

    // --- the nudge: held by the pointer, then by the Space key; the speed comes back exactly ---
    const rateB = () => engineValue(page, 'deck:B', 0, 'rate');
    const base = await rateB();
    const plus = await pointOn(page.locator('dj-deck[module="deck:B"] dj-button[name="faster"]'));
    const n0 = await together(page);
    await page.mouse.move(plus.x, plus.y);
    await page.mouse.down();
    await sleep(600);
    const bent = await rateB();
    await page.mouse.up();
    await sleep(300);
    const back = await rateB();
    const n1 = await together(page);
    const stillSynced = await control(page, 'deck:B', 'sync');
    check(name, 'a nudge held with the pointer: 4 % faster, then exactly the speed before; Sync stays on', bent === base * (1 + NUDGE) && back === base && stillSynced, `speed ${base} -> ${bent} -> ${back}; deck B's beats moved ${(n0.truth - n1.truth).toFixed(1)} ms ahead`);
    await page.focus('dj-deck[module="deck:B"] dj-button[name="slower"] button');
    await page.keyboard.down('Space');
    await sleep(400);
    const bentKey = await rateB();
    await page.keyboard.up('Space');
    await sleep(300);
    const backKey = await rateB();
    check(name, 'a nudge held with the Space key: 4 % slower, then exactly the speed before (no extra nudge from its click)', bentKey === base * (1 - NUDGE) && backKey === base, `speed ${base} -> ${bentKey} -> ${backKey}`);
    // two clicks with no press (a screen reader's taps) 150 ms apart: the bend lasts from the second one
    const taps = await page.evaluate(([nudgeMs]) => new Promise((done) => {
      const { sound: s } = window.patchdeck;
      const rate = () => s.blocks.value(s.made.get('deck:B').blocks[0], 'rate');
      const key = document.querySelector('dj-deck[module="deck:B"] dj-button[name="faster"] button');
      const seen = [];
      key.click();
      setTimeout(() => key.click(), 150);
      setTimeout(() => seen.push(rate()), 150 + nudgeMs - 70); // after the first tap's time, before the second's
      setTimeout(() => (seen.push(rate()), done(seen)), 150 + nudgeMs + 250);
    }), [NUDGE_TAP_MS]);
    check(name, 'two quick taps on a nudge key (no press): the bend lasts until a nudge\'s time after the second, then the exact speed', taps[0] === base * (1 + NUDGE) && taps[1] === base, `speed ${150 + NUDGE_TAP_MS - 70} ms after the first tap ${taps[0]}, then ${taps[1]}`);
    await page.focus('dj-deck[module="deck:B"] dj-fader[name="tempo"] input');
    await page.keyboard.press('ArrowUp');
    await sleep(300);
    const handSaid = await said();
    check(name, 'a hand on the Tempo fader ends Sync, and says so', !(await control(page, 'deck:B', 'sync')) && (await rateB()) > base && /Deck B: Sync off/.test(handSaid), `"${handSaid}"`);

    // --- the tempo's readings: the analysis's own and its alternatives; a choice is kept, and the deck is not built again ---
    await page.evaluate(() => window.patchdeck.rig.set('deck:B', 'tempo', 0.5)); // the Tempo fader back in the middle: the deck shows its track's tempo
    const readingKeys = (deck) => page.$$eval(`dj-deck[module="${deck}"] dj-choice[name="reading"] [role="radio"]`, (ks) => ks.map((k) => `${k.textContent.trim()}${k.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
    const offered = await readingKeys('deck:B');
    const pickReading = async (label) => {
      await page.locator('dj-deck[module="deck:B"] dj-choice[name="reading"] [role="radio"]', { hasText: new RegExp(`^${label.replace('.', '\\.')}$`) }).click();
      await until(page, (l) => window.patchdeck.rig.get('deck:B').deck.track.bpm.toFixed(1) === l && window.patchdeck.rig.get('deck:B').deck.track.tempo.chosen >= 0, label);
      await until(page, ([n, l]) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n)?.querySelector('.pd-tr-beat').textContent.startsWith(`${l} BPM,`), [B.name, label]);
      await sleep(200);
      return { shown: (await shown('deck:B'))[0], keys: await readingKeys('deck:B'), focus: await page.evaluate(() => document.activeElement?.closest('dj-choice')?.getAttribute('name') ?? document.activeElement?.tagName), row: await rowOf(page, B.name).locator('.pd-tr-beat').textContent(), grid: await page.evaluate(() => window.patchdeck.rig.get('deck:B').deck.grid) };
    };
    const half = await pickReading('62.0');
    const own = await pickReading('124.0');
    // arrow keys pass readings on their way: only the one the choice rests on is taken, so a synced deck moves once
    await page.evaluate(() => {
      window.tempoPicks = 0;
      document.addEventListener('pd-tempo', () => (window.tempoPicks += 1));
    });
    await page.focus('dj-deck[module="deck:B"] dj-choice[name="reading"] [role="radio"][aria-checked="true"]');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await sleep(900);
    const rested = await page.evaluate(() => ({ picks: window.tempoPicks, bpm: window.patchdeck.rig.get('deck:B').deck.track.bpm }));
    check(name, 'Tempo reading by arrow keys: the readings passed on the way are not taken, only the one the choice rests on', rested.picks === 1 && rested.bpm < 124, JSON.stringify(rested));
    await pickReading('124.0');
    check(name, 'Tempo reading: the analysis\'s reading and its alternatives are offered; a choice gives the deck that tempo and its grid, the list says it, and the focus stays', offered.length >= 5 && offered.includes('62.0') && offered.includes('124.0') && !offered.some((k) => k.endsWith('*')) && half.grid && half.shown === '62.0 BPM' && half.keys.includes('62.0*') && half.focus === 'reading' && own.shown === '124.0 BPM' && own.row === '124.0 BPM, key Am' && own.focus === 'reading', `offered ${offered.join(' ')}; chose 62.0: "${half.shown}", row "${half.row}"; chose 124.0: "${own.shown}", row "${own.row}", focus on ${own.focus}`);

    // --- load, Sync, then Play: deck B stands at its track's start; the short way for its beats would be back past it ---
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause
    await rowOf(page, B.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => { const d = window.patchdeck.rig.get('deck:B').deck; return d.track.loaded && d.track.grid && !d.playing && Math.abs(d.beat - d.track.from) < 1e-9; });
    await page.click('dj-deck[module="deck:B"] dj-button[name="sync"] button');
    await until(page, () => /line up once both play/.test(document.querySelector('[role="status"].dj-sr')?.textContent ?? ''));
    const short = await page.evaluate(() => new Promise((done) => {
      const { rig } = window.patchdeck;
      const [a, b] = ['deck:A', 'deck:B'].map((i) => rig.get(i).deck);
      const way = () => { const d = a.beat - b.track.from; return d - Math.round(d); };
      const look = () => (way() < -0.3 && way() > -0.42 ? (document.querySelector('dj-deck[module="deck:B"] dj-button[name="play"] button').click(), done(way())) : requestAnimationFrame(look));
      look();
    }));
    await sleep(900);
    const started = await together(page);
    check(name, 'load, Sync, then Play: a deck at its track\'s start lines its beats up by moving on a beat, not back past the start', started.same && Math.abs(started.grid) < 0.01 && Math.abs(started.truth) < 10 && (await control(page, 'deck:B', 'sync')), `the short way was ${short.toFixed(3)} beats back; beats apart ${started.truth.toFixed(2)} ms by the true beats (${started.grid.toExponential(1)} ms by the two grids)`);

    // --- the close-up waveform against the sound's own clock, for 60 s ---
    await page.evaluate(() => {
      const { sound: s, rig } = window.patchdeck;
      const a = rig.get('deck:A');
      a.deck.seek(a.deck.track.from);
      const block = s.made.get('deck:A').blocks[0];
      const wave = document.querySelector('dj-deck[module="deck:A"] dj-wave[name="wave"]');
      const log = (window.drift = { sr: s.ctx.sampleRate, rate: a.deck.track.sampleRate, t0: a.deck.track.t0, per: 60 / a.deck.track.bpm, readings: [], frames: [] });
      setTimeout(() => {
        s.engine.on('r', () => {
          const r = s.engine.reading(block);
          log.readings.push(r.frame - s.ctx.currentTime * log.sr); // the engine's frame against the context's clock, late by the message's way
        });
        const step = rig.step.bind(rig);
        rig.step = (sec) => {
          step(sec);
          const r = s.engine.reading(block);
          if (r) log.frames.push([s.ctx.currentTime, a.deck.beat, r.frame, r.position, a.deck.rate, parseFloat(wave.sf.key)]);
        };
      }, 500);
    });
    await sleep(61000);
    const drift = await page.evaluate(() => {
      const l = window.drift;
      const lead = Math.max(...l.readings); // the reading that came soonest
      const errs = l.frames.map(([t, beat, frame, position, rate]) => {
        const now = t * l.sr + lead; // the engine's frame now, by the context's clock
        const expect = ((position + (now - frame) * rate * (l.rate / l.sr)) / l.rate - l.t0) / l.per;
        return [t, ((beat - expect) * l.per * 1000) / rate];
      });
      const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
      const t0 = errs[0][0];
      const first = errs.filter(([t]) => t - t0 >= 1 && t - t0 < 11).map(([, e]) => e);
      const last = errs.filter(([t]) => t - t0 >= 50).map(([, e]) => e);
      const drawn = l.frames.slice(1).filter((f, i) => Math.abs(f[5] - l.frames[i][1]) < 0.002).length / (l.frames.length - 1);
      return { seconds: errs.at(-1)[0] - t0, frames: errs.length, first: mean(first), last: mean(last), worst: Math.max(...errs.map(([, e]) => Math.abs(e - mean(first)))), drawn };
    });
    // The drawn place is taken anew from every reading, so the mean moves only with the readings' way to
    // the page (measured up to 3.1 ms); a speed error of 0.02 % would move it 10 ms in the 49 s between
    // the middles of the two stretches.
    check(name, 'the close-up waveform keeps step with the sound\'s own clock for 60 s: no drift', drift.seconds > 59 && Math.abs(drift.last - drift.first) < 10 && drift.drawn > 0.9, `${drift.seconds.toFixed(1)} s, ${drift.frames} frames: ahead of the clock by ${drift.first.toFixed(2)} ms on average in the first 10 s and ${drift.last.toFixed(2)} ms in the last 10 s (drift ${(drift.last - drift.first).toFixed(2)} ms); the most a frame strayed ${drift.worst.toFixed(1)} ms; the waveform drew the deck's place in ${(drift.drawn * 100).toFixed(0)} % of frames`);

    // --- flashing: the two match tracks (two beats a second), with both close-up waveforms read in stripes ---
    await page.evaluate(() => { const b = window.patchdeck.rig.get('deck:B'); b.deck.seek(b.deck.track.from); });
    await sleep(1500);
    const lights = await lightsOver(page, 3);
    const { ok, detail } = judge(lights);
    check(name, 'no flashing with form-4 decks playing, their close-up waveforms included', ok && lights.waves.length === 2 && lights.waves.every((n) => n > 0), `${lights.waves.join(' and ')} waveform stripes; ${detail}`);

    // --- pictures, sideways scroll, targets; the keyboard reaches every key of both decks ---
    mkdirSync(SHOTS, { recursive: true });
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(700);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await page.screenshot({ path: `${SHOTS}/${name}-match-${w}x${h}.png`, fullPage: m.form !== 'long' });
      check(name, `level 4: no sideways scroll at ${w} by ${h} (${m.form} form${m.form === 'long' ? ', and nothing scrolls' : ''})`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `form-4 decks: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
      // no key of a deck lies over another, and no key's word is cut
      const keys = await page.evaluate(() => {
        const out = [];
        for (const deck of document.querySelectorAll('dj-deck')) {
          const boxes = [...deck.querySelectorAll('dj-button')].filter((k) => k.getClientRects().length).map((k) => ({ name: k.getAttribute('aria') ?? k.getAttribute('label') ?? k.dataset.way, r: k.getBoundingClientRect(), cap: k.querySelector('.dj-cap') }));
          boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
            const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (w > 1 && h > 1) out.push(`${deck.getAttribute('module')}: ${a.name} over ${b.name}`);
          }));
          for (const k of boxes) if (k.cap && k.cap.scrollWidth > k.cap.clientWidth + 1) out.push(`${deck.getAttribute('module')}: ${k.name}'s word is cut`);
        }
        return { out, n: document.querySelectorAll('dj-deck dj-button').length };
      });
      check(name, `form-4 decks: no key over another and no word cut at ${w} by ${h}`, keys.out.length === 0, keys.out.join('; ') || `${keys.n} keys`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 260);
    const keys = ['Tempo', 'Nudge slower (hold)', 'Nudge faster (hold)', 'Sync', 'Play', 'Cue'];
    const missing = ['deck:A', 'deck:B'].flatMap((d) => keys.filter((k) => !stops.some((s) => s.where === d && s.id.includes(k))).map((k) => `${d} ${k}`));
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    check(name, 'the keyboard reaches every key of both decks, each with its focus ring', missing.length === 0 && bad.length === 0, missing.concat(bad).join('; ') || `${stops.length} stops`);

    // --- a reload uses the kept analyses ---
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.tracks.list.size >= 3);
    const kept = await page.evaluate(async (ns) => {
      const pd = window.patchdeck;
      const ids = ns.map((n) => [...pd.tracks.list.values()].find((e) => e.name === n)?.id);
      const got = await Promise.all(ids.map((i) => pd.analyses.get(i)));
      const rowOf = (n) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n);
      return { states: ids.map((i) => pd.analyses.state(i)), tempos: got.map((a) => a?.tempo?.bpm ?? null), chosen: got.map((a) => a?.tempo?.chosen), peaks: got.map((a) => a?.peaks?.length ?? 0), runs: pd.analyses.runs, rows: ns.slice(0, 2).map((n) => rowOf(n)?.querySelector('.pd-tr-beat').textContent) };
    }, [A.name, B.name, 'genesis.wav']);
    // --- a track whose analysis cannot come (this browser cannot analyse, or it failed this visit) still gets its waveform: the engine measures it ---
    const waveOf = (deck) => page.evaluate((d) => { const t = window.patchdeck.rig.get(d).deck.track; return { loaded: t.loaded, columns: t.columns, lit: [t.low, t.mid, t.high].some((b) => b.some((v) => v > 0)), analysing: t.analysing }; }, deck);
    await page.evaluate(() => (window.patchdeck.analyses.parts.able = false));
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'test-track.wav'));
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => { const t = window.patchdeck.rig.get('deck:A').deck.track; return t.loaded && t.title === 'test-track'; });
    const unable = await waveOf('deck:A');
    await page.evaluate(() => Object.assign(window.patchdeck.analyses.parts, { able: true, stallSeconds: 0.001 }));
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/clip.mp4`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'clip.mp4'));
    const clip = await idOf(page, 'clip.mp4');
    await until(page, (i) => window.patchdeck.analyses.state(i) === 'failed', clip, 30000);
    await rowOf(page, 'clip.mp4').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => { const t = window.patchdeck.rig.get('deck:B').deck.track; return t.loaded && t.title === 'clip'; });
    const failed = await waveOf('deck:B');
    check(name, 'a track whose analysis cannot come still gets its waveform, measured by the engine: a browser that cannot analyse, and an analysis that failed this visit', [unable, failed].every((w) => w.loaded && w.columns > 0 && w.lit && !w.analysing), `cannot analyse: ${JSON.stringify(unable)}; failed: ${JSON.stringify(failed)}`);
    // --- the common order: a track is loaded at once while its analysis runs, and then the analysis fails (here a worker that falls
    // silent: a stall on a slow device, or a worker out of memory), or the track leaves the list while it is analysed: the engine
    // measures its waveform once the analysis will not come ---
    await page.evaluate(() => {
      const p = window.patchdeck.analyses.parts;
      window.patchdeck.partsWere = { worker: p.worker, stallSeconds: p.stallSeconds };
      Object.assign(p, { stallSeconds: 4, worker: () => new Worker(URL.createObjectURL(new Blob([''], { type: 'text/javascript' }))) });
    });
    const whileAnalysed = async (file, deck) => {
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${file}`]);
      await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), file);
      const id = await idOf(page, file);
      await until(page, (i) => window.patchdeck.analyses.state(i) === 'running', id);
      await rowOf(page, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck.track; return k.loaded && k.title === t; }, [deck, file.replace(/\.[^.]+$/, '')]);
      return { id, loaded: await waveOf(deck) };
    };
    const drawn = (deck) => until(page, (d) => window.patchdeck.rig.get(d).deck.track.columns > 0, deck, 15000).catch(() => {});
    const late = await whileAnalysed('kept-one.wav', 'deck:A');
    await until(page, (i) => window.patchdeck.analyses.state(i) === 'failed', late.id, 30000);
    await drawn('deck:A');
    const lateWave = await waveOf('deck:A');
    const gone = await whileAnalysed('beats-4.wav', 'deck:B');
    await rowOf(page, 'beats-4.wav').locator('button[data-act="remove"]').click();
    await until(page, () => ![...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-4.wav'));
    await drawn('deck:B');
    const goneWave = await waveOf('deck:B');
    await page.evaluate(() => Object.assign(window.patchdeck.analyses.parts, window.patchdeck.partsWere));
    check(name, 'a track loaded while its analysis runs gets its waveform from the engine once the analysis will not come: it failed after the load, or the track left the list while it was analysed', [late.loaded, gone.loaded].every((w) => w.columns === 0 && w.analysing) && [lateWave, goneWave].every((w) => w.loaded && w.columns > 0 && w.lit && !w.analysing), `failed after the load: ${JSON.stringify(late.loaded)}, then ${JSON.stringify(lateWave)}; left the list: ${JSON.stringify(gone.loaded)}, then ${JSON.stringify(goneWave)}`);
    check(name, 'a reload uses the kept analyses: none is made again, the chosen reading is kept, and the list shows tempo and key', kept.states.every((s) => s === 'done') && kept.runs === 0 && kept.tempos[0] === 120 && kept.tempos[1] === 124 && kept.chosen[0] === -1 && kept.chosen[1] >= 0 && kept.peaks.every((n) => n > 0) && kept.rows[0] === '120.0 BPM (as analysed), key Am' && kept.rows[1] === '124.0 BPM, key Am', JSON.stringify(kept));
  } catch (err) {
    check(name, 'the level 4 run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
    await page.screenshot({ path: `${SHOTS}/${name}-match-failure.png` }).catch(() => {});
  }
  check(name, 'level 4: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/** WebKit on Windows has no AudioContext: the page, its message and its layout only. */
async function pageRun(name, type) {
  const browser = await type.launch();
  check(name, 'browser', true, `${name} ${browser.version()}, Playwright`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(URL_);
    await ready(page);
    const caps = await page.evaluate(() => window.patchdeck.caps);
    const text = await page.textContent('#status');
    check(name, 'no audio here: the page says so plainly and the list still works', !caps.audioWorklet || !caps.audioContext ? /cannot run the sound engine/.test(text) : true, `audioContext ${caps.audioContext}, audioWorklet ${caps.audioWorklet}: "${text}"`);
    // every level at every size, in every browser (the levels' desks differ: level 2 stacks under 860 px, 3 and 4 under 1240)
    for (const level of [1, 2, 3, 4]) {
      if (level > 1) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(`${URL_}?level=${level}`);
        await ready(page);
      }
      const at = level === 1 ? '' : `level ${level}: `;
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        await sleep(400);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
        await page.screenshot({ path: `${SHOTS}/${name}-${level === 1 ? '' : `level${level}-`}${w}x${h}.png`, fullPage: m.form !== 'long' });
        check(name, `${at}no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw && (level === 1 || m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
        const t = await smallTargets(page);
        check(name, `${at}no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
      }
    }
  } catch (err) {
    check(name, 'the run finished', false, err.message.split('\n')[0]);
  }
  // WebKit reports a round of size notices left for the next frame when level 4 goes from the long form to
  // the tall one: the deck's container queries settle one layout later (848 then 865 px high), while no
  // observer's callback changes a size (measured, every callback wrapped). It is a notice, not a script
  // error, so it is listed and counted; a page that kept looping would report it on every frame, so more
  // than one per resize of the run fails.
  const deferred = errors.filter((e) => e === 'ResizeObserver loop completed with undelivered notifications.');
  const real = errors.filter((e) => !deferred.includes(e));
  check(name, 'no script errors', real.length === 0 && deferred.length <= 4 * SIZES.length, [...real, ...(deferred.length ? [`size notices left for the next frame: ${deferred.length}`] : [])].join(' | '));
  await browser.close();
}

/** Chromium: a finger (touch input through the DevTools protocol) on the tall form, worked with whole hands. */
async function fingerRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  const doubleTap = async (locator, at) => {
    await tap(locator, at);
    await sleep(150);
    await tap(locator, at);
  };
  try {
    await page.goto(`${URL_}?level=2`);
    await ready(page);
    const form = await page.evaluate(() => `${document.getElementById('app').dataset.form} form${document.documentElement.hasAttribute('data-dj-touch') ? ', whole hands' : ''}`);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 1);
    await analysed(page, 'test-track.wav'); // its beat grid is there before it is loaded
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound);
    await tap(rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]'));
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await tap(page.locator('dj-deck[module="deck:A"] dj-button[name="play"] button'));
    check(name, 'a finger: Start sound, Load A and Play by taps', form === 'tall form, whole hands' && (await deckOf(page, 'deck:A')).playing, form);
    const level = page.locator('dj-master dj-knob[name="level"] .dj-c-body');
    const l0 = await control(page, 'master', 'level');
    await fingerDrag(cdp, await pointOn(level), 40);
    const l1 = await control(page, 'master', 'level');
    check(name, 'a finger drags the level sideways; the engine follows', l1 > l0 && Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(l1)) < 1e-12, `${l0} -> ${l1.toFixed(3)}`);
    await record(page);
    await doubleTap(level, 0.1);
    await sleep(500);
    const gains = await sentTo(page, 'master', 0, 'gain');
    check(name, 'a finger\'s double tap puts the level back to 0 dB; the engine hears only that', (await control(page, 'master', 'level')) === 0.5 && gains.length === 1 && gains[0] === 1, `sent ${JSON.stringify(gains)}`);
    const fader = page.locator('dj-crossfader dj-fader .dj-c-body');
    await fingerDrag(cdp, await pointOn(fader), -60);
    const x1 = await control(page, 'cross', 'value');
    await record(page);
    await doubleTap(fader, 0.9);
    await sleep(500);
    const xs = await sentTo(page, 'cross', 0, 'x');
    check(name, 'a finger drags the crossfader, and a double tap puts it back to the middle; the engine hears only that', x1 < 0.45 && (await control(page, 'cross', 'value')) === 0.5 && xs.length === 1 && xs[0] === 0.5, `dragged to ${x1.toFixed(3)}; the double tap sent ${JSON.stringify(xs)}`);
    await tap(page.getByRole('radio', { name: 'Sharp' }));
    check(name, 'a finger\'s tap on a choice (the curve, Sharp)', (await engineValue(page, 'cross', 0, 'curve')) === 1);
    const t = Date.now();
    await tap(page.locator('dj-deck[module="deck:A"] dj-wave[name="over"]'), 0.75);
    await sleep(400);
    const placed = (await deckOf(page, 'deck:A')).time;
    const aimed = await page.evaluate(() => { const k = window.patchdeck.rig.get('deck:A').deck.track; return k.t0 + 0.75 * (k.seconds - k.t0); }); // three quarters of the bar, from the bar start before the track
    check(name, 'a finger\'s tap on the whole-track bar moves the place', Math.abs(placed - aimed - (Date.now() - t) / 1000) < 1.5, `${placed.toFixed(2)} s of 20, the tap at ${aimed.toFixed(2)} s`);
  } catch (err) {
    check(name, 'the finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (finger run)', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/** The mean power of one band of what leaves module `id` over `ms`, from every reading of its last block meanwhile. */
const bandPower = (page, id, band, ms = 1500) => page.evaluate(([i, b, t]) => new Promise((resolve) => {
  const s = window.patchdeck.sound;
  const block = s.made.get(i).blocks.at(-1);
  let [sum, n] = [0, 0];
  const off = s.engine.on('r', () => {
    sum += s.engine.reading(block)[b] ** 2;
    n += 1;
  });
  setTimeout(() => (off(), resolve(sum / Math.max(1, n))), t);
}), [id, band, ms]);

/** The blocks of each module of the strip, and the crossfader's inputs, as the engine holds them. */
const strips = (page) => page.evaluate(() => {
  const s = window.patchdeck.sound;
  const kinds = Object.fromEntries(['eq:A', 'filter:A', 'ch:A', 'eq:B', 'filter:B', 'ch:B'].map((id) => [id, (s.made.get(id)?.blocks ?? []).map((b) => s.blocks.blocks[b].kind).join('+')]));
  const cross = s.made.get('cross').blocks[0];
  const level = (id) => s.made.get(id)?.blocks.at(-1) ?? -1;
  return { kinds, crossReads: s.blocks.inputs(cross).join() === [level('ch:A'), level('ch:B')].join(), refused: s.engine.refused, rejected: s.engine.rejected };
});

/** Level 3, the channel strip: every control of the EQ, the filter and the channel, the levels back and forth, pictures, the keyboard walk; a finger in Chromium. */
async function stripRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const key = async (sel, ...keys) => {
    await page.focus(`${sel} input`);
    for (const k of keys) await page.keyboard.press(k);
  };
  try {
    await page.goto(`${URL_}?level=3`);
    await ready(page);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 1);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await sleep(600);
    const s0 = await strips(page);
    const want = { 'eq:A': 'split', 'filter:A': 'filter', 'ch:A': 'gain+gain', 'eq:B': 'split', 'filter:B': 'filter', 'ch:B': 'gain+gain' };
    check(name, 'level 3: each strip is a split, a filter and two gains in the engine, and the crossfader reads the two channels', JSON.stringify(s0.kinds) === JSON.stringify(want) && s0.crossReads, JSON.stringify(s0));

    // --- the EQ: keys on Low, a Cut by a click and by Space, the halo of its band ---
    const eqLow = 'dj-eq[module="eq:A"] dj-knob[name="low"]';
    await key(eqLow, 'End');
    const lowTop = await engineValue(page, 'eq:A', 0, 'low');
    await key(eqLow, 'Home');
    const lowOff = await engineValue(page, 'eq:A', 0, 'low');
    await key(eqLow, 'Delete');
    check(name, 'the EQ\'s Low by keys: End is +3 dB, Home is off, Delete back to 0 dB; the engine follows', lowTop === gainOf(1) && lowOff === 0 && (await engineValue(page, 'eq:A', 0, 'low')) === 1, `${lowTop}, ${lowOff}`);
    await sleep(300);
    const open = await bandPower(page, 'eq:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    await sleep(100);
    const cut = await bandPower(page, 'eq:A', 'low');
    const kill = await engineValue(page, 'eq:A', 0, 'kill_low');
    await page.keyboard.press('Space');
    const back = await engineValue(page, 'eq:A', 0, 'kill_low');
    const depth = 10 * Math.log10(open / Math.max(cut, 1e-24));
    check(name, 'Cut Low (a click, then Space): the low band of what leaves the EQ falls by more than 30 dB (its mean power over 1.5 s), and comes back', kill === 1 && back === 0 && (await control(page, 'eq:A', 'cutLow')) === false && depth > 30, `${depth.toFixed(1)} dB down`);
    const halo = await page.evaluate(() => [...document.querySelectorAll('dj-eq[module="eq:A"] dj-knob[name="low"] .dj-lit')].map((n) => +getComputedStyle(n).getPropertyValue('--lv')));
    check(name, 'the Low knob\'s light is the low band after the EQ (lit while it plays)', halo.length === 1 && halo[0] > 0, JSON.stringify(halo));
    const eqMid = page.locator('dj-eq[module="eq:A"] dj-knob[name="mid"] .dj-c-body');
    await drag(page, eqMid, -40);
    const midDragged = await control(page, 'eq:A', 'mid');
    await wheelOn(page, eqMid);
    const midWheeled = await control(page, 'eq:A', 'mid');
    check(name, 'the EQ\'s Mid: a drag to the left lowers it, a notch of the wheel raises it a step; the engine follows', midDragged < 0.5 && Math.abs(midWheeled - midDragged - 0.025) < 1e-9 && (await engineValue(page, 'eq:A', 0, 'mid')) === gainOf(midWheeled), `${midDragged.toFixed(3)} -> ${midWheeled.toFixed(3)}`);
    const midClick = await doubleClickHeard(page, eqMid, ['eq:A', 'mid'], [0, 'mid'], 0.2);
    check(name, 'a double click on Mid: back to 0 dB, and the engine never hears the clicked place', midClick.home === 0.5 && midClick.double.every((g) => g === 1) && midClick.early.length === 0 && midClick.single.length === 1 && midClick.single[0] < 1, `double click sent ${JSON.stringify(midClick.double)}; one click sent ${JSON.stringify(midClick.single.map((g) => +g.toFixed(4)))}`);

    // --- the filter and Edge ---
    const filter = page.locator('dj-filter[module="filter:A"] dj-knob[name="filter"] .dj-c-body');
    await drag(page, filter, -60);
    const fv = await control(page, 'filter:A', 'filter');
    const fe = await engineValue(page, 'filter:A', 0, 'filter');
    const said = await page.getAttribute('dj-filter[module="filter:A"] dj-knob[name="filter"] input', 'aria-valuetext');
    check(name, 'the filter: a drag to the left makes a low-pass; the engine follows and the control says its cutoff', fv < 0.5 && Math.abs(fe - (fv - 0.5) * 2) < 1e-12 && /^Low pass \d/.test(said ?? ''), `${fv.toFixed(3)} -> ${fe.toFixed(3)}, "${said}"`);
    await sleep(400);
    const [shut, into] = await readingsOf(page, ['filter:A', 'eq:A']);
    check(name, 'the filter as a low-pass takes the high band of what reaches it down', shut.high < 0.5 * into.high, `high ${into.high.toExponential(2)} -> ${shut.high.toExponential(2)}`);
    const fClick = await doubleClickHeard(page, filter, ['filter:A', 'filter'], [0, 'filter'], 0.85);
    check(name, 'a double click on the filter: back to the middle, and the engine never hears the clicked place', fClick.home === 0.5 && fClick.double.every((v) => v === 0) && fClick.early.length === 0 && fClick.single.length === 1 && fClick.single[0] > 0, `double click sent ${JSON.stringify(fClick.double)}; one click sent ${JSON.stringify(fClick.single)}`);
    await key('dj-filter[module="filter:A"] dj-knob[name="filter"]', 'Delete');
    await sleep(400);
    const [mid, eqOut] = await readingsOf(page, ['filter:A', 'eq:A']); // one reading of both
    // The same samples: the same peak, and band levels within 1e-9 (each block's meter still remembers, in its last digits, the low-pass it measured before).
    check(name, 'the filter back in the middle: what leaves it reads as what reaches it (the same peak; band levels within 1e-9)', mid.frame === eqOut.frame && mid.peak === eqOut.peak && ['low', 'mid', 'high'].every((b) => Math.abs(mid[b] - eqOut[b]) <= 1e-9 * Math.max(eqOut[b], 1e-12)), `${JSON.stringify(mid)} / ${JSON.stringify(eqOut)}`);
    await key('dj-filter[module="filter:A"] dj-knob[name="edge"]', 'ArrowRight', 'Shift+ArrowRight');
    const edge = await control(page, 'filter:A', 'edge');
    check(name, 'Edge by keys: a step and a fine step; the engine follows', Math.abs(edge - 0.2275) < 1e-9 && (await engineValue(page, 'filter:A', 0, 'edge')) === edge, `${edge}`);

    // --- the channel: Gain, Level, the meter ---
    await key('dj-channel[module="ch:A"] dj-knob[name="gain"]', 'End');
    const top = await engineValue(page, 'ch:A', 0, 'gain');
    check(name, 'the channel\'s Gain at its top (End): exactly +3 dB in the engine', top === 10 ** (3 / 20), `${top}`);
    await key('dj-channel[module="ch:A"] dj-knob[name="gain"]', 'Delete');
    const levelRun = page.locator('dj-channel[module="ch:A"] dj-fader[name="level"] .dj-c-body');
    await drag(page, levelRun, 0, 60);
    const lv = await control(page, 'ch:A', 'level');
    check(name, 'the channel\'s Level: a drag down lowers it; the engine follows', lv < 1 && (await engineValue(page, 'ch:A', 1, 'gain')) === lv, `${lv.toFixed(3)}`);
    await wheelOn(page, levelRun, false);
    const lw = await control(page, 'ch:A', 'level');
    check(name, 'the channel\'s Level: a notch of the wheel down is a step', Math.abs(lv - lw - 0.025) < 1e-9 && (await engineValue(page, 'ch:A', 1, 'gain')) === lw, `${lv.toFixed(3)} -> ${lw.toFixed(3)}`);
    const lClick = await doubleClickHeard(page, levelRun, ['ch:A', 'level'], [1, 'gain'], 0.5);
    check(name, 'a double click on Level: back to the top (0 dB), and the engine hears only that', lClick.home === 1 && lClick.double.every((g) => g === 1) && lClick.early.length === 0 && lClick.single.length === 1 && lClick.single[0] < 1, `double click sent ${JSON.stringify(lClick.double)}; one click sent ${JSON.stringify(lClick.single.map((g) => +g.toFixed(4)))}`);
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'End');
    await sleep(500);
    const meter = await page.evaluate(() => ({ text: document.querySelector('dj-channel[module="ch:A"] dj-meter .dj-c-value').textContent, rms: window.patchdeck.rig.get('ch:A').rms }));
    check(name, 'the channel\'s meter says the engine\'s measured level', meter.rms > 0 && meter.text !== 'Off' && /dB$/.test(meter.text), `${meter.text} (RMS ${meter.rms?.toFixed(4)})`);
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'Home');
    await sleep(400);
    const silent = await reading(page, 'ch:A');
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'End');
    check(name, 'Level at the bottom (Home) lets nothing through', silent.low + silent.mid + silent.high < 1e-9, JSON.stringify(silent));

    // --- levels 2 and 3 while the track plays ---
    await page.getByRole('radio', { name: '2 Blend' }).click();
    await until(page, () => !window.patchdeck.sound.made.has('eq:A') && !window.patchdeck.sound.pending, null, 10000);
    const at2 = await strips(page);
    const playing2 = (await deckOf(page, 'deck:A')).playing;
    await page.getByRole('radio', { name: '3 Shape' }).click();
    await until(page, () => window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending, null, 10000);
    const at3 = await strips(page);
    const stats = await page.evaluate(() => window.patchdeck.sound.engine.stats());
    check(name, 'levels 3 -> 2 -> 3 while the track plays: the strips go and come back, nothing refused, no late block', playing2 && (await deckOf(page, 'deck:A')).playing && Object.values(at2.kinds).every((k) => k === '') && JSON.stringify(at3.kinds) === JSON.stringify(want) && at3.crossReads && at3.refused === 0 && at3.rejected === 0 && stats.late === 0, `late ${stats.late}, refused ${at3.refused}`);

    // --- fast music at level 3: no light flashes, the strips' pass strips and meters included, in two body colours and on the long and tall forms ---
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/beats-8.wav`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-8.wav'));
    for (const [colour, w, h] of [['Putty', 1280, 800], ['Olive', 1280, 800], ['Olive', 3440, 1080], ['Olive', 1080, 1920]]) {
      if ((await page.evaluate(() => document.documentElement.dataset.djTheme)) !== colour.toLowerCase()) {
        await page.click('#settings summary');
        await page.getByRole('radio', { name: colour }).click();
        await page.click('#settings summary');
      }
      await page.setViewportSize({ width: w, height: h });
      await sleep(500);
      const m = await flashCheck(page, name, 8, `level 3, ${colour}, ${w} by ${h}`);
      check(name, `level 3 (${colour}, ${w} by ${h}): the flashing measure read the four pass strips and the three meters`, m.passes === 4 && m.meter.meters === 3, `${m.passes} pass strips, ${m.meter.meters} meters (${m.meter.pixels} pixels)`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- pictures, targets, the keyboard walk ---
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(600);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await page.screenshot({ path: `${SHOTS}/${name}-level3-${w}x${h}.png`, fullPage: m.form !== 'long' });
      check(name, `level 3: no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `level 3: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 140);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const reached = new Set(stops.map((s) => s.where));
    check(name, 'level 3: keyboard walk: every stop shows its focus ring and every module of the strips is reached', bad.length === 0 && ['eq:A', 'filter:A', 'ch:A', 'eq:B', 'filter:B', 'ch:B'].every((w) => reached.has(w)), bad.join('; ') || `${stops.length} stops; ${[...reached].join(', ')}`);
  } catch (err) {
    check(name, 'the strip run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
    await page.screenshot({ path: `${SHOTS}/${name}-strip-failure.png` }).catch(() => {});
  }
  check(name, 'no script errors (strip run)', errors.length === 0, errors.join(' | '));
  await context.close();
  if (name === 'chromium') await stripFinger(name, browser);
  await browser.close();
}

/** A finger on level 3's strip, on the tall form (whole hands): a tap on Cut, a drag on an EQ band, a double tap on the filter. */
async function stripFinger(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await page.goto(`${URL_}?level=3`);
    await ready(page);
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    await tap(page.locator('dj-eq[module="eq:B"] dj-button[name="cut-high"] button'));
    check(name, 'a finger: a tap on Cut High (tall form, whole hands)', (await engineValue(page, 'eq:B', 0, 'kill_high')) === 1);
    const high = page.locator('dj-eq[module="eq:B"] dj-knob[name="high"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(high), -50);
    const hv = await control(page, 'eq:B', 'high');
    check(name, 'a finger drags High sideways; the engine follows', hv < 0.5 && (await engineValue(page, 'eq:B', 0, 'high')) === gainOf(hv), `${hv.toFixed(3)}`);
    const filter = page.locator('dj-filter[module="filter:B"] dj-knob[name="filter"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(filter), 60);
    const fv = await control(page, 'filter:B', 'filter');
    await record(page);
    await tap(filter, 0.15);
    await sleep(150);
    await tap(filter, 0.15);
    await sleep(500);
    const sent = await sentTo(page, 'filter:B', 0, 'filter');
    check(name, 'a finger drags the filter to a high-pass, and a double tap puts it back to the middle; the engine hears only that', fv > 0.5 && (await control(page, 'filter:B', 'filter')) === 0.5 && sent.length === 1 && sent[0] === 0, `dragged to ${fv.toFixed(3)}; the double tap sent ${JSON.stringify(sent)}`);
  } catch (err) {
    check(name, 'the strip finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (strip finger run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/**
 * A new version arrives while two pages are open (sw.js, main.js). It waits: the open pages keep the
 * version they were loaded with, and Start sound works in them. One page taps Update and reloads into
 * the new version. The other, now under the new service worker with the old files gone, is told so and
 * still starts its sound, since its engine was fetched when it loaded. The server sends max-age=600,
 * so the browser's own cache still holds the old page and scripts: the new version's offline copy must
 * be the new files all the same, byte for byte, and the app must open offline once that cache is gone.
 */
async function updateRun(name, type, launch, server) {
  // the new version: the packed app with every hashed file renamed, as a real change renames them
  const v2 = mkdtempSync(join(tmpdir(), 'patchdeck-v2-'));
  cpSync(here('dist'), v2, { recursive: true });
  const assets = join(v2, 'assets');
  const renames = readdirSync(assets).filter((f) => /\.(js|css|wasm)$/.test(f)).map((f) => [f, f.replace(/\.(js|css|wasm)$/, '.v2.$1')]);
  for (const [from, to] of renames) renameSync(join(assets, from), join(assets, to));
  for (const file of [join(v2, 'index.html'), join(v2, 'sw.js'), ...readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => join(assets, f))]) {
    const text = renames.reduce((t, [from, to]) => t.replaceAll(from, to), readFileSync(file, 'utf8'));
    writeFileSync(file, text.replace(/const VERSION = "([^"]+)"/, 'const VERSION = "$1-v2"'));
  }
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const open = async () => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL_);
    await ready(p);
    return p;
  };
  /** Taps Start sound; whether the sound started, and what the page says (or the technical words). */
  const start = async (p) => {
    await p.click('#start button');
    await until(p, () => !!window.patchdeck.sound || /could not start/.test(document.getElementById('status').textContent), null, 15000);
    return p.evaluate(() => [!!window.patchdeck.sound, window.patchdeck.problem || document.getElementById('status').textContent]);
  };
  try {
    const a = await open();
    await until(a, () => !!navigator.serviceWorker.controller, null, 15000);
    const b = await open();
    server.root = v2;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    const offered = await a.textContent('#status');
    const [aOn, aSaid] = await start(a);
    check(name, 'a new version waits: the open page offers Update, and Start sound works there', /new version/.test(offered) && aOn, `${aSaid}; "${offered}"`);
    const reloaded = a.waitForEvent('load');
    await a.click('#update button');
    await reloaded;
    await ready(a);
    const [a2On, a2Said] = await start(a);
    const kept = await a.evaluate(async () => (await caches.keys()).join(', '));
    check(name, 'Update: the page reloads into the new version, its sound starts, the old files are gone', a2On && /-v2$/.test(kept) && !kept.includes(','), `${a2Said}; kept: ${kept}`);
    const said = await b.textContent('#status');
    const [bOn, bSaid] = await start(b);
    check(name, 'a page left open while another took the update is told so, and its sound still starts', bOn && /updated in another tab/.test(said), `${bSaid}; "${said}"`);
    const held = await a.evaluate(async () => {
      const out = {};
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) {
          const sum = await crypto.subtle.digest('SHA-256', await (await cache.match(req)).arrayBuffer());
          out[decodeURIComponent(new URL(req.url).pathname)] = Array.from(new Uint8Array(sum), (x) => x.toString(16).padStart(2, '0')).join('');
        }
      }
      return out;
    });
    const stale = Object.entries(held).filter(([path, sum]) => sum !== state(join(v2, path.endsWith('/') ? `${path}index.html` : path)).sha256);
    check(name, 'Update: the offline copy is the new version, byte for byte, although the browser kept the old files (max-age=600)', Object.keys(held).length > 0 && stale.length === 0, stale.length ? `old in the new copy: ${stale.map(([p]) => p).join(', ')}` : `${Object.keys(held).length} files`);
    if (name === 'chromium') {
      // as when the ten minutes have run out: the browser's HTTP cache emptied, then no network
      await (await context.newCDPSession(a)).send('Network.clearBrowserCache');
      await context.setOffline(true);
      await a.reload().catch(() => {});
      const opened = await ready(a).then(() => true, () => false);
      await context.setOffline(false);
      check(name, 'after the update, with the browser\'s HTTP cache emptied: the app opens offline', opened);
    }
  } catch (err) {
    check(name, 'the update run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (update run)', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.root = here('dist');
  rmSync(v2, { recursive: true, force: true });
}

if (!existsSync(here('dist/index.html'))) throw new Error('build the app first: npm run build');
makeFiles();
const server = await serve(PORT, undefined, 'max-age=600'); // as GitHub Pages sends
try {
  const want = (n) => !browsers.length || browsers.includes(n);
  const part = (p) => !parts.length || parts.includes(p);
  const quiet = { chromium: { args: ['--mute-audio'] }, firefox: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } };
  if (want('chromium')) {
    if (part('audio')) await audioRun('chromium', chromium, quiet.chromium);
    if (part('finger')) await fingerRun('chromium', chromium, quiet.chromium);
    if (part('update')) await updateRun('chromium', chromium, quiet.chromium, server);
    if (part('strip')) await stripRun('chromium', chromium, quiet.chromium);
    if (part('waves')) await wavesRun('chromium', chromium, quiet.chromium);
  }
  if (want('firefox')) {
    if (part('audio')) await audioRun('firefox', firefox, quiet.firefox);
    if (part('update')) await updateRun('firefox', firefox, quiet.firefox, server);
    if (part('strip')) await stripRun('firefox', firefox, quiet.firefox);
    if (part('waves')) await wavesRun('firefox', firefox, quiet.firefox);
  }
  if (want('webkit') && part('page')) await pageRun('webkit', webkit);
} finally {
  server.close();
}
mkdirSync(here('tests/results'), { recursive: true });
writeFileSync(here('tests/results/browser.json'), `${JSON.stringify(results, null, 1)}\n`);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
