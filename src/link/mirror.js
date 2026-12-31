// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A guest's own rig (far-rig.js), kept as the host's desk is: the same modules, so the same elements show them (DESIGN.md
// section 9, "Several devices together": a guest's module is the element of the desk). What the host's desk does, the rig
// does; what the guest's hand does on it goes to the host.
//   mirror(guest, rig, { without })   from now on; returns stop(). `without`: the kinds of module this device never shows
// The hand's own moves show at once here, before the host has them, and the host tells of them to every other guest but not to
// this one. One the host refuses is put back, and that one alone: the desk as the host last told it is loaded again, with the
// moves it took on top.
// What sounds is the host's: an instrument has the keys of the sound it plays there, and Stay in key keeps to the key of the
// deck that leads there (rig.hosted).

import { fromSaved } from "../free.js";
import { removeModule } from "../rig.js";
import { infoHosted } from "../instruments.js";
import { deckOfPad } from "../kinds.js";
import { t } from "../text.js";
import { playable, unasked } from "./roles.js";

/** The host's answer to a press of Sync is waited for this long at most (ms). */
const ANSWER_MS = 1000;

/** The rig takes any desk its host sends: what this device's own engine could hold does not count, as it sounds elsewhere. */
const NO_LIMITS = new Proxy({}, { get: () => Infinity });
/** Refused moves are put back together, this long after the first (ms): a dragged slider is refused many times a second. */
const PUT_BACK_MS = 120;

