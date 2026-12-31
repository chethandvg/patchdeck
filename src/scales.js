// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Keys and scales for the instruments' Stay in key (instrument.js): which notes belong to a key, the key a deck plays in
// now, the chords of a key, and what each string of a guitar plays in a chord. Notes are MIDI numbers (60 is the middle C,
// written C4 here), a root is a pitch class (0 is C, 11 is B, as track-analysis counts a key's tonic). No page, no sound.

import { leadDeck, rateOf } from "./rig.js";
import { t, words } from "./text.js";
import { nameOfNote } from "./units.js";

/** The scales a person may pick: the semitones above the root that belong to each. */
export const SCALES = Object.freeze({
  major: Object.freeze([0, 2, 4, 5, 7, 9, 11]),
  minor: Object.freeze([0, 2, 3, 5, 7, 8, 10]),
  harmonic: Object.freeze([0, 2, 3, 5, 7, 8, 11]),
  majorfive: Object.freeze([0, 2, 4, 7, 9]),
  minorfive: Object.freeze([0, 3, 5, 7, 10]),
  blues: Object.freeze([0, 3, 5, 6, 7, 10]),
});
/** @typedef {{ root: number, scale: keyof typeof SCALES, tune: number }} Key `tune`: the ratio every note is played at, so that it stays with a deck whose tempo moved its pitch (1: as written). */

/** Each scale's name. */
export const SCALE_NAMES = words({ major: "scale.major", minor: "scale.minor", harmonic: "scale.harmonic", majorfive: "scale.majorfive", minorfive: "scale.minorfive", blues: "scale.blues" });

/** The roots of the keys that are written with flats, as the decks name them (units.js, KEYS): Db, Eb, F, Ab and Bb; Cm, Dm, Ebm, Fm, Gm and Bbm. */
const FLAT = { major: new Set([1, 3, 5, 8, 10]), minor: new Set([0, 2, 3, 5, 7, 10]) };
/** Whether a key has flats, not sharps. @param {{ root: number, scale: keyof typeof SCALES }} key */
export const isFlat = ({ root, scale }) => FLAT[scale === "major" || scale === "majorfive" ? "major" : "minor"].has(root);
/** The name of a key's root: "Bb" of B flat major. @param {{ root: number, scale: keyof typeof SCALES }} key */
export const sayRoot = (key) => nameOfNote(key.root, isFlat(key));

/** A key in words: "A minor". @param {{ root: number, scale: keyof typeof SCALES }} key */
export const sayScale = (key) => t("scale.of", { note: sayRoot(key), scale: SCALE_NAMES[key.scale] });

/** Whether a note belongs to a key. @param {number} note @param {{ root: number, scale: keyof typeof SCALES }} key */
export const fits = (note, { root, scale }) => SCALES[scale].includes((((note - root) % 12) + 12) % 12);

/** The first `count` notes of a key from `from` up (`from` itself where it belongs). @param {{ root: number, scale: keyof typeof SCALES }} key @param {number} from @param {number} count */
export function notesFrom(key, from, count) {
  const out = [];
  for (let note = from; out.length < count; note += 1) if (fits(note, key)) out.push(note);
  return out;
}

/**
 * The key a deck's music sounds in now, from its track's analysis: its tonic and mode, moved by its tempo unless Keep key
 * holds it. A tempo moves the pitch by any part of a semitone: the root is the nearest one, and `tune` the rest, so that a
 * note played in the key is in tune with the deck. Null where the track has no key.
 * @param {any} deck A deck module.
 * @returns {(Key & { sure: number }) | null}
 */
export function keyOfDeck(deck) {
  const key = deck?.deck?.track?.keyInfo;
  if (!key) return null;
  const moved = deck.controls.keep ? 0 : 12 * Math.log2(rateOf(deck.controls.tempo));
  const steps = Math.round(moved);
  return { root: (((key.tonic + steps) % 12) + 12) % 12, scale: key.minor ? "minor" : "major", tune: moved === steps ? 1 : 2 ** ((moved - steps) / 12), sure: key.confidence };
}

