// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the sound workshop has in hand (src/workshop-edit.js): pieces cut out and kept, always in seconds of what is there now; what
// helps a recording; its picture; and the Work that comes of it, done here on a small sound (web-audio-kit's own tests measure the steps).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Kept, SHAPE, look, renderWork, soundOf } from '@chethandvg/web-audio-kit/workshop.js';
import { LOUD, MAIN, begin, cutOut, helped, keepOnly, lengthOf, other, shapeOf, withoutLong, workOf } from '../../src/workshop-edit.js';

const pieces = (w) => w.pieces.map((p) => [p.from, p.to].map((v) => Math.round(v * 1000) / 1000));
const whole = begin({ seconds: 20 });

test('pieces are cut out and kept by what is there now, again and again; nothing is changed in place, and something always stays', () => {
  const one = cutOut(whole, 5, 8);
  assert.deepEqual(pieces(one), [[0, 5], [8, 20]]);
  const two = cutOut(one, 4, 6); // over the cut: 4 to 5, and 8 to 9 of the recording
  assert.deepEqual(pieces(two), [[0, 4], [9, 20]]);
  assert.equal(lengthOf(two), 15);
  assert.deepEqual(pieces(keepOnly(two, 3, 6)), [[3, 4], [9, 11]]);
  assert.deepEqual(pieces(cutOut(two, 0, 4)), [[9, 20]]);
  assert.equal(cutOut(two, 0, 15), two, 'all of it cannot go');
  assert.equal(keepOnly(two, 3, 3.01), two);
  assert.deepEqual(pieces(whole), [[0, 20]]);
  let w = whole;
  for (let i = 0; i < 50; i++) w = cutOut(w, 0.2 * i, 0.2 * i + 0.1);
  assert.ok(Math.abs(lengthOf(w) - 15) < 1e-6);
});

test('long pauses get short, also in what was cut already', () => {
  const seen = { seconds: 20, pauses: [[0, 1.5], [6, 10], [14, 14.8]] };
  const short = withoutLong(whole, seen);
  assert.deepEqual(pieces(short), [[1.25, 6.25], [9.75, 20]]);
  assert.deepEqual(pieces(withoutLong(cutOut(whole, 2, 7), seen)), [[1.25, 2], [9.75, 20]]);
  assert.equal(withoutLong(short, seen), short, 'nothing left to do');
});

test('what was heard in a recording decides what helps it', () => {
  const to = (advice, hum = 0, pauses = 3) => helped(whole, { advice, hum, pauses: Array(pauses).fill([0, 1]) });
  assert.deepEqual(to([]), whole);
  assert.deepEqual([to(['hum'], 60).hum, to(['noise']).clean, to(['uneven']).even], [60, 0.5, 0.6]);
  assert.deepEqual([to(['quiet']).loud, to(['quiet'], 0, 0).loud, to(['over']).loud], ['speech', 'music', 'speech']);
  assert.deepEqual(to(['clipped', 'pauses']), whole, 'no key mends a top that is cut off, and pauses are the person’s');
});

test('the picture shows what is there now', () => {
  const shape = Float32Array.from({ length: 20 / SHAPE }, (_, i) => (i * SHAPE < 10 ? 0.25 : 0.75));
  assert.deepEqual(shapeOf(whole, shape, 4, 0, 20), [0.25, 0.25, 0.75, 0.75]);
  const cut = cutOut(whole, 0, 10.1);
  assert.deepEqual(shapeOf(cut, shape, 4, 0, lengthOf(cut)), [0.75, 0.75, 0.75, 0.75]);
  assert.deepEqual(shapeOf(whole, shape, 3, 9, 12), [0.25, 0.75, 0.75], 'a closer look');
});

test('the work is what was asked for and no more: nothing asked, nothing done', () => {
  const rate = 16000;
  const x = Float32Array.from({ length: 12 * rate }, (_, i) => ((i / rate) % 4 < 2.6 ? 0.1 * Math.sin(i * 0.2) : 0) + 0.001 * Math.sin(i * i));
  const sources = (id) => soundOf([id === MAIN ? x : x.subarray(0, 5 * rate)], rate);
  const done = (w, how) => { const sink = new Kept(); return { ...renderWork(workOf(w, how), { sources, sink }), x: sink.channels }; };
  const start = begin(look(sources(MAIN)));
  assert.deepEqual(done(start).x[0], x);
  assert.equal(workOf(start).finish, null);
  const all = { ...cutOut(start, 4, 6), clean: 0.5, hum: 50, high: 3, even: 0.5, loud: /** @type {const} */ ('speech'), after: [other('b', 'B', 5)], under: other('b', 'B', 5, true), fade: 4 };
  const made = done(all);
  assert.equal(made.seconds, lengthOf(all, true));
  assert.ok(Math.abs(made.after.loudness - LOUD.speech) < 0.3, `${made.after.loudness} LUFS`);
  assert.deepEqual(workOf(all).tracks.map((t) => [t.name, t.under]), [[MAIN, undefined], ['b', undefined], ['b under', MAIN]]);
  // as it was: the pieces alone, as long as they are
  assert.deepEqual(workOf(all, { bare: true }), { tracks: [{ name: MAIN, clips: all.pieces.map((p) => ({ ...p })), steps: [] }] });
  for (const alone of [{ low: -3 }, { even: 0.4 }, { fade: 3 }, { hum: 60 }]) assert.equal(workOf({ ...start, ...alone }).finish?.peak, -1);
});
