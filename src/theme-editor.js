// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The body colour editor on the page (docs/playing.md, "A body colour of your own"): a panel under the desk, or beside it in a low window,
// that changes the seeds of the body colour worn by plain sliders, by numbers and by a colour code. The desk itself is the
// preview. What a slider may do is theme-edit.js's: it stops at the first rule it would break and the panel says which, and Make
// it readable then moves the other seeds so that it can go on.
// - The panel stands in the page's own flow after the desk and holds to the window's edge (position: sticky; css), at most half as
//   high as the window, so the desk above it stays in sight and the whole of it can be scrolled free of the panel, in every form.
// - A built-in colour is never changed: the first change makes a colour of the person's own from it, kept on the device a moment
//   after each change (themes.js). One that was made and left as its start goes again.
// - The desk follows the hand calmly (Worn): it glides to the colour in about half a second and never jumps back and forth with a
//   quick hand; a change to a far colour (Undo, another colour, a typed number) goes through the page's one calm cross-fade.

import { announce, named, setSeeds, setTheme, themeSeeds, viewOf } from "@chethandvg/design-system";
import { hexOf, oklchOfHex } from "@chethandvg/design-system/seeds.js";
import { calmly } from "./calm.js";
import { lowWindow } from "./lessons/beside.js";
import { PARTS, SLIDERS, Steps, farApart, mixLooks, reach, readable, recolour, same } from "./theme-edit.js";
import { THEMES, brokenSaid, lookOf, passes, seedsFrom } from "./theme-file.js";
import { MOST_NAME, MOST_THEMES } from "./themes.js";
import { att, esc, html, joined, t, words } from "./text.js";
import { twice } from "./twice.js";
import "./theme-editor.css";

/** @typedef {import("./theme-file.js").Look} Look */
/**
 * @typedef {object} Deps What the page gives (main.js).
 * @property {import("./themes.js").Themes} themes The body colours of one's own; it sends "worn" when the page wears another colour, and "away" when a lesson or the visitor mode takes the page.
 * @property {() => string} worn The colour worn: a built-in theme's name or an own one's id.
 * @property {(id: string, here?: boolean) => void} choose The page takes a colour as the one chosen (Settings, kept) and wears it; with `here` the editor wears it itself.
 * @property {() => void} laid The desk lays itself out for its room again.
 * @property {(text: string) => void} tell The page's status line.
 */

const PART_WORDS = words({ body: "theme.part.body", ink: "theme.part.ink", light: "theme.part.light", shape: "theme.part.shape", motion: "theme.part.motion" });
const BUILT_IN = words({ olive: "settings.theme.olive", putty: "settings.theme.putty", graphite: "settings.theme.graphite", clay: "settings.theme.clay" });
/** How long after the last change the colour is kept (ms). */
const KEEP_MS = 300;
/** The desk's glide to the colour asked for (ms, the time to come within a third of it), the least time between two steps of it, and how many times its own cost a step leaves the page free after it: restyling a full rig holds the page for a good part of a second. */
const [GLIDE_MS, GAP_MS, FREE] = [180, 50, 3];
/** Two colours nearer than this (theme-edit.js, farApart) are glided between also without a hand on a slider. */
const NEAR = 0.05;
/** The places a colour slider's strip is painted at. */
const STOPS = 13;

/** A slider's value as its number field shows it. @param {import("./theme-edit.js").Slider} s @param {Look} look */
const typed = (s, look) => String(+(s.get(look) * s.typed).toFixed(1));

/** What the desk wears while the editor changes it. */
export class Worn {
  /** @type {Look} */
  #at;
  /** @type {Look} */
  #to;
  /** @type {any} */
  #timer = 0;
  #then = 0;
  #fading = false;
  #over = false;

  /** @param {Look} look */
  constructor(look) {
    this.#at = this.#to = look;
  }

