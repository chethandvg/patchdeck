// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the things on a desk are called: a module's id, as the rig, a saved desk and a mapping write it, and the names a
// person reads for a kind, a module and a control, also where the module is not on the desk and no element can say it (a
// mapping's row "not on this desk", a desk that does not load). So no code name ("ch:A", "cueMix") is shown as a word. An id
// or a name this version does not know came from a file: it is shown as it stands there, in quotation marks.
//   idOf, typeOf     a module's id from its kind, deck or number, and the kind back from the id ("" for no id of this version)
//   kindWords        "Effects"                                moduleWords   "Effects 2", "Channel A", "Crossfader"
//   controlWords     "Tempo", "Cut Low", "Cue point 3": by the control's name in the rig or on its element (a mapping's `part`)
// tests/browser/words.mjs holds the controls' names against what the elements say.

import { DRUM_ROWS, DRUM_STEPS } from "./kinds.js";
import { HEADS, LOOP_BEATS, STRIP_KINDS } from "./rig.js";
import { list, t, words } from "./text.js";
import { sayBeats } from "./units.js";

/** Each kind's name. */
const KIND_NAMES = words({
  deck: "deck.name",
  eq: "eq.name",
  filter: "filter.name",
  channel: "channel.name",
  crossfader: "cross.name",
  fx: "fx.name",
  master: "master.name",
  pads: "pads.name",
  drums: "drums.name",
  synth: "synth.name",
  looper: "looper.name",
  recorder: "recorder.name",
  visuals: "visuals.name",
  controller: "control.name",
  mic: "mic.name",
  line: "line.name",
  tab: "tab.name",
  instrument: "instrument.name",
  space: "space.name",
  event: "event.name",
});

/** The kinds whose ids begin with another word than the kind's name. @type {Readonly<Record<string, string>>} */
const STEMS = Object.freeze({ channel: "ch", crossfader: "cross" });
/** The kinds told by their strip's letter ("deck:C", "line:C", "eq:C", "ch:C"). */
const BY_DECK = new Set([...HEADS, ...STRIP_KINDS]);

/**
 * A module's id: a deck (or a live input in its place) and its strip by their letter ("deck:C", "line:C", "tab:C", "ch:C"); the crossfader "cross"; effects units by
 * number ("fx:1", "fx:2"); a player by its kind, the second and later with a number ("drums", "drums:2").
 * @param {string} type
 * @param {{ deck?: string, n?: number }} [of]
 */
export function idOf(type, { deck, n = 1 } = {}) {
  const stem = STEMS[type] ?? type;
  return BY_DECK.has(type) ? `${stem}:${deck}` : n === 1 && type !== "fx" ? stem : `${stem}:${n}`;
}

/** The kind of the module with this id, "" when no module of this version has such an id. @param {string} id */
export function typeOf(id) {
  const [stem, which] = id.split(":");
  const type = Object.keys(KIND_NAMES).find((k) => (STEMS[k] ?? k) === stem) ?? "";
  return type && which !== "" && idOf(type, BY_DECK.has(type) ? { deck: which } : { n: Number(which ?? 1) }) === id ? type : "";
}

/** A name as it stands in a file. @param {string} name */
const asWritten = (name) => t("app.quoted", { text: name });

/** A kind's name: "Effects". @param {string} type */
export const kindWords = (type) => (Object.hasOwn(KIND_NAMES, type) ? KIND_NAMES[/** @type {keyof typeof KIND_NAMES} */ (type)] : asWritten(type));

/** A module's name by its id, as the module's own head says it: "Effects 2", "Channel A", "Crossfader". @param {string} id */
export function moduleWords(id) {
  const type = typeOf(id);
  if (!type) return asWritten(id);
  const which = id.split(":")[1] ?? "1";
  return which === "1" ? kindWords(type) : t("kit.module.named", { name: kindWords(type), which: BY_DECK.has(type) ? which : Number(which) });
}

const cut = (/** @type {import("./text.js").TextKey} */ band) => t("eq.cut.band", { band: t(band) });
const SOUNDS = DRUM_ROWS.map((r) => r.name);

/**
 * Each kind's controls, by their names in the rig (a saved desk's) and on the element (a mapping's `part`), as the element
 * calls them (its spoken name, where it has one besides its label).
 */
