// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The visitor mode on the page (docs/playing.md, "Visitor mode"; its rules: visitors.js): the desk in use over the whole screen for a
// museum, a class or a shop window, with only the parts its owner allows.
// - A dialog from Settings asks for them, for the minutes after which the desk goes back to its start, and whether visitors may
//   join with their phones, and says how the mode is left before it begins: Staff held for three seconds and a code the app made,
//   or a key combination.
// - As it begins, what reaches the device ends: live inputs close, a pad's take is thrown away (visitors.js, readyFor), and none begins
//   while it is on. What visitors change of a song (its marks) stays on the deck and is kept nowhere (Rig.visitors).
// - While it is on, the frame (frame.js) has the allowed parts alone, and in its bar the name of the app, the keys that are allowed,
//   Join with your phone, and Staff stand in place of the menu and Play together. What is not allowed is out of reach of the keys, of
//   a controller, of the computer's keyboard as instrument, of the pads in Marks and Repeats, and of the songs (Rig.may). The keys of
//   the allowed parts that reach the device (a file or a take of one's own, a second screen, the headphones) are gone too
//   (visitor-mode.css). The browser's Back stays on the page (visitors.js, holdPage).
// - The first hand starts the sound and the whole screen where they are not there (a browser gives both only from a press); with no
//   hand for the time stated the desk goes back through the page's calm cross-fade (visitors.js, backTo).
// - It is kept on the device: a page loaded again stands in it still, with the desk's start as it was, its songs loaded again.
//   Before the page is first drawn index.html reads the same place, so the owner's keys never show.

import { announce, named } from "@chethandvg/design-system";
import { calmly } from "./calm.js";
import { keepVisitors, wholeScreen } from "./device.js";
import { LEARNS } from "./link/words.js";
import { holdKey } from "./modules/hold.js";
import { moduleWords, typeOf } from "./names.js";
import { PLAYED_KINDS, partOf, partWords } from "./parts.js";
import { qrOf } from "./qr.js";
import { paintCode } from "./qr-view.js";
import { DIGITS, FIRST_MINUTES, HOLD_MS, INVITE_MS, Idle, Lock, MINUTES, Usher, backTo, holdPage, leadsOut, newCode, offered, openInputs, readyFor, settle } from "./visitors.js";
import { sheetOf } from "./sheet.js";
import { att, esc, html, joined, list, t } from "./text.js";
import "./visitor-mode.css";

/**
 * @typedef {object} Deps What the page gives (main.js).
 * @property {import("./rig.js").Rig} rig
 * @property {import("./frame.js").Frame} frame
 * @property {any} control The hardware controller's glue (control.js).
 * @property {any} list The Library (track-list.js).
 * @property {any} event The page's event (event/event.js).
 * @property {any} recorder
 * @property {ReturnType<typeof import("./device.js").capabilities>} caps
 * @property {boolean} sound This page can play (not the demo desk).
 * @property {() => unknown} wake Inside a press: the sound starts, or comes back.
 * @property {() => boolean} sounds Whether the sound is on.
 * @property {() => void} stands The mode is on or off (Rig.visitors): the screen stays awake, what is open over the desk closes.
 * @property {(setup: any) => void} put Puts a setup on the desk with its power and controls (a page loaded again).
 * @property {(deck: string, track: string) => void} load Loads a track of the Library onto a deck, also onto one visitors may not work.
 * @property {any} motion The page's own key Pause motion.
 * @property {(text: string) => void} tell The page's status line.
 */
/** @typedef {{ minutes: number, modules: string[], keys: string[], phones: boolean, code: string, start: import("./visitors.js").Start }} Kept What the mode was begun with, kept on the device. */

/** The keys beside the desk an owner may allow. */
const KEYS = /** @type {const} */ ([["library", "visitors.key.library"], ["motion", "visitors.key.motion"]]);
/** The code's dialog closes by itself after this long with no hand on it (ms). */
const CODE_MS = 20000;
/** How long a track may take to come back onto its deck (ms). */
const LOAD_MS = 60000;
const root = document.documentElement;
const mmss = (/** @type {number} */ minutes) => t("visitors.minutes", { n: minutes });

