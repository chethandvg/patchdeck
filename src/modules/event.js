// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Event module of the free desk (DESIGN.md section 8, second batch; section 9, "Several devices together").
//   <dj-event module="event">  before an event runs: the event's name and the host's (kept on this device), Start event, Without
//                              internet, and beside them what the servers of others learn. While one runs it holds the host's
//                              screen (event/screen.js), which is loaded only then
//   <pd-event>                 in the header while the module is on the desk or an event runs: how many are in and how many
//                              wait, Take everything back, and Guests, which goes to the module or, where it is not on the desk
//                              or is off, opens the host's screen in a panel there
// The event itself is the page's (event/event.js, rig.event), so nothing of it hangs on these elements.

import { DjModule } from "@chethandvg/design-system";
import { keepEvent, keptEvent } from "../device.js";
import { LEARNS, MOST_EVENT, MOST_NAME } from "../link/words.js";
import { att, html, joined, t } from "../text.js";
import "./event.css";

class DjEvent extends DjModule {
  static label = t("event.name");
  static caption = t("event.caption");
  static ports = "";

  /** The page's event (main.js gives the rig one). @returns {import("../event/event.js").PageEvent | null} */
  get event() {
    return /** @type {any} */ (this.rig)?.event ?? null;
  }

  build() {
    return `<div class="ev">
      <div class="ev-form" name="form">
        <div class="ev-do">
          <div class="ev-names">
            <label class="pd-lib-field"><span>${html("event.title")}</span><input name="title" type="text" maxlength="${MOST_EVENT}" autocomplete="off" spellcheck="false"></label>
            <label class="pd-lib-field"><span>${html("event.host")}</span><input name="host" type="text" maxlength="${MOST_NAME}" autocomplete="nickname" spellcheck="false"></label>
          </div>
          <div class="ev-keys"><dj-button name="start" ${att("label", "event.start")} size="l"></dj-button><dj-button name="codes" ${att("label", "event.start.codes")} ${att("aria", "event.start.codes.how")} size="l"></dj-button></div>
          <p class="ev-say" name="say" role="status"></p>
        </div>
        <div class="ev-note"><p class="ev-learns">${html("event.learns")}</p><p class="ev-learns">${LEARNS.relays}</p><p class="ev-learns">${LEARNS.stun}</p><p class="ev-learns">${LEARNS.host}</p><p class="ev-learns">${html("event.learns.codes")}</p></div>
      </div>
      <p class="ev-say" name="away"></p>
      <div name="spot"></div>${this.caption}
    </div>`;
  }

  wire(p) {
    const kept = keptEvent();
    p.title.value = String(kept.event ?? "");
    p.host.value = String(kept.name ?? "");
    for (const field of [p.title, p.host]) field.addEventListener("change", () => this.#names());
    this.#shown = "";
    this.#heard = this.event;
    this.#heard?.addEventListener("change", this);
    if (this.event) {
      this.event.spots.module = p.spot;
      this.event.place();
    }
    return [[p.form, p.spot]];
  }

  unwire() {
    this.#heard?.removeEventListener("change", this);
    this.#heard = null;
  }

  /** @type {any} */
  #heard = null;

  /** The event changed: only what this shows of it. */
  handleEvent(/** @type {Event} */ e) {
    if (e?.target === this.#heard && this.#heard) this.draw();
    else super.handleEvent();
  }

  /** The names in the fields, kept for the next event. */
  #names() {
    const { title, host } = this.parts;
    const names = { event: title.value.trim() || t("event.title.none"), name: host.value.trim() || t("event.host.none") };
    keepEvent({ event: title.value.trim(), name: host.value.trim() });
    return names;
  }

  /** @param {string} name */
  async press(name) {
    const { event } = this;
    if (!event || (name !== "start" && name !== "codes")) return;
    await event.start({ ...this.#names(), relays: name === "start" });
    if (event.on) event.screen.start(); // the key that was pressed has gone with the form
  }

  draw() {
    const { event, parts: p } = this;
    if (!event || !p.form) return;
    const { state } = event;
    const here = p.spot.contains(event.screen);
    const now = JSON.stringify([state, event.why, here]);
    if (now === this.#shown) return;
    this.#shown = now;
    this.toggleAttribute("data-runs", event.on);
    p.form.hidden = event.on;
    p.form.toggleAttribute("inert", state === "starting");
    p.say.textContent = state === "starting" ? t("event.starting") : event.why;
    p.away.textContent = event.on && !here ? t("event.elsewhere") : "";
  }
  #shown = "";
}

/** The header's sign of the event. */
class PdEvent extends HTMLElement {
  /** @param {{ rig: import("../rig.js").Rig, event: import("../event/event.js").PageEvent, desk: HTMLElement }} parts */
  mount({ rig, event, desk }) {
    this.setAttribute("role", "group");
    this.setAttribute("aria-label", t("event.name"));
    this.innerHTML = `<p class="pd-in"><span></span></p><button type="button" class="pd-key" data-act="back" ${att("aria-label", "event.back.how")}>${html("event.back")}</button><button type="button" class="pd-key" data-act="guests" aria-expanded="false" ${att("aria-label", "event.guests.how")}>${html("event.guests")}</button><div class="pd-set pd-ev-panel" hidden></div>`;
    const [row, , guests, panel] = /** @type {HTMLElement[]} */ ([...this.children]);
    const words = /** @type {HTMLElement} */ (row.firstElementChild);
    event.spots.panel = panel;
    const inPanel = () => !!event.screen && event.screen.parentElement === panel;
    /** The panel opens and closes; it is only there while the screen stands in it. @param {boolean} open */
    const show = (open) => {
      panel.hidden = !(open && inPanel());
      guests.setAttribute("aria-expanded", String(!panel.hidden));
    };
    const look = () => {
      this.hidden = !event.on && !rig.get("event");
      this.toggleAttribute("data-runs", event.on);
      row.toggleAttribute("data-open", event.on);
      if (!panel.hidden) show(true);
      const { inside, waiting } = event.counts;
      const said = event.on ? joined([t("event.sign.in", { n: inside }), waiting > 0 && t("event.sign.wait", { n: waiting })], "event.facts") : t("event.sign.off");
      if (words.textContent !== said) words.textContent = said;
    };
    event.addEventListener("change", look);
    rig.addEventListener("change", look);
    this.addEventListener("click", (e) => {
      const act = /** @type {HTMLElement} */ (e.target).closest("button")?.dataset.act;
      if (act === "back") event.takeAllBack();
      if (act !== "guests") return;
      if (inPanel()) show(!!panel.hidden);
      else desk.querySelector("dj-event")?.scrollIntoView({ block: "start" });
      if (inPanel() ? !panel.hidden : true) event.screen?.start();
    });
    this.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || panel.hidden) return;
      show(false);
      guests.focus();
    });
    look();
  }
}

for (const [name, element] of /** @type {const} */ ([["dj-event", DjEvent], ["pd-event", PdEvent]])) {
  if (!customElements.get(name)) customElements.define(name, element);
}
