// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The track list (DJ build plan, 8.4): the person adds tracks and removes them whenever they like.
// - Add: files from the device, a memory card or a USB drive, a whole folder, the sound of a video.
// - Remove: one, several or all. Removing takes a track off the list only: the file is never touched
//   (this module only ever reads files). A track playing on a deck keeps playing until it is unloaded.
//   While a folder is kept, a removed track is remembered (its fingerprint), so that reading the
//   folder again on a later visit does not bring it back; adding the file or the folder again on
//   purpose does.
// - Kept folders are told apart by the browser (isSameEntry), never by name: a USB drive and the
//   laptop may both have a folder called "Music". Each has its own id, kept in its tracks' entries.
// - A track whose file has left its folder (moved, renamed, deleted outside the app), or whose folder
//   cannot be read now (a drive taken out), says so once the folder was tried, and asks for its file.
// - Across visits: each track's name, length and fingerprint are kept in IndexedDB, with a kept
//   file or folder handle where the browser has them (it then asks once per visit to use them
//   again). Where it cannot keep access, the list shows the track and asks for the file again.
// - Files are read on the device and never uploaded.

import { mp4Header } from "@chethandvg/web-audio-kit/mp4.js";
import { access, isMusic } from "./device.js";
import { Store } from "./store.js";

/**
 * @typedef {object} Entry One track of the list, as kept.
 * @property {string} id The fingerprint.
 * @property {string} name The file's name.
 * @property {number} size Bytes.
 * @property {string} type The file's type, as the device says it ("" if unknown).
 * @property {number | null} seconds The length, once known.
 * @property {number | null} [bpm] Its tempo, once analysed (analysis.js); null when no steady beat was found.
 * @property {string} [key] Its key (a short name such as "F#m"), once analysed; "" when none was found.
 * @property {boolean} [tempoSure] The person chose its tempo among the analysis's readings (analysis.js factsOf).
 * @property {boolean} [keySure] Its key's confidence is at least analysis.js's KEY_CONFIDENCE_MIN.
 * @property {number} added When it was added (ms since 1970), for the order of the list.
 * @property {any} [handle] A kept file handle (FileSystemFileHandle), where the browser has them.
 * @property {string} [folder] The id of the kept folder it was found in.
 * @property {string} [path] Its path inside that folder.
 * @typedef {"ready" | "kept" | "folder" | "refused" | "missing"} Status
 *   ready: its file can be read this visit; kept: a kept handle, read after the browser's question;
 *   folder: in a kept folder that needs the browser's question; missing: the file must be picked again.
 * @typedef {object} Folder A kept folder.
 * @property {string} id Its own id, made when it was first added.
 * @property {string} name Its name, as the browser gives it.
 * @property {any} handle A FileSystemDirectoryHandle.
 * @property {boolean} granted Read (or being read) this visit.
 * @property {boolean} read Tried this visit: read to its end, or found unreadable. A track of it whose file was not found is then "missing".
 * @property {boolean} refused The person said no to the browser's question this visit: its tracks are "refused" (the file can be
 *   picked, or the folder used again), not "missing", since the folder was not read.
 * @typedef {{ added: number, found: number, skipped: string[] }} Added What an add did: tracks added, tracks of the list whose file came back, files left out.
 */

