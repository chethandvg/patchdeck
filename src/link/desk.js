// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The host's desk under its guests' hands.
//   Hands     the only way a guest's set reaches the rig: it asks refusal (roles.js) first, at the moment it does it. A set for
//             a beat waits for its beat and is asked again then. What a guest holds down (a pad's loop roll, a synth key, a
//             nudge) is let go when it may no longer hold it: muted, its time over, its role taken, its link lost
//   landing   the engine frame on which a hit asked for a beat sounds: that beat's, or where the desk is past it (or so near that
//             no message reaches the engine in time) the next step of the grid's, so a hit is never off the beat
//   DeskBeat  the desk's beat in the host's page time, for the guests' clocks (clock.js, FarBeat)

import { outputDelay } from "../device.js";
import { actOf, refusal } from "./roles.js";

/** A set for a beat is handed to the module this long before it (ms), enough for a page's late timer and the way to the audio thread, or half a step of its own snap where that is shorter. */
const EARLY_MS = 150;
/** The least time in which a message with a frame surely reaches the engine before that frame (ms): two of its readings. */
const REACH_MS = 35;
/** The step a missed beat goes on by where the module has no snap of its own (beats: a sixteenth). */
export const MISSED_STEP = 0.25;
/** A beat further ahead than this is refused ("later"): 16 bars; and one further behind than this ("late"): a bar. */
export const MOST_AHEAD = 64;
export const MOST_BEHIND = 4;

/** The desk's place in beats now, its tempo, and a beat's time in page time; with sound from the engine's clock. @param {import("../rig.js").Rig} rig */
const deskNow = (rig) => {
  const sound = /** @type {any} */ (rig.sound);
  return sound ? { beat: sound.beatOfFrame(sound.now()), bpm: sound.deskBpm } : { beat: rig.beat, bpm: rig.bpm };
};

/**
 * Where a hit for `beat` sounds: the beat it lands on and that beat's engine frame (null without sound).
 * @param {import("../rig.js").Rig} rig @param {number} beat @param {number} [step] The grid of its snap, in beats; 0 for none.
 */
export function landing(rig, beat, step = 0) {
  const sound = /** @type {any} */ (rig.sound);
  const { beat: at, bpm } = deskNow(rig);
  const grid = step || MISSED_STEP;
  // with a snap of its own the engine places the hit itself, up to the last moment; without one the frame is sent along
  const first = at + (step ? 0 : (REACH_MS * bpm) / 60000);
  // a missed one: the first step from there on, counted from the beat's place inside its step, never from the beat itself
  const place = ((beat % grid) + grid) % grid;
  const lands = beat >= first ? beat : place + Math.ceil((first - place) / grid - 1e-9) * grid;
  return { beat: lands, frame: sound ? sound.beatFrame(lands) : null };
}

/** @typedef {import("./roles.js").Rights & { id: string }} Place */
/** @typedef {{ place: Place, m: Record<string, any>, at: number, timer: any, lift: { m: Record<string, any>, after: number } | null }} Waiting `at`: when it came (the host's clock, ms); `lift`: what lets go of it, so long after it was pressed. */

export class Hands {
  /**
   * @param {import("../rig.js").Rig} rig
   * @param {{ now: () => number, done?: (place: Place, m: Record<string, any>) => void }} o `done`: a guest's set was applied.
   */
  constructor(rig, { now, done = () => {} }) {
    this.rig = rig;
    this.now = now;
    this.done = done;
    /** The guest whose hand moves a control just now, "" for none: what the rig tells of that meanwhile is that guest's own move, which its screen shows already. @type {string} */
    this.by = "";
    /** @type {Map<string, { place: Place, module: string, up: [string, any] }>} what is held down, by guest, module and key */
    this.held = new Map();
    /** @type {Set<Waiting>} sets that wait for their beat, and what was let go before its press had come to its own */
    this.waiting = new Set();
  }

  /**
   * A guest's set: applied, put aside for its beat, or refused.
   * @param {Place} place @param {Record<string, any>} m
   * @returns {string} "" or why it is refused (roles.js, refusal; "later", "late": its beat is too far ahead, or long past).
   */
  take(place, m) {
    const no = refusal(m, place, this.rig, this.now());
    if (no) return no;
    if (m.beat === undefined) {
      // a key let go before its press has come to its beat: it is let go after it, held for as long as the hand held it
      const press = [...this.waiting].find((one) => one.place === place && !one.lift && one.m.module === m.module && String(this.#upOf(one.m)) === String([m.control, m.value]));
      if (!press) return this.#do(place, m);
      press.lift = { m, after: this.now() - press.at };
      return "";
    }
    const { beat, bpm } = deskNow(this.rig);
    if (m.beat - beat > MOST_AHEAD) return "later";
    if (beat - m.beat > MOST_BEHIND) return "late";
    const module = /** @type {import("../rig.js").Module} */ (this.rig.get(m.module));
    const snap = this.#snapOf(module, m.control);
    const beatMs = 60000 / bpm;
    const samples = module.controls.mode === "samples";
    // a sample with no snap goes early with its frame, one with a snap once no step of it lies between; a deck's jump by a pad with no snap is done at the beat
    const early = snap === null || (!samples && !snap) ? 0 : samples && snap ? Math.min(EARLY_MS, (snap * beatMs) / 2) : EARLY_MS;
    const wait = (m.beat - beat) * beatMs - early;
    if (wait <= 0) return this.#do(place, m);
    this.#wait(place, m, wait);
    return "";
  }

  /** @param {Place} place @param {Record<string, any>} m @param {number} ms */
  #wait(place, m, ms) {
    /** @type {Waiting} */
    const one = { place, m, at: this.now(), timer: 0, lift: null };
    one.timer = setTimeout(() => {
      this.waiting.delete(one);
      if (refusal(m, place, this.rig, this.now())) return;
      this.#do(place, m);
      if (one.lift) this.#wait(place, one.lift.m, one.lift.after);
    }, ms);
    this.waiting.add(one);
  }

  /** What lets go of what a set presses, as [control, value]; undefined for one that holds nothing. @param {Record<string, any>} m */
  #upOf(m) {
    return actOf(this.rig.get(m.module)?.type ?? "", m.control)?.up?.(m.value);
  }

