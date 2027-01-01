// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A walk through one lesson (table.js) on a desk: which step it is at, and whether that step is done. A step is done when its
// check says so, and a check reads the rig (what is on the desk, how each control stands), what happened to it, and the
// engine's readings, never a click: so the screen, the computer's keys, a screen reader and a hardware controller all pass
// it. No page needed: the tests walk every lesson in Node, on the real engine.
//
// What a check may ask of the walk `x`:
//   get(id)                 a module's state (rig.js, kinds.js); value(id, control) how one of its controls stands
//   plays(id)               a deck plays
//   level(id, band)         how loud what leaves a module was in the last bar, in dBFS: the loudest reading of BAR seconds of
//                           sound, of one band ("low", "mid", "high") or of all; -Infinity for none. hears(id, band): over FLOOR
//   lost(id, from, band)    how much of what leaves module `from` does not leave module `id` further on, in dB
//   apart(id, other)        how far two decks' beats are apart, in beats (0 together, 0.5 the most)
//   jumped(id)              a deck's place jumped since the step began (a tap on its bar, a cue point); landed(id) where its
//                           latest jump led to, in seconds of the track as its cue points are, NaN for none
//   nudged(id)              a deck was nudged since then, and is let go
//   rolled(id)              a loop roll held a deck since then, and is let go
//   struck(id)              a pad was hit, or a key played, on a module since then
//   was                     what the step's `note` took down as it began
//   desk                    the desk's other parts: the Library (tracks, list), share, recorder, control, together,
//                           event, and on a guest's page guest
// It sends "step" (another step) and "done" (this one is done).

import { BAND_NAMES, decibels } from "@chethandvg/design-system/core.js";
import { LIGHT_FLOOR_DB } from "../levels.js";
import { phaseShift } from "../rig.js";

/**
 * @typedef {object} Desk The desk a lesson is learned on: the practice page's hooks (main.js), or a test's own.
 * @property {import("../rig.js").Rig} rig
 * @property {any} sound The sound engine (sound.js); it is on.
 * @property {any} [tracks]
 * @property {any} [list]
 * @property {any} [share]
 * @property {any} [recorder]
 * @property {any} [control]
 * @property {any} [event] The page's event (event/event.js).
 * @property {any} [together] What the page shows of it (together.js).
 * @property {any} [guest] On a guest's page: <pd-guest>.
 * @typedef {"low" | "mid" | "high" | "rms"} Band
 */

/** The seconds of sound a level is taken over: a bar at 109 bpm or faster, so that a beat's gap is never taken for silence. */
export const BAR = 2.2;
/** A level is kept by tenths of a second. */
const PART = 0.1;
/** What is under this, in dBFS, is not heard: where the desk's lights go out (levels.js). */
export const FLOOR = LIGHT_FLOOR_DB;
/** A place more than this many seconds of the track from where playing on would have brought it: a jump. */
const JUMP = 0.4;
const BANDS = /** @type {readonly Band[]} */ ([...BAND_NAMES, "rms"]);

export class Walk extends EventTarget {
  /** The step it is at, from 0; the number of steps once the lesson is over. */
  at = 0;
  /** This step is done. */
  done = false;
  /** This step is being passed over: its moves are made for the person, and it does not count as done by them. */
  passing = false;
  /** Steps that were done, by number. @type {Set<number>} */
  passed = new Set();
  /** What the step's `note` took down as it began. @type {any} */
  was = undefined;
  /** @type {Map<string, Record<Band, number[]>>} each module's loudest level in each of the last tenths of a second, newest first */
  #heard = new Map();
  #part = -1;
  /** @type {Map<string, { frame: number, position: number }>} each deck's last reading */
  #place = new Map();
  /** @type {Set<string>} "jumped deck:A", "nudged deck:A", "rolled deck:A", "struck pads": what happened since the step began */
  #did = new Set();
  /** @type {Map<string, number>} where each deck's latest jump since the step began led to, in seconds of its track */
  #landed = new Map();
  /** @type {Map<string, number>} the order of each played module's newest note as the step began */
  #notes = new Map();
  #from = 0;
  /** What the step's `after` waits for was seen. */
  #after = false;
  /** @type {() => void} */
  #off = () => {};

  /** @param {import("./table.js").Lesson} lesson @param {Desk} desk */
  constructor(lesson, desk) {
    super();
    this.lesson = lesson;
    this.desk = desk;
    this.rig = desk.rig;
    this.#off = desk.sound.engine.on("r", () => this.#hear());
    this.go(0);
  }

  /** The step it is at; undefined once the lesson is over. */
  get step() {
    return this.lesson.steps[this.at];
  }

  /**
   * The moves to make as this step is passed over, so that the steps after it find the desk as it leaves it: those of its Show me. None
   * where it is done, where nothing comes after it, and where it needs what a person may not have.
   * @returns {import("./table.js").Move[]}
   */
  get missed() {
    const { step } = this;
    return !step || this.done || step.needs || this.at === this.lesson.steps.length - 1 ? [] : [step.show ?? []].flat();
  }

  /** Goes to a step: one that was done stays done, another is looked at from now on. @param {number} at */
  go(at) {
    this.passing = false;
    this.at = Math.max(0, Math.min(this.lesson.steps.length, at));
    this.done = this.passed.has(this.at);
    this.#did.clear();
    this.#landed.clear();
    this.#from = this.desk.sound.ctx.currentTime;
    for (const m of this.rig.modules.values()) this.#notes.set(m.id, newest(m));
    this.was = this.step?.note?.(this);
    this.#after = !this.step?.after || !!this.step.after(this); // it may be seen already, before a quick hand ends it
    this.dispatchEvent(new Event("step"));
  }

