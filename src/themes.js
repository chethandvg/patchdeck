// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The body colours of the person's own, kept on the device: each a name and its seeds (CSS text, design-system's setSeeds), in one
// list in the settings store. The Body colour choice in Settings shows them after the four built-in ones; the editor
// (theme-editor.js) makes and changes them, and Save and share brings more. A body colour kept by the app before it had this list
// (one, "Your own", with the page's settings) is the list's first.
// The app may be open twice: every change is made on the list as the device keeps it then (Store.update), never by writing this page's
// own list over it, and each page is told of it (`beside`, a channel between them) and reads the list again.
// Events: "change", after every change, once it is in the list (keeping it takes a moment more: `kept`); "beside", when another page
// changed it, after "change".

import { THEMES, lookOf } from "./theme-file.js";
import { t } from "./text.js";

/** Where the list is kept: the settings store, under this key. */
export const THEMES_KEY = "themes";
/** The most a device keeps: the choice in Settings stays one a person can look over. */
export const MOST_THEMES = 24;
/** The most letters of a name, as in a shared file. */
export const MOST_NAME = 80;

/** @typedef {{ id: string, name: string, seeds: Record<string, string> }} Own A body colour of one's own; its `id` stands in the settings as the colour worn. */
/** @typedef {{ theme: string, seeds?: Record<string, string>, seedsName?: string }} Prefs The page's settings, as far as they name the body colour. */

const cut = (/** @type {string} */ name) => [...name.trim()].slice(0, MOST_NAME).join("").trim();
const alike = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);
/** An id that no other page of the app gives as well. */
const newId = () => `own:${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
/** What the store holds, as a list of colours; what cannot be read as one is left out. @param {any} kept @returns {Own[]} */
const listOf = (kept) => (Array.isArray(kept) ? kept : []).filter((x) => typeof x?.id === "string" && typeof x.name === "string" && x.seeds && lookOf(x.seeds));

export class Themes extends EventTarget {
  /** @type {Own[]} */
  list = [];
  /** The last writing of the list. @type {Promise<unknown>} */
  kept = Promise.resolve();
  /** Each change's own number: a list that is read while a later one is on its way is not taken. */
  #turn = 0;

  /**
   * @param {Pick<import("./store.js").Store, "get" | "read" | "update">} store
   * @param {readonly string[]} [taken] Names no own colour may have: the built-in ones'.
   * @param {Pick<BroadcastChannel, "postMessage" | "addEventListener"> | null} [beside] The app's other pages.
   */
  constructor(store, taken = [], beside = null) {
    super();
    this.store = store;
    this.taken = taken;
    this.beside = beside;
    beside?.addEventListener("message", async () => {
      const turn = this.#turn;
      const { ok, value } = await this.store.read("settings", THEMES_KEY);
      if (ok) this.#from(listOf(value), turn);
    });
  }

  /**
   * Reads the list; one that cannot be read as a colour is left out. A colour the settings themselves held (the app before this list)
   * goes into it, and the settings then name it: true, and whoever holds the settings keeps them.
   * @param {Prefs} prefs
   */
  async open(prefs) {
    this.list = listOf(await this.store.get("settings", THEMES_KEY));
    if (!prefs.seeds) return false;
    const own = lookOf(prefs.seeds) ? this.add(prefs.seedsName || t("share.theme.own"), prefs.seeds) : null;
    await this.kept; // in the list before it leaves the settings
    if (prefs.theme === "own") prefs.theme = own?.id ?? "";
    delete prefs.seeds;
    delete prefs.seedsName;
    return true;
  }

  /** @param {string} id */
  get(id) {
    return this.list.find((x) => x.id === id);
  }

  /** What a page wears for the body colour `name` of the settings, as design-system's setSeeds and setTheme take it: one of the four, the system's ("", also for one that is gone), or one of the person's own. @param {string} name @returns {{ seeds: Record<string, string> | null, theme: string }} */
  look(name) {
    return { seeds: this.get(name)?.seeds ?? null, theme: THEMES.includes(name) ? name : "" };
  }

  /** Whether the device keeps one more. */
  get room() {
    return this.list.length < MOST_THEMES;
  }

  /** @param {Own[]} list */
  #take(list) {
    this.list = list;
    this.dispatchEvent(new Event("change"));
  }

  /** The list as the device keeps it, read as change number `turn` was the last: what another page changed comes in. @param {Own[]} list @param {number} turn */
  #from(list, turn) {
    if (turn !== this.#turn || alike(list, this.list)) return;
    this.#take(list);
    this.dispatchEvent(new Event("beside"));
  }

  /** Changes the list here at once, and then as the device keeps it, which may hold what another page made meanwhile. @param {(list: Own[]) => Own[]} change */
  #change(change) {
    const turn = (this.#turn += 1);
    this.#take(change(this.list));
    let list = this.list;
    this.kept = this.store.update("settings", THEMES_KEY, (kept) => (list = change(listOf(kept)))).then(() => {
      this.#from(list, turn);
      this.beside?.postMessage("changed");
    });
  }

  /** A name no other colour has: the name itself, else with the next number ("Lagoon 2"). @param {string} name @param {string} [but] The colour that is to have it. @param {Own[]} [list] */
  free(name, but, list = this.list) {
    const base = cut(name) || t("share.theme.own");
    const used = new Set([...this.taken, ...list.filter((x) => x.id !== but).map((x) => x.name)].map((x) => x.toLowerCase()));
    if (!used.has(base.toLowerCase())) return base;
    const stem = base.replace(/ \d+$/, "");
    for (let n = 2; ; n += 1) {
      const next = t("theme.name.next", { name: [...stem].slice(0, MOST_NAME - 4).join(""), number: n });
      if (!used.has(next.toLowerCase())) return next;
    }
  }

  /**
   * A new colour, or null where the device keeps no more. The same one again (its name and its seeds) is the one that is there, unless
   * it is to be changed further (`fresh`: the editor's), which must never change one that is kept.
   * @param {string} name @param {Record<string, string>} seeds @param {boolean} [fresh] @returns {Own | null}
   */
  add(name, seeds, fresh = false) {
    const there = !fresh && this.list.find((x) => x.name === cut(name) && alike(Object.entries(x.seeds).sort(), Object.entries(seeds).sort()));
    if (there) return there;
    if (!this.room) return null;
    const own = { id: newId(), name, seeds: { ...seeds } };
    this.#change((list) => [...list, { ...own, name: this.free(name, own.id, list) }]);
    return /** @type {Own} */ (this.get(own.id));
  }

  /** Another name; the one it got (free). @param {string} id @param {string} name */
  rename(id, name) {
    const own = this.get(id);
    if (!own) return "";
    const next = this.free(name || own.name, id);
    if (next !== own.name) this.#change((list) => list.map((x) => (x.id === id ? { ...x, name: this.free(next, id, list) } : x)));
    return next;
  }

  /** Its seeds changed. @param {string} id @param {Record<string, string>} seeds */
  change(id, seeds) {
    if (!this.get(id)) return;
    this.#change((list) => list.map((x) => (x.id === id ? { ...x, seeds: { ...seeds } } : x)));
  }

  /** @param {string} id */
  remove(id) {
    if (!this.get(id)) return;
    this.#change((list) => list.filter((x) => x.id !== id));
  }
}
