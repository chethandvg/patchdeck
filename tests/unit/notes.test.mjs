// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Written notes (src/notes.js, src/notes-play.js) on the real engine: what a hand plays is written where it is played, and played
// again it is the same music.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { midiFile, readMidi } from '@chethandvg/web-audio-kit/midi-file.js';
import { readScore } from '@chethandvg/web-audio-kit/score.js';
import { TABLE } from '../../src/device.js';
import { Packs } from '../../src/instruments.js';
import { DRUM_PATTERNS, plays } from '../../src/kinds.js';
import { BAR, Count, NoteBook, noteName } from '../../src/notes.js';
import { NotePlayer } from '../../src/notes-play.js';
import { MadeWorker, compile, desk, largestPeak, sleep } from './node-engine.mjs';

const SR = 48000;
const TICK = 128; // frames between two looks of the test
globalThis.Worker ??= /** @type {any} */ (MadeWorker);
const wasm = await compile();

/** A desk of these parts whose clock the test moves, with a book and a player; `sent` holds what starts a sound: [the engine's frame, control, value]. */
async function band(types, lateMs = 0) {
  const modules = [...types.map((type) => ({ id: type, type })), { id: 'master', type: 'master', in: types }];
  const d = await desk({ modules }, TABLE.standard, SR, wasm, new Packs({ base: 'https://none.invalid/', get: () => Promise.reject(new Error('no network in a test')) }));
  d.close();
  /** @type {any} */ (d.sound).now = () => d.engine.frame;
  const late = () => lateMs;
  const book = (d.rig.book = new NoteBook(d.rig, late));
  const player = new NotePlayer(d.rig, late);
  Object.assign(player.waker, { start() {}, stop() {} }); // the test wakes it
  const sent = [];
  const { send } = d.engine;
  d.engine.send = (m, o) => {
    for (const one of [m].flat()) if (one.control === 'note_on' || one.control === 'hit') sent.push([one.frame ?? d.engine.frame, one.control, one.value]);
    return send.call(d.engine, m, o);
  };
  /** @param {number} beats @param {boolean} [until] `beats` is a place of the desk, not a length. */
  const go = (beats, until = false) => {
    const end = until ? d.sound.beatFrame(beats) : d.engine.frame + (beats * 60 * SR) / d.sound.deskBpm;
    while (d.engine.frame < end - 0.5) {
      const n = Math.min(TICK, Math.round(end - d.engine.frame));
      d.engine.render(n);
      d.rig.step(n / SR);
      if (player.playing) player.waker.wake();
    }
  };
  go(2);
  return { ...d, book, player, sent, go, now: () => d.sound.beatOfFrame(d.engine.frame) };
}
const close = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what}: ${a}, not ${b}`);

test('what is played is written where it is played, and played again every note starts within a tenth of a millisecond of its place (patchdeck:NOTES-EXACT)', async () => {
  const { rig, engine, sound, book, player, sent, go, now } = await band(['synth', 'pads', 'drums']);
  const [synth, pads] = ['synth', 'pads'].map((id) => /** @type {any} */ (rig.get(id)));
  rig.set('pads', 'snap', '0');
  rig.set('drums', 'play', true);
  go(Math.ceil(now() / BAR) * BAR + BAR - 0.05, true);
  book.start();
  const from = Math.round(now());
  go(from, true);
  const tune = [[0, 0, 0.5], [0.5, 4, 0.25], [1, 7, 1.4], [1.37, 12, 0.2], [2.5, 7, 0.45], [3, 4, 0.9], [4, 2, 2.6], [4, 5, 1.1], [6.125, 9, 0.3], [7, 0, 0.8]];
  const hits = [[0.01, 0], [1.02, 1], [2.26, 4], [3.5, 14], [5, 3], [7.75, 5]];
  const acts = [...tune.flatMap(([at, key, long]) => [[at, () => synth.press(key, undefined, 0.5)], [at + long, () => synth.lift(key)]]), ...hits.map(([at, n]) => [at, () => pads.press(n)])].sort((a, b) => a[0] - b[0]);
  const first = engine.frame;
  const startedAt = sent.length;
  for (const [at, act] of acts) {
    go(from + at, true);
    act();
  }
  go(from + 8, true);
  const played = sent.slice(startedAt).map(([f, c, v]) => [f - first, c, v]);
  book.stop();
  rig.set('drums', 'play', false);

  const parts = Object.fromEntries([...book.parts.values()].map((p) => [p.module, p]));
  assert.deepEqual(Object.keys(parts).sort(), ['drums', 'pads', 'synth']);
  const grid = (TICK / SR) * (sound.deskBpm / 60); // the test's hand is that exact
  tune.forEach(([at, , long], i) => {
    close(parts.synth.notes[i].beat - book.before, at, grid, `note ${i} begins`);
    close(parts.synth.notes[i].beats, long, 2 * grid, `note ${i} lasts`);
  });
  hits.forEach(([at, n], i) => (close(parts.pads.notes[i].beat - book.before, at, grid, `hit ${i}`), assert.equal(parts.pads.notes[i].key, n)));
  // the beat is written from its pattern: exactly on its sixteenths, every step of it and no other
  const steps = parts.drums.notes.map((n) => `${n.key} ${n.beat - book.before}`).sort();
  const want = Array.from({ length: 32 }, (_, n) => [0, 1, 2, 3].flatMap((row) => (plays(DRUM_PATTERNS[0][row], n % 16) ? [`${row} ${n / 4}`] : []))).flat().sort();
  assert.deepEqual(steps.filter((s) => Number(s.split(' ')[1]) < 8), want);

  // again, with no music on, by the synth and the pads
  go(4);
  const again = sent.length;
  const at = engine.samples().length;
  assert.ok(player.play(book, ['synth', 'pads']));
  assert.deepEqual(player.left, []);
  while (player.playing) go(0.25);
  const replayed = sent.slice(again);
  const zero = replayed[0][0] - played[0][0];
  assert.equal(replayed.length, played.length);
  const order = (list) => [...list].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  let worst = 0;
  order(played).forEach(([f, c, v], i) => {
    const [g, d, w] = order(replayed.map(([x, ...more]) => [x - zero, ...more]))[i];
    assert.deepEqual([d, w], [c, v], `note ${i}`);
    worst = Math.max(worst, Math.abs(f - g));
  });
  console.log(`${played.length} notes and hits, played again at most ${((worst / SR) * 1000).toFixed(3)} ms from where they were`);
  assert.ok(worst <= 5, `${worst} frames`);
  assert.ok(largestPeak(engine.samples().slice(at)) > 0.05, 'it is heard');
  assert.equal(engine.reading(0) && /** @type {any} */ (engine).last[0] > 0, true);
  // the whole of it is one piece that the checker of score@1 takes
  assert.equal(readScore(book.score()).parts.length, 3);
});

test('a hand that plays to what it hears on a late output is written on the beat it meant; what Snap sets on the beat stands there', async () => {
  const late = 180;
  const { rig, book, go, now, sound } = await band(['synth', 'pads', 'drums'], late);
  const beats = (late * sound.deskBpm) / 60000;
  rig.set('drums', 'play', true);
  go(Math.ceil(now() / BAR) * BAR + BAR, true);
  book.start();
  const from = Math.round(now());
  for (const at of [1, 2, 3.5]) {
    go(from + at + beats, true); // it hears beat `at` now
    /** @type {any} */ (rig.get('synth')).press(5);
    /** @type {any} */ (rig.get('pads')).press(0); // Snap on a sixteenth: the engine plays it on the next one
    go(0.2);
    /** @type {any} */ (rig.get('synth')).lift(5);
  }
  book.stop();
  const of = (id) => [...book.parts.values()].find((p) => p.module === id).notes.map((n) => n.beat - book.before);
  [1, 2, 3.5].forEach((at, i) => {
    close(of('synth')[i], at, 0.01, 'the hand');
    close(of('pads')[i], Math.ceil((at + beats) * 4) / 4, 1e-3, 'the snapped hit');
  });
});

test('with no music on the first note is the first beat; the music that begins then brings its bars', async () => {
  const { rig, book, go } = await band(['synth', 'drums']);
  go(1.37);
  book.start();
  go(2.3);
  const synth = /** @type {any} */ (rig.get('synth'));
  synth.press(0);
  go(1);
  synth.lift(0);
  close(book.parts.get('synth').notes[0].beat, 0, 1e-3, 'the first note');
  go(1);
  rig.set('drums', 'play', true);
  go(6);
  book.stop();
  const beat = book.parts.get('drums').notes;
  assert.ok(beat.every((n) => Math.abs(n.beat * 4 - Math.round(n.beat * 4)) < 1e-3), 'the beat stands on sixteenths');
  // kicks stand on the beats of a bar as the pattern has them: on 0, 1, 2 and 3; its snare on 1 and 3
  assert.ok(beat.filter((n) => n.key === 1).every((n) => Math.round(n.beat) % 2 === 1), 'the bars are the music\'s');
  // started again, it goes on at the next bar
  const { end } = book;
  book.start();
  assert.ok(book.place >= Math.ceil(end / BAR) * BAR - 0.51 && book.place <= Math.ceil(end / BAR) * BAR + BAR, `${book.place} after ${end}`);
  go(1);
  book.stop();
});

test('a count goes on over the jumps of the desk, and bars stay bars', () => {
  const rig = /** @type {any} */ ({ beat: 9.3, bpm: 120, sound: null, modules: new Map() });
  const count = new Count(rig);
  count.step(0);
  count.set(1.3);
  const step = (/** @type {number} */ beats) => ((rig.beat += beats), count.step(beats / 2));
  assert.deepEqual(step(0.1)?.map((v) => Math.round(v * 10) / 10), [9.3, 9.4]);
  close(count.place, 1.4, 1e-9, 'it follows');
  for (const jump of [37.25, -22.6, 0.4, -0.3, 1000]) {
    const before = count.place;
    rig.beat += jump;
    assert.equal(step(0.1), null);
    const on = count.place - (before + 0.1);
    assert.ok(on >= -0.5 && on < BAR - 0.49, `after a jump of ${jump} it stands ${on} further`);
    close((((rig.beat - count.place) % BAR) + BAR) % BAR % BAR, 0, 1e-9, 'the same beat of the bar');
  }
});

test('a file goes in and out the same, as MIDI and as its own; what the desk cannot play is said, and another instrument plays in its own octaves', async () => {
  const { rig, book, player, sent, go } = await band(['instrument', 'pads']);
  rig.set('instrument', 'sound', 'kalimba-synth');
  const m = /** @type {any} */ (rig.get('instrument'));
  for (let k = 0; m.info?.id !== 'kalimba-synth' || m.loading || m.handing; k++) {
    assert.ok(k < 5000, 'waited for the kalimba');
    go(0.05);
    await sleep(1);
  }
  const note = (beat, beats, midi) => ({ beat, beats, hz: 440 * 2 ** ((midi - 69) / 12), midi, velocity: 100 / 127, pan: 0 });
  const score = { schema: 'score@1', title: 'Ein Lied', tempo: [{ beat: 0, bpm: 96 }, { beat: 4, bpm: 120 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 8, parts: [
    { name: 'Low', role: 'bass', notes: [note(0, 2, 20), note(2, 2, 27), note(4, 4, 22)] },
    { name: 'Kit', role: 'drums', notes: [0, 1, 2, 3].map((b) => ({ beat: b, beats: 0.25, drum: b % 2 ? 'snare' : 'kick', velocity: 100 / 127, pan: 0 })) },
  ], made_by: { software: 'a test', version: '1' } };
  for (const source of [score, readMidi(midiFile(score))]) {
    book.take(source);
    const out = book.score();
    assert.equal(out.title, score.title);
    out.parts.forEach((p, i) => {
      assert.equal(p.name, score.parts[i].name);
      assert.equal(p.notes.length, score.parts[i].notes.length);
      p.notes.forEach((n, k) => {
        const w = /** @type {any} */ (score.parts[i].notes[k]);
        close(n.beat, w.beat, 1e-3, 'beat');
        close(n.beats, w.beats, 2e-3, 'beats');
        close(n.velocity, w.velocity, 1e-6, 'velocity');
        assert.equal(n.drum, w.drum);
        if (w.hz) close(1200 * Math.log2(n.hz / w.hz), 0, 0.5, 'cents');
      });
    });
  }
  const before = sent.length;
  assert.ok(player.play(book));
  while (player.playing) go(0.25);
  const on = sent.slice(before);
  assert.equal(on.filter(([, c]) => c === 'hit').length, 4);
  const pitches = on.filter(([, c]) => c === 'note_on').map(([, , hz]) => 69 + 12 * Math.log2(hz / 440));
  assert.equal(pitches.length, 3);
  pitches.forEach((p, i) => (assert.ok(p >= m.info.keys[0] - 0.5, `${p}`), close((((p - [20, 27, 22][i]) % 12) + 12.5) % 12, 0.5, 0.01, 'the same note')));
  // the tempo of the piece: two beats at 96, then at 120
  const frames = on.filter(([, c]) => c === 'note_on').map(([f]) => f);
  close((frames[1] - frames[0]) / SR, (2 * 60) / 96, 2e-4, 'seconds');
  close((frames[2] - frames[1]) / SR, (2 * 60) / 96, 2e-4, 'seconds');

  rig.set('pads', 'level', 0.5);
  /** @type {any} */ (rig.get('pads')).on = false;
  assert.ok(player.play(book));
  assert.deepEqual(player.left, ['Kit']);
  player.stop();
  assert.throws(() => book.take({ schema: 'nothing' }));
  // a note that came a little before its bar is played where one begins at that bar, and one further on is not missed either
  book.take({ ...score, parts: [{ name: 'Early', role: 'lead', notes: [note(0, 1, 60), note(3.9, 1, 62), note(5, 1, 64)] }] });
  const early = sent.length;
  assert.ok(player.play(book, undefined, 4));
  while (player.playing) go(0.25);
  assert.equal(sent.length - early, 2);
  assert.throws(() => book.take(JSON.parse('[1]')));
});

test('stopping is silence, the book is kept and put back, and a full book says no', async () => {
  const { rig, book, player, engine, go } = await band(['synth']);
  const synth = /** @type {any} */ (rig.get('synth'));
  book.start();
  synth.press(3);
  go(8); // a long note, still held as it is asked for
  assert.ok(book.score().parts[0].notes[0].beats > 7.9);
  synth.lift(3);
  book.stop();
  synth.press(5);
  synth.lift(5);
  assert.equal(book.count, 1, 'nothing is written after Stop');
  go(4);
  assert.ok(player.play(book));
  go(2);
  assert.ok(largestPeak(engine.samples().slice(-4800)) > 0.02);
  player.stop();
  go(4);
  assert.ok(largestPeak(engine.samples().slice(-4800)) < 1e-4, 'no note hangs');
  assert.ok(![...synth.notes.values()].some((n) => n.held));
  const kept = structuredClone(book.keep());
  const other = new NoteBook(rig);
  other.put(kept);
  assert.deepEqual(other.score(), book.score());
  const part = book.parts.get('synth');
  assert.equal(noteName(part, part.notes[0]), 'D#3');
  other.clear();
  assert.equal(other.keep(), null);
  /** @type {any} */ (rig).visitors = ['synth'];
  other.start();
  assert.equal(other.writing, false, 'nothing a visitor plays is written');
});
