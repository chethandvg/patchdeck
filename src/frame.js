// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The frame of the page: a slim bar at the top, what a person plays in the middle, and the row of parts at the foot. What is
// played stands still: the page never scrolls, one part is in sight at a time, and what does not have to be in sight lies in a
// sheet (sheet.js). Three arrangements of the same things, from the page's own box (arrangement.js), never from a device's name:
//   upright  a phone in the hand: the bar, the part, the row
//   side     a phone held sideways, and a low window: the row stands at the left
//   wide     a computer, a large touch screen: the songs stay in sight, and the part chosen stands under them
// data-view on .pd says which; data-low, data-tiny and, sideways, data-thin, that there is less height, so that what is needed least goes first.
// Each module of the desk has one element, which stands where its part is (place): in its section, a song's strip in its deck's
// sheet More, the master in the sheet of the volume. A module's element is made once and moved only when it has to.
//   show(part)     brings a part in sight
//   toast(text)    one line over the part for a few seconds: what happened elsewhere, or why something did not
//   hint           one line of help at a time, gone for good once done (did)
//   badges         who plays what, beside you (event/): a letter on the part's key
// Where the text is set very large, or the window is smaller than any phone's, a part may scroll after all (app.css): a key out of
// reach would be worse.

import { announce, viewOf } from "@chethandvg/design-system";
import { arrangement } from "./arrangement.js";
import { KINDS } from "./free.js";
import { icon } from "./icons.js";
import { SONGS, partIcon, partOf, partShort, partWords, partsOf } from "./parts.js";
import { HEADS, STRIP_KINDS } from "./rig.js";
import { esc, html, t } from "./text.js";

/** How long a line over the part stays (ms). */
const TOAST_MS = 6000;

/**
 * The keys of the row: every part where they fit, else the first ones with the part in sight among them; the last key opens the desk.
 * @param {string[]} parts @param {string} shown @param {number} keys @returns {{ few: string[], more: boolean }}
 */
export function rowOf(parts, shown, keys) {
  if (parts.length < keys) return { few: parts, more: false };
  const few = parts.slice(0, keys - 1);
  if (!few.includes(shown) && parts.includes(shown)) few[few.length - 1] = shown;
  return { few, more: true };
}

/** @typedef {{ id: string, when: (part: string) => boolean, text: import("./text.js").TextKey }} Hint */
/** What a newcomer is told, one at a time, in this order. @type {readonly Hint[]} */
const HINTS = Object.freeze([
  { id: "slide", when: (part) => part === SONGS, text: "hint.slide" },
  { id: "part", when: (part) => part === SONGS, text: "hint.part" },
  { id: "hit", when: (part) => part === "pads", text: "hint.hit" },
  { id: "together", when: () => true, text: "hint.together" },
]);

export class Frame extends EventTarget {
  /** The part in sight; on a wide page the one under the songs is `beside`. */
  part = SONGS;
  beside = "";
  /** @type {import("./arrangement.js").View} */
  view = "upright";
  keys = 4;
  /** @type {Map<string, { letter: string, name: string, id: string }[]>} who else plays each part */
  badges = new Map();
  /** @type {Set<string>} the hints that are done */
  done = new Set();
  /** The parts that may be shown, where a page has only some of the desk (a friend's: event/guest.js); null: all. @type {string[] | null} */
  only = null;
  /** What stands in the row instead of the parts (markup); "": the parts. */
  instead = "";
  /** The desk is not this person's to change: the row has no Add. */
  fixed = false;
  /** One line that stands in place of the hints. */
  help = "";
  #toasting = 0;
  /** Where the lines stand while no sheet is open. @type {HTMLElement | null} */
  #home = null;
  #row = "";

