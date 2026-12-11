// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Test tracks with a known tempo and a known first beat, for the unit tests (in Node) and the browser
// tests (written as WAV files): a kick on every beat (a falling 110 to 50 Hz sweep), a clap on beats
// two and four, a soft hat half way between beats, and a held chord of A minor under it all. Beat k
// sounds at `first + k · 60 / bpm` seconds, so where the beats really are is known exactly.

/**
 * The track as a function of time: v(t) in -1 to 1.
 * @param {number} bpm
 * @param {{ first?: number }} [options] The time of a beat, in seconds (the beats run on both ways from it).
 */
export function beatTrack(bpm, { first = 0 } = {}) {
  const per = 60 / bpm;
  const chord = [220, 261.63, 329.63];
  return (/** @type {number} */ t) => {
    const at = (((t - first) % per) + per) % per; // seconds since the last beat
    const k = Math.round((t - first - at) / per); // the number of that beat
    const kick = 0.6 * Math.sin(2 * Math.PI * (50 * at + 30 * (1 - Math.exp(-at * 25)))) * Math.exp(-at * 9);
    const clap = (((k % 4) + 4) % 4) % 2 === 1 ? 0.18 * Math.sin(2 * Math.PI * 1700 * at + 9 * Math.sin(2 * Math.PI * 310 * at)) * Math.exp(-at * 30) : 0;
    const off = (((t - first - per / 2) % per) + per) % per;
    const hat = 0.05 * Math.sin(2 * Math.PI * 8100 * off + 3 * Math.sin(2 * Math.PI * 5300 * off)) * Math.exp(-off * 60);
    const pad = 0.04 * chord.reduce((s, f) => s + Math.sin(2 * Math.PI * f * t), 0);
    return kick + clap + hat + pad;
  };
}

/**
 * `seconds` of `v` at `sampleRate`, as one channel.
 * @param {(t: number) => number} v
 * @param {number} seconds
 * @param {number} sampleRate
 */
export const samplesOf = (v, seconds, sampleRate) => Float32Array.from({ length: Math.round(seconds * sampleRate) }, (_, i) => v(i / sampleRate));

/** The two tracks the tests match: different tempos, different first beats. */
export const MATCH = Object.freeze([
  Object.freeze({ name: "match-120.wav", bpm: 120, first: 0.137 }),
  Object.freeze({ name: "match-124.wav", bpm: 124, first: 0.311 }),
]);

/**
 * How far apart two decks' true beats are, in ms of output time: each deck's place in seconds of its
 * track, the true tempo and first beat of each, and the output seconds a beat lasts on the deck that
 * moves (its true tempo times its speed).
 * @param {{ time: number, bpm: number, first: number }} a
 * @param {{ time: number, bpm: number, first: number, rate: number }} b
 * @param {number} times How many of b's beats fall in one of a's.
 */
export function trueOffsetMs(a, b, times = 1) {
  const pa = ((a.time - a.first) * a.bpm) / 60;
  const pb = ((b.time - b.first) * b.bpm) / 60;
  const d = pa * times - pb;
  return (d - Math.round(d)) * (60 / (b.bpm * b.rate)) * 1000;
}
