// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder's file (take.js) and the visuals' picture (picture.js), in Node. A take of the real engine's
// master (a level 3 desk on the WebAssembly engine, 65 s with seeks, pauses, crossfader and level moves),
// pushed in random pieces as the tap sends them: the float file equals the master bit for bit, the 16-bit file
// equals signal-core's writer (through the engine's eng_wav16) piece by piece, and reads back within its
// rounding; a gap and a double are counted; storage that runs out at 50 random places leaves a valid file of
// whole frames whose start is exact, and a 16-bit take's last piece is what its stated length makes; the WAV
// limit stops a take; a take whose page closed is mended. The picture moves only while its source sounds; another
// picture or source cross-fades; a part of 96 px changes no faster on a big screen than on the desk.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { TakeWriter, frameBytes, headerBytes, maxFrames, readHeader, recover, wavHeader } from '../../src/take.js';
import { roomWords, sizeWords } from '../../src/units.js';
import { desk, tone, until } from './node-engine.mjs';
import { compareTake, writer16 } from '../browser/compare.mjs';

const SR = 48000;

test('the browser check of a take: found in the capture past any number of jumps of the clock; a frame the capture lost, or one wrong sample, is told', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'patchdeck-take-'));
  try {
    const wav = join(dir, 'take.wav');
    const data = Float32Array.from({ length: 2 * 5000 }, (_, i) => Math.sin(i));
    const [frames, from] = [3000, 1000];
    const file = Buffer.concat([wavHeader({ format: 'f32', sampleRate: SR, frames }), Buffer.from(data.slice(2 * from, 2 * (from + frames)).buffer)]);
    writeFileSync(wav, file);
    // the engine began at context frame 200, the capture at 456 (engine frame 256): the take at engine frame 1256
    const capture = { first: 456, frames: 5000, gaps: 0, origin: 200, origin0: 200, skipped: 0, data };
    const told = async (/** @type {Partial<typeof capture>} */ more = {}) => {
      const { compared, differ, missing } = await compareTake({ wav, capture: { ...capture, ...more }, firstFrame: 1256 });
      return [compared, differ, missing];
    };
    assert.deepEqual(await told(), [6000, 0, 0]);
    assert.deepEqual(await told({ gaps: 8, skipped: 3072, origin: 3272 }), [6000, 0, 0], 'eight jumps: the engine rendered nothing there either');
    for (const lost of [{ gaps: 1, skipped: 128 }, { gaps: 2, skipped: 512, origin: 584 }, { gaps: 1, skipped: NaN, origin: 328 }]) assert.deepEqual(await told(lost), [0, -1, 0], 'the capture lost what the engine rendered');
    assert.deepEqual(await told({ frames: 3900, data: data.slice(0, 7800) }), [0, -1, 100], 'the capture ended before the take');
    file.writeFloatLE(0.123, file.length - 4);
    writeFileSync(wav, file);
    assert.deepEqual(await told(), [6000, 1, 0]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A file in memory with the face of a take's file; `cap` bytes at most, then storage is full (a write past it writes up to it when `partial`). */
function memoryFile({ cap = Infinity, partial = false } = {}) {
  let bytes = new Uint8Array(1 << 16);
  let size = 0;
  const grow = (n) => {
    if (n <= bytes.length) return;
    const b = new Uint8Array(Math.max(n, 2 * bytes.length));
    b.set(bytes.subarray(0, size));
    bytes = b;
  };
  const f = {
    closed: false,
    flushes: 0,
    write(b, at) {
      if (f.closed) throw new Error('closed');
      const end = at + b.length;
      if (end > cap) {
        if (partial && cap > at) {
          grow(cap);
          bytes.set(b.subarray(0, cap - at), at);
          size = Math.max(size, cap);
        }
        throw Object.assign(new Error('the storage is full'), { name: 'QuotaExceededError' });
      }
      grow(end);
      bytes.set(b, at);
      size = Math.max(size, end);
      return b.length;
    },
    truncate(n) {
      grow(n);
      if (n > size) bytes.fill(0, size, n);
      size = n;
    },
    flush() {
      f.flushes += 1;
    },
    close() {
      f.closed = true;
    },
    size: () => size,
    read(into, at) {
      const n = Math.max(0, Math.min(into.length, size - at));
      into.set(bytes.subarray(at, at + n));
      return n;
    },
    get bytes() {
      return bytes.slice(0, size);
    },
  };
  return f;
}

/** A seeded random number in [0, 1). */
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 2 ** 32);
}

