// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the parts of the browser tests share (run.mjs gives it to each as `h`): the test files they play, how a page is opened with
// a desk on it, the way to a control that stands in a sheet, what the page and its engine say, hands (mouse, wheel, finger, keys),
// and the measures of flashing and of targets.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIGHT_FLOOR_DB } from '../../src/levels.js';
import { wavHeader } from '../../src/take.js';
import { MATCH, beatTrack } from '../beat-track.mjs';
import { setupOf } from '../desks.mjs';
import { judge, lightsOver } from './lights.mjs';
import { item, pictureOfFailure } from './queue.mjs';

const here = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const PORT = Number(process.env.PATCHDECK_TEST_PORT ?? 8892); // another port lets a second worktree's run stand beside this one
const URL_ = `http://127.0.0.1:${PORT}/`;
const FILES = here('tests/results/files');
const SHOTS = here('_shots');
const CACHE = 'max-age=600'; // as GitHub Pages sends
const GENESIS = 'D:/Projects/Bussiness Projects/beginning of life/code/output/genesis-rust-v0.1.0/genesis.wav';
/** A file name as long as a real library's (113 characters before its extension): a deck's title must not grow the desk. */
const LONG_NAME = 'Somebody and Somebody Else - A Really Quite Long Track Title From A Real Library (Extended Club Mix, 2026 Remaster).wav';
/** PATCHDECK_SHOTS=1: the pictures of every size are written to _shots/. No check reads one; every size is laid out and measured without them too. */
const WRITE_SHOTS = process.env.PATCHDECK_SHOTS === '1';

