// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Library's model (DJ build plan, 8.4): the person adds tracks and removes them whenever they like, and the
// Library keeps their music on the device.
// - Add: files from the device, a memory card or a USB drive, a whole folder, the sound of a video.
// - Remove: one, several or all. Removing takes a track off the list only: the file is never touched
//   (this module only ever reads the device's files). A track playing on a deck keeps playing until it is unloaded.
// - Kept copies: a file the person adds is copied into the origin's private files (library/<fingerprint>, written by
//   a worker: reader.js) while the Keep switch is on, one copy at a time, so the track plays on a later visit with no
//   file to pick, no question from the browser and no network. Not copied by itself: a track read from a kept folder
//   (the browser keeps access to it, and a music folder can be larger than the room), a video (its sound is a small
//   part of it) and a file larger than the device reads; keep() copies any track on purpose. Switching Keep off takes
//   the copies that wait by themselves out of the line. free() deletes copies and leaves the tracks on the list;
//   removing a track frees its copy. A copy the page may still read (inUse: a deck's waveform may yet be measured from
//   it) is deleted once it is not (release). A copy is used before a kept folder or handle, so a set never meets the
//   browser's question. As the list opens, what lies in library/ is held against the list: a file no track has, one
//   of another size (a copy cut short as its page closed) or one its track freed is deleted, and a track whose copy
//   is gone (the browser deleted it) says so once and falls back to the device's own file. Another page of the app
//   may have removed a track, or freed its copy, meanwhile: this page then takes what is kept, and blames no browser.
// - Crates: the person's own lists of tracks. A track may be in several; taking it out of one, or deleting a crate,
//   removes no track; removing a track takes it out of every crate.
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
import { access, isMusic, isVideo, storageState } from "./device.js";
import { MIB } from "./room.js";
import { headerSeconds } from "./sound-length.js";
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
 * @property {number | null} [lufs] Its loudness in LUFS, once analysed (analysis.js factsOf); null when there was none to measure.
 * @property {number} [form] The form of the analysis its facts came from (analysis.js ANALYSIS_FORM): one of an older form is made again.
 * @property {number} added When it was added (ms since 1970), for the order of the list.
 * @property {{ sound: (rate: number) => any, file: () => File }} [lent] One of the page's own songs (starters.js): made on the page when it is played, and not kept.
 * @property {any} [handle] A kept file handle (FileSystemFileHandle), where the browser has them.
 * @property {string} [folder] The id of the kept folder it was found in.
 * @property {string} [path] Its path inside that folder.
 * @property {number} [stored] The bytes of its copy kept on this device (library/<id>); none without one.
 * @property {true} [freed] The person freed its copy: a file of it that still lies in library/ (the page still read it as
 *   it closed) is deleted as the list next opens, never taken back as its copy.
 * @typedef {"ready" | "stored" | "kept" | "folder" | "refused" | "missing"} Status
 *   ready: its file can be read this visit; stored: its kept copy is read, with no question;
 *   kept: a kept handle, read after the browser's question;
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
 * @typedef {object} Crate One of the person's own lists.
 * @property {string} id Its own id, made with it.
 * @property {string} name The name the person gave it.
 * @property {string[]} ids Its tracks' fingerprints, in the order they were put in.
 * @property {number} made When it was made (ms since 1970), for the order of the crates.
 * @typedef {object} Limits What bounds the kept copies: values of the device's settings table, in bytes.
 * @property {number} most A file larger than this gets no copy by itself (the largest file the device reads).
 * @property {number} piece A copy is written in pieces of this size.
 * @property {number} margin This much room stays free for the site after a copy.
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
  /** @type {Map<string, Crate>} the person's own lists, in the order made */
  crates = new Map();
  /** @type {Map<string, number>} the copy being written now: its track, and the share done (0 to 1) */
  copying = new Map();
  /** @type {Map<string, "full" | "error">} tracks whose copy could not be kept this visit: the room ran out, or the copy could not be written */
  unkept = new Map();
  /**
   * Whether the page may still read a track's kept copy (main.js: it is being loaded, its analysis waits or runs, or a deck
   * holds it with no waveform yet): a copy freed or removed then is deleted once it is not (release).
   * @type {(id: string) => boolean}
   */
  inUse = () => false;
  /** Tracks whose kept copy was not there any more when it was looked for this visit: the browser deleted it. */
  lost = 0;
  /** @type {string[]} tracks waiting for their copy, in order */
  #queue = [];
  #writing = false;
  #held = false;
  #keepNew = false;
  /** @type {Set<string>} tracks of the line asked for on purpose (keep): they stay in it when the Keep switch goes off */
  #asked = new Set();
  /** @type {Set<string>} tracks freed while their copy was written: the copy is deleted once it is whole */
  #unwanted = new Set();
  /** @type {Set<string>} copies freed or removed while the page still read them: deleted by release */
  #later = new Set();
  /** @type {Set<string>} tracks whose file of this visit (files) is their kept copy */
  #fromCopy = new Set();
  #lengths = Promise.resolve();

  /**
   * @param {object} [parts]
   * @param {Store} [parts.store]
   * @param {import("./reader.js").Keeper | null} [parts.keeper] What keeps copies; null where the device cannot keep any.
   * @param {Partial<Limits>} [parts.limits]
   */
  constructor({ store = new Store(), keeper = null, limits = {} } = {}) {
    super();
    this.store = store;
    this.keeper = keeper;
    /** @type {Limits} */
    this.limits = { most: Infinity, piece: 8 * MIB, margin: 0, ...limits };
  }

  /** @param {string} what @param {Record<string, unknown>} [more] */
  #changed(what, more) {
    this.dispatchEvent(new CustomEvent("change", { detail: { what, ...more } }));
  }

  /**
   * Reads the kept list, crates and folders, and holds the kept copies against the list (#tidy). A folder whose access
   * the browser still grants is read again at once.
   */
  async open() {
    const [kept, folders, removed, crates] = await Promise.all(["tracks", "folders", "removed", "crates"].map((s) => this.store.all(/** @type {any} */ (s))));
    this.list = new Map(/** @type {Entry[]} */ (kept).sort((a, b) => a.added - b.added).map((e) => [e.id, e]));
    // a folder kept by an earlier version (by its name) takes its name as its id, as its tracks have it
    this.folders = folders.map((f) => ({ id: f.id ?? f.name, name: f.name, handle: f.handle, granted: false, read: false, refused: false }));
    this.removed = new Set(removed);
    this.crates = new Map(/** @type {Crate[]} */ (crates).sort((a, b) => a.made - b.made).map((c) => [c.id, c]));
    this.#changed("open");
    await this.#tidy();
    for (const folder of this.folders) if (await access(folder.handle, false)) await this.#scan(folder, false);
  }

  /**
   * Holds what lies in library/ against the list, once, as it opens: a file no track has, one of another size than its
   * track (a copy cut short when its page closed), or one its track freed, is deleted; a whole copy whose track does not know of it (the
   * page closed between the last piece and the record) is taken as its copy; and a track whose copy is gone loses it
   * (#lose). Where the copies cannot be listed (no private files in this window), nothing is changed.
   */
  async #tidy() {
    if (!this.keeper) return;
    /** @type {Map<string, number>} */
    let there;
    try {
      there = new Map(await this.keeper.names());
    } catch {
      return;
    }
    const stray = [...there].filter(([name, size]) => this.list.get(name)?.size !== size || this.list.get(name)?.freed).map(([name]) => name);
    if (stray.length) await this.keeper.drop(stray).catch(() => {});
    const found = [...this.list.values()].filter((e) => e.stored === undefined && !e.freed && there.get(e.id) === e.size);
    for (const e of found) await this.#keep({ ...e, stored: e.size });
    if (found.length) this.#changed("kept");
    await this.#lose([...this.list.values()].filter((e) => e.stored !== undefined && there.get(e.id) !== e.size).map((e) => e.id));
  }

  /** These tracks' kept copies are gone (the browser deleted them): they say so once (lost), and fall back to the device's own files. @param {string[]} ids */
  async #lose(ids) {
    for (const id of ids) {
      const { stored: _gone, ...rest } = /** @type {Entry} */ (this.list.get(id));
      if (this.#fromCopy.delete(id)) this.files.delete(id);
      await this.#keep(rest);
    }
    if (!ids.length) return;
    this.lost += ids.length;
    this.#changed("lost", { n: ids.length });
  }

  /** @param {string} id @returns {Status} */
  status(id) {
    const e = this.list.get(id);
    if (!e || e.lent || this.files.has(id)) return "ready";
    if (e.stored !== undefined) return "stored";
    const folder = this.#folder(e.folder);
    if (folder) return folder.read ? "missing" : folder.refused ? "refused" : "folder";
    return e.handle && !this.gone.has(id) ? "kept" : "missing";
  }

  /** @param {string | undefined} id */
  #folder(id) {
    return id === undefined ? undefined : this.folders.find((f) => f.id === id);
  }

  /** Puts a song of the page's own in the list for this visit, unless the person removed it before. Whether it is there. @param {Entry} entry */
  lend(entry) {
    if (this.removed.has(entry.id)) return false;
    this.list.set(entry.id, entry);
    this.#changed("add");
    return true;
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
    // a file the person adds now gets a copy while the Keep switch is on: not one read from a kept folder, nor a video, nor one larger than the device reads
    const copies = purpose && !folder && this.keepNew && !!this.keeper;
    const copied = (/** @type {File} */ file) => copies && !isVideo(file) && file.size <= this.limits.most;
    /** @type {string[]} */
    const toKeep = [];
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
      this.#fromCopy.delete(id);
      if (copied(file) && known?.stored === undefined) toKeep.push(id);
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
    this.#want(toKeep);
    return result;
  }

  // --- the kept copies -------------------------------------------------------------------------------------------

  /** Puts tracks in the line for a copy, and starts the line. @param {string[]} ids @param {boolean} [asked] On purpose (keep), not by the Keep switch. */
  #want(ids, asked = false) {
    for (const id of ids) {
      this.#later.delete(id); // its new copy is not deleted when the page lets the old one go
      if (this.copying.has(id)) {
        this.#unwanted.delete(id); // freed while written, then asked for again: it is kept after all
        continue;
      }
      if (asked) this.#asked.add(id);
      if (this.#queue.includes(id)) continue;
      if (!asked) this.#asked.delete(id);
      this.unkept.delete(id);
      this.#queue.push(id);
    }
    this.#next();
  }

  /** The Keep switch: a file the person adds gets a copy on this device. Switched off, the copies waiting by themselves leave the line (those asked for on purpose stay), and the one being written ends. */
  set keepNew(on) {
    this.#keepNew = on;
    if (!on) this.#queue = this.#queue.filter((id) => this.#asked.has(id));
  }

  get keepNew() {
    return this.#keepNew;
  }

  /** Writes the next copy of the line: one at a time, none while held. A track that left the list, lost its file or got its copy meanwhile is passed over. */
  #next() {
    if (this.#writing || this.#held || !this.keeper) return;
    const id = this.#queue.shift();
    if (id === undefined) return;
    this.#asked.delete(id);
    const file = this.files.get(id);
    if (!file || this.list.get(id)?.stored !== undefined || !this.list.has(id)) return this.#next();
    this.#writing = true;
    this.copying.set(id, 0);
    this.#changed("keeping", { id, share: 0 });
    const onShare = (/** @type {number} */ share) => {
      this.copying.set(id, share);
      this.#changed("keeping", { id, share });
    };
    this.keeper
      .keep(file, id, { piece: this.limits.piece, margin: this.limits.margin, onShare })
      .then(async (stored) => {
        const e = this.list.get(id);
        if (this.#unwanted.delete(id) || !e) return this.#drop([id]); // freed, or removed from the list, meanwhile: its copy goes too
        const { freed: _again, ...rest } = e;
        await this.#keep({ ...rest, stored });
      })
      .catch((err) => {
        this.unkept.set(id, err?.full ? "full" : "error");
        if (!err?.full) console.warn("Patchdeck: a copy was not kept:", err);
      })
      .finally(() => {
        this.copying.delete(id);
        this.#writing = false;
        this.#changed("kept", { id });
        this.#next();
      });
  }

  /** While held (a take is being recorded), no copy starts and the one being written waits before its next piece. */
  set held(on) {
    if (this.#held === on) return;
    this.#held = on;
    this.keeper?.hold(on);
    if (!on) this.#next();
  }

  get held() {
    return this.#held;
  }

  /**
   * Keeps a copy of these tracks on purpose (also a video, and a track of a kept folder), each once its turn comes.
   * A track whose file cannot be read now (it must be picked again) gets none: `nofile` counts them.
   * @param {string[]} ids
   * @param {boolean} [ask] True inside a tap's handler: the browser may then be asked for a kept file or folder.
   * @returns {Promise<{ asked: number, nofile: number }>}
   */
  async keep(ids, ask = true) {
    const out = { asked: 0, nofile: 0 };
    /** @type {string[]} */
    const wanted = [];
    for (const id of ids) {
      const e = this.list.get(id);
      if (!e || e.stored !== undefined || !this.keeper) continue;
      if (await this.file(id, ask)) wanted.push(id);
      else out.nofile += 1;
    }
    out.asked = wanted.length;
    this.#want(wanted, true);
    return out;
  }

  /**
   * Frees the kept copies of these tracks: the copies are deleted, the tracks stay on the list (one whose only file was
   * its copy then asks for its file). A track still waiting for its copy leaves the line; one whose copy is being
   * written loses it once it is whole. Each record says it was freed, so a copy that still lies there when the page
   * closes (the page read it, or it was being written) is deleted as the list next opens.
   * @param {string[]} ids
   * @returns {Promise<number>} The copies freed.
   */
  async free(ids) {
    this.#queue = this.#queue.filter((id) => !ids.includes(id));
    const had = /** @type {Entry[]} */ (ids.map((id) => this.list.get(id)).filter((e) => e && (e.stored !== undefined || this.copying.has(e.id))));
    for (const e of had) {
      const { stored: _freed, ...rest } = e;
      if (this.copying.has(e.id)) this.#unwanted.add(e.id);
      if (this.#fromCopy.delete(e.id)) this.files.delete(e.id);
      await this.#keep({ ...rest, freed: true });
    }
    await this.#drop(had.filter((e) => e.stored !== undefined).map((e) => e.id));
    this.#changed("kept");
    return had.length;
  }

  /** Deletes kept copies, each once the page reads it no more (inUse). @param {string[]} ids */
  async #drop(ids) {
    /** @type {string[]} */
    const now = [];
    for (const id of ids) {
      if (this.inUse(id)) this.#later.add(id);
      else now.push(id);
    }
    if (now.length) await this.keeper?.drop(now).catch(() => {});
  }

  /** The page reads some tracks no more (a deck has its waveform, a load or an analysis ended): the copies freed or removed meanwhile are deleted now. */
  async release() {
    const done = [...this.#later].filter((id) => !this.inUse(id));
    if (!done.length) return;
    for (const id of done) this.#later.delete(id);
    await this.keeper?.drop(done).catch(() => {});
  }

  /**
   * The Library's room: the copies kept and their bytes, the room left for more (what the browser says is free for this
   * site, less the margin; Infinity when it does not say), and whether the browser has promised to keep them
   * (device.js, storageState).
   * @returns {Promise<{ count: number, used: number, left: number, lasting: "granted" | "refused" | "absent" }>}
   */
  async room() {
    const { lasting, usage, quota } = await storageState();
    const kept = [...this.list.values()].filter((e) => e.stored !== undefined);
    return { count: kept.length, used: kept.reduce((sum, e) => sum + /** @type {number} */ (e.stored), 0), left: quota === null ? Infinity : Math.max(0, quota - (usage ?? 0) - this.limits.margin), lasting };
  }

  // --- crates: the person's own lists ------------------------------------------------------------------------------

  /** Keeps a crate as it is now, and says so. @param {Crate} crate */
  async #crate(crate) {
    this.crates.set(crate.id, crate);
    await this.store.put("crates", crate.id, crate);
    this.#changed("crates");
  }

  /** A new, empty crate; gives its id. @param {string} name */
  async makeCrate(name) {
    const crate = { id: newId(), name, ids: [], made: Date.now() + this.crates.size / 1000 };
    await this.#crate(crate);
    return crate.id;
  }

  /** @param {string} id @param {string} name */
  async renameCrate(id, name) {
    const crate = this.crates.get(id);
    if (crate) await this.#crate({ ...crate, name });
  }

  /** Deletes a crate. Its tracks stay in the Library. @param {string} id */
  async dropCrate(id) {
    if (!this.crates.delete(id)) return;
    await this.store.remove("crates", [id]);
    this.#changed("crates");
  }

  /** Puts tracks of the list into a crate; gives how many were not in it yet. @param {string} id @param {string[]} ids */
  async toCrate(id, ids) {
    const crate = this.crates.get(id);
    const fresh = [...new Set(ids)].filter((t) => this.list.has(t) && !crate?.ids.includes(t));
    if (crate && fresh.length) await this.#crate({ ...crate, ids: [...crate.ids, ...fresh] });
    return crate ? fresh.length : 0;
  }

  /** Takes tracks out of a crate; they stay in the Library. Gives how many were in it. @param {string} id @param {string[]} ids */
  async outOfCrate(id, ids) {
    const crate = this.crates.get(id);
    const left = crate?.ids.filter((t) => !ids.includes(t)) ?? [];
    if (crate && left.length < crate.ids.length) await this.#crate({ ...crate, ids: left });
    return crate ? crate.ids.length - left.length : 0;
  }

  /** Takes tracks out of every crate (they leave the list). @param {(id: string) => boolean} gone */
  async #outOfCrates(gone) {
    const changed = [...this.crates.values()].filter((c) => c.ids.some(gone)).map((c) => ({ ...c, ids: c.ids.filter((t) => !gone(t)) }));
    for (const c of changed) this.crates.set(c.id, c);
    if (changed.length) await this.store.putAll("crates", changed.map((c) => [c.id, c]));
  }

  /** @param {Entry} entry */
  async #keep(entry) {
    this.list.set(entry.id, entry);
    if (entry.lent) return; // made anew at every visit (starters.js): nothing of it is kept
    // A handle the browser cannot store is left out of what is kept; the track is still kept.
    if ((await this.store.put("tracks", entry.id, entry)) === undefined && entry.handle) await this.store.put("tracks", entry.id, { ...entry, handle: undefined });
  }

  /** Finds the length of new tracks one after the other, from their headers. @param {Entry[]} entries */
  #measure(entries) {
    this.#lengths = this.#lengths.then(async () => {
      for (const entry of entries) {
        const file = this.files.get(entry.id);
        if (!file || entry.seconds != null) continue;
        // the file's own first bytes; then the browser's player; for an MP4 it cannot play (Apple Lossless), that file's header
        const seconds = (await headerSeconds(file)) ?? (await mediaSeconds(file)) ?? (await mp4Header(file))?.seconds;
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
    if (e.lent) return void (await this.#keep({ ...e, ...facts }), this.#changed("facts"));
    // onto the record as it is kept now: another page may have removed the track, or freed or kept its copy
    const now = await this.#now(id);
    const mine = this.list.get(id);
    if (!mine) return; // this page removed it while it read
    if (!this.#take(id, now && { ...now, handle: now.handle ?? mine.handle })) return;
    // what this page changed itself while it read (a copy written or freed meanwhile) stands over what it read
    const changed = [...new Set([...Object.keys(e), ...Object.keys(mine)])].filter((k) => mine[/** @type {keyof Entry} */ (k)] !== e[/** @type {keyof Entry} */ (k)]);
    const record = /** @type {Record<string, unknown>} */ ({ ...this.list.get(id), ...Object.fromEntries(changed.map((k) => [k, mine[/** @type {keyof Entry} */ (k)]])), ...facts });
    for (const k of changed) if (record[k] === undefined) delete record[k];
    await this.#keep(/** @type {Entry} */ (record));
    this.#changed("facts");
  }

  /**
   * A track's record as it is kept now: another page of the app may have removed it, or freed or kept its copy, since this
   * page read it. Where nothing is kept on this device (no database), or the store could not be read this time, this page's
   * own record is the only one there is: a read that failed says nothing of the track, so it never takes it off the list.
   * @param {string} id
   * @returns {Promise<Entry | undefined>}
   */
  async #now(id) {
    const { ok, value } = await this.store.read("tracks", id);
    return ok ? /** @type {Entry | undefined} */ (value) : this.list.get(id);
  }

  /**
   * Takes a track's record as it is kept now (#now) into the list; a track no longer kept is forgotten here too, and the
   * list says so. Gives the record, or undefined for a track that is gone.
   * @param {string} id @param {Entry | undefined} now
   */
  #take(id, now) {
    if (now) this.list.set(id, now);
    else {
      this.#forget([id]);
      this.#changed("remove");
    }
    return now;
  }

  /** The exact length, once known (a decoded track). @param {string} id @param {number} seconds */
  setSeconds(id, seconds) {
    return this.note(id, { seconds });
  }

  /** What left the list is forgotten for this visit too: its file, its copy's line and state. @param {string[]} ids */
  #forget(ids) {
    for (const id of ids) {
      this.list.delete(id);
      this.files.delete(id);
      this.#fromCopy.delete(id);
      this.unkept.delete(id);
    }
    this.#queue = this.#queue.filter((id) => this.list.has(id));
  }

  /**
   * Takes tracks off the list, out of every crate, and frees their kept copies. Nothing is done to the device's own
   * files.
   * @param {string[]} ids
   * @returns {Promise<number>} The copies freed.
   */
  async remove(ids) {
    // kept first: what the list shows is what is kept. While a folder is kept, a later read of it must
    // not bring the track back, so its fingerprint is remembered (without a kept folder nothing can).
    // Its analysis goes with it: added again, a track is analysed again.
    const remember = ids.filter((id) => this.list.get(id)?.lent || (this.folders.length && this.list.has(id)));
    const copies = ids.filter((id) => this.list.get(id)?.stored !== undefined);
    await Promise.all([this.store.remove("tracks", ids), this.store.remove("analysis", ids), this.store.remove("cues", ids), remember.length && this.store.putAll("removed", remember.map((id) => [id, id])), this.#outOfCrates((id) => ids.includes(id))]);
    this.#forget(ids);
    for (const id of remember) this.removed.add(id);
    await this.#drop(copies);
    this.#changed("remove");
    return copies.length;
  }

  /**
   * Takes every track off the list (and their analyses) and out of every crate, frees every kept copy, and forgets the
   * kept folders. The crates stay, empty. Nothing is done to the device's own files.
   * @returns {Promise<number>} The copies freed.
   */
  async clear() {
    const copies = [...this.list.values()].filter((e) => e.stored !== undefined).map((e) => e.id);
    await Promise.all([...["tracks", "folders", "removed", "analysis", "cues"].map((s) => this.store.clear(/** @type {any} */ (s))), this.#outOfCrates(() => true)]);
    const lent = [...this.list.values()].filter((e) => e.lent).map((e) => e.id); // the page's own songs stay away too
    this.#forget([...this.list.keys()]);
    this.folders = [];
    this.removed = new Set(lent);
    if (lent.length) await this.store.putAll("removed", lent.map((id) => [id, id]));
    await this.#drop(copies);
    this.#changed("remove");
    return copies.length;
  }

  /**
   * A track's kept copy as its file of this visit, under the track's own name and type (no byte is copied), or null when
   * it is not there. Another page of the app may have removed the track or freed its copy meanwhile: this page then
   * takes what is kept. Else the browser deleted it: it is lost (#lose).
   * @param {Entry} e
   * @param {boolean} [say] Tell the change (a walk over many tracks tells it once: copies).
   */
  async #copy(e, say = true) {
    const kept = await this.keeper?.file(e.id).catch(() => null);
    if (!kept || kept.size !== e.stored) {
      const now = await this.#now(e.id);
      if (this.list.get(e.id) !== e) return null; // this page changed the track while it read (freed, removed or kept it again): that stands
      if (now?.stored !== undefined) await this.#lose([e.id]);
      else if (this.#take(e.id, now)) this.#changed("kept");
      return null;
    }
    const file = new File([kept], e.name, { type: e.type, lastModified: kept.lastModified });
    this.files.set(e.id, file);
    this.#fromCopy.add(e.id);
    if (say) this.#changed("found");
    return file;
  }

  /**
   * The kept copies of these tracks as their files of this visit, told as one change: for a walk over the list (the
   * analyses, main.js). A track with a file of this visit, or with no copy, is passed over.
   * @param {string[]} ids
   */
  async copies(ids) {
    let found = 0;
    for (const id of ids) {
      const e = this.list.get(id);
      if (e?.stored !== undefined && !this.files.has(id) && (await this.#copy(e, false))) found += 1;
    }
    if (found) this.#changed("found");
  }

  /**
   * The file of a track, to read now: this visit's, else its kept copy, else through a kept folder or handle (asking
   * the browser first if `ask`, which must be inside a tap), or null when it must be picked again.
   * @param {string} id
   * @param {boolean} ask
   * @returns {Promise<File | null>}
   */
  async file(id, ask) {
    const { lent } = this.list.get(id) ?? {};
    if (lent) return lent.file();
    const known = this.files.get(id);
    if (known && !this.#fromCopy.has(id)) return known;
    // a kept copy is taken again for each read: another page may have freed it, or removed its track, since (its file
    // then reads no more); one still there is not told as found again
    if (known) {
      this.files.delete(id);
      this.#fromCopy.delete(id);
    }
    const was = this.list.get(id);
    const copy = was?.stored !== undefined ? await this.#copy(was, !known) : null;
    if (copy) return copy;
    const e = this.list.get(id); // as it is kept now: another page may have removed it, or freed its copy
    if (!e) return null;
    const folder = this.#folder(e?.folder);
    if (folder) return (await this.useFolder(folder, ask)) ? (this.files.get(id) ?? null) : null;
    if (!e.handle || !(await access(e.handle, ask))) return null;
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
