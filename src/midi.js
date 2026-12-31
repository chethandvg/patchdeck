// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// MIDI for the hardware controller (DJ build plan, section 7): what a controller's messages mean, with no
// page and no browser in it, so it runs in Node too. The page's glue (control.js) uses it; the device
// module asks the browser for MIDI.
// - decode: a MIDI 1.0 message as { type: note | cc | bend, channel 1 to 16, number, value }, or null for
//   what no control on the desk takes (system messages, aftertouch, program change, the channel-mode
//   control changes 120 to 127). A note-on with velocity 0 is a release, as MIDI 1.0 says.
// - Value forms. Absolute: a 7-bit or 14-bit value as 0 to 1, in two straight pieces that meet at the
//   middle (64 of 127, 8192 of 16383), so a centre detent on the hardware lands exactly on the middle of
//   the screen control. Relative (endless knobs and jog wheels): three forms of ticks.
// - Pairs and pairValue: 14-bit control changes (the coarse half on CC 0 to 31, the fine half on that plus
//   32), worked once a move, on the half that completes it, in the order the controller sends them. Pickup:
//   an absolute control takes over the screen's only once it comes near the screen's value or crosses it.
//   guess: what a control is, from what it sent while the person moved it in Map mode. route: what a message
//   does to a kind of screen control, or why it cannot. Keybed: a MIDI keyboard's notes, sustain pedal and pitch wheel, for
//   what plays notes (play-keys.js). Jog: a jog wheel nudges a playing deck and moves a
//   paused one. lightsOut: the messages that set the controller's lights. Ports: the controller's input and
//   output in a MIDIAccess.

import { BEATS_PER_BAR } from "@chethandvg/design-system/core.js";
import { words } from "./text.js";

/** A 7-bit absolute value (0 to 127) as 0 to 1: 0 is 0, 64 exactly the middle, 127 is 1. @param {number} v */
export const abs7 = (v) => (v <= 64 ? v / 128 : 0.5 + (v - 64) / 126);
/** A 14-bit absolute value (0 to 16383; a 14-bit pair, or pitch bend) as 0 to 1: 8192 is exactly the middle. @param {number} v */
export const abs14 = (v) => (v <= 8192 ? v / 16384 : 0.5 + (v - 8192) / 16382);

/** The relative forms of endless knobs and jog wheels: a 7-bit value as ticks (plus is clockwise). */
export const RELATIVE = Object.freeze({
  /** Two's complement: 1 to 63 up, 127 down to 65 for -1 to -63, 64 is -64. */
  twos: (/** @type {number} */ v) => (v < 64 ? v : v - 128),
  /** Sign bit: 1 to 63 up, 65 to 127 for -1 to -63; 0 and 64 are no move. */
  sign: (/** @type {number} */ v) => (v & 64 ? -(v & 63) || 0 : v),
  /** Offset 64: 65 is +1, 63 is -1, 64 no move. */
  offset: (/** @type {number} */ v) => v - 64,
});

/** The forms a control change can take: absolute, or one of the relative ones. */
export const FORMS = /** @type {const} */ (["absolute", "twos", "sign", "offset"]);
/** The relative forms in the order a guess tries them: the most used first. */
const GUESSED = /** @type {const} */ (["twos", "offset", "sign"]);

/**
 * How loud a MIDI velocity (1 to 127) plays, as an amplitude from 0 to 1: its square, (v / 127)². It is the curve the
 * General MIDI and DLS documents recommend (40 · log10(v / 127) dB): 127 is full, 64 is 12 dB under it.
 * @param {number} v
 */
export const loudnessOf = (v) => (v / 127) ** 2;
/** How far a pitch wheel turned to its end bends a note, in semitones (General MIDI's own range). */
export const BEND_SEMITONES = 2;
/** The control change of the sustain pedal: down from 64 on. */
const SUSTAIN = 64;

