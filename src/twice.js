// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A key that asks for a second press before it does what cannot be taken back (Remove all, Delete list, Delete a body colour).

import { announce } from "@chethandvg/design-system";

/** How long the key waits for its second press (ms). */
const ASK_MS = 5000;
/** The keys that wait, each with the page time until which. @type {WeakMap<HTMLElement, number>} */
const armed = new WeakMap();

/**
 * False on the first press (the key then says `again`, and the screen reader `ask`), true on the second within ASK_MS.
 * @param {HTMLElement} key @param {string} rest Its words at rest. @param {string} again @param {string} ask
 */
export function twice(key, rest, again, ask) {
  if (performance.now() <= (armed.get(key) ?? 0)) {
    armed.delete(key);
    key.textContent = rest;
    return true;
  }
  armed.set(key, performance.now() + ASK_MS);
  key.textContent = again;
  announce(ask);
  setTimeout(() => performance.now() > (armed.get(key) ?? 0) && (key.textContent = rest), ASK_MS + 100);
  return false;
}
