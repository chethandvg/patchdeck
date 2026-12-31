// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Where a lesson's panel stands (index.js): a rule of its own, so that Node reads it too.

/**
 * Beside the desk, in a window wide enough that a laptop's desk keeps its full row there (forms.js, 1240 px, and the panel's
 * 24 % at most 400), or so low that under the desk neither would have height (a phone on its side); else under it.
 */
const BESIDE = Object.freeze({ wide: 1640, low: 560, lowWide: 600 });

/** A window so low that a panel under the desk would leave neither any height: the body colour editor asks it too (theme-editor.js). @param {{ width: number, height: number }} view */
export const lowWindow = ({ width, height }) => height < BESIDE.low && width >= BESIDE.lowWide;
/** Whether the panel stands beside the practice desk in a window of this size, else under it. @param {{ width: number, height: number }} view */
export const beside = (view) => view.width >= BESIDE.wide || lowWindow(view);