/** Pushes `x` (interleaved stereo from engine frame `first`) into `w` in random pieces of 1 to 8192 frames; piece `skipAt` is lost (a gap), piece `repeatAt` comes twice (a double). */
function pushAll(w, x, first, random, { skipAt = -1, repeatAt = -1 } = {}) {
  const frames = x.length / 2;
  for (let o = 0, k = 0; o < frames; k += 1) {
    const n = Math.min(frames - o, 1 + Math.floor(random() * 8192));
    const m = { frame: first + o, frames: n, data: x.subarray(2 * o, 2 * (o + n)), grown: 0 };
    if (k !== skipAt && !w.push(m)) return false;
    if (k === repeatAt && !w.push(m)) return false;
    o += n;
  }
  return true;
}

/** The master of a 65 s run of the real engine: a level 3 desk, two tones, seeks, pauses, crossfader, EQ and level moves. */
async function masterRun() {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    await sound.load(a, tone(220, 90, 0.6), { id: 'a', title: 'A' });
    await sound.load(b, tone(3300, 90, 0.4), { id: 'b', title: 'B' });
    engine.keepMaster = true;
    const first = engine.frame;
    const at = (s) => until(() => engine.frame >= first + s * SR, 20000, `${s} s of sound`);
    a.play(true);
    b.play(true);
    rig.set('cross', 'value', 0.5);
    const steps = [
      [5, () => a.deck.seek(10)],
      [10, () => b.play(false)],
      [14, () => b.play(true)],
      [18, () => rig.set('cross', 'value', 0.1)],
      [22, () => rig.set('master', 'level', 0.3)],
      [26, () => rig.set('eq:A', 'low', 0.1)],
      [30, () => a.play(false)],
      [34, () => a.play(true)],
      [38, () => b.deck.seek(2)],
      [42, () => rig.set('ch:B', 'level', 0.4)],
      [46, () => rig.set('cross', 'value', 0.9)],
      [50, () => rig.set('master', 'level', 0.5)],
      [55, () => a.deck.seek(40)],
      [60, () => rig.set('filter:A', 'filter', 0.2)],
    ];
    for (const [s, act] of steps) {
      await at(s);
      act();
    }
    await at(65);
    engine.keepMaster = false;
    const parts = engine.masters;
    const x = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      x.set(p, o);
      o += p.length;
    }
    return { x, first };
  } finally {
    close();
  }
}

let run = null;
const master = () => (run ??= masterRun());

test('the 16-bit header is the first 44 bytes of signal-core\'s write_wav; the float header says its own size', async () => {
  const { raw } = await writer16();
  for (const frames of [1, 4095, 32768, 1 << 20]) {
    const { header } = raw(new Float32Array(2 * frames), 3);
    assert.deepEqual(wavHeader({ format: 's16', sampleRate: SR, frames }), header, `${frames} frames`);
  }
  const h = readHeader(wavHeader({ format: 'f32', sampleRate: 44100, frames: 1000 }));
  assert.deepEqual([h.format, h.sampleRate, h.channels, h.riff, h.data, h.frames, h.head], ['f32', 44100, 2, 50 + 8000, 8000, 1000, 58]);
});

