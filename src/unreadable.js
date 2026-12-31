// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the person reads when a track's sound cannot be read: what is inside the file, in plain
// words (web-audio-kit's soundFormat names it); why our own reader could not read it, when it
// tried; and whether the browser lacks the format or the file may be damaged, as the device module
// finds by asking the browser (playsType), never by its name. And what the person reads when a
// track does not fit a deck here.

import { say } from "@chethandvg/design-system/units.js";
import { num, t } from "./text.js";

/** Why our own readers (web-audio-kit's) refuse a file: the code of each reason, and its words here. @type {Readonly<Record<string, import("./text.js").TextKey>>} */
export const READER_KEYS = Object.freeze({
  "aiff-damaged": "read.aiff.damaged",
  "aiff-format": "read.aiff.format",
  "aiff-parts": "read.aiff.parts",
  "aiff-unknown": "read.aiff.unknown",
  "bits": "read.bits",
  "blocks": "read.blocks",
  "channels": "read.channels",
  "cut": "read.cut",
  "cut-before": "read.cut.before",
  "damaged-at": "read.damaged.at",
  "fragments": "read.fragments",
  "memory": "read.memory",
  "not-alac": "read.notalac",
  "settings-cut": "read.settings.cut",
  "settings-damaged": "read.settings.damaged",
  "settings-missing": "read.settings.missing",
  "stopped": "read.stopped",
  "table-damaged": "read.table.damaged",
  "table-missing": "read.table.missing",
  "version": "read.version",
});

/** Why one of our own readers could not read a file, in words (undefined: it was not our reader that failed, or it gave a reason this app has no words for). @param {any} err */
export function readerReason(err) {
  if (!err?.reader) return undefined;
  const key = READER_KEYS[err.code];
  return key ? t(key, { ...err.values, time: say.time(err.values?.seconds ?? 0) }) : undefined;
}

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
  const rate = t("kit.unit.khz", { v: num(sound.rate / 1000) });
  // a rate above the engine's: a deck keeps the samples at the file's rate, so the track takes more room than its length
  if (sound.rate > engineRate) return t("load.long.rate", { name, rate, takes: t("load.room", { n: upToTenth(minutes * share) }), room: t("load.room", { n: minutes }) });
  // a deck holds more of mono sound, or of sound at a lower rate, than of stereo at the engine's rate
  const n = Math.round((sound.frames / sound.rate / 60 / share) * 10) / 10;
  const [mono, low] = [sound.channels === 1, sound.rate < engineRate];
  const room = !mono && !low ? t("load.room", { n: minutes }) : !low ? t("load.room.mono", { n }) : t(mono ? "load.room.mono.rate" : "load.room.rate", { n, rate });
  return t("load.long", { name, room });
}

/**
 * The message for a file whose sound could not be read.
 * @param {string} name The file's name.
 * @param {string | null} format What is inside it ("Dolby Digital Plus (E-AC-3)"), or null when not known.
 * @param {{ reason?: string, plays?: boolean | null }} [why] `reason`: why our own reader could not
 *   read it, when it tried (readerReason). `plays`: whether this browser plays that format
 *   (null when it cannot be asked).
 */
export function unreadable(name, format, { reason, plays = null } = {}) {
  if (!format) return t("load.unreadable", { name });
  if (reason) return t("load.unreadable.reason", { name, format, reason });
  return t(plays === true ? "load.unreadable.damaged" : plays === false ? "load.unreadable.format" : "load.unreadable.unknown", { name, format });
}

/**
 * Whether an Error means the memory was not there: a RangeError (also one passed on by name from
 * a worker), or words of memory or allocation ("Array buffer allocation failed").
 * @param {any} err
 */
export const outOfMemory = (err) => err instanceof RangeError || err?.name === "RangeError" || /memory|allocation/i.test(String(err?.message ?? ""));