/** One check of the part that calls it (queue.mjs, item). A failed one saves a picture of each page its browser has open. */
function check(browser, name, ok, detail = '') {
  const here = item();
  here.results.push({ browser, check: name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${browser} (${here.part}, ${((Date.now() - here.started) / 1000).toFixed(1)} s): ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) pictureOfFailure(`${SHOTS}/failed/${browser}-${here.part}-${here.results.length}`);
}

/** Firefox and WebKit make no picture higher than this (px). */
const HIGHEST = 32767;
/** A picture of the page (or of one element of it) as _shots/`file`.png, where pictures are asked for: of a whole page too high for one, what the window shows. */
const shot = async (target, file, options = {}) => {
  if (!WRITE_SHOTS) return;
  const fullPage = !!options.fullPage && (await target.evaluate(() => document.documentElement.scrollHeight)) <= HIGHEST;
  await target.screenshot({ path: `${SHOTS}/${file}.png`, ...options, ...(options.fullPage && { fullPage }) });
};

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
  return Buffer.concat([wavHeader({ format: 's16', sampleRate: sr, frames: n }), data]);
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
  cpSync(`${FILES}/${MATCH[0].name}`, `${FILES}/${LONG_NAME}`); // the levels run's deck A: the same track under a long name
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
/**
 * Waits until the page has started. In a part that runs beside others the page's warning of a busy audio thread is off
 * (the settings table's warnShare): there the thread waits for the other browsers too, and the warning's three lines
 * would make the header taller than it is when the part runs alone. (No check of those parts is about the warning.)
 */
const ready = async (page) => {
  await page.waitForFunction(() => window.patchdeck?.ready, null, { timeout: 20000 });
  if (!item()?.alone) await page.evaluate(() => void (window.patchdeck.row.warnShare = Infinity));
};
/**
 * The files whose address matches `re` are out of the page's reach, until the function it gives is called. The page's own fetch
 * says so: what the service worker asks for in Firefox passes no route of Playwright's. @returns {Promise<() => Promise<void>>}
 */
const outOfReach = async (page, re) => {
  await page.evaluate((src) => {
    const real = window.fetch;
    window.fetch = (url, init) => (new RegExp(src).test(String(url)) ? Promise.reject(new TypeError('no network')) : real(url, init));
    window.inReach = () => (window.fetch = real);
  }, re.source);
  return () => page.evaluate(() => void window.inReach());
};
const until = (page, fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms });
const rowOf = (page, name) => page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: name.replace(/\.[^.]+$/, '') }) }); // the list leaves a file's ending out
/** What a track's row says before its loudness ("…, loudness −14.3 LUFS" comes last); null for a row that says no loudness. */
const beforeLoudness = (row) => /^(.*), loudness −\d+\.\d LUFS$/.exec(row ?? '')?.[1] ?? null;
const msg = (page) => page.locator('pd-tracks [name="msg"]').textContent();
/** Waits until the list's message matches `re`, and gives it. */
const told = async (page, re) => (await until(page, (src) => new RegExp(src).test(document.querySelector('pd-tracks [name="msg"]').textContent), re.source), msg(page));
const names = (page) => page.$$eval('pd-tracks li .pd-tr-name', (els) => els.map((e) => e.textContent));
const control = (page, id, name) => page.evaluate(([i, n]) => window.patchdeck.rig.get(i)?.controls[n], [id, name]);
/** The value the engine holds for `name` of block k of module `id`; k "out" is the engine's output (block 0: the headphones). */
const engineValue = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; return s.blocks.value(kk === 'out' ? 0 : s.made.get(i).blocks[kk], n); }, [id, k, name]);
/** The readings of several modules' last blocks, from one message of the engine. */
const readingsOf = (page, ids) => page.evaluate((list) => { const s = window.patchdeck.sound; return list.map((i) => s.engine.reading(s.made.get(i).blocks.at(-1))); }, ids);
const reading = (page, id, k = -1) => page.evaluate(([i, kk]) => { const s = window.patchdeck.sound; const b = s.made.get(i).blocks; return s.engine.reading(b.at(kk)); }, [id, k]);
/** A deck as the page has it: its place in beats and in seconds of the track, its tempo, its beat grid, its cue point (beats and seconds). */
const deckOf = (page, id) => page.evaluate((i) => { const d = window.patchdeck.rig.get(i)?.deck; return d && { title: d.track.title, loaded: d.track.loaded, seconds: d.track.seconds, beat: d.beat, time: d.time, bpm: d.bpm, grid: d.grid, analysed: d.track.analysed, cue: d.cue, cueTime: d.track.t0 + (d.cue * 60) / d.track.bpm, playing: d.playing }; }, id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Waits until `fn` holds in the page, at most `ms`: the pause this step was always given, so a page that answers later
 * than that fails its check as before. (until() is for a state the run cannot go on without.)
 */
const soon = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms }).catch((err) => {
  if (err.name !== 'TimeoutError') throw err;
});
/** Waits until the page has drawn: a module follows the rig once a frame, and one that comes into view is drawn from the frame after it is seen. */
const drawn = (page) => page.evaluate(() => new Promise((done) => {
  let left = 4;
  const frame = () => ((left -= 1) ? requestAnimationFrame(frame) : done());
  requestAnimationFrame(frame);
}));
// --- states the page is waited for, as soon() and until() take them ---
/** The status region (what a screen reader hears) holds these words. */
const SAID = (words) => (document.querySelector('[role="status"].dj-sr')?.textContent ?? '').includes(words);
/** The engine has this value for a control of module `id`'s first block. */
const HEARS = ([id, name, value]) => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get(id).blocks[0], name) === value; };
/**
 * What PLAYS and STANDS take: the deck, and a name of the wait's own for the reading they keep between two polls, so
 * that a wait compares only readings it took itself (one a wait before it left, such as the place where a deck stood
 * before Cue moved it, held a later wait at its first poll).
 */
let waits = 0;
const waitOn = (id) => [id, (waits += 1)];
/** The deck plays in the engine: its place has moved between two readings. Takes waitOn(id). */
const PLAYS = ([id, wait]) => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get(id).blocks[0]); const read = (window.waitRead ??= {}); const was = read[wait]; read[wait] = { frame: r.frame, position: r.position }; return !!was && r.frame > was.frame && r.position > was.position; };
/** The deck stands in the engine: it is paused, and its place is the same in two readings. Takes waitOn(id). */
const STANDS = ([id, wait]) => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get(id).blocks[0]); const read = (window.waitRead ??= {}); const was = read[wait]; if (r.frame !== was?.frame) read[wait] = { frame: r.frame, position: r.position }; return !window.patchdeck.rig.get(id).deck.playing && !!was && r.frame > was.frame && r.position === was.position; };
/** The deck stands at its cue point in the engine: it is paused, and the engine's place is within 1 ms of the cue point. */
const CUED = (id) => { const p = window.patchdeck; const d = p.rig.get(id).deck; const t = d.track; return !d.playing && Math.abs(p.sound.engine.reading(p.sound.made.get(id).blocks[0]).position / t.sampleRate - (t.t0 + (d.cue * 60) / t.bpm)) < 0.001; };
/**
 * An init script: notes in the page whether Update was offered (#update shown), as window.offered, and calls the test's
 * offerSeen where it exposed one, so that offers are counted across loads.
 */
