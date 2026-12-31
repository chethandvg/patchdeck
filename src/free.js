// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The free desk (DESIGN.md section 9: edit mode, more than one of a kind, four decks): the rules for
// adding, removing and moving modules on a desk of one's own, as functions of a setup (setups.js's
// form), so they run in Node. Every edit gives a new setup, and the page loads it through Rig.load: the
// one path that is tested for no click (sound.js), the silenced-deck pause and a deck's respec.
//   KINDS          what a free desk takes, per kind: its element, its group on the desk, the settings
//                  table's limit that holds it, whether it is numbered ("Effects 2") or one to a desk, for a
//                  player and a source with a letter the words of its key in the empty socket (a key of the text table), and
//                  whether it only listens to the sound it takes (the looper records the players, the recorder
//                  and the visuals take the master; the sound goes on its way without them)
//   problemsOf     what makes a desk not whole, in words: every sound is taken by exactly one module that passes
//                  it on, up to the master, so nothing is silent and nothing is heard twice (the rules below)
//   addable        what the Add list offers now: only edits that leave a whole desk, each with whether this
//                  device holds it and, if not, why
//   placeable      the sounds of a desk the Space module may place, each with whether it is placed and, where this device
//                  places no more, why; placeSound places one or takes it back
//   removable      whether a Remove key may take a module out now (the engine holds the change, the desk stays
//                  whole), and if not, why
//   addModule      where a new module stands and what it takes its sound from:
//                    a deck takes the first free letter, a strip like the other decks' (if one has one),
//                    and feeds its side of the crossfader, else what takes the other decks' sound, else the
//                    effects unit that takes the decks, else the master;
//                    an outside input is added as a deck is: it takes a free letter, with a strip, in a deck's place;
//                    a part of a strip goes into its deck's chain, in strip order (EQ, filter, channel);
//                    the microphone stands just before the master and takes all the master took, so that all the
//                    music dips behind the voice, and what would feed the master from then on feeds it (outOf);
//                    a crossfader takes the decks (A and C on its left, B and D on its right) and feeds what
//                    took them; with no deck yet, the effects unit that takes the decks, else the master;
//                    an effects unit goes after the last unit, else after the crossfader, else it takes
//                    the decks;
//                    a player (pads, drum machine, synth, instrument) feeds what takes the other players' sound, else the
//                    master, and the looper records it too;
//                    the looper records the players and feeds what takes their sound, else the master;
//                    the recorder and the visuals take the master; the controller and the event take no sound; the Space module comes with
//                    none, and the person picks the sounds it places (placeSound);
//                    the list is then put in the order of the sound (rig.js, arrange)
//   removeModule   (rig.js) the flow closes around a module that leaves; a deck or an outside input takes its strip
//   moveModule     a grip's move: past a neighbour of its group it neither feeds nor takes from; the sound
//                  never changes (decks and strips stand by their letter, so they do not move)
//   freeOf         the free desk made from a level's desk: decks of the full form, the headphones on
//   toSaved, fromSaved   a desk as a file (SETUP_SCHEMA; only what differs from a new module of its kind), and back, every
//                  left-out control at its default; what this app or device cannot run left out with why, every problem in words

import { STAYS } from "./instrument.js";
import { SOUND_IDS } from "./instruments.js";
import { DIP_FALLS, DRUM_PATTERNS, FX_EFFECTS, FX_TIMES, LOOP_BARS, OCTAVES, SNAPS, WAVE_NAMES } from "./kinds.js";
import { controlWords, idOf, kindWords, moduleWords, typeOf } from "./names.js";
import { PRESETS } from "./picture.js";
import { HEADS, LINES, STILL, STRIP_KINDS, arrange, controlsOf, inputsOf, kindOf, numberOf, removeModule, rewire } from "./rig.js";
import { check, same } from "./schema.js";
import { CHORDS, SCALES } from "./scales.js";
import { FREE, LEVELS, setupOf } from "./setups.js";
import { blocksAtPeak, blocksNeeded } from "./sound.js";
import { joined, t } from "./text.js";

/**
 * @typedef {import("./rig.js").Spec} Spec
 * @typedef {{ level?: number, name?: string, skill?: string, modules: Spec[] }} Setup
 * @typedef {{ tag: string, group: "deck" | "strip" | "mix" | "play" | "watch", limit?: string, numbered?: boolean, one?: boolean, needs?: "tabSound", add?: import("./text.js").TextKey }} Kind
 *   `needs`: what the browser must be able to do for it (device.js, capabilities).
 * @typedef {{ type: string, id: string, deck?: string, head?: string, n: number, ok: boolean, why: { limit: string, held: number } | null }} Item
 *   `head`: for a part of a strip, the kind its letter names ("deck", "line" or "tab").
 * @typedef {{ id: string, why: string, what?: string }} Dropped What a saved desk leaves out on this device: a module, or, with
 *   `what`, something of one, in words ("The place of Pads").
 */

/** @type {Readonly<Record<string, Kind>>} */
export const KINDS = Object.freeze({
  deck: { tag: "dj-deck", group: "deck", limit: "decks" },
  eq: { tag: "dj-eq", group: "strip", limit: "splits" },
  filter: { tag: "dj-filter", group: "strip", limit: "filters" },
  channel: { tag: "dj-channel", group: "strip" },
  crossfader: { tag: "dj-crossfader", group: "mix", one: true },
  fx: { tag: "dj-fx", group: "mix", limit: "fx", numbered: true },
  master: { tag: "dj-master", group: "mix", one: true },
  pads: { tag: "dj-pads", group: "play", limit: "pads", numbered: true, add: "edit.add.pads" },
  drums: { tag: "dj-drums", group: "play", limit: "drums", numbered: true, add: "edit.add.drums" },
  synth: { tag: "dj-synth", group: "play", limit: "synths", numbered: true, add: "edit.add.synth" },
  looper: { tag: "dj-looper", group: "play", limit: "loopers", numbered: true, add: "edit.add.looper" },
  instrument: { tag: "dj-instrument", group: "play", limit: "instruments", numbered: true, add: "edit.add.instrument" },
  recorder: { tag: "dj-recorder", group: "watch", one: true },
  visuals: { tag: "dj-visuals", group: "watch", one: true },
  controller: { tag: "dj-controller", group: "watch", one: true },
  mic: { tag: "dj-mic", group: "mix", limit: "talkovers", numbered: true },
  line: { tag: "dj-line", group: "deck", limit: "inputs", add: "edit.add.line" },
  space: { tag: "dj-space", group: "watch", limit: "spaces", one: true }, // its limit holds the sounds it places
  event: { tag: "dj-event", group: "watch", one: true },
  tab: { tag: "dj-tab", group: "deck", limit: "inputs", needs: "tabSound", add: "edit.add.tab" },
});