  /** The desk is to wear `look`; `hand`: a hand moves a slider now. @param {Look} look @param {boolean} [hand] */
  show(look, hand = false) {
    this.#to = look;
    if (this.#fading || this.#timer) return;
    if (this.#at.light !== look.light || (!hand && farApart(this.#at, look) > NEAR)) return void this.#fade();
    this.#step();
  }

  /** Nothing more to come: the editor closes and the colour asked for is worn at once, or (`wear` false) the page wears another one already. */
  end(wear = true) {
    clearTimeout(this.#timer);
    this.#timer = 0;
    if (wear && this.#at !== this.#to) this.#wear(this.#to);
    this.#over = true;
  }

  /** @param {Look} look */
  #wear(look) {
    if (this.#over) return;
    this.#at = look;
    setSeeds(seedsFrom(look));
    setTheme("");
  }

  async #fade() {
    this.#fading = true;
    await calmly(document.body, () => this.#wear(this.#to));
    this.#fading = false;
    if (this.#at !== this.#to) this.show(this.#to);
  }

  #step = () => {
    const now = performance.now();
    const past = this.#then ? now - this.#then : GAP_MS;
    const near = farApart(this.#at, this.#to) < 0.004;
    const between = mixLooks(this.#at, this.#to, near ? 1 : 1 - Math.exp(-past / GLIDE_MS));
    this.#wear(passes(between) ? between : this.#to);
    const done = this.#at === this.#to;
    this.#then = done ? 0 : now;
    this.#timer = done ? 0 : -1;
    if (done) return;
    // the next step once this one is painted, and the page has been free for a while
    requestAnimationFrame(() => setTimeout(() => {
      if (!this.#timer) return; // ended meanwhile
      this.#timer = setTimeout(this.#step, Math.max(GAP_MS, FREE * (performance.now() - now)));
    }));
  };
}

export class ThemeEditor {
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {HTMLElement | null} */
  root = null;
  /** The theme as it stands. @type {Look} */
  look = /** @type {any} */ (null);
  /** The colour edited: a built-in one's name or an own one's id. */
  id = "";
  /** What a slider was pulled to and could not reach, with the slider that asked: Make it readable goes there. @type {{ look: Look, hold: string[] } | null} */
  wish = null;
  /** @type {Steps} */
  steps = /** @type {any} */ (null);
  /** The own colour this editing made, and the built-in one it was made from. @type {{ id: string, from: string } | null} */
  #made = null;
  /** @type {Worn} */
  #worn = /** @type {any} */ (null);
  #part = PARTS[0];
  /** @type {any} */
  #keeping = 0;
  /** The colour of the list that was asked for last, while the page changes to one. @type {string | null} */
  #next = null;
  /** @type {HTMLElement | null} */
  #from = null;

  /** @param {Deps} deps */
  constructor(deps) {
    this.deps = deps;
    deps.themes.addEventListener("worn", () => this.root && this.#begin());
    deps.themes.addEventListener("away", () => this.close(false)); // its panel would lie over what comes
    deps.themes.addEventListener("beside", () => this.root && this.#fill()); // another page of the app made one, or took one away
    addEventListener("resize", () => this.root && this.#lay());
    addEventListener("pagehide", () => this.#flush());
  }

  /** @param {HTMLElement} from */
  open(from) {
    this.#from = from;
    const settings = from.closest("details");
    if (settings) settings.open = false; // its panel would lie over the desk
    if (!this.root) this.#build();
    this.#begin();
    document.getElementById("desk")?.scrollIntoView({ block: "start" }); // the desk is the preview
    this.parts.title.focus({ preventScroll: true });
  }

  #build() {
    const root = (this.root = document.createElement("section"));
    root.className = "pd-th dj-shell";
    root.setAttribute("aria-labelledby", "pd-th-title");
    root.innerHTML = `<div class="pd-th-in">
  <div class="pd-th-head"><h2 id="pd-th-title" name="title" tabindex="-1">${html("theme.title")}</h2>
    <label class="pd-lib-field"><span>${html("theme.which")}</span><select name="which"></select></label>
    <button type="button" class="pd-key" name="close">${html("theme.close")}</button></div>
  <dj-choice name="part" ${att("label", "theme.part")} options="${esc([...PARTS.map((p) => `${p}:${PART_WORDS[/** @type {keyof typeof PART_WORDS} */ (p)]}`), `name:${t("theme.part.name")}`].join("|"))}" value="${this.#part}"></dj-choice>
  <div class="pd-th-part" name="sliders" role="group"></div>
  <p class="pd-th-say" name="say"></p>
  <div class="pd-sh-keys pd-th-keys"><button type="button" class="pd-key" name="undo">${html("theme.undo")}</button><button type="button" class="pd-key" name="start">${html("theme.start")}</button><button type="button" class="pd-key" name="readable">${html("theme.readable")}</button></div>
</div>`;
    /** @type {HTMLElement} */ (document.getElementById("app")).after(root);
    const p = (this.parts = named(root));
    p.which.addEventListener("change", () => this.#choose(p.which.value));
    p.part.addEventListener("input", () => this.#show((this.#part = p.part.value)));
    root.addEventListener("click", (e) => {
      const key = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[name]"));
      if (key && root.contains(key) && key.getAttribute("aria-disabled") !== "true") this.#press(key);
    });
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || /** @type {HTMLElement} */ (e.target).closest("dj-knob[data-open]")) return;
      this.close();
    });
    this.#lay();
  }

  /** Another colour of the list. A list worked by the keys asks for one after the other, as fast as the key repeats: of those that come while the page changes only the last is taken. @param {string} id */
  async #choose(id) {
    this.#flush();
    const waits = this.#next !== null;
    this.#next = id;
    if (waits) return;
    try {
      // "worn" begins the editing of it
      for (let worn = ""; this.root && worn !== this.#next; ) await calmly(document.body, () => this.deps.choose((worn = /** @type {string} */ (this.#next))));
    } finally {
      this.#next = null;
    }
  }

  /** Under the desk, or beside it in a low window, where it would leave the desk no height. */
  #lay() {
    const side = lowWindow(viewOf());
    if (document.documentElement.hasAttribute("data-pd-side") === side) return;
    document.documentElement.toggleAttribute("data-pd-side", side);
    this.deps.laid();
  }

  /** The editing of the colour worn begins: its seeds, a way back of its own. */
  #begin() {
    this.#flush(); // what was still to be kept of the colour before
    this.#settle();
    this.id = this.deps.worn();
    this.look = /** @type {Look} */ (lookOf(this.deps.themes.get(this.id)?.seeds ?? themeSeeds()));
    this.wish = null;
    this.steps = new Steps(this.look);
    this.#worn?.end(false);
    this.#worn = new Worn(this.look);
    this.#fill();
    this.#show(this.#part);
    this.#say("");
    // one kept by an earlier version may break a rule by a hair: it is mended first, and that can be undone like any change
    if (!passes(this.look)) this.#mend(this.look, []);
  }

  /** The list of colours: the four built-in ones and the person's own. */
  #fill() {
    const { which } = this.parts;
    const option = (/** @type {string} */ id, /** @type {string} */ name) => `<option value="${esc(id)}"${id === this.id ? " selected" : ""}>${esc(name)}</option>`;
    const own = this.deps.themes.list;
    which.innerHTML = `<optgroup ${att("label", "theme.builtin")}>${THEMES.map((id) => option(id, BUILT_IN[/** @type {keyof typeof BUILT_IN} */ (id)])).join("")}</optgroup>${own.length ? `<optgroup ${att("label", "theme.own")}>${own.map((x) => option(x.id, x.name)).join("")}</optgroup>` : ""}`;
    which.value = this.id;
  }

  /** The name of the colour edited. */
  get name() {
    return this.deps.themes.get(this.id)?.name ?? BUILT_IN[/** @type {keyof typeof BUILT_IN} */ (this.id)] ?? "";
  }

  // --- a part of the panel -------------------------------------------------------------------------------------------

  /** The sliders of a part, or the name and what is done with the whole colour. @param {string} part */
  #show(part) {
    const { sliders } = this.parts;
    sliders.setAttribute("aria-label", part === "name" ? t("theme.part.name") : PART_WORDS[/** @type {keyof typeof PART_WORDS} */ (part)]);
    sliders.dataset.part = part;
    if (part === "name") {
      sliders.innerHTML = `<label class="pd-lib-field pd-th-name"><span>${html("theme.name")}</span><input name="name" type="text" maxlength="${MOST_NAME}" autocomplete="off" spellcheck="false"></label><button type="button" class="pd-key" name="copy">${html("theme.copy")}</button><button type="button" class="pd-key" name="delete">${html("theme.delete")}</button><p class="pd-th-note" name="note"></p>`;
      Object.assign(this.parts, named(sliders));
      this.parts.name.addEventListener("change", () => this.#rename());
      return this.#refresh();
    }
    const of = part === "body" || part === "ink" ? part : null;
    sliders.replaceChildren(...Object.entries(SLIDERS).filter(([, s]) => s.part === part).map(([id, s]) => this.#slider(id, s)));
    if (of) {
      sliders.insertAdjacentHTML("beforeend", `<label class="pd-lib-field pd-th-code"><span>${html("theme.code")}</span><input name="code" type="text" maxlength="7" autocomplete="off" spellcheck="false" translate="no"></label>`);
      const code = (this.parts.code = sliders.querySelector('[name="code"]'));
      code.addEventListener("change", () => this.#code(of, code.value));
    }
    this.#refresh();
  }

  /** One slider with its number, and over a colour's slider the colours it runs through. @param {string} id @param {import("./theme-edit.js").Slider} s */
  #slider(id, s) {
    const one = document.createElement("div");
    one.className = "pd-th-one";
    one.dataset.slider = id;
    const knob = /** @type {any} */ (document.createElement("dj-knob"));
    for (const [name, v] of Object.entries({ label: t(s.name), min: s.min, max: s.max, step: s.step, fine: s.fine, default: s.get(this.steps.start), value: s.get(this.look) })) knob.setAttribute(name, String(v));
    knob.format = s.said;
    const number = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal" });
    number.setAttribute("aria-label", t("theme.number", { name: t(s.name) }));
    for (const [name, v] of Object.entries({ min: s.min * s.typed, max: s.max * s.typed, step: "any" })) number.setAttribute(name, typeof v === "number" ? String(+v.toFixed(2)) : v);
    one.append(...(/-[lch]$/.test(id) ? [Object.assign(document.createElement("i"), { className: "pd-th-strip" })] : []), knob, number);
    knob.addEventListener("input", (/** @type {Event} */ e) => {
      e.stopPropagation();
      this.pull(id, knob.value, true);
      knob.set(s.get(this.look), { quiet: true }); // it stops where the colour stopped
    });
    number.addEventListener("change", () => {
      if (number.value.trim() !== "") this.pull(id, Number(number.value) / s.typed);
      number.value = typed(s, this.look); // what it came to, also where that is not what was typed
    });
    return one;
  }

  /** Everything the panel shows of the colour, as it stands. */
  #refresh() {
    const { parts: p, look } = this;
    for (const one of p.sliders.querySelectorAll("[data-slider]")) {
      const s = SLIDERS[one.dataset.slider];
      const v = s.get(look);
      const [knob, number, strip] = [one.querySelector("dj-knob"), one.querySelector("input[type=number]"), one.querySelector(".pd-th-strip")];
      if (knob.input && !knob.hasAttribute("data-held")) knob.set(v, { quiet: true });
      if (document.activeElement !== number) number.value = typed(s, look);
      if (strip) strip.style.background = `linear-gradient(90deg, ${Array.from({ length: STOPS }, (_, i) => `oklch(${/** @type {any} */ (s.set(look, s.min + ((s.max - s.min) * i) / (STOPS - 1)))[s.part].join(" ")})`).join(", ")})`;
    }
    if (p.code?.isConnected && document.activeElement !== p.code) p.code.value = hexOf(/** @type {any} */ (look)[p.sliders.dataset.part]);
    if (p.name?.isConnected) {
      const own = !!this.deps.themes.get(this.id);
      if (document.activeElement !== p.name) p.name.value = this.name;
      p.name.readOnly = !own;
      p.delete.setAttribute("aria-disabled", String(!own));
      p.note.textContent = t(own ? "theme.kept" : "theme.builtin.note");
    }
    p.undo.setAttribute("aria-disabled", String(!this.steps.any));
    p.start.setAttribute("aria-disabled", String(same(look, this.steps.start)));
  }

  /** @param {string} text */
  #say(text) {
    const { say } = this.parts;
    if (say.textContent === text) return;
    say.textContent = text;
    if (text) announce(text);
  }

  // --- changes ----------------------------------------------------------------------------------------------------------

  /** A slider is pulled to `want`; it stops where a rule would break, and the panel says which. @param {string} id @param {number} want @param {boolean} [hand] */
  pull(id, want, hand = false) {
    const got = reach(this.look, id, want);
    this.#stopped(got, [id]);
    this.#to(got.look, id, hand);
    return got;
  }

  /** A colour code for the body or the ink. @param {"body" | "ink"} of @param {string} code */
  #code(of, code) {
    const lch = oklchOfHex(code);
    if (!lch) this.#say(t("theme.code.no"));
    else {
      // a grey has no hue of its own: it keeps the one there was
      const got = recolour(this.look, of, lch[1] < 1e-3 ? [lch[0], lch[1], this.look[of][2]] : lch);
      this.#stopped(got, [`${of}-l`, `${of}-c`]);
      this.#to(got.look, "");
    }
    this.parts.code.value = hexOf(this.look[of]);
  }

  /** Says why it stopped, and keeps what was asked for. @param {{ wish: Look, stopped: import("./theme-file.js").Broken[] }} got @param {string[]} hold */
  #stopped({ wish, stopped }, hold) {
    this.wish = stopped.length ? { look: wish, hold } : null;
    this.#say(stopped.length ? t("theme.stopped", { why: brokenSaid(stopped[0]) }) : "");
  }

  /** The colour becomes `look`: shown, one step of Undo, kept. @param {Look} look @param {string} by The slider that did it, or "". @param {boolean} [hand] */
  #to(look, by, hand = false) {
    if (same(look, this.look)) return this.#refresh();
    if (!this.#own(look)) return this.#refresh();
    this.steps.note(this.look, by, performance.now());
    this.#wearLook(look, hand);
  }

  /** @param {Look} look @param {boolean} [hand] */
  #wearLook(look, hand = false) {
    this.look = look;
    this.#worn.show(look, hand);
    this.#refresh();
    clearTimeout(this.#keeping);
    this.#keeping = setTimeout(() => this.#flush(), KEEP_MS);
  }

  /** The colour edited is one of the person's own: a built-in one gets a copy at its first change. False where the device keeps no more. @param {Look} look */
  #own(look) {
    const { themes } = this.deps;
    if (themes.get(this.id)) return true;
    const from = this.id;
    const own = themes.add(t("theme.mine", { name: this.name }), seedsFrom(look), true);
    if (!own) {
      this.#say(t("theme.full", { n: MOST_THEMES }));
      return false;
    }
    this.#made = { id: own.id, from };
    this.#take(own.id);
    return true;
  }

  /** The page's choice goes to `id`, which looks as the desk does already, or is about to. @param {string} id */
  #take(id) {
    this.id = id;
    this.deps.choose(id, true);
    this.#fill();
  }

  /** What changed is kept now. */
  #flush() {
    if (!this.#keeping) return;
    clearTimeout(this.#keeping);
    this.#keeping = 0;
    this.deps.themes.change(this.id, seedsFrom(this.look));
  }

  /** A colour that this editing made and that stands as its start again goes: nothing was made. */
  #settle() {
    const made = this.#made;
    this.#made = null;
    if (!made || !this.look || this.id !== made.id || !same(this.look, this.steps.start)) return "";
    this.deps.themes.remove(made.id);
    return made.from;
  }

  /** The nearest theme that passes. @param {Look} wish @param {string[]} hold */
  #mend(wish, hold) {
    const look = readable(wish, hold);
    this.wish = null;
    this.#to(look, "");
    this.#say(t("theme.mended", { what: this.#moved(wish, look) || t("theme.mended.none") }));
  }

  /** Which sliders `look` stands at another value of than `wish`, with that value. @param {Look} wish @param {Look} look */
  #moved(wish, look) {
    const moved = Object.values(SLIDERS).filter((s) => Math.abs(s.get(wish) - s.get(look)) > s.fine / 2);
    return joined(moved.map((s) => t("theme.moved", { part: PART_WORDS[/** @type {keyof typeof PART_WORDS} */ (s.part)], name: t(s.name), value: s.said(s.get(look)) })), "kit.problems");
  }

