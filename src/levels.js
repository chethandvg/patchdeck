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
  // `out` is the level over every reading since the last frame (sound.js, out), so a slow frame (a busy
  // page; headless Firefox drew 8 to 27 frames a second) sees all of the sound and short beats do not
  // alias into a slow swing. A rise still takes at most a 60 Hz frame's time and a fall the whole frame:
  // one long rising step would overshoot, and with the frame's mean this keeps a wide light at 10 to 30
  // frames a second about as calm as at 60 (tests/unit/app.test.mjs).
  const up = Math.min(seconds, WIDE_FRAME);
  for (const band of BAND_NAMES) {
    module.wideIn[band] = follow(module.wideIn[band], out[band], out[band] > module.wideIn[band] ? up : seconds, 0.4, WIDE_RISE);
    module.wide[band] = follow(module.wide[band], module.wideIn[band], module.wideIn[band] > module.wide[band] ? up : seconds, 0.4, WIDE_RISE);
  }
}

/** The most time one frame's rise of a wide light takes: a frame of a 60 Hz screen (see widen). */
export const WIDE_FRAME = 1 / 60;

/**
 * What a value was `late` ms before `now`, null before there was one: `past` keeps those that are still on their way to be heard.
 * @template T @param {{ at: number, value: T }[]} past @param {T} value @param {number} late @param {number} now ms @returns {T | null}
 */
export function heardOf(past, value, late, now) {
  past.push({ at: now, value });
  while (past.length > 1 && past[1].at <= now - late) past.shift();
  return past[0].at <= now - late ? past[0].value : null;
}

/**
 * A module's light as its sound is heard: on an output that is `late` ms behind (Sound.lateMs: null under the settings table's
 * cueLateMs, where the light is left as it is), `module.out` becomes what it was that long ago. Sound up to 125 ms behind its
 * picture is not noticed (ITU-R BT.1359-1), so a wired output needs none of it.
 * @param {{ out: Bands, unheard?: { at: number, value: Bands }[] }} module @param {number | null} late @param {number} now ms
 */
export function heardLight(module, late, now) {
  if (late === null) {
    module.unheard = undefined;
    return;
  }
  const heard = heardOf((module.unheard ??= []), { ...module.out }, late, now);
  for (const band of BAND_NAMES) module.out[band] = heard?.[band] ?? 0;
}
