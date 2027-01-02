// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a host and its guests say to each other: one form, versioned (schema/event.schema.json, written from here by
// scripts/schema.mjs). A message is JSON text, { v: 1, t: <its type>, ... }, small enough for one message of a data channel.
//   set       the desk's own message (DJ build plan, 5.4), the same both ways: "set this control of this module to this value
//             at this beat". What a hand does besides moving a control (a pad's hit, a deck's Play) is a control too: roles.js,
//             PLAYABLE, names them. `n` counts one side's sets, so a late one of the fast channel never undoes a newer one;
//             `velocity` is how hard a key was struck (left out: as usual)
//   from a guest: hello (its name, also a new one), take (the part it picks), probe (the clock), request, vote, listen, fetch and halt (a recording), bye
//   from the host: welcome, you (what the guest may do), place (the key it comes back with), desk (a saved desk), beat, echo
//             (the clock), now (what plays: the decks, the key of the one that leads, the sound each instrument has), light
//             (levels), requests, refused, recording (one that is ready), bye
// Every phone a speaker (src/event/speakers.js):
//   from a guest: speak (it takes part, or no more), load (the pieces of the sound picked), sync (how it stands: what it has
//             of the sound, how far off it may be, how late its output is)
//   from the host: speakers (whether guests may take part, and the sound picked), play (from the host's time `at` on the sound
//             is at `from` seconds and runs, or rests there), sweep (play the check sweep at that time), offset (what its
//             microphone heard this device late by, for the guest to take or leave)
// The pieces of a recording and of such a sound are binary messages, never JSON (pieceOf, readPiece); only a host sends them.
// Nothing here trusts the other side: read() refuses a text over its size before it is parsed, a type nobody knows, one the
// other side may not send, and whatever does not have its type's shape; Limits holds each type to a rate. What a guest's
// role allows is asked after that (roles.js, refusal).

import { CONTROL_VALUE, MODULE_ID } from "../free.js";
import { check } from "../schema.js";
import { MOST_EVENT, MOST_NAME } from "./words.js";

export const VERSION = 1;
/** The roles a guest may have, from least to most (roles.js). */
export const ROLES = Object.freeze(["listen", "play", "cohost"]);
/** The most characters of a message, by who sends it: a guest's are small; a host's may hold a whole desk (free.js: at most 48 modules). */
export const MOST_CHARS = Object.freeze({ guest: 4096, host: 65536 });
export { MOST_NAME };
/** The most characters of a request's title. */
export const MOST_TITLE = 120;
/** What a guest may say of its own delays (ms): the way there and back, and how late its output is. The sender says no more than this where it is more: the host waits for no device that long (src/event/speakers.js). */
export const MOST_TRIP = 2000;
export const LATE = Object.freeze({ least: -500, most: 2000 });

const obj = (/** @type {Record<string, any>} */ properties, /** @type {string[]} */ optional = []) => ({ type: "object", required: Object.keys(properties).filter((k) => !optional.includes(k)), additionalProperties: false, properties });
const text = (/** @type {number} */ maxLength, minLength = 1) => ({ type: "string", minLength, maxLength });
const list = (/** @type {number} */ maxItems, /** @type {any} */ items) => ({ type: "array", maxItems, items });
const NUMBER = { type: "number" };
const YES = { type: "boolean" };
const COUNT = { type: "integer", minimum: 0, maximum: 2147483647 };
/** A module's switch, a control of its kind, or one of its kind's acts (roles.js). */
const CONTROL = { type: "string", maxLength: 32, pattern: "^[a-z][a-zA-Z0-9]*$" };
const WHY = { type: "string", maxLength: 24, pattern: "^[a-z]+$" };
const WAY = { enum: [-1, 0, 1] };
/** A kind of part a guest may pick (parts.js, PLAYED_KINDS); "" in a take: none, it only listens. */
const PART = { type: "string", maxLength: 16, pattern: "^[a-z]*$" };
const SHARE = { type: "number", minimum: 0, maximum: 1 };
/** How hard a key is struck: 1 the usual (instrument.js, HARDEST). */
const STRUCK = { type: "number", minimum: 0, maximum: 1.25 };