/** Whether a kind only listens to the sound it takes (rig.js, define: the looper, the recorder, the visuals). @param {string} type */
const listens = (type) => !!kindOf(type)?.listens;
/** The players whose sound a looper records: pads, drum machines, synths, instruments. @param {Spec} m */
const isPlayer = (m) => KINDS[m.type]?.group === "play" && !listens(m.type);

/** The decks' letters, in the order a new deck takes them. */
export const LETTERS = Object.freeze(["A", "B", "C", "D"]);
/** The order the decks, their strips, their channels and their waveforms stand in, left to right (DESIGN.md section 9). */
export const CHANNEL_ORDER = Object.freeze(["C", "A", "B", "D"]);
/** The crossfader side of a letter: A and C on the left, B and D on the right. @param {string} letter */
export const sideOf = (letter) => (letter === "A" || letter === "C" ? "left" : "right");

/** @param {Spec[]} list @param {string} id */
const indexOf = (list, id) => list.findIndex((m) => m.id === id);

/** The ids a letter's source may have: its deck's, or its outside input's. @param {string | undefined} letter */
const headIds = (letter) => [...HEADS].map((type) => idOf(type, { deck: letter }));
/** The id of the module whose sound `letter`'s strip takes: its deck, or the outside input in a deck's place; undefined where the letter is free. @param {Spec[]} list @param {string | undefined} letter */
const headOf = (list, letter) => headIds(letter).find((id) => indexOf(list, id) >= 0);

/**
 * Where the sound of the source `head` (headOf) of `letter` leaves its chain: the last part of its strip, else the source. The walk
 * stops at a part it has passed, so a strip whose sound reaches itself (a file may say so; problemsOf refuses it) ends it.
 * @param {Spec[]} list @param {string} letter @param {string} head
 */
function endOf(list, letter, head) {
  let id = head;
  const passed = new Set([id]);
  for (;;) {
    const next = list.find((m) => STRIP_KINDS.includes(m.type) && m.deck === letter && inputsOf(m).includes(id));
    if (!next || passed.has(next.id)) return id;
    passed.add((id = next.id));
  }
}

/** Every letter that has a deck or an outside input, and where its chain ends, in the order of the letters. @param {Spec[]} list */
const endsOf = (list) => LETTERS.flatMap((l) => {
  const head = headOf(list, l);
  return head ? [/** @type {[string, string]} */ ([l, endOf(list, l, head)])] : [];
});

/** The effects units in the order the sound goes through them: the first takes no other unit's sound; a unit met again ends it. @param {Spec[]} list */
function unitsOf(list) {
  const units = list.filter((m) => m.type === "fx");
  const out = [];
  for (let u = units.find((m) => !inputsOf(m).some((i) => units.some((x) => x.id === i))); u && !out.includes(u); u = units.find((m) => inputsOf(m).includes(/** @type {Spec} */ (u).id))) out.push(u);
  return out;
}

/** The first number of a kind that no module of the desk has. @param {Spec[]} list @param {string} type */
const freeNumber = (list, type) => {
  let n = 1;
  while (indexOf(list, idOf(type, { n })) >= 0) n += 1;
  return n;
};

/** The module that takes the sound of `id` on its way (one that does not only listen to it), if any. @param {Spec[]} list @param {string | undefined} id */
const readerOf = (list, id) => (id === undefined ? undefined : list.find((m) => !listens(m.type) && inputsOf(m).includes(id)));

/**
 * The way out of the desk: what everything that goes to the master goes into, the microphone before it (the first, where a desk
 * has more than one), else the master itself.
 * @param {Spec[]} list
 */
function outOf(list) {
  let out = list.find((m) => m.type === "master");
  const mics = list.filter((m) => m.type === "mic");
  for (let k = 0; k < mics.length; k += 1) out = mics.find((m) => out && inputsOf(out).includes(m.id)) ?? out;
  return out;
}

/** The list with `id` taken in by module `to` as well. @param {Spec[]} list @param {Spec | undefined} to @param {string} id */
const feed = (list, to, id) => (to ? swap(list, to.id, { ...to, in: [...inputsOf(to), id] }) : list);

/** The list with every module that took the sound of `id` taking that of `instead`. @param {Spec[]} list @param {string} id @param {string[]} instead */
const rewireAll = (list, id, instead) => list.map((m) => rewire(m, id, instead));

/** The list with module `id` replaced by `spec`. @param {Spec[]} list @param {string} id @param {Spec} spec */
const swap = (list, id, spec) => list.map((m) => (m.id === id ? spec : m));

/**
 * The setup with a new module of `type` (for a part of a strip, `deck` names its deck), or null where the desk
 * cannot take one (a second crossfader or master, a strip part its deck has, a deck or an outside input when all four letters are used).
 * @param {Setup} setup
 * @param {string} type
 * @param {{ deck?: string }} [of]
 * @returns {Setup | null}
 */