test('a 65 s take of the engine\'s master: float bit for bit, 16-bit as signal-core writes it piece by piece and within its rounding', async () => {
  const { x, first } = await master();
  const frames = x.length / 2;
  assert.ok(frames >= 65 * SR, `65 s of sound (${frames} frames)`);
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak > 0.05, `the master sounds (peak ${peak})`);
  // float
  const f = memoryFile();
  const w = new TakeWriter(f, { format: 'f32', sampleRate: SR, headerSeconds: 10 });
  assert.ok(pushAll(w, x, first, seeded(1)));
  const r = w.finish();
  assert.deepEqual([r.frames, r.gaps, r.doubles, r.reason, r.firstFrame], [frames, 0, 0, '', first]);
  const file = f.bytes;
  const h = readHeader(file);
  assert.deepEqual([h.format, h.frames, h.riff], ['f32', frames, file.length - 8]);
  const body = new Float32Array(file.buffer.slice(58));
  const bits = (a) => new Uint32Array(a.buffer, a.byteOffset, a.length);
  assert.deepEqual(bits(body), bits(x), 'every float sample is the master\'s');
  assert.ok(f.flushes >= 6, `the header was brought up to date as the take went (${f.flushes} flushes)`);
  // 16-bit
  const { pcm16, raw } = await writer16();
  const g = memoryFile();
  const seed = 123456;
  const v = new TakeWriter(g, { format: 's16', sampleRate: SR, pieceFrames: 32768, seed, headerSeconds: 10, pcm16 });
  assert.ok(pushAll(v, x, first, seeded(2)));
  assert.equal(v.finish().frames, frames);
  const want = [wavHeader({ format: 's16', sampleRate: SR, frames })];
  for (let k = 0, o = 0; o < frames; k += 1, o += 32768) want.push(raw(x.subarray(2 * o, 2 * Math.min(frames, o + 32768)), seed + k).samples);
  const wanted = Buffer.concat(want);
  assert.ok(Buffer.from(g.bytes).equals(wanted), 'the 16-bit file is signal-core\'s pieces, seed + piece number');
  const s16 = new Int16Array(g.bytes.buffer.slice(44));
  let worst = 0;
  for (let i = 0; i < s16.length; i++) worst = Math.max(worst, Math.abs(s16[i] / 32767 - x[i]));
  assert.ok(worst <= 1.5 / 32767 + 1e-12, `every 16-bit sample within 1.5 steps of the master (${(worst * 32767).toFixed(3)} steps)`);
});

test('a gap and a double in the engine\'s frames are counted', async () => {
  const x = new Float32Array(2 * 50000).map((_, i) => Math.sin(i / 50) * 0.5);
  const w = new TakeWriter(memoryFile(), { format: 'f32', sampleRate: SR });
  pushAll(w, x, 1000, seeded(3), { skipAt: 3, repeatAt: 6 });
  const r = w.finish();
  assert.deepEqual([r.gaps, r.doubles], [1, 1]);
});

test('storage that runs out leaves a valid WAV of whole frames whose start is exact, at 50 places; the WAV limit stops a take', async () => {
  const x = new Float32Array(2 * 200000).map((_, i) => Math.sin(i / 37) * 0.7);
  const { pcm16, raw } = await writer16();
  const random = seeded(4);
  let cutPieces = 0;
  const fullS16 = Buffer.concat([wavHeader({ format: 's16', sampleRate: SR, frames: 200000 }), ...[0, 1, 2, 3, 4, 5, 6].map((k) => raw(x.subarray(2 * k * 32768, 2 * Math.min(200000, (k + 1) * 32768)), 9 + k).samples)]);
  for (let i = 0; i < 50; i++) {
    const format = i % 2 ? 's16' : 'f32';
    const head = headerBytes(format);
    const cap = head + Math.floor(random() * 200000 * frameBytes(format));
    const f = memoryFile({ cap, partial: i % 4 < 2 });
    const w = new TakeWriter(f, { format, sampleRate: SR, pieceFrames: 32768, seed: 9, headerSeconds: 1, pcm16 });
    pushAll(w, x, 0, random); // a 16-bit take may hold its last piece until the end: then the end finds the storage full
    const r = w.finish();
    const file = f.bytes;
    const h = readHeader(file);
    assert.equal(r.reason, 'full', `stopped at ${cap} bytes`);
    assert.ok(f.closed, 'the file is closed');
    assert.equal(h.riff, file.length - 8, 'the RIFF size is the file\'s');
    assert.equal(h.data, file.length - head, 'the data size is the file\'s');
    assert.equal(h.data % frameBytes(format), 0, 'whole frames');
    assert.equal(h.frames, r.frames);
    const exact = format === 'f32' ? Buffer.from(new Uint8Array(x.buffer, 0, h.data)) : fullS16.subarray(head, head + h.data);
    assert.ok(Buffer.from(file.subarray(head)).equals(exact), `the start of the take is exact (${format}, ${h.frames} frames)`);
    if (format === 's16' && r.frames) {
      // the sidecar's rule alone makes the file: whole pieces, then the last one as lastPieceFrames frames, cut to what was kept
      const last = Math.floor((r.frames - 1) / 32768) * 32768;
      assert.ok(r.lastPieceFrames >= r.frames - last && r.lastPieceFrames <= 32768, `the last piece's length is stated (${r.lastPieceFrames})`);
      const pieces = [];
      for (let k = 0, o = 0; o < r.frames; k += 1, o += 32768) pieces.push(raw(x.subarray(2 * o, 2 * (o + (o === last ? r.lastPieceFrames : 32768))), 9 + k).samples.subarray(0, 4 * (Math.min(r.frames, o + 32768) - o)));
      assert.ok(Buffer.from(file.subarray(head)).equals(Buffer.concat(pieces)), `the stated rule makes the file (${h.frames} frames, the last piece ${r.lastPieceFrames})`);
      cutPieces += r.frames - last < r.lastPieceFrames ? 1 : 0;
    }
  }
  assert.ok(cutPieces >= 3, `storage cut a last piece short in ${cutPieces} cases`);
  for (const format of ['f32', 's16']) {
    const f = memoryFile();
    const w = new TakeWriter(f, { format, sampleRate: SR, pieceFrames: 32768, seed: 9, pcm16, limitFrames: 70001 });
    assert.equal(pushAll(w, x, 0, random), false);
    const r = w.finish();
    assert.deepEqual([r.reason, r.frames, readHeader(f.bytes).frames], ['limit', 70001, 70001], format);
  }
  assert.equal(maxFrames('f32'), Math.floor((2 ** 32 - 1 - 50) / 8));
  assert.equal(maxFrames('s16'), Math.floor((2 ** 32 - 1 - 36) / 4));
});

