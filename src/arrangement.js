// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How the page stands in its box (frame.js lays it out so): what the box alone decides, with no page, so that Node checks it.

/** @typedef {"upright" | "side" | "wide"} View */

/** From this size on the songs and a part stand together (CSS px). */
const WIDE = Object.freeze({ width: 900, height: 580 });
/** Wider than this many times its height, a box is laid out sideways. */
const SIDE = 1.3;
/** An upright page with less height than this leaves out what is needed least; with less than the second, the next. */
const LOW = Object.freeze([600, 500]);
/** The room one key of the row takes: across, upright; down, sideways. */
const KEY = Object.freeze({ across: 64, down: 58 });
/** The most keys the row has on a wide page. */
const MOST = 10;
/** Held sideways with less height than this, the keys are 40 px high and not 44, and the names of the songs stand on a line of their own. */
const THIN = 300;
/** The arrangement for a box. @param {number} width @param {number} height @returns {{ view: View, low: number, keys: number, thin?: boolean }} */
export function arrangement(width, height) {
  if (width >= WIDE.width && height >= WIDE.height) return { view: "wide", low: 0, keys: MOST };
  if (width > height * SIDE) return { view: "side", low: 0, keys: Math.max(3, Math.floor((height - 20) / KEY.down)), thin: height < THIN };
  return { view: "upright", low: LOW.filter((h) => height <= h).length, keys: Math.max(4, Math.floor((width - 20) / KEY.across)) };
}
