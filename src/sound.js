// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound half of the rig (DJ build plan, 5.2). The rig stays the single truth; the engine
// (web-audio-kit) mirrors it through the message format:
//   - each kind's sound half below says which engine blocks it is made of, in signal order, and what
//     every control and the power switch become (`values`);
//   - a "change" of the rig (a level, a module added or removed, a power switch) is followed by
//     adding, wiring and removing blocks in the order that makes no click (web-audio-kit's Rig), one
//     step at a time, each step landing before the next is sent. A module put into the flow takes
//     over, block by block, the readers that heard what flows into it, so each block starts from
//     exactly what they heard;
//   - a "set" of a control sends only the values that differ from what the engine already holds;
//   - the engine's readings fill module.out, as the made-up signal did, so lights, meters and cables
//     do not change when real sound arrives; a deck's place in its track comes from them too, and a
//     kind's other readings (the master's level and limiter, the channel's pre-fader light and clip)
//     from its half's `read`;
//   - a module whose kind sums more than two inputs (the master at level 6 takes the effects and the
//     three players) gets gain blocks in front of its first block that sum them two by two (`mix`);
//   - the desk's clock (the engine's output block: `tempo` and `beat`) follows the deck that leads (one
//     that plays with a beat grid, not synced first): the pads' snap and the drum machine's steps keep
//     time with the music. While that deck repeats (its loop, or a loop roll of the pads) the clock takes
//     only its tempo and counts on. With no such deck it runs on at its last tempo;
//   - the players' events (a pad's hit, a cue jump or a loop roll of the pads, a synth note) are messages
//     of their own (hit, cueJump, roll, note); the pads and the drum machine get the built-in sounds as
//     they are made, and a person's own sound for a pad of the second bank (loadSound).

import { BAND_NAMES, BEATS_PER_BAR, clamp, follow, gainOf, peakOf } from "@chethandvg/design-system/core.js";
import { KINDS as BLOCK_KINDS } from "@chethandvg/web-audio-kit/table.js";
import { Rig as Blocks } from "@chethandvg/web-audio-kit/rig.js";
import { AS_ANALYSED } from "./analysis.js";
import { ROUTES, heardAt, resample, tooLateToCue } from "./device.js";
import { DELAYS_KEPT, DRUM_ROWS, FX_EFFECTS, PADS, PAD_SOUNDS, WAVE_NAMES, stepNotes, timeOf } from "./kinds.js";
import { lightOfLevel, widen } from "./levels.js";
import { OVERVIEW_PER_SECOND, overview } from "./overview.js";
import { CUTS, filterControl } from "./response.js";
import { bands, deckRate, leaderOf, matchRate, phaseShift, tempoBpm, tempoOf, wrapLoop } from "./rig.js";
import { COLUMNS_PER_BEAT } from "./signal.js";

/**
 * @typedef {import("./rig.js").Module} Module
 * @typedef {import("./rig.js").Rig} AppRig
 * @typedef {import("@chethandvg/web-audio-kit/host.js").Engine} Engine
 * @typedef {import("@chethandvg/web-audio-kit/host.js").Reading} Reading
 * @typedef {[number | "out", string, number]} Value [index of the block in the chain, or "out" for the engine's output (block 0: the headphones), control, value]
 * @typedef {object} Half The sound half of a kind.
 * @property {string[]} chain Engine kinds, in signal order; the first takes the module's inputs, the last is heard.
 * @property {boolean} [sides] The inputs are spec.left (input a) and spec.right (input b), as a crossfader's.
 * @property {(module: Module) => Value[]} values Every control's value in the engine, for the module as it is now.
 * @property {(module: any, readings: Reading[], seconds: number, sound: Sound) => void} [read] The kind's other readings, from those of its blocks.
 */

/** A light of a level (lightOfLevel) from an RMS level, with the slow fall of every light. @param {number} now @param {number} rms @param {number} seconds */
const lamp = (now, rms, seconds) => follow(now, lightOfLevel(rms), seconds);

