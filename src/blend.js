// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Blend for me: the desk goes over to the other song by itself, as a hand would. The song that waits starts (on the beat of the
// one that plays, where both have a beat grid), with its bass off; the slider goes over in BARS bars; half way the bass changes
// hands; at the end the song that was is stopped, and both keys Bass stand as they stood. A hand on the slider, or a second press,
// ends it where it is. Time is the page's clock, not its frames: a page put away for a moment goes on.

import { announce } from "@chethandvg/design-system";
import { deskBpmOf } from "./kinds.js";
import { sideOf } from "./free.js";
import { sayLine } from "./line.js";
import { HEADS, sounding } from "./rig.js";
import { t } from "./text.js";

/** How many bars it takes. */
export const BARS = 8;
/** How often the slider moves (ms). */
const TICK_MS = 40;

export class Blend extends EventTarget {
  #timer = 0;
  #ends = () => {};

  /** @param {import("./rig.js").Rig} rig @param {{ now?: () => number, every?: (fn: () => void, ms: number) => any, stop?: (timer: any) => void }} [clock] another clock, for the tests */
  constructor(rig, { now = () => performance.now(), every = (fn, ms) => setInterval(fn, ms), stop = (timer) => clearInterval(timer) } = {}) {
    super();
    this.rig = rig;
    this.clock = { now, every, stop };
    /** Where the slider was last put by this: a place that differs is a hand's. */
    this.at = NaN;
    rig.addEventListener("set", (/** @type {any} */ e) => {
      const { id, control, value } = e.detail;
      if (this.running && id === "cross" && control === "value" && value !== this.at) this.end();
    });
    rig.addEventListener("change", (/** @type {any} */ e) => e.detail.what === "load" && this.running && !rig.get("cross") && this.end());
  }

  get running() {
    return this.#timer !== 0;
  }

  /** The song heard (or else there) on a side. @param {"left" | "right"} side @returns {any} */
  #song(side) {
    const on = [...this.rig.modules.values()].filter((m) => HEADS.has(m.type) && sideOf(String(m.spec.deck)) === side && (m.type !== "deck" || m.deck.track.loaded));
    return on.find((m) => sounding(m)) ?? on[0] ?? null;
  }

  press() {
    if (this.running) return this.end();
    this.start();
  }

  start() {
    const { rig } = this;
    const cross = rig.get("cross");
    if (!cross) return;
    const from = cross.controls.value;
    const to = from < 0.5 ? 1 : 0;
    const next = this.#song(to ? "right" : "left");
    const last = this.#song(to ? "left" : "right");
    if (!next) return sayLine(t("blend.nosong"));
    const bass = (/** @type {any} */ m, /** @type {boolean} */ on) => m && rig.get(`eq:${m.spec.deck}`) && rig.set(`eq:${m.spec.deck}`, "cutLow", !on);
    const was = [last, next].map((m) => m && !rig.get(`eq:${m.spec.deck}`)?.controls.cutLow);
    const both = !!last && sounding(last);
    if (next.type === "deck" && !next.deck.playing) {
      if (both) next.sync?.(true)?.catch?.(() => {});
      next.play(true);
    }
    if (both) bass(next, false);
    const begun = this.clock.now();
    const lasts = (BARS * 4 * 60000) / (deskBpmOf(rig) || 120);
    let swapped = !both;
    this.#ends = () => {
      if (both) [last, next].forEach((m, i) => bass(m, !!was[i]));
    };
    this.at = from;
    this.#timer = this.clock.every(() => {
      const k = Math.min(1, (this.clock.now() - begun) / lasts);
      if (!swapped && k >= 0.5) {
        swapped = true;
        bass(last, false);
        bass(next, !!was[1]);
      }
      this.at = from + (to - from) * k;
      rig.set("cross", "value", this.at);
      if (k < 1) return;
      if (last?.type === "deck" && last.deck.playing) last.play(false);
      this.end(true);
    }, TICK_MS);
    announce(t("blend.on", { deck: String(next.spec.deck) }));
    this.dispatchEvent(new Event("change"));
  }

  /** Ends it where it is. @param {boolean} [done] it went all the way */
  end(done = false) {
    if (!this.running) return;
    this.clock.stop(this.#timer);
    this.#timer = 0;
    this.#ends();
    this.#ends = () => {};
    if (!done) announce(t("blend.off"));
    this.dispatchEvent(new Event("change"));
  }
}
