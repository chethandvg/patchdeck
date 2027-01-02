// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Plays written notes (notes.js) again, on the desk's own instruments and pads: their keys light as they did, a friend hears them
// too, and a hand can play along. While music is on, the notes go with it, from its next bar and in its tempo; with none on, in
// the tempo they were written in.
//   play(book, ids, from), stop()
//   sound(part, note)   one note alone, for a moment
//   place     where it is now, in beats of the book, as it is heard; playing; left: the parts nothing on the desk can play
// Each note is sent to the engine a tenth of a second early with the frame it belongs on, so that a busy page is not heard.

import { Waker } from "@chethandvg/web-audio-kit/clocks.js";
import { DRUM_KEYS, Steps, midiOf } from "@chethandvg/web-audio-kit/score.js";
import { SOUNDS } from "./instruments.js";
import { BAR, PAD_OF, musicOn } from "./notes.js";

/** Before the first note, in seconds: time for it to reach the engine. */
const LEAD = 0.15;
/** A note this much before a bar was meant for it (beats): it is played where one begins there. */
const EARLY = 0.125;
/** Later than this (seconds) a note is left out instead of played. */
const LATE = 0.05;

/** @typedef {{ m: any, key: number, hz: number, pad: number }} Target what plays a note: a key of a module, or (pad over -1) a pad */

/**
 * What of the desk plays a part: the module it was played on, where that is still there; else another that can. Null: none.
 * @param {import("./rig.js").Rig} rig @param {import("./notes.js").Part} part @param {Set<string>} taken The modules other parts play on.
 * @returns {((n: import("./notes.js").Note) => Target | null) | null}
 */
export function playerOf(rig, part, taken) {
  const all = /** @type {any[]} */ ([...rig.modules.values()]).filter((m) => m.on);
  const isKit = (/** @type {any} */ m) => m.type === "instrument" && SOUNDS[m.info?.id]?.tuned === "kit";
  const keys = all.filter((m) => m.sound && (m.type !== "instrument" || m.info) && !isKit(m));
  const own = all.find((m) => m.id === part.module && (m.type !== "instrument" || m.info?.id === part.sound));
  if (part.role === "drums") {
    if (own && isKit(own)) return (n) => ({ m: own, key: n.key, hz: rig.sound?.noteHz(n.key) ?? 0, pad: -1 });
    const pads = all.find((m) => m.type === "pads");
    if (pads) return (n) => ({ m: pads, key: -1, hz: 0, pad: own?.type === "pads" ? n.key : PAD_OF[/** @type {import("./notes.js").Drum} */ (n.drum)] });
    const kit = all.find(isKit);
    return kit ? (n) => { const key = DRUM_KEYS[/** @type {import("./notes.js").Drum} */ (n.drum)]; return { m: kit, key, hz: rig.sound?.noteHz(key) ?? 0, pad: -1 }; } : null;
  }
  const m = own ?? keys.find((x) => !taken.has(x.id)) ?? keys[0];
  if (!m) return null;
  taken.add(m.id);
  const [low, high] = m.info?.keys ?? [0, 127];
  return (n) => {
    let midi = midiOf(/** @type {number} */ (n.hz));
    // another instrument may not reach so low or so high: it plays the note in its nearest octave
    while (midi < low - 0.5) midi += 12;
    while (midi > high + 0.5) midi -= 12;
    return { m, key: m.keyOf(Math.round(midi)), hz: 440 * 2 ** ((midi - 69) / 12), pad: -1 };
  };
}

export class NotePlayer extends EventTarget {
  playing = false;
  /** The names of the parts that nothing on the desk can play. @type {string[]} */
  left = [];
  /** @type {{ beat: number, on: boolean, to: Target, velocity: number, n: any, at: number }[]} `n`: of a beginning the note that sounds, of an end its beginning */
  #events = [];
  #next = 0;
  #end = 0;
  /** The place at which it began, and with music on the desk's beat that is; else the frame, and the seconds of a beat. */
  #from = 0;
  #desk = 0;
  /** @type {{ frame: number, steps: Steps } | null} */
  #own = null;
  /** What sounds now. @type {Set<{ to: Target, n: any, at: number }>} */
  #held = new Set();

  /** @param {import("./rig.js").Rig} rig @param {() => number} [lateMs] How late what the engine plays is heard (ms). */
  constructor(rig, lateMs = () => 0) {
    super();
    this.rig = rig;
    this.lateMs = lateMs;
    this.waker = new Waker(() => this.#pump());
  }

  get #sound() {
    return /** @type {any} */ (this.rig.sound);
  }

