// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The person's desk is kept on this device: half a second after its last change (a part, a switch, a control), and at once as the
// page goes, so it opens as it was left.
//   DESK_KEY              where it is kept in the settings store
//   keepLeftDesk(store)   a change the last page could not write in time is kept now, before any desk is read
//   keepDesk({ rig, store })   keeps it from now on; { flush }: a change that still waits is kept now

import { keepLeft, takeLeft } from "./device.js";
import { toSaved } from "./free.js";

export const DESK_KEY = "desk";

/**
 * The desk a page put aside as it went ( its last change was not kept yet), kept now, before any desk
 * is read; nothing where there is none. A page calls it once as it starts.
 * @param {{ put: (store: string, key: string, value: any) => Promise<unknown> }} store
 */
export async function keepLeftDesk(store) {
  const json = takeLeft();
  if (json === null) return;
  try {
    await store.put("settings", DESK_KEY, JSON.parse(json));
  } catch (err) {
    console.warn("Patchdeck: the desk put aside as the last page went was not kept:", err);
  }
}

/** @param {{ rig: import("./rig.js").Rig, store: import("./store.js").Store }} o */
export function keepDesk({ rig, store }) {
  let keeping = 0;
  const save = () => {
    clearTimeout(keeping);
    keeping = 0;
    // once kept, what the page put aside as it went (leave) is older than the kept desk: it goes
    store.put("settings", DESK_KEY, toSaved(rig)).then(() => takeLeft(), (err) => console.warn("Patchdeck: the desk was not kept:", err));
  };
  const keep = () => {
    if (rig.visitors) return; // what visitors do is not the owner's
    clearTimeout(keeping);
    keeping = /** @type {any} */ (setTimeout(save, 500));
  };
  const flush = () => keeping && save();
  // a change still waiting is kept as the page goes (hidden, or closed and loaded again): put aside at once in the device's small
  // storage, which writes as it is called (a page that is going cannot finish a write to IndexedDB), and written to IndexedDB too,
  // which a page put away but not closed finishes; the next page takes it (keepLeftDesk)
  const leave = () => {
    if (!keeping) return;
    keepLeft(JSON.stringify(toSaved(rig)));
    save();
  };
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
  addEventListener("pagehide", leave);
  rig.addEventListener("change", keep);
  rig.addEventListener("set", keep);
  return { flush };
}