const OFFERS = () => {
  window.offered = false;
  new MutationObserver((list) => {
    if (window.offered || !list.some((m) => m.target.id === 'update' && !m.target.hidden)) return;
    window.offered = true;
    window.offerSeen?.();
  }).observe(document, { subtree: true, attributeFilter: ['hidden'] });
};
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
  const state = await page.evaluate((i) => window.patchdeck.analyses.state(i), id);
  if (state === 'failed') console.log(`     ${item().browser} ${item().part}: the analysis of ${name} failed: ${await page.evaluate(() => window.patchdeck.analyses.problem)}`);
  return state;
};

/** A mouse drag by (dx, dy) from a place on the element (`at`: 0 to 1 across it, the middle by default), scrolled into view. */
async function drag(page, locator, dx, dy = 0, at = 0.5) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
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
  await locator.evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  const box = await locator.boundingBox();
  return { x: box.x + box.width * at, y: box.y + box.height / 2 };
}

/** One notch of the wheel (up, or down), after the pointer has rested on the element (the kit waits about a third of a second). */
async function wheelOn(page, locator, up = true) {
  const p = await pointOn(locator);
  await page.mouse.move(p.x, p.y);
  await sleep(450); // the rest itself: the wheel is the control's once the pointer has rested on it for 350 ms
  await page.mouse.wheel(0, up ? -100 : 100);
  await sleep(100); // a window: the notch's step lands in it, or, where a notch must do nothing, nothing does
}

/** A finger's drag through the DevTools protocol (Chromium): real touch input, the browser's own pointer events and capture. Taps use page.touchscreen. */
async function fingerDrag(cdp, { x, y }, dx, dy = 0, steps = 12) {
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, id: 1 })) });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) {
    await sleep(12); // as fast as a quick hand
    await send('touchMove', [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }]);
  }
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
/** The values sent to `name` of block k of module `id` since record(); k "out" is the engine's output (block 0). */
const sentTo = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; const b = kk === 'out' ? 0 : s.made.get(i).blocks.at(kk); return s.testSent.filter((m) => m[0] === b && m[1] === n).map((m) => m[2]); }, [id, k, name]);

/**
 * A double click near one end of a continuous control that goes back to its default: what the engine
 * heard (DESIGN.md section 2: the sound must not pass through the tapped value on its way to the
 * default). Then a single click there: the engine hears it once no second click can come.
 */
