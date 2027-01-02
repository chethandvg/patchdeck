// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The kind "instrument" (0.7): a ready sound, made or recorded, played by touch, the computer's keys or a MIDI keyboard.
// (The synth is the module for shaping a sound of one's own.) Its sounds and how they load are instruments.js's, its keys
// and scales scales.js's, its half in the engine sound.js's; its element is modules/instrument.js.
//   controls   sound (an id of SOUNDS, "" none yet), level, octave (a shift, -2 to 2), snap (the pads' grid: a note's sound
//              begins on the desk's next beat or part of one, in the engine), stay ("off", "deck": only the notes of the key
//              the leading deck plays in, "own": of root and scale), chord (the chord a guitar's strings hold, by its place
//              in the key)
// What an element may use on its state, besides these and `out` and `lit`:
//   info       the instrument that plays now (instruments.js, infoOf), null before one is chosen
//   loading, refused, handing   how far a chosen one is, and why it does not play (instruments.js, want)
//   surface()  what is played on: { look, up, cols, cells: [{ note, name, label, black, off, by }] }, the same object until
//              something in it changes; `by`: the computer key that plays the cell
//   tuning()   the key in use: { key, from ("own", "deck" or ""), deck, sure } (key null: every note plays)
//   press(note, at, velocity), lift(note, only), silence()   a note by its MIDI number (kinds.js, keyboard)
//   struck(velocity), placed(y)   how hard a press is that came from a MIDI keyboard, or from a finger at the share y of its
//              key from the top: `press`'s velocity, 1 the usual. An instrument recorded softly and hard (SOUNDS, touch) is
//              played harder than that up to HARDEST, and lower on a key is harder; any other is as loud as ever under a finger
//   keyAt(i)   the note computer key i plays (KEY_CODES), or null: as on a piano, or, where a key is kept to, bar after bar on the row Z X C V B N M; keyOf(note) the note a MIDI keyboard's plays
//   notes      Map: note -> { hz, f, level, held, order }, as the synth's
//   bend       the pitch wheel's ratio (1 at rest)
//   octaves()  the octave shifts that leave something to play
//   chord()    the chord a guitar's strings hold, by its place in the key's chords: the one chosen, or the last the key has

import { bandOf, clamp } from "@chethandvg/design-system/core.js";
import { KEY_CODES } from "@chethandvg/web-audio-kit/keys.js";
import { INSTRUMENT_NOTES } from "@chethandvg/web-audio-kit/table.js";
import { DRUM_NAMES, SOUNDS, evened, madeInfo } from "./instruments.js";
import { KEYS, OCTAVES, hzOfNote, keyboard } from "./kinds.js";
import { bands, define, send } from "./rig.js";
import { chordsOf, fits, isFlat, leadKey, notesFrom, strum, tonesOf } from "./scales.js";
import { t } from "./text.js";
import { sayNote } from "./units.js";

/** The ways to stay in key. */
export const STAYS = Object.freeze(["off", "deck", "own"]);
/** The notes that stand beside each other where a key is kept to: a hand on a phone reaches all of them. */
export const NOTES = 8;
/** The five-note scale that goes with a song's key: none of its notes rubs against the song, so nobody plays a wrong one. */
const FIVE = Object.freeze({ major: "majorfive", minor: "minorfive" });
/** The black keys of an octave from C. */
const BLACK = new Set([1, 3, 6, 8, 10]);
/** How hard an instrument recorded softly and hard is struck at most, the usual being 1: a MIDI keyboard's 127, where its 102 is the usual. */
export const HARDEST = 1.25;
/** How hard a finger plays at a place on a key: [share of its height from the top, how hard]. Its middle is the usual. */
const PLACED = Object.freeze([[0, 0.35], [0.3, 0.56], [0.5, 1], [0.65, 1], [1, HARDEST]]);
/** The keys of the engine's highest quarter tone: a note tuned to a deck stays inside its own key's zone. */
const MOST_TUNE = 2 ** (0.499 / 12);

/** The C from which two octaves hold the most of an instrument's keys, the one nearest C3 (the synth's lowest) among equals. @param {readonly number[]} keys */
export function lowestOf([lo, hi]) {
  let best = { note: 48, held: -1 };
  for (let note = 0; note <= 108; note += 12) {
    const held = Math.max(0, Math.min(hi, note + KEYS - 1) - Math.max(lo, note) + 1);
    if (held > best.held || (held === best.held && Math.abs(note - 48) < Math.abs(best.note - 48))) best = { note, held };
  }
  return best.note;
}