/** A deck of the host's and its track, and a looper, as decks.js says them (a place that is none: -1). */
const DECK = obj(
  {
    module: MODULE_ID,
    title: text(200, 0),
    playing: YES,
    track: obj({ seconds: NUMBER, bpm: { type: "number", minimum: 1, maximum: 1000 }, t0: NUMBER, from: NUMBER, beats: NUMBER, grid: YES, chosen: YES, wave: { type: "string", maxLength: 480, pattern: "^[A-Za-z0-9_-]*$" }, key: obj({ name: text(8), tonic: COUNT, minor: YES, sure: NUMBER }) }, ["key"]),
    place: obj({ at: NUMBER, beat: NUMBER, rate: { type: "number", minimum: 0, maximum: 8 }, runs: YES, cue: NUMBER, cues: list(8, NUMBER), loop: obj({ from: NUMBER, to: NUMBER, on: YES, beats: NUMBER }) }, ["loop"]),
  },
  ["track", "place"],
);
const LOOPER = obj({ module: MODULE_ID, bars: COUNT, bpm: NUMBER, turn: NUMBER, layers: { type: "string", maxLength: 8, pattern: "^[whr]*$" } });

/** The deck that leads, and the key it sounds in, where it has one (scales.js, leadKey). */
const LEAD = obj({ deck: { type: "string", maxLength: 2, pattern: "^[A-Z]$" }, key: obj({ root: { type: "integer", minimum: 0, maximum: 11 }, scale: { enum: ["major", "minor"] }, tune: { type: "number", minimum: 0.5, maximum: 2 }, sure: NUMBER }) }, ["key"]);
const MIDI_NOTE = { type: "integer", minimum: 0, maximum: 127 };
const SECONDS = { type: "number", minimum: 0 };
/** What an instrument plays now (instruments.js, infoOf): the lowest and the highest key; `lasts`: how long a key sounds, left out where it does while it is held. */
const SOUND = obj({ module: MODULE_ID, sound: text(40), keys: { type: "array", minItems: 2, maxItems: 2, items: MIDI_NOTE }, ring: YES, release: SECONDS, lasts: SECONDS }, ["lasts"]);

/** The files a recorder makes (recorder.js), by their endings, and no others: a guest's page saves what comes under its name. */
const TAKE_FILE = "\\.(wav|webm|m4a|ogg|json)$";

/** Every type: who may send it, and what it holds besides `v` and `t`. `may` lists what may be left out. @type {Readonly<Record<string, { from: readonly ("guest" | "host")[], has: Record<string, any>, may?: string[] }>>} */
const TYPES = Object.freeze({
  set: { from: ["guest", "host"], has: { module: MODULE_ID, control: CONTROL, value: CONTROL_VALUE, beat: NUMBER, velocity: STRUCK, n: COUNT }, may: ["beat", "velocity", "n"] },
  hello: { from: ["guest"], has: { name: text(MOST_NAME) } },
  probe: { from: ["guest"], has: { n: COUNT, at: NUMBER, trip: { type: "number", minimum: 0, maximum: MOST_TRIP } }, may: ["trip"] },
  take: { from: ["guest"], has: { part: PART } },
  request: { from: ["guest"], has: { title: text(MOST_TITLE) } },
  vote: { from: ["guest"], has: { id: COUNT, way: WAY } },
  listen: { from: ["guest"], has: { on: YES } },
  fetch: { from: ["guest"], has: { id: COUNT, from: COUNT } },
  halt: { from: ["guest"], has: { id: COUNT } },
  speak: { from: ["guest"], has: { on: YES } },
  load: { from: ["guest"], has: { id: COUNT, from: COUNT } },
  sync: { from: ["guest"], has: { id: COUNT, have: SHARE, sounding: YES, late: { type: "number", minimum: LATE.least, maximum: LATE.most }, error: { type: "number", minimum: 0 }, why: WHY }, may: ["error", "why"] },
  bye: { from: ["guest", "host"], has: { why: WHY }, may: ["why"] },
  welcome: { from: ["host"], has: { event: text(MOST_EVENT, 0), host: text(MOST_NAME, 0) } },
  you: { from: ["host"], has: { state: { enum: ["waiting", "in"] }, role: { enum: ROLES }, modules: list(48, obj({ id: MODULE_ID, until: NUMBER }, ["until"])), muted: YES, record: YES, sound: { enum: ["off", "on", "full", "none", "held"] } } },
  place: { from: ["host"], has: { key: { type: "string", minLength: 22, maxLength: 22, pattern: "^[A-Za-z0-9_-]*$" }, seconds: COUNT } },
  desk: { from: ["host"], has: { setup: { type: "object", description: "a saved desk (setup.schema.json)" } } },
  parts: { from: ["host"], has: { list: list(8, obj({ part: PART, free: YES, by: text(200, 0) })) } },
  beat: { from: ["host"], has: { at: NUMBER, beat: NUMBER, bpm: { type: "number", minimum: 1, maximum: 1000 }, late: { type: "number", minimum: 0 } } },
  echo: { from: ["host"], has: { n: COUNT, at: NUMBER, got: NUMBER, sent: NUMBER } },
  now: { from: ["host"], has: { decks: list(8, DECK), loops: list(8, LOOPER), lead: LEAD, instruments: list(8, SOUND) }, may: ["loops", "lead"] },
  light: { from: ["host"], has: { bands: { type: "object", additionalProperties: { type: "array", minItems: 3, maxItems: 3, items: SHARE } } } },
  requests: { from: ["host"], has: { list: list(64, obj({ id: COUNT, title: text(MOST_TITLE), by: text(MOST_NAME, 0), votes: { type: "integer" }, mine: WAY, played: YES })), off: YES }, may: ["off"] },
  refused: { from: ["host"], has: { type: { type: "string", maxLength: 16, pattern: "^[a-z]*$" }, why: WHY, module: MODULE_ID, control: CONTROL }, may: ["module", "control"] },
  recording: { from: ["host"], has: { id: COUNT, name: { ...text(200), pattern: TAKE_FILE }, type: { ...text(80), pattern: "^(audio|video)/[a-z0-9.+-]+$|^application/(json|octet-stream)$" }, bytes: { type: "integer", minimum: 0 }, piece: { type: "integer", minimum: 1, maximum: 65536 } } },
  speakers: { from: ["host"], has: { open: YES, sound: obj({ id: COUNT, name: text(200, 0), frames: { type: "integer", minimum: 1, maximum: 268435456 }, rate: { type: "integer", minimum: 8000, maximum: 192000 }, channels: { enum: [1, 2] }, bytes: { type: "integer", minimum: 1, maximum: 1073741824 }, sum: { type: "string", minLength: 43, maxLength: 43, pattern: "^[A-Za-z0-9_-]*$" } }) }, may: ["sound"] },
  play: { from: ["host"], has: { id: COUNT, on: YES, at: NUMBER, from: { type: "number", minimum: 0 } } },
  sweep: { from: ["host"], has: { at: NUMBER } },
  offset: { from: ["host"], has: { add: { type: "number", minimum: -2000, maximum: 2000 } } },
});
/** Each type's whole shape, as read() checks it. */
const SHAPES = new Map(Object.entries(TYPES).map(([t, { has, may }]) => [t, obj({ v: { const: VERSION }, t: { const: t }, ...has }, may)]));
/** The types one side sends. @param {"guest" | "host"} side */
export const typesFrom = (side) => Object.keys(TYPES).filter((t) => TYPES[t].from.includes(side));

