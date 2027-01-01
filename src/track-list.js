// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The person's songs: <pd-tracks>, in the sheet that opens from a song's deck (Pick a song, Another song). On top stand the search
// and Add songs (the device's own file picker, which reaches a memory card or a USB drive too; files and folders may be dropped on
// it as well); under them every song, one a row: a tap puts it on the deck the sheet was opened from. A row says how well the song
// goes with the one that leads: its speed, and how the keys stand. It sends "pd-load" { id, deck } and leaves the loading to the
// page. It shows what the model (tracks.js) holds and asks the device module what this browser can do.
// Order and lists (data-tidy) opens what is needed less often:
//   - the order (when added, name, tempo, key, length; either way round), and Fits: only the songs that go with what a deck plays;
//   - the person's own lists (crates): one is shown at a time, or all; New, Rename, Delete (a second press); the chosen songs are
//     added to a list or taken out of the one shown;
//   - a folder; the Keep switch, the copies kept on this device with their size and the room left, and whether the browser has
//     promised to keep them (in words, from what the browser says, never from its name); copies kept or freed on purpose;
//   - a box on every row, to choose songs and remove them.
// What the person chose for the list (its order, the list shown, the Keep switch) is sent as "pd-library" for the page
// to keep on the device; the search and Fits are this visit's. Every control is a plain element of the browser (a
// select, a box, a field, a key), so keys, a mouse and a finger work each the same way. A row is made once and written
// again only when what it shows has changed, so a list of hundreds of songs stays quick. The focus is moved with the
// press that asks for it, never a moment later, when the person may have gone on.

import { announce, say } from "@chethandvg/design-system";
import { TEMPO_RANGE } from "@chethandvg/design-system/units.js";
import { sayFacts } from "./analysis.js";
import { MUSIC_EXTENSIONS, VIDEO_EXTENSIONS, capabilities } from "./device.js";
import { SORTS, fitOf, matches, order, query } from "./library.js";
import { att, both, esc, html, joined, t, words } from "./text.js";
import { filesOfEntry } from "./tracks.js";
import { twice } from "./twice.js";
import { sayBytes, sayKey } from "./units.js";

/** @typedef {import("./tracks.js").Tracks} Tracks */
/** @typedef {import("./tracks.js").Entry} Entry */
/** @typedef {NonNullable<ReturnType<typeof fitOf>>} Fit */
/**
 * What the person chose for the list, kept on the device.
 * @typedef {object} View
 * @property {import("./library.js").Sort} sort
 * @property {boolean} down The order turned round.
 * @property {string} crate The list shown: a crate's id, or "" for all tracks.
 * @property {boolean} keep The Keep switch.
 */
/** What a deck plays, for Fits: its letter, its track, and the tempo and key it plays at. @typedef {import("./library.js").Facts & { letter: string, id: string, name: string }} Playing */

const dotted = (/** @type {readonly string[]} */ extensions) => extensions.map((e) => `.${e}`);
const ACCEPT = ["audio/*", "video/*", ...dotted(MUSIC_EXTENSIONS)].join(",");
/** The orders by name, as the Sort choice says them. */
const SORT_WORDS = words({ added: "library.sort.added", name: "library.sort.name", tempo: "library.sort.tempo", key: "library.sort.key", length: "library.sort.length" });
/** A song whose speed has to change by no more than this goes well with the other: nobody hears the change. */
const WELL = 0.04;

export class PdTracks extends HTMLElement {
  /** @type {Tracks | null} */
  #tracks = null;
  /** @type {{ id: string, letter: string }[]} */
  #decks = [];
  /** @type {Map<string, string[]>} track id -> letters of the decks that hold it */
  #onDeck = new Map();
  /** @type {View} */
  #view = { sort: "added", down: false, crate: "", keep: false };
  /** Fits, for this visit: "" (off), "lead" (the deck that leads) or a deck's id. */
  #fits = "";
  /** The model has read what is kept: until then a list chosen on an earlier visit is not there to show yet. */
  #opened = false;
  /** @type {import("./library.js").Word[]} the search, as typed this visit */
  #words = [];
  /** @type {Map<string, { li: HTMLLIElement, box: HTMLInputElement, sig: string }>} each track's row, made once, with its box and what it was last written from */
  #rows = new Map();
  /** @type {Map<string, Fit>} in Fits: how each shown track fits */
  #fit = new Map();
  /** @type {Map<HTMLSelectElement, string>} what each choice's options were last made from */
  #options = new Map();
  #roomAsked = false;
  #roomAgain = false;
  #fullSaid = false;
  /** "" or what the name being typed is for: a new list, or the id of the one renamed. */
  #naming = "";
  /** @type {import("./analysis.js").Analyses | null} each track's analysis: its row says how far it is */
  analyses = null;
  /** What a deck plays, for Fits ("lead": the deck that leads); null when it holds no analysed track. The page gives it. @type {(which: string) => Playing | null} */
  playing = () => null;
  /** @type {Record<string, any>} */
  parts = {};
  caps = capabilities();

