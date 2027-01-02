// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The real engine (web-audio-kit's WebAssembly) run in Node, behind the same face as the page's
// Engine: layout, glideFrames, send, on, reading, load. It renders by itself on a timer, faster than
// real time, sends readings 60 times a second of sound, and keeps every output sample (each of the
// engine's four channels: the main output's left and right, the headphones' left and right) so that a
// test can look for clicks.
import { readFileSync } from 'node:fs';
import { CHUNK_SAMPLES, CONTROLS, DEFAULT_LIMITS, INSTRUMENT_NOTES, KINDS, LOOP_LAYERS, MADE_REFUSALS, ZONE_STRIDE, limitArgs } from '@chethandvg/web-audio-kit/table.js';
import { Engine, Peaks, pcm16 } from '@chethandvg/web-audio-kit/host.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { addModule, addable } from '../../src/free.js';
import { Rig } from '../../src/rig.js';
import { EMPTY, setupOf } from '../desks.mjs';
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
    if (!x.eng_init(sampleRate, ...limitArgs(limits))) throw new Error('engine refused its setup');
    return new NodeEngine(x, sampleRate);
  }

  constructor(x, sampleRate) {
    this.x = x;
    this.sampleRate = sampleRate;
    /** Where web-audio-kit's chooseInstrument reads the engine's rate, as from the page's own node. */
    this.node = { context: { sampleRate } };
    this.layout = Array.from({ length: x.eng_blocks() }, (_, b) => NAMES[x.eng_kind(b)]);
    this.glideFrames = x.eng_glide_frames();
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
    this.last = null;
    this.peaks = new Peaks();
    /** @type {Map<number, { sample: (frame: number) => number }>} what feeds each live input's port (input) */
    this.sources = new Map();
    /** @type {Float32Array[][]} the parts rendered so far, one list per output channel */
    this.outs = [[], [], [], []];
    /** @type {Float32Array[]} with keepMaster, the master rows of each block rendered (left and right interleaved), as the recording tap reads them */
    this.masters = [];
    this.keepMaster = false;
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
      for (const [port, { sample }] of this.sources) {
        const [l, r] = [0, 1].map((c) => new Float32Array(x.memory.buffer, x.eng_input_ptr() + 512 * c, n));
        const from = x.eng_frame();
        for (let i = 0; i < n; i++) l[i] = r[i] = sample(from + i);
        x.eng_input(port, n);
      }
      x.eng_render(n);
      const at = x.eng_out_ptr();
      this.outs.forEach((parts, c) => parts.push(new Float32Array(x.memory.buffer, at + 512 * c, n).slice()));
      if (this.keepMaster) {
        const [l, r] = [0, 1].map((c) => new Float32Array(x.memory.buffer, x.eng_master_ptr() + 512 * c, n));
        const both = new Float32Array(2 * n);
        for (let i = 0; i < n; i++) [both[2 * i], both[2 * i + 1]] = [l[i], r[i]];
        this.masters.push(both);
      }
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

  /** The next message of a type, as the page's host gives it (here only the readings come). @param {string} type */
  next(type) {
    return new Promise((ok) => {
      const off = this.on(type, (/** @type {any} */ m) => (off(), ok(m)));
    });
  }

  /** The page's host's own: a block's latest reading, and its largest peak and band levels since this was last asked for. */
  reading = Engine.prototype.reading;
  peak = Engine.prototype.peak;
  mean = Engine.prototype.mean;

  /**
   * Feeds live input `port`, as the page's Engine.input: `source` gives the sample of each engine frame, handed in before the
   * block that plays it; null takes it off, and resolves once the port has faded out (one glide, and a block).
   */
  async input(port, source) {
    if (source) this.sources.set(port, source);
    else if (this.sources.delete(port)) {
      const faded = this.frame + this.glideFrames + 128;
      await until(() => this.frame >= faded || !this.timer, 3000, 'the port to fade out');
    }
    return { port, on: !!source, frame: this.frame };
  }

  /** A looper's room, every layer at once (the page's Engine makes one layer a block): resolves with the frames each layer holds. */
  async room(block, frames) {
    for (let k = 0; k < LOOP_LAYERS; k++) this.x.eng_reserve_layer(block, frames);
    return this.x.eng_loop_room(block);
  }

  /** Loads a track (or, with `sound`, a sound of pads or a drum machine; with `zones`, an instrument's pack) at once (the page's Engine paces it in chunks; here nothing else runs meanwhile). */
  async load(block, { sampleRate, channels }, { sound, zones, onshare } = {}) {
    const x = this.x;
    const ch = channels.slice(0, 2);
    const n = ch.length;
    const frames = ch[0].length;
    if (zones) new Float64Array(x.memory.buffer, x.eng_zones_ptr(), zones.length).set(zones);
    const started = zones ? x.eng_load_instrument(block, frames, n, Math.round(sampleRate), zones.length / ZONE_STRIDE) : sound === undefined ? x.eng_load(block, frames, n, Math.round(sampleRate)) : x.eng_load_sound(block, sound, frames, n, Math.round(sampleRate));
    if (!started) return { ok: false, block, frames: 0 };
    const per = Math.floor(CHUNK_SAMPLES / n);
    for (let start = 0; start < frames; start += per) {
      const part = pcm16(ch, start, Math.min(per, frames - start));
      new Int16Array(x.memory.buffer, x.eng_chunk_ptr(), part.length).set(part);
      if (!x.eng_append(block, part.length / n)) return { ok: false, block, frames: 0 };
      onshare?.(Math.min(1, (start + per) / frames));
    }
    return { ok: true, block, frames };
  }
}

