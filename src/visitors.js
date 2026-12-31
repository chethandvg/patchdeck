// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rules of the visitor mode (the plan's installation mode: a museum, a class, a shop window), with no page: they run in Node.
// The page's part is visitor-mode.js.
//   offered      the modules a visitor may be given: the kinds a guest of an event may work (link/roles.js, PLAYABLE), so nothing
//                that reaches the device itself (the recorder, the hardware controller, a microphone or another live input) ever is
//   readyFor     what reaches the device ends as the mode begins: every live input, and a pad's take from the microphone
//   startOf      the desk as it stands when the mode begins: its modules' power and controls, each deck's track, place, cue points
//                and loop, the loopers' layers. It is plain data, kept on the device for a page that is loaded again
//   backTo       the desk goes back there; it gives the decks whose track has to be loaded again first (settle then does one)
//   Idle         counts the time since the last hand; no hand since the last way back: nothing to go back from
//   Lock         the code that leads out: a few wrong tries, then a wait
//   holdPage     the browser's Back stays on the page
//   Usher        an event with nobody at the host's screen: it lets in who scans the code, gives each phone one module for a
//                time, in turn, and makes the code a new one every few minutes; nobody asks for a track meanwhile. Where the event
//                goes on after it (the owner's own), it takes back what it gave and sends away whom it let in

import { PLAYABLE } from "./link/roles.js";
import { FIXED, beatOf } from "./rig.js";

/** The minutes with no hand after which the desk goes back to its start, and the ones offered first. */
export const MINUTES = Object.freeze([1, 2, 3, 5, 10]);
export const FIRST_MINUTES = 3;
/** How long Staff is held (ms). */
export const HOLD_MS = 3000;
/** The digits of the code. */
export const DIGITS = 4;
/** After this many wrong codes in a row the next is taken only after WAIT_MS. */
const TRIES = 3;
export const WAIT_MS = 20000;

/** @typedef {import("./rig.js").Rig} Rig */
/** @typedef {{ track: string | null, at: number, cue: number, playing: boolean, cues: (number | null)[], loop: any }} DeckStart A deck at the start: its track by its fingerprint (null: none), its place and its cue point in seconds. */
/** @typedef {{ setup: any, decks: Record<string, DeckStart>, layers: Record<string, number> }} Start */

/** The key combination that leads out: Ctrl, Alt and Shift with X (where a keyboard is). @param {{ ctrlKey: boolean, altKey: boolean, shiftKey: boolean, code: string }} e */
export const leadsOut = (e) => e.ctrlKey && e.altKey && e.shiftKey && e.code === "KeyX";

/** A new code. @param {(n: Uint32Array<ArrayBuffer>) => Uint32Array} [fill] */
export const newCode = (fill = (n) => crypto.getRandomValues(n)) => String(fill(new Uint32Array(1))[0] % 10 ** DIGITS).padStart(DIGITS, "0");

/** The modules of a desk visitors may be given, each with whether it is offered from the start (all but the master, the loudness of the room). @param {Rig} rig @returns {{ id: string, first: boolean }[]} */
export const offered = (rig) => [...rig.modules.values()].filter((m) => Object.hasOwn(PLAYABLE, m.type)).map((m) => ({ id: m.id, first: !FIXED.has(m.type) }));

/**
 * Makes the desk ready for visitors, in the press that begins the mode: every live input closes (its Talk or Hear goes off at once, so the
 * start has it off too), and a pad's take is thrown away. Gives the start.
 * @param {Rig} rig @returns {Start}
 */
export function readyFor(rig) {
  const { inputs, own } = /** @type {any} */ (rig);
  void inputs?.closeAll();
  own?.drop();
  return startOf(rig);
}

/** The live inputs that are open or opening, by their modules. @param {Rig} rig */
export const openInputs = (rig) => [...rig.modules.values()].filter((/** @type {any} */ m) => m.live && m.live.state !== "closed").map((m) => m.id);

/** The desk as it stands now. @param {Rig} rig @returns {Start} */
export function startOf(rig) {
  const all = /** @type {any[]} */ ([...rig.modules.values()]);
  return JSON.parse(JSON.stringify({
    setup: { ...rig.current(), modules: rig.current().modules.map((spec) => ({ ...spec, on: rig.get(spec.id)?.on, controls: rig.get(spec.id)?.controls })) },
    decks: Object.fromEntries(all.filter((m) => m.deck).map((m) => [m.id, { track: m.deck.track.loaded === false ? null : (m.deck.track.id ?? ""), at: timeOf(m.deck, m.deck.beat), cue: timeOf(m.deck, m.deck.cue ?? 0), playing: m.deck.playing, cues: m.cues, loop: m.loop }])),
    layers: Object.fromEntries(all.filter((m) => m.layers).map((m) => [m.id, m.layers.filter((/** @type {any} */ l) => l.state === "heard").length])),
  }));
}

