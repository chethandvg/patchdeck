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
// are untouched; pictures at 320, 390 and 1280 px and on the long and tall forms, with no sideways
// scroll and no target under 44 px (56 px on the long and tall forms) and the master Level's
// numbers apart; a keyboard walk; reduced motion; the offline load after a first visit; a new
// version arriving while pages are open; no script errors. In Chromium also a finger (touch input)
// on the tall form. WebKit on Windows has no audio, so there only the page, its pictures, its
// targets and its message are checked. Results: tests/results/browser.json; pictures: _shots/.
// Usage: npm run build && node tests/browser/run.mjs [chromium] [firefox] [webkit] [audio] [finger] [update] [page]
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
import { serve } from '../../scripts/serve.mjs';
import { judge, lightsOver } from './lights.mjs';

const here = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const PORT = 8892;
const URL_ = `http://127.0.0.1:${PORT}/`;
const FILES = here('tests/results/files');
const SHOTS = here('_shots');
const GENESIS = 'D:/Projects/Bussiness Projects/beginning of life/code/output/genesis-rust-v0.1.0/genesis.wav';
const SIZES = [[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920]];
const PARTS = ['audio', 'finger', 'update', 'page'];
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
const deckOf = (page, id) => page.evaluate((i) => { const d = window.patchdeck.rig.get(i)?.deck; return d && { title: d.track.title, loaded: d.track.loaded, seconds: d.track.seconds, beat: d.beat, playing: d.playing }; }, id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A mouse drag by (dx, dy) from a place on the element (`at`: 0 to 1 across it, the middle by default). */
async function drag(page, locator, dx, dy = 0, at = 0.5) {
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
  for (const deck of ['deck:A', 'deck:B']) {
    if ((await deckOf(page, deck)).title !== `beats-${rate}`) {
      await rowOf(page, `beats-${rate}.wav`).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => window.patchdeck.rig.get(d).deck.track.title === t && window.patchdeck.rig.get(d).deck.track.loaded, [deck, `beats-${rate}`]);
    }
    if (!(await deckOf(page, deck)).playing) await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
  }
  await sleep(1500); // the lights settle
  const { ok, detail } = judge(await lightsOver(page, 3));
  check(name, `no flashing with ${rate} events a second (${where})`, ok, detail);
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
      const r = (range ?? el).getBoundingClientRect();
      const kind = power ? 'power switch' : el.matches('input[type=checkbox]') ? 'checkbox' : el.localName === 'summary' ? 'summary' : el.classList.contains('pd-key') ? 'list key' : (kit ?? el).localName;
      const where = el.closest('[module]')?.getAttribute('module') ?? (el.closest('pd-tracks') ? 'tracks' : el.closest('.pd-top') ? 'header' : '?');
      return { kind, where, ring: !!ring, shown: r.width > 0 && r.height > 0 && !el.closest('[inert]'), id: `${where}|${kind}|${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24)}` };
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

    // --- start, load, play ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    check(name, 'one Start tap starts the sound', true, await page.evaluate(() => `${window.patchdeck.sound.ctx.sampleRate} Hz, module handed over as ${window.patchdeck.sound.engine.handoff}`));
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    const a0 = await deckOf(page, 'deck:A');
    check(name, 'load a generated test track onto deck A', a0.title === 'test-track' && Math.abs(a0.seconds - 20) < 0.01, `${a0.seconds.toFixed(3)} s`);
    const over = await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.columns);
    check(name, 'the whole-track overview is measured', over === 800, `${over} columns`);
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

    // --- the place in the track ---
    const bar = page.locator('dj-deck[module="deck:A"] dj-wave[name="over"]');
    const bb = await bar.boundingBox();
    await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2);
    await sleep(600);
    const placed = await deckOf(page, 'deck:A');
    const heard = (await reading(page, 'deck:A')).position / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    check(name, 'a tap on the whole-track bar moves the place (deck and engine agree)', Math.abs(placed.beat - 10.5) < 1.5 && Math.abs(heard - placed.beat) < 0.3, `deck ${placed.beat.toFixed(2)} s, engine ${heard.toFixed(2)} s`);
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const k0 = (await deckOf(page, 'deck:A')).beat;
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await sleep(100);
    const k1 = (await deckOf(page, 'deck:A')).beat;
    const said = await page.getAttribute('dj-deck[module="deck:A"] dj-wave[name="over"] input', 'aria-valuetext');
    check(name, 'the arrow keys move the place a second each, said in minutes and seconds', k1 - k0 > 4.5 && k1 - k0 < 6, `${(k1 - k0).toFixed(2)} s; "${said}"`);
    // The wheel moves the place only while the slider has the focus: a seek is heard.
    const wheelPlace = async () => {
      const [b0, t] = [(await deckOf(page, 'deck:A')).beat, Date.now()];
      await wheelOn(page, bar);
      await sleep(200);
      return (await deckOf(page, 'deck:A')).beat - b0 - (Date.now() - t) / 1000; // what the wheel added to the music's own run
    };
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const focusedJump = await wheelPlace();
    await page.evaluate(() => document.activeElement?.blur());
    const restedJump = await wheelPlace();
    check(name, 'the place: one notch of the wheel is a second while it has the focus, and nothing when it has not', Math.abs(focusedJump - 1) < 0.35 && Math.abs(restedJump) < 0.35, `with the focus ${focusedJump.toFixed(2)} s, without ${restedJump.toFixed(2)} s`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    await page.keyboard.press('Home'); // the 20 s track plays on from its start, through level 2's checks

    // --- Cue: paused away from the cue point, Cue sets the cue point at the exact place (a track has
    // no beat grid yet, so never at the nearest second); while playing, Cue goes back there and waits ---
    const playKey = 'dj-deck[module="deck:A"] dj-button[name="play"] button';
    const cueKey = 'dj-deck[module="deck:A"] dj-button[name="cue"] button';
    const heardAt = async () => (await reading(page, 'deck:A')).position / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    await sleep(1300);
    await page.click(playKey); // pause
    await sleep(300);
    const stopped = (await deckOf(page, 'deck:A')).beat;
    await page.click(cueKey);
    await sleep(300);
    const cueAt = await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.cue);
    const cueHeard = await heardAt();
    check(name, 'Cue while paused: the cue point is the exact place where the deck stopped, and the engine is there', Math.abs(cueAt - stopped) < 1e-6 && Math.abs(cueHeard - cueAt) < 0.001, `paused at ${stopped.toFixed(4)} s; cue point ${cueAt.toFixed(4)} s; engine ${cueHeard.toFixed(4)} s`);
    await page.click(playKey);
    await sleep(1000);
    await page.click(cueKey); // while playing: back to the cue point, and wait there
    await sleep(400);
    const cued = await deckOf(page, 'deck:A');
    const cuedHeard = await heardAt();
    check(name, 'Cue while playing: back to the cue point, and it waits there', !cued.playing && Math.abs(cued.beat - cueAt) < 0.01 && Math.abs(cuedHeard - cueAt) < 0.05, `deck ${cued.beat.toFixed(4)} s, engine ${cuedHeard.toFixed(4)} s, cue point ${cueAt.toFixed(4)} s, playing ${cued.playing}`);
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
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(400);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, form: document.getElementById('app').dataset.form }));
      await page.screenshot({ path: `${SHOTS}/${name}-${w}x${h}.png`, fullPage: m.form !== 'long' });
      check(name, `no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw, `${m.sw} / ${m.cw}`);
      const t = await smallTargets(page);
      check(name, `no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
  } catch (err) {
    check(name, 'the run finished', false, err.message.split('\n')[0]);
  }
  check(name, 'no script errors', errors.length === 0, errors.join(' | '));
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
    const placed = (await deckOf(page, 'deck:A')).beat;
    check(name, 'a finger\'s tap on the whole-track bar moves the place', Math.abs(placed - 15 - (Date.now() - t) / 1000) < 1.5, `${placed.toFixed(2)} s of 20`);
  } catch (err) {
    check(name, 'the finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (finger run)', errors.length === 0, errors.join(' | '));
  await browser.close();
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
  }
  if (want('firefox')) {
    if (part('audio')) await audioRun('firefox', firefox, quiet.firefox);
    if (part('update')) await updateRun('firefox', firefox, quiet.firefox, server);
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
