// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The computer's keys and a MIDI keyboard play one module of the desk at a time: the synth or an instrument (every kind with
// kinds.js's keyboard). One PlayKeys for the page, so that a key never plays two of them:
//   - the computer's keys are one list by place (web-audio-kit's KEY_CODES: Z to M and Q to U on an English keyboard with
//     the black keys between), the same for every module; which note each plays is the module's (keyAt);
//   - who has them: the first such module on the desk, until a person gives them to another (its key Computer keys, or a
//     press of a finger or the mouse on its own keys); pressed again, the key gives them to none. A module that is switched
//     off or leaves loses them to the first one there is, and gets them back when it is on again;
//   - a MIDI keyboard plays the same module once the person switches it on (its key MIDI keyboard, kept on the device): its
//     notes as loud as they were struck, its sustain pedal and its pitch wheel (midi.js, Keybed). The controller's glue
//     (control.js) hands over every message that no mapping has;
//   - a key let go always lets its own note go, whatever happened meanwhile, and a keyboard that is unplugged lets go of
//     all it held: a note never sticks.
// It sends "change" (who has the keys, MIDI on or off) and "down" { id, key, on } (a key of module `id`, for its face).

import { KEY_CODES } from "@chethandvg/web-audio-kit/keys.js";
import { Keybed } from "./midi.js";

/** Whether an element takes the keys typed on it (a text field, a list). @param {EventTarget | null} target */
const typing = (target) => !!(/** @type {any} */ (target)?.matches?.("input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]"));

export class PlayKeys extends EventTarget {
  /** @type {string | null | undefined} the module a person gave the keys to: null for none, undefined while nobody chose */
  #given = undefined;
  /** @type {Map<string, { module: any, key: number, note: unknown, from?: string }>} what is held: a computer key's code, or a MIDI note of the input `from` */
  #held = new Map();
  /** @type {Map<string, Keybed>} each MIDI input's own keys and pedals, by its id */
  #beds = new Map();
  /** A MIDI keyboard plays too. */
  midi = false;

  /** @param {import("./rig.js").Rig} rig @param {{ midi?: boolean, may?: (id: string) => boolean }} [options] `may`: which modules a hand here may play (a guest's page: those the host handed over); else the rig says (Rig.may). */
  constructor(rig, { midi = false, may = (id) => rig.may(id) } = {}) {
    super();
    this.rig = rig;
    this.midi = midi;
    this.may = may;
    let had = "";
    rig.addEventListener("change", () => {
      for (const [by, { module }] of this.#held) if (!module.on || rig.get(module.id) !== module) this.#let(by);
      if (this.id === had) return;
      had = this.id;
      this.#changed();
    });
  }

  /** Listens to the page's keys. @param {Document} [page] */
  listen(page = document) {
    page.addEventListener("keydown", (e) => this.key(e));
    page.addEventListener("keyup", (e) => this.#let(e.code));
    addEventListener("blur", () => this.letGo("key")); // the page loses the keys (another window)
  }

  /** The module that has the keys, or null. @returns {any} */
  get module() {
    if (this.#given === null) return null;
    const players = [...this.rig.modules.values()].filter((m) => /** @type {any} */ (m).keyAt && m.on && this.may(m.id));
    return players.find((m) => m.id === this.#given) ?? players[0] ?? null;
  }

  /** Its id, "" for none. */
  get id() {
    return this.module?.id ?? "";
  }

  /** Gives the keys to module `id` (null: to none). What is held of another is let go. @param {string | null} id */
  give(id) {
    if (this.#given === id) return;
    const was = this.module;
    this.#given = id;
    if (this.module === was) return;
    this.letGo();
    if (was) this.#bend(was, 0);
    this.#changed();
  }

  /** A hand played on module `id` itself: it gets the keys, unless the person gave them to none. @param {string} id */
  touched(id) {
    if (this.#given !== null) this.give(id);
  }

  /** A MIDI keyboard plays, or not. @param {boolean} on */
  useMidi(on) {
    if (this.midi === on) return;
    this.midi = on;
    if (!on) this.letGo("midi");
    this.#changed();
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }

  /** A computer key goes down. @param {KeyboardEvent} e */
  key(e) {
    if (this.rig.away) return;
    const i = KEY_CODES.indexOf(e.code);
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const { module } = this;
    if (!module) return;
    e.preventDefault();
    if (e.repeat || this.#held.has(e.code)) return;
    this.#press(e.code, module, module.keyAt(i), e.timeStamp);
  }

  /** @param {string} by @param {any} module @param {number | null} key @param {number} at @param {number} [velocity] @param {string} [from] */
  #press(by, module, key, at, velocity, from) {
    const note = key === null ? null : module.press(key, at, velocity);
    if (!note) return;
    this.#held.set(by, { module, key: /** @type {number} */ (key), note, from });
    this.#face(module, /** @type {number} */ (key), true);
  }

  /** What `by` holds is let go. @param {string} by */
  #let(by) {
    const held = this.#held.get(by);
    if (!held) return;
    this.#held.delete(by);
    held.module.lift(held.key, held.note);
    this.#face(held.module, held.key, false);
  }

  /** @param {any} module @param {number} key @param {boolean} on */
  #face(module, key, on) {
    this.dispatchEvent(new CustomEvent("down", { detail: { id: module.id, key, on } }));
  }

  /** Lets go of everything held: by the computer's keys ("key"), by the MIDI keyboard ("midi"), or both. @param {"key" | "midi"} [by] */
  letGo(by) {
    for (const held of [...this.#held.keys()]) if (!by || held.startsWith("midi ") === (by === "midi")) this.#let(held);
    if (by !== "key") this.#beds.clear(); // a pedal held is held no more
  }

  /** The MIDI inputs there are now, by their ids: what one that is gone held is let go, and its wheel is at rest. @param {string[]} ids */
  inputs(ids) {
    for (const id of this.#beds.keys()) {
      if (ids.includes(id)) continue;
      this.#beds.delete(id);
      for (const [by, { from }] of [...this.#held]) if (from === id) this.#let(by);
      if (this.module) this.#bend(this.module, 0);
    }
  }

  /**
   * A message of a MIDI keyboard that no mapping has (control.js). Gives the module it was for, or null where it plays nothing.
   * @param {import("./midi.js").Message} m @param {number} at When it came (page time, ms). @param {string} [from] The input it came from, by its id.
   */
  message(m, at, from = "") {
    const { module } = this;
    if (!this.midi || !module) return null;
    let bed = this.#beds.get(from);
    if (!bed) this.#beds.set(from, (bed = new Keybed()));
    const did = bed.take(m);
    for (const one of did) {
      if (one.act === "on") this.#press(`midi ${from} ${one.id}`, module, module.keyOf(one.note), at, module.struck?.(one.velocity) ?? one.velocity, from);
      else if (one.act === "off") this.#let(`midi ${from} ${one.id}`);
      else this.#bend(module, one.semitones);
    }
    return did.length ? module : null;
  }

  /** The pitch wheel: an instrument's notes bend with it (the synth has no bend). @param {any} module @param {number} semitones */
  #bend(module, semitones) {
    if (module.bend === undefined) return;
    module.bend = 2 ** (semitones / 12);
    this.rig.sound?.push(module);
  }
}