/** @type {Record<string, Half>} */
export const HALVES = {
  // The deck: its transport and speed, Keep key, and its loop in frames of its track (any fraction, so
  // the loop is exact to the sample). In and out go before the switch, so a loop turned on has its ends.
  deck: {
    chain: ["deck"],
    values: (m) => {
      const loop = m.loop;
      const rate = m.deck?.track?.sampleRate ?? 0;
      const on = !!loop?.on && loop.to > loop.from && rate > 0;
      return [
        [0, "on", m.on ? 1 : 0],
        [0, "play", m.deck?.playing ? 1 : 0],
        [0, "rate", deckRate(m)],
        [0, "keep", m.controls.keep ? 1 : 0],
        ...(/** @type {Value[]} */ (on ? [[0, "loop_in", loop.from * rate], [0, "loop_out", loop.to * rate]] : [])),
        [0, "loop", on ? 1 : 0],
      ];
    },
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
  // The EQ: the engine's three-band split, a gain and a cut for each band. Off, it passes the sound.
  eq: {
    chain: ["split"],
    values: (m) => [[0, "on", m.on ? 1 : 0], ...BAND_NAMES.flatMap((band) => /** @type {Value[]} */ ([[0, band, gainOf(m.controls[band])], [0, `kill_${band}`, m.controls[CUTS[band]] ? 1 : 0]]))],
  },
  // The filter: the engine's DJ filter. Off, it passes the sound.
  filter: {
    chain: ["filter"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "filter", filterControl(m.controls.filter)],
      [0, "edge", clamp(m.controls.edge)],
    ],
  },
  // The channel: Gain, then Level, two gain blocks; between them the light of the Gain knob and the
  // Clip sign are read. Switched off, the channel is silent (its Level goes to 0) and sends nothing to
  // the headphones. From level 5 (spec.phones) its Cue key sends the sound after Gain (after the EQ and
  // the filter, before the Level fader) to the engine's cue mix.
  channel: {
    chain: ["gain", "gain"],
    values: (m) => [
      [0, "gain", gainOf(m.controls.gain)],
      [0, "cue", m.spec.phones && m.on && m.controls.cue ? 1 : 0],
      [1, "gain", m.on ? clamp(m.controls.level) : 0],
    ],
    read(m, [pre, after], seconds) {
      // the Gain slider's slot is a light longer than 80 px: the calm light of a cable (levels.js, widen)
      m.preLight ??= { wide: bands(), wideIn: bands() };
      widen(m.preLight, { low: lightOfLevel(pre.low), mid: lightOfLevel(pre.mid), high: lightOfLevel(pre.high) }, seconds);
      m.pre = m.preLight.wide;
      m.clip = pre.peak > 1; // over full scale after Gain, at any time since the last frame
      m.rms = after.rms;
    },
  },
  // The players. Each is one block of the engine; off, it is silent. The pads' snap holds only in Samples mode
  // (Cues and Loop roll snap the deck's jumps themselves).
  pads: {
    chain: ["pads"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "snap", m.controls.mode === "samples" ? +m.controls.snap : 0],
    ],
    read(m, _r, seconds, sound) {
      // each sound's light: its own measured level (its envelope, kept when it was loaded) from the frame it began to sound
      const now = sound.ctx.currentTime;
      for (let n = 0; n < m.lights.length; n += 1) {
        const hit = sound.hits.get(`${m.id}|${n}`);
        const env = hit && sound.envelopes.get(`${m.id}|${n}`);
        const at = env && hit !== undefined ? Math.floor((now - hit) * ENVELOPE_RATE) : -1;
        m.lights[n] = lamp(m.lights[n], m.on && env && at >= 0 && at < env.length ? env[at] * m.controls.level : 0, seconds);
      }
    },
  },
  // The drum machine runs while it is on and its Play key is down; stopped, its block is off (silent).
  drums: {
    chain: ["drums"],
    values: (m) => [
      [0, "on", m.on && m.controls.play ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      ...DRUM_ROWS.map((_row, r) => /** @type {Value} */ ([0, `steps_${r + 1}`, m.controls.steps[r]])),
      [0, "swing", clamp(m.controls.swing)],
      [0, "mute", m.controls.mutes.reduce((mask, on, r) => (on ? mask | (1 << r) : mask), 0)],
      [0, "fill", m.controls.fill ? 1 : 0],
    ],
    read(m, [r], seconds, sound) {
      const step = m.on && m.controls.play ? r.position : -1;
      // a row's light rises as a step of it plays and falls as its sound does (its envelope)
      if (step >= 0 && step !== m.step) {
        DRUM_ROWS.forEach((_row, row) => {
          if ((((m.controls.steps[row] >> step) & 1) === 1 || (m.controls.fill && row === 1)) && !m.controls.mutes[row]) sound.hits.set(`${m.id}|${row}`, sound.ctx.currentTime);
        });
      }
      m.step = step;
      const now = sound.ctx.currentTime;
      DRUM_ROWS.forEach((_row, row) => {
        const hit = sound.hits.get(`${m.id}|${row}`);
        const env = sound.envelopes.get(`${m.id}|${row}`);
        const at = env && hit !== undefined ? Math.floor((now - hit) * ENVELOPE_RATE) : -1;
        m.rowLights[row] = lamp(m.rowLights[row], m.on && env && at >= 0 && at < env.length ? env[at] * m.controls.level : 0, seconds);
      });
    },
  },
  synth: {
    chain: ["synth"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "wave", Math.max(0, WAVE_NAMES.indexOf(m.controls.wave))],
      [0, "filter", clamp(m.controls.cutoff) - 1], // Cutoff at its top passes the sound; down to a low-pass at 20 Hz
      [0, "edge", clamp(m.controls.edge)],
      [0, "attack", timeOf(m.controls.attack)],
      [0, "decay", timeOf(m.controls.decay)],
      [0, "sustain", clamp(m.controls.sustain)],
      [0, "release", timeOf(m.controls.release)],
    ],
    read(m, [r], seconds, sound) {
      // switched off, the engine's synth is silent and its voices stop: every held key is let go
      if (!m.on) for (const [key, n] of m.notes) if (n.held) m.lift(key);
      stepNotes(m, seconds); // each key's light, by the envelope's law
      // the newest note began to sound on frame r.position: the time from its key's press to the speaker
      if (r.position > (m.started ?? 0)) {
        m.started = r.position;
        if (m.pressedAt != null) {
          m.delayMs = heardAt(sound.ctx, sound.contextTime(r.position), sound.row) - m.pressedAt;
          m.delays = [...(m.delays ?? []), m.delayMs].slice(-DELAYS_KEPT);
        }
        m.pressedAt = null;
      }
    },
  },
  // A gain that sums two inputs, in front of a module whose kind takes more than two (see #want).
  mix: {
    chain: ["gain"],
    values: () => [[0, "gain", 1]],
  },
  // The effects unit: the engine's fx block, its time in beats of the desk's tempo (the output's bpm,
  // which step sends). Switched off it passes the sound; On (engaged) brings the effect in, and taken
  // out an echo's repeats or a reverb's tail ring out. Its reading of place is where the flanger's comb is.
  fx: {
    chain: ["fx"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "effect", Math.max(0, FX_EFFECTS.indexOf(m.controls.effect))],
      [0, "beats", Number(m.controls.time)],
      [0, "amount", clamp(m.controls.amount)],
      [0, "engage", m.controls.engaged ? 1 : 0],
    ],
    read(m, [r]) {
      m.sweep = r.position;
    },
  },
  // Switched off, the master is silent (its gain goes to 0); the engine's own "off" would pass the sound.
  // The headphones are the engine output's: from level 5 (spec.phones) the Cue to Master blend, the
  // Phones level and the route (Split: the master in mono on the left, the headphones on the right).
  // Below level 5 the main output is the master in stereo, and the headphones' channels (3 and 4, for a
  // four-channel output or a second device) carry the master.
  master: {
    chain: ["gain", "limiter"],
    values: (m) => [
      [0, "gain", m.on ? gainOf(m.controls.level) : 0],
      [1, "on", m.controls.limit ? 1 : 0],
      ["out", "route", m.spec.phones ? (ROUTES[/** @type {keyof typeof ROUTES} */ (m.controls.route)] ?? 0) : 0],
      ["out", "blend", m.spec.phones ? clamp(m.controls.cueMix) : 1],
      ["out", "phones", m.spec.phones ? gainOf(m.controls.phones) : 1],
    ],
    read(m, [before, after], seconds) {
      m.rms = after.rms;
      // the left and right meters: each channel's level, lit and falling as every level light does
      m.lr ??= [0, 0];
      m.lr = [after.left, after.right].map((v, i) => follow(m.lr[i], lightOfLevel(v), seconds));
      // The limiter is at work when what leaves it is more than half a decibel under what reaches it.
      m.limiting = m.controls.limit && m.rms < before.rms * 0.944;
    },
  },
};

/** A deck with no track. */
export const NO_TRACK = Object.freeze({ id: "", title: "No track", loaded: false, bpm: 60, t0: 0, from: 0, beats: 1, bars: 1, columns: 0, seconds: 0, sampleRate: 48000, low: new Float32Array(0), mid: new Float32Array(0), high: new Float32Array(0), grid: false, analysed: false, analysis: null, tempo: null, key: "", keyInfo: null });

/**
 * The columns of a track's waveform from an analysis's band peaks: `columns` spread evenly from `t0`
 * to `seconds` (seconds of the track; before its start there is no sound). Each is the largest peak of
 * its stretch, lit by the one rule of levels.js: a peak is taken as the RMS of a sine of that peak
 * (peak / √2), so a slot means the same loudness as a meter's light.
 * @param {import("./analysis.js").Analysis} analysis
 * @param {number} t0
 * @param {number} seconds
 * @param {number} columns
 */
