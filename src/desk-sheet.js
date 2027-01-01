// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// "Your desk", the sheet behind the last key of the row: the parts that are on the desk (a tap brings one in sight), what can be
// added to it, and the ready desks. A part that is on the desk without a place in the row (tucked: desks.js) is offered as a new
// one is, and only gets its place. What this device cannot hold stays in the list and says why. The music plays on through every
// change: each is a new setup, loaded the one way that is tested for no click (Rig.load).
//   add(type, { deck, tucked })   puts a part on the desk; its id, or "" where the desk cannot take it
//   leave(id)                     takes one off it: the effects unit goes back behind its key, everything else goes

import { announce } from "@chethandvg/design-system";
import { READY, READY_WORDS, deskOf } from "./desks.js";
import { addModule, addable, holdsWords, itemWords, overLimit, removable, removeWords, retouch } from "./free.js";
import { icon } from "./icons.js";
import { kindWords, moduleWords } from "./names.js";
import { PART_KINDS, SONGS, partIcon, partOf, partShort, partWords } from "./parts.js";
import { HEADS, LINES, removeModule } from "./rig.js";
import { shutAll } from "./sheet.js";
import { blocksNeeded } from "./sound.js";
import { esc, html, says, t } from "./text.js";

/** The kinds the sheet offers, in its order; the strips and the slider come with the songs. */
const OFFERED = Object.freeze([...PART_KINDS, "deck", "line", "tab"]);

export class DeskSheet {
  /**
   * @param {{ sheet: HTMLDialogElement, rig: import("./rig.js").Rig, frame: import("./frame.js").Frame, desk: HTMLElement, limits: Record<string, number>, caps: Record<string, any>, use: (setup: any) => void }} o
   *   `use` loads a ready desk (main.js: every live input closes first).
   */
  constructor({ sheet, rig, frame, desk, limits, caps, use }) {
    Object.assign(this, { sheet, rig, frame, limits, caps, use });
    this.sheet = sheet;
    this.rig = rig;
    this.frame = frame;
    this.limits = limits;
    this.caps = caps;
    this.use = use;
    this.roll = /** @type {HTMLElement} */ (sheet.querySelector(".pd-roll"));
    sheet.addEventListener("pd-opens", () => this.render());
    rig.addEventListener("change", () => sheet.open && this.render());
    sheet.addEventListener("click", (e) => this.#press(/** @type {HTMLElement} */ (e.target).closest("button")));
    desk.addEventListener("pd-add", (/** @type {any} */ e) => this.add(e.detail.type, e.detail));
    // a part's own key, in its sheet More
    desk.addEventListener("click", (e) => {
      const key = /** @type {HTMLElement} */ (e.target).closest("[data-leaves]");
      const id = key?.closest("[module]")?.getAttribute("module");
      if (id) this.leave(id);
    });
  }

  /** Whether this device can hold a desk. @param {any} setup */
  fits = (setup) => !overLimit(blocksNeeded(setup), this.limits, "decks");

  render() {
    const { rig, frame } = this;
    const tile = (/** @type {string} */ face, /** @type {string} */ name, /** @type {string} */ data, why = "", pressed = "") => `<button type="button" class="pd-cap" ${data}${pressed}${why ? ' aria-disabled="true"' : ""}><span>${face}${esc(name)}${why ? `<small>${esc(why)}</small>` : ""}</span></button>`;
    const mine = frame.parts.map((part) => tile(partIcon(part), partShort(part), `data-go="${esc(part)}"`, "", ` aria-pressed="${part === frame.part}"`)).join("");
    if (frame.fixed) return void (this.roll.innerHTML = `<div class="pd-tiles">${mine}</div>`); // visitors change no desk (visitor-mode.js)
    const setup = rig.current();
    const tucked = setup.modules.filter((/** @type {any} */ m) => m.tucked);
    const offers = addable(setup, this.limits, this.caps).filter((item) => OFFERED.includes(item.type));
    const more = [false, true].flatMap((second) => OFFERED.flatMap((type) => {
      const waits = tucked.find((/** @type {any} */ m) => m.type === type);
      if (waits && second) return [];
      if (waits) return [tile(partIcon(waits.id), moduleWords(waits.id), `data-place="${esc(waits.id)}"`)];
      // a second one of a kind comes after everything new
      return offers.filter((o) => o.type === type && (o.n >= 2) === second).map((item) => {
        const { name, why } = itemWords(item);
        return tile(HEADS.has(type) ? icon(type === "deck" ? "note" : "ear") : partIcon(item.id), type === "deck" ? t("desk.add.song", { deck: String(item.deck) }) : LINES.has(type) ? kindWords(type) : name, `data-add="${type}"${item.deck ? ` data-deck="${item.deck}"` : ""}`, why);
      });
    })).join("");
    this.roll.innerHTML = `<div class="pd-tiles">${mine}</div>${more ? `<h3>${html("desk.add")}</h3><div class="pd-tiles">${more}</div>` : ""}<h3>${html("desk.ready")}</h3><div class="pd-tiles" data-ready>${READY.map((which) => tile("", READY_WORDS[which](), `data-ready="${which}"`)).join("")}</div>`;
  }

  /** @param {HTMLElement | null} key */
  #press(key) {
    if (!key) return;
    if (key.getAttribute("aria-disabled") === "true") return announce(says(key.querySelector("span")?.firstChild?.textContent ?? "", key.querySelector("small")?.textContent ?? ""));
    const { go, add, deck, place, ready } = key.dataset;
    if (go) {
      shutAll();
      this.frame.show(go);
    } else if (place) {
      this.rig.load(retouch(this.rig.current(), place, { tucked: undefined }));
      this.#added(place);
    } else if (add) {
      const id = this.add(add, { deck });
      if (id) this.#added(id);
    } else if (ready) {
      shutAll();
      this.use(deskOf(/** @type {any} */ (ready), this.fits));
      this.frame.show(SONGS);
      announce(t("desk.ready.on", { name: READY_WORDS[/** @type {keyof typeof READY_WORDS} */ (ready)]() }));
    }
  }

