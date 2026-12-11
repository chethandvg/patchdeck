// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The real engine (web-audio-kit's WebAssembly) run in Node, behind the same face as the page's
// Engine: layout, glideFrames, send, on, reading, load. It renders by itself on a timer, faster than
// real time, sends readings 60 times a second of sound, and keeps every output sample (each of the
// engine's four channels: the main output's left and right, the headphones' left and right) so that a
// test can look for clicks.
import { readFileSync } from 'node:fs';
import { CHUNK_SAMPLES, CONTROLS, DEFAULT_LIMITS, KINDS } from '@chethandvg/web-audio-kit/table.js';
import { Engine, Peaks, pcm16 } from '@chethandvg/web-audio-kit/host.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { Sound, TrackDeck } from '../../src/sound.js';

const WASM = new URL('../../node_modules/@chethandvg/web-audio-kit/pkg/web-audio-kit.wasm', import.meta.url);
const NAMES = Object.keys(KINDS);

export async function compile() {
  return { module: await WebAssembly.compile(readFileSync(WASM)) };
}

export class NodeEngine {
  /**
   * @param {{ module: WebAssembly.Module }} wasm
   * @param {{ sampleRate?: number, limits?: Record<string, number> }} [options]
   */
  static async create(wasm, { sampleRate = 48000, limits = DEFAULT_LIMITS } = {}) {
    const x = /** @type {any} */ ((await WebAssembly.instantiate(wasm.module, {})).exports);
    const l = limits;
    if (!x.eng_init(sampleRate, l.decks, l.tones, l.gains, l.splits, l.crossfaders, l.limiters, l.filters, l.pads ?? 0, l.drums ?? 0, l.synths ?? 0, l.fx ?? 0, l.trackSamples, l.soundSamples ?? 0)) throw new Error('engine refused its setup');
    return new NodeEngine(x, sampleRate);
  }

  constructor(x, sampleRate) {
    this.x = x;
    this.sampleRate = sampleRate;
    this.layout = Array.from({ length: x.eng_blocks() }, (_, b) => NAMES[x.eng_kind(b)]);
    this.glideFrames = x.eng_glide_frames();
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
    this.last = null;
    this.peaks = new Peaks();
    /** @type {Float32Array[][]} the parts rendered so far, one list per output channel */
    this.outs = [[], [], [], []];
    this.acc = 0;
    this.every = sampleRate / 60;
    this.timer = null;
  }

  /** Renders by itself: `frames` on every tick of a timer (about every 1 to 16 ms, by the system's timer). */
  run(frames = 4800) {
    this.timer = setInterval(() => this.render(frames), 1);
    return this;
  }

  stop() {
    clearInterval(this.timer);
  }

  get frame() {
    return this.x.eng_frame();
  }

  /** Renders `frames` frames, keeping every channel and sending readings. */
  render(frames) {
    const x = this.x;
    for (let left = frames; left > 0; ) {
      const n = Math.min(128, left);
      x.eng_render(n);
      const at = x.eng_out_ptr();
      this.outs.forEach((parts, c) => parts.push(new Float32Array(x.memory.buffer, at + 512 * c, n).slice()));
      left -= n;
      this.acc += n;
      if (this.acc >= this.every) {
        this.acc -= this.every;
        this.last = new Float64Array(x.memory.buffer, x.eng_readings(), x.eng_readings_len()).slice();
        this.peaks.add(this.last);
        for (const fn of this.listeners.get('r') ?? []) fn({ type: 'r', v: this.last });
      }
    }
  }

  /** All output samples so far of channel `c` (0 the main left, 1 the main right, 2 and 3 the headphones), as one array. */
  samples(c = 0) {
    const parts = this.outs[c];
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    return all;
  }

  /** As the page's host (processor.js): a relative batch lands whole, after what earlier batches still have queued for its blocks. */
  send(messages, { relative = false } = {}) {
    const x = this.x;
    const list = [messages].flat().map((m) => [m.frame ?? 0, m.block, CONTROLS[m.control].id, m.value]);
    const base = relative ? Math.max(x.eng_frame(), ...list.map(([, block, control, value]) => x.eng_wait(block, control, value))) : 0;
    for (const [frame, block, control, value] of list) x.eng_event(base + frame, block, control, value);
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type).delete(fn);
  }

  /** The page's host's own: a block's latest reading, and its largest peak and band levels since this was last asked for. */
  reading = Engine.prototype.reading;
  peak = Engine.prototype.peak;
  mean = Engine.prototype.mean;

  /** Loads a track (or, with `sound`, a sound of pads or a drum machine) at once (the page's Engine paces it in chunks; here nothing else runs meanwhile). */
  async load(block, { sampleRate, channels }, { sound } = {}) {
    const x = this.x;
    const ch = channels.slice(0, 2);
    const n = ch.length;
    const frames = ch[0].length;
    const started = sound === undefined ? x.eng_load(block, frames, n, Math.round(sampleRate)) : x.eng_load_sound(block, sound, frames, n, Math.round(sampleRate));
    if (!started) return { ok: false, block, frames: 0 };
    const per = Math.floor(CHUNK_SAMPLES / n);
    for (let start = 0; start < frames; start += per) {
      const part = pcm16(ch, start, Math.min(per, frames - start));
      new Int16Array(x.memory.buffer, x.eng_chunk_ptr(), part.length).set(part);
      if (!x.eng_append(block, part.length / n)) return { ok: false, block, frames: 0 };
    }
    return { ok: true, block, frames };
  }
}

/** A stereo tone of `seconds` at `hz` and peak `level`. */
export function tone(hz, seconds, level = 0.5, sampleRate = 48000) {
  const n = Math.round(seconds * sampleRate);
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = level * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  return { sampleRate, channels: [c, c] };
}

/** The largest jump between neighbouring samples in [from, to). */
export function largestStep(x, from, to) {
  let m = 0;
  for (let i = Math.max(1, from); i < Math.min(x.length, to); i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
  return m;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until `ok()` is true, or fails after `ms`. */
export async function until(ok, ms = 3000, what = 'the condition') {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(5);
  }
}

/**
 * A desk at `level` on the real engine, with the limits of a row of the device table, as the page has them.
 * The context is a stand-in: its clock is the engine's (currentTime), it has no output timestamp.
 */
export async function desk(level = 1, row = TABLE.standard, sampleRate = 48000) {
  const wasm = await compile();
  const engine = (await NodeEngine.create(wasm, { sampleRate, limits: engineLimits(row, sampleRate) })).run();
  const rig = new Rig(setupOf(level), { makeDeck: (m, r) => new TrackDeck(m, r) });
  const ctx = /** @type {any} */ ({ sampleRate, get currentTime() { return engine.frame / sampleRate; }, baseLatency: 0, outputLatency: 0 });
  const sound = new Sound({ ctx, engine: /** @type {any} */ (engine), wasm, row });
  await sound.attach(rig);
  const tick = setInterval(() => rig.step(1 / 60), 5);
  return { engine, rig, sound, close: () => (clearInterval(tick), engine.stop()) };
}
