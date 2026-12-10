// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How a measured level becomes light, once for the whole app: the live readings of the engine
// (sound.js) and the whole-track overview (overview.js) both go through lightOfLevel, so a light on
// the desk and a slot of the waveform mean the same loudness.

import { BAND_NAMES, clamp, decibels, follow } from "@chethandvg/design-system/core.js";

/** A band at this RMS level (dBFS) or quieter shows no light. */
export const LIGHT_FLOOR_DB = -50;
/** A band at this RMS level (dBFS) or louder shows full light. A sine at full scale has an RMS of -3 dBFS. */
export const LIGHT_TOP_DB = -6;

/**
 * The light (0 to 1) of an RMS level (1 is full scale): straight in decibels from LIGHT_FLOOR_DB to
 * LIGHT_TOP_DB, so that a quiet passage still shows and loud music does not sit at the top.
 * @param {number} rms
 */
export function lightOfLevel(rms) {
  if (!(rms > 0)) return 0;
  return clamp((decibels(rms) - LIGHT_FLOOR_DB) / (LIGHT_TOP_DB - LIGHT_FLOOR_DB));
}

/** How soon a wide light rises, in seconds, in each of its two stages; it falls in 0.4 s, as every light does. */
export const WIDE_RISE = 0.12;

/**
 * The light of a wide light, a cable (DESIGN.md section 2, Flashing): the level through two stages
 * that each rise in WIDE_RISE and fall in 0.4 s. Music with two or more events a second hardly moves
 * it, so a long cable never flashes with the beat. A small light (a slot, a lamp, the meter) reads
 * `lit`, which rises at once and so pulses with the beat.
 * @param {{ wide: Bands, wideIn: Bands }} module Its two stages.
 * @param {Bands} out What leaves the module now.
 * @param {number} seconds Since the last frame.
 * @typedef {{ low: number, mid: number, high: number }} Bands
 */
export function widen(module, out, seconds) {
  for (const band of BAND_NAMES) {
    module.wideIn[band] = follow(module.wideIn[band], out[band], seconds, 0.4, WIDE_RISE);
    module.wide[band] = follow(module.wide[band], module.wideIn[band], seconds, 0.4, WIDE_RISE);
  }
}

/**
 * The overall RMS level of three band levels. The three bands of the split add back to the whole
 * sound, and they hardly overlap, so their powers add.
 * @param {{ low: number, mid: number, high: number }} r
 */
export const totalOf = (r) => Math.sqrt(r.low * r.low + r.mid * r.mid + r.high * r.high);
