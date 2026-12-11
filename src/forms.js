// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The four forms of the desk (DESIGN.md, "Screens"), from the size and shape of its box:
//   phone   narrower than 600 px: one module under the other
//   long    more than 2.4 times as wide as high (3440 by 1080): one row, nothing scrolls
//   tall    higher than wide and at least 900 px wide (1080 by 1920): decks across the top
//   laptop  everything else: decks at the sides, the mixer between them, the page scrolls
// The long and the tall form are worked with whole hands (targets of 56 px).
// A desk with the channel strips (levels 3 and up) has five modules in its one long row, so it takes
// the long form only on a box large enough for them (LONG_STRIPS), else the laptop form. A laptop desk
// too narrow to stand its two decks beside the mixer (BESIDE) puts them across the top and the mixer
// under them, as the tall form does (stacks).

/** @typedef {"phone" | "laptop" | "long" | "tall"} Form */

/**
 * The smallest box (CSS px) for the long row with the channel strips: the long display itself. Under
 * 1010 px high the strips' EQ over the filter (872 px) and the header do not fit; and a level 4 deck with
 * an analysed track shows a row of tempo readings that takes two rows of keys in a deck under about
 * 430 px, so it grows higher than the box (measured in Chromium and Firefox, page height for box height:
 * 1142 for 1010 at 3000 by 1010, 1093 for 1080 at 3200 by 1080, 1069 for 1010 at 3440 by 1010; a fit at
 * 3440 by 1080, 3440 by 1100 and 3840 by 1080). tests/browser measures 2560 by 1000, 3000 by 1010 and
 * 3440 by 1080, with analysed tracks at level 4.
 */
export const LONG_STRIPS = Object.freeze({ width: 3440, height: 1080 });
/**
 * The narrowest page (CSS px) on which a laptop desk stands its two decks beside the mixer: 860 beside the
 * crossfader and the master (each deck keeps 200 px), 1240 beside the two channel strips (each deck keeps
 * about 300 px, which a level 4 deck's Tempo fader and keys need: at 200 px its scale's numbers ran into
 * one another and Sync lay under a Nudge key, measured).
 */
export const BESIDE = Object.freeze({ mixer: 860, strips: 1240 });

/**
 * @param {number} w The box's width in CSS px.
 * @param {number} h Its height.
 * @param {boolean} [strips] The desk holds the channel strips.
 * @returns {Form}
 */
export const formOf = (w, h, strips = false) => (w < 600 ? "phone" : w / h > 2.4 && (!strips || (w >= LONG_STRIPS.width && h >= LONG_STRIPS.height)) ? "long" : h > w && w >= 900 ? "tall" : "laptop");

/** @param {Form} form */
export const wholeHands = (form) => form === "long" || form === "tall";

/**
 * Whether a laptop desk puts its two decks across the top and the mixer under them (BESIDE).
 * @param {Form} form
 * @param {number} w The box's width in CSS px.
 * @param {{ decks: number, strips: boolean }} desk
 */
export const stacks = (form, w, { decks, strips }) => form === "laptop" && decks > 1 && w < (strips ? BESIDE.strips : BESIDE.mixer);