/** The JSON Schema of every message (draft 2020-12). */
export const EVENT_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/chethandvg/patchdeck/schema/event.schema.json",
  title: "A message of a Patchdeck event",
  description:
    "What the host of an event and its guests say to each other, one JSON object a message; each type names who sends it. Times are milliseconds of the host's clock (the at of probe and echo: of the guest's), a beat is a place on the host's desk. A message with another version, of an unknown type or with anything its type does not have is refused.",
  type: "object",
  required: ["v", "t"],
  properties: { v: { const: VERSION }, t: { enum: Object.keys(TYPES) } },
  allOf: [...SHAPES].map(([t, shape]) => ({ if: { properties: { t: { const: t } }, required: ["t"] }, then: { ...shape, title: `${t} (${TYPES[t].from.join(", ")})` } })),
});

/** A message as its text. @param {string} t Its type. @param {Record<string, any>} [has] */
export const write = (t, has) => JSON.stringify({ v: VERSION, t, ...has });

/**
 * A text from `side`, read: its message, or why it is refused: "size", "version" (a later one than ours), "unknown" (no type
 * this side may send) or "form".
 * @param {unknown} data @param {"guest" | "host"} side
 * @returns {{ m: Record<string, any>, why: "" } | { m: null, why: "size" | "version" | "unknown" | "form" }}
 */
export function read(data, side) {
  const no = (/** @type {any} */ why) => ({ m: null, why });
  if (typeof data !== "string") return no("form");
  if (data.length > MOST_CHARS[side]) return no("size");
  let m;
  try {
    m = JSON.parse(data);
  } catch {
    return no("form");
  }
  if (m === null || typeof m !== "object" || Array.isArray(m)) return no("form");
  if (Number.isInteger(m.v) && m.v > VERSION) return no("version");
  const shape = typeof m.t === "string" ? SHAPES.get(m.t) : undefined;
  if (!shape || !TYPES[m.t].from.includes(side)) return no("unknown");
  return check(shape, m).length ? no("form") : { m, why: "" };
}

