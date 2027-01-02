// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the sound workshop (workshop-view.js) has in hand, and what becomes of it: pure functions, no page. A piece of work is a
// plain object that is never changed in place, so that Undo only has to keep the one before.
//   begin(seen)          a new one: the whole recording, nothing done to it
//   helped(work, seen)   with what would help the recording, by what was heard in it (web-audio-kit's look)
//   cutOut, keepOnly, withoutLong   pieces of it gone; places are seconds of what is there now
//   lengthOf(work), shapeOf(work, shape, columns, from, to)   how long it is, and its picture
//   workOf(work)         the Work that web-audio-kit's renderWork does

import { SHAPE, withoutPauses } from "@chethandvg/web-audio-kit/workshop.js";

/** The recording that is worked on, among the sources of a Work. */
export const MAIN = "main";
/** A piece shorter than this is none (s). */
const LEAST = 0.02;
/** Music under it is this much softer at first, and makes room by so much while somebody speaks (dB). */
const UNDER = { gain: -8, duck: 12 };
/** How loud each kind of thing usually is (LUFS). */
export const LOUD = Object.freeze({ speech: -16, music: -14 });

/** @typedef {{ source: string, from: number, to: number }} Piece */
/** @typedef {{ id: string, name: string, seconds: number, gain: number }} Other */
/**
 * @typedef {object} InHand
 * @property {readonly Piece[]} pieces What is left of the recording, in order.
 * @property {number} clean 0 to 1. @property {number} hum Its frequency, or 0.
 * @property {number} low @property {number} mid @property {number} high In dB.
 * @property {number} even @property {number} echo @property {number} room 0 to 1.
 * @property {readonly Other[]} after Recordings behind it. @property {Other | null} under One that plays under it.
 * @property {"" | keyof typeof LOUD} loud
 * @property {number} fade Seconds at the end.
 */

/** @param {{ seconds: number }} seen @returns {InHand} */
export const begin = (seen) => ({ pieces: [{ source: MAIN, from: 0, to: seen.seconds }], clean: 0, hum: 0, low: 0, mid: 0, high: 0, even: 0, echo: 0, room: 0, after: [], under: null, loud: "", fade: 0 });

/** @param {InHand} work @param {{ advice: readonly string[], hum: number, pauses: readonly (readonly number[])[] }} seen @returns {InHand} */
export const helped = (work, { advice, hum, pauses }) => {
  const has = (/** @type {string} */ what) => advice.includes(what);
  return {
    ...work,
    ...(hum && { hum }),
    ...(has("noise") && { clean: 0.5 }),
    ...(has("uneven") && { even: 0.6 }),
    // with pauses in it, it is somebody speaking
    ...((has("quiet") || has("over") || has("uneven")) && { loud: pauses.length > 1 ? /** @type {const} */ ("speech") : /** @type {const} */ ("music") }),
  };
};

/** @param {readonly { from: number, to: number }[]} pieces */
const sum = (pieces) => pieces.reduce((s, p) => s + p.to - p.from, 0);
/** How long the recording is now (s); with what stands behind it, if `all`. @param {InHand} work @param {boolean} [all] */
export const lengthOf = (work, all = false) => sum(work.pieces) + (all ? work.after.reduce((s, o) => s + o.seconds, 0) : 0);

