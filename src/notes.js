// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Written notes: what is played on the desk, written down as it is played. One book for the page (rig.book):
//   start(), stop(), clear()   writes, or not; started again it goes on behind what is there, at the next bar
//   parts                      one for every sound that was played: the piano, the pads, the beat; each has its notes, in beats
//   score(ids)                 those parts, or all, as `score@1`: what the views draw and the files hold (web-audio-kit's score.js)
//   take(score)                a piece from a file in place of what is written
//   keep(), put(kept)          what stands in the book, to be kept on the device and put back
//   change(piece)              its parts after a change by hand (notes-edit.js); rowsOf(part) names the rows such a change can go to
// Every note passes here, whoever plays it: a key goes down in kinds.js (keyboard), a pad is hit there, a friend's hand works the
// same modules (link/desk.js), and the steps of the beat are read from its pattern, so they stand exactly where the engine plays
// them. Nothing is guessed from the sound; what comes from a song's file is not known here, and is not written.
//
// Where a note stands. The desk counts beats (sound.js), and its count jumps when another song leads. The book counts on by itself
// (Count): at a jump it goes to the next place that is the same beat of a bar, so that bars stay bars. A hand plays to what it hears, which is the output's
// delay behind the engine: by that much a note is put earlier, unless the desk set it on its beat (Snap). With no music on, the
// first note is the first beat.

import { DRUM_KEYS, midiOf, readScore } from "@chethandvg/web-audio-kit/score.js";
import { DRUM_NAMES, SOUND_NAMES } from "./instruments.js";
import { DRUM_ROWS, DRUM_STEPS, PADS, PAD_SOUNDS, plays } from "./kinds.js";
import { moduleWords, typeOf } from "./names.js";
import { PROGRAMS, SOUNDS } from "./sound-table.js";
import { t } from "./text.js";
import { sayNote } from "./units.js";

/** Beats in a bar of the desk. */
export const BAR = 4;
/** The most notes a book holds: about an hour of a full band. */
export const MOST = 30000;
/** The shortest a note is written (beats). */
const SHORTEST = 0.05;
/** A count further off than this (beats) has jumped. */
const JUMP = 0.2;
/** What is written of a stroke: it has no length of its own (beats). */
const STROKE = 0.25;
const mod = (/** @type {number} */ x, /** @type {number} */ n) => ((x % n) + n) % n;

/** @typedef {import("@chethandvg/web-audio-kit/score.js").Drum} Drum */
/**
 * A note as the book has it: as in `score@1`, with the key it was played on (a pad's number, a drum's or a row's, else a key of the piano).
 * @typedef {{ beat: number, beats: number, key: number, velocity: number, hz?: number, drum?: Drum }} Note
 * @typedef {{ id: string, module: string, sound: string, name: string, role: import("@chethandvg/web-audio-kit/score.js").Role, notes: Note[] }} Part
 */

/** What each built-in sound of the pads is in written music: the drum it is, or the one it stands nearest to. @type {readonly Drum[]} */
const PAD_DRUMS = ["kick", "snare", "hat-closed", "clap", "tom-low", "rim", "shaker", "tom-high", "kick", "clap", "ride", "ride", "kick", "rim", "crash", "shaker"];
/** The same for the recorded drums, by their keys: those General MIDI has other names for, and the hand drums. @type {Readonly<Record<number, Drum>>} */
const KEY_DRUMS = { ...Object.fromEntries(Object.entries(DRUM_KEYS).map(([drum, key]) => [key, /** @type {Drum} */ (drum)])), 40: "snare", 41: "tom-low", 44: "hat-closed", 53: "ride", 60: "tom-high", 61: "tom-low", 62: "rim", 63: "tom-low", 64: "rim", 65: "tom-high", 66: "tom-low" };
const HANDS = /** @type {const} */ (["tom-low", "tom-high", "rim"]);
/** @param {number} key @returns {Drum} */
const drumOf = (key) => KEY_DRUMS[key] ?? HANDS[mod(key, HANDS.length)];
/** The pad that plays a drum. @type {Readonly<Record<Drum, number>>} */
export const PAD_OF = Object.freeze({ kick: 0, snare: 1, rim: 5, clap: 3, "hat-closed": 2, "hat-open": 2, shaker: 6, "tom-low": 4, "tom-high": 4, ride: 10, crash: 14 });

