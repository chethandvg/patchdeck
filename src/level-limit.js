// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A highest level for this device, which a teacher or a parent locks behind a code of their own.
//   lock(most, code)   the master's Level and Phones go no higher than `most` (a place of the Level fader), the Limiter stays
//                      on, and the engine's limiters keep to it as well. Rig.most holds it for every hand and every desk
//   unlock(code)       takes it away again; resolves with whether the code was right
//   mostGain()         the same as a gain (1 at most), for what sounds beside the desk: a phone that plays along with an event
//                      (event/voice.js), and what a guest hears (event/hear.js)
// Kept on the device: the level, and the code as a salted hash (PBKDF2 with SHA-256), never the code. It is a help and no safe:
// whoever clears this site's data on the device clears it too, and the page says so. A page of the app that is open beside this
// one follows a change (the browser's "storage" event).

import { clamp, gainOf } from "@chethandvg/design-system/core.js";
import { LEVEL_KEY, keepLevel, keptLevel } from "./device.js";

/** The fewest characters of a code. */
export const CODE_LEAST = 4;
/** The hash's rounds: OWASP's Password Storage Cheat Sheet asks for 600 000 of PBKDF2 with SHA-256. Each kept hash says its own. */
const ROUNDS = 600000;

const hex = (/** @type {Uint8Array} */ bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytesOf = (/** @type {string} */ text) => Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));

/** @param {string} code @param {Uint8Array} salt @param {number} rounds */
async function hashOf(code, salt, rounds) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(code.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: /** @type {Uint8Array<ArrayBuffer>} */ (salt), iterations: rounds }, key, 256)));
}

/** A kept level that is whole, or null. @param {Record<string, any>} kept @returns {{ most: number, salt: string, hash: string, rounds: number } | null} */
const whole = (kept) => (typeof kept.most === "number" && kept.most >= 0 && kept.most < 1 && [kept.salt, kept.hash].every((v) => typeof v === "string" && v) && Number.isInteger(kept.rounds) && kept.rounds > 0 ? /** @type {any} */ (kept) : null);

/** The highest level that holds on this page now, as a gain (LevelLimit keeps it). */
let loud = 1;
/** The locked highest level as a gain, 1 for none: for what sounds beside the desk. */
export const mostGain = () => loud;

export class LevelLimit extends EventTarget {
  /** @type {ReturnType<typeof whole>} */
  #kept;

  /** @param {{ rig: import("./rig.js").Rig, store?: Storage | null, g?: any }} o `store`, `g`: other ones than the device's and the page's, for the tests. */
  constructor({ rig, store, g = globalThis }) {
    super();
    this.rig = rig;
    this.store = store;
    /** Whether a code can be kept as a hash here (the browser's cryptography: a secure page). */
    this.able = !!g.crypto?.subtle;
    this.#take();
    g.addEventListener?.("storage", (/** @type {StorageEvent} */ e) => (e.key === LEVEL_KEY || e.key === null) && this.#take());
  }

  /** The highest place of the Level fader; 1: no level is locked. */
  get most() {
    return this.#kept?.most ?? 1;
  }

  get locked() {
    return !!this.#kept;
  }

  /** What the device keeps holds from now on. */
  #take() {
    this.#kept = whole(keptLevel(this.store));
    this.rig.most = this.most;
    loud = Math.min(1, gainOf(this.most));
    this.dispatchEvent(new Event("change"));
  }

  /** @param {number} most @param {string} code @returns {Promise<"" | "locked" | "short" | "unkept">} "" once it is locked, or why not. */
  async lock(most, code) {
    if (this.locked) return "locked";
    if ([...code].length < CODE_LEAST) return "short";
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashOf(code, salt, ROUNDS);
    if (this.locked) return "locked"; // another page of the app locked one meanwhile
    if (!keepLevel({ most: clamp(most, 0, 0.999), salt: hex(salt), hash, rounds: ROUNDS }, this.store)) return "unkept";
    this.#take();
    return "";
  }

  /** @param {string} code */
  async unlock(code) {
    const kept = this.#kept;
    if (!kept) return true;
    if ((await hashOf(code, bytesOf(kept.salt), kept.rounds)) !== kept.hash) return false;
    keepLevel(null, this.store);
    this.#take();
    return true;
  }
}