function columnsOf({ peaks, pps }, t0, seconds, columns) {
  const n = Math.floor(peaks.length / 3);
  /** @type {Record<string, any>} */
  const points = { columns: n };
  /** @type {Record<string, Float32Array>} */
  const out = {};
  BAND_NAMES.forEach((band, b) => {
    const lit = (points[band] = new Float32Array(n));
    for (let i = 0; i < n; i += 1) lit[i] = lightOfLevel(peaks[3 * i + b] * Math.SQRT1_2);
    out[band] = new Float32Array(columns);
  });
  const span = (seconds - t0) / columns;
  for (let j = 0; j < columns; j += 1) {
    const [from, to] = [(t0 + j * span) * pps, (t0 + (j + 1) * span) * pps];
    for (const band of BAND_NAMES) out[band][j] = peakOf(points, band, from, to);
  }
  return out;
}

/**
 * The track a deck plays, shows and places by. With an analysis that found a tempo, its beats are those
 * of the beat grid: beat 0 is a bar start at or before the start of the track (t0 seconds, 0 or less),
 * so the bar marks fall on the grid's bars (the first beat found is taken as a bar start until the
 * person sets one), and the waveform is the analysis's band peaks, COLUMNS_PER_BEAT columns a beat.
 * Without a tempo, a "beat" is a second (tempo 60), and the waveform is the analysis's peaks, or the
 * engine's own overview (`view`, overview.js) while there is no analysis.
 * @param {{ id: string, title: string }} about
 * @param {{ seconds: number, sampleRate: number }} sound
 * @param {{ analysis?: import("./analysis.js").Analysis | null, view?: import("./overview.js").Overview | null }} from
 */
export function trackOf({ id, title }, { seconds, sampleRate }, { analysis, view }) {
  const grid = analysis?.tempo?.grid;
  const bpm = grid ? grid.bpm : 60;
  const per = 60 / bpm;
  const bar = BEATS_PER_BAR * per;
  const start = grid ? grid.first_beat + grid.bar_beat * per : 0; // a bar start in the track
  const t0 = start - bar * Math.ceil(start / bar);
  const beats = (seconds - t0) / per;
  const columns = analysis ? Math.max(1, Math.round(beats * (grid ? COLUMNS_PER_BEAT : OVERVIEW_PER_SECOND))) : (view?.columns ?? 0);
  const bands = analysis ? columnsOf(analysis, t0, seconds, columns) : (view ?? NO_TRACK);
  return {
    id,
    title,
    loaded: true,
    seconds,
    sampleRate,
    bpm,
    t0,
    from: -t0 / per || 0, // never -0
    beats,
    bars: Math.max(1, Math.ceil(beats / BEATS_PER_BAR)),
    columns,
    low: bands.low,
    mid: bands.mid,
    high: bands.high,
    grid: !!grid,
    analysed: !!analysis,
    analysing: !analysis, // until its analysis arrives, or is known not to come (analysed with null)
    analysis: analysis ?? null,
    tempo: analysis?.tempo ?? null,
    key: analysis?.key?.name ?? "",
    keyInfo: analysis?.key ?? null,
  };
}

/** Values a second in a sound's envelope (its RMS level over each hundredth of a second), for its light. */
export const ENVELOPE_RATE = 100;

/**
 * A sound's envelope: its RMS level over each hundredth of a second, from its start.
 * @param {Float32Array} x Mono samples.
 * @param {number} rate
 */
export function envelopeOf(x, rate) {
  const per = Math.max(1, Math.round(rate / ENVELOPE_RATE));
  const out = new Float32Array(Math.ceil(x.length / per));
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    const end = Math.min(x.length, (i + 1) * per);
    for (let j = i * per; j < end; j += 1) sum += x[j] * x[j];
    out[i] = Math.sqrt(sum / per);
  }
  return out;
}

/** How far ahead (seconds) a message is sent that must land on an exact frame (the desk's clock, a roll's jumps). */
const AHEAD = 0.12;

/** The limit (web-audio-kit's Limits, device.js's engineLimits) that holds each kind of engine block. */
const LIMIT_OF = Object.freeze({ deck: "decks", tone: "tones", gain: "gains", split: "splits", crossfader: "crossfaders", limiter: "limiters", filter: "filters", fx: "fx", pads: "pads", drums: "drums", synth: "synths" });

/**
 * The engine blocks a setup's modules are made of, counted by the limit that holds each kind ("gains"): each
 * kind's chain, and the gains that sum a module's inputs past two.
 * @param {{ modules: { type: string, in?: string | string[] }[] }} setup
 */
