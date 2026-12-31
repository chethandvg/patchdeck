// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How the app says its own units, each once for every module: tempo, beats, bars, short and long times, sizes, what a take
// takes, and keys. (The kit's `say` says decibels, hertz, per cent and minutes.) The words are the table's (text.js), the
// numbers Intl's.

import { MIB } from "./room.js";
import { bytesPerSecond } from "./take.js";
import { num, t, words } from "./text.js";

/** A tempo's number: "124.0". @param {number} bpm */
export const bpmNumber = (bpm) => num(bpm, { digits: 1 });

/** A tempo: "124.0 BPM". @param {number} bpm */
export const sayBpm = (bpm) => t("unit.bpm", { v: bpmNumber(bpm) });

/** A number of beats as a fraction: "1/4", "3/4", "2" (a sixteenth at the finest, or one part of any number: "1/3"). @param {number} beats */
export const fraction = (beats) => {
  const d = [1, 2, 4, 8, 16, 1 / beats].find((n) => Number.isInteger(beats * n) && Number.isInteger(n)) ?? 1;
  return d === 1 ? num(beats) : t("unit.fraction", { a: beats * d, b: d });
};

/** A time in beats, as a fraction: "1/2 beat", "2 beats". @param {number} beats */
export const sayBeats = (beats) => t("unit.beats", { n: Math.max(1, beats), v: fraction(beats) });

/**
 * A loop's length in beats: a half of one and its halves down to a sixteenth as a fraction ("1/2 beat", "1/16 beat"), any
 * other to two digits ("0.75 beats", "0.1 beats", "1 beat"). A length on a sixteenth (the halving keys make them, with the
 * float noise of the seconds they are kept in) is that sixteenth before it is rounded: two digits would make 1/8 beat "0.13
 * beats". Only a sixteenth is a fraction: a loop set by hand at a tenth of a beat is "0.1 beats", never "1/10 beat". Rounded
 * once, the plural goes with the number said: a loop set by hand a hair off one beat is "1 beat"; one that two digits round
 * to nothing is "less than 0.01 beats", never "0 beats".
 * @param {number} beats
 */
export const sayLoopBeats = (beats) => {
  const q = Math.round(beats * 16) / 16;
  if (Math.abs(beats - q) < 1e-6 && Number.isInteger(1 / q)) return sayBeats(q);
  const v = +beats.toFixed(2);
  if (Number.isInteger(1 / v) && Number.isInteger(v * 16)) return sayBeats(v); // a hair off a half or a quarter
  return v > 0 ? t("unit.beats", { n: v, v }) : t("unit.beats.less", { v: num(0.01) });
};

/** "1 bar", "2 bars". @param {number} n */
export const sayBars = (n) => t("unit.bars", { n });

/** A short time: "242 ms", "1.94 s". @param {number} s Seconds. */
export const sayShort = (s) => (s < 1 ? t("unit.ms", { v: Math.round(s * 1000) }) : t("unit.seconds", { v: num(s, { digits: 2 }) }));

/** Bytes in whole megabytes: "612 MB". @param {number} bytes */
export const sayMB = (bytes) => t("unit.mb", { v: Math.round(bytes / MIB) });

/** A size in MiB, said: "612 MiB", "1.4 GiB". @param {number} bytes */
export const sayBytes = (bytes) => (bytes >= 1024 * MIB ? t("unit.gib", { v: num(bytes / (1024 * MIB), { digits: 1 }) }) : t("unit.mib", { v: Math.round(bytes / MIB) }));

/** A length in words: "2 h 10 min", "4 min", "35 s". @param {number} seconds */
export const sayLength = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 3600) return t("unit.hours.minutes", { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
  return s >= 60 ? t("unit.minutes", { v: Math.floor(s / 60) }) : t("unit.seconds", { v: s });
};

/**
 * What a format takes an hour, in words: "606 MiB an hour" (16-bit at 44.1 kHz), "1318 MiB an hour" (float at 48 kHz).
 * @param {import("./take.js").Format | "small"} format
 * @param {number} rate
 * @param {number} [smallBits]
 */
export const sizeWords = (format, rate, smallBits) => t("recorder.size.hour", { v: Math.round((bytesPerSecond(format, rate, smallBits) * 3600) / MIB) });

/**
 * The size so far and the room left, in words: "612 MiB, room for about 2 h 10 min".
 * @param {number} bytes
 * @param {number} room Bytes left (Infinity when unknown).
 * @param {import("./take.js").Format | "small"} format
 * @param {number} rate
 * @param {number} [smallBits]
 */
export const roomWords = (bytes, room, format, rate, smallBits) => (Number.isFinite(room) ? t("recorder.size.room", { size: sayBytes(bytes), length: sayLength(room / bytesPerSecond(format, rate, smallBits)) }) : sayBytes(bytes));

/** The notes' names, an octave from C. */
export const NOTE_NAMES = Object.freeze([t("note.c"), t("note.cs"), t("note.d"), t("note.ds"), t("note.e"), t("note.f"), t("note.fs"), t("note.g"), t("note.gs"), t("note.a"), t("note.as"), t("note.b")]);

/** The same as the flat keys write them (scales.js, isFlat). */
const FLAT_NAMES = Object.freeze(Object.assign([...NOTE_NAMES], { 1: t("note.db"), 3: t("note.eb"), 6: t("note.gb"), 8: t("note.ab"), 10: t("note.bb") }));
/** A note's name (0 is C), with a flat where its key has flats. @param {number} pitch @param {boolean} [flat] */
export const nameOfNote = (pitch, flat = false) => (flat ? FLAT_NAMES : NOTE_NAMES)[pitch % 12];

/** A note by its MIDI number, with its octave: 60 is "C4". @param {number} note @param {boolean} [flat] */
export const sayNote = (note, flat = false) => `${nameOfNote(note, flat)}${num(Math.floor(note / 12) - 1)}`;

/** The 24 keys by track-analysis's names for them. */
const KEYS = words({
  "C": "key.c", "Db": "key.db", "D": "key.d", "Eb": "key.eb", "E": "key.e", "F": "key.f", "F#": "key.fs", "G": "key.g", "Ab": "key.ab", "A": "key.a", "Bb": "key.bb", "B": "key.b",
  "Cm": "key.cm", "C#m": "key.csm", "Dm": "key.dm", "Ebm": "key.ebm", "Em": "key.em", "Fm": "key.fm", "F#m": "key.fsm", "Gm": "key.gm", "G#m": "key.gsm", "Am": "key.am", "Bbm": "key.bbm", "Bm": "key.bm",
});

/** A musical key, by the analysis's name for it ("F#m"), in the language's own name. @param {string} name */
export const sayKey = (name) => KEYS[/** @type {keyof typeof KEYS} */ (name)] ?? name;
