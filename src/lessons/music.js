// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The music the lessons are learned with: two short dance tracks put together, on the page, from the sound engine's own
// built-in sounds (web-audio-kit's kit: the kick, the bass, the bell of the pads), so nothing is downloaded and nobody is owed
// a credit. Each has sound in all three bands, so that a cut or a filter is heard, and a tempo and first beat that are known
// exactly: beat k is at k · 60 / bpm seconds. The two run at different tempos, near enough for the Tempo fader.
//   PRACTICE        what each track is: its name (a key of the lessons' table), its tempo, and its parts
//   makeTrack       one as samples, and practiceFiles both as WAV files, which the practice desk's Library takes as any other
//                   file: read, analysed, listed and loaded in the usual way

import { wavHeader } from "../take.js";
import { t } from "./text.js";

/** Beats in a track: 48 bars; and in its round, after which all of it comes again: four bars, a tune's rows. */
const BEATS = 192;
const ROUND = 16;
/** The rate the tracks are made at: the one the analysis reads (analysis.js), so nothing is converted for it. */
export const RATE = 44100;
/** The loudest sample of a track. */
const PEAK = 0.7;

/**
 * A part: a sound of the kit by its number, how loud it is, the beats of a bar of four it falls on (`on`), and for a tune the
 * semitones each is moved by (`tune`: one row a bar, in turn). `side`: how far to the right it stands (-1 to 1).
 * @typedef {{ sound: number, gain: number, on: readonly number[], tune?: readonly (readonly number[])[], side?: number }} Part
 */
const [KICK, HAT, CLAP, SHAKER, BASS, STAB, BELL, SUB] = [0, 2, 3, 6, 8, 9, 11, 12];
/** @type {readonly { name: import("./text.js").LessonKey, bpm: number, parts: readonly Part[] }[]} */
export const PRACTICE = Object.freeze([
  {
    name: "lesson.track.one",
    bpm: 124,
    parts: [
      { sound: KICK, gain: 1, on: [0, 1, 2, 3] },
      { sound: HAT, gain: 0.5, on: [0.5, 1.5, 2.5, 3.5], side: 0.3 },
      { sound: CLAP, gain: 0.45, on: [1, 3], side: -0.2 },
      { sound: BASS, gain: 0.7, on: [0.5, 1.5, 2.5, 3.25], tune: [[0, 0, 0, 3], [0, 0, 3, 5], [-2, -2, -2, 0], [-4, -4, -2, 0]] },
      { sound: STAB, gain: 0.4, on: [0.75, 2.25], tune: [[0, 0], [3, 3], [-2, -2], [-4, -2]] },
    ],
  },
  {
    name: "lesson.track.two",
    bpm: 126,
    parts: [
      { sound: KICK, gain: 1, on: [0, 1, 2, 3] },
      { sound: SHAKER, gain: 0.55, on: [0.25, 0.5, 0.75, 1.25, 1.5, 1.75, 2.25, 2.5, 2.75, 3.25, 3.5, 3.75], side: -0.3 },
      { sound: CLAP, gain: 0.4, on: [1, 3], side: 0.2 },
      { sound: SUB, gain: 0.7, on: [0.5, 2.5], tune: [[7, 7], [10, 10], [5, 5], [3, 5]] },
      { sound: STAB, gain: 0.3, on: [1.5, 3.5], tune: [[7, 10], [10, 7], [5, 9], [3, 5]] },
      { sound: BELL, gain: 0.2, on: [0, 0.75, 1.5, 3], tune: [[0, 3, 7, 3], [0, 3, 10, 7], [-2, 2, 5, 2], [-4, 0, 3, 5]], side: 0.4 },
    ],
  },
]);

/**
 * A track is one round of ROUND beats, laid down again and again: a tune's rows come round in it, so every round is alike. Only
 * that round is put together from the sounds, which takes a twelfth of the time (the first lesson waits for it).
 * @param {any} x An instance of the engine's WebAssembly (its built-in sounds: eng_kit).
 * @param {{ bpm: number, parts: readonly Part[] }} track
 * @param {number} [rate]
 * @returns {Float32Array} Stereo, left and right in turn.
 */
export function makeTrack(x, { bpm, parts }, rate = RATE) {
  const per = (60 / bpm) * rate;
  const sounds = parts.map(({ sound }) => {
    const n = x.eng_kit(sound, rate);
    return new Float32Array(x.memory.buffer, x.eng_made_ptr(), n).slice();
  });
  // the round, with room after it for what still sounds as the next one begins
  const lasts = Math.max(...parts.map(({ tune }, k) => sounds[k].length / 2 ** (Math.min(0, ...(tune ?? []).flat()) / 12)));
  const round = new Float32Array(2 * Math.ceil(ROUND * per + lasts));
  parts.forEach(({ gain, on, tune, side = 0 }, k) => {
    const kit = sounds[k];
    const [left, right] = [gain * Math.min(1, 1 - side), gain * Math.min(1, 1 + side)];
    for (let bar = 0; 4 * bar < ROUND; bar += 1) {
      on.forEach((beat, hit) => {
        const start = Math.round((4 * bar + beat) * per);
        const speed = tune ? 2 ** (tune[bar % tune.length][hit] / 12) : 1; // a tune is its sound played faster or slower
        for (let i = 0; i * speed < kit.length - 1; i += 1) {
          const at = i * speed;
          const j = Math.floor(at);
          const v = kit[j] + (kit[j + 1] - kit[j]) * (at - j);
          round[2 * (start + i)] += v * left;
          round[2 * (start + i) + 1] += v * right;
        }
      });
    }
  });
  const out = new Float32Array(2 * Math.round(BEATS * per));
  for (let beat = 0; beat < BEATS; beat += ROUND) {
    const from = 2 * Math.round(beat * per);
    const n = Math.min(round.length, out.length - from);
    for (let i = 0; i < n; i += 1) out[from + i] += round[i];
  }
  let peak = 0;
  for (let i = 0; i < out.length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < out.length; i += 1) out[i] *= PEAK / peak;
  return out;
}

/** The names of the tracks, as the Library and the decks show them. */
export const trackNames = () => PRACTICE.map(({ name }) => t(name));

/** The tracks as 16-bit WAV files. @param {any} x An instance of the engine's WebAssembly. @returns {File[]} */
export function practiceFiles(x) {
  const names = trackNames();
  return PRACTICE.map((track, i) => {
    const samples = makeTrack(x, track);
    const pcm = new Int16Array(samples.length);
    for (let k = 0; k < pcm.length; k += 1) pcm[k] = Math.round(samples[k] * 32767);
    return new File([/** @type {Uint8Array<ArrayBuffer>} */ (wavHeader({ format: "s16", sampleRate: RATE, frames: samples.length / 2 })), pcm], `${names[i]}.wav`, { type: "audio/wav" });
  });
}