  /** Looks whether the step is done now: called a few times a second. A track that came to its end begins again meanwhile: nobody has to hurry. */
  look() {
    for (const m of this.rig.modules.values()) if (/** @type {any} */ (m).deck?.ended) /** @type {any} */ (m).play(true);
    if (this.done || this.passing || !this.step) return this.done;
    this.#after ||= !!this.step.after?.(this);
    if (!this.#after || !this.step.check(this)) return false;
    this.done = true;
    this.passed.add(this.at);
    this.dispatchEvent(new Event("done"));
    return true;
  }

  /** The walk is over: it listens no more. */
  end() {
    this.#off();
  }

  // --- what a check asks ---------------------------------------------------------------------------

  /** @param {string} id @returns {any} */
  get(id) {
    return this.rig.get(id);
  }

  /** @param {string} id @param {string} control */
  value(id, control) {
    return this.get(id)?.controls[control];
  }

  /** @param {string} id */
  plays(id) {
    return !!this.get(id)?.deck?.playing;
  }

  /** @param {string} id @param {Band} [band] */
  level(id, band = "rms") {
    return decibels(Math.max(0, ...(this.#heard.get(id)?.[band] ?? [])));
  }

  /** @param {string} id @param {Band} [band] */
  hears(id, band = "rms") {
    return this.level(id, band) > FLOOR;
  }

  /** @param {string} id @param {string} from @param {Band} [band] */
  lost(id, from, band = "rms") {
    return this.hears(from, band) ? this.level(from, band) - Math.max(this.level(id, band), -120) : 0;
  }

  /** @param {string} id @param {string} other */
  apart(id, other) {
    const [mine, theirs] = [id, other].map((x) => ({ deck: this.get(x)?.deck, r: this.#place.get(x) }));
    if (!mine.deck?.track.grid || !theirs.deck?.track.grid || !mine.r || !theirs.r) return 1;
    return Math.abs(phaseShift(mine.deck.beatAt(mine.r.position), theirs.deck.beatAt(theirs.r.position), 1));
  }

  /** @param {string} id */
  jumped(id) {
    return this.#did.has(`jumped ${id}`);
  }

  /** @param {string} id */
  landed(id) {
    return this.#landed.get(id) ?? NaN;
  }

  /** @param {string} id */
  nudged(id) {
    return this.#did.has(`nudged ${id}`) && !this.get(id)?.bend;
  }

  /** @param {string} id */
  rolled(id) {
    return this.#did.has(`rolled ${id}`) && !this.desk.sound.rolls.has(id);
  }

  /** @param {string} id */
  struck(id) {
    return this.#did.has(`struck ${id}`);
  }

  // --- what happens on the desk ---------------------------------------------------------------------

  /** A reading of the engine came: every module's levels, the decks' places, and what a hand holds. */
  #hear() {
    const { rig, desk: { sound } } = this;
    const { engine } = sound;
    const now = engine.reading(0);
    if (!now) return;
    const part = Math.floor(now.frame / (PART * sound.ctx.sampleRate));
    const next = part - this.#part;
    this.#part = part;
    for (const [id, { blocks }] of sound.made) {
      const r = engine.reading(blocks.at(-1));
      if (!r) continue;
      let heard = this.#heard.get(id);
      if (!heard) this.#heard.set(id, (heard = { low: [0], mid: [0], high: [0], rms: [0] }));
      for (const band of BANDS) {
        const list = heard[band];
        if (next > 0) list.unshift(0);
        list.length = Math.min(list.length, Math.ceil(BAR / PART));
        list[0] = Math.max(list[0], r[band]);
      }
      const m = /** @type {any} */ (rig.get(id));
      if (!m) continue;
      if (m.deck?.track.loaded) this.#moved(m, r, sound.ctx.sampleRate);
      if (m.bend && m.deck) this.#did.add(`nudged ${id}`);
      if (sound.rolls.has(id)) this.#did.add(`rolled ${id}`);
      if (newest(m) > (this.#notes.get(id) ?? 0)) this.#did.add(`struck ${id}`);
    }
    for (const [key, times] of sound.hits) if (/** @type {number} */ (times.at(-1)) > this.#from) this.#did.add(`struck ${key.split("|")[0]}`);
  }

  /** @param {any} m A deck. @param {{ frame: number, position: number }} r @param {number} rate */
  #moved(m, r, rate) {
    const was = this.#place.get(m.id);
    this.#place.set(m.id, { frame: r.frame, position: r.position });
    if (!was || r.frame <= was.frame) return;
    const { sampleRate, seconds } = m.deck.track;
    if (was.position > (seconds - JUMP) * sampleRate) return; // it came to its end and began again (look)
    const by = r.position - was.position;
    const most = ((r.frame - was.frame) / rate) * sampleRate * 1.2; // the fastest a deck plays on: its fader's 8 %, and a nudge
    if (by >= -JUMP * sampleRate && by <= most + JUMP * sampleRate) return;
    this.#did.add(`jumped ${m.id}`);
    this.#landed.set(m.id, r.position / sampleRate);
  }
}

/** The order of a played module's newest note; 0 for none. @param {any} m */
const newest = (m) => Math.max(0, ...[...(m.notes?.values() ?? [])].map((n) => n.order));
