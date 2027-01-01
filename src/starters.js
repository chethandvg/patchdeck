// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The two songs every visit begins with, so that the first tap is music and nobody has to have a file at hand. They are put
// together here, on the page, from the sound engine's own built-in sounds (web-audio-kit's kit: the kick, the bass, the bell of the
// pads), so nothing is downloaded and nobody is owed a credit. They go together: near tempos, one key, and sound in all three bands.
// Their first beat is known exactly: beat k is at k · 60 / bpm seconds. The lessons are learned with them too.
//   STARTERS          what each song is: its name (a key of the text table), its tempo, and its parts
//   makeTrack         one as samples; starterFiles both as WAV files, which a practice desk's Library takes as any other file
//   lend(...)         puts them in the Library for this visit, with the beat, the key and the loudness they are made with: made
//                     anew at every visit, nothing of them is kept on the device but that a person removed one
//   goOn(rig)         they never end under a hand that is still learning: shortly before its end such a song repeats its last bars

import { ANALYSIS_FORM, factsOf } from "./analysis.js";
import { overview } from "./overview.js";
import { wavHeader } from "./take.js";
import { t } from "./text.js";

/** Beats in a round: four bars, a tune's rows. A song is ROUNDS of them, and each part says in which it is heard (`in`; all, where it says nothing). */
const ROUND = 16;
const ROUNDS = 18;
const BEATS = ROUND * ROUNDS;
/** The rate the tracks are made at: the one the analysis reads (analysis.js), so nothing is converted for it. */
export const RATE = 44100;
/** The loudest sample of a track. */
const PEAK = 0.7;

/**
 * A part: a sound of the kit by its number, how loud it is, the beats of a bar of four it falls on (`on`), and for a tune the
 * semitones each is moved by (`tune`: one row a bar, in turn). `side`: how far to the right it stands (-1 to 1).
 * @typedef {{ sound: number, gain: number, on: readonly number[], tune?: readonly (readonly number[])[], side?: number, in?: readonly number[] }} Part
 */
/** The rounds without the kick, where a song takes a breath, and those that lead there or back. */
const [CALM, LIVELY] = [[8, 9], [2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17]];
const BUT_CALM = Array.from({ length: ROUNDS }, (_, i) => i).filter((i) => !CALM.includes(i));
const [KICK, HAT, CLAP, SHAKER, BASS, STAB, BELL, SUB] = [0, 2, 3, 6, 8, 9, 11, 12];
/** Their key, and below their loudness, as the analysis finds them too (tests/unit/starters.test.mjs). */
const G_MINOR = Object.freeze({ name: "Gm", tonic: 7, minor: true });
/** @type {readonly { name: import("./text.js").TextKey, bpm: number, lufs: number, key: { name: string, tonic: number, minor: boolean }, parts: readonly Part[] }[]} */
export const STARTERS = Object.freeze([
  {
    name: "starter.one",
    bpm: 124,
    lufs: -16.3,
    key: G_MINOR,
    parts: [
      { sound: KICK, gain: 1, on: [0, 1, 2, 3], in: BUT_CALM },
      { sound: HAT, gain: 0.5, on: [0.5, 1.5, 2.5, 3.5], side: 0.3 },
      { sound: CLAP, gain: 0.45, on: [1, 3], side: -0.2, in: LIVELY },
      { sound: BASS, gain: 0.7, on: [0.5, 1.5, 2.5, 3.25], tune: [[0, 0, 0, 3], [0, 0, 3, 5], [-2, -2, -2, 0], [-4, -4, -2, 0]] },
      { sound: STAB, gain: 0.4, on: [0.75, 2.25], tune: [[0, 0], [3, 3], [-2, -2], [-4, -2]] },
    ],
  },
  {
    name: "starter.two",
    bpm: 126,
    lufs: -16,
    key: G_MINOR,
    parts: [
      { sound: KICK, gain: 1, on: [0, 1, 2, 3], in: BUT_CALM },
      { sound: SHAKER, gain: 0.55, on: [0.25, 0.5, 0.75, 1.25, 1.5, 1.75, 2.25, 2.5, 2.75, 3.25, 3.5, 3.75], side: -0.3 },
      { sound: CLAP, gain: 0.4, on: [1, 3], side: 0.2, in: LIVELY },
      { sound: SUB, gain: 0.7, on: [0.5, 2.5], tune: [[7, 7], [10, 10], [5, 5], [3, 5]] },
      { sound: STAB, gain: 0.3, on: [1.5, 3.5], tune: [[7, 10], [10, 7], [5, 9], [3, 5]] },
      { sound: BELL, gain: 0.2, on: [0, 0.75, 1.5, 3], tune: [[0, 3, 7, 3], [0, 3, 10, 7], [-2, 2, 5, 2], [-4, 0, 3, 5]], side: 0.4 },
    ],
  },
]);

