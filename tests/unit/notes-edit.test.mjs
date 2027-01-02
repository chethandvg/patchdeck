// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Changing written notes (src/notes-edit.js, and the book's own side of it in src/notes.js): each change does what its key says and
// nothing else, and what was there comes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NoteBook, noteName, rowsOf } from '../../src/notes.js';
import { History, changeBars, copyBars, lasting, longer, louder, moved, placed, putBars, raised, removeBars, repeatBars, tidyBars } from '../../src/notes-edit.js';

const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const n = (beat, key = 60, beats = 1) => ({ beat, beats, key, hz: hz(key), velocity: 0.8 });
const d = (beat, drum = 'kick', key = 0) => ({ beat, beats: 0.25, key, drum, velocity: 0.8 });
const piece = (parts, tempo = [{ beat: 0, bpm: 100 }]) => ({ parts: Object.entries(parts).map(([id, notes]) => ({ id, name: id, notes })), tempo });
const says = (p) => Object.fromEntries(p.parts.map((x) => [x.id, x.notes.map((m) => `${m.beat}:${m.key}/${m.beats}`).join(' ')]));

test('one note: a step this way or that, from wherever it was played; never before the start, never without a length', () => {
  assert.deepEqual([1.02, 0.97, 0.1, 0].map((b) => [moved(n(b), 1).beat, moved(n(b), -1).beat]), [[1.25, 0.75], [1.25, 0.75], [0.25, 0], [0.25, 0]]);
  assert.deepEqual([0.93, 0.25, 2].map((b) => [longer(n(0, 60, b), 1).beats, longer(n(0, 60, b), -1).beats]), [[1.25, 0.75], [0.5, 0.25], [2.25, 1.75]]);
  assert.deepEqual([placed(n(3), -1).beat, lasting(n(0), 0).beats], [0, 0.25]);
  const up = raised(n(0, 69), 3);
  assert.equal(up.key, 72);
  assert.ok(Math.abs(up.hz - hz(72)) < 1e-9);
  // a piece tuned in pure ratios keeps them
  assert.ok(Math.abs(raised({ ...n(0), hz: 330 }, 12).hz - 660) < 1e-9);
  assert.deepEqual(raised(d(1), 5), d(1), 'a drum has no pitch');
  assert.deepEqual([louder(n(0), 2).velocity, louder(n(0), 0.01).velocity], [1, 0.1]);
});

test('bars of a whole piece are put in and taken out, and everything behind them moves, the tempo too; a note that rings into them is cut there', () => {
  const p = piece({ tune: [n(0), n(3.95, 62), n(5, 64), n(8, 65, 2)], drums: [d(4), d(8), d(9)], long: [n(2, 48, 4)] }, [{ beat: 0, bpm: 100 }, { beat: 8, bpm: 120 }]);
  const twice = repeatBars(p, 4, 8);
  assert.deepEqual(says(twice), { tune: '0:60/1 3.95:62/1 5:64/1 7.95:62/1 9:64/1 12:65/2', drums: '4:0/0.25 8:0/0.25 12:0/0.25 13:0/0.25', long: '2:48/4' });
  assert.deepEqual(twice.tempo, [{ beat: 0, bpm: 100 }, { beat: 12, bpm: 120 }]);
  const without = removeBars(p, 4, 8);
  assert.deepEqual(says(without), { tune: '0:60/1 4:65/2', drums: '4:0/0.25 5:0/0.25', long: '2:48/2' });
  assert.deepEqual(without.tempo, [{ beat: 0, bpm: 100 }, { beat: 4, bpm: 120 }]);
  assert.deepEqual(says(removeBars(twice, 4, 8)), { ...says(p), long: '2:48/2' }, 'put in and taken out again');
});

test('bars of one part: the other parts stay where they are, and so does what comes after', () => {
  const p = piece({ a: [n(0), n(4, 62), n(8, 64)], b: [n(0, 40), n(4, 41), n(8, 42)] });
  assert.deepEqual(says(removeBars(p, 4, 8, ['a'])), { a: '0:60/1 8:64/1', b: says(p).b });
  assert.deepEqual(says(repeatBars(p, 0, 4, ['a'])), { a: '0:60/1 4:60/1 8:64/1', b: says(p).b });
  const copy = copyBars(p, 0, 4, ['a']);
  assert.deepEqual(says(putBars(p, copy, 8)), { a: '0:60/1 4:62/1 8:60/1', b: says(p).b });
  assert.deepEqual(says(changeBars(p, 4, 8, ['b'], (m) => raised(m, 2))), { a: says(p).a, b: '0:40/1 4:43/1 8:42/1' });
});

