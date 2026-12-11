// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the EQ and the filter let through at each frequency, as a gain: for the EQ's curve and the
// filter's strip, and for the made-up signal of the demo desk. The laws are the engine's blocks'
// (mixing-core's split and DjFilter, through web-audio-kit), as magnitudes of their analogue
// prototypes: close to the digital filters below a few kilohertz, and drawn, never heard.
//   the split   fourth-order Linkwitz-Riley crossovers at 250 Hz and 2.5 kHz; the three bands add to 1
//   the filter  a second-order low-pass below the middle, high-pass above it, the cutoff even in pitch
//               from 20 Hz to 20 kHz (the words of say.filter); Edge raises Q from 0.71 to 4; near the
//               middle (within 0.05 of the control) the filtered sound is blended in from the dry sound

import { BANDS, BAND_NAMES, clamp, gainOf, hzAt } from "@chethandvg/design-system/core.js";

/** The filter control of the engine (-1 low-pass, 0 the middle, 1 high-pass) from the module's (0 to 1, 0.5 the middle). */
export const filterControl = (/** @type {number} */ v) => clamp((v - 0.5) * 2, -1, 1);
/** The cutoff in Hz at the module's filter control (0 to 1; the middle: the low-pass at the top): the same law as the engine's and as say.filter. */
export const cutoffOf = (/** @type {number} */ v) => hzAt(v <= 0.5 ? v * 2 : (v - 0.5) * 2);
/** Q at Edge `e` (0 to 1): 1/√2 · (4·√2)^e (mixing-core's filter_q). */
export const qOf = (/** @type {number} */ e) => Math.SQRT1_2 * (4 / Math.SQRT1_2) ** clamp(e);
/** Within this much of the middle the filtered sound is blended in (mixing-core's FILTER_BLEND). */
export const FILTER_BLEND = 0.05;

/** The bands of the split at `hz`: how much of the sound there each one carries (they add to 1). @param {number} hz */
export function bandsAt(hz) {
  const lo = (hz / BANDS.low.to) ** 4;
  const hi = (hz / BANDS.mid.to) ** 4;
  const up = lo / (1 + lo);
  return { low: 1 / (1 + lo), mid: up / (1 + hi), high: (up * hi) / (1 + hi) };
}

/** The cut key of each band, as the rig's EQ kind names it. */
export const CUTS = Object.freeze({ low: "cutLow", mid: "cutMid", high: "cutHigh" });

/**
 * What an EQ with these controls lets through: (hz) => gain.
 * @param {Record<string, any>} c The EQ's controls (low, mid, high from 0 to 1; cutLow, cutMid, cutHigh).
 */
export function eqPass(c) {
  const g = Object.fromEntries(BAND_NAMES.map((band) => [band, c[CUTS[band]] ? 0 : gainOf(c[band])]));
  return (/** @type {number} */ hz) => {
    const b = bandsAt(hz);
    return g.low * b.low + g.mid * b.mid + g.high * b.high;
  };
}

/**
 * What a filter with these controls lets through: (hz) => gain.
 * @param {Record<string, any>} c The filter's controls (filter and edge, 0 to 1).
 */
export function filterPass(c) {
  const k = filterControl(c.filter);
  const mix = Math.min(1, Math.abs(k) / FILTER_BLEND);
  if (mix === 0) return () => 1;
  const fc = cutoffOf(c.filter);
  const q = qOf(c.edge);
  const high = k > 0;
  return (/** @type {number} */ hz) => {
    const r = hz / fc;
    const m = (high ? r * r : 1) / Math.hypot(1 - r * r, r / q);
    return 1 - mix + mix * m;
  };
}