test('a take whose page closed is mended: whole frames, its header made to match', () => {
  const f = memoryFile();
  f.write(wavHeader({ format: 'f32', sampleRate: SR, frames: 0 }), 0);
  f.write(new Uint8Array(8 * 1000 + 5).fill(7), 58);
  assert.equal(recover(f, { format: 'f32', sampleRate: SR }), 1000);
  const h = readHeader(f.bytes);
  assert.deepEqual([h.frames, h.riff, f.bytes.length], [1000, 58 + 8000 - 8, 58 + 8000]);
});

test('sizes in words: 606 MiB an hour at 16-bit and 44.1 kHz', () => {
  assert.equal(sizeWords('s16', 44100), '606 MiB an hour');
  assert.equal(sizeWords('s16', 48000), '659 MiB an hour');
  assert.equal(sizeWords('f32', 44100), '1211 MiB an hour');
  assert.equal(sizeWords('f32', 48000), '1318 MiB an hour');
  assert.equal(roomWords(612 * 1048576, 384000 * 8100, 'f32', 48000), '612 MiB, room for about 2 h 15 min');
});

/** A canvas's 2D context in Node: it counts what is drawn. */
function fakeCtx() {
  const c = { rects: [], arcs: 0, alphas: [], globalAlpha: 1 };
  for (const name of ['clearRect', 'fillRect', 'beginPath', 'fill', 'stroke', 'moveTo', 'lineTo']) c[name] = () => {};
  c.arc = () => (c.arcs += 1);
  c.roundRect = (x, y, w, h) => c.rects.push([x, y, w, h]);
  return c;
}
const PAINT = (slots = []) => ({ shade: () => '#888', tone: () => '#444', slot: (ctx, x, base, w, unit, lo, mi, hi, mirror, k, on, pipe) => slots.push({ x, unit, lo, mi, hi, k, on, pipe }) });