/**
 * The key the desk's leading deck sounds in (null: it has none), and that deck's letter ("": no deck holds a track). On a
 * guest's own rig, whose decks hold no track, it is what the host says of its desk (link/mirror.js).
 * @param {import("./rig.js").Rig} rig
 * @returns {{ key: ReturnType<typeof keyOfDeck>, deck: string }}
 */
export function leadKey(rig) {
  if (rig.hosted) return rig.hosted;
  const deck = leadDeck(rig);
  return { key: keyOfDeck(deck), deck: deck?.spec.deck ?? "" };
}

/** The chords a key offers to a strummed instrument: at most this many. */
export const CHORDS = 6;

/**
 * The chords of a key: the major and the minor triads on the steps of its seven-note scale, from the root's up: six of them,
 * and four of the harmonic minor, whose other three are neither. A pentatonic's and the blues' are those of the major or the
 * natural minor they are cut from, whole, as they are played under such a tune: some hold a note the scale itself leaves out.
 * `flat`: they are named with flats, as their key is.
 * @param {{ root: number, scale: keyof typeof SCALES }} key
 * @returns {{ root: number, minor: boolean, flat: boolean }[]}
 */
export function chordsOf({ root, scale }) {
  const flat = isFlat({ root, scale });
  const steps = scale === "major" || scale === "majorfive" ? SCALES.major : scale === "harmonic" ? SCALES.harmonic : SCALES.minor;
  return steps.flatMap((step, i) => {
    const [third, fifth] = [2, 4].map((k) => (steps[(i + k) % 7] - step + 12) % 12);
    return fifth === 7 ? [{ root: (root + step) % 12, minor: third === 3, flat }] : [];
  });
}

/** A chord's name: "C", "Am". @param {{ root: number, minor: boolean, flat?: boolean }} chord */
export const sayChord = ({ root, minor, flat }) => t(minor ? "chord.minor" : "chord.major", { note: nameOfNote(root, flat) });

/** The three notes of a chord, as pitch classes: its root, third and fifth. @param {{ root: number, minor: boolean }} chord */
export const tonesOf = ({ root, minor }) => [0, minor ? 3 : 4, 7].map((step) => (root + step) % 12);

/** A guitar's open strings, lowest first: E, A, D, G, B, E. */
export const GUITAR = Object.freeze([40, 45, 50, 55, 59, 64]);
/** How far up its neck a chord is held (frets). */
const REACH = 4;

/**
 * What each of a guitar's strings plays in a chord held near the nut: the lowest of its first notes (open to the fourth
 * fret) that belongs to the chord, the bass on the root; a string under the root's is not played (null). It gives the open
 * chords a guitarist holds: C is x32010, G 320003, Am x02210, Dm xx0231 (as notes). Where that leaves one of the chord's three
 * notes out, the lowest string above the bass whose note another string has too takes it: D sharp is xx1343.
 * @param {{ root: number, minor: boolean }} chord
 * @returns {(number | null)[]}
 */
export function strum(chord) {
  const { root } = chord;
  const tones = tonesOf(chord);
  const within = (/** @type {number} */ open, /** @type {number[]} */ wanted) => {
    for (let fret = 0; fret <= REACH; fret += 1) if (wanted.includes((open + fret) % 12)) return open + fret;
    return null;
  };
  const bass = GUITAR.findIndex((open) => within(open, [root]) !== null);
  const notes = GUITAR.map((open, i) => (i < bass ? null : within(open, i === bass ? [root] : tones)));
  const has = (/** @type {number} */ tone, but = -1) => notes.some((note, i) => i !== but && note !== null && note % 12 === tone);
  for (const tone of tones) {
    if (has(tone)) continue;
    const i = notes.findIndex((note, k) => k > bass && note !== null && has(note % 12, k) && within(GUITAR[k], [tone]) !== null);
    if (i >= 0) notes[i] = within(GUITAR[i], [tone]);
  }
  return notes;
}