test('on the beat: sixteenths, and triplets where somebody played triplets', () => {
  const p = piece({ a: [n(0.04, 60, 0.9), n(1.02, 62, 0.3), n(1.35, 64, 0.3), n(1.68, 65, 0.3), n(2.27, 67, 0.2), n(2.97, 69, 1.1)] });
  assert.equal(says(tidyBars(p, 0, 4)).a, '0:60/1 1:62/0.3333 1.3333:64/0.3334 1.6667:65/0.3333 2.25:67/0.25 3:69/1');
  assert.equal(says(tidyBars(p, 4, 8)).a, says(p).a, 'only the bars that are meant');
});

test('nothing is changed in place, so every state can come back; the oldest go first', () => {
  const p = piece({ a: [n(0), n(1, 62)] });
  const was = structuredClone(p);
  for (const act of [() => repeatBars(p, 0, 4), () => removeBars(p, 0, 4), () => tidyBars(p, 0, 4), () => changeBars(p, 0, 4, undefined, (m) => raised(m, 1)), () => putBars(p, copyBars(p, 0, 4), 4)]) act();
  assert.deepEqual(p, was);
  const h = new History({ steps: 3, notes: 1000 });
  for (let i = 0; i < 5; i++) h.keep({ ...p, i });
  assert.deepEqual([h.back().i, h.back().i, h.back().i, h.back()], [4, 3, 2, undefined]);
  const few = new History({ steps: 50, notes: 5 });
  for (let i = 0; i < 5; i++) few.keep({ ...p, i });
  assert.deepEqual([few.back().i, few.back().i, few.back()], [4, 3, undefined], 'two notes each, five at most');
});

test('the book takes a change whole, keeps its first bar while it is changed, and names the rows a note can go to', () => {
  const rig = /** @type {any} */ ({ modules: new Map(), bpm: 100, beat: 0 });
  const book = new NoteBook(rig);
  book.take({ schema: 'score@1', title: 'T', tempo: [{ beat: 0, bpm: 90 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 8, made_by: { software: 't', version: '1' }, parts: [
    { name: 'Tune', role: 'lead', notes: [[4, 62], [5, 66], [6, 69]].map(([beat, midi]) => ({ beat, beats: 1, hz: hz(midi), midi, velocity: 0.8, pan: 0 })) },
    { name: 'Beat', role: 'drums', notes: [{ beat: 4, beats: 0.25, drum: 'hat-open', velocity: 0.8, pan: 0 }] }] });
  assert.equal(book.before, 4);
  let changes = 0;
  book.addEventListener('change', () => (changes += 1));
  book.first = 0;
  assert.equal(book.before, 0);
  const [tune, beat] = book.piece.parts;
  assert.ok(book.change({ parts: [{ ...tune, notes: tune.notes.slice(1) }, beat] }));
  assert.deepEqual([book.count, changes, tune.notes.length], [3, 1, 3]);
  assert.equal(book.change({ parts: [{ ...tune, notes: Array.from({ length: 30001 }, () => n(0)) }] }), false, 'no room');
  assert.equal(book.count, 3);
  // D major: its own notes, from a little under the lowest to a little over the highest
  const rows = rowsOf(tune, { root: 2, minor: false }, false);
  assert.deepEqual(rows.map((r) => r.name), ['C#5', 'B4', 'A4', 'G4', 'F#4', 'E4', 'D4', 'C#4', 'B3']);
  for (const r of rows) assert.equal(noteName(tune, /** @type {any} */ (r.note)), r.name);
  const drums = rowsOf(beat, { root: 2, minor: false }, false);
  assert.ok(drums.length >= 8 && drums.some((r) => r.name === noteName(beat, beat.notes[0])));
  assert.equal(new Set(drums.map((r) => r.name)).size, drums.length);
  book.clear();
  assert.equal(book.first, null);
});
