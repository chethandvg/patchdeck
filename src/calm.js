// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every large change on the screen (the desk turned: rotate.js; what a guest may play: event/guest.js; a lesson's
// practice desk coming and going: lessons/index.js) goes through one calm cross-fade: what changes fades to the ground, is changed there, and comes back, in the visuals' cross-fade time (picture.js,
// FADE), and the next one waits for it, so one change a second at most. With less motion it just changes, as on a page nobody sees: a hidden page draws no
// frames, and the change would wait for one.

import { clock } from "@chethandvg/design-system";
import { FADE } from "./picture.js";

/** The change of each element that is on its way, or the last of those that wait. @type {WeakMap<HTMLElement, Promise<void>>} */
const last = new WeakMap();

/** Applies a change of `el` behind the cross-fade, once the one before it is back in full; resolves once it is back in full itself. @param {HTMLElement} el @param {() => void} apply */
export function calmly(el, apply) {
  const mine = last.get(el)?.then(() => fade(el, apply)) ?? fade(el, apply);
  const over = mine.catch(() => {}).then(() => void (last.get(el) === over && last.delete(el)));
  last.set(el, over);
  return mine;
}

/** @param {HTMLElement} el @param {() => void} apply */
async function fade(el, apply) {
  if (clock.reduced || document.hidden) return apply();
  const half = (FADE * 1000) / 2;
  const out = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: half, easing: "ease-in", fill: "forwards" });
  await out.finished.catch(() => {});
  apply();
  const back = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: half, easing: "ease-out" });
  out.cancel();
  await back.finished.catch(() => {});
}