/** The page's Worker, for web-audio-kit's made-worker.js: it makes the pack in this thread, after `ms`. A test that chooses a made instrument puts it in globalThis.Worker. */
export class MadeWorker {
  static ms = 0;
  postMessage({ module, index, rate, room }) {
    setTimeout(() => {
      if (this.ended) return;
      const x = /** @type {any} */ (new WebAssembly.Instance(module, {}).exports);
      const frames = x.eng_made(index, rate, room);
      const made = frames ? { data: new Float32Array(x.memory.buffer, x.eng_made_ptr(), frames).slice(), zones: new Float64Array(x.memory.buffer, x.eng_zones_ptr(), x.eng_made_zones() * ZONE_STRIDE).slice() } : { refused: MADE_REFUSALS[x.eng_made_refused()] };
      this.onmessage({ data: { frames, ...made } });
    }, MadeWorker.ms);
  }
  terminate() {
    this.ended = true;
  }
}

/**
 * Every instrument of a desk (given a Packs, desk()) with a sound at its heaviest: a held one, whose notes loop, and the made
 * instrument that takes the most memory. Gives what strikes as many new notes on each as it holds (sixteen), which take the places of
 * those held: with these fading out, twice as many voices. Each plays every note (its `stay` off).
 * @param {Rig} rig
 */
