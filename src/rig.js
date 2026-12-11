// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rig: which modules a setup has, which are switched on, and what flows from one to the next.
// It is the single truth of the desk: the modules, their wiring and the value of every control.
//
// A setup is a small list of modules in the order the sound flows (setups.js); a level is one such
// list. Once a frame the rig gives every module three readings:
//   out   what leaves the module now, per band (low, mid, high), 0 to 1
//   lit   the same with the slow fall every light must have: the small lights read this one
//   wide  the same, calmer still (levels.js, widen): the cables read this one, through tap(id), so a
//         long light never flashes with fast music
// With a sound engine attached (`rig.sound`, sound.js), `out` comes from the engine's readings, and
// the engine mirrors the rig: it hears "change" (a load, an insert, a remove, a power switch) and
// "set" (one control). Without one, the made-up signal moves the desk (signal.js), as in the mock-ups.
//
// Whoever makes a rig moves it once a frame: the page puts it on the kit's frame clock (drive), a test
// calls step(seconds) itself. So the rig needs no page and also runs in Node.
//
// A kind of module is taught to the rig with define(): its starting controls and what it does to
// the made-up signal. Its sound half is in sound.js; its face is its element (modules/).

import { BANDS, BAND_NAMES, BEATS_PER_BAR, clamp, follow, gainOf, hzAt, levelOf } from "@chethandvg/design-system/core.js";
import { TEMPO_RANGE } from "@chethandvg/design-system/units.js";
import { widen } from "./levels.js";
import { filterPass } from "./response.js";
import { Deck, makeTrack } from "./signal.js";

/**
 * @typedef {{ low: number, mid: number, high: number }} Bands
 * @typedef {{ id: string, type: string, in?: string | string[], left?: string[], right?: string[], on?: boolean, controls?: Record<string, any>, deck?: string, form?: number, [more: string]: any }} Spec
 * @typedef {object} Module The state of one module: what an element reads and calls.
 * @property {string} id
 * @property {string} type
 * @property {Spec} spec
 * @property {boolean} on
 * @property {Record<string, any>} controls
 * @property {string[]} inputs
 * @property {Bands} out
 * @property {Bands} lit
 * @property {Bands} wide What a wide light (a cable) shows.
 * @property {Bands} wideIn The first of its two stages.
 * @property {number} level
 * @property {any} [deck]
 * @typedef {object} KindRules
 * @property {Record<string, any>} controls
 * @property {(module: any, rig: Rig) => void} [setup]
 * @property {(module: any, input: Bands, seconds: number, rig: Rig) => void} [process]
 * @property {boolean} through
 * @typedef {object} SoundHalf What the rig asks of a sound engine (sound.js has it).
 * @property {(seconds: number) => void} step Once a frame, before the modules read.
 * @property {(module: Module, seconds: number) => void} out Writes the module's `out` (and its other readings) from the engine.
 * @property {(module: Module) => void} push Sends the module's controls and power switch to the engine.
 * @property {(module: Module, frames: number) => void} seek Moves a deck to a place in its track, in track frames.
 * @property {(module: Module, frames: number) => void} shift Moves a deck's place by this many track frames.
 * @property {(module: Module) => Promise<string>} sync Sync on: resolves with what to say after the deck's name.
 */

/** @type {Map<string, KindRules>} */
const KINDS = new Map();
const SILENT = Object.freeze({ low: 0, mid: 0, high: 0 });
/** A fresh reading of the three bands, all silent. @returns {Bands} */
export const bands = () => ({ low: 0, mid: 0, high: 0 });

/**
 * Writes `input`, band by band times `gain(band)`, into `module.out`.
 * @param {{ out: Bands }} module
 * @param {Bands} input
 * @param {(band: string) => number} [gain]
 */
export function send(module, input, gain = () => 1) {
  for (const band of BAND_NAMES) module.out[band] = Math.min(1, input[band] * gain(band));
}