  /** A part is there now: the sheet goes, and the part comes in sight. @param {string} id */
  #added(id) {
    shutAll();
    this.frame.show(partOf(id));
    announce(t("desk.added", { name: moduleWords(id) }));
  }

  /** Whether one more of a kind can come. @param {string} type */
  can(type) {
    const now = this.rig.current();
    const next = addModule(now, type, {});
    return !!next && addable(now, this.limits, this.caps).some((o) => o.type === type && !itemWords(o).why) && this.fits(next);
  }

  /** Puts a part on the desk: one that waits beside it, else a new one. Its id; "" where the desk cannot take it. @param {string} type @param {{ deck?: string, tucked?: boolean }} [how] */
  add(type, { deck, tucked } = {}) {
    const now = this.rig.current();
    const waits = now.modules.find((/** @type {any} */ m) => m.type === type && m.tucked);
    if (waits && !tucked) {
      this.rig.load(retouch(now, waits.id, { tucked: undefined }));
      return waits.id;
    }
    const next = addModule(now, type, { deck });
    const made = next?.modules.find((m) => m.type === type && !this.rig.get(m.id));
    if (!next || !made) return "";
    if (!this.fits(next)) return announce(holdsWords(/** @type {any} */ (overLimit(blocksNeeded(next), this.limits, "decks")))), "";
    this.rig.load(tucked ? retouch(next, made.id, { tucked: true }) : next);
    return made.id;
  }

  /** @param {string} id */
  leave(id) {
    const now = this.rig.current();
    const name = moduleWords(id);
    if (id === "fx:1") {
      this.rig.set(id, "engaged", false);
      this.rig.load(retouch(now, id, { tucked: true }));
    } else {
      const verdict = removable(now, id, this.limits);
      if (!verdict.ok) return void announce(removeWords(verdict, name));
      const next = removeModule(now, id);
      if (!next) return;
      /** @type {any} */ (this.rig).inputs?.close?.(id);
      shutAll();
      this.rig.load(next);
    }
    shutAll();
    announce(t("desk.left", { name }));
  }
}
