// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The host's finished recordings on a guest's device (link/guest.js, `recordings` and fetch): each fetched when the person
// asks, one after the other, its pieces put together in the browser's own store of files (a Blob: a long take is never one
// block of the page's memory), and given to the person as a file once all of it is there (download.js). One whose link broke
// goes on where it stopped as soon as the guest is back in its place.
//   list          [{ id, name, type, bytes, got, state }]: "offered", "coming", "waits" (for the link, or for the one before
//                 it) or "here"; those that are here stay, also when the host has taken the right back
//   get(id)       fetches it, or, once it is here, saves it again
//   stop(id)      stops it; what came is kept, and get goes on from there

import { download } from "../download.js";

/** Pieces are put together this many bytes at a time. */
const LUMP = 4194304;

/** @typedef {{ id: number, name: string, type: string, bytes: number, got: number, state: "offered" | "coming" | "waits" | "here", lumps: Blob[], small: Uint8Array[], loose: number }} Take */

export class Recordings {
  /** @type {Map<number, Take>} */
  #all = new Map();
  /** @type {number} the one that is coming now, 0 for none */
  #now = 0;

  /**
   * @param {import("../link/guest.js").Guest} guest
   * @param {{ changed: () => void, saved: (take: Take) => void, save?: (name: string, blob: Blob) => void }} o
   */
  constructor(guest, { changed, saved, save = download }) {
    this.guest = guest;
    this.changed = changed;
    this.saved = saved;
    this.save = save;
    guest.addEventListener("change", () => this.#offered());
  }

  get list() {
    return [...this.#all.values()];
  }

  #offered() {
    const offered = new Map(this.guest.recordings.map((r) => [r.id, r]));
    for (const [id, take] of this.#all) if (!offered.has(id) && take.state !== "here" && this.guest.state === "in" && !this.guest.you.record) this.#all.delete(id);
    for (const r of offered.values()) if (!this.#all.has(r.id)) this.#all.set(r.id, { id: r.id, name: r.name, type: r.type, bytes: r.bytes, got: 0, state: "offered", lumps: [], small: [], loose: 0 });
    this.#next();
  }

  /** @param {number} id */
  get(id) {
    const take = this.#all.get(id);
    if (!take || take.state === "coming" || take.state === "waits") return;
    if (take.state === "here") return this.#give(take);
    take.state = "waits";
    this.#next();
    this.changed();
  }

  /** @param {number} id */
  stop(id) {
    const take = this.#all.get(id);
    if (!take || take.state === "here") return;
    const coming = take.state === "coming";
    take.state = "offered";
    if (coming) this.guest.stopFetch();
    this.changed();
  }

  /** The next one that waits begins, when the link stands and none is coming. */
  async #next() {
    if (this.#now || this.guest.state !== "in") return;
    const take = this.list.find((x) => x.state === "waits" && this.guest.recordings.some((r) => r.id === x.id));
    if (!take) return;
    this.#now = take.id;
    take.state = "coming";
    const whole = await this.guest.fetch(take.id, (bytes, at) => this.#add(take, bytes, at), take.got);
    this.#now = 0;
    if (whole && take.got === take.bytes) {
      take.state = "here";
      this.#give(take);
      this.saved(take);
    } else if (take.state === "coming") take.state = "waits"; // the link went: it goes on once the guest is back ("change"), never at once, or a link that sends nothing would be asked without end
    this.changed();
    if (take.state !== "waits") this.#next();
  }

  /** @param {Take} take @param {Uint8Array} bytes @param {number} at */
  #add(take, bytes, at) {
    if (at !== take.got) return;
    take.small.push(bytes);
    take.got += bytes.length;
    take.loose += bytes.length;
    if (take.loose >= LUMP || take.got === take.bytes) {
      take.lumps.push(new Blob(/** @type {any} */ (take.small)));
      Object.assign(take, { small: [], loose: 0 });
    }
    this.changed();
  }

  /** @param {Take} take */
  #give(take) {
    this.save(take.name, new Blob(take.lumps, { type: take.type }));
  }
}