  /** The grid a module's act lands on by itself (0: none now), or null for a control or an act that is done when it is asked. @param {import("../rig.js").Module} module @param {string} control */
  #snapOf(module, control) {
    return actOf(module.type, control)?.snaps ? Number(module.controls.snap) : null;
  }

  /** @param {Place} place @param {Record<string, any>} m */
  #do(place, m) {
    const { module: id, control, value } = m;
    const module = /** @type {any} */ (this.rig.get(id));
    const act = actOf(module.type, control);
    if (!act) this.by = place.id; // what an act changes (Sync a deck's tempo) its guest has to be told
    try {
      if (act) {
        const up = act.up?.(value);
        const snap = this.#snapOf(module, control);
        const at = m.beat !== undefined && snap === 0 ? landing(this.rig, m.beat).frame ?? undefined : undefined;
        module[act.of](...(act.bare ? [] : act.struck ? [value, undefined, m.velocity] : at === undefined ? [value] : [value, at]));
        if (up) this.held.set(`${place.id} ${id} ${up}`, { place, module: id, up });
        this.held.delete(`${place.id} ${id} ${[control, value]}`);
      } else if (control === "on") this.rig.power(id, value);
      else this.rig.set(id, control, typeof this.rig.get(id)?.controls[control] === "number" ? Number(value) : value);
    } finally {
      this.by = "";
    }
    this.done(place, m);
    return "";
  }

  /** A guest's rights changed (or its link went): what it may no longer do is let go and no longer waits. @param {Place} place */
  check(place) {
    for (const one of [...this.waiting]) {
      if (one.place !== place || (place.state === "in" && !place.muted && place.role !== "listen")) continue; // the rest are asked at their beat
      clearTimeout(one.timer);
      this.waiting.delete(one);
    }
    for (const [key, { place: whose, module: id, up }] of [...this.held]) {
      if (whose !== place || !refusal({ t: "set", module: id, control: up[0], value: up[1] }, place, this.rig, this.now())) continue;
      this.held.delete(key);
      const module = /** @type {any} */ (this.rig.get(id));
      const act = module && actOf(module.type, up[0]);
      if (act) module[act.of](up[1]);
    }
  }
}

/** How many of the engine's readings the desk's clock is told from: the one that reached the page soonest counts (a busy page gets some late). */
const READINGS = 40;
/** So many readings in a row that came this much later (ms) than the soonest of them all: the sound stood still meanwhile, and what was read before says nothing any more. */
const AFTER_STOP = Object.freeze({ readings: 3, ms: 200 });

export class DeskBeat {
  /** @param {import("../rig.js").Rig} rig @param {() => number} now */
  constructor(rig, now) {
    this.rig = rig;
    this.now = now;
    /** @type {{ frame: number, zero: number }[]} */
    this.zeros = [];
  }

  /** The desk's beat now, as a message says it: at page time `at` the desk was at `beat`; `late`: the output's delay. Null while a change of tempo has not landed yet, or the sound says nothing. */
  read() {
    const sound = /** @type {any} */ (this.rig.sound);
    if (!sound) return { at: this.now(), beat: this.rig.beat, bpm: this.rig.bpm, late: 0 };
    const out = sound.engine.reading(0);
    if (!out || out.frame < sound.alignFrame) return null;
    const ms = 1000 / sound.ctx.sampleRate;
    const { frame, at } = sound.frameAt;
    if (frame !== this.zeros.at(-1)?.frame) this.zeros.push({ frame, zero: at - frame * ms });
    if (this.zeros.length > READINGS) this.zeros.shift();
    const soonest = (/** @type {{ zero: number }[]} */ of) => Math.min(...of.map((z) => z.zero));
    const last = this.zeros.slice(-AFTER_STOP.readings);
    if (soonest(last) - soonest(this.zeros) > AFTER_STOP.ms) this.zeros = last;
    const zero = soonest(this.zeros); // the page time of engine frame 0, by the reading that waited least
    return { at: zero + out.frame * ms, beat: out.position, bpm: sound.deskBpm, late: Math.max(0, outputDelay(sound.ctx, sound.row).totalMs || 0) };
  }
}
