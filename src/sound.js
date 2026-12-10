// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound half of the rig (DJ build plan, 5.2). The rig stays the single truth; the engine
// (web-audio-kit) mirrors it through the message format:
//   - each kind's sound half below says which engine blocks it is made of, in signal order, and what
//     every control and the power switch become (`values`);
//   - a "change" of the rig (a level, a module added or removed, a power switch) is followed by
//     adding, wiring and removing blocks in the order that makes no click (web-audio-kit's Rig), one
//     step at a time, each step landing before the next is sent;
//   - a "set" of a control sends only the values that differ from what the engine already holds;
//   - the engine's readings fill module.out, as the made-up signal did, so lights, meters and cables
//     do not change when real sound arrives; a deck's place in its track comes from them too.

import { BAND_NAMES, clamp, gainOf } from "@chethandvg/design-system/core.js";
import { KINDS as BLOCK_KINDS } from "@chethandvg/web-audio-kit/table.js";
import { Rig as Blocks } from "@chethandvg/web-audio-kit/rig.js";
import { lightOfLevel, totalOf } from "./levels.js";
import { overview } from "./overview.js";
import { rateOf } from "./rig.js";

/**
 * @typedef {import("./rig.js").Module} Module
 * @typedef {import("./rig.js").Rig} AppRig
 * @typedef {import("@chethandvg/web-audio-kit/host.js").Engine} Engine
 * @typedef {[number, string, number]} Value [index of the block in the chain, control, value]
 * @typedef {object} Half The sound half of a kind.
 * @property {string[]} chain Engine kinds, in signal order; the first takes the module's inputs, the last is heard.
 * @property {boolean} [sides] The inputs are spec.left (input a) and spec.right (input b), as a crossfader's.
 * @property {(module: Module) => Value[]} values Every control's value in the engine, for the module as it is now.
 */

/** @type {Record<string, Half>} */
export const HALVES = {
  deck: {
    chain: ["deck"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "play", m.deck?.playing ? 1 : 0],
      [0, "rate", rateOf(m.controls.tempo)],
    ],
  },
  crossfader: {
    chain: ["crossfader"],
    sides: true,
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "x", clamp(m.controls.value)],
      [0, "curve", m.controls.curve === "sharp" ? 1 : 0],
    ],
  },
  // Switched off, the master is silent (its gain goes to 0); the engine's own "off" would pass the sound.
  master: {
    chain: ["gain", "limiter"],
    values: (m) => [
      [0, "gain", m.on ? gainOf(m.controls.level) : 0],
      [1, "on", m.controls.limit ? 1 : 0],
    ],
  },
};

/** A deck with no track. */
export const NO_TRACK = Object.freeze({ id: "", title: "No track", loaded: false, bpm: 60, beats: 1, bars: 1, columns: 0, seconds: 0, sampleRate: 48000, low: new Float32Array(0), mid: new Float32Array(0), high: new Float32Array(0) });

/** Readings to wait for after a step that changes the wiring: two whole reading periods, so its delayed messages have landed. */
const SETTLE_READINGS = 3;
const SETTLE_MS = 300;

export class Sound {
  /**
   * @param {{ ctx: AudioContext, engine: Engine, wasm: { module: WebAssembly.Module }, row: import("./device.js").Settings }} parts
   */
  constructor({ ctx, engine, wasm, row }) {
    this.ctx = ctx;
    this.engine = engine;
    this.wasm = wasm;
    this.row = row;
    this.blocks = new Blocks(engine);
    /** @type {Map<string, { type: string, blocks: number[] }>} the engine blocks of each module, in the order they were made */
    this.made = new Map();
    /** @type {AppRig | null} */
    this.rig = null;
    /** @type {Error | null} the last thing that went wrong while following the rig */
    this.problem = null;
    /** @type {Promise<void>} */
    this.queue = Promise.resolve();
    /** @type {Promise<void> | null} a follow that has not started yet */
    this.pending = null;
  }

  /**
   * Mirrors `rig` from now on, and builds its blocks.
   * @param {AppRig} rig
   */
  attach(rig) {
    this.rig = rig;
    rig.sound = this;
    rig.addEventListener("change", () => this.follow());
    rig.addEventListener("set", (e) => {
      const module = rig.get(/** @type {CustomEvent} */ (e).detail.id);
      if (module) this.push(module);
    });
    return this.follow();
  }

  /** Brings the engine in line with the rig. Calls made while one waits are one call. */
  follow() {
    if (!this.pending) {
      const run = this.queue.then(async () => {
        this.pending = null;
        await this.#reconcile();
      });
      this.pending = this.queue = run.catch((err) => {
        this.problem = err;
        console.error(err);
      });
    }
    return this.pending;
  }

