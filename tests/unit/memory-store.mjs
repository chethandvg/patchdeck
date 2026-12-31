// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A stand-in for the app's Store (src/store.js, IndexedDB) for the unit tests: the same stores, in memory.
import { STORES } from '../../src/store.js';

/** A store in memory with the Store's interface: what one visit keeps, the next one reads. */
export function memoryStore() {
  const data = new Map(STORES.map((s) => [s, new Map()]));
  const read = async (s, k) => ({ ok: true, value: data.get(s).get(k) });
  return {
    open: async () => data,
    read,
    all: async (s) => [...data.get(s).values()],
    get: async (s, k) => (await read(s, k)).value,
    put: async (s, k, v) => (data.get(s).set(k, v), k),
    update: async (s, k, change) => void data.get(s).set(k, structuredClone(change(data.get(s).get(k)))),
    putAll: async (s, entries) => entries.forEach(([k, v]) => data.get(s).set(k, v)),
    remove: async (s, keys) => keys.forEach((k) => data.get(s).delete(k)),
    clear: async (s) => data.get(s).clear(),
  };
}
