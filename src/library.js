// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Library's rules, with no page and no storage in them (the list's face, track-list.js, asks them):
//   wheelOf(key)             a key's place on the circle of fifths, in any spelling
//   keysFit(a, b)            how key a stands to key b: the same, a fifth up or down, the relative key, or not at all
//   fitOf(track, playing)    how a track fits one that plays: the speed it takes (rig.js's matchRate, the rule Sync
//                            follows) and how the keys stand
//   query(text), matches     a search as typed, and whether a track is found by it
//   order(entries, by, dir)  the list in order: SORTS
// The keys are the analysis's as they stand (a key it is unsure of is said to be so, never left out), and a key fits
// only while the decks keep their key (Keep key): a speed change without it moves the pitch, 8 % by more than a semitone.

import { matchRate } from "./rig.js";

/** @typedef {import("./tracks.js").Entry} Entry */

const PITCH = /** @type {Record<string, number>} */ ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 });

/**
 * A key's place on the circle of fifths: `at` counts fifths from C major (0 to 11), and a minor key stands where its
 * relative major does (A minor at 0, with C major). Any spelling is read: "F#m" and "Gbm", "Db" and "C#". Null for no
 * key, or a text that names none.
 * @param {string | null | undefined} key
 * @returns {{ at: number, minor: boolean } | null}
 */