const CONTROLS = /** @type {Readonly<Record<string, Record<string, string>>>} */ ({
  deck: {
    ...words({ tempo: "deck.tempo", slower: "deck.nudge.slower", faster: "deck.nudge.faster", play: "deck.play", cue: "deck.cue", sync: "deck.sync", keep: "deck.keep", match: "match.how", unload: "deck.unload", reading: "deck.reading.choice" }),
    ...words({ cues: "deck.cues", clear: "deck.cues.clear.how", in: "deck.loop.in.how", out: "deck.loop.out.how", half: "deck.loop.half", double: "deck.loop.double", loop: "deck.loop.on" }),
    ...Object.fromEntries(LOOP_BEATS.map((n, i) => [`len${i}`, t("deck.loop.beats", { length: sayBeats(n) })])),
  },
  eq: { ...words({ low: "eq.low", mid: "eq.mid", high: "eq.high" }), ...Object.fromEntries([["cutLow", "cut-low", cut("eq.low")], ["cutMid", "cut-mid", cut("eq.mid")], ["cutHigh", "cut-high", cut("eq.high")]].flatMap(([a, b, said]) => [[a, said], [b, said]])) },
  filter: words({ filter: "filter.name", edge: "filter.edge" }),
  channel: words({ gain: "channel.gain", level: "channel.level", cue: "channel.cue" }),
  crossfader: words({ value: "cross.value", curve: "cross.curve" }),
  fx: words({ effect: "fx.effect", amount: "fx.amount", time: "fx.time", engaged: "fx.on.how" }),
  master: words({ level: "master.level", limit: "master.limiter", phones: "master.phones", cueMix: "master.blend", route: "master.route", sink: "master.sink", find: "master.find.how", open: "speaker.delay.how" }),
  pads: words({ level: "pads.level", bank: "pads.bank", mode: "pads.mode", snap: "pads.snap", pads: "pads.name", own: "pads.own", take: "pads.take", hear: "pads.take.hear", keep: "pads.take.keep", drop: "pads.take.drop" }),
  drums: {
    ...words({ level: "drums.level", play: "drums.play", swing: "drums.swing", pattern: "drums.pattern", fill: "drums.fill" }),
    ...Object.fromEntries(SOUNDS.map((sound, i) => [`mute-${i}`, t("drums.mute", { sound })])),
    ...Object.fromEntries(["steps", "kept"].map((name) => [name, t("drums.steps", { sounds: list(SOUNDS) })])), // `kept`: the steps of every pattern
    mutes: t("drums.mute", { sound: list(SOUNDS) }),
  },
  synth: words({ level: "synth.level", wave: "synth.wave", cutoff: "synth.cutoff", edge: "synth.edge", attack: "synth.attack", decay: "synth.decay", sustain: "synth.sustain", release: "synth.release", octave: "synth.octave", down: "synth.octave.down", up: "synth.octave.up", keys: "synth.keys", hands: "keys.computer.how", midi: "keys.midi.how" }),
  looper: words({ level: "looper.level", bars: "looper.length", playing: "looper.play", play: "looper.play", record: "looper.record", overdub: "looper.overdub", undo: "looper.undo", clear: "looper.clear" }),
  recorder: words({ record: "recorder.record.how", marker: "recorder.marker.how", format: "recorder.format" }),
  instrument: {
    ...words({ sound: "instrument.sound", level: "instrument.level", snap: "instrument.snap", stay: "instrument.stay", root: "instrument.root", scale: "instrument.scale", chord: "instrument.chord", again: "instrument.again" }),
    ...words({ octave: "instrument.octave", down: "instrument.octave.down", up: "instrument.octave.up", keys: "instrument.keys", hands: "keys.computer.how", midi: "keys.midi.how" }),
  },
  visuals: words({ preset: "visuals.picture", strength: "visuals.strength", source: "visuals.source", full: "visuals.full.how", second: "visuals.second.how" }),
  mic: words({ open: "mic.open.how", device: "input.device", level: "input.level", talk: "mic.talk", hold: "mic.hold", depth: "mic.depth", fall: "mic.fall" }),
  line: words({ open: "line.open.how", device: "input.device", level: "input.level", hear: "line.hear" }),
  tab: words({ open: "tab.open.how", level: "input.level", hear: "line.hear" }),
  space: words({ sounds: "space.sounds", sound: "space.sound", side: "space.side", distance: "space.distance", height: "space.height", move: "space.move", beats: "space.beats", size: "space.size", ears: "space.ears", turn: "space.turn" }),
  event: words({ start: "event.start", codes: "event.start.codes" }),
});

/** The name of a control that holds a sound's place in the Space module ("atA", "atPads2": space.js, placeName), or undefined. @param {string} name */
function placeWords(name) {
  const [, letter, stem = "", n] = /^at(?:([A-Z])|([A-Z][a-z]+)(\d*))$/.exec(name) ?? [];
  const id = `${stem.toLowerCase()}${n ? `:${n}` : ""}`;
  return letter || typeOf(id) ? t("space.place.of", { sound: letter ?? moduleWords(id) }) : undefined;
}

/** A grid's cells by the grid's name: the name of cell `i`, or undefined past the grid (a mapping may name a cell up to 127). @type {Readonly<Record<string, (i: number) => string | undefined>>} */
const CELLS = Object.freeze({
  cues: (i) => t("deck.cues.point", { number: i + 1 }),
  pads: (i) => t("pads.pad", { number: i + 1 }),
  steps: (i) => (i < SOUNDS.length * DRUM_STEPS ? t("drums.step", { sound: SOUNDS[Math.floor(i / DRUM_STEPS)], number: (i % DRUM_STEPS) + 1 }) : undefined),
  keys: (i) => t("synth.key", { number: i + 1 }),
});

/**
 * A control's name: "Tempo", "Cut Low"; with `cell`, that cell of a grid: "Cue point 3". `power` and `jog` are a mapping's
 * names for a module's switch and a deck's place.
 * @param {string} type The module's kind.
 * @param {string} name
 * @param {number} [cell]
 */
export function controlWords(type, name, cell) {
  if (name === "power") return t("control.power");
  if (name === "jog") return t("control.jog");
  const of = CONTROLS[type] ?? {};
  if (!Object.hasOwn(of, name)) return (type === "space" && placeWords(name)) || asWritten(name);
  if (cell === undefined) return of[name];
  return (Object.hasOwn(CELLS, name) ? CELLS[name](cell) : undefined) ?? t("kit.module.named", { name: of[name], which: cell + 1 });
}
