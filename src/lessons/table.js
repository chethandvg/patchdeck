// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lessons, all in this one table.
//
// HOW TO ADD A LESSON: one entry in LESSONS, and its texts in src/text/lessons/en.json (then node scripts/text.mjs --write
// puts them in order). Nothing else: the list of lessons, the panel, Show me and the tests all read this table.
//   id      its name in code, kept on the device beside how far a person came: never changed once it is out
//   path    the level it belongs to (1 to 7), or 0 for the free desk's modules; the lessons of a path stand in this order
//   name    its name (a key)
//   desk    the smallest desk that shows it: a level's number, or a list of kinds, added to a master as the Add list adds them
//   set     how controls stand at its start, by module: { cross: { value: 0 } }
//   tracks  which practice track (music.js: 0 or 1) each deck holds at its start; plays: the decks that play then
//   with    for a lesson about events, the other device, which this page makes itself (stand-in.js): "guest" (a practice guest
//           comes once the person has started an event), "inside" (an event runs from the start and that guest is in), or "host"
//           (the practice page is a guest's, and a practice host runs the event on the lesson's desk)
//   soon    it asks for no beat, so it begins before the tracks are analysed (a second or three sooner)
//   steps   two to five small ones, each:
//     say     one or two plain sentences: what to do, and what it does for the ear. {one} and {two} are the tracks' names
//     at      the control it speaks of, which is outlined:
//               { module, part, cell }  a control as a hardware controller's mapping names it (mapping.js): its module's id and
//                                       its element's name; part "power" is the module's switch, "jog" a deck's place in its
//                                       track, "remove" its Remove key (edit mode)
//               { row, deck }           the key that loads practice track `row` onto that deck, in the Library
//               { add }                 a kind in the Add list (edit mode)
//               { on, part }            a part of the page: its id in index.html, or its element's name where it has none, and
//                                       the control in it (its name, or what it is marked with: data-act, data-by)
//     show    what Show me does: one move, or several; each works `at`, or a control of its own:
//               { press: true }  a key, a pad, a switch; with `on` one that switches, pressed only where it does not stand so
//                                already (turn), so a second Show me never undoes the first;
//               { hold: 2 }      held for 2 s, or until a function of the walk says so;
//               { to: 0.5 }      a slider, a choice, a list or a text (a key) goes there, a deck's place by its share of the
//                                track; it may be a function of the walk
//             A step whose end only a person can bring (a song of their own, a hardware control) has none
//     check   whether it is done, by the walk (walk.js says what may be asked): never by a click, and never true before the
//             person did it
//     note    what the walk takes down as the step begins, for the check to compare with (`was`)
//     after   what must be seen first, from the step's beginning on, before the check counts (a take running, before it is ended): a
//             step that ends with the desk at rest again has one, or it would be done where the one before it never was
//     needs   what a person may not have (NEEDS): the panel says so, and that the step can be passed over
// Every kind of module of the free desk has a lesson, or waits in WAITS; tests/unit/lessons.test.mjs holds the table to all
// of this, and walks every lesson.

import { KINDS, addModule } from "../free.js";
import { tempoBpm, tempoOf } from "../rig.js";
import { FREE, setupOf } from "../setups.js";
import { MOVES, PLACE, pickOf, placeName, shareOf, spotOf } from "../space.js";

/**
 * @typedef {import("./text.js").LessonKey} Key
 * @typedef {import("./walk.js").Walk} Walk
 * @typedef {{ module: string, part: string, cell?: number } | { row: number, deck: string } | { add: string } | { on: string, part?: string }} At
 * @typedef {{ at?: At, press?: true, on?: boolean, hold?: number | ((x: Walk) => boolean), to?: number | string | ((x: Walk) => number) }} Move
 * @typedef {{ say: Key, at: At, show?: Move | Move[], check: (x: Walk) => boolean, note?: (x: Walk) => any, after?: (x: Walk) => boolean, needs?: keyof typeof NEEDS }} Step
 * @typedef {{ id: string, path: number, name: Key, desk: number | readonly string[], with?: "guest" | "inside" | "host", set?: Record<string, Record<string, any>>, tracks?: Record<string, number>, plays?: readonly string[], soon?: true, steps: readonly Step[] }} Lesson
 */

/** What a step may need that a person may not have. @type {Readonly<Record<"mic" | "player" | "tab" | "controller" | "phones" | "music", Key>>} */
export const NEEDS = Object.freeze({
  mic: "lessons.needs.mic",
  player: "lessons.needs.player",
  tab: "lessons.needs.tab",
  controller: "lessons.needs.controller",
  phones: "lessons.needs.phones",
  music: "lessons.needs.music",
});