/** A place of a deck, in beats, as seconds of its track. @param {any} deck @param {number} beat */
const timeOf = (deck, beat) => (deck.track.t0 ?? 0) + (beat * 60) / deck.track.bpm;

/** One deck at its start: its cue points, its place, its loop, playing or not. The track must be on it. @param {Rig} rig @param {string} id @param {DeckStart} s */
export function settle(rig, id, s) {
  const m = /** @type {any} */ (rig.get(id));
  if (!m?.deck || m.deck.track.loaded === false) return;
  if (m.loop?.on) m.loopOn(false);
  m.setCues(s.cues); // on the deck alone: with the track the owner's marks are kept still (analysis.js, keepMarks)
  if (m.deck.playing && !s.playing) m.play(false);
  m.deck.seek(beatOf(m.deck, s.at));
  m.deck.cue = beatOf(m.deck, s.cue);
  m.loop = s.loop ? { ...s.loop } : null;
  rig.sound?.push(m);
  if (s.playing) m.play(true);
}

/**
 * The desk goes back to its start: what is held is let go, the layers visitors recorded go, every module takes its power and
 * controls (Rig.load, the path no click is heard on), every deck its place. Gives the decks that hold another track than at the
 * start, or none: the page loads those, and then settles them.
 * @param {Rig} rig @param {Start} start @returns {string[]}
 */
export function backTo(rig, start) {
  rig.keys?.letGo();
  for (const m of /** @type {any[]} */ ([...rig.modules.values()])) {
    m.silence?.();
    // the newest go first; what was there at the start and was cleared by a visitor cannot be brought back
    for (let n = m.layers?.length ?? 0; n > (start.layers[m.id] ?? 0) && m.layers.length === n; n -= 1) m.undo();
  }
  rig.load(structuredClone(start.setup), { take: true });
  const missing = [];
  for (const [id, s] of Object.entries(start.decks)) {
    const deck = /** @type {any} */ (rig.get(id))?.deck;
    if (!deck) continue;
    const has = deck.track.loaded === false ? null : (deck.track.id ?? "");
    if (has === s.track) settle(rig, id, s);
    else if (s.track === null) deck.unload?.();
    else missing.push(id);
  }
  return missing;
}

/** The time since the last hand on the desk. */
export class Idle {
  #last = 0;
  /** A hand was there since the desk last stood at its start. */
  touched = false;

  /** @param {number} ms @param {() => number} [now] */
  constructor(ms, now = () => performance.now()) {
    this.ms = ms;
    this.now = now;
  }

  /** A hand did something. */
  hand() {
    this.#last = this.now();
    this.touched = true;
  }

  /** Whether it is time to go back; asked about once a second, and true once. */
  due() {
    if (!this.touched || this.now() - this.#last < this.ms) return false;
    this.touched = false;
    return true;
  }
}

/** The code that leads out. */
export class Lock {
  #wrong = 0;
  #until = -Infinity;

  /** @param {string} code @param {() => number} [now] */
  constructor(code, now = () => performance.now()) {
    this.code = code;
    this.now = now;
  }

