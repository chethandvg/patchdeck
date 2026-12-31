// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a guest may do, by its role: one table (PLAYABLE) and one function (refusal). The code that applies a guest's message
// calls refusal itself, at the moment it applies it (host.js for each type, desk.js for a set, also one that waited for its
// beat), so there is no way to the desk around it. What is not named here is refused: a type, a kind of module, a control.
//   listen   hears and sees; it may ask for a track and vote
//   play     also works the modules it was handed, each until its stated time where it has one
//   cohost   also works every module of the desk but the master, which is the loudness of the host's own room and headphones:
//            the host may still hand that over by name
// Only the host lets in, mutes, removes and changes roles: no message of a guest does.

import { DEVICE_CONTROLS, takesValue } from "../free.js";
import { KEYS, PADS, deckOfPad } from "../kinds.js";
import { CUE_POINTS, FIXED, LOOP_BEATS, LOOP_FORM, controlsOf, formOf } from "../rig.js";

const whole = (/** @type {number} */ n) => (/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v < n;
const yes = (/** @type {any} */ v) => v === true;
const either = (/** @type {any} */ v) => typeof v === "boolean";
const oneOf = (/** @type {readonly number[]} */ list) => (/** @type {any} */ v) => list.includes(v);

/**
 * An act: what a hand does on a module besides moving a control. `of`: the module's own method (rig.js, kinds.js); `takes`:
 * the values it may have; `bare`: the method takes no value; `form`: the least deck form that has its key; `up`: the act that
 * lets go of what this one holds (it is let go too when the guest may no longer hold it); `snaps`: it lands on a beat by itself;
 * `struck`: it is as loud as the key was struck (a set's `velocity`). An act with the name of one of the module's controls
 * (a deck's Sync, Keep key and Match) turns that control, if the module can.
 * @typedef {{ of: string, takes: (v: any) => boolean, bare?: boolean, form?: number, up?: (v: any) => [string, any] | null, snaps?: boolean, struck?: boolean }} Act
 */

/** The acts of a module played by keys (kinds.js, keyboard), numbered below `n`. @param {number} n @returns {Record<string, Act>} */
const keys = (n) => ({ press: { of: "press", takes: whole(n), up: (v) => ["lift", v], struck: true }, lift: { of: "lift", takes: whole(n) } });

/**
 * The kinds a guest may work, each with its acts, and by `form` the controls a deck has only from that form on. A kind left
 * out can never be worked from another device: the recorder, the hardware controller, a microphone or another live input.
 * @type {Readonly<Record<string, { acts: Record<string, Act>, form?: Record<string, number> }>>}
 */
export const PLAYABLE = Object.freeze({
  deck: {
    form: { tempo: 4 },
    acts: {
      play: { of: "play", takes: either },
      cue: { of: "cue", takes: yes, bare: true },
      seek: { of: "goTo", takes: (v) => typeof v === "number" && Math.abs(v) < 1e6 },
      nudge: { of: "nudge", takes: oneOf([-1, 0, 1]), form: 4, up: (v) => (v ? ["nudge", 0] : null) },
      sync: { of: "sync", takes: either, form: 4 },
      keep: { of: "keepKey", takes: either, form: LOOP_FORM },
      match: { of: "matching", takes: either },
      mark: { of: "mark", takes: whole(CUE_POINTS), form: LOOP_FORM },
      clear: { of: "clearMark", takes: whole(CUE_POINTS), form: LOOP_FORM },
      loop: { of: "loopBeats", takes: oneOf(LOOP_BEATS), form: LOOP_FORM },
      in: { of: "loopIn", takes: yes, bare: true, form: LOOP_FORM },
      out: { of: "loopOut", takes: yes, bare: true, form: LOOP_FORM },
      scale: { of: "loopScale", takes: oneOf([0.5, 2]), form: LOOP_FORM },
      looping: { of: "loopOn", takes: either, form: LOOP_FORM },
    },
  },
  eq: { acts: {} },
  filter: { acts: {} },
  channel: { acts: {} },
  crossfader: { acts: {} },
  fx: { acts: {} },
  master: { acts: {} },
  pads: { acts: { press: { of: "press", takes: whole(PADS), up: (v) => ["lift", v], snaps: true }, lift: { of: "lift", takes: whole(PADS) } } },
  drums: { acts: {} },
  synth: { acts: keys(KEYS) },
  instrument: { acts: keys(128) }, // its keys are MIDI notes
  looper: { acts: Object.fromEntries(["record", "overdub", "undo", "clear"].map((name) => [name, { of: name, takes: yes, bare: true }])) },
  visuals: { acts: {} },
  space: { acts: {} }, // it moves the sounds that are placed; which are is an edit of the desk, and what it is heard on the host's
});

/** A kind's row, or undefined: never a name every object has. @param {string} type */
export const playable = (type) => (Object.hasOwn(PLAYABLE, type) ? PLAYABLE[type] : undefined);
/** A kind's act, or undefined. @param {string} type @param {string} control */
export const actOf = (type, control) => {
  const acts = playable(type)?.acts;
  return acts && Object.hasOwn(acts, control) ? acts[control] : undefined;
};

/**
 * What each type a guest sends needs: nothing ("any": also while it waits to be let in), a place ("in"), a place and not
 * muted ("speak"), the right to record ("record"), a device that takes part as a speaker ("speaker"; whether it does is its
 * own word alone, `speak`), or the desk's own rules ("desk").
 * @type {Readonly<Record<string, "any" | "in" | "speak" | "record" | "speaker" | "desk">>}
 */
const NEEDS = Object.freeze({ hello: "any", probe: "any", bye: "any", listen: "in", halt: "in", request: "speak", vote: "speak", fetch: "record", set: "desk", speak: "in", load: "speaker", sync: "speaker" });

/**
 * What a guest's place says of what it may do.
 * @typedef {{ state: "asking" | "waiting" | "in" | "away" | "gone", role: string, modules: Map<string, number | null>, muted: boolean, record: boolean, speaks?: boolean }} Rights
 */

/** Whether a role works a kind of module without having it by name: a co-host every one but the master. For such a one nothing is handed over, timed or taken back. @param {string} role @param {string} type */
export const unasked = (role, type) => role === "cohost" && !FIXED.has(type);

/**
 * Why `rights` may not work module `id` now: "" (they may), "role", "module" (not handed over, or not on the desk) or "over"
 * (its time is up).
 * @param {Rights} rights @param {string} id @param {import("../rig.js").Rig} rig @param {number} now The host's clock, ms.
 */
export function mayWork(rights, id, rig, now) {
  if (rights.role !== "play" && rights.role !== "cohost") return "role";
  const type = rig.get(id)?.type;
  if (!type || !playable(type)) return "module";
  if (unasked(rights.role, type)) return "";
  const until = rights.modules.get(id);
  return until === undefined ? "module" : until !== null && now >= until ? "over" : "";
}

/**
 * Why a guest's message (one read() let through) is refused, by its place's rights: "" when it is allowed; "gone", "unknown",
 * "waiting", "muted", "record", "speaker", or for a set "role", "module", "over", "deck" (a pad whose deck it may not work),
 * "control" or "value".
 * @param {Record<string, any>} m @param {Rights} rights @param {import("../rig.js").Rig} rig @param {number} now The host's clock, ms.
 * @returns {string}
 */
export function refusal(m, rights, rig, now) {
  if (rights.state !== "waiting" && rights.state !== "in") return "gone";
  const need = Object.hasOwn(NEEDS, m.t) ? NEEDS[m.t] : undefined;
  if (!need) return "unknown";
  if (need === "any") return "";
  if (rights.state !== "in") return "waiting";
  if (need === "in") return "";
  if (need === "record") return rights.record ? "" : "record";
  if (need === "speaker") return rights.speaks ? "" : "speaker";
  if (rights.muted) return "muted";
  if (need === "speak") return "";
  const no = mayWork(rights, m.module, rig, now);
  if (no) return no;
  const module = /** @type {import("../rig.js").Module} */ (rig.get(m.module));
  const { type, controls } = module;
  const form = type === "deck" ? formOf(module.spec) : Infinity;
  const act = actOf(type, m.control);
  if (act) {
    if (form < (act.form ?? 0)) return "control";
    if (!act.takes(m.value)) return "value";
    // the pads work a deck in Cues and Loop roll: a guest with the pads alone does not
    const deck = type === "pads" && controls.mode !== "samples" ? deckOfPad(m.value) : undefined;
    return deck && mayWork(rights, `deck:${deck}`, rig, now) ? "deck" : "";
  }
  if (m.control === "on") return FIXED.has(type) ? "control" : typeof m.value === "boolean" ? "" : "value";
  const defaults = controlsOf(module.spec);
  if (!Object.hasOwn(defaults, m.control) || DEVICE_CONTROLS.has(m.control) || form < (playable(type)?.form?.[m.control] ?? 0)) return "control";
  return takesValue(m.control, m.value, defaults[m.control]) ? "" : "value";
}
