// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Small things kept on the device, in IndexedDB: the Library's records (each track's name, length and
// fingerprint, the size of its kept copy, and a kept file or folder handle where the browser has one),
// the person's own lists of tracks (crates), the tracks the person removed while a folder was kept, each
// track's analysis (tempo, beat grid, key and the waveform's band peaks, about 360 kB for five minutes)
// and its cue points beside it, and the person's settings. The music itself is not kept here: the
// Library's copies are files in the origin's private storage (room.js, library/<fingerprint>), and a
// track without a copy stays where it is on the device.

const NAME = "patchdeck";
const VERSION = 5; // 2: the "removed" store; 3: the "analysis" store; 4: the "cues" store; 5: the "crates" store
/** The stores: tracks by fingerprint, kept folders by name, removed fingerprints, analyses and cue points by fingerprint, settings by name, crates by their id. */
export const STORES = /** @type {const} */ (["tracks", "folders", "removed", "analysis", "cues", "settings", "crates"]);

/**
 * One database, opened once. Where IndexedDB is not there (or blocked), everything still works for
 * this visit and nothing is kept: get gives undefined, all gives [], and put and remove do nothing.
 */
export class Store {
  /** @type {Promise<IDBDatabase | null> | null} */
  #db = null;

  /** @param {IDBFactory | undefined} [factory] */
  constructor(factory = globalThis.indexedDB) {
    this.factory = factory;
  }

  /** @returns {Promise<IDBDatabase | null>} */
  open() {
    this.#db ??= new Promise((resolve) => {
      if (!this.factory) return resolve(null);
      try {
        const req = this.factory.open(NAME, VERSION);
        req.onupgradeneeded = () => {
          for (const store of STORES) if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store);
        };
        req.onsuccess = () => {
          // a newer version of the app in another tab needs the database: this page lets it go
          req.result.onversionchange = () => req.result.close();
          resolve(req.result);
        };
        req.onerror = req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.#db;
  }

  /**
   * Runs one request on one store.
   * @template T
   * @param {(typeof STORES)[number]} store
   * @param {IDBTransactionMode} mode
   * @param {(s: IDBObjectStore) => IDBRequest<T> | void} act
   * @returns {Promise<T | undefined>}
   */
  async #run(store, mode, act) {
    const db = await this.open();
    if (!db) return undefined;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, mode);
        const req = act(tx.objectStore(store));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = tx.onabort = () => resolve(undefined);
      } catch {
        resolve(undefined); // a value that cannot be stored (a handle in a browser that cannot keep one)
      }
    });
  }

  /** @param {(typeof STORES)[number]} store @param {string} key */
  get(store, key) {
    return this.#run(store, "readonly", (s) => s.get(key));
  }

  /** Every value of a store. @param {(typeof STORES)[number]} store */
  async all(store) {
    return /** @type {any[]} */ ((await this.#run(store, "readonly", (s) => s.getAll())) ?? []);
  }

  /** Every key of a store, without reading its values. @param {(typeof STORES)[number]} store */
  async keys(store) {
    return /** @type {string[]} */ ((await this.#run(store, "readonly", (s) => s.getAllKeys())) ?? []);
  }

  /** @param {(typeof STORES)[number]} store @param {string} key @param {any} value */
  put(store, key, value) {
    return this.#run(store, "readwrite", (s) => s.put(value, key));
  }

  /** Several values in one transaction. @param {(typeof STORES)[number]} store @param {[string, any][]} entries [key, value] */
  putAll(store, entries) {
    return this.#run(store, "readwrite", (s) => {
      for (const [key, value] of entries) s.put(value, key);
    });
  }

  /** @param {(typeof STORES)[number]} store @param {string[]} keys */
  remove(store, keys) {
    return this.#run(store, "readwrite", (s) => {
      for (const key of keys) s.delete(key);
    });
  }

  /** @param {(typeof STORES)[number]} store */
  clear(store) {
    return this.#run(store, "readwrite", (s) => s.clear());
  }
}