  /**
   * @param {{ app: HTMLElement, desk: any, rig: import("./rig.js").Rig, row: HTMLElement, hint: HTMLElement, where: HTMLElement, toasts: HTMLElement, volume: HTMLElement }} parts
   *   `volume`: where the master stands.
   */
  constructor({ app, desk, rig, row, hint, where, toasts, volume }) {
    super();
    Object.assign(this, { app, desk, rig, rowEl: row, hintEl: hint, where, toasts, volume });
    this.app = app;
    this.desk = desk;
    this.rig = rig;
    this.rowEl = row;
    this.hintEl = hint;
    this.where = where;
    this.toasts = toasts;
    this.volume = volume;
    row.addEventListener("click", (e) => {
      const key = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-part]"));
      if (key) this.show(String(key.dataset.part));
    });
    addEventListener("resize", () => this.fit());
  }

  /** The parts of the desk. */
  get parts() {
    return this.only ?? partsOf(/** @type {any} */ (this.rig.setup ?? { modules: [] }));
  }
  /** The modules that stand on the page. */
  get specs() {
    const all = /** @type {import("./rig.js").Spec[]} */ (this.rig.setup?.modules ?? []);
    const { only } = this;
    return only ? all.filter((s) => only.includes(partOf(s.id))) : all;
  }

  /** The section of a part, made where there is none yet. @param {string} part @returns {HTMLElement} */
  section(part) {
    const there = /** @type {HTMLElement | null} */ (this.desk.querySelector(`:scope > [data-part="${CSS.escape(part)}"]`));
    if (there) return there;
    const made = document.createElement("section");
    made.className = "pd-part";
    made.dataset.part = part;
    made.setAttribute("aria-label", partWords(part));
    made.hidden = true;
    this.desk.append(made);
    return made;
  }

  /** Where a module's element stands. @param {import("./rig.js").Spec} spec @returns {Element} */
  homeOf(spec) {
    if (spec.type === "master") return this.volume;
    if (STRIP_KINDS.includes(spec.type)) return this.desk.querySelector(`[data-song="${spec.deck}"] .pd-strip`) ?? this.section(SONGS);
    return this.section(partOf(spec.id));
  }

  /** Every module of the desk has its element in its place, and a part that is gone leaves with its section. */
  place() {
    const { specs } = this;
    // a song first: its strip stands in it
    for (const spec of [...specs].sort((a, b) => Number(HEADS.has(b.type)) - Number(HEADS.has(a.type)))) {
      const kind = KINDS[spec.type];
      if (!kind) continue;
      const home = this.homeOf(spec);
      const at = `[module="${CSS.escape(spec.id)}"]`;
      if (home.querySelector(at)) continue;
      const el = this.desk.querySelector(at) ?? document.createElement(kind.tag);
      el.setAttribute("module", spec.id);
      if (HEADS.has(spec.type)) /** @type {HTMLElement} */ (el).dataset.song = String(spec.deck);
      home.append(el);
    }
    const ids = new Set(specs.map((s) => s.id));
    for (const el of this.desk.querySelectorAll("[module]")) if (!ids.has(String(el.getAttribute("module")))) el.remove();
    const parts = new Set(specs.map((s) => partOf(s.id)).concat(this.only ? [] : SONGS));
    for (const section of this.desk.querySelectorAll(":scope > [data-part]")) if (!parts.has(/** @type {HTMLElement} */ (section).dataset.part ?? "")) section.remove();
    if (parts.has(SONGS)) this.section(SONGS).dataset.songs = String(specs.filter((s) => HEADS.has(s.type)).length);
    if (!this.parts.includes(this.part)) this.part = this.parts[0] ?? SONGS;
    if (!this.parts.includes(this.beside)) this.beside = "";
    this.fit();
  }

  /** Brings a part in sight. @param {string} part */
  show(part) {
    if (!this.parts.includes(part)) return;
    if (part !== SONGS) {
      this.beside = part;
      this.did("part");
    }
    this.part = part;
    this.#draw();
    this.dispatchEvent(new CustomEvent("show", { detail: { part } }));
  }

  /** Lays the page out for its box. */
  fit() {
    const { room, height } = viewOf();
    const { view, low, keys, thin = false } = arrangement(room, height);
    this.view = view;
    this.keys = keys;
    this.app.dataset.view = view;
    this.app.toggleAttribute("data-low", low > 0);
    this.app.toggleAttribute("data-tiny", low > 1);
    this.app.toggleAttribute("data-thin", thin);
    this.#draw();
  }

  /** The parts in sight: one, or on a wide page the songs and one more. */
  get shown() {
    if (this.view !== "wide" || !this.parts.includes(SONGS)) return [this.part];
    const beside = this.beside || this.parts.find((p) => p !== SONGS) || "";
    return beside ? [SONGS, beside] : [SONGS];
  }

  #draw() {
    const { shown } = this;
    for (const el of this.desk.querySelectorAll(":scope > [data-part]")) /** @type {HTMLElement} */ (el).hidden = !shown.includes(String(/** @type {HTMLElement} */ (el).dataset.part));
    this.app.toggleAttribute("data-alone", shown.length === 1);
    for (const deck of this.desk.querySelectorAll("dj-deck")) deck.roomy?.(this.view === "wide");
    const marked = this.view === "wide" ? shown.at(-1) ?? SONGS : this.part;
    const { few, more } = rowOf(this.view === "wide" ? this.parts.filter((p) => p !== SONGS) : this.parts, marked, this.keys);
    const where = !this.only && (this.view === "wide" || this.part === SONGS) ? t("app.title") : partWords(this.part);
    if (this.where.textContent !== where) this.where.textContent = where;
    const badge = (/** @type {string} */ part) => (this.badges.get(part) ?? []).map((who) => `<em class="pd-who" data-who="${esc(who.id)}" aria-label="${esc(who.name)}">${esc(who.letter)}</em>`).join("");
    const hidden = more ? this.parts.filter((p) => !few.includes(p)) : [];
    const row = this.instead || few.map((part) => `<button type="button" class="pd-cap" data-part="${esc(part)}" aria-pressed="${part === marked}"><span>${partIcon(part)}${esc(partShort(part))}</span>${badge(part)}</button>`).join("") + (this.fixed && !more ? "" : `<button type="button" class="pd-cap" id="add" data-opens="sheet-desk"><span>${icon("plus")}${more ? html("frame.all", { number: this.parts.length }) : html("frame.add")}</span>${hidden.map(badge).join("")}</button>`);
    if (row !== this.#row) {
      const had = /** @type {HTMLElement | null} */ (document.activeElement)?.closest?.("#dock [data-part], #dock #add");
      const at = had && (/** @type {HTMLElement} */ (had).dataset.part ?? "");
      this.#row = row;
      this.rowEl.innerHTML = row;
      if (had) /** @type {HTMLElement | null} */ (this.rowEl.querySelector(at ? `[data-part="${CSS.escape(at)}"]` : "#add"))?.focus(); // the row was written again under the hand
    }
    this.#help();
    this.desk.lay?.();
  }

  // --- help, one line at a time ---------------------------------------------------------------------------------
  #help() {
    const hint = HINTS.find((h) => !this.done.has(h.id) && h.when(this.part));
    const text = this.help || (hint ? t(hint.text) : "");
    if (this.hintEl.textContent !== text) this.hintEl.textContent = text;
  }
  /** What a hint asked for has been done. @param {string} id */
  did(id) {
    if (this.done.has(id)) return;
    this.done.add(id);
    this.#help();
    this.dispatchEvent(new CustomEvent("did", { detail: { done: [...this.done] } }));
  }

  // --- a line over the part -------------------------------------------------------------------------------------------
  /**
   * @param {string} text @param {{ key?: string, act?: () => void, letter?: string, stays?: boolean }} [more]
   *   `key`, `act`: a key in the line and what it does; `letter`: whom it is about; `stays`: until it is pressed or the next comes.
   * @returns {HTMLElement} the line, for whoever takes it away sooner
   */
  toast(text, { key = "", act = () => {}, letter = "", stays = false } = {}) {
    clearTimeout(this.#toasting);
    const line = document.createElement("div");
    line.className = "pd-toast";
    line.innerHTML = `${letter && `<em class="pd-who">${esc(letter)}</em>`}<span></span>${key && '<button type="button" name="act"></button>'}`;
    /** @type {HTMLElement} */ (line.querySelector("span")).textContent = text;
    const button = line.querySelector("button");
    if (button) {
      button.textContent = key;
      button.addEventListener("click", () => {
        line.remove();
        act();
      });
    }
    this.toasts.replaceChildren(line);
    // over an open sheet it stands in the sheet: everything beside that is out of sight and out of reach
    const sheet = [...document.querySelectorAll("dialog.pd-sheet[open]")].at(-1);
    if (sheet && !sheet.contains(this.toasts)) {
      const home = /** @type {HTMLElement} */ (this.#home ??= this.toasts.parentElement);
      sheet.append(this.toasts);
      sheet.addEventListener("close", () => home.append(this.toasts), { once: true });
    }
    announce(text);
    if (!stays) this.#toasting = /** @type {any} */ (setTimeout(() => line.remove(), TOAST_MS));
    return line;
  }
}
