// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The track list's face: <pd-tracks>. Add files (the device's own file picker reaches a memory card
// or a USB drive too), add a folder, or drop files and folders on the list; choose tracks and remove
// them; load one onto a deck. It shows what the list model (tracks.js) holds and asks the device
// module what this browser can do. It sends "pd-load" { id, deck } and leaves the loading to the page.

import { announce, say } from "@chethandvg/design-system";
import { sayFacts } from "./analysis.js";
import { MUSIC_EXTENSIONS, capabilities } from "./device.js";
import { filesOfEntry } from "./tracks.js";

/** @typedef {import("./tracks.js").Tracks} Tracks */

const ACCEPT = ["audio/*", "video/*", ...MUSIC_EXTENSIONS.map((e) => `.${e}`)].join(",");
const esc = (/** @type {string} */ text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (/** @type {number} */ n, /** @type {string} */ one) => `${n} ${one}${n === 1 ? "" : "s"}`;

export class PdTracks extends HTMLElement {
  /** @type {Tracks | null} */
  #tracks = null;
  /** @type {{ id: string, letter: string }[]} */
  #decks = [];
  /** @type {Map<string, string[]>} track id -> letters of the decks that hold it */
  #onDeck = new Map();
  #armed = 0; // the "Remove all" key waits for a second press until this time
  /** @type {import("./analysis.js").Analyses | null} each track's analysis: its row says how far it is */
  analyses = null;
  /** @type {Record<string, any>} */
  parts = {};
  caps = capabilities();

  connectedCallback() {
    if (this.parts.list) return;
    const caps = this.caps;
    const folder = caps.folderPicker || caps.folderInput;
    this.classList.add("pd-tracks", "dj-shell");
    this.setAttribute("role", "region");
    this.setAttribute("aria-labelledby", "pd-tracks-h");
    this.innerHTML = `<div class="pd-tr-head"><h2 id="pd-tracks-h">Tracks <span class="pd-tr-count" name="count"></span></h2>
      <div class="pd-tr-add"><dj-button name="files" label="Add files"></dj-button>${folder ? `<dj-button name="folder" label="Add a folder"></dj-button>` : ""}</div></div>
      <p class="pd-tr-note">Files are read on this device and never uploaded. Removing a track takes it off this list only: the file is never deleted or changed.${caps.folderPicker ? "" : caps.folderInput ? " A folder added here is read for this visit only." : ""}</p>
      <div class="pd-tr-folders" name="folders"></div>
      <p class="pd-tr-msg" name="msg" hidden></p>
      <div class="pd-tr-tools" name="tools" hidden><label class="pd-tr-all"><input type="checkbox" name="all"> Choose all</label>
        <button type="button" class="pd-key" name="chosen" disabled>Remove chosen</button><button type="button" class="pd-key" name="clear">Remove all</button></div>
      <ul class="pd-tr-list" name="list"></ul>
      <p class="pd-tr-empty" name="empty">No tracks yet. Add files${folder ? " or a folder" : ""}, or drop them here.</p>
      <div class="pd-tr-drop" aria-hidden="true">Drop to add to the list</div>
      <input type="file" name="pick" multiple accept="${ACCEPT}" hidden><input type="file" name="pickDir" webkitdirectory hidden><input type="file" name="pickOne" accept="${ACCEPT}" hidden>`;
    for (const node of this.querySelectorAll("[name]")) this.parts[/** @type {string} */ (node.getAttribute("name"))] = node;
    const p = this.parts;
    p.files.addEventListener("click", () => this.#pickFiles());
    p.folder?.addEventListener("click", () => this.#pickFolder());
    p.pick.addEventListener("change", () => this.#fromInput(p.pick));
    p.pickDir.addEventListener("change", () => this.#fromInput(p.pickDir));
    p.pickOne.addEventListener("change", () => this.#fromInput(p.pickOne, this.dataset.finding));
    p.all.addEventListener("change", () => {
      for (const box of this.#boxes()) box.checked = p.all.checked;
      this.#chosen();
    });
    p.chosen.addEventListener("click", () => this.#remove(this.#boxes().filter((b) => b.checked).map((b) => /** @type {string} */ (b.closest("li")?.dataset.id))));
    p.clear.addEventListener("click", () => this.#clear());
    p.list.addEventListener("change", () => this.#chosen());
    p.list.addEventListener("click", (/** @type {MouseEvent} */ e) => this.#act(/** @type {HTMLElement} */ (e.target).closest("button")));
    p.folders.addEventListener("click", (/** @type {MouseEvent} */ e) => this.#useFolder(/** @type {HTMLElement} */ (e.target).closest("button")));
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

  /** The list model to show. @param {Tracks} tracks */
  set tracks(tracks) {
    this.#tracks = tracks;
    tracks.addEventListener("change", () => this.render());
    this.render();
  }

  get tracks() {
    return /** @type {Tracks} */ (this.#tracks);
  }

  /** The decks a track can be loaded onto (the level's). @param {{ id: string, letter: string }[]} decks */
  set decks(decks) {
    this.#decks = decks;
    for (const li of this.#rows()) li.querySelector(".pd-tr-acts")?.remove();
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
    if (text) announce(text);
  }

  /** @returns {HTMLLIElement[]} */
  #rows() {
    return [...this.parts.list.children];
  }

  /** @returns {HTMLInputElement[]} */
  #boxes() {
    return [...this.parts.list.querySelectorAll("input[type=checkbox]")];
  }

  #chosen() {
    const n = this.#boxes().filter((b) => b.checked).length;
    this.parts.chosen.disabled = n === 0;
    this.parts.chosen.textContent = n ? `Remove ${plural(n, "chosen track")}` : "Remove chosen";
  }

  /** Brings the rows in line with the list, keeping each row (and so the focus) that stays. */
  render() {
    const t = this.#tracks;
    if (!t || !this.parts.list) return;
    const p = this.parts;
    const have = new Map(this.#rows().map((li) => [li.dataset.id, li]));
    let before = /** @type {Element | null} */ (p.list.firstElementChild);
    for (const e of t.list.values()) {
      let li = have.get(e.id);
      have.delete(e.id);
      if (!li) {
        li = document.createElement("li");
        li.dataset.id = e.id;
        // the box's label is its target: as large as every other target (--dj-target), the box drawn inside it
        li.innerHTML = `<label class="pd-tr-box"><input type="checkbox" aria-label="Choose ${esc(e.name)}"></label><span class="pd-tr-name"></span><span class="pd-tr-len"></span><span class="pd-tr-beat"></span><span class="pd-tr-state"></span>`;
      }
      this.#fill(li, e);
      if (li !== before) p.list.insertBefore(li, before);
      before = li.nextElementSibling;
    }
    for (const li of have.values()) li.remove();
    const n = t.list.size;
    p.count.textContent = n ? `(${n})` : "";
    p.empty.hidden = n > 0;
    p.tools.hidden = n === 0;
    p.all.checked = n > 0 && this.#boxes().every((b) => b.checked);
    p.folders.innerHTML = t.folders.filter((f) => !f.granted).map((f) => `<button type="button" class="pd-key" data-folder="${esc(f.id)}">Use the folder “${esc(f.name)}” again</button>`).join("");
    this.#chosen();
  }

  /** @param {HTMLLIElement} li @param {import("./tracks.js").Entry} e */
  #fill(li, e) {
    const t = /** @type {Tracks} */ (this.#tracks);
    const status = t.status(e.id);
    const decks = this.#onDeck.get(e.id) ?? [];
    const state = decks.length ? `On deck ${decks.join(" and ")}` : { ready: "", kept: "Kept: asks to read it again", folder: "In a kept folder", refused: "Its folder was not opened: use the folder again, or pick the file", missing: e.folder ? "Not found in its folder: pick the file again" : "Pick the file again to play it" }[status];
    /** @type {HTMLElement} */ (li.querySelector(".pd-tr-name")).textContent = e.name;
    /** @type {HTMLElement} */ (li.querySelector(".pd-tr-len")).textContent = e.seconds == null ? "" : say.time(e.seconds);
    // its tempo and key once analysed (analysis.js), or how far its analysis is
    const a = this.analyses;
    const done = e.bpm !== undefined ? sayFacts(e) : ""; // in the deck's words: a tempo not chosen is "as analysed", a weak key "uncertain"
    const share = a?.progress.get(e.id);
    // the share counts the peaks; the tempo and the key, the longest step, come after them and give no share
    const running = share !== undefined && share >= 1 ? "Finding the tempo and key…" : `Being analysed${share ? ` (${Math.round(share * 100)} %)` : ""}`;
    const doing = { running, queued: "Waiting to be analysed", failed: "Could not be analysed", done: "" }[a?.state(e.id) ?? "done"];
    /** @type {HTMLElement} */ (li.querySelector(".pd-tr-beat")).textContent = done || doing;
    /** @type {HTMLElement} */ (li.querySelector(".pd-tr-state")).textContent = state;
    li.dataset.status = status;
    const pick = status === "missing" || status === "refused";
    const key = `${pick}|${this.#decks.map((d) => d.id).join()}`;
    let acts = /** @type {HTMLElement | null} */ (li.querySelector(".pd-tr-acts"));
    if (acts?.dataset.key === key) return;
    const focused = !!acts?.contains(document.activeElement); // a key of this row had the focus: its new first key takes it
    acts?.remove();
    acts = document.createElement("span");
    acts.className = "pd-tr-acts";
    acts.dataset.key = key;
    const name = esc(e.name);
    const load = pick ? `<button type="button" class="pd-key" data-act="find" aria-label="Pick the file of ${name} again">Pick file</button>` : this.#decks.map((d) => `<button type="button" class="pd-key" data-act="load" data-deck="${d.id}" aria-label="Load ${name} onto deck ${d.letter}">Load ${d.letter}</button>`).join("");
    acts.innerHTML = `${load}<button type="button" class="pd-key" data-act="remove" aria-label="Remove ${name} from the list">Remove</button>`;
    li.append(acts);
    if (focused) /** @type {HTMLElement | null} */ (acts.querySelector("button"))?.focus();
  }

  /** A key on a row. @param {HTMLElement | null} key */
  #act(key) {
    const id = key?.closest("li")?.dataset.id;
    if (!key || !id) return;
    const act = key.dataset.act;
    if (act === "load") this.dispatchEvent(new CustomEvent("pd-load", { bubbles: true, detail: { id, deck: key.dataset.deck } }));
    else if (act === "remove") this.#remove([id]);
    else if (act === "find") {
      this.dataset.finding = id;
      this.parts.pickOne.click();
    }
  }

  /** @param {string[]} ids */
  async #remove(ids) {
    if (!ids.length) return;
    const t = this.tracks;
    const name = ids.length === 1 ? `“${t.list.get(ids[0])?.name}”` : plural(ids.length, "track");
    const at = this.#rows().findIndex((li) => ids.includes(/** @type {string} */ (li.dataset.id)));
    await t.remove(ids);
    this.tell(`Removed ${name} from the list. ${ids.length === 1 ? "The file is" : "The files are"} still on your device.`);
    // the focus goes to the row now in its place (or the last one), or to "Add files"
    const left = this.#rows();
    const target = left[Math.min(at, left.length - 1)];
    /** @type {HTMLElement | null} */ (target?.querySelector("button") ?? this.parts.files.querySelector("button"))?.focus();
  }

  /** "Remove all" asks for a second press within five seconds. */
  async #clear() {
    const key = this.parts.clear;
    const n = this.tracks.list.size;
    if (performance.now() > this.#armed) {
      this.#armed = performance.now() + 5000;
      key.textContent = `Press again to remove all ${n}`;
      announce(`Press Remove all again to take all ${plural(n, "track")} off the list. The files stay on your device.`);
      setTimeout(() => performance.now() > this.#armed && (key.textContent = "Remove all"), 5100);
      return;
    }
    this.#armed = 0;
    key.textContent = "Remove all";
    await this.tracks.clear();
    this.tell(`Removed all ${plural(n, "track")} from the list. The files are still on your device.`);
    /** @type {HTMLElement | null} */ (this.parts.files.querySelector("button"))?.focus();
  }

  async #pickFiles() {
    if (!this.caps.filePicker) return this.parts.pick.click();
    try {
      const handles = await /** @type {any} */ (window).showOpenFilePicker({ multiple: true, types: [{ description: "Music and video", accept: { "audio/*": MUSIC_EXTENSIONS.map((e) => `.${e}`), "video/*": [".mp4", ".m4v", ".mov", ".webm", ".mkv", ".3gp"] } }] });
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
      this.tell(`Reading the folder “${handle.name}”…`);
      this.#added(await this.tracks.addFolder(handle), handle.name);
    } catch (err) {
      if (/** @type {Error} */ (err)?.name !== "AbortError") this.tell("This folder could not be read.");
    }
  }

  /** @param {HTMLButtonElement | null} key */
  async #useFolder(key) {
    const folder = this.tracks.folders.find((f) => f.id === key?.dataset.folder);
    if (!folder) return;
    this.tell((await this.tracks.useFolder(folder, true)) ? `The folder “${folder.name}” is in use again.` : `The folder “${folder.name}” was not opened.`);
  }

  /** @param {HTMLInputElement} input @param {string} [finding] the track whose file was asked for */
  async #fromInput(input, finding) {
    const files = [...(input.files ?? [])];
    input.value = "";
    delete this.dataset.finding;
    if (!files.length) return;
    const paths = files.map((f) => /** @type {any} */ (f).webkitRelativePath || f.name);
    const result = await this.tracks.add(files, { paths });
    if (finding && !this.tracks.files.has(finding)) this.tell(`That file is not the same track${result.added ? "; it was added to the list as a new one" : ""}.`);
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
    if (r.added) parts.push(`Added ${plural(r.added, "track")}${folder ? ` from “${folder}”` : ""}.`);
    if (r.found) parts.push(`${plural(r.found, "track")} ${r.found === 1 ? "was" : "were"} on the list already${r.added ? "" : " and can be played again"}.`);
    if (r.skipped.length) parts.push(`Left out ${plural(r.skipped.length, "file")} that ${r.skipped.length === 1 ? "is" : "are"} not music or video.`);
    if (!parts.length) parts.push(folder ? `No music or video found in “${folder}”.` : "Nothing was added.");
    this.tell(parts.join(" "));
  }
}

customElements.define("pd-tracks", PdTracks);
