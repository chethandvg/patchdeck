// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ready-made setups: one per level, each a small list of modules in the order the sound flows.
// A setup a person builds and saves has the same form. Where a module stands on the desk follows
// from its kind (decks at the sides, the mixer between them), so a setup stores no layout.
//
//   id     the module's name in this setup ("deck:A", "eq:A", "cross")
//   type   its kind, as rig.js or the module's own file defines it
//   in     the modules whose sound it takes (a crossfader has `left` and `right` instead)
//   form   for a deck: 1 play and time; 4 adds tempo, sync and waveforms; 5 adds cue points and loops
//   phones for a channel: its Cue key (the headphones); for the master: its headphone section. From level 5

import { t } from "./text.js";

const TRACKS = {
  A: { seed: 7, bpm: 124, title: t("demo.track.a"), start: 130 },
  B: { seed: 21, bpm: 126, title: t("demo.track.b"), start: 40 },
  C: { seed: 34, bpm: 122, title: t("demo.track.c"), start: 72 },
  D: { seed: 55, bpm: 128, title: t("demo.track.d"), start: 200 },
};

const deck = (letter, form, more) => ({ id: `deck:${letter}`, type: "deck", deck: letter, form, ...TRACKS[letter], ...more });

/** A deck with its channel strip: EQ, filter, then gain and level (and from form 5 the Cue key). `more` goes to the deck. */
const strip = (letter, form, more) => [
  deck(letter, form, more),
  { id: `eq:${letter}`, type: "eq", deck: letter, in: `deck:${letter}` },
  { id: `filter:${letter}`, type: "filter", deck: letter, in: `eq:${letter}` },
  { id: `ch:${letter}`, type: "channel", deck: letter, in: `filter:${letter}`, ...(form >= 5 && { phones: true }) },
];

const cross = (left, right) => ({ id: "cross", type: "crossfader", left, right, in: [...left, ...right] });
const master = (...from) => ({ id: "master", type: "master", in: from });
/** The master with its headphone section (level 5 and up). */
const masterPhones = (...from) => ({ ...master(...from), phones: true });
const players = [
  { id: "pads", type: "pads" },
  { id: "drums", type: "drums" },
  { id: "synth", type: "synth" },
];

export const LEVELS = [
  {
    level: 1,
    name: t("level.1"),
    skill: t("level.1.skill"),
    modules: [deck("A", 1), master("deck:A")],
  },
  {
    level: 2,
    name: t("level.2"),
    skill: t("level.2.skill"),
    modules: [deck("A", 1), deck("B", 1), cross(["deck:A"], ["deck:B"]), master("cross")],
  },
  {
    level: 3,
    name: t("level.3"),
    skill: t("level.3.skill"),
    modules: [...strip("A", 1), ...strip("B", 1), cross(["ch:A"], ["ch:B"]), master("cross")],
  },
  {
    level: 4,
    name: t("level.4"),
    skill: t("level.4.skill"),
    waves: true,
    modules: [...strip("A", 4), ...strip("B", 4), cross(["ch:A"], ["ch:B"]), master("cross")],
  },
  {
    level: 5,
    name: t("level.5"),
    skill: t("level.5.skill"),
    waves: true,
    modules: [
      ...strip("A", 5),
      ...strip("B", 5),
      cross(["ch:A"], ["ch:B"]),
      { id: "fx:1", type: "fx", in: "cross" },
      masterPhones("fx:1"),
    ],
  },
  {
    level: 6,
    name: t("level.6"),
    skill: t("level.6.skill"),
    waves: true,
    modules: [
      ...strip("A", 5),
      ...strip("B", 5),
      cross(["ch:A"], ["ch:B"]),
      { id: "fx:1", type: "fx", in: "cross" },
      ...players,
      masterPhones("fx:1", "pads", "drums", "synth"),
    ],
  },
  {
    level: 7,
    name: t("level.7"),
    skill: t("level.7.skill"),
    waves: true,
    modules: [
      ...strip("C", 5, { playing: false }), // loaded and waiting, as the next tracks would be
      ...strip("A", 5),
      ...strip("B", 5),
      ...strip("D", 5, { playing: false }),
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

/** The free desk: the person's own (free.js makes it from a level's desk, edits it and keeps it). */
export const FREE = { level: 0, name: t("level.free"), skill: t("level.free.skill"), modules: [] };

/** The setup of a level (1 to 7), or the free desk for anything else. */
export const setupOf = (level) => LEVELS.find((setup) => setup.level === level) ?? FREE;
