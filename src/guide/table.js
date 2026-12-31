// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide for the person who plays, all in this one table; its words are in src/text/guide/en.json.
//
// HOW TO ADD TO IT: a new kind of module of the free desk gets a row in MODULES: its name (a key of the app's table), the
// sentence its Learn key shows (the app's too, so nothing is said twice), and one or two texts of the guide's own table. Then
// `node scripts/text.mjs --write` puts the words into guide.html. tests/unit/guide-page.test.mjs fails while a kind has no row.
//   ["p", key, ...]          paragraphs            ["list", key, ...]  a list        ["steps", key, ...]  steps to follow
//   ["picture", name, key]   a picture the page draws with the app's own modules (pictures.js, PICTURES), and what it shows
//   ["legend", key]          the colour code
//   ["levels"]               the levels, from setups.js
//   ["keys", [key, does]...] the computer's keys   ["do", [problem, answer]...]  what fails, and what to do
//   ["can", [what, without, capability]...]  what a browser can do; `capability` is a name of device.js, capabilities()
//   ["link", key, address]   a way out of the page
//   ["sub", key, ...parts]   a heading of its own inside a chapter

import { SETTINGS as SOUND } from "@chethandvg/web-audio-kit/device.js";
import { LOOP_LAYERS } from "@chethandvg/web-audio-kit/table.js";
import { DRUM_PATTERNS, PADS } from "../kinds.js";
import { CUE_POINTS, rateOf } from "../rig.js";

/** @typedef {import("./text.js").GuideKey} Key @typedef {readonly [string, ...any[]]} Part */

/** What the texts fill in: numbers, each from the one place that holds it, and the deck of the first steps. @type {Readonly<Record<string, number | string>>} */
export const VALUES = Object.freeze({
  decks: SOUND.standard.decks,
  minutes: SOUND.standard.trackMinutes,
  smallDecks: SOUND.small.decks,
  smallMinutes: SOUND.small.trackMinutes,
  memory: SOUND.small.memoryGB,
  late: SOUND.standard.cueLateMs,
  tempo: Math.round((rateOf(1) - 1) * 100),
  cues: CUE_POINTS,
  pads: PADS,
  patterns: DRUM_PATTERNS.length,
  layers: LOOP_LAYERS,
  deck: "A",
});

/** Each module, in the order the sound flows: its kind (free.js), its name, its Learn sentence, the guide's own texts, and where its picture stands (the module itself, pictures.js). @type {readonly { kind: string, name: Key, says?: Key, more: readonly Key[], picture?: "beside" | "wide" }[]} */
export const MODULES = Object.freeze([
  { kind: "library", name: "tracks.name", more: ["guide.library.1", "guide.library.2", "guide.library.3", "guide.library.4"] },
  { kind: "deck", name: "deck.name", says: "deck.caption", more: ["guide.deck.1", "guide.deck.2", "guide.deck.3", "guide.deck.4", "guide.deck.5"], picture: "wide" },
  { kind: "eq", name: "eq.name", says: "eq.caption", more: ["guide.eq.1"], picture: "beside" },
  { kind: "filter", name: "filter.name", says: "filter.caption", more: ["guide.filter.1"], picture: "beside" },
  { kind: "channel", name: "channel.name", says: "channel.caption", more: [], picture: "beside" },
  { kind: "crossfader", name: "cross.name", says: "cross.caption", more: ["guide.crossfader.1"], picture: "beside" },
  { kind: "fx", name: "fx.name", says: "fx.caption", more: ["guide.fx.1"], picture: "beside" },
  { kind: "master", name: "master.name", says: "master.caption", more: ["guide.master.1"], picture: "beside" },
  { kind: "pads", name: "pads.name", says: "pads.caption", more: ["guide.pads.1", "guide.pads.2"], picture: "wide" },
  { kind: "drums", name: "drums.name", says: "drums.caption", more: ["guide.drums.1"], picture: "wide" },
  { kind: "synth", name: "synth.name", says: "synth.caption", more: ["guide.synth.1"], picture: "wide" },
  { kind: "looper", name: "looper.name", says: "looper.caption", more: ["guide.looper.1"], picture: "beside" },
  { kind: "recorder", name: "recorder.name", says: "recorder.caption", more: ["guide.recorder.1"] },
  { kind: "visuals", name: "visuals.name", says: "visuals.caption", more: ["guide.visuals.1"], picture: "beside" },
  { kind: "controller", name: "control.name", says: "control.caption.nomidi", more: ["guide.controller.1"] },
  { kind: "mic", name: "mic.name", says: "mic.caption", more: ["guide.mic.1"] },
  { kind: "line", name: "line.name", says: "line.caption", more: ["guide.line.1"] },
  { kind: "tab", name: "tab.name", says: "tab.caption", more: ["guide.tab.1", "guide.tab.2"] },
  { kind: "instrument", name: "instrument.name", says: "instrument.caption", more: ["guide.instrument.1"] },
  { kind: "space", name: "space.name", says: "space.caption", more: ["guide.space.1"], picture: "wide" },
  { kind: "event", name: "event.name", says: "event.caption", more: ["guide.event.1"] },
]);

/** The pictures (pictures.js draws them), each with the modules it shows: on the desk of a level, or on the full rig with a Space. @type {Readonly<Record<string, { show: string[], level?: number }>>} */
export const PICTURES = Object.freeze({
  first: { level: 1, show: ["deck:A"] },
  deck: { show: ["deck:A"] },
  eq: { show: ["eq:A"] },
  filter: { show: ["filter:A"] },
  channel: { show: ["ch:A"] },
  crossfader: { show: ["cross"] },
  fx: { show: ["fx:1"] },
  master: { show: ["master"] },
  pads: { show: ["pads"] },
  drums: { show: ["drums"] },
  synth: { show: ["synth"] },
  looper: { show: ["looper"] },
  visuals: { show: ["visuals"] },
  space: { show: ["space"] },
});