/** The pieces from one place to another of what is there now. @param {readonly Piece[]} pieces @param {number} from @param {number} to @returns {Piece[]} */
function between(pieces, from, to) {
  let at = 0;
  return pieces.flatMap((p) => {
    const [a, b] = [p.from + Math.max(0, from - at), p.from + Math.min(p.to - p.from, to - at)];
    at += p.to - p.from;
    return b - a > LEAST ? [{ ...p, from: a, to: b }] : [];
  });
}
/** @param {InHand} work @param {number} from @param {number} to @returns {InHand} The same one where nothing would be left. */
export const cutOut = (work, from, to) => {
  const pieces = [...between(work.pieces, 0, from), ...between(work.pieces, to, Infinity)];
  return pieces.length ? { ...work, pieces } : work;
};
/** @param {InHand} work @param {number} from @param {number} to @returns {InHand} */
export const keepOnly = (work, from, to) => {
  const pieces = between(work.pieces, from, to);
  return pieces.length ? { ...work, pieces } : work;
};
/** Long pauses made short, in what is there now. @param {InHand} work @param {any} seen @returns {InHand} */
export const withoutLong = (work, seen) => {
  const short = /** @type {Piece[]} */ (withoutPauses(MAIN, seen));
  const pieces = work.pieces.flatMap((p) => short.map((s) => ({ source: MAIN, from: Math.max(p.from, s.from), to: Math.min(p.to, s.to) })).filter((s) => s.to - s.from > LEAST));
  return pieces.length && sum(pieces) < sum(work.pieces) - LEAST ? { ...work, pieces } : work;
};

/** The largest sample in each column of the picture, from one place to another of what is there now. @param {InHand} work @param {Float32Array} shape Of the recording, a value for each SHAPE seconds. @param {number} columns @param {number} from @param {number} to */
export function shapeOf(work, shape, columns, from, to) {
  const wide = (to - from) / columns;
  return Array.from({ length: columns }, (_, i) => {
    let top = 0;
    for (const p of between(work.pieces, from + i * wide, from + Math.max((i + 1) * wide, i * wide + 2 * LEAST))) {
      for (let k = Math.floor(p.from / SHAPE + 1e-6), end = Math.min(shape.length, Math.ceil(p.to / SHAPE - 1e-6)); k < end; k++) if (shape[k] > top) top = shape[k];
    }
    return top;
  });
}

/** What is to be done, for renderWork. @param {InHand} work @param {{ bare?: boolean }} [how] `bare`: the pieces alone, to hear how it was. @returns {import("@chethandvg/web-audio-kit/workshop.js").Work} */
export function workOf(work, { bare = false } = {}) {
  const long = sum(work.pieces);
  const tone = work.low || work.mid || work.high;
  const steps = [
    work.hum && { do: "hum", hz: work.hum },
    work.clean && { do: "clean", amount: work.clean },
    // what is not meant to be heard below a voice goes with the noise
    (tone || work.clean) && { do: "tone", low: work.low, mid: work.mid, high: work.high, ...(work.clean && { low_cut: 60 }) },
    work.even && { do: "even", amount: work.even },
    work.echo && { do: "echo", seconds: 0.35, amount: 0.6 * work.echo },
    work.room && { do: "room", seconds: 0.6 + 2.4 * work.room, amount: 0.5 * work.room },
    work.fade && !work.after.length && !work.under && { do: "fade", out: Math.min(work.fade, long / 2) },
  ].filter(Boolean);
  const main = { name: MAIN, clips: work.pieces.map((p) => ({ ...p })), steps: bare ? [] : /** @type {any[]} */ (steps) };
  if (bare) return { tracks: [main] };
  let at = long;
  const tracks = [main, ...work.after.map((o) => { const t = { name: o.id, clips: [{ source: o.id, at }], gain: o.gain }; at += o.seconds; return t; })];
  const { under } = work;
  // the music goes on for a moment after the last word, and then away
  if (under) tracks.push(/** @type {any} */ ({ name: `${under.id} under`, clips: [{ source: under.id, to: Math.min(under.seconds, at + 4) }], gain: under.gain, under: MAIN, duck: UNDER.duck, steps: [{ do: "fade", in: 0.5, out: Math.min(4, under.seconds / 3) }] }));
  const done = steps.length || tracks.length > 1 || work.loud;
  return { tracks, finish: done ? { ...(work.loud && { loudness: LOUD[work.loud] }), peak: -1 } : null };
}
/** @param {string} id @param {string} name @param {number} seconds @param {boolean} [beneath] @returns {Other} */
export const other = (id, name, seconds, beneath = false) => ({ id, name, seconds, gain: beneath ? UNDER.gain : 0 });