export function addModule(setup, type, { deck } = {}) {
  let list = [...setup.modules];
  const has = (/** @type {string} */ id) => indexOf(list, id) >= 0;
  const master = list.find((m) => m.type === "master");
  const out = outOf(list);
  const cross = list.find((m) => m.type === "crossfader");
  const phones = list.some((m) => (m.type === "channel" || m.type === "master") && m.phones);
  /** @type {Spec[]} */
  let specs;
  if (HEADS.has(type)) {
    const letter = deck ?? LETTERS.find((l) => !headOf(list, l));
    if (!letter || headOf(list, letter)) return null;
    // a strip like the other decks': the parts any deck has, in strip order
    specs = [{ id: idOf(type, { deck: letter }), type, deck: letter }];
    for (const kind of STRIP_KINDS.filter((k) => list.some((m) => m.type === k))) specs.push({ id: idOf(kind, { deck: letter }), type: kind, deck: letter, in: specs[specs.length - 1].id, ...(kind === "channel" && phones && { phones: true }) });
    const end = specs[specs.length - 1].id;
    if (cross) {
      const side = sideOf(letter);
      const sides = { left: [...(cross.left ?? [])], right: [...(cross.right ?? [])] };
      sides[side].push(end);
      list = swap(list, cross.id, { ...cross, ...sides, in: [...sides.left, ...sides.right] });
    } else list = feed(list, deckBus(list), end);
  } else if (STRIP_KINDS.includes(type)) {
    const head = headOf(list, deck);
    if (!deck || !head || has(idOf(type, { deck }))) return null;
    // after the nearest part before it in strip order that the deck has (the deck itself at least)
    const before = STRIP_KINDS.slice(0, STRIP_KINDS.indexOf(type)).reverse().map((k) => idOf(k, { deck })).find(has) ?? head;
    const id = idOf(type, { deck });
    list = rewireAll(list, before, [id]);
    specs = [{ id, type, deck, in: before, ...(type === "channel" && phones && { phones: true }) }];
  } else if (type === "crossfader") {
    if (cross) return null;
    const ends = endsOf(list);
    const left = ends.filter(([l]) => sideOf(l) === "left").map(([, e]) => e);
    const right = ends.filter(([l]) => sideOf(l) === "right").map(([, e]) => e);
    // it feeds what took the decks (else, with no deck yet, what a deck would feed), so a deck added later is heard
    const bus = deckBus(list);
    for (const [, e] of ends) list = list.map((m) => (!listens(m.type) && inputsOf(m).includes(e) ? { ...m, in: inputsOf(m).filter((i) => i !== e) } : m));
    list = feed(list, bus && /** @type {Spec} */ (list.find((m) => m.id === bus.id)), "cross");
    specs = [{ id: "cross", type: "crossfader", left, right, in: [...left, ...right] }];
  } else if (type === "fx") {
    const id = idOf("fx", { n: freeNumber(list, "fx") });
    const last = unitsOf(list).at(-1);
    const from = last ? [last.id] : cross ? [cross.id] : endsOf(list).map(([, e]) => e);
    for (const f of from) list = list.map((m) => (listens(m.type) ? m : rewire(m, f, [id]))); // what only listens (the Space) goes on taking the deck
    // with nothing to take yet it stands in front of the master, and the decks added later go through it
    if (!from.length) list = feed(list, out, id);
    specs = [{ id, type: "fx", in: from }];
  } else if (type === "mic") {
    if (!master) return null;
    // the last step before the master: it takes what the master took, and the master takes it
    const id = idOf(type, { n: freeNumber(list, type) });
    specs = [{ id, type, in: inputsOf(master) }];
    list = swap(list, master.id, { ...master, in: [id] });
  } else if (type === "master") {
    if (master) return null;
    // it takes every module whose sound goes nowhere
    specs = [{ id: "master", type: "master", in: list.filter((m) => !list.some((x) => inputsOf(x).includes(m.id))).map((m) => m.id), ...(phones && { phones: true }) }];
  } else if (KINDS[type]?.group === "play") {
    const id = idOf(type, { n: freeNumber(list, type) });
    const players = list.filter(isPlayer).map((m) => m.id);
    // the players' sound goes where the other players' goes (level 7: the second effects unit), else to the master
    list = feed(list, readerOf(list, players[0]) ?? out, id);
    if (listens(type)) specs = [{ id, type, in: players }];
    else {
      for (const looper of list.filter((m) => m.type === "looper")) list = feed(list, looper, id); // it records the new player too
      specs = [{ id, type }];
    }
  } else if (KINDS[type]?.group === "watch") {
    if (list.some((m) => m.type === type) || !master) return null;
    specs = [{ id: idOf(type), type, ...(listens(type) && type !== "space" && { in: [master.id] }) }];
  } else return null;
  const modules = arrange([...list, ...specs]);
  return modules && { ...setup, modules };
}

/**
 * What takes a deck's sound where there is no crossfader: what takes the other decks' sound, else the first effects
 * unit of the chain that takes the decks, else the way out (outOf).
 * @param {Spec[]} list
 */
function deckBus(list) {
  const [first] = endsOf(list);
  return readerOf(list, first?.[1]) ?? unitsOf(list)[0] ?? outOf(list);
}

/** The sounds a Space module may place, in the order of the list: where each letter's strip ends, the players and the looper. @param {Spec[]} list */
const soundsOf = (list) => {
  const ends = new Set(endsOf(list).map(([, end]) => end));
  return list.filter((m) => ends.has(m.id) || KINDS[m.type]?.group === "play").map((m) => m.id);
};

/**
 * The sounds of `setup` its Space module may place (soundsOf), each with whether it is placed (`placed`), and, for one that is
 * not, whether this device holds the change (`ok`, `why`: overOf, the placed sounds first).
 * @param {Setup} setup @param {Record<string, number>} limits
 * @returns {{ id: string, placed: boolean, ok: boolean, why: { limit: string, held: number } | null }[]}
 */
export function placeable(setup, limits) {
  const placed = new Set(setup.modules.filter((m) => m.type === "space").flatMap(inputsOf));
  return soundsOf(setup.modules).map((id) => {
    const why = placed.has(id) ? null : overOf(setup, placeSound(setup, id, true), limits, KINDS.space.limit);
    return { id, placed: placed.has(id), ok: !why, why };
  });
}

/** The setup with the sound of `id` placed by its Space module (`on`), or heard again where it was. @param {Setup} setup @param {string} id @param {boolean} on @returns {Setup} */
export function placeSound(setup, id, on) {
  const list = setup.modules.map((m) => (m.type === "space" ? { ...m, in: [...inputsOf(m).filter((i) => i !== id), ...(on ? [id] : [])] } : m));
  return { ...setup, modules: /** @type {Spec[]} */ (arrange(list)) };
}