/**
 * Teaches the rig a kind of module.
 *   controls  the starting value of each control (0 to 1, or a switch, or a name)
 *   setup     called once for a new module: setup(module, rig)
 *   process   the made-up signal, called once a frame: process(module, input, seconds, rig); it writes
 *             module.out. `input` is the sum of what the modules named in `in` send. A module that is
 *             switched off sends nothing if it makes sound, and passes its input on if it only changes sound.
 *   through   true for a kind that only changes sound: switched off, it still passes sound on
 *             (so the cable after it stays lit; see Rig.flows)
 * @param {string} type
 * @param {{ controls?: Record<string, any>, setup?: KindRules["setup"], process?: KindRules["process"], through?: boolean }} rules
 */
export function define(type, { controls = {}, setup, process, through = false }) {
  KINDS.set(type, { controls, setup, process, through });
}

/** The rules of a kind (undefined for a kind nobody has defined). @param {string} type */
export const kindOf = (type) => KINDS.get(type);

export class Rig extends EventTarget {
  /** @type {Map<string, Module>} */
  modules = new Map();
  name = "";
  bpm = 124;
  beat = 0;
  /** @type {SoundHalf | null} The sound engine that mirrors this rig, once the sound is started. */
  sound = null;
  /** @type {{ name?: string, modules: Spec[] } | undefined} */
  setup;

  /**
   * @param {{ name?: string, modules: Spec[] }} [setup]
   * @param {{ makeDeck?: (module: Module, rig: Rig) => any }} [options] makeDeck gives a deck module its deck
   *   (the app: a deck that plays a real track); without it, a deck plays a made-up track.
   */
  constructor(setup, { makeDeck } = {}) {
    super();
    this.makeDeck = makeDeck;
    if (setup) this.load(setup);
  }

  /** The page leaves the rig (a stage asks this): whoever drives it hears "stop" and lets it go. */
  stop() {
    this.dispatchEvent(new Event("stop"));
  }

  /**
   * Replaces the setup. A module that stays (same id and kind) keeps its controls and its place in the music.
   * @param {{ name?: string, modules: Spec[] }} setup
   */
  load(setup) {
    const before = this.modules;
    this.modules = new Map();
    this.name = setup.name ?? "";
    this.setup = setup;
    for (const spec of setup.modules) {
      const kept = before.get(spec.id);
      const module = kept?.type === spec.type ? kept : this.#make(spec);
      Object.assign(module, { spec, inputs: /** @type {string[]} */ ([]).concat(spec.in ?? []) });
      this.modules.set(spec.id, module);
    }
    this.changed("load");
  }