  /** Seconds until a code is taken again; 0: now. */
  get waits() {
    return Math.max(0, Math.ceil((this.#until - this.now()) / 1000));
  }

  /** @param {string} code @returns {"open" | "wrong" | "wait"} */
  try(code) {
    if (this.waits) return "wait";
    if (code === this.code) return "open";
    this.#wrong += 1;
    if (this.#wrong < TRIES) return "wrong";
    this.#wrong = 0;
    this.#until = this.now() + WAIT_MS;
    return "wait";
  }
}

/** Whether a key leads the browser back or on: its own keys, Alt with an arrow, and on a Mac Command with one. @param {{ key: string, altKey: boolean, metaKey: boolean }} e */
const leadsAway = (e) => /^Browser(Back|Forward)$/.test(e.key) || ((e.altKey || e.metaKey) && /^Arrow(Left|Right)$/.test(e.key));

/**
 * Back stays on the page until `signal` ends it, whatever asks for it: a key, a mouse's side button, a swipe. The page puts an entry of
 * its own into the tab's history, and one that goes back from it is led on to it again. (Not by a new entry: a browser passes over
 * those a page makes with no hand on it.) The entry stays when the mode ends, and serves the next time. The browser's own menus go where they like.
 * @param {AbortSignal} signal @param {any} [g]
 */
export function holdPage(signal, g = globalThis) {
  const here = () => !!g.history.state?.visitors;
  if (!here()) g.history.pushState({ visitors: true }, "");
  const on = (/** @type {string} */ type, /** @type {(e: any) => unknown} */ fn) => g.addEventListener(type, fn, { signal, capture: true });
  on("popstate", () => here() || g.history.go(1));
  on("keydown", (e) => leadsAway(e) && e.preventDefault());
  for (const type of ["mousedown", "mouseup", "auxclick"]) on(type, (e) => e.button > 2 && e.preventDefault());
}

/** A turn that ends this soon goes on where nobody waits for one (ms). */
const SOON_MS = 3000;
/** The invite is a new one after this long (ms), and the one before it leads in until the next: whoever has just scanned it has the time to say a name. So a picture of the code opens the door for twice as long at most, not for as long as the mode is on. */
export const INVITE_MS = 5 * 60000;

/**
 * Lets in whoever scans the invite, and hands each phone one of the modules for a time: the one that had the fewest turns first,
 * and of those the one that waited longest (by the wait alone, turns that end together would go to the same phones again and
 * again). Who comes later starts with the fewest turns anybody there had. With nobody waiting a turn goes on. It only says what the host's own keys say (link/host.js: letIn, hand), so a person at another
 * screen of the host's could take over at any time.
 */
export class Usher {
  /** When each guest last had a module, or came: the line's order. @type {Map<string, number>} */
  #since = new Map();
  /** How many turns each guest had. @type {Map<string, number>} */
  #turns = new Map();
  #busy = false;
  /** When the invite in use was made. */
  #invited = 0;
  /** Those it let in. @type {Set<string>} */
  #mine = new Set();
  /** What it handed to those the owner had let in before, and the role each had. @type {Map<string, { role: string, modules: Set<string> }>} */
  #lent = new Map();

  /** @param {{ host: import("./link/host.js").Host, modules: () => string[], minutes: number, now?: () => number }} o `modules`: those to hand over, as they are on the desk now. */
  constructor({ host, modules, minutes, now = () => performance.now() }) {
    this.host = host;
    this.modules = modules;
    this.minutes = minutes;
    this.now = now;
    this.#invited = now();
    host.takeRequests(false); // nobody would see them
  }

  /** The owner is back at the desk, and the event is their own: whom it let in goes, what it handed to others is taken back, and the invites it showed lead nowhere. */
  end() {
    this.#busy = true;
    const { host } = this;
    for (const { id } of host.guests) if (this.#mine.has(id)) host.remove(id);
    for (const [id, { role, modules }] of this.#lent) {
      for (const module of modules) host.takeBack(id, module);
      if (role === "listen" && !host.guests.find((g) => g.id === id)?.modules.length) host.setRole(id, role);
    }
    void host.renew();
    host.takeRequests(true);
  }

  /** Hands a module over, and remembers it where the guest is the owner's. @param {{ id: string, role: string }} g @param {string} module */
  #hand(g, module) {
    if (!this.#mine.has(g.id)) {
      if (!this.#lent.has(g.id)) this.#lent.set(g.id, { role: g.role, modules: new Set() });
      this.#lent.get(g.id)?.modules.add(module);
    }
    this.host.hand(g.id, module, this.minutes);
  }

  /** After every change at the host, and about once a second. */
  look() {
    if (this.#busy) return; // what is done here changes the host too
    this.#busy = true;
    try {
      for (const g of this.host.guests) if (g.state === "waiting" && this.host.letIn(g.id)) this.#mine.add(g.id);
      const guests = this.host.guests.filter((g) => g.state === "in" || g.state === "away");
      const now = this.now();
      if (now - this.#invited >= INVITE_MS) {
        this.#invited = now;
        void this.host.renew(true);
      }
      for (const g of guests) if (g.modules.length || !this.#since.has(g.id)) this.#since.set(g.id, g.modules.length ? now : g.since);
      for (const id of this.#since.keys()) if (!guests.some((g) => g.id === id)) for (const map of [this.#since, this.#turns]) map.delete(id);
      const turns = (/** @type {{ id: string }} */ g) => this.#turns.get(g.id) ?? 0;
      const least = Math.min(...guests.filter((g) => this.#turns.has(g.id)).map(turns));
      for (const g of guests) if (!this.#turns.has(g.id)) this.#turns.set(g.id, Number.isFinite(least) ? least : 0);
      const held = new Set(guests.flatMap((g) => g.modules.map((m) => m.id)));
      const free = this.modules().filter((id) => !held.has(id));
      const line = guests.filter((g) => g.state === "in" && !g.modules.length).sort((a, b) => turns(a) - turns(b) || /** @type {number} */ (this.#since.get(a.id)) - /** @type {number} */ (this.#since.get(b.id)));
      while (line.length && free.length) {
        const g = /** @type {typeof guests[number]} */ (line.shift());
        this.#turns.set(g.id, turns(g) + 1);
        this.#hand(g, /** @type {string} */ (free.shift()));
      }
      if (line.length) return;
      for (const g of guests) for (const m of g.modules) if (g.state === "in" && m.until !== null && m.until - now < SOON_MS) this.host.hand(g.id, m.id, this.minutes);
    } finally {
      this.#busy = false;
    }
  }
}