  connectedCallback() {
    if (this.parts.list) return;
    const caps = this.caps;
    const folder = caps.folderPicker || caps.folderInput;
    const key = (/** @type {string} */ name, /** @type {import("./text.js").TextKey} */ text, more = "") => `<button type="button" class="pd-key" name="${name}"${more}>${html(text)}</button>`;
    const field = (/** @type {import("./text.js").TextKey} */ text, /** @type {string} */ control) => `<label class="pd-lib-field"><span>${html(text)}</span>${control}</label>`;
    this.classList.add("pd-tracks");
    this.innerHTML = `<div class="pd-tr-top"><input type="search" name="search" ${att("placeholder", "library.search")} ${att("aria-label", "library.search.how")} autocomplete="off" spellcheck="false"><button type="button" class="pd-cap" name="files"><span>${html("tracks.add.files")}</span></button></div>
      <p class="pd-tr-msg" name="msg" hidden></p>
      <div class="pd-roll pd-list">
        <div class="pd-tr-tidy" name="tidyBox" hidden><div class="pd-lib-view" name="viewBox" hidden><div class="pd-lib-bar">${field("library.crate", '<select name="crate"></select>')}${key("newCrate", "library.crate.new")}${key("rename", "library.crate.rename")}${key("dropCrate", "library.crate.delete")}</div>
        <form class="pd-lib-bar" name="naming" hidden><label class="pd-lib-field"><span name="namingSay"></span><input type="text" name="named" maxlength="60" autocomplete="off" required></label><button type="submit" class="pd-key" name="saveCrate">${html("library.crate.save")}</button>${key("unnamed", "library.crate.cancel")}</form>
        <div class="pd-lib-bar">${field("library.sort", '<select name="sort"></select>')}<label class="pd-lib-check"><input type="checkbox" name="down"> ${html("library.sort.down")}</label>${field("library.fits", '<select name="fits"></select>')}</div>
        <p class="pd-tr-note" name="fitSay" hidden></p></div>
      <div class="pd-lib-bar">${folder ? key("folder", "tracks.add.folder") : ""}<span class="pd-tr-folders" name="folders"></span></div>${!caps.folderPicker && caps.folderInput ? `<p class="pd-tr-note">${html("tracks.note.folder")}</p>` : ""}
      <div class="pd-lib-room" name="roomBox"${caps.keepCopies ? "" : " hidden"}><label class="pd-lib-check"><input type="checkbox" name="keep"> ${html("library.keep")}</label>
        <p class="pd-tr-note">${html("library.keep.how")}</p><p class="pd-tr-note" name="room"></p><p class="pd-tr-note" name="lasting"></p></div>
      <div class="pd-tr-tools" name="tools" hidden><label class="pd-tr-all"><input type="checkbox" name="all"> ${html("tracks.choose.all")}</label>
        <span class="pd-lib-bar" name="toBox">${field("library.to", '<select name="to"></select>')}${key("toCrate", "library.to.add", " disabled")}</span>${caps.keepCopies ? `${key("keepChosen", "library.keep.chosen", " disabled")}${key("freeChosen", "library.free.chosen", " disabled")}` : ""}
        ${key("outChosen", "library.out.chosen", " disabled")}${key("chosen", "tracks.remove.chosen", " disabled")}${key("clear", "tracks.remove.all")}</div></div>
      <ul class="pd-tr-list" name="list"></ul>
      <p class="pd-tr-empty" name="empty">${html(folder ? "tracks.empty.folder" : "tracks.empty")}</p>
      <p class="pd-tr-empty" name="none" hidden>${html("library.none")}</p>
      <div class="pd-tr-drop" aria-hidden="true">${html("tracks.drop")}</div>
      <input type="file" name="pick" multiple accept="${ACCEPT}" hidden><input type="file" name="pickDir" webkitdirectory hidden><input type="file" name="pickOne" accept="${ACCEPT}" hidden></div>
      <div class="pd-tr-foot"><span class="pd-tr-count" name="count"></span><button type="button" class="pd-key" name="tidy" aria-expanded="false">${html("tracks.tidy")}</button></div>`;
    for (const node of this.querySelectorAll("[name]")) this.parts[/** @type {string} */ (node.getAttribute("name"))] = node;
    const p = this.parts;
    p.tidy.addEventListener("click", () => this.tidy(p.tidyBox.hidden));
    p.files.addEventListener("click", () => this.#pickFiles());
    p.folder?.addEventListener("click", () => this.#pickFolder());
    p.pick.addEventListener("change", () => this.#fromInput(p.pick));
    p.pickDir.addEventListener("change", () => this.#fromInput(p.pickDir));
    p.pickOne.addEventListener("change", () => this.#fromInput(p.pickOne, this.dataset.finding));
    p.all.addEventListener("change", () => {
      for (const box of this.#boxes()) box.checked = p.all.checked;
      this.#chosen();
    });
    p.chosen.addEventListener("click", () => this.#remove(this.#chosenIds()));
    p.clear.addEventListener("click", () => this.#clear());
    p.list.addEventListener("change", () => this.#chosen());
    p.list.addEventListener("click", (/** @type {MouseEvent} */ e) => this.#act(/** @type {HTMLElement} */ (e.target).closest("button")));
    p.folders.addEventListener("click", (/** @type {MouseEvent} */ e) => this.#useFolder(/** @type {HTMLElement} */ (e.target).closest("button")));
    // --- the Library's own controls: each changes what the person chose (the view), which the page keeps ---
    this.#setOptions(p.sort, SORTS.map((s) => [s, SORT_WORDS[s]]), this.#view.sort);
    p.keep.addEventListener("change", () => {
      if (this.#tracks) this.#tracks.keepNew = p.keep.checked;
      this.#chose({ keep: p.keep.checked });
    });
    p.down.addEventListener("change", () => this.#chose({ down: p.down.checked }));
    // a choice tells its new value as it is made ("input") and when it is settled ("change"); which of the two a browser sends
    // for a key press on a closed choice differs, so both are heard, and a value already taken does nothing
    for (const type of ["input", "change"]) {
      p.crate.addEventListener(type, () => this.#chose({ crate: p.crate.value }));
      p.sort.addEventListener(type, () => this.#chose({ sort: p.sort.value }));
      p.fits.addEventListener(type, () => {
        if (this.#fits === p.fits.value) return;
        this.#fits = p.fits.value;
        this.render();
      });
    }
    p.search.addEventListener("input", () => {
      this.#words = query(p.search.value);
      this.render();
    });
    p.to.addEventListener("change", () => this.#chosen());
    p.newCrate.addEventListener("click", () => this.#name("new"));
    p.rename.addEventListener("click", () => this.#name(this.#view.crate));
    p.unnamed.addEventListener("click", () => this.#named(false));
    p.naming.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      this.#named(true);
    });
    p.naming.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => e.key === "Escape" && this.#named(false));
    p.dropCrate.addEventListener("click", () => this.#dropCrate());
    p.toCrate.addEventListener("click", () => this.#toCrate());
    p.outChosen.addEventListener("click", () => this.#out(this.#chosenIds()));
    p.keepChosen?.addEventListener("click", () => this.#keepChosen());
    p.freeChosen?.addEventListener("click", () => this.#freeChosen());
    // Dropping files or folders anywhere on the list adds them.
    this.addEventListener("dragover", (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      this.toggleAttribute("data-drop", true);
    });
    this.addEventListener("dragleave", (e) => !this.contains(/** @type {Node} */ (e.relatedTarget)) && this.removeAttribute("data-drop"));
    this.addEventListener("drop", (e) => {
      e.preventDefault();
      this.removeAttribute("data-drop");
      if (e.dataTransfer) this.#fromDrop(e.dataTransfer);
    });
  }

  /** Shows or hides what is needed less often: the order, the lists, the copies, the boxes. @param {boolean} on */
  tidy(on) {
    this.parts.tidyBox.hidden = !on;
    this.parts.tidy.setAttribute("aria-expanded", String(on));
    this.toggleAttribute("data-tidy", on);
  }

  /** The deck a tap on a song puts it on: the one the sheet was opened from. @param {string} id */
  set deck(id) {
    this.#deck = id;
    this.render();
  }
  get deck() {
    return this.#deck;
  }
  #deck = "deck:A";

  /** The model to show. @param {Tracks} tracks */
  set tracks(tracks) {
    this.#tracks = tracks;
    tracks.keepNew = this.caps.keepCopies && this.#view.keep;
    tracks.addEventListener("change", (e) => this.#changed(/** @type {CustomEvent} */ (e).detail));
    this.render();
    this.room();
  }

  /** The person chose something for the list: it is shown, and sent for the page to keep. @param {Partial<View>} change */
  #chose(change) {
    if (Object.entries(change).every(([name, value]) => this.#view[/** @type {keyof View} */ (name)] === value)) return;
    Object.assign(this.#view, change);
    this.dispatchEvent(new CustomEvent("pd-library", { bubbles: true, detail: { ...this.#view } }));
    this.render();
    if ("keep" in change) this.room();
  }

  get tracks() {
    return /** @type {Tracks} */ (this.#tracks);
  }

  /** What the person chose for the list on an earlier visit (or the device's own start). @param {Partial<View>} kept */
  set view(kept) {
    const v = this.#view;
    if (SORTS.includes(/** @type {any} */ (kept.sort))) v.sort = /** @type {View["sort"]} */ (kept.sort);
    for (const name of /** @type {const} */ (["down", "keep"])) if (typeof kept[name] === "boolean") v[name] = kept[name];
    if (typeof kept.crate === "string") v.crate = kept.crate;
    if (this.#tracks) this.#tracks.keepNew = this.caps.keepCopies && v.keep;
    this.render();
  }

  get view() {
    return { ...this.#view };
  }

  /** Shows what `text` finds; "": everything. @param {string} text */
  find(text) {
    const { search } = this.parts;
    if (search.value === text) return;
    search.value = text;
    search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** The list as it was at `view`, with no search and no Fits: the visitor mode's way back (visitor-mode.js). @param {Partial<View>} view */
  reset(view) {
    this.parts.search.value = "";
    this.#words = [];
    this.#fits = "";
    this.view = view;
  }

  /** What Fits is set to: "" (off), "lead" (the deck that leads) or a deck's id. */
  get fits() {
    return this.#fits;
  }

  /** The decks a track can be loaded onto (the level's). @param {{ id: string, letter: string }[]} decks */
  set decks(decks) {
    this.#decks = decks;
    this.render();
  }

  /** Which decks hold which track, shown on its row. @param {Map<string, string[]>} map */
  set onDeck(map) {
    this.#onDeck = map;
    this.render();
  }

  /** A message on the list (also said by the screen reader). @param {string} text */
  tell(text) {
    const { msg } = this.parts;
    msg.textContent = text;
    msg.hidden = !text;
    if (!text) return;
    announce(text);
    this.dispatchEvent(new CustomEvent("pd-said", { bubbles: true, detail: { text } })); // where the sheet is closed the page shows it
  }

  /** A change of the model. @param {{ what: string, id?: string, n?: number }} detail */
  #changed({ what, id, n }) {
    const tracks = this.tracks;
    if (what === "keeping") {
      // a copy's share: only its row is written again
      const row = this.#rows.get(/** @type {string} */ (id));
      const e = tracks.list.get(/** @type {string} */ (id));
      if (row?.li.isConnected && e) this.#fill(row, e);
      return;
    }
    if (what === "open") this.#opened = true;
    if (what === "lost") this.tell(t("library.lost", { n: /** @type {number} */ (n) }));
    if (what === "kept" && id) {
      // the room ran out: said once, until a copy is kept again
      const full = tracks.unkept.get(id) === "full";
      if (full && !this.#fullSaid) this.tell(t("library.full"));
      this.#fullSaid = full;
    }
    this.render();
    if (["open", "kept", "remove", "lost"].includes(what)) this.room();
  }

  /** @returns {HTMLInputElement[]} */
  #boxes() {
    return [...this.parts.list.querySelectorAll("input[type=checkbox]")];
  }

  /** The tracks chosen, of those shown. */
  #chosenIds() {
    return this.#boxes().filter((b) => b.checked).map((b) => /** @type {string} */ (b.closest("li")?.dataset.id));
  }

  /** The keys that work on the chosen tracks follow how many are chosen. */
  #chosen() {
    const p = this.parts;
    const boxes = this.#boxes();
    const n = boxes.filter((b) => b.checked).length;
    for (const key of [p.chosen, p.outChosen, p.keepChosen, p.freeChosen]) if (key) key.disabled = n === 0;
    p.toCrate.disabled = n === 0 || !p.to.value;
    p.chosen.textContent = n ? t("tracks.remove.chosen.count", { n }) : t("tracks.remove.chosen");
    p.all.checked = boxes.length > 0 && n === boxes.length;
  }

  /**
   * A choice's options, made again only when they have changed (so an open choice is left alone); its value is kept if
   * it is still there, else the first option's.
   * @param {HTMLSelectElement} select @param {(readonly [string, string])[]} options [value, words] @param {string} value
   */
  #setOptions(select, options, value) {
    const made = JSON.stringify(options);
    if (this.#options.get(select) !== made) {
      this.#options.set(select, made);
      select.innerHTML = options.map(([v, text]) => `<option value="${esc(v)}">${esc(text)}</option>`).join("");
    }
    select.value = options.some(([v]) => v === value) ? value : (options[0]?.[0] ?? "");
    return select.value;
  }

  /**
   * The tracks shown, in order: those of the list chosen, found by the search, and with Fits on those that fit what
   * the deck plays (each one's fit is kept for its row). Also says, under the bar, what Fits goes by.
   * @returns {Entry[]}
   */
  #shown() {
    const tracks = this.tracks;
    const { fitSay } = this.parts;
    const view = this.#view;
    const crate = tracks.crates.get(view.crate);
    let entries = crate ? /** @type {Entry[]} */ (crate.ids.map((id) => tracks.list.get(id)).filter(Boolean)) : [...tracks.list.values()];
    if (this.#words.length) entries = entries.filter((e) => matches(e, this.#words));
    this.#fit.clear();
    fitSay.hidden = !this.#fits;
    const lead = this.#fits ? null : this.playing("lead");
    if (lead) for (const e of entries) {
      const fit = e.id === lead.id ? null : fitOf(e, lead);
      if (fit) this.#fit.set(e.id, fit);
    }
    if (this.#fits) {
      const playing = this.playing(this.#fits);
      const deck = this.#decks.find((d) => d.id === this.#fits)?.letter;
      fitSay.textContent = playing ? t("library.fits.say", { deck: playing.letter, facts: sayFacts(playing), range: say.share(TEMPO_RANGE) }) : deck ? t("library.fits.none.deck", { deck }) : t("library.fits.none");
      entries = entries.filter((e) => {
        const fit = playing && e.id !== playing.id ? fitOf(e, playing) : null;
        if (fit) this.#fit.set(e.id, fit);
        return !!fit;
      });
    }
    return order(entries, view.sort, view.down ? -1 : 1);
  }

  /**
   * Draws the list once, at the next frame, however often it is asked meanwhile: for what changes many times at once (each
   * analysis's state, as 500 kept tracks are queued for theirs), where a draw a change would hold the page.
   */
  later() {
    this.#later ||= requestAnimationFrame(() => {
      this.#later = 0;
      this.render();
    });
  }

  #later = 0;

  /** Brings the page in line with the model and the view, keeping each row (and so the focus) that stays. */
  render() {
    const tracks = this.#tracks;
    if (!tracks || !this.parts.list) return;
    const p = this.parts;
    const view = this.#view;
    const n = tracks.list.size;
    // the choices first: the list shown and Fits may have gone (a crate deleted, a deck off the desk)
    const crates = [...tracks.crates.values()];
    const crate = this.#setOptions(p.crate, [["", t("library.crate.option", { name: t("library.crate.all"), n })], ...crates.map((c) => /** @type {const} */ ([c.id, t("library.crate.option", { name: c.name, n: c.ids.length })]))], view.crate);
    if (this.#opened) view.crate = crate;
    this.#setOptions(p.to, crates.map((c) => [c.id, c.name]), p.to.value);
    this.#fits = this.#setOptions(p.fits, [["", t("library.fits.off")], ["lead", t("library.fits.lead")], ...this.#decks.map((d) => /** @type {const} */ ([d.id, t("library.fits.deck", { deck: d.letter })]))], this.#fits);
    p.sort.value = view.sort;
    p.down.checked = view.down;
    p.keep.checked = tracks.keepNew;
    const inCrate = !!view.crate;
    const shown = this.#shown();
    const active = this.contains(document.activeElement) ? /** @type {HTMLElement} */ (document.activeElement) : null;
    let before = /** @type {Element | null} */ (p.list.firstElementChild);
    for (const e of shown) {
      let row = this.#rows.get(e.id);
      if (!row) this.#rows.set(e.id, (row = this.#make(e)));
      this.#fill(row, e);
      if (row.li !== before) p.list.insertBefore(row.li, before);
      before = row.li.nextElementSibling;
    }
    // what is left after them is not shown: it leaves the page, and is not chosen any more
    while (before) {
      const next = before.nextElementSibling;
      const row = this.#rows.get(/** @type {string} */ (/** @type {HTMLElement} */ (before).dataset.id));
      if (row) row.box.checked = false;
      before.remove();
      before = next;
    }
    for (const id of this.#rows.keys()) if (!tracks.list.has(id)) this.#rows.delete(id);
    if (active?.isConnected && document.activeElement !== active) active.focus({ preventScroll: true }); // a row that moved keeps the focus
    p.count.textContent = !n ? "" : shown.length === n ? t("tracks.count", { n }) : t("library.count.shown", { shown: shown.length, n });
    p.empty.hidden = n > 0;
    p.none.hidden = n === 0 || shown.length > 0;
    p.tools.hidden = n === 0;
    p.search.hidden = n === 0;
    p.viewBox.hidden = n === 0 && !crates.length;
    p.toBox.hidden = !crates.length;
    p.rename.hidden = p.dropCrate.hidden = p.outChosen.hidden = !inCrate;
    p.clear.hidden = inCrate; // inside a list, tracks are taken out; Remove all is the whole Library's
    p.folders.innerHTML = tracks.folders.filter((f) => !f.granted).map((f) => `<button type="button" class="pd-key" data-folder="${esc(f.id)}">${html("tracks.folder.again", { folder: f.name })}</button>`).join("");
    this.#chosen();
  }

  /**
   * The room line, read again (the page calls it when the browser has answered a request for lasting storage): the
   * copies kept and their size, the room left, and whether the browser has promised to keep them. One asking at a
   * time; a change that comes meanwhile is read after it.
   */
  async room() {
    if (!this.#tracks || !this.caps.keepCopies || !this.parts.room) return;
    if (this.#roomAsked) return void (this.#roomAgain = true);
    this.#roomAsked = true;
    try {
      do {
        this.#roomAgain = false;
        const { count, used, left, lasting } = await this.#tracks.room();
        const { room, lasting: said } = this.parts;
        room.textContent = joined([count ? t("library.room", { n: count, size: sayBytes(used) }) : t("library.room.none"), Number.isFinite(left) && t("library.room.left", { size: sayBytes(left) })], "kit.sentences.stopped");
        said.textContent = t(lasting === "granted" ? "library.lasting.yes" : "library.lasting.no");
        said.dataset.lasting = lasting;
      } while (this.#roomAgain);
    } finally {
      this.#roomAsked = false;
    }
  }

  /** A track's row, made once. @param {Entry} e */
  #make(e) {
    const li = document.createElement("li");
    li.dataset.id = e.id;
    // the box's label is its target: as large as every other target (--dj-target), the box drawn inside it
    li.innerHTML = `<label class="pd-tr-box"><input type="checkbox" ${att("aria-label", "tracks.choose", { name: e.name })}></label><button type="button" class="pd-tr-go" data-act="load"><span class="pd-tr-name" translate="no"></span><span class="pd-tr-beat"></span><span class="pd-tr-state"></span><span class="pd-tr-len"></span></button>`;
    return { li, box: /** @type {HTMLInputElement} */ (li.querySelector("input")), sig: "" };
  }

  /** Writes a row from its track, when what it shows has changed. @param {{ li: HTMLLIElement, sig: string }} row What #make gave. @param {Entry} e */
  #fill(row, e) {
    const tracks = this.tracks;
    const { li } = row;
    const status = tracks.status(e.id);
    const decks = this.#onDeck.get(e.id) ?? [];
    const a = this.analyses;
    const analysis = a?.state(e.id) ?? "done";
    const share = a?.progress.get(e.id);
    const copy = tracks.copying.get(e.id);
    const unkept = tracks.unkept.get(e.id);
    const fit = this.#fit.get(e.id);
    const out = !!this.#view.crate;
    const pick = status === "missing" || status === "refused";
    const acts = String(out);
    const sig = [e.name, e.seconds, e.bpm, e.tempoSure, e.key, e.keySure, e.stored, e.folder !== undefined, status, decks.join(""), analysis, share, copy, unkept, fit && [fit.rate, fit.times, fit.key, fit.sure].join(), acts].join("|");
    if (row.sig === sig) return;
    row.sig = sig;
    const part = (/** @type {string} */ cls) => /** @type {HTMLElement} */ (li.querySelector(cls));
    part(".pd-tr-name").textContent = e.name.replace(/\.[^.]+$/, ""); // as the decks say it: without its ending
    part(".pd-tr-len").textContent = e.seconds == null ? "" : say.time(e.seconds);
    // its tempo and key once analysed (analysis.js), or how far its analysis is; with Fits, what it takes to fit
    const done = e.bpm === undefined ? "" : !e.bpm ? t("tracks.nobeat") : e.key ? t("tracks.facts", { bpm: Math.round(e.bpm), key: sayKey(e.key) }) : t("tracks.facts.bpm", { bpm: Math.round(e.bpm) });
    // the share counts the peaks; the tempo and the key, the longest step, come after them and give no share
    const running = !share ? t("tracks.analysis.running") : share >= 1 ? t("tracks.analysis.tempo") : t("tracks.analysis.share", { share: say.share(share) });
    const doing = { running, queued: t("tracks.analysis.queued"), failed: t("tracks.analysis.failed"), done: "" }[analysis];
    part(".pd-tr-beat").textContent = joined([done || doing, fit && this.#fitWords(fit)]);
    // where it is: on a deck; its file (to be asked for, or picked again); its copy on this device
    const where = status === "ready" || status === "stored" ? "" : t(status === "kept" ? "tracks.is.kept" : status === "folder" ? "tracks.is.folder" : status === "refused" ? "tracks.is.refused" : e.folder ? "tracks.is.lost" : "tracks.is.missing");
    const kept = copy !== undefined ? t("library.is.keeping", { share: say.share(copy) }) : e.stored !== undefined ? t("library.is.kept") : unkept ? t(unkept === "full" ? "library.is.unkept.full" : "library.is.unkept.error") : "";
    part(".pd-tr-state").textContent = joined([decks.length > 0 && t("tracks.on.deck", { decks: both(decks) }), where, kept]);
    const go = part(".pd-tr-go");
    go.dataset.act = pick ? "find" : "load"; // its file is not at hand: a tap asks for it
    li.toggleAttribute("data-fits", !!fit);
    li.dataset.status = status;
    li.toggleAttribute("data-kept", e.stored !== undefined);
    let keys = /** @type {HTMLElement | null} */ (li.querySelector(".pd-tr-acts"));
    if (keys?.dataset.key === acts) return;
    const focused = !!keys?.contains(document.activeElement); // a key of this row had the focus: its new first key takes it
    keys?.remove();
    keys = document.createElement("span");
    keys.className = "pd-tr-acts";
    keys.dataset.key = acts;
    const { name } = e;
    // inside a list a track is taken out of it; Remove, in the whole Library, takes it off the Library
    const leave = out ? `<button type="button" class="pd-key" data-act="out" ${att("aria-label", "library.out.of", { name })}>${html("library.out")}</button>` : `<button type="button" class="pd-key" data-act="remove" ${att("aria-label", "tracks.remove.of", { name })}>${html("tracks.remove")}</button>`;
    keys.innerHTML = leave;
    li.append(keys);
    if (focused) /** @type {HTMLElement | null} */ (keys.querySelector("button"))?.focus();
  }

  /** How a song goes with the one that leads: its speed change, and how the keys stand. @param {Fit} fit */
  #fitWords(fit) {
    const near = Math.abs(fit.rate - 1) <= WELL;
    return near ? t(fit.key !== "unknown" ? "tracks.fits.well" : "tracks.fits.beat") : t("tracks.fits.far", { change: say.percent(fit.rate - 1) });
  }

  /** A key on a row. @param {HTMLElement | null} key */
  #act(key) {
    const id = key?.closest("li")?.dataset.id;
    if (!key || !id) return;
    const act = key.dataset.act;
    if (act === "load") this.dispatchEvent(new CustomEvent("pd-load", { bubbles: true, detail: { id, deck: this.#deck } }));
    else if (act === "remove") this.#remove([id]);
    else if (act === "out") this.#out([id]);
    else if (act === "find") {
      this.dataset.finding = id;
      this.parts.pickOne.click();
    }
  }

  /**
   * After rows left the list: the focus goes to the row now in the place of the first of them (or the last one), or to
   * "Add files"; not when the person has gone on to another control meanwhile (the rows leave a moment after the
   * press, once the change is kept).
   * @param {number} at @param {Element | null} pressed What had the focus at the press.
   */
  #focusRow(at, pressed) {
    const now = document.activeElement;
    if (now !== pressed && now !== document.body && now?.isConnected) return;
    const left = [...this.parts.list.children];
    const target = left[Math.min(at, left.length - 1)];
    /** @type {HTMLElement | null} */ (target?.querySelector("button") ?? this.parts.files)?.focus();
  }

  /** Where the first of these tracks stands among the rows. @param {string[]} ids */
  #rowAt(ids) {
    return [...this.parts.list.children].findIndex((li) => ids.includes(/** @type {string} */ (/** @type {HTMLElement} */ (li).dataset.id)));
  }

  /** What freed copies say after a removal ("" for none). @param {number} n How many copies were freed. */
  #freedSaid(n) {
    return n > 0 ? t("library.removed.freed", { n }) : "";
  }

  /** @param {string[]} ids */
  async #remove(ids) {
    if (!ids.length) return;
    const name = this.tracks.list.get(ids[0])?.name ?? "";
    const at = this.#rowAt(ids);
    const pressed = document.activeElement;
    const freed = await this.tracks.remove(ids);
    this.tell(joined([ids.length === 1 ? t("tracks.removed.one", { name }) : t("tracks.removed", { n: ids.length }), this.#freedSaid(freed)], "kit.sentences.stopped"));
    this.#focusRow(at, pressed);
  }

  /** "Remove all" asks for a second press within five seconds. */
  async #clear() {
    const n = this.tracks.list.size;
    if (!twice(this.parts.clear, t("tracks.remove.all"), t("tracks.remove.all.again", { n }), t("tracks.remove.all.ask", { n }))) return;
    const freed = await this.tracks.clear();
    this.tell(joined([t("tracks.removed.all", { n }), this.#freedSaid(freed)], "kit.sentences.stopped"));
    this.parts.files.focus();
  }

  // --- the person's own lists --------------------------------------------------------------------------------------

  /** Opens the name field: for a new list ("new"), or for the list `id`, to rename it. @param {string} what */
  #name(what) {
    const p = this.parts;
    const crate = this.tracks.crates.get(what);
    if (what !== "new" && !crate) return;
    this.#naming = what;
    p.namingSay.textContent = crate ? t("library.crate.name.rename", { name: crate.name }) : t("library.crate.name.new");
    p.named.value = crate?.name ?? "";
    p.naming.hidden = false;
    p.named.focus();
    p.named.select();
  }

  /** Closes the name field: with `save`, the list is made or renamed (a name of spaces only is none). @param {boolean} save */
  async #named(save) {
    const p = this.parts;
    const what = this.#naming;
    const name = p.named.value.trim();
    if (!what || (save && !name)) return;
    this.#naming = "";
    p.naming.hidden = true;
    p.namingSay.textContent = p.named.value = ""; // nothing of the name stays in the closed field
    // the focus goes back to the key that opened the field at once, with the press: moved only when the change is kept, a
    // moment later, it would scroll the page under a hand that has gone on
    (what === "new" ? p.newCrate : p.rename).focus();
    if (save && what === "new") {
      const id = await this.tracks.makeCrate(name);
      p.to.value = id; // the chosen tracks would go there
      this.#chosen();
      this.tell(t("library.crate.made", { name }));
    } else if (save) {
      await this.tracks.renameCrate(what, name);
      this.tell(t("library.crate.renamed", { name }));
    }
  }

  /** "Delete list" asks for a second press; the list's tracks stay in the Library. */
  async #dropCrate() {
    const crate = this.tracks.crates.get(this.#view.crate);
    if (!crate) return;
    const { name } = crate;
    if (!twice(this.parts.dropCrate, t("library.crate.delete"), t("library.crate.delete.again", { name }), t("library.crate.delete.ask", { name }))) return;
    this.#chose({ crate: "" }); // all tracks are shown again, and that is kept
    this.parts.crate.focus(); // at once: the key that was pressed is gone with the list
    await this.tracks.dropCrate(crate.id);
    this.tell(t("library.crate.deleted", { name }));
  }

  /** The chosen tracks go into the list chosen beside the key. */
  async #toCrate() {
    const crate = this.tracks.crates.get(this.parts.to.value);
    const ids = this.#chosenIds();
    if (!crate || !ids.length) return;
    const n = await this.tracks.toCrate(crate.id, ids);
    this.tell(n ? t("library.to.added", { n, name: crate.name }) : t("library.to.none", { name: crate.name }));
  }

  /** Takes tracks out of the list shown; they stay in the Library. @param {string[]} ids */
  async #out(ids) {
    const crate = this.tracks.crates.get(this.#view.crate);
    if (!crate || !ids.length) return;
    const at = this.#rowAt(ids);
    const pressed = document.activeElement;
    const n = await this.tracks.outOfCrate(crate.id, ids);
    this.tell(t("library.out.done", { n, name: crate.name }));
    this.#focusRow(at, pressed);
  }

  // --- copies of the chosen tracks, kept or freed on purpose -------------------------------------------------------

  async #keepChosen() {
    const { asked, nofile } = await this.tracks.keep(this.#chosenIds());
    this.tell(joined([asked > 0 && t("library.keeping", { n: asked }), nofile > 0 && t("library.keeping.nofile", { n: nofile }), !asked && !nofile && t("library.keeping.none")], "kit.sentences.stopped"));
  }

  async #freeChosen() {
    const n = await this.tracks.free(this.#chosenIds());
    this.tell(n ? t("library.freed", { n }) : t("library.freed.none"));
  }

  // --- adding ------------------------------------------------------------------------------------------------------

  async #pickFiles() {
    if (!this.caps.filePicker) return this.parts.pick.click();
    try {
      const handles = await /** @type {any} */ (window).showOpenFilePicker({ multiple: true, types: [{ description: t("tracks.picker"), accept: { "audio/*": dotted(MUSIC_EXTENSIONS), "video/*": dotted(VIDEO_EXTENSIONS) } }] });
      const files = await Promise.all(handles.map((/** @type {any} */ h) => h.getFile()));
      this.#added(await this.tracks.add(files, { handles }));
    } catch (err) {
      if (/** @type {Error} */ (err)?.name !== "AbortError") this.parts.pick.click(); // the picker failed: the plain one
    }
  }

  async #pickFolder() {
    if (!this.caps.folderPicker) return this.parts.pickDir.click();
    try {
      const handle = await /** @type {any} */ (window).showDirectoryPicker({ mode: "read" });
      this.tell(t("tracks.folder.reading", { folder: handle.name }));
      this.#added(await this.tracks.addFolder(handle), handle.name);
    } catch (err) {
      if (/** @type {Error} */ (err)?.name !== "AbortError") this.tell(t("tracks.folder.unreadable"));
    }
  }

  /** @param {HTMLButtonElement | null} key */
  async #useFolder(key) {
    const folder = this.tracks.folders.find((f) => f.id === key?.dataset.folder);
    if (!folder) return;
    this.tell(t((await this.tracks.useFolder(folder, true)) ? "tracks.folder.used" : "tracks.folder.refused", { folder: folder.name }));
  }

  /** @param {HTMLInputElement} input @param {string} [finding] the track whose file was asked for */
  async #fromInput(input, finding) {
    const files = [...(input.files ?? [])];
    input.value = "";
    delete this.dataset.finding;
    if (!files.length) return;
    const paths = files.map((f) => /** @type {any} */ (f).webkitRelativePath || f.name);
    const result = await this.tracks.add(files, { paths });
    if (finding && !this.tracks.files.has(finding)) this.tell(t(result.added ? "tracks.other.added" : "tracks.other"));
    else this.#added(result);
  }

  /** Drops: kept handles where the browser gives them, else the entries of dropped folders, else plain files. @param {DataTransfer} dt */
  async #fromDrop(dt) {
    const items = [...dt.items].filter((i) => i.kind === "file");
    const caps = this.caps;
    // Every item must be asked for at once, while the drop is being handled.
    const handles = caps.dropHandles ? items.map((i) => /** @type {any} */ (i).getAsFileSystemHandle()) : [];
    const entries = caps.dropEntries ? items.map((i) => i.webkitGetAsEntry()) : [];
    const plain = [...dt.files];
    const got = (await Promise.all(handles).catch(() => [])).filter(Boolean);
    if (got.length) {
      const files = got.filter((h) => h.kind === "file");
      for (const dir of got.filter((h) => h.kind === "directory")) this.#added(await this.tracks.addFolder(dir), dir.name);
      if (files.length) this.#added(await this.tracks.add(await Promise.all(files.map((h) => h.getFile())), { handles: files }));
    } else if (entries.some((e) => e?.isDirectory)) {
      const files = (await Promise.all(entries.filter(Boolean).map((e) => filesOfEntry(e)))).flat();
      this.#added(await this.tracks.add(files));
    } else this.#added(await this.tracks.add(plain));
  }

  /** @param {{ added: number, found: number, skipped: string[] }} r @param {string} [folder] */
  #added(r, folder) {
    const parts = [];
    if (r.added) parts.push(folder ? t("tracks.added.folder", { n: r.added, folder }) : t("tracks.added", { n: r.added }));
    if (r.found) parts.push(t(r.added ? "tracks.found" : "tracks.found.again", { n: r.found }));
    if (r.skipped.length) parts.push(t("tracks.skipped", { n: r.skipped.length }));
    if (!parts.length) parts.push(folder ? t("tracks.added.none.folder", { folder }) : t("tracks.added.none"));
    this.tell(joined(parts, "kit.sentences.stopped"));
  }
}

customElements.define("pd-tracks", PdTracks);
