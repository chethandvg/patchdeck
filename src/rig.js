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
// the engine mirrors the rig: it hears "change" (a load, which every edit of the desk is, or a power switch) and
// "set" (one control). Without one, the made-up signal moves the desk (signal.js), as in the mock-ups.
//
// Whoever makes a rig moves it once a frame: the page puts it on the kit's frame clock (drive), a test
// calls step(seconds) itself. So the rig needs no page and also runs in Node.
//
// A kind of module is taught to the rig with define(): its starting controls and what it does to
// the made-up signal. Its sound half is in sound.js; its face is its element (modules/).

import { BANDS, BAND_NAMES, BEATS_PER_BAR, clamp, follow, gainOf, hzAt, levelOf } from "@chethandvg/design-system/core.js";
import { TEMPO_RANGE } from "@chethandvg/design-system/units.js";
import { LIMITER_CEILING_DB } from "@chethandvg/web-audio-kit/table.js";
import { DEFAULT_ROUTE } from "./device.js";
import { widen } from "./levels.js";
import { filterPass } from "./response.js";
import { Deck, makeTrack } from "./signal.js";
import { num, t } from "./text.js";

/**
 * @typedef {{ low: number, mid: number, high: number }} Bands
 * @typedef {{ id: string, type: string, in?: string | string[], left?: string[], right?: string[], on?: boolean, controls?: Record<string, any>, deck?: string, form?: number, [more: string]: any }} Spec
 * @typedef {object} Module The state of one module: what an element reads and calls.
 * @property {string} id
 * @property {string} type
 * @property {Spec} spec
 * @property {number} n Its number among the modules of its kind (numberOf).
 * @property {boolean} fixed It cannot be removed (the master).
 * @property {boolean} still It stands where its kind puts it (STILL): no grip moves it.
 * @property {boolean} on
 * @property {Record<string, any>} controls
 * @property {string[]} inputs
 * @property {Bands} out
 * @property {Bands} lit
 * @property {Bands} wide What a wide light (a cable) shows.
 * @property {Bands} wideIn The first of its two stages.
 * @property {number} level
 * @property {number} [most] The master's: the highest place its Level and Phones may take here (Rig.most).
 * @property {number} [aside] The master's: how much of that, as a gain, what sounds beside the desk has now (Rig.beside).
 * @property {any} [deck]
 * @property {{ from: number, to: number, on: boolean, beats: number | null } | null} [loop] A deck's loop (seconds into its track).
 * @property {(number | null)[]} [cues] A deck's cue points (seconds into its track).
 * @property {(list: (number | null)[]) => void} [setCues] A deck takes the cue points kept for its track.
 * @property {() => (number | null)[] | null} [twinCues] The cue points of another deck with the same track, or null.
 * @typedef {object} KindRules
 * @property {Record<string, any>} controls
 * @property {(spec: Spec) => Record<string, any>} [own]
 * @property {(module: any, rig: Rig) => void} [setup]
 * @property {(module: any, input: Bands, seconds: number, rig: Rig) => void} [process]
 * @property {(module: any) => boolean} [respec] A module that stays through a load has taken its new spec: it leaves
 *   what the new spec has no keys for; true when it left something (Rig.load says which).
 * @property {boolean} through
 * @property {boolean} listens
 * @typedef {object} SoundHalf What the rig asks of a sound engine (sound.js has it).
 * @property {(seconds: number) => void} step Once a frame, before the modules read.
 * @property {(module: Module, seconds: number) => void} out Writes the module's `out` (and its other readings) from the engine.
 * @property {(module: Module, at?: number) => void} push Sends the module's controls and power switch to the engine (with `at`, with a jump that lands on engine frame `at`).
 * @property {(module: Module, frames: number, at?: number) => void} seek Moves a deck to a place in its track, in track frames (at engine frame `at`, or at once).
 * @property {(module: Module, frames: number, at?: number) => void} shift Moves a deck's place by this many track frames (at engine frame `at`, or at once).
 * @property {(module: Module) => Promise<string>} sync Sync on: resolves with what the deck says ("Sync on"; says() puts its name before it).
 * @property {() => number} now The engine frame now, as the page can tell.
 * @property {{ sampleRate: number }} ctx The audio context.
 * @property {(module: Module, n: number, at?: number) => void} hit Pads: sound `n`, at once (or on engine frame `at`) with Snap off, else on the desk's next snapped beat.
 * @property {(deck: any, i: number, snap: number) => string} cueJump Pads in Cues mode: a deck's cue point, set or jumped to.
 * @property {(deck: any, beats: number, pads: Module) => string} roll Pads in Loop roll mode: a deck repeats `beats` while a pad of `pads` is held; what to say.
 * @property {(deck: any) => void} unroll The roll's pad is let go.
 * @property {Map<string, unknown>} rolls The loop rolls held, by deck.
 * @property {(module: Module, hz: number, on: boolean, velocity?: number) => void} note A note at `hz` of the synth or an instrument starts, or is let go.
 * @property {(module: Module) => number} waits How long a note started now waits for the desk's beat, in seconds.
 * @property {() => string} leadName The letter of the deck the desk's clock follows, or "".
 * @property {(key: number) => number} noteHz A key's pitch in Hz (pitch-math).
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
 *   own       for a kind whose controls follow from its spec too: the starting values of those (the Space module: the place of
 *             each sound it takes). controlsOf gives both
 *   setup     called once for a new module: setup(module, rig)
 *   process   the made-up signal, called once a frame: process(module, input, seconds, rig); it writes
 *             module.out. `input` is the sum of what the modules named in `in` send. A module that is
 *             switched off sends nothing if it makes sound, and passes its input on if it only changes sound.
 *   through   true for a kind that only changes sound: switched off, it still passes sound on
 *             (so the cable after it stays lit; see Rig.flows)
 *   listens   true for a kind that only listens to the sound it takes (the looper records the players, the
 *             recorder and the visuals take the master): that sound goes on its way without it, so a module
 *             that reads it does not take that sound in its place when it leaves (removeModule)
 * @param {string} type
 *   respec    called when a module stays through a load and has taken its new spec: respec(module); it leaves
 *             what the new spec has no keys for (a deck below form 5 leaves its loop) and returns true if it did
 * @param {{ controls?: Record<string, any>, own?: KindRules["own"], setup?: KindRules["setup"], process?: KindRules["process"], respec?: KindRules["respec"], through?: boolean, listens?: boolean }} rules
 */