  #rename() {
    const { name } = this.parts;
    if (!this.deps.themes.get(this.id)) return;
    const got = this.deps.themes.rename(this.id, name.value);
    name.value = got;
    this.#take(this.id);
    this.#say(t("theme.renamed", { name: got }));
  }

  /** @param {HTMLButtonElement} key */
  #press(key) {
    const { themes } = this.deps;
    const { name } = key;
    if (name === "close") return this.close();
    if (name === "undo") {
      const look = this.steps.undo();
      this.wish = null;
      if (look) this.#wearLook(look);
      return this.#say(t("theme.undone"));
    }
    if (name === "start") {
      this.wish = null;
      this.#to(this.steps.start, "");
      return this.#say(t("theme.started"));
    }
    if (name === "readable") {
      if (!this.wish) return this.#say(t("theme.readable.already"));
      return this.#mend(this.wish.look, this.wish.hold);
    }
    if (name === "copy") {
      this.#flush();
      const own = themes.add(themes.free(this.name), seedsFrom(this.look), true);
      if (!own) return this.#say(t("theme.full", { n: MOST_THEMES }));
      this.#take(own.id);
      this.#begin();
      this.#say(t("theme.copied", { name: own.name }));
      return this.parts.name?.focus();
    }
    if (name === "delete") {
      const own = themes.get(this.id);
      if (!own || !twice(key, t("theme.delete"), t("theme.delete.again"), t("theme.delete.ask", { name: own.name }))) return;
      clearTimeout(this.#keeping);
      this.#keeping = 0;
      const to = this.#made?.id === own.id ? this.#made.from : THEMES[Number(own.seeds["--seed-light"]) || 0]; // olive after a dark body, putty after a light one
      this.#made = null;
      themes.remove(own.id);
      void calmly(document.body, () => this.deps.choose(to)); // "worn" begins the editing of it
      this.deps.tell(t("theme.deleted", { name: own.name }));
      return this.parts.title.focus();
    }
  }

  /** The panel goes; the colour stays worn and kept, and (`back`) the focus goes back to the key that opened it. @param {boolean} [back] */
  close(back = true) {
    const { root } = this;
    if (!root) return;
    this.#flush();
    this.#worn.end();
    const from = this.#settle();
    if (from) this.deps.choose(from);
    this.root = null;
    root.remove();
    document.documentElement.removeAttribute("data-pd-side");
    this.deps.laid();
    if (!back) return;
    const panel = this.#from?.closest("details");
    if (panel) panel.open = true; // the key stands in Settings
    this.#from?.focus();
    this.deps.tell(t("theme.closed", { name: this.deps.themes.get(this.deps.worn())?.name ?? BUILT_IN[/** @type {keyof typeof BUILT_IN} */ (this.deps.worn())] }));
  }
}
