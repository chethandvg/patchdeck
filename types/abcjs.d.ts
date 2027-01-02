// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// abcjs's drawing alone, by the file it stands in (src/engrave.js).

/** Draws ABC notation as sheet music into `where`. */
declare function renderAbc(where: HTMLElement, abc: string, options?: Record<string, unknown>): unknown[];
export default renderAbc;