/** The kinds of the free desk whose lesson is still to be written: none now. @type {readonly string[]} */
export const WAITS = Object.freeze([]);

const A = "deck:A";
const B = "deck:B";
const C = "deck:C";
/** @param {string} module @param {string} part @param {number} [cell] @returns {At} */
const at = (module, part, cell) => ({ module, part, ...(cell !== undefined && { cell }) });
const press = Object.freeze({ press: /** @type {const} */ (true) });
/** A press on a key that switches, made only where it does not stand there already. @param {boolean} on */
const turn = (on) => Object.freeze({ ...press, on });
/** Two decks run at tempos no further apart than this, in bpm. @param {Walk} x @param {string} a @param {string} b @param {number} most */
const oneTempo = (x, a, b, most) => [a, b].every((id) => x.get(id)?.deck.track.grid) && Math.abs(tempoBpm(x.get(a)) - tempoBpm(x.get(b))) <= most;
/** A band is out of a sound: at least this much of what came in is gone, in dB. */
const OUT = 15;
/** Beats this near fall as one (39 ms at 124 bpm). */
const TOGETHER = 0.08;
/** @param {Walk} x @param {string} id */
const loaded = (x, id) => !!x.get(id)?.deck.track.loaded;
/** A deck stands at its cue point. @param {Walk} x @param {string} id */
const atCue = (x, id) => !x.plays(id) && Math.abs(x.get(id).deck.beat - x.get(id).deck.cue) < 0.05;

/** The steps of the drum machine's row Hat. @param {Walk} x @returns {number} */
const hat = (x) => x.value("drums", "steps")[2];
/** Where the space puts deck A, as the engine takes it. @param {Walk} x */
const spot = (x) => spotOf(x.value("space", placeName(A)) ?? PLACE);
/** Where the engine says deck A is now, in metres to the right and to the front. @param {Walk} x @returns {readonly number[]} */
const seen = (x) => x.get("space").now.get(placeName(A)) ?? [0, 0];
/** The phones of the event that play along (event/speakers.js). @param {Walk} x */
const speakers = (x) => x.desk.event?.screen?.added.find((/** @type {any} */ el) => el.speakers)?.speakers;
/** The delay tool as the page's three keys share it (delay.js). @param {Walk} x @returns {import("../delay.js").Deps} */
const delay = (x) => /** @type {any} */ (x.rig).delay;
/** A step's part of the host's screen, of its phones that play along, of a guest's page, and of the delay tool on the master. */
const host = (/** @type {string} */ part) => ({ on: "pd-host", part });
const phones = (/** @type {string} */ part) => ({ on: "pd-speakers", part });
const guest = (/** @type {string} */ part) => ({ on: "pd-guest", part });
const late = (/** @type {string} */ part) => ({ on: "dj-master pd-delay", part });

