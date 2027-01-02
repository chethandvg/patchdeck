// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the synth and the instrument share on the page: a module whose face has a grid of keys (the part "keys") that plays
// its kind's keyboard (kinds.js), by any number of fingers that may slide from key to key, by a bare click, by the
// computer's keys and by a MIDI keyboard; and the row that says which module has those two (play-keys.js).
// A module says which cell plays which key: keyAt(index), and cellOf(key).

import { DjModule, announce, boxOf, pointOf } from "@chethandvg/design-system";
import { MIDI_WORDS, keepMidiKeys } from "../device.js";
import { moduleWords } from "../names.js";
import { sayLine } from "../line.js";
import { notesKey } from "../sheet.js";
import { att, joined, says, t } from "../text.js";

/** How long a bare click on a key (a screen reader, a switch) holds its note, in ms. */
const BARE_NOTE_MS = 500;
/** A computer key's name on an English keyboard ("KeyZ" is Z). @param {string} code */
export const keyName = (code) => code.replace(/^(Key|Digit)/, "");

export class DjPlayed extends DjModule {
  /** The key cell `index` plays, or null. @param {number} index @returns {number | null} */
  keyAt(index) {
    return index;
  }

  /** The cells that play `key`. @param {number} key @returns {number[]} */
  cellsOf(key) {
    return [key];
  }

  /** The row that says who has the computer's keys and the MIDI keyboard, and gives them. */
  get hands() {
    return `<div class="ky"><dj-button name="hands" ${att("label", "keys.computer")} ${att("aria", "keys.computer.how")} toggle lamp></dj-button><dj-button name="midi" ${att("label", "keys.midi")} ${att("aria", "keys.midi.how")} toggle lamp></dj-button><p class="pd-say" name="has"></p></div>${notesKey()}`;
  }

  /** Joins the grid and the row to the module (called by wire). @param {Record<string, any>} p */
  wireKeys(p) {
    const keys = this.rig.keys;
    p.keys.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => {
      const { index, on, bare } = e.detail;
      if (on) {
        const key = this.keyAt(index);
        const note = key === null ? null : this.state.press(key, e.timeStamp, this.#hard(index));
        if (note) this.#held.set(index, [/** @type {number} */ (key), note]);
        return;
      }
      // its own note is let go, and no other: another hand may hold the same key (play-keys.js)
      const held = this.#held.get(index);
      this.#held.delete(index);
      if (!held) return;
      if (!bare) return this.state.lift(...held);
      // a bare click (a screen reader, a switch or the voice) cannot hold a key: its note is held for half a second
      setTimeout(() => this.state?.lift(...held), BARE_NOTE_MS);
    });
    p.keys.addEventListener("pointerdown", () => keys?.touched(this.state.id));
    // where a finger is, for as long as the grid tells of what it pressed
    for (const type of ["pointerdown", "pointermove"]) {
      p.keys.addEventListener(type, (/** @type {PointerEvent} */ e) => (this.#y = pointOf(e).y), { capture: true });
      p.keys.addEventListener(type, () => (this.#y = null));
    }
    keys?.addEventListener("down", this.#down);
    keys?.addEventListener("change", this.#who);
    this.#keys = keys;
    this.#control = /** @type {any} */ (this.closest("dj-stage"))?.control ?? null;
    this.#control?.addEventListener("change", this.#who);
    this.#who();
  }

  /** Where the finger that presses now is, from top to bottom of the desk; null for any other press. @type {number | null} */
  #y = null;

  /** How hard cell `index` is pressed: by the place of the finger on it, where the module says so. @param {number} index @returns {number | undefined} */
  #hard(index) {
    if (this.#y === null || !this.state.placed) return undefined;
    const { top, height } = boxOf(this.parts.keys.list[index].button); // in the desk's directions, also where the page turned it
    return this.state.placed((this.#y - top) / height);
  }

  /** The key and the note each cell holds. @type {Map<number, [number, any]>} */
  #held = new Map();
  /** @type {import("../play-keys.js").PlayKeys | null} */
  #keys = null;
  /** @type {import("../control.js").Control | null} the page's MIDI */
  #control = null;

  unwire() {
    this.#keys?.removeEventListener("down", this.#down);
    this.#keys?.removeEventListener("change", this.#who);
    this.#control?.removeEventListener("change", this.#who);
    this.#keys = this.#control = null;
    this.#held.clear();
    this.state?.silence();
  }

  /** A key played from the computer's keys or a MIDI keyboard shows itself down. @param {any} e */
  #down = (e) => {
    const { id, key, on } = e.detail;
    if (id === this.state?.id) for (const i of this.cellsOf(key)) this.parts.keys.list[i]?.button.toggleAttribute("data-down", on);
  };

  /** Who has the keys, in words and on the two keys. */
  #who = () => {
    const { parts: p, state } = this;
    const keys = this.#keys;
    if (!keys || !state) return;
    const mine = keys.id === state.id;
    p.hands.pressed = mine;
    p.midi.pressed = keys.midi;
    // a MIDI keyboard that is switched on and not there: why, in the controller's own words
    const waits = mine && keys.midi && !this.#control?.ports?.input;
    const has = joined([mine ? t(keys.midi && !waits ? "keys.here.both" : "keys.here") : keys.id ? t("keys.there", { module: moduleWords(keys.id) }) : t("keys.nowhere"), waits && this.#control?.status], "kit.sentences.stopped");
    if (p.has.textContent !== has) p.has.textContent = has;
  };

  /** The row's own keys; true when it was one of them. @param {string} name */
  pressKeys(name) {
    const keys = this.#keys;
    if (!keys || (name !== "hands" && name !== "midi")) return false;
    if (name === "hands") keys.give(keys.id === this.state.id ? null : this.state.id);
    else {
      const on = !keys.midi;
      if (on && !this.#control?.caps.midi) return sayLine(says(this.label, MIDI_WORDS.none)), this.#who(), true;
      keys.useMidi(on);
      keepMidiKeys(on);
      if (on) {
        if (keys.id !== this.state.id) keys.give(this.state.id);
        this.#control?.connect(); // from this tap: the browser may ask
      }
    }
    this.#who();
    announce(says(this.label, this.parts.has.textContent));
    return true;
  }
}