export class VisitorMode {
  /** What the mode was begun with; null while it is off. @type {Kept | null} */
  kept = null;
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {Idle | null} */
  idle = null;
  /** @type {Lock | null} */
  lock = null;
  /** @type {Usher | null} */
  usher = null;
  /** @type {HTMLElement | null} */
  #bar = null;
  /** @type {HTMLElement | null} what stands beside the frame: the sheet with the code, and the dialog of the way out */
  #more = null;
  /** @type {HTMLElement | null} */
  #from = null;
  #off = new AbortController();
  #timer = 0;
  #code = newCode();
  #typed = "";
  #typedAt = 0;
  #begins = false; // Begin was pressed, and the desk is on its way behind the cross-fade
  #busy = false; // the desk is on its way back to its start: what moves then is no hand
  #filled = true; // every deck has the start's track, or it was asked for
  #ours = false; // the mode began the event
  #link = "";
  /** How the owner had the Library's list. */
  #view = {};
  /** Pause motion as it stood. */
  #was = false;

  /** @param {Deps} deps */
  constructor(deps) {
    this.deps = deps;
    this.ask = document.createElement("dialog");
    this.ask.className = "pd-sh-dialog pd-vm-ask";
    this.ask.setAttribute("aria-labelledby", "pd-vm-title");
    this.ask.addEventListener("click", (e) => this.#press(/** @type {HTMLElement} */ (e.target).closest("button")?.getAttribute("name") ?? ""));
    this.ask.addEventListener("close", () => !this.kept && this.#from?.focus());
    document.body.append(this.ask);
  }

  get on() {
    return !!this.kept;
  }

  // --- before it begins ------------------------------------------------------------------------------------------------

  /** Asks what visitors may do. @param {HTMLElement} from */
  open(from) {
    this.#from = from;
    const { rig, event, caps, recorder, frame } = this.deps;
    const may = offered(rig).filter((m) => m.first);
    const parts = frame.parts.filter((part) => may.some((m) => partOf(m.id) === part)); // what waits beside the desk is not on it
    const check = (/** @type {string} */ name, /** @type {string} */ value, /** @type {string} */ words, /** @type {boolean} */ on) => `<label class="pd-lib-check"><input type="checkbox" name="${name}" value="${esc(value)}"${on ? " checked" : ""}> ${esc(words)}</label>`;
    this.ask.innerHTML = `<h2 class="pd-sh-title" id="pd-vm-title">${html("visitors.name")}</h2>
<p>${html("visitors.about")}</p>
<fieldset><legend>${html("visitors.modules")}</legend><div class="pd-vm-checks">${parts.map((part) => check("part", part, partWords(part), true)).join("")}</div></fieldset>
<fieldset><legend>${html("visitors.keys")}</legend><div class="pd-vm-checks">${KEYS.map(([id, name]) => check("key", id, t(name), false)).join("")}</div></fieldset>
<dj-choice name="minutes" ${att("label", "visitors.back")} options="${esc(MINUTES.map((n) => `${n}:${mmss(n)}`).join("|"))}" value="${FIRST_MINUTES}"></dj-choice>
${caps.peers ? `${check("phones", "phones", t("visitors.phones"), false)}<p class="pd-vm-note">${html("visitors.phones.how", { time: mmss(INVITE_MS / 60000) })}${event.on ? ` ${html("visitors.phones.running")}` : ""}</p><details class="pd-vm-note"><summary>${html("together.learns")}</summary><p>${LEARNS.relays}</p><p>${LEARNS.stun}</p><p>${LEARNS.host}</p></details>` : ""}
<div class="pd-vm-out"><h3>${html("visitors.out")}</h3><p name="out"></p><button type="button" class="pd-key" name="other">${html("visitors.code.other")}</button><p class="pd-vm-note">${html("visitors.out.browser")}</p></div>
<p name="no" role="status"></p>
<div class="pd-sh-keys"><button type="button" class="pd-key" name="begin">${html("visitors.begin")}</button><button type="button" class="pd-key" name="close">${html("visitors.not")}</button></div>`;
    this.#says();
    this.ask.showModal();
    const open = openInputs(rig);
    this.ask.querySelector('[name="no"]')?.replaceChildren(joined([recorder.take && t("visitors.recording"), open.length > 0 && t("visitors.inputs", { names: list(open.map(moduleWords)) })], "kit.sentences.stopped"));
  }

  /** How the mode is left, with the code. */
  #says() {
    /** @type {HTMLElement} */ (this.ask.querySelector('[name="out"]')).textContent = t("visitors.out.how", { n: HOLD_MS / 1000, code: this.#code });
  }

  /** @param {string} name */
  #press(name) {
    if (name === "close") return this.ask.close();
    if (name === "other") {
      this.#code = newCode();
      this.#says();
      return announce(t("visitors.out.how", { n: HOLD_MS / 1000, code: this.#code }));
    }
    if (name === "begin") return this.#begin();
  }

  /** Begin: inside the press the sound and the whole screen are asked for, then the desk takes the mode's face. */
  async #begin() {
    if (this.#begins) return; // the second press of a double click
    const { rig, recorder, event } = this.deps;
    const chosen = (/** @type {string} */ name) => /** @type {HTMLInputElement[]} */ ([...this.ask.querySelectorAll(`input[name="${name}"]:checked`)]).map((x) => x.value);
    const no = /** @type {HTMLElement} */ (this.ask.querySelector('[name="no"]'));
    if (recorder.take) return void (no.textContent = t("visitors.recording"));
    const parts = chosen("part");
    const modules = offered(rig).filter(({ id, first }) => first && parts.includes(partOf(id))).map(({ id }) => id);
    if (!modules.length) return void (no.textContent = t("visitors.none"));
    const minutes = Number(/** @type {any} */ (this.ask.querySelector('dj-choice[name="minutes"]')).value);
    const phones = chosen("phones").length > 0;
    this.deps.wake();
    void wholeScreen(true);
    /** @type {Kept} */
    const kept = { minutes, modules, keys: chosen("key"), phones, code: this.#code, start: readyFor(rig) };
    this.#begins = true;
    try {
      await calmly(document.body, () => {
        this.#stand(kept);
        this.ask.close();
        this.parts.title.focus({ preventScroll: true }); // the key that asked is off the page
      });
    } finally {
      this.#begins = false;
    }
    keepVisitors(kept);
    announce(t("visitors.on")); // and never the code: visitors hear and see from here on
    if (phones && !event.on) await this.#event();
    else this.#invite();
  }

  /** A page loaded again while the mode was on: the desk as it began, and the bar; its tracks come with the first hand, which starts the sound. @param {Kept} kept */
  async resume(kept) {
    this.deps.put(kept.start.setup);
    this.#filled = false;
    this.#stand(kept);
    if (kept.phones) await this.#event();
  }

  // --- while it is on ----------------------------------------------------------------------------------------------------

  /** The page takes the mode's face. @param {Kept} kept */
  #stand(kept) {
    const { rig, event, control, list, motion, frame, stands } = this.deps;
    this.kept = kept;
    this.#view = list.view;
    this.idle = new Idle(kept.minutes * 60000);
    this.lock = new Lock(kept.code);
    this.#off = new AbortController();
    const { signal } = this.#off;
    this.#was = motion.pressed;
    this.#build(kept);
    root.toggleAttribute("data-pd-library", kept.keys.includes("library"));
    rig.keys?.letGo();
    rig.visitors = kept.modules;
    root.setAttribute("data-pd-visitors", "on");
    frame.only = [...new Set(kept.modules.map(partOf))];
    frame.fixed = true;
    frame.help = t("visitors.play", { time: mmss(kept.minutes) });
    rig.changed("visitors"); // who may work what is another: the computer's keys, the pads' faces, the songs
    frame.place();
    frame.show(frame.only[0]);
    // any hand: on the glass, the mouse with a key down, the wheel, a key, a controller, a guest's phone
    const hand = () => !this.#busy && this.#hand();
    for (const type of ["pointerdown", "wheel", "keydown", "touchmove"]) addEventListener(type, hand, { signal, capture: true, passive: true });
    addEventListener("pointermove", (e) => e.buttons && hand(), { signal, capture: true, passive: true });
    rig.addEventListener("set", hand, { signal });
    rig.keys?.addEventListener("down", hand, { signal });
    control.addEventListener("hand", hand, { signal }); // a controller's pad moves no control of the rig
    // what a press alone may ask for: the whole screen and the sound
    for (const type of ["pointerup", "keyup"]) addEventListener(type, () => this.#wake(), { signal, capture: true });
    addEventListener("keydown", (e) => leadsOut(e) && (e.preventDefault(), this.leave()), { signal, capture: true });
    holdPage(signal);
    // the page's own menus and dropped files are not for visitors
    for (const type of ["contextmenu", "dragover", "drop"]) addEventListener(type, (e) => (e.preventDefault(), e.stopPropagation()), { signal, capture: true });
    event.addEventListener("change", () => this.#invite(), { signal });
    document.addEventListener("dj-themechange", () => this.#paint(), { signal });
    this.#timer = /** @type {any} */ (setInterval(() => this.#tick(), 1000));
    stands();
  }

  /** What stands in the bar, the sheet with the code for phones, and the dialog that asks for the way out. @param {Kept} kept */
  #build(kept) {
    const bar = (this.#bar = document.createElement("div"));
    bar.className = "pd-vm";
    const cap = (/** @type {string} */ name, /** @type {import("./text.js").TextKey} */ words, more = "") => `<button type="button" class="pd-cap" name="${name}" ${more}><span>${html(words)}</span></button>`;
    bar.innerHTML = `<h1 class="pd-vm-name" name="title" tabindex="-1">${html("app.title")}</h1>${kept.keys.includes("motion") ? cap("motion", "settings.motion", 'aria-pressed="false"') : ""}${cap("join", "visitors.join.key", 'data-opens="visit" data-main hidden')}<dj-button name="staff" ${att("label", "visitors.staff")} ${att("aria", "visitors.staff.how", { n: HOLD_MS / 1000 })}></dj-button>`;
    const more = (this.#more = document.createElement("div"));
    more.innerHTML = `${sheetOf("visit", t("visitors.join.key"), `<div class="pd-roll pd-vm-join"><canvas name="code" role="img"></canvas><p>${html("visitors.join")}</p></div>`)}
<dialog class="pd-sh-dialog pd-vm-code" name="pad" aria-labelledby="pd-vm-pad"><h2 class="pd-sh-title" id="pd-vm-pad">${html("visitors.pad")}</h2><p class="pd-vm-typed" name="typed" role="status"></p>
  <div class="pd-vm-digits">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0"].map((d) => (d ? `<button type="button" class="pd-key" data-digit="${d}">${d}</button>` : "<span></span>")).join("")}</div>
  <p name="said" role="status"></p><div class="pd-sh-keys"><button type="button" class="pd-key" name="again">${html("visitors.pad.clear")}</button><button type="button" class="pd-key" name="stay">${html("visitors.pad.stay")}</button></div></dialog>`;
    /** @type {HTMLElement} */ (document.querySelector(".pd-bar")).append(bar);
    document.getElementById("app")?.append(more);
    /** @type {HTMLElement} */ (more.firstElementChild).id = "visit";
    const p = (this.parts = { ...named(bar), ...named(more) });
    // a page loaded again in the mode: its first hand starts the music, so nothing stands before the desk
    const first = document.getElementById("first");
    if (first) first.hidden = true;
    /** @type {HTMLElement} */ (document.getElementById("frame")).inert = false;
    const { motion } = this.deps;
    p.motion?.setAttribute("aria-pressed", String(motion.pressed));
    p.motion?.addEventListener("click", () => {
      motion.button.click();
      p.motion.setAttribute("aria-pressed", String(motion.pressed));
    });
    let held = 0;
    const stop = () => {
      if (!held) return;
      clearTimeout(held);
      held = 0;
      p.staff.removeAttribute("data-held");
      this.#note(t("visitors.staff.hold", { n: HOLD_MS / 1000 }));
    };
    holdKey(p.staff, () => {
      if (held) return;
      p.staff.toggleAttribute("data-held", true);
      held = /** @type {any} */ (setTimeout(() => {
        held = 0;
        p.staff.removeAttribute("data-held");
        this.#pad();
      }, HOLD_MS));
    }, stop);
    p.pad.addEventListener("click", (/** @type {MouseEvent} */ e) => {
      const at = /** @type {HTMLElement} */ (e.target).closest("button");
      if (at?.dataset.digit) this.#digit(at.dataset.digit);
      else if (at?.name === "again") this.#typing("");
      else if (at?.name === "stay") p.pad.close();
    });
    p.pad.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
      if (/^\d$/.test(e.key)) this.#digit(e.key);
      else if (e.key === "Backspace") this.#typing(this.#typed.slice(0, -1));
      else return;
      e.preventDefault();
    });
  }

  /** A line for visitors that goes again. @param {string} text */
  #note(text) {
    if (text) this.deps.frame.toast(text);
  }

  /** A hand on the desk. */
  #hand() {
    this.idle?.hand();
  }

  /** Inside a press: the whole screen and the sound, where they are not there; and once, after the page was loaded again, the start's tracks. */
  #wake() {
    const { caps, sound, sounds, wake } = this.deps;
    if (caps.fullscreen && !document.fullscreenElement) void wholeScreen(true);
    if (sound && !sounds()) wake();
    if (this.#filled) return;
    this.#filled = true;
    const { start } = /** @type {Kept} */ (this.kept);
    void this.#fill(Object.keys(start.decks).filter((id) => start.decks[id].track));
  }

  /** Loads the start's track onto each of these decks again, and puts the deck where it was. @param {string[]} decks */
  async #fill(decks) {
    const { kept } = this;
    const { rig, load } = this.deps;
    for (const id of decks) {
      const s = /** @type {Kept} */ (kept).start.decks[id];
      load(id, /** @type {string} */ (s.track));
      const until = performance.now() + LOAD_MS;
      const there = () => { const track = rig.get(id)?.deck?.track; return track?.loaded && track.id === s.track && !track.analysing; };
      while (this.kept === kept && !there() && performance.now() < until) await new Promise((go) => setTimeout(go, 200));
      if (this.kept !== kept) return;
      if (there()) this.#quietly(() => settle(rig, id, s));
    }
  }

  /** What the page itself moves is no hand. @template T @param {() => T} act */
  #quietly(act) {
    this.#busy = true;
    try {
      return act();
    } finally {
      this.#busy = false;
    }
  }

  /** Once a second: time to go back; the code's dialog that nobody uses; the phones' turns. */
  #tick() {
    const { pad, said } = this.parts;
    if (pad.open && performance.now() - this.#typedAt > CODE_MS) pad.close();
    if (pad.open && this.lock?.waits) said.textContent = t("visitors.pad.wait", { n: this.lock.waits });
    this.usher?.look();
    if (this.idle?.due()) void this.back();
  }

  /** The desk goes calmly back to its start. */
  async back() {
    const { rig, list, motion, frame } = this.deps;
    const { start } = /** @type {Kept} */ (this.kept);
    /** @type {string[]} */
    let missing = [];
    await calmly(document.body, () => this.#quietly(() => {
      for (const d of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll("dialog[open]"))) d.close();
      missing = backTo(rig, start);
      list.reset(this.#view);
      if (motion.pressed !== this.#was) motion.button.click();
      this.parts.motion?.setAttribute("aria-pressed", String(motion.pressed));
      frame.show(/** @type {string[]} */ (frame.only)[0]);
      /** @type {HTMLElement | null} */ (document.activeElement)?.blur?.();
    }));
    this.#note(t("visitors.backed"));
    if (missing.length && this.kept) await this.#fill(missing);
  }

  // --- the phones --------------------------------------------------------------------------------------------------------

  /** An event begins for the visitors' phones, under names of its own: those of the owner's last one are not for strangers. */
  async #event() {
    const { event } = this.deps;
    this.#ours = true;
    await event.start({ event: t("visitors.event"), name: t("app.title"), picks: false });
    if (!this.kept) return event.end(); // left meanwhile
    if (!event.on) this.#note(event.why);
    this.#invite();
  }

  /** The invite's code in the bar while an event runs that phones find by the relays, and the usher at its door. */
  #invite() {
    const { event, rig } = this.deps;
    const { kept } = this;
    const host = kept?.phones && event.on && event.relays ? event.host : null;
    this.parts.join.hidden = !host;
    if (!host) return void (this.usher = null);
    if (this.usher?.host !== host) {
      // a guest's pad or key is a hand too, and no control of the rig says so
      host.addEventListener("played", () => this.#hand(), { signal: this.#off.signal });
      this.usher = new Usher({ host, minutes: kept.minutes, modules: () => kept.modules.filter((id) => rig.get(id)?.on && PLAYED_KINDS.includes(typeOf(id))) });
    }
    if (host.link !== this.#link) {
      this.#link = host.link;
      this.#paint();
    }
    this.usher.look();
  }

  #paint() {
    const { code } = this.parts;
    const made = this.#link ? qrOf(this.#link) : null;
    if (!made || "error" in made) return;
    paintCode(code, made);
    code.setAttribute("aria-label", t("visitors.join"));
  }