/** The key the module keeps to now: its own, or the five notes that go with the leading deck's (its own where that deck has no key). @param {any} module @param {import("./rig.js").Rig} rig */
function tuningOf(module, rig) {
  const { stay, root, scale } = module.controls;
  const own = { root: Number(root), scale, tune: 1 };
  if (stay === "own") return { key: own, from: "own", deck: "", sure: 1, own };
  if (stay !== "deck") return { key: null, from: "", deck: "", sure: 1, own };
  const { key, deck } = leadKey(rig);
  if (!key) return { key: own, from: "", deck, sure: 0, own };
  const five = Object.hasOwn(FIVE, key.scale) ? { ...key, scale: FIVE[/** @type {keyof typeof FIVE} */ (key.scale)] } : key;
  return { key: five, from: "deck", deck, sure: key.sure ?? 0, own };
}

/** The chords of the key in use, or of the module's own. @param {ReturnType<typeof tuningOf>} tuning */
const chordsIn = ({ key, own }) => chordsOf(key ?? own);

/**
 * The notes of a surface at octave shift `octave`, before what does not play is marked: null is a string that is not played.
 * @param {import("./instruments.js").Info} info @param {ReturnType<typeof tuningOf>} tuning @param {number} chord @param {number} octave
 * @returns {(number | null)[]}
 */
function notesOf(info, tuning, chord, octave) {
  const { key, own } = tuning;
  const offer = SOUNDS[info.id];
  const scale = key ?? own;
  const low = lowestOf(info.keys) + 12 * octave;
  if (offer.tuned === "kit") return Object.keys(DRUM_NAMES[info.id]).map(Number);
  if (offer.tuned === "chord") return strum(chordsIn(tuning)[chord]).map((note) => (note === null ? null : note + 12 * octave));
  if (offer.tuned === "drone") return [7, 12, 12, 0].map((step) => low + scale.root + step);
  if (offer.tuned === "scale") return notesFrom(scale, low + scale.root, offer.count ?? 8);
  if (key) {
    let from = low + key.root;
    while (notesFrom(key, from, NOTES).at(-1) > info.keys[1] && from - 12 >= info.keys[0]) from -= 12;
    return notesFrom(key, from, NOTES);
  }
  return Array.from({ length: KEYS }, (_x, i) => low + i);
}

/** The computer's keys that stand for white keys of a piano, by their place in KEY_CODES: where a key is kept to, they play the bars one after the other. */
const WHITE = KEY_CODES.flatMap((_code, i) => (BLACK.has(i % 12) ? [] : [i]));
/** Whether the notes stand as bars: a key is kept to, and the instrument has no notes of its own. @param {import("./instruments.js").Info} info @param {ReturnType<typeof tuningOf>} tuning */
const asBars = (info, tuning) => !!tuning.key && !SOUNDS[info.id].tuned;

/** What a new one plays: the engine makes it, so it sounds at once, also without a network. */
const FIRST_SOUND = "kalimba-synth";