async function doubleClickHeard(page, locator, [id, controlName], [k, name], at) {
  const p = await pointOn(locator, at);
  await record(page);
  await page.mouse.dblclick(p.x, p.y);
  await sleep(500); // past the 350 ms in which a second click may come: all the two clicks sent, and nothing after it
  const double = await sentTo(page, id, k, name);
  const home = await control(page, id, controlName);
  await record(page);
  await page.mouse.click(p.x, p.y);
  const early = await sentTo(page, id, k, name);
  await sleep(500); // as above: the single click is sent once no second can come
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

/**
 * Every target under the size the form asks for (44 px, 56 px where whole hands work it): keys, the continuous controls, the settings summary, the list's boxes (their labels are their targets).
 * `within`: only those inside elements it matches (the modules a part is about).
 */
const smallTargets = (page, within = '') => page.evaluate((w) => {
  const min = document.documentElement.hasAttribute('data-dj-touch') ? 56 : 44;
  const small = [];
  let n = 0;
  for (const el of document.querySelectorAll('button:not(.dj-native), dj-knob, dj-fader, dj-place, summary, input[type=checkbox]')) {
    if (w && !el.closest(w)) continue;
    const target = el.matches('input') ? (el.closest('label') ?? el) : el;
    if (!target.getClientRects().length || target.closest('[hidden], [inert]')) continue;
    n += 1;
    const r = target.getBoundingClientRect();
    if (Math.min(r.width, r.height) < min - 0.5) small.push(`${el.getAttribute('aria-label') ?? target.localName}: ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { min, n, small };
}, within);

/**
 * Plays `rate` events a second on both songs, and checks the flashing
 * limits (lights.mjs): no light longer than 80 px moves its luminance by 0.1 or more, and the lights
 * that flash more than three times a second cover less than a quarter of a 10 degree field.
 */
async function flashCheck(page, name, rate, where) {
  await analysed(page, `beats-${rate}.wav`); // its analysis rebuilds the decks: it comes before the measurement
  await onto(page, { A: `beats-${rate}.wav`, B: `beats-${rate}.wav` });
  await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => window.patchdeck.rig.get(d).play(true)));
  // both from the start, so the 12 s tracks cannot end while the lights are read
  await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
  await sleep(1500); // the lights settle: their slow stages follow the seek by time
  const m = await lightsOver(page, 3);
  const { ok, detail } = judge(m);
  check(name, `no flashing with ${rate} events a second (${where})`, ok, detail);
  return m;
}

/** Every Tab stop from the top: what it is, whether it shows its focus ring, and which module or part it is in. */
async function keyboardWalk(page, most = 90) {
  await page.evaluate(() => {
    // start from the top of the page in every browser: a stop that is there for a moment only. Firefox starts Tab from where
    // an earlier click left the selection (a panel's summary, which the walk then missed), so no selection stays
    getSelection()?.removeAllRanges();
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
      const where = el.closest('[module]')?.getAttribute('module') ?? (el.closest('dialog')?.id || (el.closest('.pd-bar') ? 'bar' : el.closest('.pd-dock') ? 'row' : '?'));
      const named = (range ?? kit)?.getAttribute('name') ?? ''; // a module's controls are told apart by their names
      return { kind, where, ring: !!ring, shown: r.width > 0 && r.height > 0 && !el.closest('[inert]'), id: `${where}|${kind}|${named}|${range?.getAttribute('label') ?? el.getAttribute('aria-label') ?? (el.labels?.[0] ?? el).textContent?.trim().slice(0, 24)}` };
    });
    if (!stop) continue;
    if (stops.some((s) => s.id === stop.id)) break; // round once
    stops.push(stop);
  }
  return stops;
}

/**
 * A copy of the built app, or of another version's copy, that is another version: its index names another script, which says `tag`.
 * @param {string} tag @param {string} [from]
 */
function newVersion(tag, from = here('dist')) {
  const to = mkdtempSync(join(tmpdir(), `patchdeck-${tag}-`));
  cpSync(from, to, { recursive: true });
  const assets = join(to, 'assets');
  const renames = readdirSync(assets).filter((f) => /\.(js|css|wasm)$/.test(f)).map((f) => [f, f.replace(/\.(js|css|wasm)$/, `.${tag}.$1`)]);
  for (const [was, now] of renames) renameSync(join(assets, was), join(assets, now));
  for (const file of [join(to, 'index.html'), join(to, 'sw.js'), ...readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => join(assets, f))]) {
    const text = renames.reduce((t, [was, now]) => t.replaceAll(was, now), readFileSync(file, 'utf8'));
    writeFileSync(file, text.replace(/const VERSION = "([^"]+)"/, `const VERSION = "$1-${tag}"`));
  }
  return to;
}

/** The mean power of one band (or 'rms': of all of it) of what leaves module `id` over `ms`, from every reading of its last block meanwhile. */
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

/** The mean RMS level of what leaves the master (the engine's output block) over `ms`, from its readings. */
const mixLevel = (page, ms = 1000) => page.evaluate((t) => new Promise((resolve) => {
  const s = window.patchdeck.sound;
  let [sum, n] = [0, 0];
  const off = s.engine.on('r', () => {
    sum += s.engine.reading(0).rms ** 2;
    n += 1;
  });
  setTimeout(() => (off(), resolve(Math.sqrt(sum / Math.max(1, n)))), t);
}), ms);

// --- the way to things on the new page -------------------------------------------------------------------------------
/**
 * Opens the app with desk `n` of tests/desks.mjs (0: the one a first visit has), past the first screen, with the sound on if `sound`.
 * @param {any} page @param {number} [n] @param {{ sound?: boolean, path?: string }} [o]
 */
const open = async (page, n = 0, { sound = true, path = '' } = {}) => {
  await page.goto(`${URL_}${path}`);
  await ready(page);
  if (sound) {
    await page.evaluate(() => { const p = document.getElementById('first-play'); p?.addEventListener('click', (e) => (e.stopImmediatePropagation(), window.patchdeck.startSound().catch(() => {})), { capture: true, once: true }); });
    await page.click('#first-play'); // a real press: the browser lets the sound begin; no song with it
    await until(page, () => window.patchdeck.sound && !window.patchdeck.sound.pending);
  }
  await page.evaluate((setup) => {
    document.getElementById('first').hidden = true;
    document.getElementById('frame').inert = false;
    if (setup) window.patchdeck.useSetup(setup, { take: true });
  }, n ? setupOf(n) : null);
  if (sound) await page.evaluate(() => window.patchdeck.sound.follow());
};

/**
 * Brings a control in sight the way a hand does: its part in the row, the key that opens its sheet, the page of the sheet.
 * @param {any} page @param {string} module @param {string} [part] The control's name; none: the module itself. @returns {Promise<any>} its locator
 */
const reach = async (page, module, part = '') => {
  const css = `[module="${module}"]${part ? ` [name="${part}"]` : ''}`;
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`nothing is ${sel}`);
    const click = (/** @type {any} */ k) => k.click();
    for (const open of [...document.querySelectorAll('dialog[open]')].reverse()) if (!open.contains(el)) /** @type {any} */ (open).close();
    const section = el.closest('#desk > [data-part]');
    if (section) window.patchdeck.frame.show(section.dataset.part);
    const sheets = [];
    for (let d = el.closest('dialog'); d; d = d.parentElement?.closest('dialog')) sheets.unshift(d);
    for (const d of sheets) {
      if (!d.open) click(d.id ? document.querySelector(`[data-opens="${d.id}"]`) : [...d.parentElement.closest('.dj-module').querySelectorAll(`[data-opens="${d.getAttribute('name')}"]`)][0]);
      const at = el.closest('.pd-page');
      const tabs = d.querySelector('.pd-tabs');
      if (at?.dataset.page && tabs && d.contains(at) && at.hidden) (tabs.value = at.dataset.page), tabs.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, css);
  const locator = page.locator(css).first();
  await locator.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  return locator;
};
/** Closes every sheet. */
const shut = (page) => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].reverse().forEach((d) => d.close()));
/** Puts songs of the list onto the songs of the desk, as picking them does: { A: 'name', B: 'name' }. */
const onto = async (page, songs) => {
  for (const [letter, name] of Object.entries(songs)) {
    await page.evaluate(([deck, n]) => window.patchdeck.loadOnto([...window.patchdeck.tracks.list.values()].find((e) => e.name === n).id, deck), [`deck:${letter}`, name]);
    await until(page, (deck) => window.patchdeck.rig.get(deck).deck.track.loaded, `deck:${letter}`);
  }
};
/** Adds files to the songs. */
const addFiles = async (page, files) => {
  await page.locator('#tracks input[name="pick"]').setInputFiles([files].flat().map((f) => (f.includes('/') ? f : `${FILES}/${f}`)));
};

/** What each part is given. */
export const h = { here, PORT, URL_, FILES, SHOTS, CACHE, GENESIS, LONG_NAME, WRITE_SHOTS, check, HIGHEST, shot, wavOf, wav, beats, RATES, makeFiles, state, ready, outOfReach, until, rowOf, beforeLoudness, msg, told, names, control, engineValue, readingsOf, reading, deckOf, sleep, soon, drawn, SAID, HEARS, waitOn, PLAYS, STANDS, CUED, OFFERS, idOf, analysed, drag, pointOn, wheelOn, fingerDrag, record, sentTo, doubleClickHeard, crowdedNumbers, smallTargets, flashCheck, keyboardWalk, newVersion, bandPower, mixLevel, open, reach, shut, onto, addFiles, MATCH, beatTrack, setupOf, judge, lightsOver, item };
export { CACHE, PORT, SHOTS, WRITE_SHOTS, URL_, FILES, check, here, makeFiles };