/** @type {readonly Lesson[]} */
export const LESSONS = Object.freeze(/** @type {Lesson[]} */ ([
  // --- level 1: Play ---
  {
    id: "first", path: 1, name: "lesson.first.name", desk: 1, tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.first.level", at: at("master", "level"), show: { to: (x) => Math.min(0.25, x.was / 2) }, note: (x) => x.value("master", "level"), check: (x) => x.value("master", "level") <= Math.min(0.35, 0.7 * x.was) && x.lost("master", A) > 3 }, // from where it stood: a locked highest level (level-limit.js) may hold it low already
      { say: "lesson.first.pause", at: at(A, "play"), show: turn(false), after: (x) => x.plays(A), check: (x) => !x.plays(A) },
      { say: "lesson.first.play", at: at(A, "play"), show: turn(true), check: (x) => x.plays(A) && x.hears(A) },
      { say: "lesson.first.load", at: { row: 1, deck: A }, show: press, note: (x) => x.get(A).deck.track.id, check: (x) => loaded(x, A) && x.get(A).deck.track.id !== x.was },
    ],
  },
  {
    id: "place", path: 1, name: "lesson.place.name", desk: 1, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.place.bar", at: at(A, "jog"), show: { to: 0.5 }, check: (x) => x.plays(A) && x.jumped(A) && Math.abs(x.get(A).deck.progress - 0.5) < 0.25 },
      { say: "lesson.place.back", at: at(A, "cue"), show: press, check: (x) => atCue(x, A) },
      { say: "lesson.place.pick", at: at(A, "jog"), show: { to: 0.25 }, check: (x) => !x.plays(A) && x.jumped(A) && !atCue(x, A) },
      { say: "lesson.place.set", at: at(A, "cue"), show: press, note: (x) => x.get(A).deck.cue, check: (x) => atCue(x, A) && x.get(A).deck.cue !== x.was },
    ],
  },
  // --- level 2: Blend ---
  {
    id: "blend", path: 2, name: "lesson.blend.name", desk: 2, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.blend.load", at: { row: 1, deck: B }, show: press, check: (x) => loaded(x, B) },
      { say: "lesson.blend.play", at: at(B, "play"), show: turn(true), check: (x) => x.plays(B) },
      { say: "lesson.blend.middle", at: at("cross", "value"), show: { to: 0.5 }, check: (x) => x.plays(A) && x.plays(B) && Math.abs(x.value("cross", "value") - 0.5) <= 0.15 },
      { say: "lesson.blend.over", at: at("cross", "value"), show: { to: 1 }, check: (x) => x.plays(B) && x.value("cross", "value") >= 0.98 },
      { say: "lesson.blend.rest", at: at(A, "play"), show: turn(false), check: (x) => !x.plays(A) && x.plays(B) },
    ],
  },
  {
    id: "curve", path: 2, name: "lesson.curve.name", desk: 2, tracks: { [A]: 0, [B]: 1 }, plays: [A, B], soon: true,
    steps: [
      { say: "lesson.curve.sharp", at: at("cross", "curve"), show: { to: "sharp" }, check: (x) => x.value("cross", "curve") === "sharp" },
      { say: "lesson.curve.cut", at: at("cross", "value"), show: { to: 0 }, check: (x) => x.value("cross", "curve") === "sharp" && x.value("cross", "value") <= 0.02 },
      { say: "lesson.curve.smooth", at: at("cross", "curve"), show: { to: "smooth" }, after: (x) => x.value("cross", "curve") === "sharp", check: (x) => x.value("cross", "curve") === "smooth" },
    ],
  },
  // --- level 3: Shape ---
  {
    id: "levels", path: 3, name: "lesson.levels.name", desk: 3, set: { "ch:B": { gain: 0.1 } }, tracks: { [A]: 0, [B]: 1 }, plays: [A, B], soon: true,
    steps: [
      { say: "lesson.levels.gain", at: at("ch:B", "gain"), show: { to: 0.5 }, check: (x) => x.hears("ch:B") && Math.abs(x.level("ch:A") - x.level("ch:B")) < 3 },
      { say: "lesson.levels.down", at: at("ch:A", "level"), show: { to: 0 }, check: (x) => x.plays(A) && x.hears(A) && !x.hears("ch:A") },
      { say: "lesson.levels.up", at: at("ch:A", "level"), show: { to: 1 }, check: (x) => x.hears("ch:A") && x.value("ch:A", "level") >= 0.9 },
    ],
  },
  {
    id: "bass", path: 3, name: "lesson.bass.name", desk: 3, set: { "ch:B": { level: 0 } }, tracks: { [A]: 0, [B]: 1 }, plays: [A, B], soon: true,
    steps: [
      { say: "lesson.bass.cut", at: at("eq:B", "cut-low"), show: turn(true), check: (x) => x.plays(B) && x.lost("eq:B", B, "low") > OUT },
      { say: "lesson.bass.in", at: at("ch:B", "level"), show: { to: 1 }, check: (x) => x.value("ch:B", "level") >= 0.7 && x.hears("ch:B") && x.lost("ch:B", B, "low") > OUT && x.lost("ch:A", A, "low") < 3 },
      { say: "lesson.bass.out", at: at("eq:A", "cut-low"), show: turn(true), check: (x) => x.hears("ch:A") && x.lost("ch:A", A, "low") > OUT && x.lost("ch:B", B, "low") > OUT },
      { say: "lesson.bass.back", at: at("eq:B", "cut-low"), show: turn(false), check: (x) => x.lost("ch:A", A, "low") > OUT && x.hears("ch:B", "low") && x.lost("ch:B", B, "low") < 3 },
    ],
  },
  {
    id: "filter", path: 3, name: "lesson.filter.name", desk: 3, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.filter.low", at: at("filter:A", "filter"), show: { to: 0.2 }, check: (x) => x.value("filter:A", "filter") < 0.5 && x.hears("filter:A") && x.lost("filter:A", A, "high") > OUT },
      { say: "lesson.filter.high", at: at("filter:A", "filter"), show: { to: 0.8 }, check: (x) => x.value("filter:A", "filter") > 0.5 && x.hears("filter:A") && x.lost("filter:A", A, "low") > OUT },
      { say: "lesson.filter.open", at: at("filter:A", "filter"), show: { to: 0.5 }, after: (x) => x.value("filter:A", "filter") !== 0.5, check: (x) => x.value("filter:A", "filter") === 0.5 },
    ],
  },
  // --- level 4: Match ---
  {
    id: "tempo", path: 4, name: "lesson.tempo.name", desk: 4, tracks: { [A]: 0, [B]: 1 }, plays: [A, B],
    steps: [
      { say: "lesson.tempo.fader", at: at(B, "tempo"), show: { to: (x) => tempoOf(tempoBpm(x.get(A)) / x.get(B).deck.track.bpm) }, check: (x) => oneTempo(x, A, B, 0.3) },
      { say: "lesson.tempo.nudge", at: at(B, "faster"), show: { hold: (x) => x.apart(B, A) < TOGETHER / 4 }, check: (x) => x.plays(A) && x.nudged(B) && x.apart(B, A) < TOGETHER },
    ],
  },
  {
    id: "sync", path: 4, name: "lesson.sync.name", desk: 4, tracks: { [A]: 0, [B]: 1 }, plays: [A, B],
    steps: [
      { say: "lesson.sync.on", at: at(B, "sync"), show: turn(true), check: (x) => x.value(B, "sync") && oneTempo(x, A, B, 0.05) },
      { say: "lesson.sync.lead", at: at(A, "tempo"), show: { to: 0.75 }, check: (x) => x.value(B, "sync") && x.value(A, "tempo") >= 0.6 && oneTempo(x, A, B, 0.05) },
      { say: "lesson.sync.off", at: at(B, "tempo"), show: { to: 0.5 }, after: (x) => x.value(B, "sync"), check: (x) => !x.value(B, "sync") && x.plays(B) },
    ],
  },
  // --- level 5: Mark and repeat ---
  {
    id: "cues", path: 5, name: "lesson.cues.name", desk: 5, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.cues.one", at: at(A, "cues", 0), show: press, check: (x) => x.get(A).cues[0] !== null },
      { say: "lesson.cues.two", at: at(A, "cues", 1), show: press, check: (x) => x.get(A).cues[1] !== null },
      { say: "lesson.cues.back", at: at(A, "cues", 0), show: press, check: (x) => x.plays(A) && Math.abs(x.landed(A) - x.get(A).cues[0]) < 0.2 },
      { say: "lesson.cues.clear", at: at(A, "clear"), show: [press, { at: at(A, "cues", 1), press: true }], after: (x) => x.get(A).cues[1] !== null, check: (x) => x.get(A).cues[1] === null },
    ],
  },
  {
    id: "loops", path: 5, name: "lesson.loops.name", desk: 5, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.loops.four", at: at(A, "len4"), show: press, check: (x) => x.plays(A) && !!x.get(A).loop?.on && x.get(A).loop.beats === 4 },
      { say: "lesson.loops.half", at: at(A, "half"), show: press, check: (x) => x.plays(A) && !!x.get(A).loop?.on && x.get(A).loop.beats === 2 },
      { say: "lesson.loops.leave", at: at(A, "loop"), show: turn(false), check: (x) => x.plays(A) && x.get(A).loop?.on === false },
    ],
  },
  {
    id: "effects", path: 5, name: "lesson.effects.name", desk: 5, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.effects.on", at: at("fx:1", "engaged"), show: turn(true), check: (x) => x.get("fx:1").on && x.value("fx:1", "engaged") },
      { say: "lesson.effects.more", at: at("fx:1", "amount"), show: { to: 0.9 }, check: (x) => x.value("fx:1", "amount") >= 0.7 },
      { say: "lesson.effects.reverb", at: at("fx:1", "effect"), show: { to: "reverb" }, check: (x) => x.value("fx:1", "effect") === "reverb" },
      { say: "lesson.effects.off", at: at("fx:1", "engaged"), show: turn(false), after: (x) => x.value("fx:1", "engaged"), check: (x) => !x.value("fx:1", "engaged") },
    ],
  },
  {
    id: "phones", path: 5, name: "lesson.phones.name", desk: 5, set: { "ch:B": { level: 0 } }, tracks: { [A]: 0, [B]: 1 }, plays: [A, B], soon: true,
    steps: [
      { say: "lesson.phones.route", at: at("master", "route"), show: { to: "split" }, needs: "phones", check: (x) => x.value("master", "route") !== "master" },
      { say: "lesson.phones.cue", at: at("ch:B", "cue"), show: turn(true), check: (x) => x.value("ch:B", "cue") },
      { say: "lesson.phones.blend", at: at("master", "cueMix"), show: { to: 0 }, check: (x) => x.value("master", "cueMix") <= 0.1 },
      { say: "lesson.phones.in", at: at("ch:B", "level"), show: { to: 1 }, check: (x) => x.hears("ch:B") && x.value("ch:B", "level") >= 0.9 },
    ],
  },
  {
    id: "delay", path: 5, name: "lesson.delay.name", desk: ["deck"],
    steps: [
      { say: "lesson.delay.open", at: late("open"), show: press, check: (x) => !!delay(x).open },
      { say: "lesson.delay.tap", at: late("click"), check: (x) => !!delay(x).found },
      { say: "lesson.delay.hand", at: late("10"), show: press, note: (x) => delay(x).row.outputOffsetMs, check: (x) => delay(x).row.outputOffsetMs !== x.was },
      { say: "lesson.delay.none", at: late("none"), show: [press, { at: late("close"), press: true }], after: (x) => delay(x).open, check: (x) => !delay(x).open && delay(x).row.outputOffsetMs === 0 },
    ],
  },
  // --- level 6: Play along ---
  {
    id: "pads", path: 6, name: "lesson.pads.name", desk: 6, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.pads.hit", at: at("pads", "pads", 3), show: press, check: (x) => x.struck("pads") },
      { say: "lesson.pads.snap", at: at("pads", "snap"), show: { to: "1" }, check: (x) => x.value("pads", "snap") === "1" },
      { say: "lesson.pads.mode", at: at("pads", "mode"), show: { to: "roll" }, check: (x) => x.value("pads", "mode") === "roll" },
      { say: "lesson.pads.roll", at: at("pads", "pads", 2), show: { hold: 2.5 }, check: (x) => x.plays(A) && x.rolled(A) },
    ],
  },
  {
    id: "drums", path: 6, name: "lesson.drums.name", desk: 6, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.drums.play", at: at("drums", "play"), show: turn(true), check: (x) => x.value("drums", "play") && x.hears("drums") },
      { say: "lesson.drums.step", at: at("drums", "steps", 32), show: press, note: hat, check: (x) => hat(x) !== x.was },
      { say: "lesson.drums.swing", at: at("drums", "swing"), show: { to: 0.6 }, check: (x) => x.value("drums", "swing") >= 0.3 },
      { say: "lesson.drums.mute", at: at("drums", "mute-0"), show: turn(true), check: (x) => x.value("drums", "mutes")[0] },
    ],
  },
  {
    id: "synth", path: 6, name: "lesson.synth.name", desk: 6, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.synth.key", at: at("synth", "keys", 9), show: { hold: 1 }, check: (x) => x.struck("synth") },
      { say: "lesson.synth.cutoff", at: at("synth", "cutoff"), show: { to: 0.35 }, check: (x) => x.value("synth", "cutoff") <= 0.5 },
      { say: "lesson.synth.release", at: at("synth", "release"), show: { to: 0.8 }, check: (x) => x.value("synth", "release") >= 0.65 },
      { say: "lesson.synth.again", at: at("synth", "keys", 16), show: { hold: 1 }, check: (x) => x.struck("synth") },
    ],
  },
  // --- level 7: The full rig ---
  {
    id: "four", path: 7, name: "lesson.four.name", desk: 7, set: { cross: { value: 0 } }, tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.four.load", at: { row: 1, deck: C }, show: press, check: (x) => loaded(x, C) },
      { say: "lesson.four.play", at: at(C, "play"), show: turn(true), check: (x) => x.plays(C) && x.hears("ch:C") },
      { say: "lesson.four.sync", at: at(C, "sync"), show: turn(true), check: (x) => x.value(C, "sync") && oneTempo(x, A, C, 0.05) },
      { say: "lesson.four.over", at: at("cross", "value"), show: { to: 1 }, check: (x) => x.plays(A) && x.plays(C) && x.value("cross", "value") >= 0.98 && x.lost("cross", A) > OUT && x.lost("cross", C) > OUT },
    ],
  },
  {
    id: "looper", path: 7, name: "lesson.looper.name", desk: ["drums", "looper"], set: { drums: { play: true } },
    steps: [
      { say: "lesson.looper.length", at: at("looper", "bars"), show: { to: 1 }, check: (x) => Number(x.value("looper", "bars")) === 1 },
      { say: "lesson.looper.record", at: at("looper", "record"), show: press, check: (x) => x.get("looper").layers.some((/** @type {any} */ l) => l.state === "heard") },
      { say: "lesson.looper.alone", at: at("drums", "play"), show: turn(false), check: (x) => !x.value("drums", "play") && !x.hears("drums") && x.hears("looper") },
      { say: "lesson.looper.undo", at: at("looper", "undo"), show: press, after: (x) => x.get("looper").layers.length > 0, check: (x) => !x.get("looper").layers.length },
    ],
  },
  {
    id: "recorder", path: 7, name: "lesson.recorder.name", desk: ["deck", "recorder"], tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.recorder.start", at: at("recorder", "record"), show: turn(true), check: (x) => !!x.desk.recorder.take },
      { say: "lesson.recorder.mark", at: at("recorder", "marker"), show: press, check: (x) => x.desk.recorder.markers.length > 0 },
      { say: "lesson.recorder.stop", at: at("recorder", "record"), show: turn(false), after: (x) => !!x.desk.recorder.take, check: (x) => !x.desk.recorder.take },
    ],
  },
  {
    id: "visuals", path: 7, name: "lesson.visuals.name", desk: ["deck", "visuals"], tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.visuals.picture", at: at("visuals", "preset"), show: { to: "ribbons" }, check: (x) => x.value("visuals", "preset") !== "rings" },
      { say: "lesson.visuals.strength", at: at("visuals", "strength"), show: { to: 0.4 }, check: (x) => x.value("visuals", "strength") <= 0.6 },
      { say: "lesson.visuals.source", at: at("visuals", "source"), show: { to: "A" }, check: (x) => x.value("visuals", "source") === "A" },
    ],
  },
  {
    id: "controller", path: 7, name: "lesson.controller.name", desk: ["deck", "controller"], tracks: { [A]: 0 },
    steps: [
      { say: "lesson.controller.connect", at: at("controller", "connect"), show: press, needs: "controller", check: (x) => !!x.desk.control.ports?.input },
      { say: "lesson.controller.map", at: at("controller", "map"), show: [press, { at: at(A, "play"), press: true }], needs: "controller", note: (x) => [...x.desk.control.binds], check: (x) => x.desk.control.binds.length > 0 && !x.was.includes(x.desk.control.binds.at(-1)) }, // a key that was mapped before gets a new mapping in place of the old one
      { say: "lesson.controller.end", at: at("controller", "map"), show: turn(false), needs: "controller", after: (x) => x.desk.control.mapping, check: (x) => !x.desk.control.mapping },
      { say: "lesson.controller.play", at: at(A, "play"), needs: "controller", note: (x) => x.desk.control.last?.t, check: (x) => x.desk.control.last?.t !== x.was && x.desk.control.last?.bind >= 0 && x.plays(A) },
    ],
  },
  // --- the free desk ---
  {
    id: "desk", path: 0, name: "lesson.desk.name", desk: ["deck"], tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.desk.edit", at: { on: "edit" }, show: turn(true), check: (x) => x.desk.editing.editing() },
      { say: "lesson.desk.add", at: { add: "fx" }, show: press, check: (x) => !!x.get("fx:1") },
      { say: "lesson.desk.off", at: at("fx:1", "power"), show: turn(false), check: (x) => x.get("fx:1")?.on === false },
      { say: "lesson.desk.remove", at: at("fx:1", "remove"), show: press, after: (x) => !!x.get("fx:1"), check: (x) => !x.get("fx:1") },
      { say: "lesson.desk.done", at: { on: "edit" }, show: turn(false), after: (x) => x.desk.editing.editing(), check: (x) => !x.desk.editing.editing() },
    ],
  },
  {
    id: "library", path: 0, name: "lesson.library.name", desk: 2, tracks: { [A]: 0 },
    steps: [
      { say: "lesson.library.sort", at: { on: "tracks", part: "sort" }, show: { to: "tempo" }, check: (x) => x.desk.list.view.sort === "tempo" },
      { say: "lesson.library.fits", at: { on: "tracks", part: "fits" }, show: { to: "lead" }, check: (x) => x.desk.list.fits !== "" },
      {
        say: "lesson.library.crate", at: { on: "tracks", part: "newCrate" }, note: (x) => x.desk.tracks.crates.size, check: (x) => x.desk.tracks.crates.size > x.was,
        show: [press, { at: { on: "tracks", part: "named" }, to: /** @type {Key} */ ("lesson.library.crate.mine") }, { at: { on: "tracks", part: "saveCrate" }, press: true }],
      },
      { say: "lesson.library.own", at: { on: "tracks", part: "files" }, needs: "music", note: (x) => x.desk.tracks.list.size, check: (x) => x.desk.tracks.list.size > x.was },
    ],
  },
  {
    id: "mic", path: 0, name: "lesson.mic.name", desk: ["deck", "mic"], tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.mic.open", at: at("mic", "open"), show: turn(true), needs: "mic", check: (x) => x.get("mic").live.state === "open" },
      { say: "lesson.mic.talk", at: at("mic", "talk"), show: turn(true), needs: "mic", check: (x) => x.get("mic").live.state === "open" && x.value("mic", "talk") && (x.get("mic").dip < 0.95 || x.value("mic", "depth") === 0) },
      { say: "lesson.mic.dip", at: at("mic", "depth"), show: { to: 0.25 }, check: (x) => Math.abs(x.value("mic", "depth") - 0.5) >= 0.1 },
      { say: "lesson.mic.close", at: at("mic", "open"), show: turn(false), needs: "mic", after: (x) => x.get("mic").live.state === "open", check: (x) => x.get("mic").live.state === "closed" },
    ],
  },
  {
    id: "line", path: 0, name: "lesson.line.name", desk: ["deck", "crossfader", "line"], tracks: { [A]: 0 }, plays: [A], soon: true,
    steps: [
      { say: "lesson.line.open", at: at("line:B", "open"), show: turn(true), needs: "player", check: (x) => x.get("line:B").live.state === "open" },
      { say: "lesson.line.level", at: at("line:B", "level"), show: { to: 0.4 }, needs: "player", note: (x) => x.value("line:B", "level"), check: (x) => x.get("line:B").live.state === "open" && x.value("line:B", "level") !== x.was },
      { say: "lesson.line.hear", at: at("line:B", "hear"), show: turn(true), needs: "player", check: (x) => x.get("line:B").live.state === "open" && x.value("line:B", "hear") },
      { say: "lesson.line.over", at: at("cross", "value"), show: { to: 0.9 }, check: (x) => x.value("cross", "value") >= 0.8 },
    ],
  },
  {
    id: "instrument", path: 0, name: "lesson.instrument.name", desk: ["deck", "instrument"], tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.instrument.sound", at: at("instrument", "sound"), show: { to: "organ-synth" }, check: (x) => !!x.get("instrument").info && !x.get("instrument").loading && !x.get("instrument").handing },
      { say: "lesson.instrument.play", at: at("instrument", "keys", 4), show: { hold: 1 }, check: (x) => x.struck("instrument") },
      { say: "lesson.instrument.stay", at: at("instrument", "stay"), show: { to: "deck" }, check: (x) => x.value("instrument", "stay") === "deck" },
      { say: "lesson.instrument.snap", at: at("instrument", "snap"), show: { to: "0.25" }, check: (x) => Number(x.value("instrument", "snap")) > 0 },
    ],
  },
  {
    id: "share", path: 0, name: "lesson.share.name", desk: 2,
    steps: [
      { say: "lesson.share.open", at: { on: "share", part: "summary" }, show: press, check: (x) => x.desk.share.opened },
      { say: "lesson.share.name.it", at: { on: "share", part: "name" }, show: { to: /** @type {Key} */ ("lesson.share.mine") }, note: (x) => x.desk.share.called, check: (x) => x.desk.share.called !== "" && x.desk.share.called !== x.was },
      { say: "lesson.share.code", at: { on: "share", part: "qr" }, show: press, check: (x) => x.desk.share.coded },
    ],
  },
  {
    id: "tab", path: 0, name: "lesson.tab.name", desk: ["deck", "crossfader", "tab"], tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.tab.open", at: at("tab:B", "open"), show: press, needs: "tab", check: (x) => x.get("tab:B").live.state === "open" },
      { say: "lesson.tab.hear", at: at("tab:B", "hear"), show: press, needs: "tab", check: (x) => x.get("tab:B").live.state === "open" && x.value("tab:B", "hear") },
      { say: "lesson.tab.over", at: at("cross", "value"), show: { to: 0.9 }, check: (x) => x.value("cross", "value") >= 0.8 },
      { say: "lesson.tab.close", at: at("tab:B", "open"), show: press, needs: "tab", after: (x) => x.get("tab:B").live.state === "open", check: (x) => x.get("tab:B").live.state === "closed" },
    ],
  },
  {
    id: "space", path: 0, name: "lesson.space.name", desk: ["deck", "space"], tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.space.place", at: at("space", "sounds", 0), show: press, check: (x) => x.get("space").inputs.length > 0 },
      { say: "lesson.space.side", at: at("space", "side"), show: { to: 0.75 }, check: (x) => x.plays(A) && spot(x).azimuth >= 30 && spot(x).azimuth <= 150 },
      { say: "lesson.space.far", at: at("space", "distance"), show: { to: shareOf(5) }, check: (x) => spot(x).distance >= 2.5 },
      { say: "lesson.space.circle", at: at("space", "move"), show: { to: "circle" }, note: seen, check: (x) => spot(x).move === MOVES.indexOf("circle") && Math.hypot(seen(x)[0] - x.was[0], seen(x)[1] - x.was[1]) > 1 },
      { say: "lesson.space.ears", at: at("space", "ears"), show: { to: "phones" }, needs: "phones", check: (x) => x.value("space", "ears") === "phones" },
    ],
  },
  {
    id: "event", path: 0, name: "lesson.event.name", desk: ["deck", "pads", "event"], with: "guest", tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.event.start", at: at("event", "start"), show: press, check: (x) => x.desk.event.on },
      { say: "lesson.event.in", at: host("in"), show: press, check: (x) => x.desk.event.counts.inside > 0 },
      { say: "lesson.event.hand", at: host("hand"), show: [{ at: host("what"), to: "pads" }, press], check: (x) => x.desk.event.holders().has("pads") && x.struck("pads") },
      { say: "lesson.event.take", at: host("take"), show: press, after: (x) => x.desk.event.holders().has("pads"), check: (x) => !x.desk.event.holders().has("pads") },
      { say: "lesson.event.end", at: host("end"), show: [press, press], after: (x) => x.desk.event.on, check: (x) => !x.desk.event.on },
    ],
  },
  {
    id: "guest", path: 0, name: "lesson.guest.name", desk: ["deck", "pads"], with: "host", tracks: { [A]: 0 }, plays: [A],
    steps: [
      { say: "lesson.guest.ask", at: guest("go"), show: [{ at: guest("who"), to: /** @type {Key} */ ("lesson.guest.me") }, press], check: (x) => x.desk.guest.guest?.state === "in" },
      { say: "lesson.guest.hit", at: at("pads", "pads", 3), show: press, check: (x) => x.struck("pads") },
      { say: "lesson.guest.wish", at: guest("send"), show: [{ at: guest("title"), to: /** @type {Key} */ ("lesson.guest.song") }, press], check: (x) => x.desk.guest.guest?.requests.length > 0 },
      { say: "lesson.guest.leave", at: guest("leave"), show: [press, press], after: (x) => x.desk.guest.guest?.state === "in", check: (x) => x.desk.guest.guest?.state === "ended" },
    ],
  },
  {
    id: "speaker", path: 0, name: "lesson.speaker.name", desk: ["deck", "event"], with: "inside", tracks: { [A]: 0 },
    steps: [
      { say: "lesson.speaker.open", at: phones("toggle"), show: press, check: (x) => speakers(x)?.open && speakers(x).list.length > 1 },
      { say: "lesson.speaker.send", at: phones("send"), show: press, check: (x) => !!speakers(x)?.sound && speakers(x).list.every((/** @type {{ have: number }} */ s) => s.have === 1) },
      { say: "lesson.speaker.play", at: phones("play"), show: press, check: (x) => speakers(x)?.word.on && speakers(x).place > 1 },
      { say: "lesson.speaker.pause", at: phones("play"), show: press, after: (x) => speakers(x)?.word.on, check: (x) => speakers(x)?.word.on === false },
    ],
  },
]));

/** The desk a lesson is learned on, as its controls stand at its start: a setup (setups.js's form). @param {Lesson} lesson */
export function deskOf({ desk, set = {} }) {
  const setup = typeof desk === "number" ? setupOf(desk) : desk.reduce((s, kind) => /** @type {any} */ (addModule(s, kind)), /** @type {any} */ ({ ...FREE, modules: [{ id: "master", type: "master", phones: true }] }));
  return { ...setup, modules: setup.modules.map((/** @type {import("../rig.js").Spec} */ m) => (set[m.id] ? { ...m, controls: { ...m.controls, ...set[m.id] } } : m)) };
}

/** The kinds of the free desk (free.js) that neither a lesson works on nor WAITS names: none. @param {(id: string) => string} typeOf names.js's */
export function withoutLesson(typeOf) {
  const taught = new Set(LESSONS.flatMap((l) => l.steps.flatMap((s) => [s.at, ...[s.show ?? []].flat().map((m) => m.at)])).map((a) => (a && "module" in a ? typeOf(a.module) : a && "deck" in a ? "deck" : "")));
  return Object.keys(KINDS).filter((kind) => !taught.has(kind) && !WAITS.includes(kind));
}