export function blocksNeeded(setup) {
  /** @type {Record<string, number>} */
  const need = {};
  const add = (/** @type {string} */ kind, n = 1) => (need[LIMIT_OF[/** @type {keyof typeof LIMIT_OF} */ (kind)]] = (need[LIMIT_OF[/** @type {keyof typeof LIMIT_OF} */ (kind)]] ?? 0) + n);
  for (const module of setup.modules) {
    const half = HALVES[module.type];
    if (!half) continue;
    half.chain.forEach((kind) => add(kind));
    const inputs = /** @type {string[]} */ ([]).concat(module.in ?? []).length;
    if (!half.sides && inputs > 2) add("gain", inputs - 2);
  }
  return need;
}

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
    /** @type {Map<string, number>} when each sound of a player last began to sound, on the context's clock ("pads|3") */
    this.hits = new Map();
    /** @type {Map<string, Float32Array>} each loaded sound's envelope, for its light ("pads|3") */
    this.envelopes = new Map();
    /** @type {Map<string, { beats: number, frames: number, next: number, count: number, last: number }>} a loop roll held, by deck */
    this.rolls = new Map();
    /** The desk's tempo as last sent to the engine, and when the clock was last lined up (page time); the deck it follows. */
    this.deskBpm = 120;
    this.lead = "";
    this.alignedAt = -Infinity;
    /** The engine frame the last lining up lands on: readings from before it still show the old place. */
    this.alignFrame = 0;
    /** The engine frame of the latest reading, and when it arrived (page time): taken as each arrives, not at the next frame of the page, which can come 100 ms later in a slow browser. */
    this.frameAt = { frame: 0, at: 0 };
    this.engine.on("r", () => {
      const out = this.engine.reading(0);
      if (out) this.frameAt = { frame: out.frame, at: performance.now() };
    });
    /** @type {Promise<void>} sounds load one after the other */
    this.loading = Promise.resolve();
  }

  /** @type {any} an instance of the engine's WebAssembly on the page, once asked for */
  #page = null;

  /** An instance of the engine's WebAssembly on the page: the built-in sounds and the keys' pitches. */
  get page() {
    return (this.#page ??= new WebAssembly.Instance(this.wasm.module, {}).exports);
  }

  /** @type {Set<string>} tracks whose waveform the engine is measuring after their analysis did not come */
  #measuring = new Set();

  /** A deck was paused by the change being followed: its fade lands before any block leaves. */
  #fadeFirst = false;

  /**
   * Mirrors `rig` from now on, and builds its blocks.
   * @param {AppRig} rig
   */
  attach(rig) {
    this.rig = rig;
    rig.sound = this;
    rig.addEventListener("change", (e) => {
      // a deck paused by this change (Rig.load) fades out before any block leaves
      if (/** @type {CustomEvent} */ (e).detail.paused?.length) this.#fadeFirst = true;
      this.follow();
    });
    rig.addEventListener("set", (e) => {
      const module = rig.get(/** @type {CustomEvent} */ (e).detail.id);
      if (module) this.push(module);
    });
    // A deck starts: every synced deck that plays lines its beats up again (both must play for that).
    rig.addEventListener("transport", (e) => /** @type {CustomEvent} */ (e).detail.playing && this.realign());
    return this.follow();
  }

  /** The output's delay in ms when it is too late to cue by ear (device.js), else null. */
  get lateMs() {
    return tooLateToCue(this.ctx, this.row);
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
      if (half.sides) {
        const [left, right] = [module.spec.left ?? [], module.spec.right ?? []];
        if (left.length > 1 || right.length > 1) throw new Error(`${module.id} takes more than one module on a side; not in this version`);
        want.set(module.id, { module, half, a: left[0] ?? null, b: right[0] ?? null });
        continue;
      }
      // More than two inputs: gains in front sum them two by two, each a module of its own here ("master~1").
      let [a, rest] = [module.inputs[0] ?? null, module.inputs.slice(1)];
      rest.slice(0, -1).forEach((b, k) => {
        const id = `${module.id}~${k + 1}`;
        want.set(id, { module: /** @type {Module} */ (/** @type {unknown} */ ({ id, type: "mix", on: true, controls: {}, inputs: [a, b], spec: { id, type: "mix" } })), half: HALVES.mix, a, b });
        a = id;
      });
      want.set(module.id, { module, half, a, b: rest.at(-1) ?? null });
    }
    const master = [...rig.modules.values()].find((m) => m.type === "master")?.id ?? null;
    return { want, master };
  }

  /**
   * The module whose blocks carry the sound of `id` now: itself once its blocks are made; before
   * that, or through a kind that has no sound half yet, what flows into it.
   * @param {string | null} id
   * @param {Map<string, { a: string | null }>} want
   */
  #carrier(id, want) {
    for (let hops = 0; id && hops < 32; hops += 1) {
      if (this.made.has(id)) return id;
      id = want.get(id)?.a ?? this.rig?.get(id)?.inputs[0] ?? null;
    }
    return null;
  }

  /** @param {string | null} id @param {Map<string, { a: string | null }>} want */
  #heard(id, want) {
    const carrier = this.#carrier(id, want);
    return (carrier && this.made.get(carrier)?.blocks.at(-1)) ?? -1;
  }

  async #reconcile() {
    if (!this.rig) return;
    if (this.#fadeFirst) {
      this.#fadeFirst = false;
      await this.settle();
    }
    const { want, master } = this.#want();
    const blocks = this.blocks;
    // 1. Modules that are gone. Those that make sound go first: a deck fades to silence, so that what
    //    it fed carries silence (a crossfader switched off passes both its sides in full, and deck B
    //    was heard at full while a level went down to 1). Then every block of the others is switched
    //    off in one batch: each passes what reaches it, so after one glide the whole chain passes its
    //    input and no module is ever heard half gone (a channel's Level gone before its Gain swelled
    //    the sound). Then they go, readers before what they read (the reverse of the order they were
    //    made); each passes exactly its input by then, so taking it out changes nothing heard.
    const gone = [...this.made].reverse().filter(([id, made]) => want.get(id)?.module.type !== made.type);
    const sounds = gone.filter(([, made]) => BLOCK_KINDS[HALVES[made.type].chain[0]].source);
    const others = gone.filter((g) => !sounds.includes(g));
    const leave = async (/** @type {[string, { blocks: number[] }]} */ [id, made]) => {
      for (const block of [...made.blocks].reverse()) await this.#drop(block);
      this.made.delete(id);
    };
    for (const g of sounds) await leave(g);
    const quiet = others.flatMap(([, made]) => made.blocks).filter((block) => blocks.value(block, "on") !== 0);
    if (quiet.length) {
      blocks.commit(quiet.map((block) => ({ frame: 0, block, control: "on", value: 0 })));
      await this.settle();
    }
    for (const g of others) await leave(g);
    // 2. New modules, in the order the sound flows. The readers that should hear a module take each of
    //    its blocks in turn, each block starting from exactly what they heard: so a module put between
    //    two others (a level that adds an EQ after a deck) makes no click whatever its blocks do.
    for (const [id, w] of want) {
      if (this.made.has(id)) continue;
      const made = { type: w.module.type, blocks: /** @type {number[]} */ ([]) };
      this.made.set(id, made);
      const values = w.half.values(w.module);
      const into = this.#readers(id, want, master);
      w.half.chain.forEach((kind, k) => {
        const controls = Object.fromEntries(values.filter(([i]) => i === k).map(([, control, value]) => [control, value]));
        if (BLOCK_KINDS[kind].source) made.blocks.push(blocks.add(kind, { into, controls }));
        else made.blocks.push(blocks.add(kind, { a: k ? made.blocks[k - 1] : this.#heard(w.a, want), b: k ? -1 : this.#heard(w.b, want), into, controls }));
      });
      if (!BLOCK_KINDS[w.half.chain[0]].source || w.half.chain.length > 1) await this.settle();
      if (w.module.type === "pads" || w.module.type === "drums") this.#kit(w.module);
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
   * The readers (blocks and ports) that should hear module `id`, which is being made, now: those
   * whose wanted input it carries.
   * @param {string} id
   * @param {Map<string, { a: string | null, b: string | null }>} want
   * @param {string | null} master
   * @returns {[number, "in_a" | "in_b"][]}
   */
  #readers(id, want, master) {
    /** @type {[number, "in_a" | "in_b"][]} */
    const into = [];
    if (this.#carrier(master, want) === id) into.push([0, "in_a"]);
    for (const [other, w] of want) {
      const first = other === id ? undefined : this.made.get(other)?.blocks[0];
      if (first === undefined) continue;
      if (this.#carrier(w.a, want) === id) into.push([first, "in_a"]);
      if (this.#carrier(w.b, want) === id) into.push([first, "in_b"]);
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
   * Sends the values of a module's controls that differ from what the engine holds, in one batch: at once, or
   * with a jump that lands on engine frame `at` (a deck's loop left with a snapped cue jump). Such a jump begins
   * two glides before its frame (seek), so the batch lands there too, before the jump switches the place: a
   * loop still on then would bring the new place back into it.
   * @param {Module} module
   * @param {number} [at]
   */
  push(module, at) {
    const made = this.made.get(module.id);
    const half = HALVES[module.type];
    if (!made || !half || made.blocks.length !== half.chain.length) return;
    if (module.deck instanceof TrackDeck) module.deck.rate = deckRate(module);
    const batch = half
      .values(module)
      .map(([k, control, value]) => ({ frame: 0, block: k === "out" ? 0 : made.blocks[k], control, value }))
      .filter((m) => this.blocks.value(m.block, m.control) !== m.value);
    if (!batch.length) return;
    if (at === undefined) this.blocks.commit(batch);
    else this.blocks.commit(batch, { at: Math.max(0, at - 2 * this.engine.glideFrames) });
  }

  /**
   * Jumps a deck to a place in its track. A playing deck lands on `at` with that place at full level (the
   * engine fades out and switches in the two glides before; one sent later lands two glides after it arrives).
   * @param {Module} module
   * @param {number} frames The place in track frames.
   * @param {number} [at] The engine frame it lands on; left out, at once.
   */
  seek(module, frames, at) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined) return;
    const m = { frame: 0, block, control: "seek", value: Math.max(0, Math.round(frames)) };
    if (at === undefined) {
      this.blocks.commit([m]);
      return;
    }
    this.engine.send({ ...m, frame: at }); // on an exact frame (a snapped cue jump)
    this.#holdDesk(at);
  }

  /**
   * Until a jump sent for `at` has landed (on its frame, or two glides after it arrives when sent late), the
   * deck's readings still show its old place, which may be a loop that repeats: the desk counts on and lines
   * up with the deck only after the jump.
   * @param {number} [at] The engine frame the jump lands on; left out, sent now.
   */
  #holdDesk(at) {
    this.alignFrame = Math.max(this.alignFrame, (at ?? this.now() + AHEAD * this.ctx.sampleRate) + this.engine.glideFrames);
  }

  /**
   * Moves a deck's place by `frames` track frames, counted from where it is when the message lands
   * (the engine's `shift`), so the move is exact however long the message takes.
   * @param {Module} module
   * @param {number} frames
   * @param {number} [at] The engine frame it lands on; left out, at once.
   */
  shift(module, frames, at) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined || !frames) return;
    const m = { frame: 0, block, control: "shift", value: frames };
    if (at === undefined) this.blocks.commit([m]);
    else this.engine.send({ ...m, frame: at }); // on an exact frame (a loop roll's jump)
  }

  /**
   * Once a frame, before the modules read: every deck takes its place from the readings, and a synced
   * deck holds the tempo of the deck it follows (whose Tempo fader may have moved).
   * @param {number} seconds
   */
  step(seconds) {
    for (const [id, made] of this.made) {
      const module = this.rig?.get(id);
      const deck = module?.deck;
      if (!(deck instanceof TrackDeck)) continue;
      deck.follow(this.engine.reading(made.blocks[0]), seconds);
      if (module?.controls.sync) this.#hold(module);
    }
    const out = this.engine.reading(0);
    if (!out || !this.rig) return;
    this.#desk(out);
    this.#rolls();
    this.rig.bpm = this.deskBpm;
    this.rig.beat = out.position + ((performance.now() - this.frameAt.at) / 1000) * (this.deskBpm / 60);
  }

  /**
   * The context time (seconds) of engine frame `frame`: the engine counts its frames from its own first block,
   * and its readings say which context frame that was (origin); where they cannot, it is told from the
   * context's clock now against the engine's frame now.
   * @param {number} frame
   */
  contextTime(frame) {
    const sr = this.ctx.sampleRate;
    const origin = /** @type {any} */ (this.engine).origin ?? this.ctx.currentTime * sr - this.now();
    return (frame + origin) / sr;
  }

  /** The engine frame now, as the page can tell: the latest reading's, moved on by the time since it arrived. */
  now() {
    return this.frameAt.frame + ((performance.now() - this.frameAt.at) / 1000) * this.ctx.sampleRate;
  }

  /**
   * The engine frame of the desk's next beat on a grid of `grid` beats, at least AHEAD seconds from now, so
   * that a message sent for it lands on it (a page cannot know the engine's frame closer than that).
   * @param {number} grid
   */
  nextBeatFrame(grid) {
    return this.beatFrameAfter(grid, this.now() + AHEAD * this.ctx.sampleRate);
  }

  /**
   * The engine frame of the desk's first beat on a grid of `grid` beats at or after frame `from`, by the
   * clock's latest reading (the engine's own rule: the first frame at or after the beat's time).
   * @param {number} grid
   * @param {number} from
   */
  beatFrameAfter(grid, from) {
    const out = this.engine.reading(0);
    if (!out) return Math.round(from);
    const per = (60 * this.ctx.sampleRate) / this.deskBpm;
    const beat = out.position + (from - out.frame) / per;
    return Math.ceil(out.frame + (Math.ceil(beat / grid - 1e-9) * grid - out.position) * per - 1e-6);
  }

  /**
   * The desk's clock follows the deck that leads: one that plays and has a beat grid, not synced first. Its
   * tempo is the deck's (its track's tempo times its speed) and its beats are the deck's, so that beat 0 of
   * the desk is a bar start of the track and the drum machine's pattern starts on its bars. The two places
   * are compared in one reading (the same frame); when they differ, or the tempo changed, both are sent for
   * a frame AHEAD seconds on. They land on it; should a busy page send them after it has passed, the engine
   * counts the place on from that frame, so it is still right. While the deck it follows repeats, the desk takes
   * only its tempo and counts on: so the drum machine and the pads' snap never lose the beat. A loop roll (its place
   * goes back and forth) ends with the deck back where the music would have been (unroll); a deck loop ends with
   * the deck where the loop left it, and the desk then lines up with it again, once (a loop of whole beats from a
   * beat moves the desk by whole beats, so the steps stay on the beat).
   * @param {Reading} out The output's reading: the desk's place.
   */
  #desk(out) {
    const decks = [...(this.rig?.modules.values() ?? [])].filter((m) => m.type === "deck" && m.on && m.deck instanceof TrackDeck && m.deck.playing && m.deck.track.grid);
    const lead = decks.find((m) => !m.controls.sync) ?? decks[0];
    const block = lead && this.made.get(lead.id)?.blocks[0];
    const r = block !== undefined ? this.engine.reading(block) : null;
    this.lead = lead?.spec.deck ?? "";
    if (!lead || !r || r.frame !== out.frame || out.frame <= this.alignFrame || performance.now() - this.alignedAt < 250) return;
    const rate = deckRate(lead);
    const bpm = clamp(lead.deck.track.bpm * rate, 20, 300);
    const beat = lead.deck.beatAt(r.position);
    const loop = lead.loop;
    const repeats = this.rolls.has(lead.id) || (!!loop?.on && loop.to > loop.from);
    if (bpm === this.deskBpm && (repeats || Math.abs(beat - out.position) < 0.005)) return;
    const sr = this.ctx.sampleRate;
    const at = Math.round(Math.max(r.frame, this.now()) + AHEAD * sr);
    const there = lead.deck.beatAt(r.position + (at - r.frame) * rate * (lead.deck.track.sampleRate / sr));
    const tempo = { frame: at, block: 0, control: "tempo", value: bpm };
    this.engine.send(repeats ? [tempo] : [tempo, { frame: at, block: 0, control: "beat", value: there }]);
    this.deskBpm = bpm;
    this.alignedAt = performance.now();
    this.alignFrame = at;
  }

  /** The letter of the deck the desk's clock follows now, or "" (it runs on at its own tempo). */
  leadName() {
    return this.lead ?? "";
  }

  /** The built-in sounds, into new pads (sounds 1 to 16) or a new drum machine (its four rows), one after the other. @param {Module} module */
  #kit(module) {
    const count = module.type === "pads" ? PADS : DRUM_ROWS.length;
    for (let n = 0; n < count; n += 1) {
      const frames = this.page.eng_kit(n, this.ctx.sampleRate);
      const x = new Float32Array(this.page.memory.buffer, this.page.eng_kit_ptr(), frames).slice();
      this.envelopes.set(`${module.id}|${n}`, envelopeOf(x, this.ctx.sampleRate));
      this.#loadSound(module, n, { sampleRate: this.ctx.sampleRate, channels: [x] });
    }
  }

  /**
   * Loads a sound into sound `n` of a player's block, after those already on their way. The engine refuses
   * a sound while it plays: then it is tried again after a short wait, a few times.
   * @param {Module} module
   * @param {number} n
   * @param {{ sampleRate: number, channels: Float32Array[] }} sound At the engine's rate.
   */
  #loadSound(module, n, sound) {
    const run = this.loading.then(async () => {
      for (let tries = 0; tries < 20; tries += 1) {
        const block = this.made.get(module.id)?.blocks[0];
        if (block === undefined) return false;
        const done = await this.engine.load(block, sound, { sound: n });
        if (done.ok) return true;
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    });
    this.loading = run.then(() => {}, () => {});
    return run;
  }

  /**
   * A person's own sound for sound `n` (16 to 31: the second bank) of the pads: at the engine's rate (an
   * OfflineAudioContext converts it, where it is at another), at most the settings table's soundSeconds of
   * it, the last 5 ms faded out so that a cut sound does not end with a click. Resolves with whether the
   * engine took it, and its seconds.
   * @param {Module} module
   * @param {number} n
   * @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   */
  async loadSound(module, n, decoded) {
    const rate = this.ctx.sampleRate;
    const sound = decoded.sampleRate === rate ? decoded : await resample(decoded, rate);
    const most = Math.round(this.row.soundSeconds * rate);
    const channels = sound.channels.slice(0, 2).map((c) => c.slice(0, most));
    const fade = Math.min(channels[0].length, Math.round(rate * 0.005));
    for (const c of channels) for (let i = 0; i < fade; i += 1) c[c.length - 1 - i] *= i / fade;
    const mono = channels.length > 1 ? channels[0].map((v, i) => 0.5 * (v + channels[1][i])) : channels[0];
    this.envelopes.set(`${module.id}|${n}`, envelopeOf(mono, rate));
    const ok = await this.#loadSound(module, n, { sampleRate: rate, channels });
    return { ok, seconds: channels[0].length / rate, cut: sound.channels[0].length > most };
  }

  /**
   * A pad's hit: sound `n` of the pads, at once or on the desk's next snapped beat (the engine snaps it).
   * Its light starts when it sounds.
   * @param {Module} module
   * @param {number} n
   */
  hit(module, n) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined) return;
    this.engine.send({ block, control: "hit", value: n });
    const snap = +module.controls.snap;
    const now = this.now();
    const wait = snap > 0 ? Math.max(0, this.beatFrameAfter(snap, now) - now) : 0;
    this.hits.set(`${module.id}|${n}`, this.ctx.currentTime + wait / this.ctx.sampleRate);
  }

  /**
   * Cues mode: a deck's cue point `i`, as the deck's own cue pad (mark): an empty one takes the place the music
   * is at; a set one takes the music there (leaving a loop it lies outside), on the desk's next snapped beat
   * (`snap` beats; 0 at once).
   * @param {Module} deck
   * @param {number} i
   * @param {number} snap
   */
  cueJump(/** @type {any} */ deck, i, snap) {
    const d = deck.deck;
    return deck.mark(i, snap > 0 && d instanceof TrackDeck && d.playing ? this.nextBeatFrame(snap) : undefined);
  }

  /**
   * Loop roll: from the deck's next beat on a grid of `beats`, the last `beats` of it repeat while the pad is
   * held (each repeat is an exact move of the place back, sent for its frame ahead of time); let go, the
   * deck goes on where it would have been (the moves are taken back in one). Returns what to say, or "".
   * @param {Module} deck
   * @param {number} beats
   */
  roll(deck, beats) {
    const d = deck.deck;
    if (!(d instanceof TrackDeck) || !d.playing) return `Loop roll needs deck ${deck.spec.deck} playing`;
    if (!d.track.grid) return `Loop roll needs a beat grid on deck ${deck.spec.deck}`;
    this.unroll(deck);
    const frames = ((beats * 60) / (d.track.bpm * deckRate(deck))) * this.ctx.sampleRate; // engine frames of `beats` of the deck
    const start = this.nextBeatFrame(beats);
    this.rolls.set(deck.id, { beats, frames, next: start + frames, count: 0, last: start });
    this.#rolls();
    return "";
  }

  /** The pad of a loop roll is let go: the deck goes on where it would have been. @param {Module | undefined} deck */
  unroll(deck) {
    const roll = deck && this.rolls.get(deck.id);
    if (!deck || !roll) return;
    this.rolls.delete(deck.id);
    const d = deck.deck;
    const back = (roll.count * roll.beats * 60 * d.track.sampleRate) / d.track.bpm;
    // after the last jump already sent, which still lands
    const at = roll.last > this.now() ? Math.ceil(roll.last + 1) : undefined;
    if (back) this.shift(deck, back, at);
    this.#holdDesk(at); // until the deck is back, its readings still show the rolled place
  }

  /** Sends each held roll's next jumps that fall within AHEAD seconds. */
  #rolls() {
    const soon = this.now() + AHEAD * this.ctx.sampleRate;
    const pads = [...(this.rig?.modules.values() ?? [])].find((m) => m.type === "pads");
    for (const [id, roll] of this.rolls) {
      const deck = this.rig?.get(id);
      // a roll ends with its deck's playing, and with the pads (switched off, out of Loop roll, gone with the level)
      if (!deck?.deck?.playing || !pads?.on || pads.controls.mode !== "roll") {
        this.unroll(deck);
        continue;
      }
      while (roll.next < soon) {
        const at = Math.round(roll.next);
        this.shift(deck, -(roll.beats * 60 * deck.deck.track.sampleRate) / deck.deck.track.bpm, at);
        Object.assign(roll, { count: roll.count + 1, last: at, next: roll.next + roll.frames });
      }
    }
  }

  /**
   * A synth note starts or is let go; a note is known by its frequency.
   * @param {Module} module
   * @param {number} hz
   * @param {boolean} on
   */
  note(module, hz, on) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block !== undefined) this.engine.send({ block, control: on ? "note_on" : "note_off", value: hz });
  }

  /** The pitch of a key (69 is the A at 440 Hz) from pitch-math, through the engine's eng_note_hz. @param {number} key */
  noteHz(key) {
    return this.page.eng_note_hz(key);
  }

  /** Every synced deck that plays lines its beats up again: a deck started, or a beat grid changed. */
  realign() {
    for (const module of this.rig?.modules.values() ?? []) if (module.controls.sync && module.deck?.playing) this.align(module).catch(() => {});
  }

  /** @param {Module} module A synced deck. */
  #hold(module) {
    const leader = leaderOf(/** @type {AppRig} */ (this.rig), module);
    const match = leader && module.deck.track.grid ? matchRate(module.deck.track.bpm, tempoBpm(leader)) : null;
    const tempo = match && tempoOf(match.rate);
    if (match && tempo !== module.controls.tempo) this.rig?.set(module.id, "tempo", tempo);
  }

  /**
   * Sync (DESIGN.md section 8, the deck): the deck takes the tempo of the deck it follows (leaderOf),
   * from both beat grids, and holds it while Sync is on; when both play, its beats are moved onto the
   * other's. Resolves with what to say after the deck's name; Sync stays off when it cannot work.
   * @param {Module} module
   * @returns {Promise<string>}
   */
  async sync(module) {
    const rig = /** @type {AppRig} */ (this.rig);
    const { track } = module.deck;
    const off = (/** @type {string} */ why) => (rig.set(module.id, "sync", false), why);
    if (!track.loaded) return off(": Sync needs a track on this deck");
    if (!track.grid) return off(track.analysed ? ": Sync needs a beat grid, and no steady beat was found in this track" : track.analysing ? ": Sync needs a beat grid, and this track is still being analysed" : ": Sync needs a beat grid, and this track could not be analysed");
    const leader = leaderOf(rig, module);
    if (!leader) return off(": Sync needs another deck with a track that has a beat grid");
    const other = `deck ${leader.spec.deck ?? leader.id}`;
    const match = matchRate(track.bpm, tempoBpm(leader));
    if (!match) return off(`: ${other} plays at ${tempoBpm(leader).toFixed(1)} BPM, too far from this track's ${track.bpm.toFixed(1)} for the Tempo fader (8 % either way)`);
    rig.set(module.id, "sync", true);
    rig.set(module.id, "tempo", tempoOf(match.rate));
    const moved = await this.align(module);
    // a tempo the person has not chosen is the analysis's reading, which can be a related tempo
    const read = [module, leader].filter((m) => !(m.deck.track.tempo?.chosen >= 0)).map((m) => `deck ${m.spec.deck ?? m.id}`);
    const beats = moved == null ? "; the beats line up once both play" : "; beats lined up";
    const how = match.times === 1 ? "" : match.times === 2 ? " (at twice its tempo)" : " (at half its tempo)";
    const said = read.length === 1 ? `. The tempo of ${read[0]} is ${AS_ANALYSED}` : read.length ? `. The tempos of ${read.join(" and ")} are ${AS_ANALYSED}` : "";
    return `: Sync to ${other}${how}, ${(track.bpm * match.rate).toFixed(1)} BPM${beats}${said}`;
  }

  /**
   * Moves a synced deck's beats onto those of the deck it follows, once both play: their tempos match,
   * so their beats keep their distance from then on, and that distance is read from one reading of both
   * (the same frame) and taken away by an exact move of the place. Resolves with the beats moved, or
   * null when it could not be done (Sync off, a deck stopped, no reading).
   * @param {Module} module
   * @returns {Promise<number | null>}
   */
  async align(module) {
    await this.settle(); // the tempo (and a start) have landed
    const leader = this.rig && leaderOf(this.rig, module);
    const match = leader && matchRate(module.deck.track.bpm, tempoBpm(leader));
    if (!leader || !match || !module.controls.sync || !module.deck.playing || !leader.deck.playing) return null;
    const [mine, theirs] = [module, leader].map((m) => this.engine.reading(/** @type {number} */ (this.made.get(m.id)?.blocks[0])));
    if (!mine || !theirs) return null;
    const d = phaseShift(module.deck.beatAt(mine.position), leader.deck.beatAt(theirs.position), match.times, module.deck.track.from);
    module.deck.shift(d);
    return d;
  }

  /**
   * An analysis arrived, or the person chose another reading of its tempo: every deck that holds that
   * track takes its beat grid and waveform, and stays where it is in the music; synced decks line their
   * beats up again. With null, the analysis will not come (it failed, its track left the list, it does
   * not fit this device, or this browser cannot analyse): the decks stop waiting for it and say so, and
   * a deck that holds the track with no waveform (it was loaded while the analysis was coming, so the
   * engine measured none) gets the engine's, from the track decoded once more by `again`: only now, so
   * that a track is not held twice while its analysis runs.
   * @param {string} id
   * @param {import("./analysis.js").Analysis | null} analysis
   * @param {() => Promise<{ sampleRate: number, channels: Float32Array[] }>} [again]
   */
  async analysed(id, analysis, again) {
    let moved = false;
    for (const deck of this.#holding(id)) {
      if (!analysis) {
        if (deck.track.analysing) deck.track = { ...deck.track, analysing: false };
      } else if (deck.track.analysis !== analysis) {
        deck.regrid(trackOf(deck.track, deck.track, { analysis }));
        moved = true;
      }
    }
    if (moved) this.realign();
    const bare = () => this.#holding(id).filter((deck) => !deck.track.analysis && !deck.track.columns);
    if (analysis || !again || this.#measuring.has(id) || !bare().length) return;
    this.#measuring.add(id); // once, however many ways the news comes
    try {
      const view = await overview(this.wasm.module, await again());
      for (const deck of bare()) deck.regrid({ ...trackOf(deck.track, deck.track, { analysis: null, view }), analysing: false });
    } finally {
      this.#measuring.delete(id);
    }
  }

  /** The decks that hold track `id` now. @param {string} id @returns {TrackDeck[]} */
  #holding(id) {
    return [...(this.rig?.modules.values() ?? [])].map((m) => m.deck).filter((deck) => deck instanceof TrackDeck && deck.track.loaded && deck.track.id === id);
  }

  /**
   * Writes what leaves a module now into module.out, from the engine's readings of its last block,
   * and the kind's other readings (its half's `read`: the master's and the channel's `rms`, the
   * master's `limiting` and `lr` (its left and right meters), the channel's `pre` and `clip`). Each reading's peak is the largest since
   * the last frame, so that a clip between two frames is never missed, and its bands are their levels over every reading since the last
   * frame, so that a slow page's lights see all of the sound and not only the moments it draws (levels.js, widen).
   * @param {Module} module
   * @param {number} [seconds] Since the last frame.
   */
  out(module, seconds = 0) {
    const made = this.made.get(module.id);
    const r = made?.blocks.map((block) => {
      const reading = this.engine.reading(block);
      if (reading) Object.assign(reading, { peak: this.engine.peak(block) }, this.engine.mean(block));
      return reading;
    });
    const last = r?.at(-1);
    for (const band of BAND_NAMES) module.out[band] = last ? lightOfLevel(last[band]) : 0;
    if (r && last && made.blocks.length === HALVES[module.type]?.chain.length) HALVES[module.type].read?.(module, r, seconds, this);
  }

  /**
   * Loads a decoded track onto a deck: the deck is paused first (the engine takes a track only while
   * the deck cannot be heard), and the track goes to the engine in paced chunks. With its analysis the
   * deck has its beat grid and waveform at once. Without one, the analysis comes later (analysed), and
   * its peaks draw the waveform; only a track whose analysis will not come (`coming` false) has the
   * engine measure the overview meanwhile, so the page does not do that work (and hold that memory)
   * twice.
   * @param {Module} module A deck.
   * @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   * @param {{ id: string, title: string }} about The track's fingerprint and name.
   * @param {import("./analysis.js").Analysis | null} [analysis]
   * @param {boolean} [coming] Its analysis is on its way.
   */
  async load(module, decoded, about, analysis = null, coming = false) {
    await this.follow();
    const block = this.made.get(module.id)?.blocks[0];
    const deck = module.deck;
    if (block === undefined || !(deck instanceof TrackDeck)) throw new Error(`${module.id} is not a deck on the desk`);
    if (deck.playing) {
      deck.playing = false;
      await this.settle();
    }
    deck.take({ ...NO_TRACK, id: about.id, title: about.title, loading: true });
    const [sent, view] = await Promise.all([this.engine.load(block, decoded, { chunkSamples: this.row.chunkSamples, window: this.row.loadWindow }), analysis || coming ? null : overview(this.wasm.module, decoded)]);
    if (!sent.ok) {
      deck.take(NO_TRACK);
      throw new Error(sent.replaced ? "another track was loaded onto this deck meanwhile" : "the deck refused the track");
    }
    const frames = decoded.channels[0].length;
    const seconds = frames / decoded.sampleRate;
    deck.take({ ...trackOf(about, { seconds, sampleRate: decoded.sampleRate }, { analysis, view }), analysing: !analysis && coming });
    return { seconds, frames };
  }
}

