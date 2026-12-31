// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guests' hands on the host's desk: a module a guest has says whose it is, on a tab on its upper edge (modules/event.css),
// and the tab's lamp answers each thing their hand does there. The module itself shows what was done as it does for the host's
// own hand (a pad lights, a slider moves). A co-host has every module and says so on none; one shows their name while they
// work it and a moment after, also on a module somebody else has: the lamp always answers to the name beside it.
//   showHands({ event, desk })   from now on; returns what ends it
// The mark stands in attributes and one property of the module's element, so it outlives every time the module is built again.

import { list, t } from "../text.js";

/** How long the lamp stays full after the last thing a hand did (ms): with its fall it changes at most twice a second. */
const HAND_MS = 500;
/** How long a co-host's name stays on a module after the last thing they did there (ms). */
const VISIT_MS = 3000;

/** @param {Element} el @param {string} said Whose it is, in words; "" for nobody's. @param {string} tab The same on the tab, which is narrow: the names. */
function mark(el, said, tab = "") {
  if ((el.getAttribute("aria-description") ?? "") === said) return;
  el.toggleAttribute("data-pd-guest", !!said);
  if (said) el.setAttribute("aria-description", said);
  else el.removeAttribute("aria-description");
  // a CSS string: the quotation marks and backslashes a name may hold are escaped as JSON escapes them (a name has no line ends)
  /** @type {HTMLElement} */ (el).style.setProperty("--pd-guest", said ? JSON.stringify(tab) : "");
}

/** @param {{ event: import("./event.js").PageEvent, desk: ParentNode }} o */
export function showHands({ event, desk }) {
  const listeners = new AbortController();
  const { signal } = listeners;
  const host = /** @type {import("../link/host.js").Host} */ (event.host);
  /** @type {Map<string, any>} */
  const lamps = new Map();
  /** @type {Map<string, { name: string, timer: any }>} the co-hosts seen at a module, by the module's id */
  const visits = new Map();
  const elementOf = (/** @type {string} */ id) => desk.querySelector(`[module="${CSS.escape(id)}"]`);

  const show = () => {
    const held = event.holders();
    for (const el of desk.querySelectorAll("[module]")) {
      const id = /** @type {string} */ (el.getAttribute("module"));
      const who = held.get(id) ?? [];
      const visit = visits.get(id);
      const names = list(visit ? [visit.name] : who.map((g) => g.name));
      const muted = !visit && who.length > 0 && who.every((g) => g.muted);
      mark(el, names && t(muted ? "event.holds.muted" : "event.holds", { names }), muted ? t("event.tab.muted", { names }) : names);
    }
  };

  const hand = (/** @type {{ id: string, module: string }} */ { id, module }) => {
    const el = elementOf(module);
    if (!el) return;
    clearTimeout(visits.get(module)?.timer);
    if (event.holders().get(module)?.some((g) => g.id === id)) {
      if (visits.delete(module)) show();
    } else {
      visits.set(module, { name: host.guests.find((g) => g.id === id)?.name ?? "", timer: setTimeout(() => (visits.delete(module), show()), VISIT_MS) });
      show();
    }
    el.setAttribute("data-pd-hand", "");
    clearTimeout(lamps.get(module));
    lamps.set(module, setTimeout(() => el.removeAttribute("data-pd-hand"), HAND_MS));
  };

  event.addEventListener("change", show, { signal });
  event.rig.addEventListener("change", show, { signal });
  host.addEventListener("played", (e) => hand(/** @type {CustomEvent} */ (e).detail), { signal });
  show();
  return () => {
    listeners.abort();
    for (const timer of [...lamps.values(), ...[...visits.values()].map((v) => v.timer)]) clearTimeout(timer);
    for (const el of desk.querySelectorAll("[module]")) {
      el.removeAttribute("data-pd-hand");
      mark(el, "");
    }
  };
}