/**
 * Whether the engine holds the change from desk `from` to desk `to`: null, or the first limit it would pass (`first`
 * looked at before the others) and how many of it this device holds. It counts the blocks held at once on the way
 * (sound.js, blocksAtPeak), which are never fewer than those of `to` (overLimit).
 * @param {Setup} from @param {Setup} to @param {Record<string, number>} limits @param {string} [first]
 * @returns {{ limit: string, held: number, need: number } | null}
 */
const overOf = (from, to, limits, first) => overLimit(blocksAtPeak(from, to), limits, first);

/**
 * The first of the settings table's limits that `need` (engine blocks by kind, sound.js) goes past, `first` looked at
 * before the others, with how many this device holds and how many are needed; null where everything fits. The Add list,
 * the Remove keys, a saved desk and the level choice all count with it.
 * @param {Record<string, number>} need @param {Record<string, number>} limits @param {string} [first]
 * @returns {{ limit: string, held: number, need: number } | null}
 */
export function overLimit(need, limits, first) {
  const over = [first, ...Object.keys(need)].find((key) => key && (need[key] ?? 0) > (limits[key] ?? 0));
  return over ? { limit: over, held: limits[over] ?? 0, need: need[over] ?? 0 } : null;
}

/**
 * The levels of `levels` (setups.js) this device holds, counted as the Add list counts (overLimit, decks first), and the
 * words for those it does not ("Level 7 needs 4 decks, and this device holds 2 at most."): the level choice offers only
 * the first, and the page says the second.
 * @param {Setup[]} levels @param {Record<string, number>} limits
 * @returns {{ held: number[], words: string }}
 */
export function levelsHeld(levels, limits) {
  const held = [];
  const left = [];
  for (const setup of levels) {
    const over = overLimit(blocksNeeded(setup), limits, "decks");
    const level = /** @type {number} */ (setup.level);
    const words = over && limitWords(over);
    if (!over) held.push(level);
    else left.push(words ? t("level.needs", { level, ...words }) : t("level.needs.engine", { level }));
  }
  return { held, words: joined(left, "kit.sentences.stopped") };
}

/**
 * What the Add list offers on `setup`: each kind a free desk takes, a part of a strip once for each deck that lacks it,
 * with whether this device holds the change it would make (overOf). A kind the desk has one of (the crossfader, the
 * master) is left out while the desk has it. `why` names the settings table's limit that turns an item away and how
 * many it holds: the page says it in words, before the engine would refuse. An outside input takes a deck's letter: with
 * all four in use it is turned away by "letters" (a fifth deck is no item: a desk has four), and a kind that needs what this
 * browser cannot do (KINDS, `needs`) by "browser".
 * @param {Setup} setup
 * @param {Record<string, number>} limits The engine's limits (device.js, engineLimits).
 * @param {Record<string, any>} [caps] What this browser can do (device.js, capabilities); left out, everything.
 * @returns {Item[]}
 */
export function addable(setup, limits, caps) {
  /** @type {Item[]} */
  const items = [];
  const offer = (/** @type {string} */ type, /** @type {string | undefined} */ deck) => {
    const { needs } = KINDS[type];
    if (needs && caps && !caps[needs]) return void items.push({ type, id: type, n: 1, ok: false, why: { limit: "browser", held: 0 } });
    const next = addModule(setup, type, { deck });
    if (LINES.has(type) && LETTERS.every((l) => headOf(setup.modules, l))) return void items.push({ type, id: type, n: 1, ok: false, why: { limit: "letters", held: LETTERS.length } });
    if (!next || problemsOf(next).length) return; // only an edit that leaves a whole desk is offered
    const made = /** @type {Spec} */ (next.modules.find((m) => !setup.modules.some((s) => s.id === m.id) && m.type === type));
    const { id } = made;
    deck ??= made.deck; // a new deck's letter
    // the kind's own limit first ("This device holds 2 effects units"), then the engine's other blocks
    const why = overOf(setup, next, limits, KINDS[type].limit);
    items.push({ type, id, ...(deck && { deck }), ...(STRIP_KINDS.includes(type) && { head: typeOf(headOf(setup.modules, deck) ?? "") }), n: numberOf(id), ok: !why, why });
  };
  for (const type of Object.keys(KINDS)) {
    if (KINDS[type].group !== "strip") offer(type, undefined);
    else for (const [letter] of endsOf(setup.modules)) offer(type, letter);
  }
  return items;
}

/** The settings table's limits on modules: each one's text, a number of them ("one deck", "2 decks"). @type {Readonly<Record<string, import("./text.js").TextKey>>} */
const LIMIT_KEYS = Object.freeze({ decks: "limit.decks", splits: "limit.eqs", filters: "limit.filters", fx: "limit.fx", pads: "limit.pads", drums: "limit.drums", synths: "limit.synths", loopers: "limit.loopers", instruments: "limit.instruments", inputs: "limit.inputs", talkovers: "limit.mics", spaces: "limit.places" });

/**
 * A limit gone past (overLimit), in words: what is needed and what this device holds ("4 decks", "2 decks"); null for a limit
 * of the engine's own blocks, which are nothing a person knows.
 * @param {{ limit: string, held: number, need?: number }} over
 */
const limitWords = ({ limit, held, need = 0 }) => (Object.hasOwn(LIMIT_KEYS, limit) ? { need: t(LIMIT_KEYS[limit], { n: need }), held: t(LIMIT_KEYS[limit], { n: held }) } : null);

/** Why this device does not hold an edit, in words ("This device holds 2 effects units at most"): the limit it would go past, or the engine's own blocks. @param {{ limit: string, held: number }} over */
export function holdsWords(over) {
  const what = limitWords(over)?.held;
  return what ? t("limit.holds", { what }) : t("limit.engine");
}

/**
 * What the Add list says of an item: its name ("Deck C", "Effects 2", "EQ for deck C"), and for one this device does
 * not hold, why ("This device holds 2 effects units at most"; a limit of the engine's own blocks: its mixer is full; an
 * live input with no letter left: all four are in use; a tab input: this browser cannot).
 * @param {Item} item
 * @param {string} [label] What it is called there: its kind's name, or the words of a key that adds it.
 */