define("instrument", {
  controls: { sound: FIRST_SOUND, level: 0.8, octave: 0, snap: "0", stay: "deck", root: "9", scale: "minorfive", chord: "0" },
  setup(module, rig) {
    Object.assign(module, { info: null, loading: null, refused: "", handing: false, bend: 1 });
    const within = (/** @type {number} */ note) => note >= module.info.keys[0] && note <= module.info.keys[1] && (SOUNDS[module.info.id].tuned !== "kit" || Object.hasOwn(DRUM_NAMES[module.info.id], note));
    /** Whether a key is kept to: the drums of a kit have none. */
    const keyed = () => !!module.info && SOUNDS[module.info.id].tuned !== "kit";
    /** @param {ReturnType<typeof tuningOf>} tuning */
    const chordOf = (tuning) => Math.min(Number(module.controls.chord), chordsIn(tuning).length - 1);
    /** Whether a note is one of the chord a guitar's strings hold: a chord sounds whole, also the note of it that a pentatonic leaves out. */
    const inChord = (/** @type {number} */ note, /** @type {ReturnType<typeof tuningOf>} */ tuning) => SOUNDS[module.info.id].tuned === "chord" && tonesOf(chordsIn(tuning)[chordOf(tuning)]).includes(note % 12);
    const plays = (/** @type {number | null} */ note, /** @type {ReturnType<typeof tuningOf>} */ tuning) => note !== null && within(note) && (!tuning.key || !keyed() || fits(note, tuning.key) || inChord(note, tuning));
    module.tuning = () => tuningOf(module, rig);
    module.chord = () => chordOf(tuningOf(module, rig));
    /** What a surface's notes follow, beside the octave, as text: the same text, the same notes. @param {ReturnType<typeof tuningOf>} tuning */
    const notesBy = ({ key, own }) => [module.info.id, key?.root ?? "", key?.scale ?? "", own.root, own.scale, module.controls.chord].join("|");
    let shifts = { by: "", all: [0] };
    module.octaves = () => {
      if (!module.info || SOUNDS[module.info.id].tuned === "kit") return [0];
      const tuning = tuningOf(module, rig);
      const by = notesBy(tuning);
      if (by === shifts.by) return shifts.all;
      const held = (/** @type {number} */ o) => {
        const notes = notesOf(module.info, tuning, chordOf(tuning), o);
        return notes.filter((note) => note === null || within(note)).length / notes.length;
      };
      const all = Array.from({ length: 2 * OCTAVES + 1 }, (_x, i) => i - OCTAVES);
      shifts = { by, all: all.filter((o) => o === 0 || held(o) >= (SOUNDS[module.info.id].tuned ? 1 : 0.5)) };
      return shifts.all;
    };
    /** The octave shift in use: the one chosen, or the nearest this instrument has. */
    module.octave = () => {
      const all = module.octaves();
      return clamp(Number(module.controls.octave), all[0], all[all.length - 1]);
    };
    /** The lowest note of the computer's keys. */
    const lowest = () => lowestOf(module.info.keys) + 12 * module.octave();
    module.keyAt = (/** @type {number} */ i) => {
      const { info } = module;
      if (!info) return null;
      if (SOUNDS[info.id].tuned === "kit") return Number(Object.keys(DRUM_NAMES[info.id])[i]) || null;
      const tuning = tuningOf(module, rig);
      if (!asBars(info, tuning)) return lowest() + i;
      const bar = WHITE.indexOf(i);
      const note = bar < 0 ? Infinity : /** @type {number} */ (notesFrom(/** @type {any} */ (tuning.key), /** @type {number} */ (notesOf(info, tuning, 0, module.octave())[0]), bar + 1).at(-1));
      return note <= info.keys[1] ? note : null;
    };
    module.keyOf = (/** @type {number} */ note) => note;
    module.evened = (/** @type {number} */ note) => (module.info ? evened(module.info.plays, note) : 1);
    const touched = () => !!module.info && !!SOUNDS[module.info.id].touch;
    module.hardest = () => (touched() ? HARDEST : 1);
    // midi.js gives a loudness, the square of the keyboard's number; the recordings are as far apart in loudness as the numbers themselves
    module.struck = (/** @type {number} */ velocity) => (touched() ? Math.sqrt(velocity) * HARDEST : velocity);
    module.placed = (/** @type {number} */ at) => {
      if (!touched()) return 1;
      const y = clamp(at);
      const i = Math.max(1, PLACED.findIndex(([to]) => y <= to));
      const [[a, from], [b, to]] = [PLACED[i - 1], PLACED[i]];
      return from + ((to - from) * (y - a)) / (b - a);
    };
    // which recording a note plays: the square of the keyboard's number, as a share
    module.touch = (/** @type {number} */ velocity) => (touched() ? Math.min(1, (velocity / HARDEST) ** 2) : undefined);
    keyboard(module, rig, (note) => {
      const tuning = tuningOf(module, rig);
      const { key } = tuning;
      if (!module.info || module.handing || !plays(note, tuning)) return null;
      const hz = rig.sound ? rig.sound.noteHz(note) : hzOfNote(note);
      return keyed() && key ? hz * clamp(key.tune, 1 / MOST_TUNE, MOST_TUNE) : hz;
    }, INSTRUMENT_NOTES);

    let shown = { by: "", octave: 0, surface: /** @type {any} */ (null) };
    module.surface = () => {
      const { info } = module;
      if (!info) return EMPTY;
      const tuning = tuningOf(module, rig);
      const octave = module.octave();
      const by = notesBy(tuning);
      if (by === shown.by && octave === shown.octave) return shown.surface;
      const { look, tuned, up = false } = SOUNDS[info.id];
      const kit = DRUM_NAMES[info.id];
      const low = kit ? 0 : lowest();
      const bars = asBars(info, tuning);
      const flat = (!!tuning.key || !!tuned) && isFlat(tuning.key ?? tuning.own); // the notes are named as the key they are kept to is
      const cells = notesOf(info, tuning, chordOf(tuning), octave).map((note, i) => {
        const off = !plays(note, tuning);
        const at = kit ? i : bars ? WHITE[i] : note === null ? -1 : note - low;
        const name = note === null ? t("instrument.string.none") : kit ? kit[note] : sayNote(note, flat);
        const label = look !== "strings" ? undefined : note === null ? t("instrument.string.muted", { number: i + 1 }) : t("instrument.string", { number: i + 1, note: name });
        return { note, name, label, off, black: !tuned && !bars && note !== null && BLACK.has(note % 12), by: KEY_CODES[at] ?? "" };
      });
      // where a key is kept to, its notes stand beside each other as bars; else there is a keyboard
      shown = { by, octave, surface: { look: tuned ? look : bars ? "bars" : "keys", up, tuned, cols: cells.length, cells } };
      return shown.surface;
    };
  },
  // The made-up signal (the demo desk): a made instrument's notes, each as long as it lasts. On a guest's own rig what plays is the host's (link/mirror.js).
  process(module, _input, seconds, rig) {
    if (module.controls.sound !== module.info?.id && !rig.hosted) module.info = madeInfo(module.controls.sound);
    const sum = (module.sum ??= bands());
    Object.assign(sum, { low: 0, mid: 0, high: 0 });
    stepSounds(module, seconds);
    for (const n of module.notes.values()) sum[bandOf(n.hz)] += n.level;
    send(module, sum, () => (module.on ? module.controls.level : 0));
  },
});

