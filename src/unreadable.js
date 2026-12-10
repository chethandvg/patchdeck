// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the person reads when a track's sound cannot be read: what is inside the file, in plain
// words (web-audio-kit's soundFormat names it); why our own reader could not read it, when it
// tried; and whether the browser lacks the format or the file may be damaged, as the device module
// finds by asking the browser (playsType), never by its name. And what the person reads when a
// track does not fit a deck here.

/** Minutes rounded up to a tenth, so that more than a deck holds never reads as the same. @param {number} m */
const upToTenth = (m) => Math.ceil(m * 10) / 10;

/**
 * The message for a track that does not fit one deck here.
 * @param {string} name The file's name.
 * @param {number} minutes What a deck holds here, in minutes of stereo sound at the engine's rate (row.trackMinutes).
 * @param {import("./device.js").Sound} sound The track's frames, rate and channels, as far as known.
 * @param {number} share The share of a deck it takes (deckShare): more than 1.
 * @param {number} engineRate The engine's sample rate.
 */
export function tooLong(name, minutes, sound, share, engineRate) {
  const kHz = `${sound.rate / 1000} kHz`;
  // a rate above the engine's: a deck keeps the samples at the file's rate, so the track takes more room than its length
  if (sound.rate > engineRate) return `“${name}” does not fit a deck on this device: at ${kHz} it takes the room of ${upToTenth(minutes * share)} minutes, more than the ${minutes} minutes a deck holds. It was not loaded.`;
  // a deck holds more of mono sound, or of sound at a lower rate, than of stereo at the engine's rate
  const held = Math.round((sound.frames / sound.rate / 60 / share) * 10) / 10;
  const mono = sound.channels === 1;
  const of = mono || sound.rate < engineRate ? `${held} minutes of ${mono ? "mono " : ""}sound${sound.rate < engineRate ? ` at ${kHz}` : ""}` : `${minutes} minutes`;
  return `“${name}” is longer than a deck holds on this device (${of}). It was not loaded.`;
}

/**
 * The message for a file whose sound could not be read.
 * @param {string} name The file's name.
 * @param {string | null} format What is inside it ("Dolby Digital Plus (E-AC-3)"), or null when not known.
 * @param {{ reason?: string, plays?: boolean | null }} [why] `reason`: why our own reader could not
 *   read it, when it tried (the kit's plain words). `plays`: whether this browser plays that format
 *   (null when it cannot be asked).
 */
export function unreadable(name, format, { reason, plays = null } = {}) {
  if (!format) return `This browser cannot read the sound of “${name}”. It was not loaded.`;
  if (reason) return `“${name}” holds ${format}, but its sound could not be read: ${reason}. It was not loaded.`;
  if (plays === true) return `“${name}” holds ${format}, which this browser plays, but its sound could not be read: the file may be damaged or cut short. It was not loaded.`;
  if (plays === false) return `“${name}” holds ${format}, which this browser cannot read. It was not loaded.`;
  return `“${name}” holds ${format}, and this browser could not read its sound. It was not loaded.`;
}

/**
 * Whether an Error means the memory was not there: a RangeError (also one passed on by name from
 * a worker), or words of memory or allocation ("Array buffer allocation failed").
 * @param {any} err
 */
export const outOfMemory = (err) => err instanceof RangeError || err?.name === "RangeError" || /memory|allocation/i.test(String(err?.message ?? ""));
