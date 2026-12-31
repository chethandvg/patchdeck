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
// under them, as the tall form does (stacks). A desk with level 5's modules or more ("full": the form-5
// decks, the effects unit, the headphones; at level 6 the players) keeps the long row on the long display,
// where it is higher than the box: there the page scrolls down (FULL_LONG).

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
 * The narrowest page (CSS px) on which a laptop desk stands its two decks beside the mixer: 940 beside the
 * crossfader and the master (each deck keeps 240 px: a deck's last row holds Match and Unload side by side, 96 px
 * each, and Match's line under them; with tracks on both decks at level 2 that row ran past the deck's frame by 36 px
 * at 860 px wide, 11 px at 910, 6 px at 920, 1 px at 930 and none from 940, Chromium, measured 21 Dec 2026 while a
 * phone on its side, 915 by 412, was measured for the Rotate key), 1240 beside the two channel strips (each deck keeps
 * about 300 px, which a level 4 deck's Tempo fader and keys need: at 200 px its scale's numbers ran into one another
 * and Sync lay under a Nudge key, measured).
 */
export const BESIDE = Object.freeze({ mixer: 940, strips: 1240 });

/**
 * A desk of three or four decks (DESIGN.md section 9: C, A, B, D, each over its strip), in CSS px: the least width of
 * a deck (a form-5 deck shows its cue points two by two under 340 px inside and keeps its keys apart from about
 * 280 px; measured by tests/browser with analysed tracks), of a strip on a laptop (224: what its channel needs, Gain
 * with its value, the Cue key and the meter beside the Level fader; at 210 they ran 14 px past the channel's frame,
 * 5 px at 219, none at 224, measured), and of a strip of the long row (its EQ and filter beside its channel, 208 and
 * 248 px), the gaps of the laptop and of the long row, the page's padding, and the long row's mixer without strips.
 */
export const FOUR = Object.freeze({ deck: 280, strip: 224, longStrip: 480, gap: 28, longGap: 24, pad: 40, mixer: 560 });
/** Whether four decks stand in one row across a laptop page `w` wide, each FOUR.deck wide (else two by two, by side). @param {number} w */
export const fourAcross = (w) => w >= 4 * FOUR.deck + 3 * FOUR.gap + FOUR.pad;
/** Whether four strips stand in one row across a page `w` wide (else two by two). @param {number} w */
export const stripsAcross = (w) => w >= 4 * FOUR.strip + 3 * FOUR.gap + FOUR.pad;
/**
 * Whether the long row holds four decks of FOUR.deck px beside the four strips (or, without strips, beside the
 * mixer) on a page `w` wide.
 * @param {number} w
 * @param {boolean} strips
 */
export const fourLong = (w, strips) => (w - FOUR.pad - (strips ? 4 * FOUR.longStrip + 7 * FOUR.longGap : FOUR.mixer + 4 * FOUR.longGap)) / 4 >= FOUR.deck;

/**
 * @param {number} w The box's width in CSS px.
 * @param {number} h Its height.
 * @param {boolean} [strips] The desk holds the channel strips.
 * @param {boolean} [full] The desk holds level 5's modules or more (see FULL_LONG): it takes the long form as a
 *   desk with strips does, and scrolls down there where it is higher than the box.
 * @param {number} [decks] The decks on the desk (in edit mode with their sockets): with three or four the long row
 *   needs room for each (fourLong), else the laptop arrangement.
 * @returns {Form}
 */
export const formOf = (w, h, strips = false, full = false, decks = 2) =>
  w < 600 ? "phone" : w / h > 2.4 && (!strips || (w >= LONG_STRIPS.width && h >= LONG_STRIPS.height)) && (decks < 3 || fourLong(w, strips)) ? "long" : h > w && w >= 900 ? "tall" : "laptop";

/** A window lower than this (CSS px) is a phone on its side: 360 to 430 px high, with a desk of the laptop's form. */
export const LOW = 480;
/** Whether the header stands close, so that a deck's Play key is reached within one screen there. @param {Form} form @param {number} h The box's height in CSS px. */
export const isLow = (form, h) => form !== "phone" && h < LOW;

/** @param {Form} form */
export const wholeHands = (form) => form === "long" || form === "tall";

/**
 * The long row with level 5's modules or more ("full") does not fit the long display's height: at level 5
 * with analysed tracks it was 1459 px high on a 3440 by 1080 box, its mixer column (crossfader, master
 * with its headphones, effects) the highest (Chromium, 11 Dec 2026). The laptop arrangement there was
 * 3345 px high and used the middle of the screen only. So a full desk keeps the long row, widened for
 * its decks (the track list at its narrowest), with the effects unit under the crossfader and, at level
 * 6, the players in a row under it; where that is still higher than the box, the page scrolls down
 * (the long form's one exception to "nothing scrolls"). Its height is measured by tests/browser.
 */
export const FULL_LONG = Object.freeze({ list: 420 });

/**
 * Whether a laptop desk puts its two decks across the top and the mixer under them (BESIDE).
 * @param {Form} form
 * @param {number} w The box's width in CSS px.
 * @param {{ decks: number, strips: boolean }} desk
 */
export const stacks = (form, w, { decks, strips }) => form === "laptop" && decks === 2 && w < (strips ? BESIDE.strips : BESIDE.mixer);