  // --- the way out ---------------------------------------------------------------------------------------------------------

  #pad() {
    this.parts.said.textContent = this.lock?.waits ? t("visitors.pad.wait", { n: this.lock.waits }) : "";
    this.#typing("");
    this.parts.pad.showModal();
  }

  /** @param {string} typed */
  #typing(typed) {
    this.#typed = typed;
    this.#typedAt = performance.now();
    this.parts.typed.textContent = t("visitors.pad.typed", { number: typed.length, of: DIGITS });
  }

  /** @param {string} d */
  #digit(d) {
    this.#typing(this.#typed + d);
    if (this.#typed.length < DIGITS) return;
    const got = this.lock?.try(this.#typed);
    if (got === "open") return void this.leave();
    this.#typing("");
    this.parts.said.textContent = got === "wait" ? t("visitors.pad.wait", { n: this.lock?.waits ?? 0 }) : t("visitors.pad.wrong");
  }

  /** The mode ends: the desk stands at its start, the header is there again, and an event the mode began is over. */
  async leave() {
    const { kept } = this;
    if (!kept) return;
    this.kept = null;
    keepVisitors(null);
    clearInterval(this.#timer);
    this.#off.abort();
    const { rig, frame, list: library, event, motion, stands, tell } = this.deps;
    if (!this.#ours) this.usher?.end(); // the owner's own event goes on, without the visitors
    this.usher = null;
    /** @type {string[]} */
    let missing = [];
    await calmly(document.body, () => {
      if (this.#filled) missing = backTo(rig, kept.start);
      library.reset(this.#view);
      if (motion.pressed !== this.#was) motion.button.click();
      rig.visitors = null;
      rig.changed("visitors");
      root.removeAttribute("data-pd-visitors");
      root.removeAttribute("data-pd-library");
      this.#bar?.remove();
      this.#more?.remove();
      this.#bar = this.#more = null;
      frame.only = null;
      frame.fixed = false;
      frame.help = "";
      frame.place();
      stands();
    });
    this.#link = "";
    if (this.#ours) event.end();
    this.#ours = false;
    this.#code = newCode(); // the next time has a code of its own
    void wholeScreen(false);
    tell(joined([t("visitors.off"), missing.length > 0 && t("visitors.off.tracks", { names: list(missing.map(moduleWords)) })], "kit.sentences.stopped"));
    /** @type {HTMLElement | null} */ (document.querySelector(".pd-menu"))?.focus();
  }
}