export function wheelOf(key) {
  const m = /^([A-G])([#b]?)(m?)$/.exec(key ?? "");
  if (!m) return null;
  const minor = m[3] === "m";
  const pitch = PITCH[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? 11 : 0) + (minor ? 3 : 0);
  return { at: ((pitch % 12) * 7) % 12, minor };
}

/** @typedef {"same" | "up" | "down" | "relative"} KeyFit How one key stands to another it goes with. */

/**
 * How key `a` stands to key `b`, when the two go together: "same"; "up" or "down", a fifth above or below it (the next
 * place on the circle either way, all notes but one shared); "relative", the major and the minor key of one place (all
 * notes shared). Null when they do not, or one of them is no key.
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {KeyFit | null}
 */
export function keysFit(a, b) {
  const [x, y] = [wheelOf(a), wheelOf(b)];
  if (!x || !y) return null;
  const step = (x.at - y.at + 12) % 12;
  if (x.minor !== y.minor) return step === 0 ? "relative" : null;
  return step === 0 ? "same" : step === 1 ? "up" : step === 11 ? "down" : null;
}

/** @typedef {{ bpm?: number | null, key?: string, keySure?: boolean }} Facts A track's tempo and key, as the list keeps them (analysis.js, factsOf), or a deck's as it plays. */

/**
 * How a track fits one that plays at `playing.bpm` in `playing.key`: the speed it has to take and how many of its beats
 * fall in one of the other's (matchRate: within the Tempo fader's reach, also at half or double the tempo), and how its
 * key stands to the playing one. Null when its tempo cannot be matched, or both keys are known and do not go together.
 * A key that is not known, on either side, rules no track out: `key` is then "unknown". `sure` is false when one of
 * the two keys is uncertain.
 * @param {Facts} track
 * @param {Facts} playing
 * @returns {{ rate: number, times: number, key: KeyFit | "unknown", sure: boolean } | null}
 */
export function fitOf(track, playing) {
  if (!track.bpm || !playing.bpm) return null;
  const tempo = matchRate(track.bpm, playing.bpm);
  if (!tempo) return null;
  if (!track.key || !playing.key) return { ...tempo, key: "unknown", sure: true };
  const key = keysFit(track.key, playing.key);
  return key && { ...tempo, key, sure: !!track.keySure && !!playing.keySure };
}

/** A text as a search compares it: small letters, accents left out. @param {string} text */
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Each track's name as a search compares it, made once (an entry is a new object whenever it changes). @type {WeakMap<object, string>} */
const folded = new WeakMap();
const nameOf = (/** @type {{ name: string }} */ e) => folded.get(e) ?? (folded.set(e, fold(e.name)), /** @type {string} */ (folded.get(e)));

/**
 * One word of a search: its text, and what else it may mean.
 * @typedef {object} Word
 * @property {string} text The word, as a name is compared.
 * @property {[number, number] | null} tempo A tempo from and to: "128" is 127.5 to 128.5, "128.5" 128.45 to 128.55, "120-126" 120 to 126.
 * @property {number | null} seconds A length: "3:30" is 210 s.
 * @property {{ at: number, minor: boolean } | null} key A key, in any spelling: "f#m", "Gbm".
 */

/** A length typed as "3:30" finds tracks within this many seconds of it. */
export const LENGTH_SLACK = 5;

/**
 * A search as typed, word by word (matches: every word must be found).
 * @param {string} text
 * @returns {Word[]}
 */
export function query(text) {
  return fold(text).split(/\s+/).filter(Boolean).map((word) => {
    const range = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(word);
    const one = /^\d+(?:\.(\d+))?$/.exec(word);
    const time = /^(\d+):([0-5]\d)$/.exec(word);
    const half = one ? 0.5 / 10 ** (one[1]?.length ?? 0) : 0; // half a unit of the last digit typed
    return {
      text: word,
      tempo: range ? [Math.min(+range[1], +range[2]), Math.max(+range[1], +range[2])] : one ? [+word - half, +word + half] : null,
      seconds: time ? +time[1] * 60 + +time[2] : null,
      key: wheelOf(word[0].toUpperCase() + word.slice(1)),
    };
  });
}

/**
 * Whether a track is found by a search (query): each word in its name, or as its tempo, its length (within
 * LENGTH_SLACK) or its key. No word finds every track.
 * @param {{ name: string, bpm?: number | null, key?: string, seconds?: number | null }} entry
 * @param {Word[]} words
 */
export function matches(entry, words) {
  if (!words.length) return true;
  const name = nameOf(entry);
  const key = wheelOf(entry.key);
  return words.every(
    (w) =>
      name.includes(w.text) ||
      (!!w.tempo && !!entry.bpm && entry.bpm >= w.tempo[0] && entry.bpm <= w.tempo[1]) ||
      (w.seconds !== null && entry.seconds != null && Math.abs(entry.seconds - w.seconds) <= LENGTH_SLACK) ||
      (!!w.key && !!key && key.at === w.key.at && key.minor === w.key.minor),
  );
}

/** What the list can be put in order by: when a track was added (the order it has anyway), its name, tempo, key and length. */
export const SORTS = Object.freeze(/** @type {const} */ (["added", "name", "tempo", "key", "length"]));
/** @typedef {(typeof SORTS)[number]} Sort */

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** What each order compares; null for a track that has none. A key goes by its place on the circle of fifths, the minor key of a place before its major. */
const VALUE = /** @type {Record<Sort, (e: Entry) => string | number | null | undefined>} */ ({
  added: (e) => e.added,
  name: (e) => e.name,
  tempo: (e) => e.bpm || null,
  key: (e) => {
    const place = wheelOf(e.key);
    return place && place.at * 2 + (place.minor ? 0 : 1);
  },
  length: (e) => e.seconds,
});

/**
 * The tracks in order: by `by`, upward (1) or downward (-1). Tracks alike keep the order they came in, and a track with
 * no value (not analysed, no key found, a length not known yet) stands last either way.
 * @template {Entry} T
 * @param {readonly T[]} entries
 * @param {Sort} by
 * @param {1 | -1} [dir]
 * @returns {T[]}
 */
export function order(entries, by, dir = 1) {
  const value = VALUE[by] ?? VALUE.added;
  const rows = entries.map((e, i) => ({ e, i, v: value(e) ?? null }));
  rows.sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
    const c = typeof a.v === "string" ? names.compare(a.v, /** @type {string} */ (b.v)) : a.v - /** @type {number} */ (b.v);
    return c ? c * dir : a.i - b.i;
  });
  return rows.map((r) => r.e);
}
