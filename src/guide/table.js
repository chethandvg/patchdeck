// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide for the person who plays, all in this one table; its words are in src/text/guide/en.json.
//
// HOW TO ADD TO IT: a new kind of part gets a row in PARTS: its name (a key of the app's table) and one or two texts of the
// guide's own table. Then `node scripts/text.mjs --write` puts the words into guide.html. tests/unit/guide-page.test.mjs fails while
// a kind has no row.
//   ["p", key, ...]          paragraphs            ["list", key, ...]  a list        ["steps", key, ...]  steps to follow
//   ["picture", name, key]   a picture the page draws with the app's own modules (pictures.js, PICTURES), and what it shows
//   ["legend", key]          the colour code
//   ["parts"]                the parts, from PARTS
//   ["keys", [key, does]...] the computer's keys   ["do", [problem, answer]...]  what fails, and what to do
//   ["can", [what, without, capability]...]  what a browser can do; `capability` is a name of device.js, capabilities()
//   ["link", key, address]   a way out of the page
//   ["sub", key, ...parts]   a heading of its own inside a chapter

import { SETTINGS as SOUND } from "@chethandvg/web-audio-kit/device.js";
import { LOOP_LAYERS } from "@chethandvg/web-audio-kit/table.js";
import { DRUM_PATTERNS, PADS } from "../kinds.js";
import { CUE_POINTS } from "../rig.js";

/** @typedef {import("./text.js").GuideKey} Key @typedef {readonly [string, ...any[]]} Part */

/** What the texts fill in: numbers, each from the one place that holds it. @type {Readonly<Record<string, number | string>>} */
export const VALUES = Object.freeze({
  decks: SOUND.standard.decks,
  minutes: SOUND.standard.trackMinutes,
  smallDecks: SOUND.small.decks,
  smallMinutes: SOUND.small.trackMinutes,
  memory: SOUND.small.memoryGB,
  late: SOUND.standard.cueLateMs,
  cues: CUE_POINTS,
  pads: PADS,
  patterns: DRUM_PATTERNS.length,
  layers: LOOP_LAYERS,
});

/** Each part, in the order of the sheet Your desk: the kinds it is made of (free.js), its name, the guide's texts, and its picture (PICTURES). @type {readonly { kinds: readonly string[], name: Key, more: readonly Key[], picture?: string }[]} */
export const PARTS = Object.freeze([
  { kinds: ["pads"], name: "pads.name", more: ["guide.pads.1", "guide.pads.2"], picture: "pads" },
  { kinds: ["instrument"], name: "instrument.name", more: ["guide.instrument.1", "guide.instrument.2"], picture: "instrument" },
  { kinds: ["drums"], name: "drums.name", more: ["guide.drums.1"], picture: "drums" },
  { kinds: ["synth"], name: "synth.name", more: ["guide.synth.1"] },
  { kinds: ["mic"], name: "mic.name", more: ["guide.mic.1"] },
  { kinds: ["looper"], name: "looper.name", more: ["guide.looper.1"] },
  { kinds: ["fx"], name: "fx.name", more: ["guide.fx.1"] },
  { kinds: ["recorder"], name: "recorder.name", more: ["guide.recorder.1"] },
  { kinds: ["visuals"], name: "visuals.name", more: ["guide.visuals.1"], picture: "visuals" },
  { kinds: ["space"], name: "space.name", more: ["guide.space.1"] },
  { kinds: ["controller"], name: "control.name", more: ["guide.controller.1"] },
  { kinds: ["line", "tab"], name: "guide.inputs", more: ["guide.inputs.1", "guide.inputs.2"] },
]);
/** The kinds the chapter about the songs speaks of. */
export const SONG_KINDS = Object.freeze(["deck", "eq", "filter", "channel", "crossfader", "master"]);

/** The pictures (pictures.js draws them): the part each shows, as on a phone. @type {Readonly<Record<string, string>>} */
export const PICTURES = Object.freeze({ songs: "songs", pads: "pads", instrument: "instrument", drums: "drums", visuals: "visuals" });