  /** The engine's frame of a place. @param {number} place */
  #frame(place) {
    const s = this.#sound;
    return this.#own ? Math.round(this.#own.frame + (this.#own.steps.seconds(place) - this.#own.steps.seconds(this.#from)) * s.ctx.sampleRate) : s.beatFrame(this.#desk + place - this.#from);
  }

  /** Where it is, as it is heard. */
  get place() {
    const s = this.#sound;
    if (!this.playing || !s) return this.#from;
    const frame = s.now() - (this.lateMs() / 1000) * s.ctx.sampleRate;
    return this.#own ? this.#own.steps.place(this.#own.steps.seconds(this.#from) + (frame - this.#own.frame) / s.ctx.sampleRate) : this.#from + s.beatOfFrame(frame) - this.#desk;
  }

  /**
   * Plays what stands in the book from `from` on.
   * @param {import("./notes.js").NoteBook} book @param {readonly string[]} [ids] The parts; left out, all. @param {number} [from] In beats.
   * @returns {boolean} Whether anything is played.
   */
  play(book, ids, from = book.before) {
    this.stop();
    const s = this.#sound;
    if (!s) return false;
    const parts = [...book.parts.values()].filter((p) => p.notes.length && (!ids || ids.includes(p.id)));
    /** @type {Set<string>} */
    const taken = new Set();
    // those whose own module is there choose first
    const players = new Map([...parts].sort((a, b) => Number(this.rig.modules.has(b.module)) - Number(this.rig.modules.has(a.module))).map((p) => [p.id, playerOf(this.rig, p, taken)]));
    this.left = parts.filter((p) => !players.get(p.id)).map((p) => p.name);
    /** @type {any[]} */
    const events = [];
    for (const p of parts) {
      const player = players.get(p.id);
      if (!player) continue;
      for (const n of p.notes) {
        if (n.beat < from - EARLY) continue;
        const to = player(n);
        if (!to) continue;
        const on = { beat: n.beat, on: true, to, velocity: Math.min(to.m.hardest?.() ?? 1, n.velocity / 0.8), n: null, at: 0 };
        events.push(on);
        if (to.pad < 0) events.push({ beat: n.beat + n.beats, on: false, to, velocity: 0, n: on, at: 0 });
      }
    }
    if (!events.length) return false;
    this.#events = events.sort((a, b) => a.beat - b.beat || Number(a.on) - Number(b.on));
    this.#next = 0;
    this.#from = from;
    this.#end = this.#events[this.#events.length - 1].beat;
    const soon = s.now() + LEAD * s.ctx.sampleRate;
    this.#own = musicOn(this.rig) ? null : { frame: soon, steps: new Steps(book.tempo.length ? book.tempo.map((x) => [x.beat, 60 / x.bpm]) : [[0, 60 / this.rig.bpm]]) };
    const bar = ((from % BAR) + BAR) % BAR;
    this.#desk = Math.ceil((s.beatOfFrame(soon) - bar) / BAR - 1e-6) * BAR + bar;
    this.playing = true;
    this.dispatchEvent(new Event("change"));
    this.waker.start();
    return true;
  }

  /** One note alone, for a moment: to hear what it is. @param {import("./notes.js").Part} part @param {import("./notes.js").Note} note */
  sound(part, note) {
    const s = this.#sound;
    const to = s && playerOf(this.rig, part, new Set())?.(note);
    if (!to) return;
    if (to.pad >= 0) return void s.hit(to.m, to.pad, undefined, true);
    const n = to.m.sound(to.key, to.hz, Math.min(to.m.hardest?.() ?? 1, note.velocity / 0.8));
    if (n) setTimeout(() => to.m.hush(to.key, n), 280);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.waker.stop();
    const s = this.#sound;
    for (const { to, n, at } of this.#held) to.m.hush(to.key, n, Math.max(at + 1, s?.now() ?? 0));
    this.#held.clear();
    this.#events = [];
    this.dispatchEvent(new Event("change"));
  }

  #pump() {
    const s = this.#sound;
    if (!this.playing || !s) return;
    const now = s.now();
    const until = now + (this.waker.ahead / 1000) * s.ctx.sampleRate;
    while (this.#next < this.#events.length) {
      const e = this.#events[this.#next];
      const frame = this.#frame(e.beat);
      if (frame > until) break;
      this.#next += 1;
      const { to } = e;
      if (e.on) {
        // a place the music jumped over, or a page that slept: what is long past is not played in one burst
        if (frame < now - LATE * s.ctx.sampleRate || !this.rig.modules.has(to.m.id)) continue;
        if (to.pad >= 0) this.#sound.hit(to.m, to.pad, Math.round(frame), true);
        else {
          e.n = to.m.sound(to.key, to.hz, e.velocity, Math.round(frame));
          e.at = Math.round(frame);
          if (e.n) this.#held.add(e);
        }
      } else if (this.#held.delete(e.n)) to.m.hush(to.key, e.n.n, Math.max(e.n.at + 1, Math.round(frame)));
    }
    if (this.#next >= this.#events.length && now > this.#frame(this.#end)) this.stop();
  }
}
