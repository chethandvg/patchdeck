// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Changing what is written, by hand, on the simple view of Written notes (notes-view.js): the key Edit puts three small pages in
// place of the panel's own keys.
//   Note   a tap picks a note and plays it; drawn with a finger it goes up, down and along, and its end makes it longer; a tap on an
//          empty place adds one. Every one of these has a key too, and a key of the keyboard (arrows, + and -, N, Delete)
//   Bars   a tap picks a bar, a finger that slides along all up to there: copied, put elsewhere, played twice, taken out, higher, lower, on the beat
//   Part   its sound, louder, softer, away with it
// Undo takes back change after change, until Done. Nothing is changed in place (notes-edit.js). With "Everything" chosen, bars are
// put in and taken out of the whole piece; with one part chosen the others stay as they are.

import { announce } from "@chethandvg/design-system";
import { SOUND_NAMES } from "./instruments.js";
import { BAR, noteName } from "./notes.js";
import { LEFT } from "./notes-draw.js";
import { History, STEP, changeBars, copyBars, lasting, longer, louder, moved, placed, putBars, raised, removeBars, repeatBars, tidyBars } from "./notes-edit.js";
import { SOUNDS } from "./sound-table.js";
import { att, esc, html, num, t } from "./text.js";

/** A finger that went further than this has drawn, not tapped (px). */
const TAP = 7;
/** So far beside a note it is still meant (px): by a finger, by a mouse. */
const REACH = { touch: 16, mouse: 4 };
/** The end of a note that makes it longer (px). */
const END = 18;

/** The keys of each page: what it does, and its word. */
const KEYS = /** @type {const} */ ({
  note: [["up", "change.up"], ["down", "change.down"], ["back", "change.back"], ["on", "change.on"], ["play", "notes.play"], ["shorter", "change.shorter"], ["longer", "change.longer"], ["delete", "change.delete"], ["next", "change.next"], ["undo", "change.undo"]],
  bars: [["copy", "change.copy"], ["put", "change.put"], ["repeat", "change.repeat"], ["remove", "change.remove"], ["play", "notes.play"], ["up", "change.up"], ["down", "change.down"], ["tidy", "change.tidy"], ["more", "change.more"], ["undo", "change.undo"]],
  part: [["louder", "change.louder"], ["softer", "change.softer"], ["away", "change.away"], ["play", "notes.play"], ["undo", "change.undo"]],
});
/** The keyboard's keys on the page of notes. @type {Readonly<Record<string, string>>} */
const TYPED = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "back", ArrowRight: "on", "+": "longer", "=": "longer", "-": "shorter", n: "next", N: "next", Delete: "delete", Backspace: "delete" };

/** @typedef {{ part: import("./notes.js").Part, note: import("./notes.js").Note }} Picked */

export class NotesChange {
  on = false;
  /** @type {"note" | "bars" | "part"} */
  page = "note";
  /** @type {Picked | null} */
  picked = null;
  /** The bars picked, the last one with them. @type {{ from: number, to: number } | null} */
  bars = null;
  #history = new History();
  /** @type {ReturnType<typeof copyBars> | null} */
  #copied = null;
  /** As long as the last note that was touched. */
  #long = 1;
  /** A finger that is down. @type {any} */
  #drag = null;
  /** The view that was chosen before. */
  #view = "simple";