/** The surface before a sound is chosen: two octaves of keys that play nothing. */
const EMPTY = Object.freeze({ look: "keys", up: false, cols: 0, cells: Object.freeze(Array.from({ length: KEYS }, (_x, i) => Object.freeze({ note: 48 + i, name: sayNote(48 + i), label: undefined, off: true, black: BLACK.has(i % 12), by: "" }))) });

/**
 * Moves every note on by `seconds` and gives it its light: full while a held sound is held, falling as a struck or plucked
 * one falls over the time it lasts, and gone over the release once let go (a sound that rings plays on). A note that waits
 * for its beat has no light yet (its age is still under 0). A note that has ended leaves.
 * @param {any} module @param {number} seconds
 */
export function stepSounds(module, seconds) {
  const { info } = module;
  for (const [note, n] of module.notes) {
    n.age += seconds;
    const lasts = info?.lasts(note) ?? 0;
    const rings = info?.ring && lasts < Infinity;
    const own = n.age < 0 ? 0 : lasts === Infinity ? 1 : Math.max(0, 1 - n.age / Math.max(0.05, lasts)) ** 2;
    const let_ = n.held || rings || n.off === undefined ? 1 : clamp(1 - (n.age - n.off) / Math.max(0.05, info?.release ?? 0));
    n.level = module.on ? own * let_ * Math.min(1, n.velocity ?? 1) : 0;
    if (n.age >= 0 && (own <= 0 || (!n.held && let_ <= 0))) module.notes.delete(note);
  }
}

/**
 * The credits owed for what is heard now: each recorded instrument that needs one and sounds, and each layer a looper plays
 * that was recorded from one (kinds.js, paint). The recorder keeps them with its take.
 * @param {import("./rig.js").Rig} rig
 * @param {(m: any) => boolean} [sounds] Whether an instrument sounds now: as the last frame saw it, or as the engine says.
 * @returns {Set<string>}
 */
export function creditsHeard(rig, sounds = (m) => m.sounds) {
  const out = new Set();
  for (const m of /** @type {Iterable<any>} */ (rig.modules.values())) {
    if (!m.on) continue;
    if (m.type === "instrument" && m.info?.credit && sounds(m)) out.add(m.info.credit);
    if (m.type === "looper" && m.controls.playing) for (const l of m.layers) if (l.state === "heard") for (const credit of l.credits ?? []) out.add(credit);
  }
  return out;
}