/** @param {import("./guest.js").Guest} guest @param {import("../rig.js").Rig} rig @param {{ without?: readonly string[] }} [o] */
export function mirror(guest, rig, { without = [] } = {}) {
  const listeners = new AbortController();
  const { signal } = listeners;
  rig.hosted = { key: null, deck: "" };
  let quiet = false; // the host's own word is not sent back to it, nor what follows here from an act the host is told of
  /** @template T @param {() => T} fn @returns {T} */
  const quietly = (fn) => {
    const was = quiet;
    quiet = true;
    try {
      return fn();
    } finally {
      quiet = was;
    }
  };
  /** @type {Map<string, any>} the last word on each control since the host's desk came: the host's own, and over it the hand's here */
  const told = new Map();
  /** @type {Map<string, any>} */
  const mine = new Map();
  /** @type {Map<string, string>} the decks a pad of this device holds a loop roll on, each with its pads: only the host knows how the music goes */
  const rolls = new Map();
  /** @type {any} */
  let back = 0;

  /** What a deck says of Sync, once the host has said how it stands: the deck there may not be able to. @param {any} module @returns {Promise<string>} */
  const synced = (module) =>
    new Promise((done) => {
      const answered = new AbortController();
      const say = () => {
        answered.abort();
        clearTimeout(timer);
        done(t(module.controls.sync ? "deck.sync.on" : "deck.sync.off"));
      };
      const timer = setTimeout(say, ANSWER_MS);
      guest.addEventListener("set", (/** @type {any} */ { detail: d }) => d.module === module.id && d.control === "sync" && say(), { signal: answered.signal });
    });

  /**
   * What is played by notes (kinds.js, keyboard) plays its lights here and its sound at the host: only a key that plays here
   * is pressed there, as hard, and only one that is let go here is let go there. So press gives its note, as it does on any
   * desk, and whoever holds it (play-keys.js, a finger) lets it go by it.
   * @param {any} module
   */
  const bindKeys = (module) => {
    const { press, lift } = module;
    module.press = (/** @type {number} */ key, /** @type {number | undefined} */ at, /** @type {number | undefined} */ velocity) => {
      const note = press(key, at, velocity);
      if (note) guest.act(module.id, "press", key, 0, velocity);
      return note;
    };
    module.lift = (/** @type {number} */ key, /** @type {unknown} */ only) => {
      const held = module.notes.get(key);
      if (!held?.held || (only && only !== held)) return;
      lift(key, only);
      guest.act(module.id, "lift", key);
    };
  };

  /** Whether the music of a deck can roll at the host: it plays, and its beats are known (sound.js, roll). @param {string} deck */
  const runs = (deck) => {
    const said = guest.decks.find((d) => d.module === deck);
    return !!said?.playing && !!said.track?.grid;
  };
  /** A pad that holds a loop roll at the host, and one that lets go. @param {any} pads @param {string} act @param {number} pad */
  const held = (pads, act, pad) => {
    const deck = `deck:${deckOfPad(pad)}`;
    if (act === "press" && pads.controls.mode === "roll" && runs(deck)) rolls.set(deck, pads.id);
    if (act === "lift") rolls.delete(deck);
  };
  /** The rolls the host has ended itself: as the deck stops, as this guest may no longer work the pads or the deck, or as its link goes (desk.js, check). */
  const ended = () => {
    const { state, you } = guest;
    const has = (/** @type {string} */ id) => unasked(you.role, rig.get(id)?.type ?? "") || (you.role === "play" && you.modules.some((m) => m.id === id));
    for (const [deck, pads] of rolls) if (state !== "in" || you.muted || !runs(deck) || !has(deck) || !has(pads)) rolls.delete(deck);
  };

  /**
   * A module's acts go to the host, and are done here too, where they make no sound: a pad or a key lights at once under the
   * finger, a deck and a looper stand and say as they will. The host's next word on them counts (far-rig.js).
   * @param {any} module
   */
  const bind = (module) => {
    if (module.notes) return bindKeys(module);
    for (const [name, act] of Object.entries(playable(module.type)?.acts ?? {})) {
      if (typeof module[act.of] !== "function") continue;
      const here = module[act.of];
      // called with no value, a deck's Play and a switch turn over what stands now
      const value = (/** @type {any} */ v) => v ?? (name === "play" ? !module.deck.playing : act.bare || !module.controls[name]);
      module[act.of] = (/** @type {any[]} */ ...args) => {
        const v = act.bare ? true : value(args[0]);
        module.deck?.hand?.();
        // what another act does here (a cue pad sets its deck's point) the host does by that act
        if (quiet) return act.bare ? here() : here(v, ...args.slice(1));
        if (module.type === "pads") held(module, name, v);
        if (Object.hasOwn(module.controls, name)) {
          // a switch of the deck (Sync, Keep key, Match) turns here at once; the host's word on it follows, also where its deck could not
          quietly(() => rig.set(module.id, name, v));
          guest.act(module.id, name, v);
          return name === "sync" ? synced(module) : true;
        }
        const said = quietly(() => (act.bare ? here() : here(v, ...args.slice(1))));
        guest.act(module.id, name, v, act.snaps && module.controls.mode === "samples" ? Number(module.controls.snap) : 0);
        return said;
      };
    }
    if (module.type === "pads") module.rolling = (/** @type {number} */ pad) => rolls.get(`deck:${deckOfPad(pad)}`) === module.id;
    if (module.deck?.far) module.deck.asked = (/** @type {number} */ beat) => !quiet && guest.set(module.id, "seek", beat);
  };

  /** What the host last told of its leading deck's key and of its instruments' sounds (the decks and loopers: far-rig.js). */
  const plays = () => {
    rig.hosted = { key: guest.lead?.key ?? null, deck: guest.lead?.deck ?? "" };
    for (const m of /** @type {any[]} */ ([...rig.modules.values()])) {
      if (m.type !== "instrument") continue;
      const now = guest.instruments.find((i) => i.module === m.id);
      if (m.info?.id === now?.sound) continue;
      m.silence();
      m.info = now ? infoHosted(now) : null;
    }
  };

  const load = () => {
    clearTimeout(back);
    back = 0;
    if (!guest.setup) return;
    const read = fromSaved(guest.setup, /** @type {any} */ (NO_LIMITS));
    if ("error" in read) return; // a desk of a later version of the app: what stands stays
    /** @type {any} */
    let setup = { ...read.setup, level: read.level ?? 0 };
    for (const m of read.setup.modules) if (without.includes(m.type)) setup = removeModule(setup, m.id) ?? setup;
    const had = new Set(rig.modules.values());
    quietly(() => {
      rig.load(setup, { take: true });
      for (const [key, value] of [...told, ...mine]) put(.../** @type {[string, string]} */ (key.split(" ")), value);
    });
    for (const m of rig.modules.values()) if (!had.has(m)) bind(m);
    plays();
  };
  /** @param {string} module @param {string} control @param {any} value */
  const put = (module, control, value) => (control === "on" ? rig.power(module, value) : rig.set(module, control, value));

  /** @param {EventTarget} from @param {string} type @param {(d: any) => void} fn */
  const on = (from, type, fn) => from.addEventListener(type, (e) => fn(/** @type {CustomEvent} */ (e).detail), { signal });
  on(guest, "desk", () => {
    told.clear();
    mine.clear();
    load();
  });
  on(guest, "set", ({ module, control, value }) => {
    told.set(`${module} ${control}`, value);
    mine.delete(`${module} ${control}`);
    quietly(() => put(module, control, value));
  });
  on(guest, "refused", ({ type, module, control }) => {
    if (type !== "set") return;
    mine.delete(`${module} ${control}`);
    for (const [deck, pads] of rolls) if (pads === module && control === "press") rolls.delete(deck);
    back ||= setTimeout(load, PUT_BACK_MS);
  });
  on(guest, "change", () => {
    ended();
    plays();
  });
  on(guest, "beat", () => {
    const beat = guest.beat();
    if (guest.line.said) rig.bpm = guest.line.said.bpm;
    if (beat !== null) rig.beat = beat;
  });
  /** The hand here moved a control. @param {string} id @param {string} control @param {any} value */
  const moved = (id, control, value) => {
    if (quiet) return;
    mine.set(`${id} ${control}`, value);
    guest.set(id, control, value);
  };
  on(rig, "set", ({ id, control, value }) => {
    if (control === "mode") for (const [deck, pads] of rolls) if (pads === id) rolls.delete(deck); // the host ends a roll with its mode
    moved(id, control, value);
  });
  on(rig, "change", ({ what, id }) => what === "power" && moved(id, "on", rig.get(id)?.on));
  load();
  return () => {
    clearTimeout(back);
    listeners.abort();
  };
}
