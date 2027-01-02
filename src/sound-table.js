// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instruments' tables, by web-audio-kit's ids: how each is offered, how loud it is turned, and which of General MIDI's it is.
// Numbers and names of kinds alone: no words of the app and no page, so that another program can play them as the desk does.

/**
 * How each instrument is offered: its family (the group it stands in in the list) and its surface:
 *   keys     a keyboard of two octaves
 *   grid     a grid of notes, only those of the key where one is kept
 *   strings  strings to strum: `chord` a guitar's six in a chord of the key, `scale` one string a note of the key, `drone`
 *            the four of a tanpura (the fifth, twice the upper root, the root)
 *   heads    drum heads: `kit` one for each drum of the pack, `scale` a drum tuned to eight notes of the key
 * `touch`: it was recorded softly and hard, so how hard a key is struck changes its tone too.
 * @typedef {{ family: "keys" | "plucked" | "bowed" | "bass" | "wind" | "bars" | "drums", look: "keys" | "grid" | "strings" | "heads", tuned?: "chord" | "scale" | "drone" | "kit", count?: number, up?: boolean, touch?: boolean }} Offer
 * @type {Readonly<Record<string, Offer>>}
 */
export const SOUNDS = Object.freeze({
  "salamander-piano": { family: "keys", look: "keys", touch: true },
  "organ-synth": { family: "keys", look: "keys" },
  "harmonium-synth": { family: "keys", look: "keys" },
  "fluid-nylon-guitar": { family: "plucked", look: "strings", tuned: "chord" },
  "fluid-steel-guitar": { family: "plucked", look: "strings", tuned: "chord" },
  "pluck-synth": { family: "plucked", look: "strings", tuned: "chord" },
  "vcsl-harp": { family: "plucked", look: "strings", tuned: "scale", count: 15, up: true, touch: true },
  "harp-synth": { family: "plucked", look: "strings", tuned: "scale", count: 15, up: true },
  "fluid-sitar": { family: "plucked", look: "strings", tuned: "scale", count: 8 },
  "sitar-synth": { family: "plucked", look: "strings", tuned: "scale", count: 8 },
  "tanpura-synth": { family: "plucked", look: "strings", tuned: "drone" },
  "fluid-violin": { family: "bowed", look: "keys" },
  "bigcat-cello": { family: "bowed", look: "keys", touch: true },
  "fluid-strings": { family: "bowed", look: "keys" },
  "fluid-bass": { family: "bass", look: "keys" },
  "bass-synth": { family: "bass", look: "keys" },
  "fluid-flute": { family: "wind", look: "keys" },
  "voice-synth": { family: "wind", look: "keys" },
  "vcsl-marimba": { family: "bars", look: "grid" },
  "vcsl-vibraphone": { family: "bars", look: "grid" },
  "bars-synth": { family: "bars", look: "grid" },
  "bells-synth": { family: "bars", look: "grid" },
  "chimes-synth": { family: "bars", look: "grid" },
  "kalimba-synth": { family: "bars", look: "grid" },
  "vcsl-drum-kit": { family: "drums", look: "heads", tuned: "kit" },
  "vcsl-hand-drums": { family: "drums", look: "heads", tuned: "kit" },
  "tabla-synth": { family: "drums", look: "heads", tuned: "scale", count: 8 },
});
/** The instruments a better one took the place of: a desk saved with one plays the new one. @type {Readonly<Record<string, string>>} */
export const BETTER = Object.freeze({ "fluid-piano": "salamander-piano", "fluid-cello": "bigcat-cello" });
/**
 * By how many decibels each instrument is turned, so that all are as loud as each other under the same hand: of themselves
 * they are up to 19 dB apart. Measured, not chosen (the design folder's sound-quality/even.mjs plays each on the engine):
 * the loudest 0.4 s of its first notes and a chord, by the broadcast standard (ITU-R BS.1770), come to -17 LUFS at the
 * usual level. A kit's drums have a number each: its loudest 0.1 s comes to -12 LUFS, or its peak to -4 dBFS.
 * @type {Readonly<Record<string, number | Readonly<Record<number | "rest", number>>>>}
 */
export const EVENED = Object.freeze({
  "salamander-piano": 7,
  "fluid-piano": 4, // in the piano's place where there is little room
  "organ-synth": -3.5,
  "harmonium-synth": -4,
  "fluid-nylon-guitar": 1,
  "fluid-steel-guitar": 2.5,
  "pluck-synth": -0.5,
  "vcsl-harp": 7.5,
  "harp-synth": 0.5,
  "fluid-sitar": 4.5,
  "sitar-synth": 3.5,
  "tanpura-synth": 2,
  "fluid-violin": 1.5,
  "bigcat-cello": 5,
  "fluid-cello": 2.5, // in the cello's place
  "fluid-strings": 5.5,
  "fluid-bass": 4.5,
  "bass-synth": -2.5,
  "fluid-flute": -0.5,
  "voice-synth": -3.5,
  "vcsl-marimba": 1,
  "vcsl-vibraphone": 5,
  "bars-synth": 4,
  "bells-synth": -6,
  "chimes-synth": -0.5,
  "kalimba-synth": 0,
  "vcsl-drum-kit": { rest: 12, 39: 11.5, 46: 10.5, 49: 10.5, 51: 11.5 },
  "vcsl-hand-drums": { rest: 12, 65: 9.5, 67: 9.5, 72: 10, 73: 9 },
  "tabla-synth": 5,
});
/** The gain of a note of instrument `id` that makes it as loud as the others. @param {string} id @param {number} note */
export const evened = (id, note) => {
  const db = EVENED[id] ?? 0;
  return 10 ** ((typeof db === "number" ? db : (db[note] ?? db.rest)) / 20);
};

/** The instrument of General MIDI (0 to 127) that a music program plays each sound with. @type {Readonly<Record<string, number>>} */
export const PROGRAMS = { "salamander-piano": 0, "organ-synth": 16, "harmonium-synth": 20, "fluid-nylon-guitar": 24, "fluid-steel-guitar": 25, "pluck-synth": 24, "vcsl-harp": 46, "harp-synth": 46, "fluid-sitar": 104, "sitar-synth": 104, "tanpura-synth": 104, "fluid-violin": 40, "bigcat-cello": 42, "fluid-strings": 48, "fluid-bass": 33, "bass-synth": 38, "fluid-flute": 73, "voice-synth": 52, "vcsl-marimba": 12, "vcsl-vibraphone": 11, "bars-synth": 13, "bells-synth": 14, "chimes-synth": 14, "kalimba-synth": 108, "tabla-synth": 116, synth: 81 };
