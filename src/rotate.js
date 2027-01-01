// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The key that turns the page sideways, for a phone whose own turning is locked. A phone held sideways whose screen turns by
// itself needs no key: the page takes its sideways arrangement (frame.js). One press turns the page at once, and one turns it
// back; the key stands at the top in both positions, and the choice is kept on the device (device.js).
// The page turns itself wherever the window is upright: the body is laid out as wide as the screen is high and shown a quarter
// turn clockwise (app.css, data-pd-turn), and every pointer and box is read in the page's directions through the design
// system's turn.js. In a wide window it stands sideways already: nothing turns, and the page turns once the window is upright
// again. The browser is never asked for its full screen or to hold the screen: where it does not answer, the key was lit and
// nothing turned (seen on 1 Jan 2027), and where it answers, a press took up to a second.
// Turning never touches the sound and never loads the page again; a drag that runs ends where it is (turn.js).

import { announce, setTurn } from "@chethandvg/design-system";
import { keepTurn, keptTurn, offersTurn } from "./device.js";
import { t } from "./text.js";

/**
 * @param {{ key: HTMLElement, caps: { touchScreen: boolean }, laid: () => void }} o `laid` lays the page out for its box again (frame.js, fit).
 */
export function turnKey({ key, caps, laid }) {
  const root = document.documentElement;
  const upright = () => innerHeight > innerWidth;
  let chosen = keptTurn();
  let wasUpright = upright();

  /** The key and the page as they stand now; true when the page turned or turned back. */
  const show = () => {
    key.hidden = !offersTurn(caps, { width: innerWidth, height: innerHeight }, chosen);
    key.setAttribute("aria-pressed", String(chosen));
    const turn = chosen && upright();
    if (turn === root.hasAttribute("data-pd-turn")) return false;
    root.toggleAttribute("data-pd-turn", turn);
    setTurn(turn ? document.body : null);
    return true;
  };
  /** @param {boolean} on */
  const turnTo = (on) => {
    if (on === chosen) return;
    chosen = on;
    keepTurn(on);
    show();
    laid();
    announce(t(on ? "turn.on" : "turn.off"));
  };
  key.addEventListener("click", () => turnTo(!chosen));
  // the window turned or changed its shape: the page turns or turns back for it, and a drag measured in the old directions ends
  addEventListener("resize", () => {
    const now = upright();
    if (show()) laid(); // the frame has laid itself out for the old direction already
    else if (now !== wasUpright) setTurn(root.hasAttribute("data-pd-turn") ? document.body : null);
    wasUpright = now;
  });
  show();
  return { turnTo, get chosen() { return chosen; } };
}