/**
 * A deck that plays a real track in the engine. It offers what the kit's waveform and place slider
 * and the deck element read (track, beat, playing, bpm, cue, seek, left), like the made-up Deck.
 * Its place is counted in the beats of the track's beat grid, from a bar start at or before the start
 * of the track (trackOf); without a grid the track's tempo is taken as 60, so one "beat" is one
 * second, and the place slider says minutes and seconds. The place always comes from the engine's
 * clock (its readings); between two readings it is carried on at the deck's speed.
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
    /** True once the track has played to its end (the deck then stops). */
    this.ended = false;
  }

  /** A beat grid: Cue and the marks go on the beat; without one they take the exact place. */
  get grid() {
    return !!this.track.grid;
  }

  /** The place in the track, in seconds. */
  get time() {
    return this.track.t0 + this.beat * this.#per;
  }

  /** The place in beats of a place in track frames (an engine reading's). @param {number} position */
  beatAt(position) {
    return (position / this.track.sampleRate - this.track.t0) / this.#per;
  }

  get playing() {
    return this.#playing;
  }

  set playing(on) {
    const go = !!on && this.track.loaded;
    if (go === this.#playing) return;
    if (go && this.beat >= this.track.beats - 0.05) this.seek(this.track.from);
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

  /**
   * A track arrives (or NO_TRACK when it goes): the deck stops at its start with no loop and no cue points
   * (the page brings back those kept for the track, setCues), and the desk rebuilds the deck.
   * @param {any} track
   */
  take(track) {
    if (this.#playing) this.playing = false;
    this.track = track;
    this.beat = this.cue = this.#base = track.from;
    this.ended = false;
    this.module.loop = null;
    this.module.setCues?.([]);
    this.rig.sound?.push(this.module);
    this.rig.changed("track", this.module.id);
  }

  /**
   * The same track with its analysis (a beat grid, a waveform): the deck stays where it is in the music,
   * and its cue point too; the desk rebuilds the deck.
   * @param {any} track
   */
  regrid(track) {
    const [time, cue] = [this.time, this.track.t0 + this.cue * this.#per];
    this.track = track;
    this.beat = this.#base = (time - track.t0) / this.#per;
    this.cue = (cue - track.t0) / this.#per;
    this.#baseAt = performance.now();
    this.rig.changed("track", this.module.id);
  }

  /**
   * Moves the place by `beats`, exactly (the engine counts it from where it is when the message lands).
   * Like the engine, it stops at the start of the track.
   * @param {number} beats
   */
  shift(beats) {
    if (!this.track.loaded || !beats) return;
    const by = Math.max(this.track.from, this.beat + beats) - this.beat;
    this.beat += by;
    this.#base += by;
    this.#seekAt = performance.now();
    this.rig.sound?.shift(this.module, beats * this.#per * this.track.sampleRate);
  }

  /** Takes the track off the deck: it stops and is silent (its sound stays in the engine until another track is loaded). */
  unload() {
    this.take(NO_TRACK);
  }

  /**
   * Jumps to a place, in beats: at once, or on engine frame `at` (a cue jump snapped to the desk's beat).
   * @param {number} beat
   * @param {number} [at]
   */
  seek(beat, at) {
    if (!this.track.loaded) return;
    this.beat = clamp(beat, this.track.from, this.track.beats);
    this.#seekAt = performance.now() + (at === undefined || !this.rig.sound ? 0 : Math.max(0, (at - this.rig.sound.now()) / this.rig.sound.ctx.sampleRate) * 1000);
    this.#rebase();
    this.ended = false;
    this.rig.sound?.seek(this.module, this.time * this.track.sampleRate, at);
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
      const at = this.beatAt(r.position);
      if (settled || Math.abs(at - this.beat) < 0.25) {
        this.#base = at;
        this.#baseAt = now;
      }
    }
    const moving = this.#playing && this.module.on;
    if (moving) this.beat = Math.min(this.track.beats, this.#base + ((now - this.#baseAt) / 1000 / this.#per) * this.rate);
    else if (settled) this.beat = this.#base;
    // between two readings a looping deck goes back at the loop's end, as the engine does
    const loop = this.module.loop;
    if (moving && loop?.on && loop.to > loop.from) this.beat = wrapLoop(this, loop, this.beat);
    if (this.#playing && this.beat >= this.track.beats) {
      this.playing = false;
      this.ended = true;
    }
  }
}
