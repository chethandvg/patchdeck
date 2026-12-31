// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The practice desk: the page a lesson is learned on (src/lessons/). It is this same app, opened as ./?practice in a frame of
// the page that gives the lesson, so the person's own desk, its sound, its tracks and its loops stay whole and untouched in the
// page around it, whatever is done here. A practice desk wears the person's settings and keeps nothing: every place where the
// app keeps something asks here, and there are only three.
//   practising        whether this page is one
//   PracticeStore     the app's store (store.js): the settings are read from the device, all else starts empty, and every
//                     change stays in this page's memory
//   practiceStorage   the browser's small storage (device.js): the same, for the choices about this device a lesson needs
// What else the app keeps on a device (copies of music, the service worker) is switched off for it in device.js.

import { STORES, Store } from "./store.js";

/** Whether this page is a lesson's practice desk. */
export const practising = new URLSearchParams(globalThis.location?.search ?? "").has("practice");

/** What a practice desk does not take from the person's settings: their own free desk. */
const NOT_READ = new Set(["desk:free"]);

export class PracticeStore extends Store {
  /** @type {Map<string, Map<string, any>>} */
  #here = new Map(STORES.map((name) => [name, new Map()]));

  /** @param {string} store @returns {Map<string, any>} */
  #of(store) {
    return /** @type {Map<string, any>} */ (this.#here.get(store));
  }

  /** @override @param {(typeof STORES)[number]} store @param {string} key @returns {Promise<{ ok: boolean, value?: any }>} */
  async read(store, key) {
    const here = this.#of(store);
    if (here.has(key) || store !== "settings" || NOT_READ.has(key)) return { ok: true, value: here.get(key) };
    return super.read(store, key);
  }

  /** @override @param {(typeof STORES)[number]} store */
  async all(store) {
    return [...this.#of(store).values()];
  }

  /** @override @param {(typeof STORES)[number]} store */
  async keys(store) {
    return [...this.#of(store).keys()];
  }

  /** @override @param {(typeof STORES)[number]} store @param {string} key @param {any} value @returns {Promise<{ ok: boolean, value?: any }>} */
  async put(store, key, value) {
    this.#of(store).set(key, value);
    return { ok: true, value: key };
  }

  /** @override @param {(typeof STORES)[number]} store @param {string} key @param {(kept: any) => any} change @returns {Promise<{ ok: boolean }>} */
  async update(store, key, change) {
    return this.put(store, key, change((await this.read(store, key)).value));
  }

  /** @override @param {(typeof STORES)[number]} store @param {[string, any][]} entries */
  async putAll(store, entries) {
    for (const [key, value] of entries) this.#of(store).set(key, value);
    return { ok: true };
  }

  /** @override @param {(typeof STORES)[number]} store @param {string[]} keys */
  async remove(store, keys) {
    for (const key of keys) this.#of(store).set(key, undefined); // a setting removed here is not read from the device again
    if (store !== "settings") for (const key of keys) this.#of(store).delete(key);
    return { ok: true };
  }

  /** @override @param {(typeof STORES)[number]} store */
  async clear(store) {
    this.#of(store).clear();
    return { ok: true };
  }
}

/** The choices about this device that a practice desk takes over: where the headphones are, the inputs, the recorder's format, a MIDI keyboard. */
const TAKEN = new Set(["patchdeck.route", "patchdeck.sink", "patchdeck.inputs", "patchdeck.recordFormat", "patchdeck.midikeys"]);
/** @type {Map<string, string | null>} */
const chosen = new Map();
/** What the device keeps under `key`, for a choice that is taken over; null where storage is blocked. @param {string} key */
function onDevice(key) {
  try {
    return TAKEN.has(key) ? (globalThis.localStorage?.getItem(key) ?? null) : null;
  } catch {
    return null;
  }
}

/** The browser's small storage as a practice desk has it. */
export const practiceStorage = /** @type {Storage} */ (/** @type {unknown} */ ({
  /** @param {string} key */
  getItem: (key) => (chosen.has(key) ? /** @type {string | null} */ (chosen.get(key)) : onDevice(key)),
  /** @param {string} key @param {string} value */
  setItem: (key, value) => void chosen.set(key, value),
  /** @param {string} key */
  removeItem: (key) => void chosen.set(key, null),
}));