  /** @param {import("./notes-view.js").NotesSheet} sheet */
  constructor(sheet) {
    this.sheet = sheet;
    const { dialog } = sheet;
    const key = (/** @type {readonly [string, any]} */ [name, word]) => `<button type="button" class="pd-key" data-change="${name}">${html(word)}</button>`;
    sheet.view.insertAdjacentHTML("afterend", `<div class="nt-tools" hidden><dj-choice class="pd-tabs" name="change" ${att("label", "change.name")} value="note" options="note:${html("change.note")}|bars:${html("change.bars")}|part:${html("change.part")}"></dj-choice><button type="button" class="pd-cap" data-change="done"><span><b>${html("change.done")}</b></span></button></div>`);
    sheet.turn.insertAdjacentHTML("afterend", `<div class="nt-change" hidden><p class="nt-said" role="status"></p>${Object.entries(KEYS).map(([page, keys]) => `<div class="nt-row5" data-page="${page}">${page === "part" ? `<label class="nt-part nt-sound"><span class="dj-sr">${html("change.sound")}</span><select name="sound">${Object.entries(SOUND_NAMES).filter(([id]) => SOUNDS[id]?.tuned !== "kit").map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")}</select></label>` : ""}${keys.map(key).join("")}</div>`).join("")}</div>`);
    const el = (/** @type {string} */ what) => /** @type {any} */ (dialog.querySelector(what));
    this.tools = el(".nt-tools");
    this.tabs = el('[name="change"]');
    this.box = el(".nt-change");
    this.said = el(".nt-said");
    this.sound = el('[name="sound"]');
    this.tabs.addEventListener("input", () => this.#turnTo(this.tabs.value));
    this.sound.addEventListener("change", () => this.#plays(this.sound.value));
    dialog.addEventListener("click", (e) => {
      const act = /** @type {HTMLElement} */ (e.target).closest?.("[data-change]");
      if (act && this.on) this.act(/** @type {HTMLElement} */ (act).dataset.change);
    });
    dialog.addEventListener("close", () => this.on && this.done());
    dialog.addEventListener("keydown", (e) => this.#typed(e));
    const { page } = sheet;
    page.addEventListener("pointerdown", (e) => this.on && this.#down(e));
    page.addEventListener("pointermove", (e) => this.#drag && this.#move(e));
    page.addEventListener("pointerup", (e) => this.#drag && this.#up(e));
    page.addEventListener("pointercancel", () => this.#drag && ((this.#drag = null), sheet.redraw()));
  }

  get #book() {
    return this.sheet.book;
  }

  /** Changing begins. */
  start() {
    const { sheet } = this;
    const book = this.#book;
    if (this.on || !book.count) return;
    sheet.player.stop();
    book.stop();
    // from here on the first bar stays the first
    const { before } = book;
    if (before) book.change({ parts: book.piece.parts.map((p) => ({ ...p, notes: p.notes.map((n) => placed(n, n.beat - before)) })), tempo: [...book.score().tempo] });
    book.first = 0;
    this.on = true;
    this.#history.clear();
    [this.picked, this.bars] = [null, null];
    this.#view = sheet.view.value;
    sheet.view.value = "simple";
    this.#shown();
    this.#turnTo("note");
  }

  /** And ends: what was changed is kept. */
  done() {
    const { sheet } = this;
    this.on = false;
    [this.picked, this.bars, this.#drag] = [null, null, null];
    this.#history.clear();
    this.#book.first = null;
    sheet.view.value = this.#view;
    this.#shown();
    sheet.keep();
    sheet.redraw();
  }

  #shown() {
    const { sheet, on } = this;
    sheet.view.hidden = on;
    sheet.row.hidden = on;
    this.tools.hidden = this.box.hidden = !on;
    sheet.page.setAttribute("role", on ? "group" : "img");
    if (on) sheet.page.tabIndex = 0;
    else sheet.page.removeAttribute("tabindex");
    sheet.dialog.toggleAttribute("data-changes", on);
  }

  /** @param {"note" | "bars" | "part"} page */
  #turnTo(page) {
    this.page = page;
    if (this.tabs.value !== page) this.tabs.value = page;
    for (const keys of this.box.querySelectorAll("[data-page]")) keys.hidden = keys.dataset.page !== page;
    if (page !== "note") this.picked = null;
    if (page === "bars") this.bars ??= { from: this.sheet.from, to: this.sheet.from };
    else this.bars = null;
    // a page about one part is about one
    if (page === "part" && !this.sheet.ids) this.sheet.choose(/** @type {any} */ ([...this.#book.parts.values()].find((p) => p.notes.length))?.id ?? "");
    this.sheet.redraw();
  }

  // --- what is done -----------------------------------------------------------------------------------------------------------------

  /** A change: what was there can come back. @param {any} piece @param {Picked | null} [pick] The note that is picked afterwards. */
  #change(piece, pick = null) {
    const was = this.#book.piece;
    const [from] = [this.sheet.from];
    if (!this.#book.change(piece)) return this.sheet.tell(t("notes.full"));
    this.#history.keep(was);
    this.picked = pick;
    if (!this.#book.count) return this.#empty();
    this.sheet.go(pick ? Math.floor(pick.note.beat / BAR) : from);
    this.sheet.keep();
  }

  /** The last note went: there is nothing to change any more but the change itself. */
  #empty() {
    this.sheet.keep();
    this.sheet.redraw();
  }

  /** One note in place of another. @param {Picked} at @param {import("./notes.js").Note | null} note @param {boolean} [heard] */
  #instead({ part, note: was }, note, heard = true) {
    const notes = part.notes.filter((n) => n !== was);
    if (note) notes.push(note);
    const made = { ...part, notes: notes.sort((a, b) => a.beat - b.beat) };
    const { parts } = this.#book.piece;
    this.#change({ parts: parts.map((p) => (p === part ? made : p)) }, note && { part: made, note });
    if (!note) return;
    this.#long = note.beats;
    if (heard) this.#hear();
  }

  #hear() {
    if (this.picked && !this.sheet.player.playing) this.sheet.preview(this.picked.part, this.picked.note);
  }

  /** A drum has no pitch: it goes to the next one's row. @param {Picked} at @param {number} way */
  #row({ part, note }, way) {
    const rows = this.sheet.rowsOf(part);
    const i = rows.findIndex((r) => r.name === noteName(part, note, this.sheet.flat));
    const to = rows[i - way];
    return to ? { ...note, ...to.note } : note;
  }

  /** @param {string | undefined} act */
  act(act) {
    const { sheet, picked, bars } = this;
    const book = this.#book;
    if (act === "done") return this.done();
    if (act === "play") return sheet.play();
    if (act === "undo") {
      const was = this.#history.back();
      if (!was) return;
      this.picked = null;
      book.change(was);
      sheet.keep();
      sheet.redraw();
      return announce(t("change.undone"));
    }
    if (act === "next") return this.#next();
    if (this.page === "note") {
      if (!picked) return;
      const { note } = picked;
      if (act === "delete") return this.#instead(picked, null);
      if (act === "up" || act === "down") return this.#instead(picked, note.drum ? this.#row(picked, act === "up" ? 1 : -1) : raised(note, act === "up" ? 1 : -1));
      if (act === "back" || act === "on") return this.#instead(picked, moved(note, act === "on" ? 1 : -1));
      if (act === "shorter" || act === "longer") return this.#instead(picked, longer(note, act === "longer" ? 1 : -1));
    }
    if (this.page === "bars" && bars) {
      const [from, to] = [bars.from * BAR, (bars.to + 1) * BAR];
      const { piece } = book;
      const { ids } = sheet;
      if (act === "more") {
        this.bars = { from: bars.from, to: Math.min(sheet.count - 1, bars.to + 1) };
        if (this.bars.to >= sheet.from + sheet.shown) sheet.go(this.bars.to);
        return sheet.redraw();
      }
      if (act === "copy") {
        this.#copied = copyBars(piece, from, to, ids);
        this.#say(t("change.copied"));
        return this.#able();
      }
      if (act === "put" && this.#copied) return this.#change(putBars(piece, this.#copied, from));
      if (act === "repeat") {
        this.#change(repeatBars(piece, from, to, ids));
        const long = bars.to - bars.from + 1;
        this.bars = { from: bars.from + long, to: bars.to + long };
        sheet.go(this.bars.from);
        return sheet.redraw();
      }
      if (act === "remove") {
        this.#change(removeBars(piece, from, to, ids));
        this.bars = { from: Math.min(bars.from, sheet.count - 1), to: Math.min(bars.from, sheet.count - 1) };
        return sheet.redraw();
      }
      if (act === "up" || act === "down") return this.#change(changeBars(piece, from, to, ids, (n) => raised(n, act === "up" ? 1 : -1)));
      if (act === "tidy") return this.#change(tidyBars(piece, from, to, ids));
    }
    if (this.page === "part") {
      const part = this.#part;
      if (!part) return;
      const { parts } = book.piece;
      if (act === "away") {
        this.#change({ parts: parts.filter((p) => p !== part) });
        return sheet.redraw();
      }
      if (act === "louder" || act === "softer") this.#change({ parts: parts.map((p) => (p === part ? { ...p, notes: p.notes.map((n) => louder(n, act === "louder" ? 1.15 : 1 / 1.15)) } : p)) });
    }
  }

  /** The part that is chosen. */
  get #part() {
    return this.sheet.ids ? this.#book.parts.get(this.sheet.ids[0]) : undefined;
  }

  /** Another sound plays the part, here and in the files. @param {string} id */
  #plays(id) {
    const part = this.#part;
    if (!part) return;
    const { parts } = this.#book.piece;
    const { rig } = this.#book;
    const desk = [...rig.modules.values()].find((m) => m.type === "instrument");
    const module = desk?.id ?? part.module;
    const others = parts.filter((p) => p !== part);
    const free = (/** @type {string} */ name, /** @type {(p: any) => string} */ of) => { let out = name; for (let n = 2; others.some((p) => of(p) === out); n++) out = `${name} ${n}`; return out; };
    const made = { ...part, id: free(`${module}|${id}`, (p) => p.id), module, sound: id, name: free(SOUND_NAMES[id], (p) => p.name) };
    this.#change({ parts: parts.map((p) => (p === part ? made : p)) });
    this.sheet.choose(made.id);
    if (desk) rig.set(desk.id, "sound", id); // what plays it is on the desk too
  }

  /** The next note is picked, or the first one of the page. */
  #next() {
    const { sheet } = this;
    const all = sheet.drawn.flatMap(({ part }) => part.notes.map((note) => ({ part, note }))).sort((a, b) => a.note.beat - b.note.beat || (b.note.hz ?? 0) - (a.note.hz ?? 0));
    const at = all.findIndex((p) => p.note === this.picked?.note);
    const next = at < 0 ? (all.find((p) => p.note.beat >= sheet.from * BAR) ?? all[0]) : all[(at + 1) % all.length];
    if (!next) return;
    this.#pick(next);
  }

  /** @param {Picked} at */
  #pick(at) {
    this.picked = at;
    this.#long = at.note.beats;
    this.sheet.go(Math.floor(at.note.beat / BAR));
    this.sheet.redraw();
    this.#hear();
  }

  // --- by finger, mouse and keyboard ----------------------------------------------------------------------------------------------------

  /** Where something is on the picture: its bar and beat, and the row under it. @param {PointerEvent} e */
  #place(e) {
    const svg = /** @type {SVGSVGElement} */ (this.sheet.page.querySelector("svg"));
    const box = svg.getBoundingClientRect();
    const k = box.width / svg.viewBox.baseVal.width || 1;
    const [x, y] = [(e.clientX - box.left) / k, (e.clientY - box.top) / k];
    const beat = ((x - LEFT) / (svg.viewBox.baseVal.width - LEFT)) * this.sheet.shown * BAR + this.sheet.from * BAR;
    return { x, y, beat, px: (svg.viewBox.baseVal.width - LEFT) / (this.sheet.shown * BAR) };
  }

  /** The note that is meant, and whether its end is. @param {{ x: number, y: number }} at @param {number} reach */
  #under({ x, y }, reach) {
    let best = null;
    for (const rect of this.sheet.page.querySelectorAll(".nt-note")) {
      const [l, top, w, h] = ["x", "y", "width", "height"].map((a) => Number(rect.getAttribute(a)));
      const far = Math.hypot(Math.max(0, l - x, x - l - w), Math.max(0, top - y, y - top - h));
      if (far > reach || (best && far >= best.far)) continue;
      const { part, n } = /** @type {any} */ (/** @type {HTMLElement} */ (rect).dataset);
      const of = this.sheet.drawn[part].part;
      best = { far, rect, part: of, note: of.notes[n], end: x > l + Math.max(w * 0.5, w - END) && w > END };
    }
    return best;
  }