export function itemWords(item, label = kindWords(item.type)) {
  const which = HEADS.has(item.type) ? item.deck : item.n >= 2 ? item.n : "";
  const name = item.deck && !HEADS.has(item.type) ? t(item.head === "line" ? "edit.part.line" : item.head === "tab" ? "edit.part.tab" : "edit.part", { name: label, deck: item.deck }) : which ? t("kit.module.named", { name: label, which }) : label;
  if (!item.why) return { name, why: "" };
  if (item.why.limit === "letters") return { name, why: t("limit.letters") };
  if (item.why.limit === "browser") return { name, why: t("tab.cannot") };
  return { name, why: holdsWords(item.why) };
}

/**
 * Whether a Remove key may take module `id` out of `setup` now: not the master (the desk's one output), and not where
 * the engine could not hold the change (overOf: a desk whose sums grow as the flow closes around the module). `why`
 * as an Add list item's.
 * @param {Setup} setup @param {string} id @param {Record<string, number>} limits
 * @returns {{ ok: boolean, why: { limit: string, held: number } | null }}
 */
export function removable(setup, id, limits) {
  const next = removeModule(setup, id);
  if (!next || problemsOf(next).length) return { ok: false, why: null };
  const why = overOf(setup, next, limits);
  return { ok: !why, why };
}

/**
 * What the page says when the sound engine could not follow a change of the desk (it had no room for it): at Free a
 * module can be removed; a level has no Remove keys (edit mode is the free desk's), so there it is the level again.
 * @param {boolean} free The desk in use is the free desk.
 */
export const unfollowedWords = (free) => t(free ? "app.unfollowed.free" : "app.unfollowed.level");

/**
 * What a Remove key says when its module stays (removable): "Effects stays: the sound engine on this device has no room
 * left for the change (its mixer is full); remove another module first".
 * @param {{ why: { limit: string, held: number } | null }} verdict @param {string} name The module's name.
 */
export const removeWords = ({ why }, name) => t(why ? "edit.stays.full" : "edit.stays.needed", { name });

/**
 * A grip's move: module `id` goes past its neighbour of the same group in the list, one step `by` (-1 or 1), where it
 * neither feeds nor takes from it, so the sound never changes (decks and strips stand by their letter: they do not
 * move). Null where it cannot go.
 * @param {Setup} setup
 * @param {string} id
 * @param {number} by
 * @returns {Setup | null}
 */
export function moveModule(setup, id, by) {
  const list = setup.modules;
  const i = indexOf(list, id);
  const me = list[i];
  const group = me && KINDS[me.type]?.group;
  if (!group || STILL.has(me.type)) return null;
  for (let j = i + Math.sign(by); j >= 0 && j < list.length; j += Math.sign(by)) {
    const other = list[j];
    if (KINDS[other.type]?.group !== group) continue;
    if (inputsOf(other).includes(id) || inputsOf(me).includes(other.id)) return null;
    const next = list.filter((m) => m !== me);
    next.splice(j, 0, me);
    return inFlowOrder({ modules: next }) ? { ...setup, modules: next } : null;
  }
  return null;
}

/** Every module stands after each module it takes sound from (the list is in the order the sound flows). @param {{ modules: Spec[] }} setup */
export function inFlowOrder({ modules }) {
  const seen = new Set();
  for (const m of modules) {
    if (inputsOf(m).some((i) => !seen.has(i))) return false;
    seen.add(m.id);
  }
  return true;
}

/**
 * What makes a desk not whole, in words; none for a whole desk. A whole desk has one master and at most one of each kind
 * a desk has one of; each module takes only sounds that are on the desk, each once, and never its own; a crossfader takes its two sides,
 * and with one on the desk each deck's sound (the end of its strip) is on the side of its letter (A and C left, B and D
 * right); a letter names one source only, a deck or a live input in its place, and the parts of its strip, each of which takes the part before it; every sound
 * but the master's is taken by exactly one module that passes it on (one that only listens, as the looper, the recorder
 * and the visuals do, is not counted), so it reaches the master once: nothing on the desk is silent and nothing is
 * heard twice; the looper takes only players, the recorder and the visuals only the master, the Space only sounds it may place
 * (soundsOf), the controller nothing;
 * and the list can be put in the order of the sound (arrange).
 * @param {{ modules: Spec[] }} setup
 * @returns {string[]}
 */
export function problemsOf({ modules }) {
  const out = [];
  const byId = new Map(modules.map((m) => [m.id, m]));
  const count = (/** @type {string} */ type) => modules.filter((m) => m.type === type).length;
  if (!count("master")) out.push(t("desk.no.master"));
  for (const type of Object.keys(KINDS).filter((k) => KINDS[k].one)) if (count(type) > 1) out.push(t("desk.more.than.one", { module: kindWords(type) }));
  for (const deck of LETTERS) if (headIds(deck).filter((id) => byId.has(id)).length > 1) out.push(t("desk.letter.twice", { deck }));
  /** @type {Map<string, string[]>} */
  const readers = new Map();
  for (const m of modules) {
    const module = moduleWords(m.id);
    const ins = inputsOf(m);
    for (const list of [ins, m.left ?? [], m.right ?? []]) if (new Set(list).size !== list.length) out.push(t("desk.twice", { module }));
    if ([...ins, ...(m.left ?? []), ...(m.right ?? [])].includes(m.id)) out.push(t("desk.own.sound", { module }));
    for (const i of new Set([...ins, ...(m.left ?? []), ...(m.right ?? [])])) if (!byId.has(i)) out.push(t("desk.no.input", { module, input: moduleWords(i) }));
    if (m.left && [...ins].sort().join() !== [...m.left, ...(m.right ?? [])].sort().join()) out.push(t("desk.sides", { module }));
    const strip = STRIP_KINDS.indexOf(m.type);
    if (m.deck !== undefined && !HEADS.has(m.type) && strip < 0) out.push(t("desk.no.part", { module, deck: m.deck }));
    if (strip >= 0) {
      const before = [...headIds(m.deck), ...STRIP_KINDS.slice(0, strip).map((k) => idOf(k, { deck: m.deck }))];
      if (ins.length !== 1 || !before.includes(ins[0])) out.push(t("desk.strip", { module, deck: String(m.deck) }));
    }
    const from = ins.map((i) => byId.get(i)?.type);
    if (m.type === "looper" && !ins.every((i) => byId.get(i) && isPlayer(/** @type {Spec} */ (byId.get(i))))) out.push(t("desk.no.player", { module }));
    if (m.type === "space") {
      if (!ins.every((i) => soundsOf(modules).includes(i))) out.push(t("desk.no.place", { module }));
    } else if (KINDS[m.type]?.group === "watch" && !(listens(m.type) ? from.length === 1 && from[0] === "master" : !from.length)) out.push(t("desk.no.watcher", { module }));
    if ((HEADS.has(m.type) || isPlayer(m)) && ins.length) out.push(t("desk.makes", { module }));
    if (!listens(m.type)) for (const i of ins) readers.set(i, [...(readers.get(i) ?? []), m.id]);
  }
  for (const m of modules) {
    if (m.type === "master" || KINDS[m.type]?.group === "watch") continue;
    const n = readers.get(m.id)?.length ?? 0;
    if (n !== 1) out.push(n ? t("desk.heard.twice", { module: moduleWords(m.id), n }) : t("desk.not.heard", { module: moduleWords(m.id) }));
  }
  const cross = modules.find((m) => m.type === "crossfader");
  if (cross) for (const [letter, end] of endsOf(modules)) if (!(cross[sideOf(letter)] ?? []).includes(end)) out.push(t(sideOf(letter) === "left" ? "desk.cross.left" : "desk.cross.right", { module: moduleWords(/** @type {string} */ (headOf(modules, letter))) }));
  if (!out.length && !arrange(modules)) out.push(t("desk.circle"));
  return out;
}

