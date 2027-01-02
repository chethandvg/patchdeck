// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sheet of written notes (the menu's Written notes, and More of what plays notes): what is played is written down (notes.js),
// shown in two ways, played again (notes-play.js) and saved.
//   Simple        every note a bar in the colour of its pitch, as long as it lasts, with its name beside it
//   Sheet music   the same notes as musicians read them (web-audio-kit's notation.js, drawn by engrave.js)
// Both show as many bars as fit, a page at a time, of one part or of all; a page turns by its keys and by itself as the notes are
// written or played. Write closes the sheet, since now somebody plays; a key at the top of the page says that it is on, and opens it.
// Edit lets what is written be changed by hand (notes-change.js).
// Save gives what is shown: printed (or as a PDF, which every browser's print offers), as a MIDI file for other music programs, or as a
// notes file that this desk reads again. Notes also come by a link that holds them (#notes=, a MIDI file, packed): they stay in the
// address, which no server is sent. What stood in the book before is put aside and comes back by a key.

import { language } from "@chethandvg/design-system/text.js";
import { midiFile, readMidi } from "@chethandvg/web-audio-kit/midi-file.js";
import { abcOf, keyOfScore } from "@chethandvg/web-audio-kit/notation.js";
import { download } from "./download.js";
import { BAR, noteName, rowsOf } from "./notes.js";
import { NotesChange } from "./notes-change.js";
import { barsFor, drawBars, isFlatKey, looksOf, notesIn } from "./notes-draw.js";
import { shutAll } from "./sheet.js";
import { att, esc, html, joined, list, t } from "./text.js";
import { onItsWay, waiting } from "./wait.js";
import "./notes.css";

/** Where the book is kept on the device (store.js, settings), and the one that stood there before a file, a link or a new page took its place. */
const KEPT = "notes";
const BEFORE = "notes.before";
/** What an address with notes in it begins its last part with (brought). */
export const LINK = "#notes=";
/** For an instrument that is still on its way the player waits this long at most (ms). */
const WAIT_MS = 8000;
/** While notes are written the view follows at most this often (ms). */
const AGAIN_MS = 250;
/** The second tap of New page comes within this time (ms). */
const SURE_MS = 3000;
/** The largest notes file that is read. */
const MOST_BYTES = 8 * 2 ** 20;

export class NotesSheet {
  /** The first bar shown, from 0. */
  #bar = 0;
  /** What was drawn last, as text; the same is not drawn again. */
  #drawn = "";
  #timer = 0;
  #frame = 0;
  #sure = 0;
  /** @type {Promise<typeof import("./engrave.js")> | null} */
  #engraver = null;

