// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The made-up signal: deterministic tracks with the parts a dance track has, and one-shot sounds.
// Nothing here makes sound. It is the stand-in for the sound engine: the desk runs on it with
// `?demo` (pictures, interface tests on a machine without sound) and the kinds of later levels
// (pads, drums, synth, looper, effects) still move by it until they get their sound. With the
// engine (sound.js), the engine's readings fill module.out instead, and nothing else changes.
//
// The helpers every module shares (clamp, follow, the bands, say, the clock) live in the design
// system and are imported from there; this file holds only what is made up.

import { BANDS, BAND_NAMES, BEATS_PER_BAR, axis, bandOf, clamp, levelOf } from "@chethandvg/design-system/core.js";

export const COLUMNS_PER_BEAT = 24;

/** A small seeded generator (mulberry32): the same seed gives the same numbers every time. */
function random(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What plays in each part of a track; `from` and `to` are fractions of its length.
const SECTIONS = [
  { name: "Intro", from: 0, to: 0.125, kick: 0.7, hats: 1 },
  { name: "Groove", from: 0.125, to: 0.25, kick: 1, bass: 1, hats: 1 },
  { name: "Full", from: 0.25, to: 0.375, kick: 1, bass: 1, clap: 1, hats: 1, lead: 1 },
  { name: "Break", from: 0.375, to: 0.5, pad: 1, lead: 0.5, riser: 1 },
  { name: "Drop", from: 0.5, to: 0.75, kick: 1, bass: 1, clap: 1, hats: 1, lead: 1, pad: 0.5 },
  { name: "Vary", from: 0.75, to: 0.875, kick: 1, bass: 1, clap: 1, hats: 1, pad: 1 },
  { name: "Outro", from: 0.875, to: 1, kick: 0.8, hats: 1 },
];

/**
 * A made-up dance track as three band envelopes (low, mid, high), `COLUMNS_PER_BEAT` values a beat.
 * It has the parts a real one has (kick on every beat, clap on two and four, hats between, a bass
 * line, a break and a drop), so waveforms, meters and lights behave like music.
 * @param {number} [seed]
 * @param {{ bpm?: number, bars?: number, title?: string, key?: string }} [options]
 */
export function makeTrack(seed = 1, { bpm = 120, bars = 64, title = "Track", key = "A minor" } = {}) {
  const rand = random(seed);
  const beats = bars * BEATS_PER_BAR;
  const n = beats * COLUMNS_PER_BEAT;
  /** @type {Record<string, Float32Array>} */
  const data = { low: new Float32Array(n), mid: new Float32Array(n), high: new Float32Array(n) };
  // An event at `at` beats that dies away over `decay` beats.
  const hit = (band, at, gain, decay) => {
    const first = Math.round(at * COLUMNS_PER_BEAT);
    const rate = decay * COLUMNS_PER_BEAT;
    for (let i = 0; i < rate * 5 && first + i < n; i += 1) data[band][first + i] += gain * Math.exp(-i / rate);
  };
  const bassLine = Array.from({ length: 16 }, (_, step) => (step % 4 !== 0 && rand() < 0.55 ? 0.4 + rand() * 0.3 : 0));
  const leadLine = Array.from({ length: 16 }, () => (rand() < 0.35 ? 0.3 + rand() * 0.4 : 0));
  for (let bar = 0; bar < bars; bar += 1) {
    const part = /** @type {any} */ (SECTIONS.find((s) => bar / bars < s.to));
    const start = bar * BEATS_PER_BAR;
    const along = (bar / bars - part.from) / (part.to - part.from); // 0 to 1 through the part
    for (let step = 0; step < 16; step += 1) {
      const at = start + step / 4;
      if (part.kick && step % 4 === 0) {
        hit("low", at, part.kick, 0.22);
        hit("mid", at, 0.2 * part.kick, 0.05);
      }
      if (part.bass && bassLine[step]) {
        hit("low", at, bassLine[step] * part.bass, 0.3);
        hit("mid", at, 0.15, 0.2);
      }
      if (part.clap && step % 8 === 4) {
        hit("mid", at, 0.9, 0.18);
        hit("high", at, 0.5, 0.12);
      }
      if (part.hats) {
        if (step % 4 === 2) hit("high", at, 0.6, 0.08);
        else if (step % 2 === 1 && rand() < 0.5) hit("high", at, 0.22, 0.05);
      }
      if (part.lead && leadLine[step]) {
        hit("mid", at, leadLine[step] * part.lead, 0.35);
        hit("high", at, leadLine[step] * 0.4 * part.lead, 0.25);
      }
      if (part.pad) hit("mid", at, 0.09 * part.pad, 0.6);
      if (part.riser) hit("high", at, 0.5 * along * along, 0.3);
    }
  }
  for (const band of BAND_NAMES) for (let i = 0; i < n; i += 1) data[band][i] = 1 - Math.exp(-1.5 * data[band][i]);
  const sections = SECTIONS.map((s) => ({ name: s.name, from: s.from * beats, to: s.to * beats }));
  return { id: `made-up:${seed}`, seed, title, key, bpm, bars, beats, columns: n, sections, loaded: true, seconds: (beats * 60) / bpm, low: data.low, mid: data.mid, high: data.high };
}

/**
 * The band levels of a track at a position in beats, written into `out`.
 * @param {ReturnType<typeof makeTrack>} track
 * @param {number} beat
 * @param {Record<string, number>} [out]
 */
export function read(track, beat, out = {}) {
  const x = (((beat % track.beats) + track.beats) % track.beats) * COLUMNS_PER_BEAT;
  const i = Math.floor(x);
  const k = x - i;
  const j = (i + 1) % track.columns;
  for (const band of BAND_NAMES) out[band] = track[band][i] * (1 - k) + track[band][j] * k;
  return out;
}

/** A deck on the made-up signal: a track, a position in beats and a speed. `step` moves it and refreshes `bands` and `level`. */
export class Deck {
  /**
   * @param {string} id
   * @param {ReturnType<typeof makeTrack>} track
   * @param {{ playing?: boolean, beat?: number }} [options]
   */
  constructor(id, track, { playing = true, beat = 0 } = {}) {
    this.id = id;
    this.track = track;
    this.playing = playing;
    this.beat = beat;
    this.cue = beat;
    this.rate = 1;
    /** The made-up track has a beat grid: marks go on the beat. */
    this.grid = true;
    this.bands = { low: 0, mid: 0, high: 0 };
    this.level = 0;
  }

  /** Jumps to a place in the track, in beats. @param {number} beat */
  seek(beat) {
    this.beat = ((beat % this.track.beats) + this.track.beats) % this.track.beats;
  }

  /** The part of the track that is playing ({ name, from, to } in beats). */
  get part() {
    return this.track.sections.find((part) => this.beat < part.to) ?? this.track.sections[this.track.sections.length - 1];
  }

  /** The bar that is playing, counted from 1. */
  get bar() {
    return Math.floor(this.beat / BEATS_PER_BAR) + 1;
  }

  /** Seconds until the track ends, at the present speed. */
  get left() {
    return ((this.track.beats - this.beat) * 60) / this.bpm;
  }

  get bpm() {
    return this.track.bpm * this.rate;
  }

  /** 0 to 1 within the current beat. */
  get phase() {
    return this.beat % 1;
  }

  /** 0 to 1 within the current bar. */
  get barPhase() {
    return (this.beat % BEATS_PER_BAR) / BEATS_PER_BAR;
  }

  /** 0 to 1 through the track. */
  get progress() {
    return this.beat / this.track.beats;
  }

  /** @param {number} seconds */
  step(seconds) {
    if (this.playing) {
      this.beat = (this.beat + (seconds * this.bpm) / 60) % this.track.beats;
      read(this.track, this.beat, this.bands);
    } else {
      const fall = Math.exp(-seconds * 12); // a stopped deck goes quiet, it does not freeze lit
      for (const band of BAND_NAMES) this.bands[band] *= fall;
    }
    this.level = levelOf(this.bands);
  }
}

/**
 * One-shot sounds (a pad, a drum): each has a name, a frequency in hertz and a time in seconds to
 * die away. `hit` starts one; `step` lets them die away and writes their sum into `bands`. Each
 * sound's own `level` (0 to 1) is what its pad or step shows.
 */
export class Shots {
  /** @param {{ name: string, hz: number, decay: number }[]} sounds */
  constructor(sounds) {
    this.sounds = sounds.map((sound) => ({ ...sound, band: bandOf(sound.hz), f: axis(sound.hz), level: 0 }));
    /** @type {Record<string, number>} */
    this.bands = { low: 0, mid: 0, high: 0 };
  }

  /** @param {number} index @param {number} [strength] */
  hit(index, strength = 1) {
    const sound = this.sounds[index];
    if (sound) sound.level = Math.max(sound.level, clamp(strength));
  }

  /** @param {number} seconds */
  step(seconds) {
    for (const band of BAND_NAMES) this.bands[band] = 0;
    for (const sound of this.sounds) {
      sound.level = sound.level < 0.002 ? 0 : sound.level * Math.exp(-seconds / sound.decay);
      this.bands[sound.band] = Math.min(1, this.bands[sound.band] + sound.level);
    }
  }
}

/**
 * What a DJ filter knob lets through, per band. At 0.5 everything passes. Turned down it is a
 * low-pass (the high colours go first); turned up it is a high-pass (the low colours go first).
 * @param {number} v
 * @returns {Record<string, number>}
 */
export function filterOf(v) {
  const edge = v < 0.5 ? v * 2 : (v - 0.5) * 2; // low-pass: the cut-off, 0 to 1; high-pass: how far it has risen
  const through = (/** @type {number} */ f) => (v < 0.5 ? clamp(0.5 + (edge - f) / 0.3) : clamp(0.5 + (f - edge) / 0.3));
  return v === 0.5 ? { low: 1, mid: 1, high: 1 } : { low: through(BANDS.low.f), mid: through(BANDS.mid.f), high: through(BANDS.high.f) };
}