export function define(type, { controls = {}, own, setup, process, respec, through = false, listens = false }) {
  KINDS.set(type, { controls, own, setup, process, respec, through, listens });
}

/** The rules of a kind (undefined for a kind nobody has defined). @param {string} type */
export const kindOf = (type) => KINDS.get(type);
/** Every control a module of this spec has, each at its starting value: its kind's, and those that follow from its spec. @param {Spec} spec @returns {Record<string, any>} */
export const controlsOf = (spec) => ({ ...KINDS.get(spec.type)?.controls, ...KINDS.get(spec.type)?.own?.(spec) });

export class Rig extends EventTarget {
  /** @type {Map<string, Module>} */
  modules = new Map();
  name = "";
  bpm = 124;
  beat = 0;
  /** @type {SoundHalf | null} The sound engine that mirrors this rig, once the sound is started. */
  sound = null;
  /** The most decks that keep their key at once on this device (the settings table's keepKeyDecks; the page sets it). */
  keepKeyDecks = Infinity;
  /**
   * @type {Record<string, number> | null} The engine's limits on this device (device.js, engineLimits), for an edit a module offers
   *   itself (which sounds the Space places); the page sets them. Null on a guest's rig: the desk's edits are its host's.
   */
  limits = null;
  /** @type {string} What this device is heard on, for the Space module ("speakers" or "phones"): the page keeps the person's choice. */
  ears = "speakers";
  /** @type {{ name?: string, modules: Spec[] } | undefined} */
  setup;
  /** @type {string[]} The headphone routes this device offers (device.js, routesHere); the page sets them. */
  routes = ["master", "split"];
  /** @type {any} The page's recorder (recorder.js): the recorder module shows and works it; the page sets it. */
  recorder = null;
  /** @type {import("./play-keys.js").PlayKeys | null} The computer's keys and a MIDI keyboard (play-keys.js); the page sets it. */
  keys = null;
  /** @type {import("./instruments.js").Packs | null} The recorded instruments' packs (instruments.js); the page sets it. */
  packs = null;
  /** @type {((module: Module, seconds: number) => void) | null} On a guest's page: writes the module's `out` as the host tells it (link/far-rig.js). */
  far = null;
  /** The master's highest level on this device (`most`), as a place of its Level fader. */
  #most = 1;
  /** What sounds beside the desk under a highest level now, each with the gain it has (beside). @type {Map<string, number>} */
  #beside = new Map();