/**
 * The free desk made from a level's desk: the same modules, the decks in their full form (a free desk's decks have
 * every key), the headphones on for the channels and the master, and the made-up tracks of the demo left out; the
 * players in the order the desk shows them, the drum machines first (each runs across the desk, the others side by
 * side under it). A module of a kind the free desk does not take leaves, its flow closed around it (removeModule).
 * @param {Setup} setup
 * @returns {Setup}
 */
export function freeOf(setup) {
  const players = setup.modules.filter((m) => KINDS[m.type]?.group === "play");
  const shown = [...players.filter((m) => m.type === "drums"), ...players.filter((m) => m.type !== "drums")];
  /** @type {Setup} */
  let free = {
    ...FREE,
    modules: setup.modules
      .map((m) => (KINDS[m.type]?.group === "play" ? shown[players.indexOf(m)] : m))
      .map(({ id, type, deck, in: from, left, right, on, controls }) => ({ id, type, ...(deck && { deck }), ...(from !== undefined && { in: from }), ...(left && { left, right }), ...((type === "channel" || type === "master") && { phones: true }), ...(on !== undefined && { on }), ...(controls && { controls }) })),
  };
  for (const m of setup.modules) if (!Object.hasOwn(KINDS, m.type)) free = removeModule(free, m.id) ?? free;
  return { ...free, modules: /** @type {Spec[]} */ (arrange(free.modules)) };
}

/** The file form of a setup, and the one version of it this app writes and reads (docs/file-formats.md, "The three files"). */
export const FORMAT = "patchdeck.setup";
export const VERSION = 1;
/** What a control's value may be, in a schema (a saved desk's, and an event's messages: link/message.js); which of these one control takes, takesValue says. */
export const CONTROL_VALUE = Object.freeze({ type: ["number", "boolean", "string", "array"], maxLength: 64, maxItems: 16, items: { type: ["number", "boolean", "array"], maxItems: 16, items: { type: "number" } } });
/** A module's id, in a schema. */
export const MODULE_ID = Object.freeze({ type: "string", maxLength: 24, pattern: "^[a-z]+(:[A-Z0-9]+)?$" });
const LIST = { type: "array", maxItems: 16, items: { type: "string", pattern: "^[a-z]+(:[A-Z0-9]+)?$" } };
/** The highest level of setups.js: a saved level's desk names its level. */
const TOP_LEVEL = Math.max(...LEVELS.map((s) => /** @type {number} */ (s.level)));

/**
 * The JSON Schema of a saved setup (draft 2020-12): written to schema/setup.schema.json by scripts/schema.mjs. What
 * it cannot say (one master, ids once, inputs that are on the desk, the order of the sound, what a device holds)
 * fromSaved checks.
 */
export const SETUP_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/chethandvg/patchdeck/schema/setup.schema.json",
  title: "A Patchdeck setup",
  description:
    "A desk: its modules in the order the sound flows, what each takes its sound from, whether it is on (only false is written), and each control whose value differs from its kind's default (a control left out has that default). Where each module stands follows from its kind, so a setup holds no layout. A level's desk names its level. Version 1 is the form Patchdeck 1.0 keeps: a later version reads every version-1 file as this one does, keeps the meaning of every field and each kind's default for anything left out, adds fields only as optional ones under a new version number, and still reads a kind or a control under the name it has here.",
  type: "object",
  required: ["format", "version", "name", "modules"],
  additionalProperties: false,
  properties: {
    format: { const: FORMAT },
    version: { const: VERSION },
    name: { type: "string", minLength: 1, maxLength: 80 },
    level: { type: "integer", minimum: 1, maximum: TOP_LEVEL },
    modules: {
      type: "array",
      minItems: 1,
      maxItems: 48,
      items: {
        type: "object",
        required: ["id", "type"],
        additionalProperties: false,
        properties: {
          id: MODULE_ID,
          type: { type: "string", maxLength: 24, pattern: "^[a-z]+$" },
          deck: { enum: LETTERS },
          form: { enum: [1, 4, 5] },
          in: LIST,
          left: LIST,
          right: LIST,
          phones: { type: "boolean" },
          on: { type: "boolean" },
          controls: {
            type: "object",
            additionalProperties: CONTROL_VALUE,
          },
        },
        allOf: [
          { if: { properties: { type: { enum: [...HEADS, ...STRIP_KINDS] } } }, then: { required: ["deck"] } },
          { if: { properties: { type: { const: "crossfader" } } }, then: { required: ["left", "right"] } },
        ],
      },
    },
  },
});