test('the picture moves only while its source sounds and motion is on; in silence it goes dark and stays still', async () => {
  const { Picture, PRESETS, PER_BEAT } = await import('../../src/picture.js');
  const loud = { low: 0.6, mid: 0.5, high: 0.4 };
  const quiet = { low: 0, mid: 0, high: 0 };
  const run = (p, light, from, seconds, look = {}) => {
    let beat = from;
    for (let t = 0; t < seconds; t += 1 / 60) p.step(1 / 60, light, (beat += (1 / 60) * 2), { strength: 1, reduced: false, ...look });
    return beat;
  };
  for (const preset of PRESETS) {
    const p = new Picture();
    let beat = run(p, loud, 0, 2, { preset });
    assert.ok(p.moving && p.phase > 3.9, `${preset}: it moves with the beat while the source sounds`);
    const col = p.col;
    beat = run(p, loud, beat, 1, { preset });
    assert.equal(p.col - col, 2 * PER_BEAT, `${preset}: the ribbons pass a column a quarter beat`);
    // silence: once the light, the slow light and the ribbons' past have gone, nothing changes from one frame to the next
    beat = run(p, quiet, beat, 7, { preset });
    const keys = new Set();
    for (let i = 0; i < 60; i++) {
      p.step(1 / 60, quiet, (beat += 1 / 30), { strength: 1, reduced: false, preset });
      keys.add(p.key(640, 360));
    }
    assert.equal(keys.size, 1, `${preset}: still in silence`);
    assert.equal(p.held, 0, `${preset}: the ribbons' past has gone dark`);
    const ctx = fakeCtx();
    const slots = [];
    p.draw(ctx, 640, 360, PAINT(slots));
    assert.deepEqual([ctx.rects.length, slots.length], [0, 0], `${preset}: in silence no light is drawn`);
    // less motion: the place stands while the music plays
    const q = new Picture();
    run(q, loud, 0, 1, { preset });
    const phase = q.phase;
    run(q, loud, 2, 2, { preset, reduced: true });
    assert.equal(q.phase, phase, `${preset}: with less motion the place stands still`);
  }
  // Strength glides over 0.4 s: half a step's worth after about 0.28 s
  const s = new Picture();
  s.step(1 / 60, loud, 0, { strength: 0, reduced: false });
  for (let t = 0; t < 0.28; t += 1 / 60) s.step(1 / 60, loud, 0, { strength: 0, reduced: false });
  assert.ok(s.strength > 0.4 && s.strength < 0.6, `Strength glides (${s.strength})`);
});

test('another picture or source cross-fades in a second: a key held on either moves nothing by more than a frame\'s share of it', async () => {
  const { Picture, PRESETS, FADE } = await import('../../src/picture.js');
  const loud = { low: 0.6, mid: 0.5, high: 0.4 };
  const quiet = { low: 0, mid: 0, high: 0 };
  const glide = 1 / 60 / FADE + 1e-12; // the most a frame of the cross-fade moves, as a share of the way
  const p = new Picture();
  for (let i = 0; i < 120; i++) p.step(1 / 60, loud, i / 30, { strength: 1, reduced: false, preset: 'rings', source: 'master' });
  assert.deepEqual(p.mix, { rings: 1, field: 0, ribbons: 0 });
  // one change: half way after half a second, all of it after a second
  let most = 0;
  let before = { ...p.mix };
  const half = [];
  for (let i = 0; i < 61; i++) {
    p.step(1 / 60, loud, 4 + i / 30, { strength: 1, reduced: false, preset: 'field', source: 'master' });
    for (const k of PRESETS) most = Math.max(most, Math.abs(p.mix[k] - before[k]));
    before = { ...p.mix };
    if (i === 29) half.push(p.mix.field, p.mix.rings);
  }
  assert.equal(FADE, 1);
  assert.ok(Math.abs(half[0] - 0.5) < 1e-9 && Math.abs(half[1] - 0.5) < 1e-9, `half a second after the change it is half way (${half})`);
  assert.ok(most <= glide, `no frame moves a picture's share by more than ${glide.toFixed(4)} (${most.toFixed(4)})`);
  assert.deepEqual(p.mix, { rings: 0, field: 1, ribbons: 0 }, 'after a second the new picture has arrived');
  // a key held on Picture (a press every 2 frames, round the three) and then on Source (a loud source and a silent one)
  const light = () => ({ ...p.light });
  let [mixMost, lightMost, last, lastLight] = [0, 0, { ...p.mix }, light()];
  for (let i = 0; i < 180; i++) {
    const preset = PRESETS[Math.floor(i / 2) % 3];
    const [source, l] = i < 90 ? ['master', loud] : Math.floor(i / 2) % 2 ? ['B', quiet] : ['A', loud];
    p.step(1 / 60, l, 8 + i / 30, { strength: 1, reduced: false, preset, source });
    for (const k of PRESETS) mixMost = Math.max(mixMost, Math.abs(p.mix[k] - last[k]));
    for (const b of ['low', 'mid', 'high']) lightMost = Math.max(lightMost, Math.abs(p.light[b] - lastLight[b]) / loud[b]);
    [last, lastLight] = [{ ...p.mix }, light()];
  }
  assert.ok(mixMost <= glide, `held on Picture: no frame moves a picture's share by more than a frame's share of the cross-fade (${mixMost.toFixed(4)})`);
  assert.ok(lightMost <= glide, `held on Source: no frame moves the light by more than a frame's share of the way (${lightMost.toFixed(4)})`);
  // a source that falls silent: the light fades down, it does not drop; after a second it is the new source's
  const g = new Picture();
  for (let i = 0; i < 60; i++) g.step(1 / 60, loud, i / 30, { strength: 1, reduced: false, source: 'master' });
  const left = [];
  for (let i = 0; i < 61; i++) {
    g.step(1 / 60, quiet, 2 + i / 30, { strength: 1, reduced: false, source: 'B' });
    left.push(g.light.low / loud.low);
  }
  assert.ok(Math.abs(left[29] - 0.5) < 1e-9 && left[60] === 0, `a switch to a silent source: half the light half a second after it, none after a second (${left[29]}, ${left[60]})`);
});

