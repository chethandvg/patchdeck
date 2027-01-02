// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Changes written notes. It knows no page, no desk and no words, so another program can change notes with it too. A note is as in
// `score@1`: its place and its length in beats, and its pitch (hz) or its drum; what else it has is kept. Notes are never changed in
// place: every change gives new ones, so that what was there can come back (History).
//   moved(n, by), lasting(n, beats), raised(n, by), onBeat(n)            one note
//   repeatBars, removeBars, copyBars, putBars, inBars                    bars of some parts of a piece
//   History                                                             what was there before each change

/** The step a note is moved, lengthened and set by (beats): a sixteenth. */
export const STEP = 0.25;
/** Places are kept to a ten-thousandth of a beat, as the book writes them. */
const near = (/** @type {number} */ v) => Math.round(v * 1e4) / 1e4;
/** A note this little before a bar was meant for it (beats). */
const EARLY = 0.125;

/** @typedef {{ beat: number, beats: number, velocity: number, hz?: number, midi?: number, key?: number, drum?: string }} Note */
/** @typedef {{ id?: string, name: string, notes: any[] }} Part */
/** @typedef {{ parts: Part[], tempo?: { beat: number, bpm: number }[] }} Piece */

/** To the next step that way, from wherever it was played. @param {number} at @param {number} way @param {number} [step] */
const stepped = (at, way, step = STEP) => near((way > 0 ? Math.floor(at / step + 0.5 + 1e-6) + way : Math.ceil(at / step - 0.5 - 1e-6) + way) * step);

/** Earlier or later by so many steps, never before the start. @template {Note} N @param {N} n @param {number} steps @returns {N} */
export const moved = (n, steps) => ({ ...n, beat: Math.max(0, stepped(n.beat, steps)) });
/** Set to a place. @template {Note} N @param {N} n @param {number} beat @returns {N} */
export const placed = (n, beat) => ({ ...n, beat: Math.max(0, near(beat)) });
/** Longer or shorter by so many steps, one at least. @template {Note} N @param {N} n @param {number} steps @returns {N} */
export const longer = (n, steps) => ({ ...n, beats: Math.max(STEP, stepped(n.beats, steps)) });
/** As long as this. @template {Note} N @param {N} n @param {number} beats @returns {N} */
export const lasting = (n, beats) => ({ ...n, beats: Math.max(STEP, near(beats)) });
/** Higher by so many semitones, lower with a minus; a drum has no pitch and stays. @template {Note} N @param {N} n @param {number} by @returns {N} */
export const raised = (n, by) => (n.hz === undefined ? n : { ...n, hz: n.hz * 2 ** (by / 12), ...(n.key !== undefined && { key: n.key + by }), ...(n.midi !== undefined && { midi: n.midi + by }) });
/** Louder or softer. @template {Note} N @param {N} n @param {number} times @returns {N} */
export const louder = (n, times) => ({ ...n, velocity: Math.round(Math.max(0.1, Math.min(1, n.velocity * times)) * 100) / 100 });

/**
 * On the beat: its beginning and its end on the nearest sixteenth, or on thirds of the beat where `thirds` says so.
 * @template {Note} N @param {N} n @param {boolean} [thirds] @returns {N}
 */
export function onBeat(n, thirds = false) {
  const on = thirds ? 3 : 4;
  const beat = near(Math.round(n.beat * on) / on);
  return { ...n, beat, beats: n.drum ? n.beats : Math.max(near(1 / on), near(Math.round((n.beat + n.beats) * on) / on - beat)) };
}

/** The notes that begin in the bars from `from` up to `to` (beats). @param {readonly Note[]} notes @param {number} from @param {number} to */
export const inBars = (notes, from, to) => notes.filter((n) => n.beat >= from - EARLY && n.beat < to - EARLY);

/** @param {Piece} piece @param {readonly string[] | undefined} ids @returns {(p: Part) => boolean} */
const chosen = (piece, ids) => (p) => !ids || ids.includes(p.id ?? p.name);
/** @param {Piece} piece @param {(p: Part) => any[]} act @param {(beat: number) => number} [time] What becomes of the tempo's steps. @returns {Piece} */
const each = (piece, act, time) => ({
  ...piece,
  parts: piece.parts.map((p) => ({ ...p, notes: act(p).sort((a, b) => a.beat - b.beat) })),
  ...(time && piece.tempo && { tempo: piece.tempo.map((s) => ({ ...s, beat: near(time(s.beat)) })).filter((s, i, all) => all[i + 1]?.beat !== s.beat) }),
});

/** Something done to every note that begins in these bars. @param {Piece} piece @param {number} from @param {number} to In beats. @param {readonly string[] | undefined} ids The parts; undefined: all. @param {(n: any, all: readonly any[]) => any} act */
export const changeBars = (piece, from, to, ids, act) => {
  const mine = chosen(piece, ids);
  return each(piece, (p) => {
    if (!mine(p)) return p.notes;
    const some = new Set(inBars(p.notes, from, to));
    return p.notes.map((n) => (some.has(n) ? act(n, [...some]) : n));
  });
};