export async function playInstruments(rig) {
  globalThis.Worker ??= /** @type {any} */ (MadeWorker);
  const all = /** @type {any[]} */ ([...rig.modules.values()].filter((m) => m.type === 'instrument'));
  for (const [i, m] of all.entries()) {
    rig.set(m.id, 'stay', 'off');
    rig.set(m.id, 'sound', i ? 'harp-synth' : 'organ-synth');
    await until(() => m.info && !m.loading, 20000, `the sound of ${m.id}`);
  }
  let turn = 0;
  return () => {
    turn += 1;
    for (const m of all) for (let i = 0; i < INSTRUMENT_NOTES; i += 1) m.press(m.info.keys[0] + 12 + 2 * i + (turn % 2));
  };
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

/** A level in decibels. */
export const dbOf = (x) => 20 * Math.log10(x);
/** The largest absolute sample in [from, to). */
export const largestPeak = (x, from, to) => x.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/**
 * `act` while the engine plays, measured as web-audio-kit's no-click test measures, on each of the output's channels in
 * `channels` (0 and 1 the main output, 2 and 3 the headphones): the largest step from 64 frames before the change to
 * 960 after it, over the bound of the sound before and after (its own largest step plus 2 · its peak / the 240 frames
 * of a glide); the loudest sample on the way, over the louder of before and after, in the same bound (and in dB); and
 * `dip`, the quietest 10 ms on the way (its RMS, windows 5 ms apart) against the quieter of before and after, in dB (0
 * where either is silent): a gap in the sound, which neither a step nor a level shows when it fades.
 * @param {NodeEngine} engine
 * @param {() => Promise<void>} act
 * @param {number[]} [channels]
 */
export async function across(engine, act, channels = [0]) {
  const at = engine.frame;
  await act();
  const done = engine.frame;
  await until(() => engine.frame > done + 12000, 5000, 'the sound after the change');
  return channels.map((c) => {
    const x = engine.samples(c);
    const [b0, b1, a0, a1] = [at - 9600, at - 64, done + 960, done + 9600];
    const peak = Math.max(largestPeak(x, b0, b1), largestPeak(x, a0, a1));
    const bound = Math.max(largestStep(x, b0, b1), largestStep(x, a0, a1)) + (2 * peak) / 240;
    // over silence before and after (bound 0) any sound on the way is too much, and none is nothing
    const over = (v) => (bound > 0 ? v / bound : v > 0 ? Infinity : 0);
    const step = over(largestStep(x, at - 64, done + 960));
    const loudest = largestPeak(x, at, done + 960);
    const quieter = Math.min(rmsOf(x, b0, b1), rmsOf(x, a0, a1));
    let low = Infinity;
    for (let i = at; i + 480 <= done + 960; i += 240) low = Math.min(low, rmsOf(x, i, i + 480));
    const dip = quieter > 1e-4 && low < Infinity ? dbOf(low / quieter) : 0;
    return { step, level: over(loudest - peak), db: peak > 0 ? dbOf(loudest / peak) : 0, dip, frames: done - at };
  });
}

/** The RMS level of the samples in [from, to). */
export function rmsOf(x, from, to) {
  let sum = 0;
  for (let i = Math.max(0, from); i < Math.min(x.length, to); i++) sum += x[i] * x[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/**
 * The time of each of `n` blocks of 128 frames, in µs, timed one by one on Node's fine clock (process.hrtime): only the
 * engine's own render (eng_render), as the audio thread's processor calls it. The engine's timer is stopped first, so
 * nothing else renders meanwhile; `every(i)` is called before block i, outside the timing (to send jumps, to move a
 * tempo), and the readings go on every 128 · 6 frames as a page has them, outside the timing too.
 * @param {NodeEngine} engine
 * @param {number} n
 * @param {(i: number) => void} [every]
 * @returns {Float64Array}
 */
export function timeBlocks(engine, n, every = () => {}) {
  engine.stop();
  const x = engine.x;
  const us = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    every(i);
    const t = process.hrtime.bigint();
    x.eng_render(128);
    us[i] = Number(process.hrtime.bigint() - t) / 1000;
    if (i % 6 === 5) {
      engine.last = new Float64Array(x.memory.buffer, x.eng_readings(), x.eng_readings_len()).slice();
      engine.peaks.add(engine.last);
      for (const fn of engine.listeners.get('r') ?? []) fn({ type: 'r', v: engine.last });
    }
  }
  return us;
}

/**
 * The mean, the 99th percentile and the largest of a list of times; and `slow`, the median of the largest of each tenth
 * of the list: the slowest block that comes back in every stretch, which one pause of the system (it took a block 2.1 ms
 * once, at a mean of 0.33 ms) does not move.
 * @param {Float64Array} us
 */
export function spread(us) {
  const sorted = Float64Array.from(us).sort();
  const tenth = Math.floor(us.length / 10);
  const tops = Float64Array.from({ length: 10 }, (_, k) => us.subarray(k * tenth, (k + 1) * tenth).reduce((a, b) => Math.max(a, b), 0)).sort();
  return { mean: us.reduce((a, b) => a + b, 0) / us.length, p99: sorted[Math.floor(0.99 * (sorted.length - 1))], max: sorted[sorted.length - 1], slow: (tops[4] + tops[5]) / 2 };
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
 * Desk 6's desk with the looper as desk 7 wires it (tests/desks.mjs): it records the three players, and a second effects
 * unit hears the players and the looper side by side, beside the first, in the master. Two decks, so every row of the
 * device table holds it; the looper's tests use it, so that they need no more of desk 7 than the looper.
 */
export const LOOPER_DESK = {
  name: 'Looper',
  skill: 'Record a few bars of what you play, and play along with it.',
  modules: [
    ...setupOf(6).modules.filter((m) => m.type !== 'master'),
    { id: 'looper', type: 'looper', in: ['pads', 'drums', 'synth'] },
    { id: 'fx:2', type: 'fx', in: ['pads', 'drums', 'synth', 'looper'] },
    { ...setupOf(6).modules.find((m) => m.type === 'master'), in: ['fx:1', 'fx:2'] },
  ],
};

/** Fills a desk from the master alone with what the Add list allows, first item first, until it allows nothing more. */
export function fullest(limits, order = (items) => items) {
  let s = structuredClone(EMPTY);
  for (let ok; (ok = order(addable(s, limits)).find((i) => i.ok)); ) s = addModule(s, ok.type, { deck: ok.deck });
  return s;
}

/**
 * A desk at `level` (or a setup) on the real engine, with the limits of a row of the device table, as the page has them.
 * The context is a stand-in: its clock is the engine's (currentTime), it has no output timestamp. `wasm`: an engine
 * module compiled already (compile), so that several desks share its code as the page's engines do; else a new one.
 * `packs`: the instruments' store (instruments.js), for a desk whose instruments load.
 */
export async function desk(level = 1, row = TABLE.standard, sampleRate = 48000, wasm = null, packs = null) {
  wasm ??= await compile();
  const engine = (await NodeEngine.create(wasm, { sampleRate, limits: engineLimits(row, sampleRate) })).run();
  const rig = new Rig(typeof level === 'number' ? setupOf(level) : level, { makeDeck: (m, r) => new TrackDeck(m, r) });
  const ctx = /** @type {any} */ ({ sampleRate, get currentTime() { return engine.frame / sampleRate; }, baseLatency: 0, outputLatency: 0 });
  const sound = new Sound({ ctx, engine: /** @type {any} */ (engine), wasm, row, packs });
  await sound.attach(rig);
  const tick = setInterval(() => rig.step(1 / 60), 5);
  return { engine, rig, sound, close: () => (clearInterval(tick), engine.stop()) };
}