/**
 * A song is rounds of ROUND beats, in each of which a tune's rows come round once. Rounds with the same parts are alike, so each
 * kind of round is put together from the sounds once and laid down wherever it stands (the first tap waits for this).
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
  // a round, with room after it for what still sounds as the next one begins
  const lasts = Math.max(...parts.map(({ tune }, k) => sounds[k].length / 2 ** (Math.min(0, ...(tune ?? []).flat()) / 12)));
  const roundOf = (/** @type {number[]} */ which) => {
    const round = new Float32Array(2 * Math.ceil(ROUND * per + lasts));
    for (const k of which) {
      const { gain, on, tune, side = 0 } = parts[k];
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
    }
    return round;
  };
  /** @type {Map<string, Float32Array>} */
  const made = new Map();
  const out = new Float32Array(2 * Math.round(BEATS * per));
  for (let n = 0; n < ROUNDS; n += 1) {
    const which = parts.flatMap((part, k) => (!part.in || part.in.includes(n) ? [k] : []));
    const round = made.get(which.join()) ?? roundOf(which);
    made.set(which.join(), round);
    const from = 2 * Math.round(n * ROUND * per);
    const many = Math.min(round.length, out.length - from);
    for (let i = 0; i < many; i += 1) out[from + i] += round[i];
  }
  let peak = 0;
  for (let i = 0; i < out.length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < out.length; i += 1) out[i] *= PEAK / peak;
  return out;
}

/** A song as the engine takes it: its two channels at `rate`. @param {any} x @param {number} i @param {number} rate */
function channelsOf(x, i, rate) {
  const both = makeTrack(x, STARTERS[i], rate);
  const frames = both.length / 2;
  const channels = [new Float32Array(frames), new Float32Array(frames)];
  const [left, right] = channels;
  for (let k = 0; k < frames; k += 1) {
    left[k] = both[2 * k];
    right[k] = both[2 * k + 1];
  }
  return { sampleRate: rate, channels };
}

/** A song as a 16-bit WAV file. @param {any} x An instance of the engine's WebAssembly. @param {number} i @returns {File} */
export function fileOf(x, i) {
  const samples = makeTrack(x, STARTERS[i]);
  const pcm = new Int16Array(samples.length);
  for (let k = 0; k < pcm.length; k += 1) pcm[k] = Math.round(samples[k] * 32767);
  return new File([/** @type {Uint8Array<ArrayBuffer>} */ (wavHeader({ format: "s16", sampleRate: RATE, frames: samples.length / 2 })), pcm], `${starterNames()[i]}.wav`, { type: "audio/wav" });
}
/** The names of the songs, as the Library and the decks show them. */
export const starterNames = () => STARTERS.map(({ name }) => t(name));
/** Both as files. @param {any} x @returns {File[]} */
export const starterFiles = (x) => STARTERS.map((_, i) => fileOf(x, i));

/** The id of song `i` in the Library: no fingerprint, since there is no file. @param {number} i */
export const starterId = (i) => `ours:${i + 1}`;
/** Whether a track is one of these songs. @param {string} id */
export const isOurs = (id) => id.startsWith("ours:");
/** The rate their waveform is measured at: it shows three wide bands, so half the sound's own rate says the same in half the time. */
const DRAWN_RATE = 24000;

/**
 * Puts the songs in the Library for this visit, each with what an analysis would find, which is known: so a deck has the beat, the
 * key and the loudness at once. Their waveforms follow, measured in slices beside the page's other work.
 * @param {{ tracks: import("./tracks.js").Tracks, analyses: import("./analysis.js").Analyses, module: WebAssembly.Module }} o
 */
export async function lend({ tracks, analyses, module }) {
  const x = /** @type {any} */ ((await WebAssembly.instantiate(module, {})).exports);
  const names = starterNames();
  const there = STARTERS.map(({ bpm, lufs, key }, i) => {
    const id = starterId(i);
    const seconds = (BEATS * 60) / bpm;
    const grid = { first_beat: 0, bpm, bar_beat: 0 };
    /** @type {import("./analysis.js").Analysis} */
    const analysis = { form: ANALYSIS_FORM, seconds, pps: 0, peaks: new Float32Array(0), tempo: { bpm, grid, confidence: 1, readings: [{ bpm, num: 1, den: 1, grid }], chosen: 0 }, key: { ...key, confidence: 1 }, loudness: lufs, peakDbfs: 20 * Math.log10(PEAK), maxSeconds: seconds, fileHash: "" };
    const lent = { sound: (/** @type {number} */ rate) => channelsOf(x, i, rate), file: () => fileOf(x, i) };
    analyses.give(id, analysis);
    return tracks.lend(/** @type {any} */ ({ id, name: names[i], size: 0, type: "audio/wav", seconds, added: i, ...factsOf(analysis), lent })) ? { i, id, analysis } : null;
  });
  for (const one of there) {
    if (!one) continue;
    const view = await overview(module, channelsOf(x, one.i, DRAWN_RATE));
    analyses.give(one.id, { ...one.analysis, view });
  }
}

/** How often the end is looked for (ms); a round is repeated from its own start, so it has to be found within its first bar. */
const LOOK_MS = 400;
/** @param {import("./rig.js").Rig} rig */
export function goOn(rig) {
  return setInterval(() => {
    for (const m of /** @type {Iterable<any>} */ (rig.modules.values())) {
      const deck = m.type === "deck" ? m.deck : null;
      if (!deck?.playing || !isOurs(deck.track.id) || m.loop?.on || !deck.grid) continue;
      const beats = deck.track.beats - deck.beat;
      if (beats > ROUND && beats <= ROUND + 4) m.loopBeats(ROUND);
    }
  }, LOOK_MS);
}