/** What each sound does in a piece (score@1's roles), by its family. */
const ROLES = /** @type {Readonly<Record<string, import("@chethandvg/web-audio-kit/score.js").Role>>} */ ({ keys: "pluck", plucked: "pluck", bowed: "pad", bass: "bass", wind: "lead", bars: "bell", drums: "pluck" });
/** What a note is called: a drum by its name, a pitch by its letter. @param {Part} part @param {Note} n @param {boolean} [flat] */
export function noteName(part, n, flat = false) {
  if (!n.drum) return sayNote(Math.round(midiOf(/** @type {number} */ (n.hz))), flat);
  const type = typeOf(part.module);
  if (type === "instrument") return DRUM_NAMES[part.sound]?.[n.key] ?? n.drum;
  if (type === "drums") return DRUM_ROWS[n.key].name;
  return PAD_SOUNDS[n.key]?.name ?? t("notes.own", { number: (n.key % PADS) + 1 });
}

/** The steps of a key's scale above its root. */
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
/**
 * The rows a part's notes can be moved to, or added on: for an instrument the notes of the piece's key, from a little under its lowest
 * note to a little over its highest, and those it has beside; for drums its own sounds. Each with what a note on it is.
 * @param {Part} part @param {{ root: number, minor: boolean }} key @param {boolean} flat
 * @returns {{ name: string, note: { key: number, hz?: number, drum?: Drum } }[]} From high to low, or as the drums stand.
 */
export function rowsOf(part, key, flat) {
  const row = (/** @type {any} */ note) => ({ name: noteName(part, note, flat), note });
  if (part.role !== "drums") {
    const midis = part.notes.map((n) => Math.round(midiOf(/** @type {number} */ (n.hz))));
    const [low, high] = midis.length ? [Math.min(...midis), Math.max(...midis)] : [60, 72];
    const scale = (/** @type {number} */ midi) => SCALES[key.minor ? "minor" : "major"].includes(mod(midi - key.root, 12));
    const has = new Set(midis);
    return Array.from({ length: high - low + 9 }, (_, i) => high + 4 - i).filter((m) => m >= 0 && m < 128 && (has.has(m) || scale(m))).map((m) => row({ key: m, hz: 440 * 2 ** ((m - 69) / 12) }));
  }
  const type = typeOf(part.module);
  const used = new Set(part.notes.map((n) => n.key));
  const keys = type === "drums" ? DRUM_ROWS.map((_, i) => i) : type === "instrument" ? Object.keys(DRUM_NAMES[part.sound] ?? {}).map(Number) : PAD_DRUMS.map((_, i) => i).filter((i) => i < 8 || used.has(i));
  const drums = keys.map((k) => row({ key: k, drum: type === "instrument" ? drumOf(k) : PAD_DRUMS[k] }));
  // a file's drums have names of their own: those it uses stand there as it has them
  for (const n of part.notes) if (!drums.some((r) => r.name === noteName(part, n, flat))) drums.push(row({ key: n.key, drum: n.drum }));
  return drums;
}

/** The time as the desk's beats go by: now, and how late what is heard is. @param {import("./rig.js").Rig} rig */
function deskNow(rig) {
  const sound = /** @type {any} */ (rig.sound);
  return sound ? sound.beatOfFrame(sound.now()) : rig.beat;
}
/** Whether music goes on that the desk's beats belong to: a song, the beat, a loop. @param {import("./rig.js").Rig} rig */
export const musicOn = (rig) => [...rig.modules.values()].some((/** @type {any} */ m) => (m.type === "deck" ? !!m.deck?.playing : m.type === "drums" ? m.on && m.controls.play : m.type === "looper" && !!m.controls.playing && m.layers?.length > 0));

/** A count of beats of its own beside the desk's, which goes on where the desk's jumps (see the top). */
export class Count {
  /** What the desk's count is ahead of this one. */
  offset = 0;
  /** @type {number | null} the desk's count as it was last seen */
  #was = null;

  /** @param {import("./rig.js").Rig} rig */
  constructor(rig) {
    this.rig = rig;
  }

  /** The place now. */
  get place() {
    return deskNow(this.rig) - this.offset;
  }

  /** The count stands at `place` as the desk's is at `desk`. @param {number} place @param {number} [desk] */
  set(place, desk = deskNow(this.rig)) {
    this.offset = desk - place;
  }