const PIECE = 64 * 1024;
const hex = (/** @type {Uint8Array} */ bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
/** A new folder id (random, so it works where randomUUID is not offered). */
const newId = () => hex(crypto.getRandomValues(new Uint8Array(8)));

/**
 * A fingerprint of a file: SHA-256 of its size and three pieces of 64 KiB (start, middle, end),
 * so that a large video is never read whole for it. The same file gives the same fingerprint on any
 * visit and under any name.
 * @param {Blob} file
 */
export async function fingerprint(file) {
  const size = file.size;
  const at = [0, Math.max(0, Math.floor(size / 2) - PIECE / 2), Math.max(0, size - PIECE)];
  const parts = await Promise.all(at.map((a) => file.slice(a, Math.min(size, a + PIECE)).arrayBuffer()));
  const head = new TextEncoder().encode(`${size}:`);
  const all = new Uint8Array(head.length + parts.reduce((n, p) => n + p.byteLength, 0));
  all.set(head);
  let o = head.length;
  for (const p of parts) {
    all.set(new Uint8Array(p), o);
    o += p.byteLength;
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
  return hex(hash.subarray(0, 16));
}

/**
 * The length of a music or video file from its own header, through a media element that reads only
 * the start of it; null when the browser cannot tell (it is then known once the track is decoded).
 * @param {Blob} file
 * @param {number} [ms] How long to wait.
 * @returns {Promise<number | null>}
 */
export function mediaSeconds(file, ms = 5000) {
  if (!globalThis.document) return Promise.resolve(null);
  return new Promise((resolve) => {
    const el = document.createElement("audio");
    const url = URL.createObjectURL(file);
    const done = (/** @type {number | null} */ v) => {
      clearTimeout(timer);
      el.onloadedmetadata = el.onerror = null;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => done(null), ms);
    el.preload = "metadata";
    el.muted = true;
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

const pause = () => new Promise((r) => setTimeout(r, 0));

export class Tracks extends EventTarget {
  /** @type {Map<string, Entry>} the list, in the order added */
  list = new Map();
  /** @type {Map<string, File>} files that can be read this visit */
  files = new Map();
  /** @type {Folder[]} kept folders */
  folders = [];
  /** @type {Set<string>} fingerprints the person removed while a folder was kept: reading a folder by itself brings none back */
  removed = new Set();
  /** @type {Set<string>} tracks whose kept file handle failed this visit (the file was moved or deleted since) */
  gone = new Set();
  #lengths = Promise.resolve();

  /** @param {Store} [store] */
  constructor(store = new Store()) {
    super();
    this.store = store;
  }

  /** @param {string} what */
  #changed(what) {
    this.dispatchEvent(new CustomEvent("change", { detail: { what } }));
  }

  /** Reads the kept list and folders. A folder whose access the browser still grants is read again at once. */
  async open() {
    const [kept, folders, removed] = await Promise.all(["tracks", "folders", "removed"].map((s) => this.store.all(/** @type {any} */ (s))));
    this.list = new Map(/** @type {Entry[]} */ (kept).sort((a, b) => a.added - b.added).map((e) => [e.id, e]));
    // a folder kept by an earlier version (by its name) takes its name as its id, as its tracks have it
    this.folders = folders.map((f) => ({ id: f.id ?? f.name, name: f.name, handle: f.handle, granted: false, read: false, refused: false }));
    this.removed = new Set(removed);
    this.#changed("open");
    for (const folder of this.folders) if (await access(folder.handle, false)) await this.#scan(folder, false);
  }

  /** @param {string} id @returns {Status} */
  status(id) {
    const e = this.list.get(id);
    if (!e || this.files.has(id)) return "ready";
    const folder = this.#folder(e.folder);
    if (folder) return folder.read ? "missing" : folder.refused ? "refused" : "folder";
    return e.handle && !this.gone.has(id) ? "kept" : "missing";
  }

  /** @param {string | undefined} id */
  #folder(id) {
    return id === undefined ? undefined : this.folders.find((f) => f.id === id);
  }

  /**
   * Adds files to the list (or, for a file already on it, makes it readable again). Files that are
   * not music or video are left out. A file the person removed comes back only when it is added on
   * purpose: a folder read by itself (`purpose: false`) leaves it out.
   * @param {File[]} files
   * @param {{ handles?: any[], folder?: string, paths?: string[], purpose?: boolean }} [from] kept handles, one per file; the id of the folder they came from; whether the person added them now
   * @returns {Promise<Added>}
   */
  async add(files, { handles = [], folder, paths = [], purpose = true } = {}) {
    /** @type {Added} */
    const result = { added: 0, found: 0, skipped: [] };
    const fresh = [];
    /** @type {string[]} */
    const wanted = []; // removed once, added again now on purpose
    for (const [i, file] of files.entries()) {
      if (!isMusic(file)) {
        result.skipped.push(file.name);
        continue;
      }
      const id = await fingerprint(file);
      if (this.removed.has(id)) {
        if (!purpose) continue;
        this.removed.delete(id);
        wanted.push(id);
      }
      const known = this.list.get(id);
      const lost = !!known && this.status(id) === "missing";
      this.files.set(id, file);
      if (known) {
        result.found += 1;
        if (lost && (folder !== known.folder || (!folder && known.handle))) {
          // its file was not where the list kept it (its folder, or its kept handle): keep where it was found now
          const moved = { ...known };
          delete moved.folder;
          delete moved.path;
          delete moved.handle;
          if (folder) Object.assign(moved, { folder, path: paths[i] ?? file.name });
          else if (handles[i]) moved.handle = handles[i];
          this.gone.delete(id);
          await this.#keep(moved);
        } else if (handles[i] && !known.handle && !known.folder) await this.#keep({ ...known, handle: handles[i] });
        continue;
      }
      /** @type {Entry} */
      const entry = { id, name: file.name, size: file.size, type: file.type ?? "", seconds: null, added: Date.now() + i / 1000 };
      if (folder) Object.assign(entry, { folder, path: paths[i] ?? file.name });
      else if (handles[i]) entry.handle = handles[i];
      await this.#keep(entry);
      fresh.push(entry);
      result.added += 1;
    }
    if (wanted.length) await this.store.remove("removed", wanted);
    this.#changed("add");
    this.#measure(fresh);
    return result;
  }

  /** @param {Entry} entry */
  async #keep(entry) {
    this.list.set(entry.id, entry);
    // A handle the browser cannot store is left out of what is kept; the track is still kept.
    if ((await this.store.put("tracks", entry.id, entry)) === undefined && entry.handle) await this.store.put("tracks", entry.id, { ...entry, handle: undefined });
  }

  /** Finds the length of new tracks one after the other, from their headers. @param {Entry[]} entries */
  #measure(entries) {
    this.#lengths = this.#lengths.then(async () => {
      for (const entry of entries) {
        const file = this.files.get(entry.id);
        if (!file || entry.seconds != null) continue;
        // a media element first; for an MP4 it cannot play (Apple Lossless), the file's own header
        const seconds = (await mediaSeconds(file)) ?? (await mp4Header(file))?.seconds;
        if (seconds != null && this.list.has(entry.id)) await this.setSeconds(entry.id, seconds);
      }
    });
  }

  /**
   * Facts about a track once they are known, kept with it: its exact length (a decoded track), its
   * tempo and key (its analysis).
   * @param {string} id
   * @param {Partial<Entry>} facts
   */
  async note(id, facts) {
    const e = this.list.get(id);
    if (!e || Object.entries(facts).every(([k, v]) => e[/** @type {keyof Entry} */ (k)] === v)) return;
    await this.#keep({ ...e, ...facts });
    this.#changed("facts");
  }

  /** The exact length, once known (a decoded track). @param {string} id @param {number} seconds */
  setSeconds(id, seconds) {
    return this.note(id, { seconds });
  }

  /**
   * Takes tracks off the list. Nothing is done to their files.
   * @param {string[]} ids
   */
  async remove(ids) {
    // kept first: what the list shows is what is kept. While a folder is kept, a later read of it must
    // not bring the track back, so its fingerprint is remembered (without a kept folder nothing can).
    // Its analysis goes with it: added again, a track is analysed again.
    const remember = this.folders.length ? ids.filter((id) => this.list.has(id)) : [];
    await Promise.all([this.store.remove("tracks", ids), this.store.remove("analysis", ids), this.store.remove("cues", ids), remember.length && this.store.putAll("removed", remember.map((id) => [id, id]))]);
    for (const id of ids) {
      this.list.delete(id);
      this.files.delete(id);
    }
    for (const id of remember) this.removed.add(id);
    this.#changed("remove");
  }

  /** Takes every track off the list (and their analyses), and forgets the kept folders. Nothing is done to any file. */
  async clear() {
    await Promise.all(["tracks", "folders", "removed", "analysis", "cues"].map((s) => this.store.clear(/** @type {any} */ (s))));
    this.list.clear();
    this.files.clear();
    this.folders = [];
    this.removed.clear();
    this.#changed("remove");
  }

  /**
   * The file of a track, to read now: this visit's, or through a kept handle (asking the browser
   * first if `ask`, which must be inside a tap), or null when it must be picked again.
   * @param {string} id
   * @param {boolean} ask
   * @returns {Promise<File | null>}
   */
  async file(id, ask) {
    const known = this.files.get(id);
    if (known) return known;
    const e = this.list.get(id);
    const folder = this.#folder(e?.folder);
    if (folder) return (await this.useFolder(folder, ask)) ? (this.files.get(id) ?? null) : null;
    if (!e?.handle || !(await access(e.handle, ask))) return null;
    try {
      const file = await e.handle.getFile();
      this.files.set(id, file);
      this.#changed("found");
      return file;
    } catch {
      this.gone.add(id); // moved or deleted since: its row asks for the file
      this.#changed("gone");
      return null;
    }
  }

  /**
   * Keeps a folder picked with the browser's folder picker (or dropped) and reads its music, in
   * steps. The person adds it on purpose, so its tracks they had removed come back. A folder that is
   * kept already (the browser says it is the same one) keeps its id and takes the new handle.
   * @param {any} handle A FileSystemDirectoryHandle.
   */
  async addFolder(handle) {
    let folder = await this.#same(handle);
    if (folder) Object.assign(folder, { name: handle.name, handle });
    else this.folders = [...this.folders, (folder = { id: newId(), name: handle.name, handle, granted: false, read: false, refused: false })];
    await this.store.put("folders", folder.id, { id: folder.id, name: folder.name, handle });
    return /** @type {Added} */ (await this.#scan(folder, true));
  }

  /** The kept folder that is the same as `handle`, if any. @param {any} handle */
  async #same(handle) {
    for (const f of this.folders) {
      try {
        if (await f.handle.isSameEntry(handle)) return f;
      } catch {
        // a handle that cannot be compared now is not the same
      }
    }
    return undefined;
  }

  /**
   * Uses a kept folder again: asks the browser (once per visit) and reads it; tracks the person
   * removed stay off the list. False when it cannot be used now; when the person said no after a tap
   * (`ask`), its tracks say so and their files can be picked, and the folder can be tried again.
   * @param {Folder} folder
   * @param {boolean} ask
   */
  async useFolder(folder, ask) {
    if (folder.granted) return true;
    if (await access(folder.handle, ask)) return !!(await this.#scan(folder, false));
    if (ask) {
      folder.refused = true;
      this.#changed("folder");
    }
    return false;
  }

  /**
   * Reads every music file of a folder and its subfolders, 25 at a time with a pause between, so
   * that a large folder does not hold up the page. A folder that cannot be read (a drive taken out)
   * gives null, or throws when the person added it now.
   * @param {Folder} folder
   * @param {boolean} purpose The person added the folder now (removed tracks come back), or it is read again by itself.
   * @returns {Promise<Added | null>}
   */
  async #scan(folder, purpose) {
    folder.granted = true;
    folder.refused = false;
    /** @type {Added} */
    const total = { added: 0, found: 0, skipped: [] };
    /** @type {{ file: File, path: string }[]} */
    let batch = [];
    const flush = async () => {
      const r = await this.add(batch.map((b) => b.file), { folder: folder.id, paths: batch.map((b) => b.path), purpose });
      total.added += r.added;
      total.found += r.found;
      batch = [];
      await pause();
    };
    try {
      for await (const [path, handle] of walk(folder.handle)) {
        try {
          const file = await handle.getFile();
          if (isMusic(file)) batch.push({ file, path });
        } catch {
          // a file that cannot be read now is left out
        }
        if (batch.length >= 25) await flush();
      }
      if (batch.length) await flush();
    } catch (err) {
      folder.granted = false; // it can be tried again
      if (purpose) throw err;
      return null;
    } finally {
      folder.read = true;
      this.#changed("folder");
    }
    return total;
  }
}

/**
 * Every file of a folder handle and its subfolders, with its path.
 * @param {any} dir A FileSystemDirectoryHandle.
 * @param {string} [path]
 * @returns {AsyncGenerator<[string, any]>}
 */
async function* walk(dir, path = "") {
  for await (const handle of dir.values()) {
    if (handle.kind === "file") yield [`${path}${handle.name}`, handle];
    else yield* walk(handle, `${path}${handle.name}/`);
  }
}

/**
 * Every file of a dropped folder (the older entry interface, where a dropped folder gives no handle).
 * @param {any} entry A FileSystemEntry.
 * @returns {Promise<File[]>}
 */
export async function filesOfEntry(entry) {
  if (entry.isFile) return [await new Promise((resolve, reject) => entry.file(resolve, reject))];
  const reader = entry.createReader();
  /** @type {File[]} */
  const out = [];
  for (;;) {
    const part = /** @type {any[]} */ (await new Promise((resolve, reject) => reader.readEntries(resolve, reject)));
    if (!part.length) return out;
    for (const child of part) out.push(...(await filesOfEntry(child)));
  }
}
