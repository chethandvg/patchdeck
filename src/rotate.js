// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Rotate key (DJ build plan section 10, the owner's note of 13 Dec 2026: "horizontal view ... on a button click", "I
// mean like changing orientations"). One press turns the desk to landscape, also where the phone's own auto-rotate is off;
// pressed again it turns back; the choice is kept on the device (device.js). Two ways, chosen by what the browser can do
// (device.js, capabilities), never by its name:
//   (a) the browser holds the screen in landscape: full screen and the Screen Orientation lock, on a touch screen (a
//       computer's own screen does not turn: device.js, orientationLock), where both exist and the window then really turns
//       wider than high (within turnWaitMs, the settings table). Leaving full screen ends the lock: the key then says the
//       desk is turned back, and it is.
//   (b) otherwise the page turns the desk itself, wherever the window is upright: the body is laid out as wide as the screen
//       is high and shown a quarter turn clockwise (app.css, data-pd-turn), and every pointer and box is read in the desk's
//       directions through the design system's turn.js. In a wide window the desk is landscape already: nothing turns, the
//       key stays pressed, and the desk turns once the window is upright again (the choice holds landscape, as the lock does).
// After a reload the choice is kept, but full screen needs a press: the page turns the desk itself until the key is pressed
// again. Turning never touches the sound and never reloads; a running drag ends where it is (turn.js); the module that was
// on screen stays on screen; the change goes through a calm cross-fade, the page fading to the ground and back in a second
// (the visuals' cross-fade, picture.js FADE), one change a second at most; with less motion it just changes. Way (a) is
// the screen's own turn, which the system shows. Not the browser's view transitions: Playwright's WebKit crashed its page
// on the second of two (the desk turned, then back), every time in four tries (21 Dec 2026), and Safari was not tried.

import { announce, boxOf, clock, setTurn, under, viewOf } from "@chethandvg/design-system";
import { keepTurn, keptTurn, offersTurn } from "./device.js";
import { FADE } from "./picture.js";
import { t } from "./text.js";

/**
 * Wires the Rotate key and stands the desk as the kept choice says. Call it before the page first waits for anything, so the
 * header has its height (and the desk its shape) from the first frame.
 * @param {{ key: any, caps: { orientationLock: boolean, touchScreen: boolean }, row: { turnWaitMs: number }, laid: () => void }} o
 *   `laid` lays the desk out for its box again (main.js, fit).
 */