  /** @param {PointerEvent} e */
  #down(e) {
    if (e.button || this.#drag) return;
    const at = this.#place(e);
    const finger = e.pointerType !== "mouse";
    const note = this.page === "note" ? this.#under(at, finger ? REACH.touch : REACH.mouse) : null;
    // a finger first picks, then draws: until then it may also move the page
    const draws = !!note && (!finger || note.note === this.picked?.note);
    this.#drag = { at, note, draws, went: false, id: e.pointerId, made: null };
    if (this.page === "bars") this.#over(at, at);
    if (!draws) return;
    this.sheet.page.setPointerCapture(e.pointerId);
    e.preventDefault();
    this.sheet.page.focus({ preventScroll: true });
  }

  /** @param {PointerEvent} e */
  #move(e) {
    const d = this.#drag;
    if (e.pointerId !== d.id) return;
    const at = this.#place(e);
    if (Math.hypot(at.x - d.at.x, at.y - d.at.y) > TAP) d.went = true;
    if (this.page === "bars") return this.#over(d.at, at);
    if (!d.went || !d.draws) return;
    const { note, part, rect, end } = d.note;
    const steps = Math.round((at.beat - d.at.beat) / STEP);
    if (end) d.made = lasting(note, Math.round((note.beats + steps * STEP) / STEP) * STEP);
    else {
      d.made = steps ? moved(note, steps) : note;
      const cell = [...this.sheet.page.querySelectorAll(".nt-cell")].find((c) => this.sheet.drawn[/** @type {any} */ (c).dataset.part].part === part && at.y >= Number(c.getAttribute("y")) && at.y < Number(c.getAttribute("y")) + Number(c.getAttribute("height")));
      const row = cell && this.sheet.rowsOf(part).find((r) => r.name === /** @type {any} */ (cell).dataset.row);
      if (row && row.name !== noteName(part, note, this.sheet.flat)) d.made = note.drum ? { ...d.made, ...row.note } : raised(d.made, row.note.key - Math.round(69 + 12 * Math.log2(/** @type {number} */ (note.hz) / 440)));
      if (cell) rect.setAttribute("y", String(Number(cell.getAttribute("y")) + 3));
    }
    rect.setAttribute("x", String(LEFT + (d.made.beat - this.sheet.from * BAR) * at.px + 1));
    rect.setAttribute("width", String(Math.max(4, d.made.beats * at.px - 2)));
    this.sheet.page.querySelector(".nt-hold")?.remove();
    if (d.said !== d.made.hz + d.made.drum && !end) this.sheet.preview(part, d.made);
    d.said = d.made.hz + d.made.drum;
  }

  /** @param {PointerEvent} e */
  #up(e) {
    const d = this.#drag;
    if (e.pointerId !== d.id) return;
    this.#drag = null;
    if (d.draws && d.made) return this.#instead({ part: d.note.part, note: d.note.note }, d.made, false);
    if (d.went) return;
    if (d.note) return this.#pick({ part: d.note.part, note: d.note.note });
    if (this.page === "note" && d.at.x >= LEFT && d.at.beat < this.sheet.count * BAR) this.#add(d.at);
  }

  /** The bars from one place to another are picked. @param {{ x: number, beat: number }} a @param {{ x: number, beat: number }} b */
  #over(a, b) {
    if (a.x < LEFT) return;
    const [one, two] = [a, b].map(({ beat }) => Math.max(this.sheet.from, Math.min(this.sheet.count - 1, this.sheet.from + this.sheet.shown - 1, Math.floor(beat / BAR))));
    this.bars = { from: Math.min(one, two), to: Math.max(one, two) };
    this.drawn();
  }

  /** A new note where somebody tapped. @param {{ x: number, y: number, beat: number, px: number }} at */
  #add(at) {
    const cell = /** @type {any} */ ([...this.sheet.page.querySelectorAll(".nt-cell")].find((c) => at.y >= Number(c.getAttribute("y")) && at.y < Number(c.getAttribute("y")) + Number(c.getAttribute("height"))));
    if (!cell) return;
    const { part } = this.sheet.drawn[cell.dataset.part];
    const row = this.sheet.rowsOf(part).find((r) => r.name === cell.dataset.row);
    if (!row) return;
    const step = at.px >= 48 ? STEP : 0.5; // as fine as a finger can tell
    const note = { beat: Math.max(0, Math.floor(at.beat / step) * step), beats: row.note.drum ? STEP : Math.max(STEP, this.#long), velocity: 0.8, ...row.note };
    const made = { ...part, notes: [...part.notes, note].sort((a, b) => a.beat - b.beat) };
    this.#change({ parts: this.#book.piece.parts.map((p) => (p === part ? made : p)) }, { part: made, note });
    this.#hear();
  }

  /** @param {KeyboardEvent} e */
  #typed(e) {
    if (!this.on || /** @type {HTMLElement} */ (e.target).closest("select, input")) return;
    const act = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" ? "undo" : e.ctrlKey || e.metaKey || e.altKey || this.page !== "note" || document.activeElement !== this.sheet.page ? "" : TYPED[e.key];
    if (!act) return;
    e.preventDefault();
    this.act(act);
  }

  // --- what is seen ------------------------------------------------------------------------------------------------------------------------

  /** @param {string} text */
  #say(text) {
    if (this.said.textContent !== text) this.said.textContent = text;
  }

  /** What is picked, in words. */
  #words() {
    if (this.page === "bars" && this.bars) {
      const [from, to] = [this.bars.from + 1, this.bars.to + 1];
      return from === to ? t("change.said.bar", { from }) : t("change.said.bars", { from, to });
    }
    if (this.page === "part") return t("change.said.part", { name: this.#part?.name ?? "" });
    if (!this.picked) return t("change.hint");
    const { part, note } = this.picked;
    return t("change.said.note", { name: noteName(part, note, this.sheet.flat), bar: Math.floor(note.beat / BAR + 1e-6) + 1, beat: num(Math.round(((note.beat % BAR) + 1) * 100) / 100), beats: num(Math.round(note.beats * 100) / 100) });
  }

  #able() {
    const can = (/** @type {string} */ name, /** @type {boolean} */ is) => { for (const key of this.box.querySelectorAll(`[data-change="${name}"]`)) key.disabled = !is; };
    for (const name of ["up", "down", "back", "on", "shorter", "longer", "delete"]) can(name, this.page === "bars" || !!this.picked);
    can("undo", this.#history.size > 0);
    can("put", !!this.#copied);
    for (const key of this.box.querySelectorAll('[data-change="play"]')) key.textContent = t(this.sheet.player.playing ? "notes.play.stop" : "notes.play");
    const part = this.#part;
    this.sound.parentElement.hidden = part?.role === "drums";
    if (part && this.sound.value !== part.sound) this.sound.value = part.sound;
  }

  /** The page was drawn anew: what is picked is marked on it. */
  drawn() {
    if (!this.on) return;
    const { sheet } = this;
    for (const el of sheet.page.querySelectorAll(".nt-hold, .nt-sel")) el.remove();
    this.#able();
    this.#say(this.#words());
    const svg = sheet.page.querySelector("svg");
    if (!svg) return;
    if (this.page === "bars" && this.bars) {
      const px = (svg.viewBox.baseVal.width - LEFT) / sheet.shown;
      const [from, to] = [Math.max(this.bars.from, sheet.from) - sheet.from, Math.min(this.bars.to + 1, sheet.from + sheet.shown) - sheet.from];
      if (to > from) sheet.page.insertAdjacentHTML("beforeend", `<i class="nt-sel" style="left:${LEFT + from * px}px;width:${(to - from) * px}px"></i>`);
      return;
    }
    if (!this.picked) return;
    const p = sheet.drawn.findIndex((d) => d.part === this.picked?.part);
    const rect = p < 0 ? null : svg.querySelector(`.nt-note[data-part="${p}"][data-n="${this.picked.part.notes.indexOf(this.picked.note)}"]`);
    if (!rect) return;
    rect.classList.add("nt-picked");
    const [x, y, w, h] = ["x", "y", "width", "height"].map((a) => Number(rect.getAttribute(a)));
    // a place a finger can hold: the page does not move under it
    sheet.page.insertAdjacentHTML("beforeend", `<i class="nt-hold" style="left:${x - 12}px;top:${y + h / 2 - 22}px;width:${Math.max(44, w + 24)}px"></i>`);
    const roll = sheet.roll.getBoundingClientRect();
    const seen = rect.getBoundingClientRect();
    if (seen.top < roll.top || seen.bottom > roll.bottom) rect.scrollIntoView({ block: "center" });
  }
}