  /**
   * @param {{ dialog: HTMLDialogElement, saves: HTMLDialogElement, lamp: HTMLElement, book: import("./notes.js").NoteBook, player: import("./notes-play.js").NotePlayer,
   *   start: () => Promise<unknown>, tell: (text: string) => void, store: { get: (s: any, k: string) => Promise<any>, put: (s: any, k: string, v: any) => any } | null, plays: boolean }} o
   *   `store`: where the book is kept; `plays`: this page has the sound (a guest's has not: its notes sound at the host).
   */
  constructor(o) {
    Object.assign(this, o);
    const { dialog, saves, book, player } = o;
    this.dialog = dialog;
    this.saves = saves;
    this.lamp = o.lamp;
    this.book = book;
    this.player = player;
    this.start = o.start;
    this.tell = o.tell;
    this.store = o.store;
    const box = /** @type {HTMLElement} */ (dialog.querySelector(".pd-box"));
    box.insertAdjacentHTML("beforeend", `<dj-choice class="pd-tabs" name="view" ${att("label", "notes.view")} value="simple" options="simple:${html("notes.simple")}|sheet:${html("notes.sheet")}"></dj-choice>
      <div class="pd-roll nt-roll"><p class="pd-say nt-none">${html("notes.none")}</p><div class="nt-page" role="img" translate="no" hidden></div></div>
      <footer class="pd-sheet-foot nt-foot"><div class="nt-turn" hidden><button type="button" class="pd-key" name="back" ${att("aria-label", "notes.back")}>‹</button><label class="nt-part"><span class="dj-sr">${html("notes.part")}</span><select name="part"></select></label><output class="nt-bars"></output><button type="button" class="pd-key" name="on" ${att("aria-label", "notes.on")}>›</button></div>
      <div class="nt-keys"><button type="button" class="pd-cap" name="write" data-main><span><b></b></span></button><button type="button" class="pd-cap" name="play"${o.plays ? "" : " hidden"}><span><b></b></span></button><button type="button" class="pd-cap" name="change"><span><b>${html("change.key")}</b></span></button><button type="button" class="pd-cap" data-opens="${esc(saves.id)}"><span><b>${html("notes.save")}</b></span></button></div></footer>`);
    /** @type {HTMLElement} */ (saves.querySelector(".pd-roll")).innerHTML = `<p class="pd-say" data-what></p>
      <div class="nt-acts">${[["print", "notes.print", "notes.print.how"], ["midi", "notes.midi", "notes.midi.how"], ["file", "notes.file", "notes.file.how"]].map(([act, name, how]) => `<button type="button" class="pd-cap nt-act" data-act="${act}"><span><b>${html(/** @type {any} */ (name))}</b><small>${html(/** @type {any} */ (how))}</small></span></button>`).join("")}</div>
      <div class="pd-two"><button type="button" class="pd-key" data-act="open">${html("notes.open")}</button><button type="button" class="pd-key" data-act="clear">${html("notes.clear")}</button></div><button type="button" class="pd-key" data-act="before" hidden>${html("notes.before")}</button><input type="file" accept=".mid,.midi,.json,audio/midi,audio/x-midi,application/json" hidden>`;
    const el = (/** @type {string} */ name) => /** @type {any} */ (box.querySelector(`[name="${name}"]`));
    this.view = el("view");
    this.part = el("part");
    this.keys = { back: el("back"), on: el("on"), write: el("write"), play: el("play"), change: /** @type {any} */ (box.querySelector('button[name="change"]')) };
    this.page = /** @type {HTMLElement} */ (box.querySelector(".nt-page"));
    this.roll = /** @type {HTMLElement} */ (box.querySelector(".nt-roll"));
    this.none = /** @type {HTMLElement} */ (box.querySelector(".nt-none"));
    this.turn = /** @type {HTMLElement} */ (box.querySelector(".nt-turn"));
    this.row = /** @type {HTMLElement} */ (box.querySelector(".nt-keys"));
    this.bars = /** @type {HTMLElement} */ (box.querySelector(".nt-bars"));
    this.file = /** @type {HTMLInputElement} */ (saves.querySelector("input"));

    this.plays = o.plays;
    this.view.addEventListener("input", () => this.show());
    this.part.addEventListener("change", () => {
      if (player.playing) this.#play(player.place); // what plays is what is shown
      this.show();
    });
    this.keys.back.addEventListener("click", () => this.#turn(-1));
    this.keys.on.addEventListener("click", () => this.#turn(1));
    this.keys.write.addEventListener("click", () => this.write());
    this.keys.play.addEventListener("click", () => this.play());
    this.change = new NotesChange(this);
    this.keys.change.addEventListener("click", () => this.change.start());
    dialog.addEventListener("pd-opens", () => requestAnimationFrame(() => this.#opened()));
    dialog.addEventListener("close", () => cancelAnimationFrame(this.#frame));
    addEventListener("resize", () => dialog.open && this.show());
    saves.addEventListener("pd-opens", () => this.#saving());
    saves.addEventListener("click", (e) => this.#act(/** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).closest("[data-act]"))?.dataset.act));
    this.file.addEventListener("change", () => this.#open());
    for (const of of [book, player]) of.addEventListener("change", () => this.#changed());
    /** What was written before, put aside. @type {any} */
    this.before = null;
    /** What was kept is back in the book. */
    this.ready = Promise.all([KEPT, BEFORE].map((name) => Promise.resolve(this.store?.get("settings", name)).catch(() => null))).then(([kept, before]) => {
      book.put(kept);
      this.before = before ?? null;
    });
    addEventListener("pagehide", () => book.writing && this.keep());
    this.#changed();
  }

  /** The book goes to the device. */
  keep() {
    Promise.resolve(this.store?.put("settings", KEPT, this.book.keep())).catch(() => {});
  }

  /** What was written made room for something else, and can be brought back. @param {any} was */
  #aside(was) {
    if (!was) return;
    this.before = was;
    Promise.resolve(this.store?.put("settings", BEFORE, this.before)).catch(() => {});
  }

  /** A piece takes the place of what is written. @param {unknown} score */
  #take(score) {
    this.player.stop();
    const was = structuredClone(this.book.keep());
    this.book.take(score); // throws where it is no piece: then nothing has changed
    this.#aside(was);
    this.#bar = 0;
    this.keep();
  }

  /** Notes that came with the address of the page: they are opened and shown. @param {string} hash @returns {Promise<boolean>} */
  async brought(hash) {
    if (!hash.startsWith(LINK)) return false;
    await this.ready;
    try {
      const packed = Uint8Array.from(atob(hash.slice(LINK.length).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
      const plain = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      /** @type {Uint8Array[]} */
      const parts = [];
      let size = 0;
      for (const reader = plain.getReader(); ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MOST_BYTES) throw new Error("too large");
        parts.push(value);
      }
      this.#take(readMidi(new Uint8Array(await new Blob(/** @type {any} */ (parts)).arrayBuffer())));
    } catch (err) {
      console.warn("Patchdeck: no notes in this link:", err);
      this.tell(t("notes.link.failed"));
      return false;
    }
    this.dialog.dispatchEvent(new CustomEvent("pd-opens"));
    this.dialog.showModal();
    return true;
  }

  /** The parts shown: undefined for all. */
  get ids() {
    return this.part.value && this.book.parts.has(this.part.value) ? [this.part.value] : undefined;
  }

  /** Writing goes on, or it ends. */
  write() {
    const { book, player } = this;
    if (book.writing) {
      book.stop();
      this.keep();
      return this.show();
    }
    player.stop();
    book.start();
    if (!book.writing) return this.tell(t("notes.full"));
    if (!book.title) book.title = t("notes.title.day", { day: new Intl.DateTimeFormat(language(), { dateStyle: "medium" }).format(new Date()) });
    shutAll(); // the menu under it too: now somebody plays
    this.tell(t("notes.writing"));
  }

  play() {
    if (this.player.playing) return this.player.stop();
    this.book.stop();
    this.#play(this.book.before + this.#bar * BAR);
  }

  /** @param {number} from */
  async #play(from) {
    const { player, book } = this;
    try {
      await this.start();
    } catch {
      return; // the page has said why there is no sound
    }
    // an instrument whose sound is still fetched plays in a moment
    const coming = () => /** @type {any[]} */ ([...this.book.rig.modules.values()]).some((m) => m.type === "instrument" && m.on && !m.refused && (m.loading || m.handing || !m.info));
    for (const until = performance.now() + WAIT_MS; coming() && performance.now() < until; ) await new Promise((done) => setTimeout(done, 60));
    const any = player.play(book, this.ids, Math.max(0, from)) || player.play(book, this.ids); // behind the last note: from the start
    if (!any || player.left.length) this.tell(any ? t("notes.left", { names: list(player.left) }) : t("notes.noplayer"));
  }

  #changed() {
    const { book, player } = this;
    this.lamp.hidden = !book.writing && !player.playing;
    this.lamp.toggleAttribute("data-writes", book.writing);
    this.lamp.setAttribute("aria-label", t(book.writing ? "notes.lamp.writes" : "notes.lamp.plays"));
    const says = (/** @type {HTMLElement} */ key, /** @type {string} */ text) => (/** @type {HTMLElement} */ (key.querySelector("b")).textContent = text);
    says(this.keys.write, t(book.writing ? "notes.play.stop" : "notes.write"));
    says(this.keys.play, t(player.playing ? "notes.play.stop" : "notes.play"));
    this.keys.write.setAttribute("aria-pressed", String(book.writing));
    this.keys.play.setAttribute("aria-pressed", String(player.playing));
    this.keys.play.disabled = this.keys.change.disabled = !book.count;
    const parts = [...book.parts.values()].filter((p) => p.notes.length);
    const { value } = this.part;
    this.part.innerHTML = `<option value="">${html("notes.all")}</option>${parts.map((p) => `<option value="${esc(p.id)}" translate="no">${esc(p.name)}</option>`).join("")}`;
    this.part.value = parts.some((p) => p.id === value) ? value : "";
    this.#drawn = "";
    if (this.dialog.open) this.show();
  }

  #opened() {
    if (this.book.writing) this.#bar = Infinity;
    this.show();
    const follow = () => {
      if (!this.dialog.open) return;
      this.#follow();
      this.#frame = requestAnimationFrame(follow);
    };
    cancelAnimationFrame(this.#frame);
    follow();
  }

  /** The bars of the piece as it stands; while it is changed there is an empty one behind it, for more. */
  get count() {
    const { book } = this;
    return Math.max(1, Math.ceil((Math.max(book.end, book.writing ? book.place : 0) - book.before) / BAR - 1e-6)) + (this.change.on ? 1 : 0);
  }

  // what notes-change.js needs of the page
  /** The first bar on the page, from 0, and how many there are on it. */
  get from() {
    return this.#bar;
  }
  get shown() {
    return this.#fits().bars;
  }
  /** Turns to the page with a bar. @param {number} bar */
  go(bar) {
    this.#bar = bar;
    this.redraw();
  }
  redraw() {
    this.#drawn = "";
    this.show();
  }
  /** Shows one part, or all. @param {string} id */
  choose(id) {
    this.part.value = id;
    this.redraw();
  }
  /** The parts on the page, in the order they are drawn. @type {{ part: import("./notes.js").Part }[]} */
  drawn = [];
  /** Whether the piece writes its black keys as flats. */
  flat = false;
  /** @type {import("@chethandvg/web-audio-kit/notation.js").Key} */
  #key = { root: 0, minor: false };
  /** @param {import("./notes.js").Part} part */
  rowsOf(part) {
    return rowsOf(part, this.#key, this.flat);
  }
  /** A note is heard for a moment, where the desk has what plays it. @param {import("./notes.js").Part} part @param {import("./notes.js").Note} note */
  preview(part, note) {
    if (this.plays) this.start().then(() => this.player.sound(part, note), () => {});
  }

  /** How many bars a page has in the view chosen, and how they stand. */
  #fits() {
    const width = this.roll.clientWidth - 16;
    const height = this.roll.clientHeight - 16;
    const parts = this.ids ? 1 : [...this.book.parts.values()].filter((p) => p.notes.length).length;
    if (this.view.value === "simple") {
      return { width, bars: barsFor(width), line: 0 };
    }
    const line = width < 420 ? 2 : width < 760 ? 3 : 4;
    return { width, line, bars: line * Math.min(6, Math.max(1, Math.floor((height - 20) / (64 * parts + 26)))) };
  }

  /** @param {number} way */
  #turn(way) {
    const { bars } = this.#fits();
    this.#bar = Math.max(0, this.#bar + way * bars);
    if (this.player.playing) this.#play(this.book.before + this.#bar * BAR);
    this.show();
  }

  /** The page with what is written or played now is turned to, and the line of now stands at its place. */
  #follow() {
    const { book, player } = this;
    if (!book.writing && !player.playing) return this.page.style.removeProperty("--now");
    const place = (player.playing ? player.place : book.place) - book.before;
    const bar = Math.max(0, Math.floor(place / BAR));
    const { bars } = this.#fits();
    if (book.writing ? performance.now() > this.#timer : bar < this.#bar || bar >= this.#bar + bars) {
      this.#timer = performance.now() + AGAIN_MS;
      this.#bar = bar;
      this.#drawn = book.writing ? "" : this.#drawn;
      this.show();
    }
    this.page.style.setProperty("--now", String(Math.min(1, Math.max(0, (place - this.#bar * BAR) / (bars * BAR)))));
    if (this.view.value === "sheet") for (const el of this.page.querySelectorAll("svg .abcjs-note, svg .abcjs-rest")) el.classList.toggle("nt-now", player.playing && el.classList.contains(`abcjs-mm${bar - this.#bar}`));
  }

  /** Draws the page. */
  show() {
    const { book } = this;
    if (!this.dialog.open) return;
    const any = book.count > 0;
    this.none.hidden = any;
    this.page.hidden = this.turn.hidden = !any;
    if (!any) return;
    const { bars, width, line } = this.#fits();
    const { count } = this;
    this.#bar = Math.floor(Math.min(this.#bar, count - 1) / bars) * bars;
    const from = this.#bar;
    const to = Math.min(count, from + bars);
    this.bars.textContent = t("notes.bars", { from: from + 1, to, last: count });
    this.keys.back.disabled = from === 0;
    this.keys.on.disabled = to >= count;
    const what = [this.view.value, this.part.value, from, bars, width, line].join("|");
    if (what === this.#drawn) return;
    this.#drawn = what;
    this.page.dataset.view = this.view.value;
    const score = book.score(this.ids);
    this.#key = keyOfScore(score);
    const flat = (this.flat = isFlatKey(this.#key)); // whether a black key is a sharp or a flat
    const parts = this.#drawnParts();
    if (this.view.value === "simple") this.page.innerHTML = drawBars(parts, { from, bars, width, height: this.roll.clientHeight - 24, flat, touch: this.change.on });
    else this.#sheet(score, from, bars, width, line);
    this.page.setAttribute("aria-label", this.#words(parts, flat, from, to));
    this.change.drawn();
  }

  /** The parts shown, as they are drawn: their notes counted from the first bar. @returns {import("./notes-draw.js").DrawnPart[]} */
  #drawnParts() {
    const { book, ids } = this;
    const { before } = book;
    const some = [...book.parts.values()].filter((p) => p.notes.length && (!ids || ids.includes(p.id)));
    this.drawn = some.map((part) => ({ part }));
    // one part that is changed has all the rows its notes can go to
    const rows = (/** @type {import("./notes.js").Part} */ part) => (this.change.on && ids ? { rows: this.rowsOf(part).map((r) => ({ name: r.name, height: looksOf(r.note).height })) } : {});
    return some.map((part) => ({ name: part.name, ...rows(part), notes: part.notes.map((n) => ({ beat: n.beat - before, beats: n.beats, velocity: n.velocity, ...looksOf(n), name: (flat) => noteName(part, n, flat) })) }));
  }

  /** What is on the page, in words. @param {readonly import("./notes-draw.js").DrawnPart[]} parts @param {boolean} flat @param {number} from @param {number} to */
  #words(parts, flat, from, to) {
    const says = parts.map((part) => {
      const notes = notesIn(part, from, to);
      return t("notes.part.say", { name: part.name, notes: notes.length ? list(notes.slice(0, 24).map((n) => n.name(flat))) : t("notes.rest") });
    });
    return t("notes.bars.say", { from: from + 1, to, parts: joined(says, "kit.sentences.stopped") });
  }

  /** Counts the drawings of sheet music asked for. */
  #asked = 0;
  /** @param {import("@chethandvg/web-audio-kit/score.js").Score} score @param {number} from @param {number} bars @param {number} width @param {number} line */
  async #sheet(score, from, bars, width, line) {
    // one part is named beside its choice; of more the short names stand before the staves
    const abc = abcOf({ ...score, parts: score.parts.map((p) => ({ ...p, name: p.name.replace(/ \(.*\)$/, "") })) }, { from, bars, perLine: line, title: false, names: score.parts.length > 1 });
    // what was drawn before is not the sheet music. While notes are written down the page is drawn again and again: one loader
    // stands all the while, and only the last of them is drawn
    if (!this.page.querySelector(".pd-wait")) this.page.replaceChildren(waiting(t("notes.sheet.waits")));
    const asked = (this.#asked += 1);
    const draws = await this.#draws().catch(() => null);
    if (asked !== this.#asked || this.view.value !== "sheet") return;
    if (!this.dialog.open) return void (this.#drawn = ""); // drawn when it opens again
    if (!draws) return void (this.page.textContent = t("notes.sheet.unread")); // another page or look tries again
    draws.engrave(this.page, abc, { width, scale: width < 420 ? 0.82 : 1 });
  }

  #draws() {
    return (this.#engraver ??= import("./engrave.js").catch((err) => {
      this.#engraver = null;
      this.tell(t("notes.sheet.unread"));
      throw err;
    }));
  }

  // --- Save ---------------------------------------------------------------------------------------------

  #saving() {
    const { book } = this;
    const [what] = this.saves.querySelectorAll("[data-what]");
    what.textContent = book.count ? t("notes.save.what", { name: this.ids ? /** @type {any} */ (book.parts.get(this.ids[0])).name : t("notes.all"), n: this.count }) : t("notes.save.nothing");
    for (const key of /** @type {NodeListOf<HTMLButtonElement>} */ (this.saves.querySelectorAll("[data-act]"))) key.disabled = !book.count && key.dataset.act !== "open" && key.dataset.act !== "before";
    /** @type {HTMLElement} */ (this.saves.querySelector('[data-act="before"]')).hidden = !this.before;
  }

  /** @param {string | undefined} act */
  #act(act) {
    const { book } = this;
    if (act === "open") return this.file.click();
    if (act === "clear") return this.#clear();
    if (act === "before") return this.#back();
    if (!act || !book.count) return;
    if (act === "print") return void this.print(/** @type {HTMLElement} */ (this.saves.querySelector('[data-act="print"]'))).catch(() => {}); // #draws has said why
    const score = book.score(this.ids);
    if (act === "midi") download("patchdeck-notes.mid", new Blob([/** @type {any} */ (midiFile(score, { programs: book.programs() }))], { type: "audio/midi" }));
    if (act === "file") download("patchdeck-notes.json", new Blob([JSON.stringify(score, null, 1)], { type: "application/json" }));
  }

  /** New page: the second tap does it. */
  #clear() {
    const key = /** @type {HTMLElement} */ (this.saves.querySelector('[data-act="clear"]'));
    const back = () => {
      this.#sure = 0;
      key.textContent = t("notes.clear");
    };
    if (!this.#sure) {
      key.textContent = t("notes.clear.sure");
      this.#sure = window.setTimeout(back, SURE_MS);
      return;
    }
    clearTimeout(this.#sure);
    back();
    this.player.stop();
    this.#aside(structuredClone(this.book.keep()));
    this.book.clear();
    this.#bar = 0;
    this.keep();
    this.saves.close();
  }

  /** What was put aside comes back, and what stands there now is put aside. */
  #back() {
    const { before } = this;
    if (!before) return;
    this.player.stop();
    const now = this.book.keep();
    this.before = now && structuredClone(now);
    Promise.resolve(this.store?.put("settings", BEFORE, this.before)).catch(() => {});
    this.book.clear();
    this.book.put(before);
    this.#bar = 0;
    this.keep();
    this.saves.close();
  }

  /** A file of notes in place of what is written. */
  async #open() {
    const [file] = this.file.files ?? [];
    this.file.value = "";
    if (!file) return;
    try {
      if (file.size > MOST_BYTES) throw new Error("too large");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const midi = String.fromCharCode(...bytes.subarray(0, 4)) === "MThd";
      this.#take(midi ? readMidi(bytes) : JSON.parse(new TextDecoder().decode(bytes)));
      this.saves.close();
    } catch (err) {
      console.warn("Patchdeck: no notes in this file:", err);
      this.tell(t("notes.open.failed"));
    }
  }

  /** The whole piece on paper, in the browser's own print window. */
  /** @param {HTMLElement | null} [key] The key that asked. */
  async print(key = null) {
    const { engrave } = await onItsWay(key, this.#draws());
    document.querySelector(".nt-print")?.remove();
    const paper = document.createElement("div");
    paper.className = "nt-print";
    paper.setAttribute("aria-hidden", "true");
    document.body.append(paper);
    const score = this.book.score(this.ids);
    engrave(paper, abcOf(score, { perLine: score.parts.length > 2 ? 3 : 4 }), { width: 700, scale: 0.9 });
    addEventListener("afterprint", () => paper.remove(), { once: true });
    requestAnimationFrame(() => print());
  }
}
