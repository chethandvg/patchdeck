// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Tap to calibrate (delay.js): a steady click plays, the person taps along, and the middle of the taps says how late the click
// is really heard. Sums only: no sound and no page.
// People tap off the beat by habit, most of them before it: the owner by 136 and 87 ms on the phone's own speaker, in two
// sessions (DJ build plan, section 17). So a tap on an output whose delay the browser knows (the device's own speaker, a cable)
// gives the habit, which is kept, and later results are told without it.

import { median, spreadOf } from "./event/follow.js";

/** Between two clicks (ms): slow enough that a tap belongs to one click up to three quarters of it late. */
export const CLICK_MS = 1000;
/** A tap belongs to the click it came at most this much before (ms). */
const EARLY_MS = CLICK_MS / 4;
/** The first taps find the beat and do not count; then this many are asked for. */
const FIRST = 2;
export const TAPS = 12;
/** Half the taps must lie within this of their middle (ms): the owner's lay within about 30. */
export const MOST_SPREAD_MS = 40;
/** So many clicks may pass with no tap before the run is given up. */
const MOST_MISSED = 6;

export class Taps {
  /** Late by, for each tap that counts (ms). @type {number[]} */
  late = [];
  #skipped = 0;
  #last = -1;

  /**
   * A tap at page time `at` (ms), with the page's time at which click 0 is heard by the browser's figures. A second tap for one
   * click counts for nothing. Whether it was taken.
   * @param {number} at @param {number} zero
   */
  take(at, zero) {
    const click = Math.floor((at - zero + EARLY_MS) / CLICK_MS);
    if (click < 0 || click <= this.#last) return false;
    this.#last = click;
    if (this.#skipped < FIRST) this.#skipped += 1;
    else if (this.late.length < TAPS) this.late.push(at - zero - click * CLICK_MS);
    return true;
  }

  /** The taps that count so far. */
  get count() {
    return this.late.length;
  }

  /** Whether enough clicks went by without a tap that the person has stopped. @param {number} at @param {number} zero */
  stopped(at, zero) {
    return Math.floor((at - zero) / CLICK_MS) - Math.max(this.#last, 0) > MOST_MISSED;
  }

  /**
   * What the taps say: { late, spread, sure }: late by the browser's figures (ms), half of the taps lie within `spread` of it, and the middle
   * itself is known to about `sure` (its standard error, from the spread); or why not: "few", or "uneven" with the spread.
   * @returns {{ late: number, spread: number, sure: number } | { why: "few" } | { why: "uneven", spread: number }}
   */
  result() {
    if (this.late.length < TAPS) return { why: "few" };
    const spread = spreadOf(this.late);
    if (spread > MOST_SPREAD_MS) return { why: "uneven", spread };
    return { late: median(this.late), spread, sure: (1.2533 * 1.4826 * spread) / Math.sqrt(this.late.length) };
  }
}

/** One click: a short high tone that dies at once. @param {number} rate */
export function clickAt(rate) {
  const out = new Float32Array(Math.round(0.03 * rate));
  for (let i = 0; i < out.length; i += 1) out[i] = 0.5 * Math.sin((2 * Math.PI * 1800 * i) / rate) * Math.exp(-i / (0.004 * rate)) * Math.min(1, i / (0.0005 * rate));
  return out;
}