  /** Goes on at the next place that is the same beat of a bar as the desk's, or a little back where that is nearer. @param {number} place @param {number} desk */
  align(place, desk) {
    const on = mod(desk - place, BAR);
    this.set(place + (on > BAR - 0.5 ? on - BAR : on), desk);
  }

  /**
   * Once a frame: the desk's count before and now, or null where it has jumped (this count has taken its new place then).
   * @param {number} seconds Since the last frame.
   * @returns {[number, number] | null}
   */
  step(seconds) {
    const desk = deskNow(this.rig);
    const was = this.#was ?? desk;
    this.#was = desk;
    const ought = was + (seconds * this.rig.bpm) / 60;
    if (Math.abs(desk - ought) < JUMP || (desk >= was && desk - was < JUMP)) return [was, desk];
    this.align(ought - this.offset, desk);
    return null;
  }
}

export class NoteBook extends EventTarget {
  writing = false;
  /** @type {Map<string, Part>} */
  parts = new Map();
  /** The tempo, in steps: each holds until the next. @type {{ beat: number, bpm: number }[]} */
  tempo = [];
  title = "";
  /** How many notes stand in it. */
  count = 0;
  /** The notes held down now. @type {Map<string, Note>} */
  #open = new Map();
  /** Music went on in the frame before. */
  #music = false;

  /** @param {import("./rig.js").Rig} rig @param {() => number} [lateMs] How late what the engine plays is heard (ms). */
  constructor(rig, lateMs = () => 0) {
    super();
    this.rig = rig;
    this.lateMs = lateMs;
    this.clock = new Count(rig);
  }

  /** The place in the book now, in beats. */
  get place() {
    return this.clock.place;
  }
  /** Where the last note ends. */
  get end() {
    let end = 0;
    for (const p of this.parts.values()) for (const n of p.notes) end = Math.max(end, n.beat + n.beats);
    return end;
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }

  /** Writes from now on; not while visitors work the desk. */
  start() {
    if (this.writing || this.rig.visitors || this.count >= MOST) return;
    if (!this.count) this.#empty();
    this.clock.align(Math.ceil(this.end / BAR - 1e-6) * BAR, deskNow(this.rig));
    this.#music = musicOn(this.rig);
    this.writing = true;
    this.#changed();
  }

  stop() {
    if (!this.writing) return;
    for (const name of [...this.#open.keys()]) this.#close(name, this.#heard());
    this.writing = false;
    this.#changed();
  }

  clear() {
    this.writing = false;
    this.#empty();
    this.#changed();
  }

  #empty() {
    this.first = null;
    this.parts = new Map();
    this.tempo = [];
    this.#open.clear();
    this.count = 0;
    this.title = "";
  }

  /** The desk's count as the hand hears it. */
  #heard() {
    return deskNow(this.rig) - (this.lateMs() * this.rig.bpm) / 60000;
  }

  /** Once a frame (Rig.step), when the desk's beats have moved on. @param {number} seconds */
  step(seconds) {
    const went = this.clock.step(seconds);
    if (!this.writing) return;
    const music = musicOn(this.rig);
    // the music begins: its bars are the book's from here
    if (music && !this.#music && went) this.clock.align(this.place, went[1]);
    this.#music = music;
    if (went) this.#beat(...went);
    const last = this.tempo.at(-1);
    const bpm = Math.round(this.rig.bpm * 100) / 100;
    if (!last) this.tempo.push({ beat: 0, bpm });
    else if (Math.abs(last.bpm - bpm) > 0.05) {
      if (this.place - last.beat < 1) last.bpm = bpm; // a fader on its way
      else this.tempo.push({ beat: Math.floor(this.place * 4) / 4, bpm });
    }
  }

  /** The steps of the beat that went by between two places of the desk. @param {number} was @param {number} now */
  #beat(was, now) {
    for (const m of /** @type {Iterable<any>} */ (this.rig.modules.values())) {
      if (m.type !== "drums" || !m.on || !m.controls.play) continue;
      const { steps, mutes, fill } = m.controls;
      for (let n = Math.floor(was * 4 + 1e-6) + 1; n <= Math.floor(now * 4 + 1e-6); n++) {
        const step = mod(n, DRUM_STEPS);
        DRUM_ROWS.forEach((_row, row) => {
          if ((plays(steps[row], step) || (fill && row === 1)) && !mutes[row]) this.#write(m, n / 4 - this.clock.offset, { beats: STROKE, key: row, drum: PAD_DRUMS[row], velocity: step % 4 === 0 ? 0.9 : 0.7 });
        });
      }
    }
  }

