// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The desks the tests work on: seven, each with more on it than the one before, from one song and the master to four songs with
// everything; so a test takes the smallest that has what it is about. Made-up songs are on their decks.
const TRACKS = {
  A: { seed: 7, bpm: 124, title: "Morning tram", start: 130 },
  B: { seed: 21, bpm: 126, title: "Night bus", start: 40 },
  C: { seed: 34, bpm: 122, title: "Third song", start: 72 },
  D: { seed: 55, bpm: 128, title: "Fourth song", start: 200 },
};

const deck = (letter, more) => ({ id: `deck:${letter}`, type: "deck", deck: letter, ...TRACKS[letter], ...more });

/** A deck with its channel strip: EQ, filter, then gain and level; with `phones` the strip can be heard in the headphones. `more` goes to the deck. */
const strip = (letter, phones, more) => [
  deck(letter, more),
  { id: `eq:${letter}`, type: "eq", deck: letter, in: `deck:${letter}` },
  { id: `filter:${letter}`, type: "filter", deck: letter, in: `eq:${letter}` },
  { id: `ch:${letter}`, type: "channel", deck: letter, in: `filter:${letter}`, ...(phones && { phones: true }) },
];

const cross = (left, right) => ({ id: "cross", type: "crossfader", left, right, in: [...left, ...right] });
const master = (...from) => ({ id: "master", type: "master", in: from });
/** The master with its headphone section. */
const masterPhones = (...from) => ({ ...master(...from), phones: true });
const players = [
  { id: "pads", type: "pads" },
  { id: "drums", type: "drums" },
  { id: "synth", type: "synth" },
];

/** The desks, by their number. */
export const DESKS = [
  {
    level: 1,
    name: "Desk 1",
    modules: [deck("A"), master("deck:A")],
  },
  {
    level: 2,
    name: "Desk 2",
    modules: [deck("A"), deck("B"), cross(["deck:A"], ["deck:B"]), master("cross")],
  },
  {
    level: 3,
    name: "Desk 3",
    modules: [...strip("A"), ...strip("B"), cross(["ch:A"], ["ch:B"]), master("cross")],
  },
  {
    level: 4,
    name: "Desk 4",
    modules: [...strip("A"), ...strip("B"), cross(["ch:A"], ["ch:B"]), master("cross")],
  },
  {
    level: 5,
    name: "Desk 5",
    modules: [
      ...strip("A", true),
      ...strip("B", true),
      cross(["ch:A"], ["ch:B"]),
      { id: "fx:1", type: "fx", in: "cross" },
      masterPhones("fx:1"),
    ],
  },
  {
    level: 6,
    name: "Desk 6",
    modules: [
      ...strip("A", true),
      ...strip("B", true),
      cross(["ch:A"], ["ch:B"]),
      { id: "fx:1", type: "fx", in: "cross" },
      ...players,
      masterPhones("fx:1", "pads", "drums", "synth"),
    ],
  },
  {
    level: 7,
    name: "Desk 7",
    modules: [
      ...strip("C", true, { playing: false }), // loaded and waiting, as the next tracks would be
      ...strip("A", true),
      ...strip("B", true),
      ...strip("D", true, { playing: false }),
      cross(["ch:A", "ch:C"], ["ch:B", "ch:D"]),
      { id: "fx:1", type: "fx", in: "cross" },
      ...players,
      { id: "looper", type: "looper", in: ["pads", "drums", "synth"] },
      { id: "fx:2", type: "fx", in: ["pads", "drums", "synth", "looper"] },
      masterPhones("fx:1", "fx:2"),
      { id: "recorder", type: "recorder", in: "master" },
      { id: "visuals", type: "visuals", in: "master" },
      { id: "controller", type: "controller" },
    ],
  },
];

/** Desk `n` of the seven, a copy of its own. */
export const setupOf = (n) => structuredClone(DESKS[n - 1]);
/** A desk with the master alone. */
export const EMPTY = { name: "Empty", modules: [{ id: "master", type: "master", in: [], phones: true }] };
