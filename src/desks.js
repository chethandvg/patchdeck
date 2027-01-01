// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ready desks, each a list of modules in the order the sound flows. A desk a person adds parts to has the same form. Where a
// module stands follows from its kind (parts.js), so a desk stores no layout.
//   id      the module's name on this desk ("deck:A", "eq:A", "cross")
//   type    its kind, as rig.js or the module's own file defines it
//   in      the modules whose sound it takes (a crossfader has `left` and `right` instead)
//   tucked  it is on the desk and has no place in the row of parts (parts.js)
//   phones  for a channel: its key Listen first; for the master: its headphones
// The first visit opens with SMALL_BAND: two songs, drums and keys.

import { addModule, retouch } from "./free.js";
import { t } from "./text.js";

/** @typedef {{ id: string, type: string, deck?: string, in?: string | string[], left?: string[], right?: string[], phones?: boolean, tucked?: boolean, on?: boolean, controls?: Record<string, any> }} Spec */
/** @typedef {{ name: string, modules: Spec[] }} Desk */

/** A song's deck with its strip: EQ, filter, then gain and level. @param {string} letter @returns {Spec[]} */
const strip = (letter) => [
  { id: `deck:${letter}`, type: "deck", deck: letter },
  { id: `eq:${letter}`, type: "eq", deck: letter, in: `deck:${letter}` },
  { id: `filter:${letter}`, type: "filter", deck: letter, in: `eq:${letter}` },
  { id: `ch:${letter}`, type: "channel", deck: letter, in: `filter:${letter}`, phones: true },
];

/** @type {readonly Spec[]} */
const TWO = Object.freeze([
  ...strip("A"),
  ...strip("B"),
  { id: "cross", type: "crossfader", left: ["ch:A"], right: ["ch:B"], in: ["ch:A", "ch:B"] },
  { id: "fx:1", type: "fx", in: "cross", tucked: true },
  { id: "master", type: "master", in: ["fx:1"], phones: true },
]);

/** What each ready desk adds to the two songs, in the order it is added; a letter adds a song's deck. */
const ADDS = Object.freeze({
  songs: [],
  band: ["pads", "instrument", "drums:tucked"],
  all: ["pads", "instrument", "drums", "mic", "looper", "recorder", "visuals", "C", "D"],
});
/** @typedef {keyof typeof ADDS} Ready */
export const READY = /** @type {readonly Ready[]} */ (Object.freeze(["songs", "band", "all"]));
/** @type {Readonly<Record<Ready, () => string>>} */
export const READY_WORDS = Object.freeze({ songs: () => t("desk.ready.songs"), band: () => t("desk.ready.band"), all: () => t("desk.ready.all") });

/**
 * A ready desk: what this device cannot hold of it is left out (`fits`, asked before each step).
 * @param {Ready} which @param {(next: Desk) => boolean} [fits]
 * @returns {Desk}
 */
export function deskOf(which, fits = () => true) {
  /** @type {Desk} */
  let desk = { name: READY_WORDS[which](), modules: structuredClone(/** @type {Spec[]} */ (TWO)) };
  for (const add of ADDS[which]) {
    const [type, tucked] = add.split(":");
    const next = /** @type {Desk | null} */ (type.length === 1 ? addModule(desk, "deck", { deck: type }) : addModule(desk, type));
    if (!next || !fits(next)) continue;
    desk = tucked ? retouch(next, type, { tucked: true }) : next;
  }
  if (which === "all") desk = retouch(desk, "fx:1", { tucked: undefined });
  return desk;
}
