// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A key that works while it is held (a deck's nudge, the microphone's Hold to talk): by a pointer, or by Space or Enter held
// down, which is also how the hardware controller holds a key (control.js). The click that ends such a press comes as well;
// whoever uses it tells it from a click alone (a screen reader, the voice), which holds nothing.

const HOLD_KEYS = new Set([" ", "Enter"]);

/**
 * Calls `start` when a hand presses the key `k` (a dj-button) and `stop` when it lets go, loses the pointer or leaves the key.
 * Either may come twice for one press.
 * @param {any} k @param {() => void} start @param {() => void} stop
 */
export function holdKey(k, start, stop) {
  k.addEventListener("pointerdown", (/** @type {PointerEvent} */ e) => {
    k.button.setPointerCapture?.(e.pointerId);
    start();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) k.addEventListener(type, stop);
  k.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => HOLD_KEYS.has(e.key) && !e.repeat && start());
  k.addEventListener("keyup", (/** @type {KeyboardEvent} */ e) => HOLD_KEYS.has(e.key) && stop());
  k.addEventListener("focusout", stop);
}