/** Characters that show nothing, or turn the direction of the text around them. */
const UNSEEN = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]+/gu;
/** Of those, the ones a script or an emoji needs: a joiner after a sign of a script, or between two letters or two parts of an emoji, and the one that gives an emoji its colours. @param {string} run @param {string} before @param {string} after */
const needed = (run, before, after) => /^\ufe0f?[\u200c\u200d]?$/.test(run) && (/\p{M}$/u.test(before) || (/[\p{L}\p{Extended_Pictographic}\p{Emoji_Modifier}]$/u.test(before) && (run === "\ufe0f" || /^[\p{L}\p{Extended_Pictographic}]/u.test(after))));

/**
 * A name or a title as it is shown: one line, with no control characters and none that show nothing (a name of them alone could
 * not be seen) or turn the direction of the text around it (they could make a name read as another's), at most `most` characters.
 * @param {string} said @param {number} most
 */
export const plain = (said, most) => {
  const line = said.normalize("NFC").replace(/[\p{Cc}\u2028\u2029]+/gu, " ");
  return [...line.replace(UNSEEN, (run, at) => (needed(run, line.slice(Math.max(0, at - 2), at), line.slice(at + run.length, at + run.length + 2)) ? run : "")).replace(/\s+/g, " ").trim()].slice(0, most).join("");
};
/** A name as the eye tells it from another. @param {string} name */
export const looksOf = (name) => name.replace(UNSEEN, "").toLowerCase();

// --- how often ------------------------------------------------------------------------------------------

/**
 * How many messages of each type a guest may send: so many a second for long, so many at once. A hand on two sliders sends 60
 * sets a second (sets.js), the clock 25 probes a second while a burst runs (clock.js); a message that is no message counts as "bad".
 * @type {Readonly<Record<string, readonly [number, number]>>}
 */
export const RATES = Object.freeze({ set: [120, 240], probe: [40, 80], hello: [0.2, 5], take: [1, 6], request: [0.2, 10], vote: [2, 10], listen: [1, 5], fetch: [1, 10], halt: [1, 10], bye: [1, 3], bad: [1, 10], speak: [1, 5], load: [1, 10], sync: [3, 10] });
/** A guest over its rates by this many messages (and more than this many a second after) is let go: a flood, not a hand. */
const FLOOD = /** @type {const} */ ([50, 1000]);

/** A bucket that fills by `rate` a second up to `most`; take() says whether one was left. */
export class Bucket {
  /** @param {readonly [number, number]} rate @param {() => number} now Milliseconds. */
  constructor([rate, most], now) {
    this.rate = rate;
    this.most = most;
    this.now = now;
    this.left = most;
    this.at = now();
  }
  take() {
    const at = this.now();
    this.left = Math.min(this.most, this.left + ((at - this.at) / 1000) * this.rate);
    this.at = at;
    if (this.left < 1) return false;
    this.left -= 1;
    return true;
  }
}

/** One guest's rates. */
export class Limits {
  /** @param {() => number} now */
  constructor(now) {
    this.now = now;
    /** @type {Map<string, Bucket>} */
    this.buckets = new Map();
    this.over = new Bucket(FLOOD, now);
    /** True once the guest sent far more than any hand does. */
    this.flood = false;
  }
  /** Whether a message of type `t` ("bad" for one that is none) may pass now. @param {string} t */
  take(t) {
    let b = this.buckets.get(t);
    if (!b) this.buckets.set(t, (b = new Bucket(RATES[t], this.now)));
    if (b.take()) return true;
    if (!this.over.take()) this.flood = true;
    return false;
  }
}

// --- a recording's pieces -----------------------------------------------------------------------------

/** Bytes of a recording in one piece: with its head of 8 bytes a message of 16 KiB, which every browser takes. */
export const PIECE = 16376;

/** A piece as its message: the recording's id and the piece's number (4 bytes each, little end first), then its bytes. @param {number} id @param {number} index @param {Uint8Array} bytes */
export function pieceOf(id, index, bytes) {
  const out = new Uint8Array(8 + bytes.length);
  const head = new DataView(out.buffer);
  head.setUint32(0, id, true);
  head.setUint32(4, index, true);
  out.set(bytes, 8);
  return out;
}

/** A piece read; null for a message too short to be one. @param {ArrayBuffer} data */
export function readPiece(data) {
  if (data.byteLength < 9) return null;
  const head = new DataView(data);
  return { id: head.getUint32(0, true), index: head.getUint32(4, true), bytes: new Uint8Array(data, 8) };
}