export function rotateKey({ key, caps, row, laid }) {
  const root = document.documentElement;
  let chosen = keptTurn();
  /** How landscape is held while chosen: "lock" (the browser holds the screen, way a) or "page" (way b). */
  let way = "page";
  let busy = false; // a turn is under way: a press waits for its end
  /** @type {boolean | null} the last press that waited */
  let wish = null;
  let leaving = false; // the key itself ends full screen
  let aim = chosen; // what the last press asked for: a press during a turn asks for the other of that, not of what stands now
  /** The window, in the screen's own directions (not the desk's): upright or wide. */
  const upright = () => innerHeight > innerWidth;
  let wasUpright = upright();

  /** The key and the desk as they stand now; true when the page turned or unturned the desk. */
  const show = () => {
    key.hidden = !offersTurn(caps, { width: innerWidth, height: innerHeight }, chosen);
    key.pressed = chosen;
    if (!busy) aim = chosen;
    const turn = chosen && way === "page" && upright();
    if (turn === root.hasAttribute("data-pd-turn")) return false;
    root.toggleAttribute("data-pd-turn", turn);
    setTurn(turn ? document.body : null);
    return true;
  };

  /** The module in sight: the one in the middle of the screen (where the person looks), else the one that shows most of itself. */
  const inSight = () => {
    const middle = under({ clientX: innerWidth / 2, clientY: innerHeight / 2 })?.closest("#desk [module]");
    if (middle) return middle;
    const view = viewOf();
    let best = null;
    let most = 0;
    for (const m of document.querySelectorAll("#desk [module]")) {
      const b = boxOf(m);
      const seen = Math.max(0, Math.min(b.bottom, view.height) - Math.max(b.top, 0)) * Math.max(0, Math.min(b.right, view.width) - Math.max(b.left, 0));
      if (seen > most) [best, most] = [m, seen];
    }
    return best;
  };
  /** @param {Element | null} m */
  const keepInSight = (m) => m?.scrollIntoView({ block: "start", inline: "nearest" });
  // the module in sight once the page stands still after a scroll: a turn by the window (a phone turned with its own
  // auto-rotate on) is seen only once the layout has changed, so the module to keep is the one in sight before
  /** @type {Element | null} */
  let seen = null;
  let looking = 0;
  addEventListener("scroll", () => {
    clearTimeout(looking);
    looking = /** @type {any} */ (setTimeout(() => (seen = inSight()), 150));
  }, { capture: true, passive: true });

  /**
   * Applies a change of how the desk stands, keeping the module in sight: the page fades to the ground in half the
   * cross-fade's time, changes, and comes back in the other half (with less motion it just changes). The hand still works
   * what it sees meanwhile.
   * @param {() => void} apply
   */
  const change = async (apply) => {
    const m = inSight() ?? seen;
    const run = () => {
      apply();
      laid();
      keepInSight(m);
    };
    if (clock.reduced) return run();
    const half = (FADE * 1000) / 2;
    const out = document.body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: half, easing: "ease-in", fill: "forwards" });
    await out.finished.catch(() => {});
    run();
    const back = document.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: half, easing: "ease-out" });
    out.cancel();
    await back.finished.catch(() => {});
  };

  /** Way (a): full screen (asked for within the press), then the lock; true once the window is wide. A refusal is no fault. */
  const held = async () => {
    try {
      await root.requestFullscreen({ navigationUI: "hide" });
      await /** @type {any} */ (screen.orientation).lock("landscape");
      // the screen turns a moment later; a browser that says it holds landscape and stays upright is not believed
      if (await wideWithin(row.turnWaitMs)) return true;
      screen.orientation.unlock();
    } catch {
      // refused (no full screen here, or no lock): the page turns the desk itself
    }
    if (document.fullscreenElement) await leave();
    return false;
  };
  /** @param {number} ms */
  const wideWithin = (ms) => new Promise((done) => {
    if (!upright()) return done(true);
    const end = (/** @type {boolean} */ ok) => {
      clearTimeout(timer);
      removeEventListener("resize", look);
      done(ok);
    };
    const look = () => !upright() && end(true);
    const timer = setTimeout(() => end(!upright()), ms);
    addEventListener("resize", look);
  });
  const leave = async () => {
    leaving = true;
    await document.exitFullscreen().catch(() => {});
    leaving = false;
  };

  /** Turns the desk to landscape (`on`) or back. A press while a turn is under way waits for its end. @param {boolean} on */
  const turnTo = async (on) => {
    if (busy) return void (wish = on);
    busy = true;
    try {
      if (on && caps.orientationLock && upright()) {
        const m = inSight() ?? seen;
        if (await held()) {
          [chosen, way] = [true, "lock"];
          keepTurn(true);
          show();
          laid();
          keepInSight(m);
          return announce(t("turn.on.held"));
        }
      }
      if (!on && way === "lock") {
        screen.orientation.unlock();
        await leave();
      }
      way = "page";
      await change(() => {
        chosen = on;
        keepTurn(on);
        show();
      });
      announce(t(on ? "turn.on" : "turn.off"));
    } finally {
      busy = false;
      const next = wish;
      wish = null;
      if (next !== null && next !== chosen) turnTo(next);
      else key.pressed = chosen; // a press that came to nothing: the key tells the truth
    }
  };

  key.addEventListener("click", () => turnTo((aim = !aim)));
  // leaving full screen (the back gesture, Escape) ends the lock: the desk is upright again, and the key says so
  document.addEventListener("fullscreenchange", () => {
    if (way !== "lock" || document.fullscreenElement || leaving) return;
    [chosen, way] = [false, "page"];
    keepTurn(false);
    show();
    announce(t("turn.ended"));
  });
  // the window turned or changed its shape (before the page lays the desk out for it: main.js listens after this): the
  // page turns or unturns the desk for it, and a drag measured in the old directions ends where it is
  addEventListener("resize", () => {
    const now = upright();
    const turned = show();
    if (!turned && now !== wasUpright) setTurn(root.hasAttribute("data-pd-turn") ? document.body : null);
    if (now !== wasUpright) {
      const m = seen;
      requestAnimationFrame(() => keepInSight(m)); // once the page has laid the desk out for the new shape
    }
    wasUpright = now;
  });
  show();
  return { turnTo, get chosen() { return chosen; }, get way() { return way; }, get busy() { return busy || wish !== null; } };
}