/** The guide's chapters, in the order they stand on the page. @type {readonly { id: string, title: Key, parts: readonly Part[] }[]} */
export const GUIDE = Object.freeze([
  { id: "start", title: "guide.start", parts: [
    ["steps", "guide.start.1", "guide.start.2", "guide.start.3", "guide.start.4", "guide.start.5"],
    ["p", "guide.start.nosong"],
    ["picture", "first", "guide.start.picture"],
  ] },
  { id: "look", title: "guide.look", parts: [
    ["legend", "guide.look.legend"],
    ["list", "guide.look.colour", "guide.look.strength", "guide.look.lines", "guide.look.words"],
    ["p", "guide.look.learn"],
  ] },
  { id: "levels", title: "guide.levels", parts: [["p", "guide.levels.about"], ["levels"], ["p", "guide.levels.free", "guide.levels.small"]] },
  { id: "modules", title: "guide.modules", parts: [["p", "guide.modules.about"], ["modules"]] },
  { id: "also", title: "guide.also", parts: [["list", "guide.also.share", "guide.also.turn", "guide.also.settings", "guide.also.colour", "guide.also.visitors", "guide.also.loudest", "guide.also.update"]] },
  { id: "hands", title: "guide.hands", parts: [
    ["list", "guide.hands.1", "guide.hands.2", "guide.hands.3"],
    ["p", "guide.hands.4"],
    ["keys",
      ["guide.keys.tab", "guide.keys.tab.does"], ["guide.keys.arrows", "guide.keys.arrows.does"], ["guide.keys.fine", "guide.keys.fine.does"],
      ["guide.keys.page", "guide.keys.page.does"], ["guide.keys.ends", "guide.keys.ends.does"], ["guide.keys.delete", "guide.keys.delete.does"],
      ["guide.keys.press", "guide.keys.press.does"], ["guide.keys.escape", "guide.keys.escape.does"],
      ["guide.keys.low", "guide.keys.low.does"], ["guide.keys.high", "guide.keys.high.does"]],
  ] },
  { id: "together", title: "guide.together", parts: [
    ["p", "guide.together.about"],
    ["sub", "guide.together.host", ["steps", "guide.together.host.1", "guide.together.host.2", "guide.together.host.3", "guide.together.host.4", "guide.together.host.5"]],
    ["sub", "guide.together.guest", ["steps", "guide.together.guest.1", "guide.together.guest.2", "guide.together.guest.3"]],
    ["p", "guide.together.offline", "guide.together.speakers", "guide.together.blocked", "guide.together.untried"],
  ] },
  { id: "late", title: "guide.late", parts: [
    ["p", "guide.late.about"],
    ["list", "guide.late.cable", "guide.late.bluetooth", "guide.late.lights", "guide.late.snap", "guide.late.guest", "guide.late.mix"],
    ["p", "guide.late.set"],
  ] },
  { id: "devices", title: "guide.devices", parts: [
    ["p", "guide.devices.about"],
    ["can",
      ["guide.devices.sound", "guide.devices.sound.without", "audioWorklet"], ["guide.devices.keep", "guide.devices.keep.without", "keepCopies"],
      ["guide.devices.offline", "guide.devices.offline.without", "serviceWorker"], ["guide.devices.folder", "guide.devices.folder.without", "folderPicker"],
      ["guide.devices.midi", "guide.devices.midi.without", "midi"], ["guide.devices.sink", "guide.devices.sink.without", "chooseOutput"],
      ["guide.devices.camera", "guide.devices.camera.without", "camera"], ["guide.devices.tab", "guide.devices.tab.without", "tabSound"], ["guide.devices.link", "guide.devices.link.without", "peers"],
      ["guide.devices.awake", "guide.devices.awake.without", "wakeLock"], ["guide.devices.lock", "guide.devices.lock.without", "orientationLock"]],
    ["p", "guide.devices.size", "guide.devices.tried"],
  ] },
  { id: "private", title: "guide.private", parts: [
    ["p", "guide.private.files", "guide.private.kept", "guide.private.site", "guide.private.inputs", "guide.private.link", "guide.private.event"],
    ["list", "guide.private.mix", "link.learns.host", "link.learns.relays", "link.learns.stun", "event.learns.codes"],
  ] },
  { id: "wrong", title: "guide.wrong", parts: [
    ["do",
      ["guide.wrong.silent", "guide.wrong.silent.do"], ["guide.wrong.stopped", "guide.wrong.stopped.do"], ["guide.wrong.file", "guide.wrong.file.do"],
      ["guide.wrong.again", "guide.wrong.again.do"], ["guide.wrong.crackle", "guide.wrong.crackle.do"], ["guide.wrong.sync", "guide.wrong.sync.do"],
      ["guide.wrong.phones", "guide.wrong.phones.do"], ["guide.wrong.join", "guide.wrong.join.do"], ["guide.wrong.else", "guide.wrong.else.do"]],
    ["link", "guide.wrong.tell", "https://github.com/chethandvg/patchdeck/issues"],
  ] },
  { id: "more", title: "guide.more", parts: [["p", "guide.more.about"], ["link", "guide.more.code", "https://github.com/chethandvg/patchdeck"]] },
]);
