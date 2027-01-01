// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One line over the part, for the eye and for a screen reader alike (frame.js, toast, which also announces it): why a key cannot do
// what it was pressed for, or what has to come next. What a key did is seen on the key itself, and is only announced.

/** @param {string} text */
export const sayLine = (text) => void document.dispatchEvent(new CustomEvent("pd-line", { detail: { text } }));
