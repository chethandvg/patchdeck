// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A finger that plays is no finger that scrolls. The page itself never scrolls (frame.css), yet a browser still takes a quick
// move for a throw, and then the next tap, within about half a second, only ends that throw and presses nothing (measured in
// Chromium, 1 Jan 2027: after a quick flick of any control, and of the bare page). So a finger that moves where nothing scrolls, or
// along a control that it holds in a list, is the page's alone. Two fingers stay the browser's: they enlarge the page.

/** What scrolls under a finger at `el`, if anything does. @param {Element | null} el */
function rolls(el) {
  for (let at = el; at && at !== document.body; at = at.parentElement) if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return true;
  return false;
}

/** @param {HTMLElement} app */
export function ownMoves(app) {
  let [x, y] = [0, 0];
  let list = false;
  app.addEventListener(
    "touchstart",
    (e) => {
      [x, y] = [e.touches[0].clientX, e.touches[0].clientY];
      list = rolls(/** @type {Element} */ (e.target));
    },
    { passive: true },
  );
  app.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length > 1 || !e.cancelable) return;
      if (list) {
        // in a list up and down is the list's, and across is the control's
        const [dx, dy] = [Math.abs(e.touches[0].clientX - x), Math.abs(e.touches[0].clientY - y)];
        const across = document.documentElement.hasAttribute("data-pd-turn") ? dy > dx : dx > dy;
        if (!across || !(/** @type {Element} */ (e.target).closest("[data-held]"))) return;
      }
      e.preventDefault();
    },
    { passive: false },
  );
}
