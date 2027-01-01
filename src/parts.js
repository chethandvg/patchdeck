// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The parts of a desk, as a person plays them: each has its place in the row of keys at the foot of the page, and one is in sight at
// a time. "Songs" is the two (or four) songs with the slider between them: the decks, an outside input in a deck's place, their
// strips, the crossfader and the master. Every other part is one module. A module may be on the desk without a place in the row
// (`tucked` in its spec): the effects unit behind the key Echo, the drum machine behind Beat for me; Add gives it its place.
//   PART_KINDS        the kinds that are parts of their own, in the order Add shows them
//   partOf(id)        the part a module belongs to
//   partsOf(setup)    the parts in the row
//   partWords, partIcon
import { icon } from "./icons.js";
import { moduleWords, typeOf } from "./names.js";
import { t } from "./text.js";

/** The part with the songs. */
export const SONGS = "songs";
/** The kinds that are parts of their own. */
export const PART_KINDS = Object.freeze(["pads", "instrument", "drums", "synth", "mic", "looper", "fx", "recorder", "visuals", "space", "controller"]);
/** The parts a friend can play from another phone: what makes its sound by hand. */
export const PLAYED_KINDS = Object.freeze(["pads", "instrument", "drums", "synth"]);

/** @param {string} id A module's id. */
export const partOf = (id) => (PART_KINDS.includes(typeOf(id)) ? id : SONGS);
/** The parts in the row, in their order. @param {{ modules: { id: string, type: string, tucked?: boolean }[] }} setup */
export function partsOf({ modules }) {
  const own = modules.filter((m) => PART_KINDS.includes(m.type) && !m.tucked);
  return [SONGS, ...own.map((m) => m.id)];
}
/** @param {string} part */
export const partWords = (part) => (part === SONGS ? t("part.songs") : moduleWords(part));
/** The same where there is little room, on a small key: the one long word has a short one. @param {string} part */
export const partShort = (part) => (typeOf(part) === "controller" ? t("part.midi") : partWords(part));
/** @param {string} part */
export const partIcon = (part) => icon(part === SONGS ? SONGS : typeOf(part));
