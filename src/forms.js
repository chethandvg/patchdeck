// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The four forms of the desk (DESIGN.md, "Screens"), from the size and shape of its box:
//   phone   narrower than 600 px: one module under the other
//   long    more than 2.4 times as wide as high (3440 by 1080): one row, nothing scrolls
//   tall    higher than wide and at least 900 px wide (1080 by 1920): decks across the top
//   laptop  everything else: decks at the sides, the mixer between them, the page scrolls
// The long and the tall form are worked with whole hands (targets of 56 px).

/** @typedef {"phone" | "laptop" | "long" | "tall"} Form */

/**
 * @param {number} w The box's width in CSS px.
 * @param {number} h Its height.
 * @returns {Form}
 */
export const formOf = (w, h) => (w < 600 ? "phone" : w / h > 2.4 ? "long" : h > w && w >= 900 ? "tall" : "laptop");

/** @param {Form} form */
export const wholeHands = (form) => form === "long" || form === "tall";