  /** The person works another desk (a lesson's practice desk stands over this one): the keys and controllers of this page do nothing here meanwhile. */
  away = false;
  /**
   * The visitor mode is on (visitor-mode.js): the modules its visitors may work; null while the desk is in its owner's hands. While it
   * is on nothing opens the microphone (own-take.js), and no mark or reading of a track is kept (analysis.js, keepMarks).
   * @type {readonly string[] | null}
   */
  visitors = null;
  /** @type {ReturnType<typeof import("./scales.js").leadKey> | null} On a guest's own rig (link/mirror.js): the key the host's leading deck sounds in. Null on a desk of one's own. */
  hosted = null;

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
   * A playing deck that stays but would be heard only because the modules that silenced it leave (its
   * channel at Level 0 or switched off, or its EQ with all three cuts on, going down to a level without
   * the strips) is paused first, with the engine's usual fade: the listeners never hear a track the DJ kept
   * out of the mix (DESIGN.md section 11); an outside input in that place is no longer heard (its Hear goes off). A module that stays leaves what its new spec has no keys for (its
   * kind's respec): a deck that goes below form 5 leaves its loop, and the music plays on from where it is.
   * Returns the ids of the decks it paused and the outside inputs it took out (`paused`), and of the modules that left something (`left`); the
   * "change" event carries both. With `take` (a kept desk loaded again: the person's own values win), a module that
   * stays takes the power and the controls its spec has, as a new one does, and the engine glides to them; a deck its
   * strip would then let be heard is paused as above.
   * @param {{ name?: string, modules: Spec[] }} setup
   * @param {{ take?: boolean }} [options]
   * @returns {{ paused: string[], left: string[] }}
   */
  load(setup, { take = false } = {}) {
    const paused = silencedDecks(this, setup, take).map((m) => {
      if (LINES.has(m.type)) this.set(m.id, "hear", false);
      else m.deck.playing = false;
      return m.id;
    });
    /** @type {string[]} */
    const left = [];
    const before = this.modules;
    this.modules = new Map();
    this.name = setup.name ?? "";
    this.setup = setup;
    for (const spec of setup.modules) {
      const kept = before.get(spec.id);
      const module = kept?.type === spec.type ? kept : this.#make(spec);
      Object.assign(module, { spec, inputs: /** @type {string[]} */ ([]).concat(spec.in ?? []) });
      if (take && module === kept) {
        const { controls, own } = KINDS.get(spec.type) ?? {};
        // the controls it has for a sound of its own (the places of the Space) are of the desk that goes, and leave with it
        const stay = own ? Object.fromEntries(Object.entries(module.controls).filter(([name]) => controls && name in controls)) : module.controls;
        Object.assign(module, { on: spec.on ?? module.on, controls: { ...stay, ...structuredClone(spec.controls ?? {}) } });
      }
      // a control its new spec brings (a sound the Space places from now on) starts at its default
      if (module === kept && KINDS.get(spec.type)?.own) module.controls = { ...controlsOf(spec), ...module.controls };
      if (module === kept && KINDS.get(spec.type)?.respec?.(module)) left.push(spec.id);
      if (FIXED.has(spec.type)) Object.assign(module, { most: this.#most, aside: this.#aside, controls: Object.fromEntries(Object.entries(module.controls).map(([k, v]) => [k, underMost(module, k, v, this.#most)])) });
      this.modules.set(spec.id, module);
    }
    this.changed("load", undefined, { paused, left });
    return { paused, left };
  }

  /** @param {Spec} spec @returns {Module} */
  #make(spec) {
    const kind = KINDS.get(spec.type);
    /** @type {Module} */
    const module = {
      id: spec.id,
      type: spec.type,
      spec,
      n: numberOf(spec.id), // a second module of a kind is told by its number ("Effects 2": the kit's frame)
      fixed: FIXED.has(spec.type), // the desk's one master: it cannot be removed
      still: STILL.has(spec.type), // it stands where its kind puts it: no grip, no move keys
      on: spec.on ?? true,
      controls: { ...structuredClone(controlsOf(spec)), ...spec.controls },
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
   * Tells whoever listens that the rig changed: "load" (a level, or an edit of the desk: free.js), "power", or
   * "track" (a deck got another track). Modules and the stage rebind; the sound engine follows.
   * @param {string} what
   * @param {string} [id]
   * @param {Record<string, any>} [more] More for the event's detail (a load: the decks it paused).
   */
  changed(what, id, more) {
    this.dispatchEvent(new CustomEvent("change", { detail: { what, id, ...more } }));
  }

  /** @param {string} id */
  get(id) {
    return this.modules.get(id);
  }

  /** Whether a hand at this device may work module `id`: asked by whoever works one from beside it (the pads in Cues and Loop roll, the computer's keys, the Library's Load). @param {string} id */
  may(id) {
    return this.visitors?.includes(id) ?? true;
  }

  /** The setup the rig holds now: every edit of the desk is a new setup, loaded (free.js makes them). */
  current() {
    return { ...this.setup, modules: [...(this.setup?.modules ?? [])] };
  }

  /**
   * Takes a module out (the kit's Remove key): the setup without it is loaded (removeModule: the flow closes
   * around it, and a deck takes its strip with it), so a deck its strip had silenced is paused first and
   * nothing clicks (sound.js follows a load). Returns what the load did (Rig.load), or null for a module that
   * is not there or cannot leave (the master).
   * @param {string} id
   */
  remove(id) {
    const next = this.setup ? removeModule(this.setup, id) : null;
    return next ? this.load(next) : null;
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
    if (!module) return;
    value = underMost(module, control, value, this.#most);
    if (module.controls[control] === value) return;
    module.controls[control] = value;
    this.dispatchEvent(new CustomEvent("set", { detail: { id, control, value } }));
  }

  /**
   * The highest place the master's Level and Phones may take here (1: no limit), which level-limit.js keeps behind a code. It is
   * held where every hand and every desk goes through: `set`, and a load. The Limiter then stays on, and the engine's limiters
   * keep to it too (sound.js), so no other control on the desk can make it louder.
   */
  get most() {
    return this.#most;
  }
  set most(most) {
    this.#most = most;
    for (const m of this.modules.values()) {
      if (!FIXED.has(m.type)) continue;
      Object.assign(m, { most, aside: this.#aside });
      for (const [control, value] of Object.entries(m.controls)) this.set(m.id, control, value);
      this.sound?.push(m);
    }
  }

  /** What all that sounds beside the desk has of the highest level together, as a gain. */
  get #aside() {
    return this.#most < 1 ? [...this.#beside.values()].reduce((a, b) => a + b, 0) : 0;
  }

  /**
   * How loud a sound beside the desk's own engine may be on this device (a pad's take as it is heard: own-take.js; this device among
   * the phones that play along: event/speakers.js), where it would be as loud as `gain`. With no highest level that is `gain`. Under
   * one it is at most half of what is left of it, and while it sounds (`on`) the desk's limiters keep to the rest, so that both
   * together stay under it. Asked again it takes the place of what it had; with `on` false the desk has all of it again.
   * @param {string} who @param {number} gain @param {boolean} [on]
   */
  beside(who, gain, on = true) {
    const was = this.#aside;
    this.#beside.delete(who);
    const may = this.#most < 1 ? Math.min(gain, (Math.min(1, gainOf(this.#most)) - this.#aside) / 2) : gain;
    if (on && this.#most < 1) this.#beside.set(who, may);
    if (this.#aside === was) return may;
    for (const m of this.modules.values()) {
      if (!FIXED.has(m.type)) continue;
      Object.assign(m, { aside: this.#aside });
      this.sound?.push(m);
    }
    return may;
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
      else if (this.far) this.far(module, seconds);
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

/** The kinds of a deck's channel strip, in the order the sound flows through them. */
export const STRIP_KINDS = Object.freeze(["eq", "filter", "channel"]);
const STRIP = new Set(STRIP_KINDS);
/** The live inputs that stand in a deck's place: an outside input, and the sound of another tab. */
export const LINES = new Set(["line", "tab"]);
/** The kinds whose sound stands at the head of a channel strip, told by its letter: a deck, and a live input in a deck's place. */
export const HEADS = new Set(["deck", ...LINES]);
/** Whether a module at the head of a strip makes sound now: a deck that plays, a live input that is open and heard. @param {any} m */
export const sounding = (m) => (m.type === "deck" ? !!m.deck?.playing : LINES.has(m.type) && m.on && m.live.state === "open" && m.controls.hear);
/** The kinds a desk has exactly one of and keeps: its master, its one output (removing it would cut the sound). */
export const FIXED = new Set(["master"]);
/** What a highest level (Rig.most) leaves of a value of the master's: Level and Phones go no higher, and the Limiter stays on. @param {{ type: string }} module @param {string} control @param {any} value @param {number} most */
const underMost = ({ type }, control, value, most) => (!FIXED.has(type) || most >= 1 ? value : control === "limit" ? true : control === "level" || control === "phones" ? Math.min(value, most) : value);
/**
 * The kinds that stand where their kind puts them, so a grip never moves them (free.js, moveModule): a deck or an outside
 * input and its strip stand by their letter; the crossfader feeds what the master takes, and the microphone stands just
 * before the master and takes all the music, so neither has a neighbour it could pass.
 */
export const STILL = new Set([...HEADS, ...STRIP_KINDS, "crossfader", "mic", ...FIXED]);
/** A module's number among those of its kind, from its id: "fx:2" and "drums:2" are the second; "fx:1", "drums" and "deck:A" the first. @param {string} id */
export const numberOf = (id) => Number(/:(\d+)$/.exec(id)?.[1] ?? 1);
/** The ids a spec takes its sound from (`in`, which holds a crossfader's two sides too). @param {{ in?: string | string[] }} spec */
export const inputsOf = (spec) => /** @type {string[]} */ ([]).concat(spec.in ?? []);

/**
 * `ids` with `id` taken out and the ids of `instead` in its place, each id once (where it first stands): a
 * module that took the same sound twice after a change takes it once.
 * @param {string[]} ids
 * @param {string} id
 * @param {string[]} instead
 */
export function rewired(ids, id, instead) {
  /** @type {string[]} */
  const out = [];
  for (const x of ids) for (const y of x === id ? instead : [x]) if (!out.includes(y)) out.push(y);
  return out;
}

/**
 * A spec that takes the sound of `instead` where it took the sound of `id` (its `in`, and a crossfader's sides); the
 * same spec when it did not take it.
 * @param {Spec} spec
 * @param {string} id
 * @param {string[]} instead
 * @returns {Spec}
 */
export function rewire(spec, id, instead) {
  if (!inputsOf(spec).includes(id)) return spec;
  const next = { ...spec, in: rewired(inputsOf(spec), id, instead) };
  if (spec.left) Object.assign(next, { left: rewired(spec.left, id, instead), right: rewired(spec.right ?? [], id, instead) });
  return next;
}

/**
 * The setup without module `id`: the flow closes around it, as a cable plugged past a box: whoever took its sound takes
 * what it took, each sound once; a kind that only listens to what it takes (the looper, which plays only its layers)
 * leaves its readers nothing in its place, as a deck or a player does (they take nothing). A deck or an outside input takes the modules of its strip with it (a strip with no source stands silent, and
 * the letter belongs to both). Null for a module that is not there or that a desk keeps (the master). The list stays in
 * the order of the sound (arrange).
 * @template {{ modules: Spec[] }} S
 * @param {S} setup
 * @param {string} id
 * @returns {S | null}
 */
export function removeModule(setup, id) {
  const gone = setup.modules.find((m) => m.id === id);
  if (!gone || FIXED.has(gone.type)) return null;
  const leaving = new Map((HEADS.has(gone.type) ? setup.modules.filter((m) => m === gone || (STRIP.has(m.type) && m.deck === gone.deck)) : [gone]).map((m) => [m.id, m]));
  /**
   * What a reader of leaving module `m` takes in its place, past every other module that leaves; `on`: the leaving modules on
   * the way there, so a sound that reaches itself (a file may say so; problemsOf refuses it) ends the walk.
   * @param {Spec} m @param {Set<string>} [on] @returns {string[]}
   */
  const instead = (m, on = new Set()) => {
    if (KINDS.get(m.type)?.listens || on.has(m.id)) return [];
    on.add(m.id);
    const out = inputsOf(m).flatMap((i) => (leaving.has(i) ? instead(/** @type {Spec} */ (leaving.get(i)), on) : [i]));
    on.delete(m.id);
    return out;
  };
  let modules = setup.modules.filter((m) => !leaving.has(m.id));
  for (const m of leaving.values()) modules = modules.map((spec) => rewire(spec, m.id, instead(m)));
  return { ...setup, modules: /** @type {Spec[]} */ (arrange(modules)) };
}

/**
 * The one way a desk's list is put in order (an edit, a saved desk and one loaded alike): a crossfader takes the sound
 * of its two sides (`in`: its left, then its right), and every module stands after each module it takes sound from,
 * where it stood as far as that allows (each place in turn goes to the first module still waiting whose inputs all stand
 * before it). Null where no such order exists (a module takes the sound of one that is not on the desk, or the sound
 * goes round in a circle).
 * @param {Spec[]} modules
 * @returns {Spec[] | null}
 */
export function arrange(modules) {
  let waiting = modules.map((m) => (m.left ? { ...m, in: [...m.left, ...(m.right ?? [])] } : m));
  const placed = new Set();
  const out = [];
  while (waiting.length) {
    const next = waiting.find((m) => inputsOf(m).every((i) => placed.has(i)));
    if (!next) return null;
    out.push(next);
    placed.add(next.id);
    waiting = waiting.filter((m) => m !== next);
  }
  return out;
}

/**
 * Whether a module of a strip lets nothing of its deck through: a channel at Level 0 or switched off, or
 * an EQ that is on with all three cuts on. (A filter at an end still passes a little; a deck only quieter
 * is not silenced.)
 * @param {Module} m
 */
export const silences = (m) => (m.type === "channel" ? !m.on || m.controls.level <= 0 : m.type === "eq" && m.on && !!(m.controls.cutLow && m.controls.cutMid && m.controls.cutHigh));

/**
 * The playing decks of `rig` (and the outside inputs that are heard) that stay in `setup` and that the modules of their strip silence now, while
 * every module that silences them leaves in `setup` (or, with `take`, stays with power and controls of its spec
 * that do not silence): once that has happened they would be heard.
 * @param {Rig} rig
 * @param {{ modules: Spec[] }} setup
 * @param {boolean} [take] The modules that stay take their spec's power and controls (Rig.load).
 * @returns {Module[]}
 */
export function silencedDecks(rig, setup, take = false) {
  const next = new Map(setup.modules.map((s) => [s.id, s]));
  const stays = (/** @type {Module} */ m) => next.get(m.id)?.type === m.type;
  /** A module that silences its deck now goes on silencing it: it stays, and with `take` its spec's power and controls silence too. @param {Module} m */
  const still = (m) => {
    const spec = next.get(m.id);
    return stays(m) && (!take || silences({ ...m, on: spec?.on ?? m.on, controls: { ...m.controls, ...spec?.controls } }));
  };
  const all = [...rig.modules.values()];
  return all.filter((head) => {
    if (!sounding(head) || !stays(head)) return false;
    /** @type {Module[]} */
    const quiet = [];
    // down the strip from its head: each module of a strip kind that takes the sound of the one before
    const after = (/** @type {string} */ id) => all.find((x) => STRIP.has(x.type) && x.inputs.includes(id));
    for (let m = after(head.id); m; m = after(m.id)) if (silences(m)) quiet.push(m);
    return quiet.length > 0 && quiet.every((m) => !still(m));
  });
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
 * What a crossfader lets through from each side (mixing-core's laws, as the engine applies them): smooth
 * keeps the loudness even all the way across (cos² + sin² = 1); sharp keeps both sides full and cuts
 * only at the very ends (1/16 of the travel). Switched off, both sides pass in full.
 * @param {{ on: boolean, controls: Record<string, any> }} module
 */
export function sidesOf({ on, controls: { value, curve } }) {
  if (!on) return { left: 1, right: 1 };
  if (curve === "sharp") return { left: Math.min(1, (1 - value) / 0.0625), right: Math.min(1, value / 0.0625) };
  return { left: Math.cos((value * Math.PI) / 2), right: Math.sin((value * Math.PI) / 2) };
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

/**
 * The deck that leads the desk's clock, else one that plays, else the first that holds a track: "the music" (the lock
 * screen's keys, the Library's Fits, the instruments' Stay in key); null while no deck holds a track.
 * @param {Rig} rig
 * @returns {Module | null}
 */
export function leadDeck(rig) {
  const decks = [...rig.modules.values()].filter((m) => m.type === "deck" && m.deck?.track.loaded);
  const letter = rig.sound?.leadName();
  return decks.find((m) => m.spec.deck === letter) ?? decks.find((m) => m.deck.playing) ?? decks[0] ?? null;
}

/** Cue points a deck keeps for a track (DESIGN.md section 8: level 5). */
export const CUE_POINTS = 8;
/** The deck form that has the cue points, the loop keys and Keep key (setups.js: form 5 from level 5). */
export const LOOP_FORM = 5;
/** A deck's form from its spec (setups.js); a deck a setup gives no form (a desk of one's own) is the full one. @param {Spec} spec */
export const formOf = (spec) => +(spec.form ?? LOOP_FORM);

/**
 * The loudness Match brings every track to, in LUFS: the reference level of ReplayGain 2.0. Music mastered loud reads
 * well above it, so most tracks are turned down, and two to four decks and the players, summed, leave the master's
 * limiter little to do. (The target and the most it adds are for the owner's ear: DESIGN.md section 11.)
 */
export const MATCH_TARGET_LUFS = -18;
/** The most Match turns a quiet track up, in dB, so that a track that is quiet on purpose stays quieter. */
export const MATCH_MAX_BOOST_DB = 6;

/**
 * How Match moves a track, from its analysis (its loudness and its sample peak, analysis.js): `db`, the decibels it
 * moves it by, down or up to MATCH_TARGET_LUFS; and `held`, what holds a quiet track below the target: "most" (it is
 * turned up by MATCH_MAX_BOOST_DB) or "peaks" (it is turned up only until its peaks reach the master limiter's ceiling,
 * LIMITER_CEILING_DB: ReplayGain 2.0's clipping prevention, so the limiter has no sample of the track's own to hold
 * down); "" when nothing does. A track whose peaks pass the ceiling already is not turned up, and not turned down for
 * them either: the limiter takes them as it does with Match off. 0 and "" where the loudness is not known (the track
 * then plays as it is).
 * @param {{ loudness?: number | null, peakDbfs?: number | null } | null | undefined} a
 * @returns {{ db: number, held: "" | "most" | "peaks" }}
 */
export function matchMove(a) {
  if (a?.loudness == null) return { db: 0, held: "" };
  const want = MATCH_TARGET_LUFS - a.loudness;
  const room = a.peakDbfs == null ? Infinity : Math.max(0, LIMITER_CEILING_DB - a.peakDbfs);
  const db = Math.min(want, MATCH_MAX_BOOST_DB, room);
  return { db, held: db >= want ? "" : room < MATCH_MAX_BOOST_DB ? "peaks" : "most" };
}

/** The gain of that move, as the engine's deck takes it (an amplitude; 1 where the loudness is not known). @param {Parameters<typeof matchMove>[0]} a */
export const matchGain = (a) => 10 ** (matchMove(a).db / 20);

/** The Match line shows tenths of a decibel: a move under half of one is said to be none. */
const MATCH_NONE_DB = 0.05;

/**
 * What a deck's Match says beside its key, and when it is pressed (deck.js): what it does to the track (and what holds a
 * quiet one below the target), or why it cannot be switched on yet.
 * @param {ReturnType<typeof matchOf>} match
 */
export function matchSaid({ on, db, held, why }) {
  if (why) return on ? t("match.on.waits") : t(why === "track" ? "match.needs.track" : why === "analysis" ? "match.needs.analysis" : "match.needs.loudness");
  if (!on) return t("match.off");
  const v = num(Math.abs(db), { digits: 1 });
  const none = Math.abs(db) < MATCH_NONE_DB;
  if (held === "most") return t("match.on.most", { db: v });
  if (held === "peaks") return none ? t("match.on.peaks.none") : t("match.on.peaks", { db: v });
  return none ? t("match.on.level") : t(db > 0 ? "match.on.up" : "match.on.down", { db: v });
}

/**
 * Match on a deck as it stands: `on` (controls.match); `db` and `held`, how it moves the deck's track while it is on
 * (matchMove; 0 where the loudness is not known); and `why` the loudness is not known: "" (it is), "track" (no track
 * on the deck), "analysis" (its analysis is still to come) or "loudness" (it has none: the track could not be
 * analysed, or is silent).
 * @param {any} module A deck module.
 * @returns {{ on: boolean, db: number, held: "" | "most" | "peaks", why: "" | "track" | "analysis" | "loudness" }}
 */
export function matchOf(module) {
  const track = module.deck?.track;
  const a = track?.analysis;
  return { on: !!module.controls.match, ...matchMove(a), why: a?.loudness != null ? "" : !track?.loaded ? "track" : track.analysing ? "analysis" : "loudness" };
}

/** The loop lengths a deck offers from its track's beat grid, in beats. */
export const LOOP_BEATS = Object.freeze([0.25, 0.5, 1, 2, 4, 8, 16]);
/** Halving and doubling keep a loop within these lengths, in beats (without a grid a "beat" is a second). */
export const LOOP_RANGE = Object.freeze([1 / 16, 32]);

/** The seconds into its track of a place in a deck's beats (a made-up track starts at its beat 0). @param {any} deck @param {number} beat */
export const secondsOf = (deck, beat) => (deck.track.t0 ?? 0) + (beat * 60) / deck.track.bpm;
/** The place in a deck's beats of a time in its track, in seconds. @param {any} deck @param {number} seconds */
export const beatOf = (deck, seconds) => ((seconds - (deck.track.t0 ?? 0)) * deck.track.bpm) / 60;
/**
 * A place in a deck's beats after its loop: at or past the loop's end it goes back by whole loop
 * lengths, as the engine does (the made-up deck, and a real deck between two readings).
 * @param {any} deck @param {{ from: number, to: number }} loop seconds into the track @param {number} beat
 */
export const wrapLoop = (deck, loop, beat) => {
  const [from, to] = [beatOf(deck, loop.from), beatOf(deck, loop.to)];
  return beat >= to ? from + ((beat - to) % (to - from)) : beat;
};
/** The deck modules other than `module` that hold the same track (by its id: a real track's fingerprint, a made-up track's seed). @param {any} rig @param {any} module */
const twinsOf = (rig, module) => {
  const id = module.deck.track.id;
  return id == null ? [] : [...rig.modules.values()].filter((m) => m !== module && m.type === "deck" && m.deck?.track.id === id);
};

// The deck. What an element may read and call on its state, besides `controls`, `out` and `lit`:
//   deck          the deck: track, beat, bar, left, bpm, playing, cue, seek(beat). The app gives a deck
//                 that plays a real track (sound.js, TrackDeck); the made-up one is signal.js's Deck
//   cues          the CUE_POINTS cue points of the track, in seconds into it; null is an empty one. Places
//                 are kept in seconds, so they stay where they are in the music when a beat grid arrives
//   loop          null, or { from, to, on, beats } (seconds into the track; `beats` the length chosen from
//                 the beat grid, null for a loop set by In and Out); while `on`, the music goes back to
//                 `from` at `to`, exact to the sample, with no gap and no click (the engine's loop)
//   play(on)      starts or stops the music (no argument: the other of the two); returns whether it plays
//   goTo(beat)    to a place in the track, in beats, as a hand on the ring or the whole-track bar takes it (deck.seek)
//   cue()         while playing: back to the cue point, and wait there ("back"); while waiting
//                 somewhere else: the cue point comes here ("set"); otherwise ""
//   mark(i, at)   a cue pad: an empty one takes the place the music is at ("set"); a set one takes the
//                 music there ("went"; a loop it lies outside is left first), at once or landing on engine
//                 frame `at` (the pads' snapped jump: the loop is left with it); "" on a deck with no track
//   clearMark(i)  empties a cue point; true if there was one
//   setCues(list) the cue points kept for the track (the page reads them from the device)
//   twinCues()    the cue points of another deck that holds the same track, or null (one list per track)
//   loopBeats(n)  a loop of n beats (LOOP_BEATS) from the beat at or before the place (needs a beat grid)
//   loopIn(), loopOut()   a loop set by hand: In takes its start, Out its end and turns it on
//   loopScale(k)  its length times k (halve 0.5, double 2), within LOOP_RANGE
//   loopOn(on, at)   leaves the loop, or goes back into the last one (with `at`: with a jump that lands on engine frame `at`)
//                 Each loop call returns the loop, or null when there is none to act on.
//   keepKey(on)   Keep key on or off; false when this device keeps the key of no more decks (rig.keepKeyDecks)
//   matching(on)  Match on or off (controls.match): the deck's track is brought to the one loudness every matched
//                 track gets (matchMove; the engine's deck takes the gain, sound.js). False when it is asked
//                 on and the track's loudness is not known (matchOf says why). Once on it stays on, for the next
//                 tracks too and at every level, as Keep key does: a track plays as it is until its loudness is known
//   bend, nudge(way)   a nudge: while way is 1 (or -1) the speed is NUDGE faster (or slower); 0 lets
//                 go, and the speed is the Tempo fader's again, exactly (deckRate)
//   sync(on)      Sync on or off; resolves with what the deck says (says() puts its name before it)
// Marks are set on the beat where the deck has a beat grid (deck.grid), else at the exact place.
// Below form 5 (a level without the loop keys) a deck leaves its loop as the level changes (respec); Keep key
// stays as it is, as the tempo and Sync do below level 4 (a level change never changes what is heard).
// A change of the cue points goes to every other deck that holds the same track (one list per track), then
// to whoever listens as "cues" ({ id, track, cues }): the page keeps them.
// controls.sync holds the deck's tempo for as long as it is on: a made-up deck at the desk's tempo
// (rig.bpm); a deck with a real track at the tempo of the deck it follows (leaderOf; sound.js), with
// its beats moved onto that deck's. Whoever moves the Tempo fader by hand sets it false first.
define("deck", {
  controls: { tempo: 0.5, sync: false, keep: false, match: false },
  setup(module, rig) {
    const { deck: letter = "A", seed = 1, bpm = 124, title, start = 0 } = module.spec;
    const deck = (module.deck = rig.makeDeck?.(module, rig) ?? new Deck(letter, makeTrack(seed, { bpm, title }), { beat: start, playing: module.spec.playing ?? true }));
    const here = () => (deck.grid ? Math.round(deck.beat) : deck.beat);
    const at = (/** @type {number} */ beat) => secondsOf(deck, beat);
    /** @param {number} [frame] */
    const tell = (frame) => rig.sound?.push(module, frame);
    // One list per track: every deck that holds the same track takes the change, then the page keeps it
    // (a real track's: a made-up track of the demo desk is not kept on the device).
    const kept = () => {
      for (const twin of twinsOf(rig, module)) twin.setCues(module.cues);
      // a made-up track (the demo desk's, one with a seed) names no track, so the page keeps nothing for it
      rig.dispatchEvent(new CustomEvent("cues", { detail: { id: module.id, track: deck.track.seed == null ? deck.track.id : null, cues: [...module.cues] } }));
    };
    // A jump to a place outside a loop that is on leaves the loop: the engine would bring the place back into it
    // (or catch it again at the loop's end). With `frame` it is left with the jump that lands on that engine frame.
    /** @param {number} seconds @param {number} [frame] */
    const leaveLoopFor = (seconds, frame) => {
      const loop = module.loop;
      if (loop?.on && (seconds < loop.from || seconds >= loop.to)) module.loopOn(false, frame);
    };
    module.cues = Array(CUE_POINTS).fill(null);
    module.loop = null;
    module.bend = 0;
    module.nudge = (/** @type {number} */ way) => {
      module.bend = Math.sign(way) * NUDGE;
      tell();
    };
    module.sync = async (on = !module.controls.sync) => {
      if (!on) {
        rig.set(module.id, "sync", false);
        return t("deck.sync.off");
      }
      if (rig.sound) return rig.sound.sync(module);
      rig.set(module.id, "sync", true);
      return t("deck.sync.on");
    };
    module.play = (on = !deck.playing) => (deck.playing = !!on);
    module.goTo = (/** @type {number} */ beat) => deck.seek(beat);
    module.cue = () => {
      if (deck.playing) {
        leaveLoopFor(secondsOf(deck, deck.cue));
        deck.seek(deck.cue);
        deck.playing = false;
        return "back";
      }
      if (Math.abs(deck.beat - deck.cue) <= 0.01) return "";
      deck.seek((deck.cue = here()));
      return "set";
    };
    /** A deck with no track (a real deck before a load) has no place to mark or loop. */
    const empty = () => deck.track.loaded === false;
    /** @param {number} i @param {number} [frame] */
    module.mark = (i, frame) => {
      if (empty()) return "";
      const cue = module.cues[i];
      if (cue == null) {
        module.cues[i] = at(here());
        kept();
        return "set";
      }
      leaveLoopFor(cue, frame);
      deck.seek(beatOf(deck, cue), frame);
      return "went";
    };
    module.clearMark = (/** @type {number} */ i) => {
      if (module.cues[i] == null) return false;
      module.cues[i] = null;
      kept();
      return true;
    };
    module.setCues = (/** @type {(number | null)[]} */ list) => {
      module.cues = Array.from({ length: CUE_POINTS }, (_, i) => (Number.isFinite(list?.[i]) ? list[i] : null));
    };
    /** The cue points of a deck that already holds this deck's track, or null when none does. */
    module.twinCues = () => twinsOf(rig, module)[0]?.cues ?? null;
    /** @param {any} loop @param {number} [frame] */
    const loopTo = (loop, frame) => {
      module.loop = loop;
      tell(frame);
      return loop;
    };
    module.loopBeats = (/** @type {number} */ n) => {
      if (!deck.grid || empty()) return null;
      const step = Math.min(1, n);
      const from = Math.floor(deck.beat / step + 1e-9) * step;
      return loopTo({ from: at(from), to: at(from + n), on: true, beats: n });
    };
    module.loopIn = () => (empty() ? null : loopTo({ from: at(deck.beat), to: at(deck.beat), on: false, beats: null }));
    module.loopOut = () => {
      const loop = module.loop;
      const to = at(deck.beat);
      return loop && to > loop.from ? loopTo({ ...loop, to, on: true, beats: null }) : null;
    };
    module.loopScale = (/** @type {number} */ k) => {
      const loop = module.loop;
      if (!loop || loop.to <= loop.from) return null;
      const per = 60 / deck.track.bpm;
      // to a millionth of a beat: worked out from seconds, half of four beats was a hair beside two at half of the places a loop
      // can start, and neither the row's 2 nor the lesson that asks for it knew it
      const len = clamp(Math.round(((loop.to - loop.from) / per) * k * 1e6) / 1e6, LOOP_RANGE[0], LOOP_RANGE[1]);
      return loopTo({ ...loop, to: loop.from + len * per, beats: loop.beats == null ? null : len });
    };
    /** @param {boolean} on @param {number} [frame] */
    module.loopOn = (on, frame) => (module.loop && module.loop.to > module.loop.from ? loopTo({ ...module.loop, on }, frame) : null);
    module.keepKey = (/** @type {boolean} */ on) => {
      const others = [...rig.modules.values()].filter((m) => m !== module && m.type === "deck" && m.controls.keep).length;
      if (on && others >= rig.keepKeyDecks) return false;
      rig.set(module.id, "keep", !!on);
      return true;
    };
    module.matching = (/** @type {boolean} */ on) => {
      if (on && matchOf(module).why) return false;
      rig.set(module.id, "match", !!on);
      return true;
    };
  },
  // a deck that goes below form 5 has no loop keys there: it leaves its loop (the music plays on from where it is)
  respec(module) {
    if (formOf(module.spec) >= LOOP_FORM || !module.loop?.on) return false;
    module.loop = { ...module.loop, on: false };
    return true;
  },
  process(module, _input, seconds, rig) {
    const { deck, loop, controls } = module;
    if (controls.sync) controls.tempo = tempoOf(rig.bpm / deck.track.bpm);
    deck.rate = deckRate(module);
    deck.step(module.on ? seconds : 0);
    if (loop?.on && loop.to > loop.from) {
      const beat = wrapLoop(deck, loop, deck.beat);
      if (beat !== deck.beat) deck.seek(beat);
    }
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
    const sides = sidesOf(module);
    module.sides = sides;
    const left = rig.sum(module.spec.left, (module.fromLeft ??= bands()));
    const right = rig.sum(module.spec.right, (module.fromRight ??= bands()));
    for (const band of BAND_NAMES) module.out[band] = Math.min(1, left[band] * sides.left + right[band] * sides.right);
  },
});

// The master: Level (a gain control: 0.5 leaves the sound as it is), the Limiter switch (`limit`), and,
// from level 5 (spec.phones), the headphones: Phones (their level, a gain control), the Cue to Master
// blend (`cueMix`: 0 the cue only, 1 the master only), the route (`route`, device.js: the person's choice
// for this device, which the page keeps) and, for the route to a second device, its output (`sink`). `limiting` is true while the limiter holds the sound down.
define("master", {
  controls: { level: 0.5, limit: true, phones: 0.5, cueMix: 0.5, route: DEFAULT_ROUTE, sink: "" },
  process(module, input) {
    const gain = module.on ? gainOf(module.controls.level) : 0;
    module.limiting = module.on && module.controls.limit && BAND_NAMES.some((band) => input[band] * gain > 1);
    send(module, input, () => gain);
  },
});
