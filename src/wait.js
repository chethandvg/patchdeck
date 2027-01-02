// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a person sees while a part of the app is still on its way to the device (the page's first load does not carry them all):
//
//   waiting(words)          what stands where the part will: the first screen's ring, turning, and what is coming
//   onItsWay(key, work)     a key that opens such a part: it says that it is opening, and a light runs along it
//
// Both show only once the wait can be felt (frame.css gives the ring the same moment), so a part that is there already opens
// with no flicker. The first screen's own waiting stands in index.html, since it is there before any of this.

import { announce } from "@chethandvg/design-system";
import { esc, t } from "./text.js";

/** From here on a wait is felt, in milliseconds. */
export const FELT_MS = 250;

/** @param {string} words @returns {HTMLElement} */
export function waiting(words) {
  const el = document.createElement("div");
  el.className = "pd-wait";
  el.innerHTML = `<svg viewBox="0 0 252 252" aria-hidden="true">${document.getElementById("ring")?.innerHTML ?? ""}</svg><p role="status">${esc(words)}</p>`;
  return el;
}

/**
 * @template T
 * @param {HTMLElement | null} key
 * @param {Promise<T>} work What brings the part.
 * @returns {Promise<T>}
 */
export async function onItsWay(key, work) {
  if (!key || "busy" in key.dataset) return work;
  const cap = key.querySelector(".dj-cap") ?? key;
  const was = cap.innerHTML;
  const felt = setTimeout(() => {
    key.dataset.busy = "";
    cap.textContent = t("app.opening");
    announce(t("app.opening"));
  }, FELT_MS);
  try {
    return await work;
  } finally {
    clearTimeout(felt);
    if ("busy" in key.dataset) {
      delete key.dataset.busy;
      cap.innerHTML = was;
    }
  }
}