/** Puts bars on the beat; a beat in which thirds fit clearly better than sixteenths is a triplet's and stays one. @param {Piece} piece @param {number} from @param {number} to @param {readonly string[]} [ids] */
export const tidyBars = (piece, from, to, ids) => changeBars(piece, from, to, ids, (n, all) => {
  const beat = Math.floor(n.beat + EARLY);
  const off = (/** @type {number} */ on) => all.filter((m) => Math.floor(m.beat + EARLY) === beat).map((m) => ({ inside: Math.abs(m.beat - Math.round(m.beat)) > 0.15, by: Math.abs(m.beat * on - Math.round(m.beat * on)) / on }));
  const [four, three] = [4, 3].map((on) => off(on).reduce((s, m) => s + m.by, 0));
  return onBeat(n, off(3).filter((m) => m.inside).length >= 2 && three < 0.5 * four);
});

/** What stands in some bars, to be put elsewhere. @param {Piece} piece @param {number} from @param {number} to @param {readonly string[]} [ids] @returns {{ beats: number, notes: Record<string, any[]> }} */
export const copyBars = (piece, from, to, ids) => ({
  beats: to - from,
  notes: Object.fromEntries(piece.parts.filter(chosen(piece, ids)).map((p) => [p.id ?? p.name, inBars(p.notes, from, to).map((n) => ({ ...n, beat: near(n.beat - from) }))])),
});

/** Puts what was copied at a place, instead of what stood there. @param {Piece} piece @param {ReturnType<typeof copyBars>} copy @param {number} at */
export const putBars = (piece, copy, at) =>
  each(piece, (p) => {
    const notes = copy.notes[p.id ?? p.name];
    if (!notes) return p.notes;
    const gone = new Set(inBars(p.notes, at, at + copy.beats));
    return [...p.notes.filter((n) => !gone.has(n)), ...notes.map((n) => ({ ...n, beat: Math.max(0, near(n.beat + at)) }))];
  });

/** The bars once more, right behind them. Of a whole piece what follows moves on; of some parts alone it is played instead of what follows, so that the parts stay together. @param {Piece} piece @param {number} from @param {number} to @param {readonly string[]} [ids] */
export function repeatBars(piece, from, to, ids) {
  const copy = copyBars(piece, from, to, ids);
  if (ids) return putBars(piece, copy, to);
  const by = to - from;
  const later = each(piece, (p) => p.notes.map((n) => (n.beat >= to - EARLY ? { ...n, beat: near(n.beat + by) } : n)), (beat) => (beat >= to ? beat + by : beat));
  return putBars(later, copy, to);
}

/** The bars go. Of a whole piece what follows moves up; of some parts alone they are silent there. @param {Piece} piece @param {number} from @param {number} to @param {readonly string[]} [ids] */
export function removeBars(piece, from, to, ids) {
  const mine = chosen(piece, ids);
  const by = to - from;
  const without = (/** @type {any[]} */ notes) => {
    const gone = new Set(inBars(notes, from, to));
    return notes.filter((n) => !gone.has(n)).map((n) => {
      const end = n.beat + n.beats;
      // one that sounds on into them ends where they began, or goes on in what follows
      return n.beat < from && end > from ? { ...n, beats: near(Math.max(from, ids ? from : end - by) - n.beat) } : n;
    });
  };
  if (ids) return each(piece, (p) => (mine(p) ? without(p.notes) : p.notes));
  return each(piece, (p) => without(p.notes).map((n) => (n.beat >= to - EARLY ? { ...n, beat: near(n.beat - by) } : n)), (beat) => (beat >= to ? beat - by : Math.min(beat, from)));
}

/** What was there before each change, newest last. */
export class History {
  /** @type {any[]} */
  #was = [];
  /** @param {{ steps?: number, notes?: number }} [most] How many changes it holds, and how many notes in all. */
  constructor({ steps = 60, notes = 400_000 } = {}) {
    this.most = { steps, notes };
  }
  get size() {
    return this.#was.length;
  }
  /** @param {any} state With `parts`; it is never changed afterwards. */
  keep(state) {
    this.#was.push(state);
    const many = (/** @type {any} */ s) => s.parts.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + p.notes.length, 0);
    let all = this.#was.reduce((n, s) => n + many(s), 0);
    while (this.#was.length > this.most.steps || (all > this.most.notes && this.#was.length > 1)) all -= many(this.#was.shift());
  }
  /** What was there before the last change, which is forgotten; undefined where there is none. */
  back() {
    return this.#was.pop();
  }
  clear() {
    this.#was = [];
  }
}