  /** Resolves once two whole reading periods have passed (or SETTLE_MS, if the sound is stopped). */
  settle() {
    return new Promise((resolve) => {
      let n = 0;
      const done = () => {
        clearTimeout(timer);
        off();
        resolve(undefined);
      };
      const timer = setTimeout(done, SETTLE_MS);
      const off = this.engine.on("r", () => ++n >= SETTLE_READINGS && done());
    });
  }

  /** What the rig wants: each module with a sound half, its two inputs (module ids), and the master. */
  #want() {
    const rig = /** @type {AppRig} */ (this.rig);
    /** @type {Map<string, { module: Module, half: Half, a: string | null, b: string | null }>} */
    const want = new Map();
    for (const module of rig.modules.values()) {
      const half = HALVES[module.type];
      if (!half) continue;
      const sides = half.sides ? [module.spec.left ?? [], module.spec.right ?? []] : [module.inputs.slice(0, 1), module.inputs.slice(1)];
      if (sides.some((side) => side.length > 1)) throw new Error(`${module.id} takes more inputs than its ${half.chain[0]} block can sum (two); not in this version`);
      want.set(module.id, { module, half, a: sides[0][0] ?? null, b: sides[1][0] ?? null });
    }
    const master = [...rig.modules.values()].find((m) => m.type === "master")?.id ?? null;
    return { want, master };
  }

  /**
   * The module whose blocks carry the sound of `id`: itself, or, through a kind that has no sound
   * half yet, what flows into it.
   * @param {string | null} id
   * @param {Map<string, unknown>} want
   */
  #source(id, want) {
    for (let hops = 0; id && hops < 32; hops += 1) {
      if (want.has(id)) return id;
      id = this.rig?.get(id)?.inputs[0] ?? null;
    }
    return null;
  }

  /** @param {string | null} id @param {Map<string, unknown>} want */
  #heard(id, want) {
    const source = this.#source(id, want);
    return (source && this.made.get(source)?.blocks.at(-1)) ?? -1;
  }

  async #reconcile() {
    if (!this.rig) return;
    const { want, master } = this.#want();
    const blocks = this.blocks;
    // 1. Modules that are gone, readers before what they read (the reverse of the order they were made).
    for (const [id, made] of [...this.made].reverse()) {
      if (want.get(id)?.module.type === made.type) continue;
      for (const block of [...made.blocks].reverse()) await this.#drop(block);
      this.made.delete(id);
    }
    // 2. New modules, in the order the sound flows: each block fades in from what its readers heard.
    for (const [id, w] of want) {
      if (this.made.has(id)) continue;
      const made = { type: w.module.type, blocks: /** @type {number[]} */ ([]) };
      this.made.set(id, made);
      const values = w.half.values(w.module);
      w.half.chain.forEach((kind, k) => {
        const controls = Object.fromEntries(values.filter(([i]) => i === k).map(([, control, value]) => [control, value]));
        const last = k === w.half.chain.length - 1;
        const into = last ? this.#readers(id, want, master) : [];
        if (BLOCK_KINDS[kind].source) made.blocks.push(blocks.add(kind, { into, controls }));
        else made.blocks.push(blocks.add(kind, { a: k ? made.blocks[k - 1] : this.#heard(w.a, want), b: k ? -1 : this.#heard(w.b, want), into, controls }));
      });
      if (!BLOCK_KINDS[w.half.chain[0]].source || w.half.chain.length > 1) await this.settle();
    }
    // 3. What is still wired otherwise than the rig says changes cable at once, like a real cable.
    /** @type {[number, "in_a" | "in_b", number][]} */
    const wires = [[0, "in_a", this.#heard(master, want)], [0, "in_b", -1]];
    for (const [id, w] of want) {
      const first = /** @type {number} */ (this.made.get(id)?.blocks[0]);
      if (!BLOCK_KINDS[w.half.chain[0]].source) wires.push([first, "in_a", this.#heard(w.a, want)], [first, "in_b", this.#heard(w.b, want)]);
    }
    const cuts = wires.filter(([block, port, source]) => blocks.value(block, port) !== source).map(([block, control, value]) => ({ frame: 0, block, control, value }));
    if (cuts.length) {
      blocks.commit(cuts);
      await this.settle();
    }
    // 4. Every control and power switch as the rig has them.
    for (const { module } of want.values()) this.push(module);
  }

  /**
   * The readers that should hear module `id` (whose last block is being added) and do not yet.
   * @param {string} id
   * @param {Map<string, { a: string | null, b: string | null }>} want
   * @param {string | null} master
   * @returns {[number, "in_a" | "in_b"][]}
   */
  #readers(id, want, master) {
    /** @type {[number, "in_a" | "in_b"][]} */
    const into = [];
    if (this.#source(master, want) === id) into.push([0, "in_a"]);
    for (const [other, w] of want) {
      const first = other === id ? undefined : this.made.get(other)?.blocks[0];
      if (first === undefined) continue;
      if (this.#source(w.a, want) === id) into.push([first, "in_a"]);
      if (this.#source(w.b, want) === id) into.push([first, "in_b"]);
    }
    return into;
  }

  /**
   * Removes one block without a click; if its readers cannot take what it passes, they are cut
   * from it once it has faded out.
   * @param {number} block
   */
  async #drop(block) {
    try {
      this.blocks.remove(block);
    } catch {
      this.blocks.switch(block, false);
      await this.settle();
      this.blocks.commit(this.blocks.readers(block).map(([r, port]) => ({ frame: 0, block: r, control: port, value: -1 })));
      this.blocks.remove(block);
    }
    await this.settle();
  }

  /**
   * Sends the values of a module's controls that differ from what the engine holds, in one batch.
   * @param {Module} module
   */
  push(module) {
    const made = this.made.get(module.id);
    const half = HALVES[module.type];
    if (!made || !half || made.blocks.length !== half.chain.length) return;
    if (module.deck instanceof TrackDeck) module.deck.rate = rateOf(module.controls.tempo);
    const batch = half
      .values(module)
      .map(([k, control, value]) => ({ frame: 0, block: made.blocks[k], control, value }))
      .filter((m) => this.blocks.value(m.block, m.control) !== m.value);
    if (batch.length) this.blocks.commit(batch);
  }

  /**
   * Jumps a deck to a place in its track. A playing deck fades out, jumps and fades in.
   * @param {Module} module
   * @param {number} frames The place in track frames.
   */
  seek(module, frames) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block !== undefined) this.blocks.commit([{ frame: 0, block, control: "seek", value: Math.max(0, Math.round(frames)) }]);
  }

  /** Once a frame, before the modules read: every deck takes its place from the readings. @param {number} seconds */
  step(seconds) {
    for (const [id, made] of this.made) {
      const deck = this.rig?.get(id)?.deck;
      if (deck instanceof TrackDeck) deck.follow(this.engine.reading(made.blocks[0]), seconds);
    }
  }

  /**
   * Writes what leaves a module now into module.out, from the engine's readings of its last block.
   * The master also gets `rms` (its overall level, for its meter's number) and `limiting`.
   * @param {Module & { rms?: number, limiting?: boolean }} module
   */
  out(module) {
    const made = this.made.get(module.id);
    const r = made && this.engine.reading(/** @type {number} */ (made.blocks.at(-1)));
    for (const band of BAND_NAMES) module.out[band] = r ? lightOfLevel(r[band]) : 0;
    if (module.type !== "master" || !made || !r) return;
    module.rms = totalOf(r);
    const before = this.engine.reading(made.blocks[0]);
    // The limiter is at work when what leaves it is more than half a decibel under what reaches it.
    module.limiting = !!before && module.controls.limit && module.rms < totalOf(before) * 0.944;
  }

  /**
   * Loads a decoded track onto a deck: the deck is paused first (the engine takes a track only while
   * the deck cannot be heard), the track goes to the engine in paced chunks, and the overview is
   * measured meanwhile.
   * @param {Module} module A deck.
   * @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   * @param {{ id: string, title: string }} about The track's fingerprint and name.
   */
  async load(module, decoded, about) {
    await this.follow();
    const block = this.made.get(module.id)?.blocks[0];
    const deck = module.deck;
    if (block === undefined || !(deck instanceof TrackDeck)) throw new Error(`${module.id} is not a deck on the desk`);
    if (deck.playing) {
      deck.playing = false;
      await this.settle();
    }
    deck.take({ ...NO_TRACK, id: about.id, title: about.title, loading: true });
    const [sent, view] = await Promise.all([this.engine.load(block, decoded, { chunkSamples: this.row.chunkSamples, window: this.row.loadWindow }), overview(this.wasm.module, decoded)]);
    if (!sent.ok) {
      deck.take(NO_TRACK);
      throw new Error(sent.replaced ? "another track was loaded onto this deck meanwhile" : "the deck refused the track");
    }
    const frames = decoded.channels[0].length;
    const seconds = frames / decoded.sampleRate;
    const beats = seconds; // no beat grid yet (track analysis comes later): one "beat" is one second
    deck.take({ id: about.id, title: about.title, loaded: true, bpm: 60, beats, bars: Math.max(1, Math.ceil(beats / 4)), seconds, sampleRate: decoded.sampleRate, ...view });
    return { seconds, frames };
  }
}

/**
 * A deck that plays a real track in the engine. It offers what the kit's waveform and place slider
 * and the deck element read (track, beat, playing, bpm, cue, seek, left), like the made-up Deck.
 * Until track analysis arrives there is no beat grid: the track's tempo is taken as 60, so one
 * "beat" is one second, and the place slider says minutes and seconds.
 */
export class TrackDeck {
  #playing = false;
  #base = 0; // the place (beats) at #baseAt
  #baseAt = 0; // page time, ms
  #frame = -1; // the engine frame of the last reading taken
  #seekAt = -Infinity;
  #rate = 1;

  /** @param {Module} module @param {AppRig} rig */
  constructor(module, rig) {
    this.module = module;
    this.rig = rig;
    /** @type {any} */
    this.track = NO_TRACK;
    this.beat = 0;
    this.cue = 0;
    /** No beat grid until track analysis arrives: Cue and the marks take the exact place, not the nearest second. */
    this.grid = false;
    /** True once the track has played to its end (the deck then stops). */
    this.ended = false;
  }

  get playing() {
    return this.#playing;
  }

  set playing(on) {
    const go = !!on && this.track.loaded;
    if (go === this.#playing) return;
    if (go && this.beat >= this.track.beats - 0.05) this.seek(0);
    this.#rebase();
    this.#playing = go;
    this.ended = false;
    this.rig.sound?.push(this.module);
    this.rig.dispatchEvent(new CustomEvent("transport", { detail: { id: this.module.id, playing: go } }));
  }

  /** The speed: 1 is the track's own. A change keeps the place where it is. */
  get rate() {
    return this.#rate;
  }

  set rate(rate) {
    if (rate === this.#rate) return;
    this.#rebase();
    this.#rate = rate;
  }

  /** Seconds of the track per beat. */
  get #per() {
    return 60 / this.track.bpm;
  }

  get bpm() {
    return this.track.bpm * this.rate;
  }

  /** Seconds until the track ends, at the present speed. */
  get left() {
    return Math.max(0, ((this.track.beats - this.beat) * 60) / this.bpm);
  }

  get bar() {
    return Math.floor(this.beat / 4) + 1;
  }

  get progress() {
    return this.beat / this.track.beats;
  }

  /** A track arrives (or NO_TRACK when it goes): the deck stops at its start, and the desk rebuilds the deck. @param {any} track */
  take(track) {
    if (this.#playing) this.playing = false;
    this.track = track;
    this.beat = this.cue = this.#base = 0;
    this.ended = false;
    this.rig.changed("track", this.module.id);
  }

  /** Takes the track off the deck: it stops and is silent (its sound stays in the engine until another track is loaded). */
  unload() {
    this.take(NO_TRACK);
  }

  /** Jumps to a place, in beats. @param {number} beat */
  seek(beat) {
    if (!this.track.loaded) return;
    this.beat = clamp(beat, 0, this.track.beats);
    this.#seekAt = performance.now();
    this.#rebase();
    this.ended = false;
    this.rig.sound?.seek(this.module, this.beat * this.#per * this.track.sampleRate);
  }

  #rebase() {
    this.#base = this.beat;
    this.#baseAt = performance.now();
  }

  /**
   * Takes the place from a reading of the engine (a new one about 60 times a second) and moves
   * smoothly between readings. Just after a seek, a reading from before it is left out.
   * @param {{ frame: number, position: number } | null} r
   * @param {number} _seconds
   */
  follow(r, _seconds) {
    if (!this.track.loaded) return;
    const now = performance.now();
    const settled = now - this.#seekAt > 150;
    if (r && r.frame !== this.#frame) {
      this.#frame = r.frame;
      const at = r.position / this.track.sampleRate / this.#per;
      if (settled || Math.abs(at - this.beat) < 0.25) {
        this.#base = at;
        this.#baseAt = now;
      }
    }
    const moving = this.#playing && this.module.on;
    if (moving) this.beat = Math.min(this.track.beats, this.#base + ((now - this.#baseAt) / 1000 / this.#per) * this.rate);
    else if (settled) this.beat = this.#base;
    if (this.#playing && this.beat >= this.track.beats) {
      this.playing = false;
      this.ended = true;
    }
  }
}