/**
 * A MIDI keyboard's messages as what they do to notes:
 *   { act: "on", id, note, velocity }   a key struck: `id` names it (its channel and note), `velocity` an amplitude (loudnessOf)
 *   { act: "off", id }                  its note ends: the key let go, or with the sustain pedal down once the pedal is up
 *   { act: "bend", semitones }          the pitch wheel, 0 at rest
 * A key struck again while the pedal holds its note ends that note first. Nothing for any other message.
 */
export class Keybed {
  /** @type {Map<string, boolean>} the notes that sound -> whether only the pedal still holds them */
  #notes = new Map();
  /** @type {Set<number>} the channels whose pedal is down */
  #pedals = new Set();

  /**
   * @param {Message} m
   * @returns {({ act: "on", id: string, note: number, velocity: number } | { act: "off", id: string } | { act: "bend", semitones: number })[]}
   */
  take({ type, channel, number, value }) {
    if (type === "bend") return [{ act: "bend", semitones: (abs14(value) - 0.5) * 2 * BEND_SEMITONES }];
    const id = `${channel} ${number}`;
    if (type === "note" && value) {
      const again = this.#notes.has(id);
      this.#notes.set(id, false);
      return [...(again ? [{ act: /** @type {const} */ ("off"), id }] : []), { act: "on", id, note: number, velocity: loudnessOf(value) }];
    }
    if (type === "note") {
      if (this.#notes.get(id) !== false) return []; // not struck here, or let go already
      if (this.#pedals.has(channel)) {
        this.#notes.set(id, true);
        return [];
      }
      this.#notes.delete(id);
      return [{ act: "off", id }];
    }
    if (number !== SUSTAIN) return [];
    if (value >= 64) {
      this.#pedals.add(channel);
      return [];
    }
    this.#pedals.delete(channel);
    const kept = [...this.#notes].filter(([one, pedal]) => pedal && one.startsWith(`${channel} `)).map(([one]) => one);
    for (const one of kept) this.#notes.delete(one);
    return kept.map((one) => ({ act: "off", id: one }));
  }
}

/** The most ticks of one message that still look like an endless knob in Map mode (larger values are a fader's), and the most steps one message moves a slider. */
export const MOST_TICKS = 15;

/**
 * @typedef {{ type: "note" | "cc" | "bend", channel: number, number: number, value: number }} Message
 * value: a note's velocity (0 is a release), a control change's 7-bit value, pitch bend's 14-bit value.
 */

/**
 * A MIDI 1.0 message, or null for what no desk control takes.
 * @param {ArrayLike<number>} data
 * @returns {Message | null}
 */
export function decode(data) {
  if (!data || data.length < 3) return null;
  const [status, a, b] = [data[0], data[1] & 127, data[2] & 127];
  if (status < 0x80 || status >= 0xf0) return null; // running status never reaches a page; sysex, clock and the other system messages
  const channel = (status & 0x0f) + 1;
  switch (status & 0xf0) {
    case 0x90:
      return { type: "note", channel, number: a, value: b };
    case 0x80:
      return { type: "note", channel, number: a, value: 0 };
    case 0xb0:
      return a >= 120 ? null : { type: "cc", channel, number: a, value: b }; // 120 to 127 are channel modes (all notes off and such)
    case 0xe0:
      return { type: "bend", channel, number: 0, value: (b << 7) | a }; // the fine half comes first
    default:
      return null; // aftertouch, channel pressure, program change
  }
}

/** @typedef {{ coarse: number, fine: number, fineHeard: boolean }} Pair A 14-bit pair's halves as they last came, and whether a fine half came at all. */

/** The 14-bit pairs of control changes, per channel and pair: each half as it last came. */
export class Pairs {
  /** @type {Map<number, Pair>} */
  #pairs = new Map();

  /**
   * A control change of a pair (0 to 63) came: the pair after it, for pairValue.
   * @param {number} channel
   * @param {number} number
   * @param {number} value
   * @returns {Pair}
   */
  take(channel, number, value) {
    const key = channel * 32 + (number & 31);
    let pair = this.#pairs.get(key);
    if (!pair) this.#pairs.set(key, (pair = { coarse: 0, fine: 0, fineHeard: false }));
    if (number < 32) pair.coarse = value;
    else {
      pair.fine = value;
      pair.fineHeard = true;
    }
    return pair;
  }
}

/**
 * A 14-bit pair's value once a move is complete, or null while its half waits for the other. A controller sends
 * a move's two halves one after the other: the coarse half first, as MIDI 1.0 orders them, or the fine half first
 * (`fineFirst`; some controllers do). The half that comes second completes the move, with both halves as they last
 * came, so a move works the screen once and never steps back (also where the coarse half is sent again on every
 * move). In MIDI 1.0's order a fine half alone is a move too (only it changed), and so is a coarse half while no
 * fine half has come from the control (a 7-bit control mapped as a pair).
 * @param {Pair} pair The pair after the half came (Pairs.take).
 * @param {boolean} fine Whether the half that came is the fine one.
 * @param {boolean} fineFirst Whether the controller sends the fine half first.
 */
export const pairValue = (pair, fine, fineFirst) => ((fineFirst ? !fine : fine || !pair.fineHeard) ? (pair.coarse << 7) | pair.fine : null);

/** How near (0 to 1) an absolute control must come to the screen's value to take it over: one 7-bit step (the larger, above the middle: abs7). */
export const PICKUP_NEAR = 1 / 126;

/**
 * Pickup, for one absolute control on one screen control: the hardware moves the screen only once it has
 * come within PICKUP_NEAR of the screen's value or crossed it; it lets go when the screen's value is no
 * longer the one it set (a hand, Sync or another screen moved it), and must catch it again.
 */
export class Pickup {
  caught = false;
  /** @type {number | null} where the hardware was at its last message */
  #was = null;
  /** @type {number | null} the screen's value as the hardware last left it */
  #left = null;

  /**
   * The hardware is at `n` and the screen at `screen` (both 0 to 1): whether `n` may move the screen now.
   * @param {number} n
   * @param {number} screen
   */
  take(n, screen) {
    if (this.caught && screen !== this.#left) this.caught = false;
    if (!this.caught) this.caught = Math.abs(n - screen) <= PICKUP_NEAR + 1e-9 || (this.#was !== null && (this.#was - screen) * (n - screen) <= 0);
    this.#was = n;
    return this.caught;
  }

  /** The screen's value (0 to 1) once the hardware has set it. @param {number} screen */
  left(screen) {
    this.#left = screen;
  }
}

/**
 * The form of a control change from the values it sent while the person moved it in Map mode. A relative form
 * needs evidence, because the two mistakes differ: a fader or knob read as an endless knob jumps (each value
 * becomes a step), while an endless knob read as a fader only waits (pickup holds the screen still) until the
 * row's Form is set. The shape of the run decides. A steady sweep, each value new and each higher than the last (or
 * each lower), at least SWEEP of them, is absolute: a knob or a fader, also one swept through its middle without
 * sending 64. An endless knob sends a value on one side of 64 for each turn's direction, so its evidence is the same
 * value twice in a row (a fader or a knob sends only changes, an endless knob each tick), or a turn back of the values
 * that turns its ticks the other way, all of them small ticks (at most MOST_TICKS) of the form, tried in the order the
 * forms are most used: two's complement, offset 64, sign bit. A shorter run one way that is small ticks of some form
 * (a knob turned two notches from its centre detent, 65 66; a fader from its end, 1 2) is "unsure": Map asks for one
 * more turn and does not guess. The 1s of a turn one way fit two's complement and sign bit both, and 65s offset 64 and
 * sign bit both: the row's Form choice corrects such a guess.
 * @param {number[]} values
 * @returns {(typeof FORMS)[number] | "unsure"}
 */
export function guessForm(values) {
  const twice = values.some((v, i) => i > 0 && v === values[i - 1]);
  const back = values.some((v, i) => i > 1 && (v - values[i - 1]) * (values[i - 1] - values[i - 2]) < 0);
  const small = (/** @type {(typeof GUESSED)[number]} */ form) => {
    const ticks = values.map(RELATIVE[form]);
    return ticks.length > 0 && ticks.every((t) => t !== 0 && Math.abs(t) <= MOST_TICKS) ? ticks : null;
  };
  if (!twice && !back && values.length >= SWEEP) return "absolute";
  const found = GUESSED.find((form) => {
    const ticks = small(form);
    return !!ticks && (twice || (back && ticks.some((t) => t > 0) && ticks.some((t) => t < 0)));
  });
  return found ?? (!twice && !back && GUESSED.some(small) ? "unsure" : "absolute");
}

/** The values a steady sweep needs, each new and one way, before Map reads a control change as a knob or a fader. */
export const SWEEP = 3;

/**
 * @typedef {{ kind: "note" | "cc" | "cc14" | "bend", channel: number, number?: number }} Source
 * @typedef {{ from: Source, form?: "absolute" | "twos" | "sign" | "offset", first?: "coarse" | "fine", to: { module: string, part: string, cell?: number }, lights?: boolean, turn?: number }} Bind
 *   first: which half of a 14-bit pair the controller sends first (the coarse half when it is not given, as MIDI 1.0 orders them).
 */

/**
 * What a hardware control is, from the messages it sent in Map mode (the first one's source): a note, pitch
 * bend, a 14-bit pair (its two halves came; the half heard first is the one it sends first, unless a fine half
 * followed a fine half, which only MIDI 1.0's order allows), or a control change with its form.
 * @param {Message[]} heard
 * @returns {{ from: Source, form?: "twos" | "sign" | "offset", first?: "fine", unsure?: true } | null} `unsure`: a
 *   control change whose values cannot yet tell a knob from an endless knob (guessForm): one more turn tells.
 */
export function guess(heard) {
  const first = heard[0];
  if (!first) return null;
  const { type, channel, number } = first;
  if (type === "note") return { from: { kind: "note", channel, number } };
  if (type === "bend") return { from: { kind: "bend", channel } };
  const halves = number < 64 ? heard.filter((m) => m.type === "cc" && m.channel === channel && m.number < 64 && (m.number & 31) === (number & 31)) : [];
  if (halves.some((m) => m.number !== number)) {
    const fineFirst = number >= 32 && !halves.some((m, i) => i > 0 && m.number >= 32 && halves[i - 1].number >= 32);
    return { from: { kind: "cc14", channel, number: number & 31 }, ...(fineFirst && { first: /** @type {const} */ ("fine") }) };
  }
  const form = guessForm(heard.filter((m) => m.type === "cc" && m.channel === channel && m.number === number).map((m) => m.value));
  if (form === "unsure") return { from: { kind: "cc", channel, number }, unsure: true };
  return form === "absolute" ? { from: { kind: "cc", channel, number } } : { from: { kind: "cc", channel, number }, form };
}

/** Whether two sources are the same hardware control. @param {Source} a @param {Source} b */
export const sameSource = (a, b) => a.kind === b.kind && a.channel === b.channel && (a.number ?? 0) === (b.number ?? 0);

/** The kinds of screen control a hardware control can drive. */
export const TARGETS = /** @type {const} */ (["range", "key", "choice", "cell", "jog", "power"]);

/** Words for what cannot be joined. */
export const REFUSED = words({ noteToRange: "control.refused.note.range", noteToPlace: "control.refused.note.place", relativeToKey: "control.refused.relative.key", absoluteToPlace: "control.refused.absolute.place" });

/**
 * @typedef {{ act: "set", n: number } | { act: "step", ticks: number } | { act: "press", on: boolean } | { act: "next" }
 *   | { act: "move", by: number } | { act: "pick", n: number } | { act: "jog", ticks: number } | { refuse: string }} Action
 */

/**
 * What a message does to a kind of screen control (TARGETS), by the bind's source and form: an action, a
 * refusal in words, or null (nothing to do: a note's release on a choice).
 * - range: absolute sets it (with pickup, in the glue), relative steps it (one tick is one arrow key, at most
 *   MOST_TICKS a message, so no misread form moves it across its range at once); a note cannot.
 * - key, cell and power: a note presses while it is down; an absolute control presses at its middle or above
 *   (64 of 127) and lets go below; an endless knob cannot.
 * - choice: a note picks the next option, an endless knob moves one option a way, an absolute control picks
 *   the option at its place (optionAt).
 * - jog (the place of a deck): only relative ticks.
 * @param {Bind} bind
 * @param {number} raw The message's value: 7-bit, or 14-bit for a pair and for pitch bend.
 * @param {(typeof TARGETS)[number]} target
 * @returns {Action | null}
 */
export function route(bind, raw, target) {
  const { kind } = bind.from;
  if (kind === "note") {
    const on = raw > 0;
    if (target === "range") return { refuse: REFUSED.noteToRange };
    if (target === "jog") return { refuse: REFUSED.noteToPlace };
    if (target === "choice") return on ? { act: "next" } : null;
    return { act: "press", on };
  }
  if (kind === "cc" && bind.form && bind.form !== "absolute") {
    const ticks = RELATIVE[bind.form](raw);
    if (target === "range") return { act: "step", ticks: Math.max(-MOST_TICKS, Math.min(MOST_TICKS, ticks)) };
    if (target === "jog") return { act: "jog", ticks };
    if (target === "choice") return ticks ? { act: "move", by: Math.sign(ticks) } : null;
    return { refuse: REFUSED.relativeToKey };
  }
  const n = kind === "cc" ? abs7(raw) : abs14(raw);
  if (target === "range") return { act: "set", n };
  if (target === "choice") return { act: "pick", n };
  if (target === "jog") return { refuse: REFUSED.absoluteToPlace };
  return { act: "press", on: n >= 0.5 };
}

/** A value to try a bind with before it is made (route's refusals do not depend on it). @param {Source} from */
export const probeOf = (from) => (from.kind === "note" ? 127 : from.kind === "cc" ? 64 : 8192);

/** The option an absolute control at `n` (0 to 1) picks of `count`. @param {number} n @param {number} count */
export const optionAt = (n, count) => Math.min(count - 1, Math.floor(n * count));

/** A jog wheel's ticks in one turn, where its mapping does not say. */
export const JOG_TURN = 128;
/** A playing deck's nudge is let go this long after the jog's last tick (ms). */
export const JOG_QUIET_MS = 100;

/**
 * A jog wheel on a deck. On a playing deck it holds the deck's nudge key (the way it turns) while ticks come
 * and lets go JOG_QUIET_MS after the last; turned the other way, it lets one go and holds the other. On a
 * paused deck its ticks are summed and taken once a frame: a turn is a bar (BEATS_PER_BAR beats).
 */
export class Jog {
  /** The nudge key held: -1 slower, 1 faster, 0 none. */
  held = 0;
  /** When the last tick came (ms). */
  last = -Infinity;
  #ticks = 0;

  /** @param {number} [turn] Ticks in one turn. */
  constructor(turn = JOG_TURN) {
    this.turn = turn;
  }

  /**
   * Ticks at time `t` (ms). Playing: the nudge key to let go and the one to hold ({ release, hold }; 0 is
   * none), or null when the held key stays. Paused: null; the ticks wait for the frame.
   * @param {number} ticks
   * @param {boolean} playing
   * @param {number} t
   */
  tick(ticks, playing, t) {
    if (!ticks) return null;
    this.last = t;
    if (!playing) {
      this.#ticks += ticks;
      return null;
    }
    const way = Math.sign(ticks);
    if (way === this.held) return null;
    const release = this.held;
    this.held = way;
    return { release, hold: way };
  }

  /** At time `t` (ms): the nudge key to let go now that the wheel has been still for JOG_QUIET_MS, or 0. @param {number} t */
  quiet(t) {
    if (!this.held || t - this.last < JOG_QUIET_MS) return 0;
    const way = this.held;
    this.held = 0;
    return way;
  }

  /** Once a frame: how many beats a paused deck moves, from the ticks since the last frame. */
  beats() {
    const beats = (this.#ticks * BEATS_PER_BAR) / this.turn;
    this.#ticks = 0;
    return beats;
  }
}

/**
 * A light on the controller: the source that has it (a note's or a control change's number) and whether it is on.
 * @typedef {{ kind: "note" | "cc", channel: number, number: number, on: boolean }} Light
 */

/** The bytes that set one light: a note-on, or a control change, at 127 (on) or 0 (off). @param {Light} light @param {boolean} on */
export const lightBytes = ({ kind, channel, number }, on) => [(kind === "note" ? 0x90 : 0xb0) | (channel - 1), number, on ? 127 : 0];

/**
 * The messages that bring the lights from `was` to `now` (each a Map of a light's key to its Light): only
 * those that changed, and off for a light that is no longer there (its bind was removed).
 * @param {Map<string, Light>} was
 * @param {Map<string, Light>} now
 */
export function lightsOut(was, now) {
  const out = [];
  for (const [key, light] of now) if (was.get(key)?.on !== light.on) out.push(lightBytes(light, light.on));
  for (const [key, light] of was) if (!now.has(key) && light.on) out.push(lightBytes(light, false));
  return out;
}

/**
 * The controller's ports in a MIDIAccess: the input with the remembered name, or else the first one there;
 * the output with the same name, for the lights. Every other input is listened to as well (a MIDI keyboard beside the
 * controller), and its messages say so and from which input they come. It follows the ports as they are plugged in and out, and sends "change".
 */
export class Ports extends EventTarget {
  /** @type {any} the MIDIInput listened to */
  input = null;
  /** @type {any} the MIDIOutput of the same name, for the lights */
  output = null;

  /**
   * @param {any} access A MIDIAccess.
   * @param {{ want?: string, listen: (data: Uint8Array, t: number, own: boolean, from: string) => void }} options The remembered input's
   *   name, and who hears the messages (`own`: from the controller itself, not another input; `from`: the input's id).
   */
  constructor(access, { want = "", listen }) {
    super();
    this.access = access;
    this.want = want;
    this.listen = listen;
    access.addEventListener("statechange", () => this.#pick());
    this.#pick();
  }

  /** The inputs there now. @returns {any[]} */
  get inputs() {
    return [...this.access.inputs.values()].filter((p) => p.state !== "disconnected");
  }

  /** Listens to the input of this name from now on (and remembers it for when it comes back). @param {string} name */
  choose(name) {
    this.want = name;
    this.#pick();
  }

  /** @param {number[]} bytes */
  send(bytes) {
    try {
      this.output?.send(bytes);
    } catch {
      // the output went away between two frames: the next change of ports says so
    }
  }

  #pick() {
    const inputs = this.inputs;
    const input = inputs.find((p) => p.name === this.want) ?? inputs[0] ?? null;
    if (this.input && !inputs.includes(this.input)) this.input.onmidimessage = null;
    this.input = input;
    for (const p of inputs) p.onmidimessage = (/** @type {any} */ e) => this.listen(e.data, e.timeStamp, p === this.input, p.id);
    this.output = input ? ([...this.access.outputs.values()].find((p) => p.name === input.name && p.state !== "disconnected") ?? null) : null;
    this.dispatchEvent(new Event("change"));
  }
}