/** The guide's chapters, in the order they stand on the page. @type {readonly { id: string, title: Key, parts: readonly Part[] }[]} */
export const GUIDE = Object.freeze([
  { id: "start", title: "guide.start", parts: [
    ["steps", "guide.start.1", "guide.start.2", "guide.start.3", "guide.start.4"],
    ["p", "guide.start.own"],
  ] },
  { id: "songs", title: "guide.songs", parts: [
    ["picture", "songs", "guide.songs.picture"],
    ["list", "guide.songs.play", "guide.songs.slide", "guide.songs.blend", "guide.songs.bass", "guide.songs.echo", "guide.songs.pick"],
    ["p", "guide.songs.more"],
    ["list", "guide.songs.sound", "guide.songs.speed", "guide.songs.repeat", "guide.songs.marks"],
    ["p", "guide.songs.four", "guide.songs.volume"],
  ] },
  { id: "together", title: "together.name", parts: [
    ["p", "guide.together.about"],
    ["sub", "guide.together.host", ["steps", "guide.together.host.1", "guide.together.host.2", "guide.together.host.3"]],
    ["sub", "guide.together.guest", ["steps", "guide.together.guest.1", "guide.together.guest.2", "guide.together.guest.3"]],
    ["p", "guide.together.far", "guide.together.offline", "guide.together.speakers", "guide.together.blocked", "guide.together.untried"],
  ] },
  { id: "parts", title: "guide.parts", parts: [["p", "guide.parts.about"], ["parts"]] },
  { id: "library", title: "guide.library", parts: [["list", "guide.library.1", "guide.library.2", "guide.library.3", "guide.library.4"]] },
  { id: "hands", title: "guide.hands", parts: [
    ["list", "guide.hands.turn", "guide.hands.1", "guide.hands.2", "guide.hands.3"],
    ["legend", "guide.look.legend"],
    ["p", "guide.hands.4"],
    ["keys",
      ["guide.keys.tab", "guide.keys.tab.does"], ["guide.keys.arrows", "guide.keys.arrows.does"], ["guide.keys.fine", "guide.keys.fine.does"],
      ["guide.keys.page", "guide.keys.page.does"], ["guide.keys.ends", "guide.keys.ends.does"], ["guide.keys.delete", "guide.keys.delete.does"],
      ["guide.keys.press", "guide.keys.press.does"], ["guide.keys.escape", "guide.keys.escape.does"],
      ["guide.keys.low", "guide.keys.low.does"], ["guide.keys.high", "guide.keys.high.does"]],
  ] },
  { id: "notes", title: "notes.name", parts: [["list", "guide.notes.1", "guide.notes.2", "guide.notes.3", "guide.notes.4", "guide.notes.6", "guide.notes.5"]] },
  { id: "work", title: "work.name", parts: [["list", "guide.work.1", "guide.work.2", "guide.work.3", "guide.work.4", "guide.work.5"]] },
  { id: "also", title: "guide.also", parts: [["list", "guide.also.lessons", "guide.also.share", "guide.also.colour", "guide.also.visitors", "guide.also.loudest", "guide.also.update"]] },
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
      ["guide.devices.camera", "guide.devices.camera.without", "camera"], ["guide.devices.tab", "guide.devices.tab.without", "tabSound"], ["guide.devices.link", "guide.devices.link.without", "peers"], ["guide.devices.awake", "guide.devices.awake.without", "wakeLock"]],
    ["p", "guide.devices.size", "guide.devices.tried"],
  ] },
  { id: "private", title: "guide.private", parts: [
    ["p", "guide.private.files", "guide.private.kept", "guide.private.site", "guide.private.inputs", "guide.private.link", "guide.private.event"],
    ["list", "guide.private.mix", "link.learns.host", "link.learns.relays", "link.learns.stun"],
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