  /** @param {Spec} spec @returns {Module} */
  #make(spec) {
    const kind = KINDS.get(spec.type);
    /** @type {Module} */
    const module = {
      id: spec.id,
      type: spec.type,
      spec,
      on: spec.on ?? true,
      controls: { ...structuredClone(kind?.controls ?? {}), ...spec.controls },
      inputs: /** @type {string[]} */ ([]).concat(spec.in ?? []),
      out: bands(),
      lit: bands(),
      wide: bands(),
      wideIn: bands(),
      level: 0,
    };
    kind?.setup?.(module, this);
    return module;
  }

  /**
   * Tells whoever listens that the rig changed: "load", "add", "remove", "power", or "track" (a deck got
   * another track). Modules and the stage rebind; the sound engine follows.
   * @param {string} what
   * @param {string} [id]
   */
  changed(what, id) {
    this.dispatchEvent(new CustomEvent("change", { detail: { what, id } }));
  }

  /** @param {string} id */
  get(id) {
    return this.modules.get(id);
  }

  /**
   * Adds a module at the end of the flow, or before the module `before`.
   * @param {Spec} spec
   * @param {string} [before]
   */
  add(spec, before) {
    const entries = [...this.modules];
    const at = before ? entries.findIndex(([id]) => id === before) : -1;
    entries.splice(at < 0 ? entries.length : at, 0, [spec.id, this.#make(spec)]);
    this.modules = new Map(entries);
    this.changed("add", spec.id);
  }

  /**
   * Puts a module into the flow right after the module `after`: it takes that module's sound, and
   * whoever took that sound before now takes the new module's.
   * @param {Spec} spec
   * @param {string} after
   */
  insert(spec, after) {
    this.#rewire(after, [spec.id]);
    const entries = [...this.modules];
    const at = entries.findIndex(([id]) => id === after);
    entries.splice(at + 1, 0, [spec.id, this.#make({ ...spec, in: after })]);
    this.modules = new Map(entries);
    this.changed("add", spec.id);
  }

  /** Takes a module out. The flow closes around it: whoever took its sound now takes what it took. @param {string} id */
  remove(id) {
    const gone = this.get(id);
    if (!gone) return;
    this.modules.delete(id);
    this.#rewire(id, gone.inputs);
    this.changed("remove", id);
  }

  /**
   * Every module that takes the sound of `id` takes the sound of `instead` from now on.
   * @param {string} id
   * @param {string[]} instead
   */
  #rewire(id, instead) {
    const swap = (/** @type {string[] | undefined} */ ids) => (ids?.includes(id) ? ids.flatMap((other) => (other === id ? instead : [other])) : ids);
    for (const module of this.modules.values()) {
      if (!module.inputs.includes(id)) continue;
      const { spec } = module;
      module.inputs = /** @type {string[]} */ (swap(module.inputs));
      module.spec = { ...spec, in: module.inputs, ...(spec.left && { left: swap(spec.left), right: swap(spec.right) }) };
    }
  }

  /** Switches a module on or off. @param {string} id @param {boolean} on */
  power(id, on) {
    const module = this.get(id);
    if (module && module.on !== on) {
      module.on = on;
      this.changed("power", id);
    }
  }

  /**
   * Sets one control of a module, and tells the sound engine ("set").
   * @param {string} id
   * @param {string} control
   * @param {any} value
   */
  set(id, control, value) {
    const module = this.get(id);
    if (!module || module.controls[control] === value) return;
    module.controls[control] = value;
    this.dispatchEvent(new CustomEvent("set", { detail: { id, control, value } }));
  }

  /**
   * What the modules named in `ids` send together, written into `out`. A module that is gone sends nothing.
   * @param {string[] | undefined} ids
   * @param {Bands} [out]
   */
  sum(ids, out = bands()) {
    Object.assign(out, SILENT);
    for (const id of ids ?? []) {
      const from = this.get(id);
      if (from) for (const band of BAND_NAMES) out[band] += from.out[band];
    }
    return out;
  }

  /** What a cable from this module's output shows: its `wide` reading, or silence if it is gone. @param {string} id */
  tap(id) {
    return this.get(id)?.wide ?? SILENT;
  }

  /**
   * Whether sound can leave this module: it is switched on, or it is one that only changes sound
   * and so passes it on when off. A cable is dark after a module that does not let sound out.
   * @param {string} id
   */
  flows(id) {
    const module = this.get(id);
    return !!module && (module.on || (KINDS.get(module.type)?.through ?? true));
  }

  #input = bands();

  /** @param {number} seconds */
  step(seconds) {
    this.beat += (seconds * this.bpm) / 60;
    this.sound?.step(seconds);
    for (const module of this.modules.values()) {
      if (this.sound) this.sound.out(module, seconds);
      else if (this.makeDeck) Object.assign(module.out, SILENT); // real decks, the sound not started yet: silence
      else {
        const input = this.sum(module.inputs, this.#input);
        const process = KINDS.get(module.type)?.process;
        if (process) process(module, input, seconds, this);
        else Object.assign(module.out, input); // a kind nobody has defined yet passes its input on
      }
      for (const band of BAND_NAMES) module.lit[band] = follow(module.lit[band], module.out[band], seconds);
      widen(module, module.out, seconds);
      module.level = levelOf(module.lit);
    }
  }
}

// --- the kinds that carry the sound from deck to master ------------------------------------------

/** The speed (1 is the track's own) at a place of the Tempo fader (0 to 1), and the other way round. */
export const rateOf = (/** @type {number} */ tempo) => 1 + (tempo - 0.5) * 2 * TEMPO_RANGE;
export const tempoOf = (/** @type {number} */ rate) => clamp(0.5 + (rate - 1) / (2 * TEMPO_RANGE));

/** How much a nudge bends a deck's speed while it is held: 4 %, half the Tempo fader's reach. */
export const NUDGE = 0.04;
/** How long a nudge key bends the speed when it is pressed without being held (a click from the keyboard or a screen reader), in ms. */
export const NUDGE_TAP_MS = 250;

/**
 * A deck's speed: the Tempo fader's, bent by a nudge while one is held. With no nudge it is the
 * fader's speed exactly (times 1 + 0), so a nudge comes back to the very same speed.
 * @param {{ controls: Record<string, any>, bend?: number }} module
 */
export const deckRate = (module) => rateOf(module.controls.tempo) * (1 + (module.bend ?? 0));

/**
 * The tempo a deck plays at by its Tempo fader (a nudge left out), from its track's beat grid.
 * @param {{ controls: Record<string, any>, deck?: any }} module
 */
export const tempoBpm = (module) => module.deck.track.bpm * rateOf(module.controls.tempo);

/**
 * How a deck whose track runs at `own` bpm follows another that plays at `other` bpm: its speed, and
 * how many of its beats fall in one of the other's. Half and twice the other's tempo are taken too, so
 * a track read at double tempo still lines up. Null when the Tempo fader cannot reach it.
 * @param {number} own
 * @param {number} other
 * @returns {{ rate: number, times: number } | null}
 */
export function matchRate(own, other) {
  for (const times of [1, 2, 0.5]) {
    const rate = (other * times) / own;
    if (Math.abs(rate - 1) <= TEMPO_RANGE) return { rate, times };
  }
  return null;
}

/**
 * How far a deck must move, in its own beats, so that its beats fall on the other deck's: the short way
 * (-0.5 to 0.5), unless that would go before `start`, the beat at which its track starts (a deck just
 * loaded stands there): then one beat later, which lines up as well, since the beats repeat. The engine
 * stops a move at the start of the track, so the short way back from there would leave the beats apart.
 * `own` and `other` are the two places in beats of their grids, at the same moment, and `times` is how
 * many of its beats fall in one of the other's (matchRate).
 * @param {number} own
 * @param {number} other
 * @param {number} times
 * @param {number} [start]
 */
export function phaseShift(own, other, times, start = -Infinity) {
  const d = other * times - own;
  const short = d - Math.round(d);
  return own + short < start ? short + 1 : short;
}

/**
 * The deck that `module` follows on Sync: another deck that is on and holds a track with a beat grid;
 * one that plays and is not synced itself first.
 * @param {Rig} rig
 * @param {Module} module
 * @returns {Module | null}
 */
export function leaderOf(rig, module) {
  const others = [...rig.modules.values()].filter((m) => m !== module && m.type === "deck" && m.on && m.deck?.track.loaded && m.deck.track.grid);
  return others.find((m) => m.deck.playing && !m.controls.sync) ?? others.find((m) => m.deck.playing) ?? others.find((m) => !m.controls.sync) ?? others[0] ?? null;
}

// The deck. What an element may read and call on its state, besides `controls`, `out` and `lit`:
//   deck          the deck: track, beat, bar, left, bpm, playing, cue, seek(beat). The app gives a deck
//                 that plays a real track (sound.js, TrackDeck); the made-up one is signal.js's Deck
//   cues          the four cue points, in beats; null is an empty one
//   loop          null, or { from, to, on } in beats; while `on`, the music goes back to `from` at `to`
//   play(on)      starts or stops the music (no argument: the other of the two); returns whether it plays
//   cue()         while playing: back to the cue point, and wait there ("back"); while waiting
//                 somewhere else: the cue point comes here ("set"); otherwise ""
//   mark(i)       a cue pad: an empty one takes the place the music is at ("set"), a set one takes
//                 the music there ("went")
//   clearMark(i)  empties a cue point; true if there was one
//   loopIn(), loopOut(), loopScale(k)   the loop's start; its end and on (or off, if it was on);
//                 its length times k. Each returns the loop (null when it was let go).
//   bend, nudge(way)   a nudge: while way is 1 (or -1) the speed is NUDGE faster (or slower); 0 lets
//                 go, and the speed is the Tempo fader's again, exactly (deckRate)
//   sync(on)      Sync on or off; resolves with what to say after the deck's name
// Marks are set on the beat where the deck has a beat grid (deck.grid), else at the exact place.
// controls.sync holds the deck's tempo for as long as it is on: a made-up deck at the desk's tempo
// (rig.bpm); a deck with a real track at the tempo of the deck it follows (leaderOf; sound.js), with
// its beats moved onto that deck's. Whoever moves the Tempo fader by hand sets it false first.
define("deck", {
  controls: { tempo: 0.5, sync: false, keep: false },
  setup(module, rig) {
    const { deck: letter = "A", seed = 1, bpm = 124, title = "Track", key, start = 0 } = module.spec;
    const deck = (module.deck = rig.makeDeck?.(module, rig) ?? new Deck(letter, makeTrack(seed, { bpm, title, key }), { beat: start, playing: module.spec.playing ?? true }));
    const here = () => (deck.grid ? Math.round(deck.beat) : deck.beat);
    module.cues = [null, null, null, null];
    module.loop = null;
    module.bend = 0;
    module.nudge = (/** @type {number} */ way) => {
      module.bend = Math.sign(way) * NUDGE;
      rig.sound?.push(module);
    };
    module.sync = async (on = !module.controls.sync) => {
      if (!on) {
        rig.set(module.id, "sync", false);
        return ": Sync off";
      }
      if (rig.sound) return rig.sound.sync(module);
      rig.set(module.id, "sync", true);
      return ": Sync on";
    };
    module.play = (on = !deck.playing) => (deck.playing = !!on);
    module.cue = () => {
      if (deck.playing) {
        deck.seek(deck.cue);
        deck.playing = false;
        return "back";
      }
      if (Math.abs(deck.beat - deck.cue) <= 0.01) return "";
      deck.seek((deck.cue = here()));
      return "set";
    };
    module.mark = (/** @type {number} */ i) => {
      if (module.cues[i] == null) {
        module.cues[i] = here();
        return "set";
      }
      deck.seek(module.cues[i]);
      return "went";
    };
    module.clearMark = (/** @type {number} */ i) => module.cues[i] != null && ((module.cues[i] = null), true);
    module.loopIn = () => {
      const [at, loop] = [here(), module.loop];
      return (module.loop = { from: at, to: loop && loop.to > at ? loop.to : at + BEATS_PER_BAR, on: !!loop?.on });
    };
    module.loopOut = () => {
      // With a start set, the loop ends here; with none, the last bar repeats. A second press lets go.
      const [at, loop] = [here(), module.loop];
      const from = loop && loop.from < at ? loop.from : Math.max(0, at - BEATS_PER_BAR);
      return (module.loop = loop?.on ? null : { from, to: from + Math.max(1, at - from), on: true });
    };
    module.loopScale = (/** @type {number} */ k) => {
      const loop = (module.loop ??= { from: here(), to: here() + BEATS_PER_BAR });
      return Object.assign(loop, { to: loop.from + clamp((loop.to - loop.from) * k, 0.25, 32), on: true });
    };
  },
  process(module, _input, seconds, rig) {
    const { deck, loop, controls } = module;
    if (controls.sync) controls.tempo = tempoOf(rig.bpm / deck.track.bpm);
    deck.rate = deckRate(module);
    deck.step(module.on ? seconds : 0);
    if (loop?.on && loop.to > loop.from && deck.beat >= loop.to) deck.seek(loop.from + ((deck.beat - loop.to) % (loop.to - loop.from)));
    send(module, module.on && module.deck.playing ? module.deck.bands : SILENT);
  },
});

define("eq", {
  through: true,
  controls: { low: 0.5, mid: 0.5, high: 0.5, cutLow: false, cutMid: false, cutHigh: false },
  process(module, input) {
    const c = module.controls;
    const cut = { low: c.cutLow, mid: c.cutMid, high: c.cutHigh };
    send(module, input, (band) => (!module.on ? 1 : cut[band] ? 0 : gainOf(c[band])));
  },
});

// The filter: one control (0.5 the middle, where the sound passes unchanged; below it a low-pass,
// above it a high-pass) and Edge. The made-up signal passes each band as the filter passes the
// band's centre (response.js, the engine's law).
define("filter", {
  through: true,
  controls: { filter: 0.5, edge: 0.2 },
  process(module, input) {
    const pass = module.on ? filterPass(module.controls) : null;
    send(module, input, (band) => (pass ? Math.min(1, pass(hzAt(BANDS[band].f))) : 1));
  },
});

// The channel: Gain (a gain control: 0.5 leaves the sound as it is, 1 is +3 dB), Level (the fader:
// its value is the gain, so the top leaves the sound as it is) and, from level 5, Cue. `pre` is the
// sound after Gain and before Level, `clip` is true while that goes over full scale.
define("channel", {
  controls: { gain: 0.5, level: 1, cue: false },
  process(module, input, seconds) {
    const gain = module.on ? gainOf(module.controls.gain) : 0;
    module.clip = BAND_NAMES.some((band) => input[band] * gain > 1);
    // `pre` is the sound after Gain and before the Level fader: what the Gain knob's own light shows.
    for (const band of BAND_NAMES) (module.pre ??= bands())[band] = follow(module.pre[band], Math.min(1, input[band] * gain), seconds);
    send(module, input, () => gain * module.controls.level);
  },
});

define("crossfader", {
  through: true,
  controls: { value: 0.5, curve: "smooth" },
  process(module, _input, _seconds, rig) {
    const { value, curve } = module.controls;
    // Smooth keeps the loudness even all the way across (cos² + sin² = 1); sharp keeps both sides
    // full and cuts only at the very ends. Switched off, both sides pass in full.
    const sides = !module.on
      ? { left: 1, right: 1 }
      : curve === "sharp"
        ? { left: Math.min(1, (1 - value) / 0.0625), right: Math.min(1, value / 0.0625) }
        : { left: Math.cos((value * Math.PI) / 2), right: Math.sin((value * Math.PI) / 2) };
    module.sides = sides;
    const left = rig.sum(module.spec.left, (module.fromLeft ??= bands()));
    const right = rig.sum(module.spec.right, (module.fromRight ??= bands()));
    for (const band of BAND_NAMES) module.out[band] = Math.min(1, left[band] * sides.left + right[band] * sides.right);
  },
});

// The master: Level (a gain control: 0.5 leaves the sound as it is), the Limiter switch (`limit`), and,
// for later levels, the headphone controls. `limiting` is true while the limiter holds the sound down.
define("master", {
  controls: { level: 0.5, limit: true, phones: 0.5, cueMix: 0.5 },
  process(module, input) {
    const gain = module.on ? gainOf(module.controls.level) : 0;
    module.limiting = module.on && module.controls.limit && BAND_NAMES.some((band) => input[band] * gain > 1);
    send(module, input, () => gain);
  },
});