/** The steps of a share (0 to 1) in a file: 100 000, finer than a 14-bit controller's 16 384. All of a number's digits would say nothing anybody hears, and a link and a QR code hold more without them. */
const STEPS = 1e5;
/** A control's value as a file holds it: a number to the nearest of STEPS (a drum row's whole number stays as it is), a list each item so, all else a copy. @param {unknown} v @returns {unknown} */
const written = (v) => (typeof v === "number" ? Math.round(v * STEPS) / STEPS : Array.isArray(v) ? v.map(written) : structuredClone(v));

/**
 * A rig's desk as a file: { format, version, name, level?, modules: [{ id, type, deck?, form?, in?, left?, right?, phones?,
 * on?, controls? }] }. Only what differs from a new module of its kind is written: `on` only when it is off, and only the
 * controls whose value is not the kind's default (so a file stays small, and a link and a QR code hold more), a share to
 * five digits (written). The master's
 * headphone route and output, and what the desk is heard on (the Space's choice), stay with the device (the page keeps them), not the desk; a live input's device and whether it is
 * open are no control at all, so a desk that is loaded never opens one. `level`: the level whose desk it is.
 * @param {import("./rig.js").Rig} rig
 * @param {{ name?: string, level?: number }} [about]
 */
export function toSaved(rig, { name, level } = {}) {
  return {
    format: FORMAT,
    version: VERSION,
    name: [...(name || rig.name || FREE.name)].slice(0, 80).join(""),
    ...(level && { level }),
    modules: /** @type {Spec[]} */ (arrange([...rig.modules.values()].map((m) => m.spec))).map((spec) => {
      const m = /** @type {import("./rig.js").Module} */ (rig.get(spec.id));
      const { id, type, deck, form, left, right, phones } = m.spec;
      // (a sound the Space no longer places has left its place in the rig, for when it is placed again: it is no part of the desk)
      const controls = Object.fromEntries(Object.entries(controlsOf(m.spec)).filter(([k]) => !DEVICE_CONTROLS.has(k)).map(([k, d]) => [k, written(m.controls[k]), d]).filter(([, v, d]) => !same(v, d)));
      return { id, type, ...(deck && { deck }), ...(form !== undefined && { form }), ...(m.inputs.length && { in: [...m.inputs] }), ...(left && { left: [...left], right: [...(right ?? [])] }), ...(phones && { phones: true }), ...(!m.on && { on: false }), ...(Object.keys(controls).length && { controls }) };
    }),
  };
}

/**
 * What a saved control may hold where it is not a share from 0 to 1, a switch or a list of the shape of its kind's
 * default: one of these choices, compared as text (a choice the page makes is text).
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const CHOICES = Object.freeze({
  curve: ["smooth", "sharp"],
  effect: FX_EFFECTS,
  time: FX_TIMES.map(String),
  wave: WAVE_NAMES,
  mode: ["samples", "cues", "roll"],
  snap: SNAPS.map(String),
  bank: ["0", "1"],
  pattern: DRUM_PATTERNS.map((_, i) => String(i)),
  octave: Array.from({ length: 2 * OCTAVES + 1 }, (_, i) => String(i - OCTAVES)),
  bars: LOOP_BARS.map(String),
  preset: PRESETS,
  source: ["master", ...LETTERS],
  fall: DIP_FALLS.map(String),
  // the instrument's (0.7)
  sound: SOUND_IDS,
  stay: STAYS,
  root: Array.from({ length: 12 }, (_, i) => String(i)),
  scale: Object.keys(SCALES),
  chord: Array.from({ length: CHORDS }, (_, i) => String(i)),
});
/** The controls whose numbers are a drum row's 16 steps, one bit each, not a share. */
export const MASKS = new Set(["steps", "kept"]);
/** The controls that stay with the device and the moment, not the desk (toSaved leaves them out): the master's route and output, what the desk is heard on (the Space's), and a live input's Talk and Hear, which are off whenever one opens. */
export const DEVICE_CONTROLS = new Set(["route", "sink", "ears", "talk", "hear"]);

/**
 * Whether a control `name` (a saved desk's, or one a guest of an event sets) may hold `value`, beside its kind's default `def`: one of its CHOICES; a switch; a list
 * of the default's length, each item so; a drum row's steps (MASKS); else a share from 0 to 1.
 * @param {string} name @param {unknown} value @param {unknown} def
 * @returns {boolean}
 */
export function takesValue(name, value, def) {
  if (Object.hasOwn(CHOICES, name)) return (typeof value === "string" || typeof value === "number") && CHOICES[name].includes(String(value));
  if (typeof def === "boolean") return typeof value === "boolean";
  if (Array.isArray(def)) return Array.isArray(value) && value.length === def.length && value.every((v, i) => takesValue(name, v, def[i]));
  if (typeof def !== "number" || typeof value !== "number" || !Number.isFinite(value)) return false;
  return MASKS.has(name) ? Number.isInteger(value) && value >= 0 && value <= 0xffff : value >= 0 && value <= 1;
}

/**
 * The module a device that goes past `limit` leaves out first: the newest of the kind that limit holds (the decks from D
 * back, of a numbered kind the highest number), and for a limit of the engine's own blocks the newest player, then the
 * newest effects unit, then the newest deck. Undefined where there is none.
 * @param {Spec[]} modules @param {string} limit
 */
function newestFor(modules, limit) {
  const kinds = Object.keys(KINDS).filter((k) => KINDS[k].limit === limit); // (an outside input and a tab input share one)
  const age = (/** @type {Spec} */ m) => (HEADS.has(m.type) ? LETTERS.indexOf(/** @type {string} */ (m.deck)) : numberOf(m.id));
  const newest = (/** @type {(m: Spec) => boolean} */ which) => modules.filter(which).reduce((/** @type {Spec | undefined} */ a, m) => (!a || age(m) >= age(a) ? m : a), undefined);
  if (kinds.length) return newest((m) => kinds.includes(m.type))?.id;
  return (newest((m) => KINDS[m.type]?.group === "play") ?? newest((m) => m.type === "fx") ?? newest((m) => m.type === "deck"))?.id;
}