test('every size keeps the desk\'s limits: the ribbons are the desk\'s (10 px apart, as tall at most), and the beat moves a bar\'s top at most as far as on the desk', async () => {
  const { Picture, PITCH, BEAT_PX, BAR_PX } = await import('../../src/picture.js');
  const loud = { low: 0.6, mid: 0.5, high: 0.4 };
  for (const w of [320, 640, 3840]) {
    const p = new Picture();
    for (let i = 0; i < 600; i++) p.step(1 / 60, loud, i / 30, { strength: 1, reduced: false, preset: 'ribbons' });
    const slots = [];
    p.draw(fakeCtx(), w, Math.round((w * 9) / 16), PAINT(slots));
    const xs = slots.map((t) => t.x);
    const gaps = new Set(xs.slice(1).map((x, i) => +(xs[i] - x).toFixed(6)));
    assert.deepEqual([...gaps], [PITCH], `${w} px: one column every ${PITCH} px`);
    assert.ok(Math.min(...xs) + PITCH * 0.7 <= 0 && Math.max(...xs) <= w, `${w} px: the columns reach across the picture (${slots.length})`);
    assert.ok(slots.every((t) => t.pipe === false && t.on === 1), `${w} px: drawn whole, never as pipes`);
    const unit = Math.min(Math.round((w * 9) / 16) / 2 - 4, BEAT_PX / 2);
    assert.ok(slots.every((t) => t.unit === unit), `${w} px: as tall as on the desk at most (${slots[0].unit})`);
    // the field's bars: at most BAR_PX wide and BEAT_PX high, each in the middle of its place
    p.step(1 / 60, { low: 1, mid: 1, high: 1 }, 20, { strength: 1, reduced: false, preset: 'field' });
    for (let i = 0; i < 70; i++) p.step(1 / 60, { low: 1, mid: 1, high: 1 }, 20 + i / 30, { strength: 1, reduced: false, preset: 'field' });
    const ctx = fakeCtx();
    p.draw(ctx, w, Math.round((w * 9) / 16), PAINT());
    const room = (w - Math.max(2, w / 32 / 6) * 31) / 32;
    assert.ok(ctx.rects.length === 32 && ctx.rects.every(([, , bw, tall]) => Math.abs(bw - Math.min(room, BAR_PX)) < 1e-9 && tall <= BEAT_PX), `${w} px: the field's bars ${ctx.rects[0]?.[2].toFixed(1)} px wide, ${ctx.rects[0]?.[3].toFixed(1)} px high`);
  }
  // the field: a light that pulses twice a second (0.5 +- 0.05); how far a bar's top moves over the last 3 s of 12
  const range = (h) => {
    const p = new Picture();
    const tops = [];
    for (let i = 0; i < 720; i++) {
      const v = 0.5 + 0.05 * Math.sin((2 * Math.PI * 2 * i) / 60);
      p.step(1 / 60, { low: v, mid: v, high: v }, i / 30, { strength: 1, reduced: false, preset: 'field' });
      if (i < 540) continue;
      const ctx = fakeCtx();
      p.draw(ctx, (h * 16) / 9, h, PAINT());
      tops.push(ctx.rects[0][1]);
    }
    return Math.max(...tops) - Math.min(...tops);
  };
  const [desk, big] = [range(BEAT_PX + 8), range(2160)];
  assert.ok(desk > 30 && big < 1.5 * desk, `a bar's top moves ${desk.toFixed(1)} px on the desk and ${big.toFixed(1)} px on a screen 2160 px high (six times as tall)`);
});