  /** @param {any} m @returns {Part} */
  #part(m) {
    const sound = m.type === "instrument" ? (m.info?.id ?? "") : "";
    const id = sound ? `${m.id}|${sound}` : m.id;
    const had = this.parts.get(id);
    if (had) return had;
    const said = sound ? SOUND_NAMES[sound] : moduleWords(m.id);
    const same = [...this.parts.values()].filter((p) => p.name.replace(/ \d+$/, "") === said).length;
    const drums = m.type === "pads" || m.type === "drums" || (!!sound && SOUNDS[sound].tuned === "kit");
    /** @type {Part} */
    const part = { id, module: m.id, sound, name: same ? `${said} ${same + 1}` : said, role: drums ? "drums" : sound ? ROLES[SOUNDS[sound].family] : "lead", notes: [] };
    this.parts.set(id, part);
    return part;
  }

  /** @param {any} m @param {number} place @param {Omit<Note, "beat">} note @returns {Note | null} */
  #write(m, place, note) {
    if (this.count >= MOST) return this.stop(), null;
    const made = { beat: Math.max(0, Math.round(place * 1e4) / 1e4), ...note };
    this.#part(m).notes.push(made);
    if (!this.count++) this.#changed(); // the first one
    return made;
  }

  /**
   * Where what is played now stands: on the beat the desk sets it on (`snap`), else where the hand heard it. With no music on the
   * first note is the first beat, and after a silence of a bar or more the next note begins the next bar.
   * @param {number} snap
   */
  #now(snap) {
    const now = deskNow(this.rig);
    const desk = snap > 0 ? Math.ceil(now / snap - 1e-6) * snap : this.#heard();
    if (!this.#music && !this.#open.size && (!this.count || this.place - this.end >= BAR)) this.clock.set(Math.ceil(this.end / BAR - 1e-6) * BAR, desk);
    return desk - this.clock.offset;
  }

  /** A key goes down (kinds.js, keyboard). @param {any} m @param {number} key @param {{ hz: number, velocity: number, wait: number }} n */
  down(m, key, n) {
    if (!this.writing || this.rig.visitors) return;
    const name = `${m.id}|${key}`;
    const place = this.#now(n.wait > 0 ? Number(m.controls.snap) : 0);
    this.#close(name, place + this.clock.offset);
    const kit = m.type === "instrument" && SOUNDS[m.info?.id]?.tuned === "kit";
    const velocity = Math.min(1, n.velocity * 0.8);
    const note = this.#write(m, place, kit ? { beats: STROKE, key, drum: drumOf(key), velocity } : { beats: SHORTEST, key, hz: n.hz, velocity });
    if (note && !kit) this.#open.set(name, note);
  }

  /** It is let go. @param {any} m @param {number} key */
  up(m, key) {
    this.#close(`${m.id}|${key}`, this.#heard());
  }

  /** @param {string} name @param {number} desk */
  #close(name, desk) {
    const n = this.#open.get(name);
    if (!n) return;
    this.#open.delete(name);
    n.beats = Math.max(SHORTEST, Math.round((desk - this.clock.offset - n.beat) * 1e4) / 1e4);
  }

  /** A pad plays sound `n`. @param {any} m @param {number} n */
  hit(m, n) {
    if (!this.writing || this.rig.visitors) return;
    this.#write(m, this.#now(Number(m.controls.snap)), { beats: STROKE, key: n, drum: PAD_DRUMS[n] ?? "rim", velocity: 0.8 });
  }

  /** A note that is still held lasts until now. */
  #held() {
    const now = this.#heard() - this.clock.offset;
    for (const n of this.#open.values()) n.beats = Math.max(SHORTEST, now - n.beat);
  }

  /** While it is changed by hand the first bar stays the first, also when its notes go (change). @type {number | null} */
  first = null;
  /** The silent bars before the first note, in beats: every view and every file begins with the first bar that has one. */
  get before() {
    if (this.first !== null) return this.first;
    let first = Infinity;
    for (const p of this.parts.values()) for (const n of p.notes) first = Math.min(first, n.beat);
    return first === Infinity ? 0 : Math.floor((first + STROKE / 2) / BAR) * BAR; // one that came a little early belongs to the bar it was meant for
  }

  /**
   * What is written, as `score@1`.
   * @param {readonly string[]} [ids] The parts wanted; left out, all.
   * @returns {import("@chethandvg/web-audio-kit/score.js").Score}
   */
  score(ids) {
    this.#held();
    const { before } = this;
    const from = Math.max(0, this.tempo.findLastIndex((s) => s.beat <= before));
    const tempo = this.tempo.slice(from).map((s) => ({ beat: Math.max(0, s.beat - before), bpm: s.bpm }));
    return {
      schema: "score@1",
      title: this.title || t("notes.title"),
      tempo: tempo.length ? tempo : [{ beat: 0, bpm: this.rig.bpm }],
      meter: [{ beat: 0, beats: BAR, unit: 4 }],
      length_beats: Math.max(BAR, Math.ceil((this.end - before) / BAR - 1e-6) * BAR),
      parts: [...this.parts.values()].filter((p) => p.notes.length && (!ids || ids.includes(p.id))).map((p) => ({
        name: p.name,
        role: p.role,
        notes: p.notes.map((n) => {
          const shared = { beat: Math.max(0, n.beat - before), beats: n.beats, velocity: n.velocity, pan: 0 };
          return n.drum ? { ...shared, drum: n.drum } : { ...shared, hz: /** @type {number} */ (n.hz), midi: midiOf(/** @type {number} */ (n.hz)) };
        }).sort((a, b) => a.beat - b.beat),
      })),
      made_by: { software: "patchdeck", version: "1" },
    };
  }

  /** The instruments of General MIDI for a file of these parts, by their names. @returns {Record<string, number>} */
  programs() {
    return Object.fromEntries([...this.parts.values()].flatMap((p) => { const n = PROGRAMS[p.sound || typeOf(p.module)]; return p.role !== "drums" && n !== undefined ? [[p.name, n]] : []; }));
  }

  /** A piece in place of what is written. One that is no piece is refused with an error (score.js). @param {unknown} source */
  take(source) {
    const score = readScore(/** @type {any} */ (source));
    this.writing = false;
    this.#empty();
    this.title = score.title;
    this.tempo = score.tempo.map((s) => ({ ...s }));
    for (const [i, p] of score.parts.entries()) {
      const id = `file:${i + 1}`;
      const notes = p.notes.filter((n) => n.velocity > 0).slice(0, MOST - this.count).map((n) => (n.drum ? { beat: n.beat, beats: n.beats, key: PAD_OF[n.drum], drum: n.drum, velocity: n.velocity } : { beat: n.beat, beats: n.beats, key: Math.round(midiOf(/** @type {number} */ (n.hz))), hz: n.hz, velocity: n.velocity }));
      if (!notes.length) continue;
      this.parts.set(id, { id, module: "", sound: "", name: p.name, role: p.role, notes });
      this.count += notes.length;
    }
    this.#changed();
  }

  /** The parts and the tempo as they stand, for a change; what a change gives is new, so these stay as they are. */
  get piece() {
    return { parts: [...this.parts.values()], tempo: this.tempo };
  }

  /** Takes the parts and the tempo after a change by hand. Whether there was room for them. @param {{ parts: any[], tempo?: { beat: number, bpm: number }[] }} piece @returns {boolean} */
  change({ parts, tempo = this.tempo }) {
    const count = parts.reduce((n, p) => n + p.notes.length, 0);
    if (count > MOST) return false;
    this.stop();
    [this.parts, this.tempo, this.count] = [new Map(parts.map((p) => [p.id, p])), tempo, count];
    this.#changed();
    return true;
  }

  /** What stands in it, to be kept. */
  keep() {
    this.#held();
    return this.count ? { title: this.title, tempo: this.tempo, parts: [...this.parts.values()] } : null;
  }
  /** What was kept, put back into an empty book. @param {any} kept */
  put(kept) {
    if (!kept || this.count || this.writing) return;
    this.title = String(kept.title ?? "");
    this.tempo = kept.tempo ?? [];
    this.parts = new Map((kept.parts ?? []).map((/** @type {Part} */ p) => [p.id, p]));
    this.count = [...this.parts.values()].reduce((n, p) => n + p.notes.length, 0);
    this.#changed();
  }
}