/**
 * A saved desk, checked: against SETUP_SCHEMA, then what a schema cannot say: each id once (refused at once, before its flow is
 * walked) and the one its kind and deck give (idOf: so one letter is one deck), a part of a strip whose deck is on the desk,
 * every control one its kind has with a value it can take (takesValue), and that the desk is whole (problemsOf: one master, inputs
 * on the desk, each sound taken once and none by itself, the order of the sound). Every walk of the flow ends on any desk a
 * file may hold (endOf, removeModule: a sound that reaches itself ends it). Every control the file leaves out takes its kind's default, and a module the file does not say
 * is off is on, so the desk loads the same over any desk (Rig.load with `take`). What this app cannot run is left out, newest
 * first, the flow closed around it (removeModule), each with why in words (`dropped`): a kind this version does not know,
 * then whatever goes past the limits of this device (`limits`, device.js's engineLimits; overLimit, decks first). The rest
 * must still be whole: a desk with a gap is refused, never loaded. Gives the setup (the free desk's, its level 0; `level` is
 * the level the file names), or the problems in words.
 * @param {unknown} value
 * @param {Record<string, number>} limits
 * @returns {{ setup: Setup, dropped: Dropped[], level?: number } | { error: string }}
 */
export function fromSaved(value, limits) {
  const say = (/** @type {string[]} */ problems) => ({ error: t("desk.cannot", { why: joined([...new Set(problems)].slice(0, 3), "kit.problems") }) });
  const problems = check(SETUP_SCHEMA, value);
  if (problems.length) return say(problems);
  const { name, level, modules } = /** @type {{ name: string, level?: number, modules: Spec[] }} */ (value);
  // one id names one module: a desk that names one twice is refused before anything walks its flow
  const twice = modules.find((m, i) => modules.findIndex((x) => x.id === m.id) !== i);
  if (twice) return say([t("desk.same.name", { module: moduleWords(twice.id) })]);
  const bad = [];
  /** @type {Dropped[]} */
  const dropped = [];
  for (const m of modules) {
    if (!Object.hasOwn(KINDS, m.type)) {
      dropped.push({ id: m.id, why: t("share.dropped.unknown", { kind: kindWords(m.type) }) });
      continue;
    }
    if (numberOf(m.id) < 1 || m.id !== idOf(m.type, { deck: m.deck, n: numberOf(m.id) })) bad.push(t("desk.name", { id: m.id, module: m.deck ? t("kit.module.named", { name: kindWords(m.type), which: m.deck }) : kindWords(m.type) }));
    else if (STRIP_KINDS.includes(m.type) && !headOf(modules, m.deck)) bad.push(t("desk.strip.no.deck", { module: moduleWords(m.id), deck: String(m.deck) }));
    const defaults = controlsOf(m);
    for (const [control, v] of Object.entries(m.controls ?? {})) {
      if (!Object.hasOwn(defaults, control) || DEVICE_CONTROLS.has(control)) bad.push(t("desk.unknown.control", { module: moduleWords(m.id), control: controlWords(m.type, control) }));
      else if (!takesValue(control, v, defaults[control])) bad.push(t("desk.bad.value", { module: moduleWords(m.id), control: controlWords(m.type, control) }));
    }
  }
  // every control the file leaves out takes its kind's default (the device's own controls stay the device's), and every module
  // it does not switch off is on
  const filled = modules.map((m) => {
    const defaults = Object.entries(controlsOf(m)).filter(([k]) => !DEVICE_CONTROLS.has(k));
    return { ...m, on: m.on ?? true, controls: { ...structuredClone(Object.fromEntries(defaults)), ...structuredClone(m.controls ?? {}) } };
  });
  if (bad.length) return say([...bad, ...problemsOf({ modules: filled })]);
  /** @type {Setup} */
  let setup = { ...FREE, name, modules: arrange(filled) ?? filled };
  /** The setup without `id` (the flow closed around it), or null where the rest cannot be put in the order of the sound. @param {string} id */
  const without = (id) => {
    const next = removeModule(setup, id);
    return next?.modules ? next : null;
  };
  for (const { id } of [...dropped]) {
    const next = without(id);
    if (!next) return say(problemsOf(setup).length ? problemsOf(setup) : [t("desk.circle")]);
    setup = next;
  }
  bad.push(...problemsOf(setup));
  if (bad.length) return say(bad);
  // what goes past this device's limits leaves, newest first, until the rest fits
  for (let over = overLimit(blocksNeeded(setup), limits, "decks"); over; over = overLimit(blocksNeeded(setup), limits, "decks")) {
    const words = limitWords(over);
    const why = holdsWords(over);
    if (over.limit === KINDS.space.limit) {
      // a sound past those this device places stays on the desk, heard where it was: the last one first
      const last = /** @type {string} */ (setup.modules.filter((m) => m.type === "space").flatMap(inputsOf).at(-1));
      dropped.push({ id: last, why, what: t("space.place.of", { sound: moduleWords(last) }) });
      setup = placeSound(setup, last, false);
      continue;
    }
    const id = newestFor(setup.modules, over.limit);
    const next = id ? without(id) : null;
    if (!next) return say([words ? t("desk.needs", words) : t("desk.needs.engine")]);
    for (const m of setup.modules) if (!next.modules.some((x) => x.id === m.id)) dropped.push({ id: m.id, why });
    setup = next;
  }
  // a rest with a gap in it is refused: a broken desk is worse than none
  const gaps = problemsOf(setup);
  if (gaps.length) return { error: t("share.rest.broken", { why: joined(gaps.slice(0, 3), "kit.problems") }) };
  return { setup, dropped, ...(level && { level }) };
}

/** A module's place on a desk, all but its power and controls: two desks with the same places are the same desk. @param {Spec} m */
const placeOf = (m) => JSON.stringify([m.type, m.deck ?? null, m.form ?? null, [...inputsOf(m)].sort(), m.left ?? null, m.right ?? null, !!m.phones]);

/**
 * The level a read desk (fromSaved) opens at: the level it names, where this device holds that level (`held`, levelsHeld) and
 * the desk has exactly that level's modules in their places; else 0, Free, where it becomes the person's own desk.
 * @param {{ use: Setup, level?: number }} read @param {number[]} held
 */
export function openingLevel({ use, level }, held) {
  if (!level || !held.includes(level)) return 0;
  const want = new Map(setupOf(level).modules.map((m) => [m.id, placeOf(m)]));
  return use.modules.length === want.size && use.modules.every((m) => want.get(m.id) === placeOf(m)) ? level : 0;
}
