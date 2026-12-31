// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The deck's level 5 parts (form 5): cue points, loops and Keep key. On the made-up signal: the
// kind's rules (where a cue point or a loop goes, halving and doubling within their range, the device's
// limit of key-kept decks). On the real engine (WebAssembly, in Node), on a desk of two form-5 decks with
// the level 4 strip: a loop of a beat repeats exactly where the beat grid says with no click, a cue
// point is jumped to, Keep key keeps the pitch at 8 % faster, and the cue points go to the page to keep.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUE_POINTS, LOOP_BEATS, LOOP_RANGE, Rig, beatOf, rateOf, secondsOf, wrapLoop } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { Sound, TrackDeck } from '../../src/sound.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { NodeEngine, compile, largestStep, sleep, tone, until } from './node-engine.mjs';

const SR = 48000;

/** Level 4's desk (two decks, each with its strip) with form-5 decks. */
const level5Desk = () => ({ ...setupOf(4), modules: setupOf(4).modules.map((m) => (m.type === 'deck' ? { ...m, form: 5 } : m)) });

test('the deck kind: eight cue points on the beat, a jump, Clear; loops from the grid, by hand, halved, doubled, left; the limit of key-kept decks', () => {
  const rig = new Rig(level5Desk());
  const a = rig.get('deck:A');
  const kept = [];
  const named = [];
  rig.addEventListener('cues', (e) => kept.push(e.detail.cues));
  rig.addEventListener('cues', (e) => named.push(e.detail.track));
  assert.equal(a.cues.length, CUE_POINTS);
  a.deck.seek(10.4);
  assert.equal(a.mark(2), 'set');
  assert.equal(a.cues[2], secondsOf(a.deck, 10)); // on the beat: the made-up track has a grid
  assert.deepEqual(kept.at(-1), a.cues);
  assert.equal(named.at(-1), null, 'a made-up track names no track, so the page keeps no list for it');
  a.deck.seek(30);
  assert.equal(a.mark(2), 'went');
  assert.equal(a.deck.beat, 10);
  assert.equal(a.clearMark(2), true);
  assert.equal(a.clearMark(2), false);
  assert.equal(a.cues[2], null);
  a.setCues([1.5, 'x', null, 4]);
  assert.deepEqual(a.cues, [1.5, null, null, 4, null, null, null, null]);
  // A loop of 4 beats from the beat at or before the place; ¼ from the quarter beat before it.
  a.deck.seek(17.6);
  let loop = a.loopBeats(4);
  assert.ok(Math.abs(beatOf(a.deck, loop.from) - 17) < 1e-9 && Math.abs(beatOf(a.deck, loop.to) - 21) < 1e-9 && loop.on && loop.beats === 4);
  loop = a.loopBeats(0.25);
  assert.ok(Math.abs(beatOf(a.deck, loop.from) - 17.5) < 1e-9 && Math.abs(beatOf(a.deck, loop.to) - 17.75) < 1e-9);
  // Halved and doubled within the range; the length keys stay lengths, a hand loop stays one.
  for (let i = 0; i < 8; i++) loop = a.loopScale(0.5);
  assert.ok(Math.abs(loop.beats - LOOP_RANGE[0]) < 1e-12, `${loop.beats}`);
  for (let i = 0; i < 12; i++) loop = a.loopScale(2);
  assert.ok(Math.abs(loop.beats - LOOP_RANGE[1]) < 1e-12);
  // wherever the loop starts, half of 4 beats is 2 beats and twice that 4 again: the length keys light by it, and a lesson asks for it
  for (let at = 0; at < 60; at += 1) {
    a.deck.seek(at + 0.4);
    a.loopBeats(4);
    assert.deepEqual([a.loopScale(0.5).beats, a.loopScale(2).beats], [2, 4], `from beat ${at}`);
  }
  assert.equal(a.loopOn(false).on, false);
  assert.equal(a.loopOn(true).on, true);
  // By hand: In takes the exact place, Out the end, before In nothing.
  a.deck.seek(40.3);
  loop = a.loopIn();
  assert.equal(loop.on, false);
  assert.equal(a.loopOut(), null, 'Out at the start itself is no loop');
  a.deck.seek(43.1);
  loop = a.loopOut();
  assert.ok(loop.on && loop.beats === null && Math.abs(beatOf(a.deck, loop.to) - 43.1) < 1e-9 && Math.abs(beatOf(a.deck, loop.from) - 40.3) < 1e-9);
  // A cue point outside an active loop leaves the loop as it jumps.
  a.setCues([secondsOf(a.deck, 5)]);
  a.mark(0);
  assert.equal(a.loop.on, false);
  // Keep key within the device's limit.
  rig.keepKeyDecks = 1;
  assert.equal(a.keepKey(true), true);
  assert.equal(rig.get('deck:B').keepKey(true), false);
  assert.equal(rig.get('deck:B').controls.keep, false);
  assert.equal(a.keepKey(false), true);
  assert.equal(rig.get('deck:B').keepKey(true), true);
  assert.deepEqual(LOOP_BEATS, [0.25, 0.5, 1, 2, 4, 8, 16]);
});

test('one list of cue points per track: two decks with the same track show and keep the same points; the loop wrap is one rule', () => {
  const rig = new Rig(level5Desk());
  const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
  const kept = [];
  rig.addEventListener('cues', (e) => kept.push(e.detail));
  // The same real track (one with an id) on both decks; made-up tracks have none and stay apart.
  a.deck.track.id = 'same';
  b.deck.track = a.deck.track;
  assert.equal(b.twinCues()?.length, CUE_POINTS);
  a.deck.seek(4);
  assert.equal(a.mark(0), 'set');
  b.deck.seek(8);
  assert.equal(b.mark(1), 'set');
  assert.deepEqual(a.cues, b.cues, 'both decks show the same points');
  assert.ok(a.cues[0] != null && a.cues[1] != null, `${a.cues}`);
  assert.deepEqual(kept.at(-1).cues, a.cues, 'the list kept for the track has both points');
  assert.equal(b.clearMark(0), true);
  assert.equal(a.cues[0], null);
  // A deck alone with its track has no twin.
  b.deck.track = { ...a.deck.track, id: 'other' };
  assert.equal(b.twinCues(), null);
  // The made-up deck and the real one wrap a loop by the same rule.
  const loop = { from: secondsOf(a.deck, 16), to: secondsOf(a.deck, 20) };
  assert.equal(wrapLoop(a.deck, loop, 19.5), 19.5);
  assert.ok(Math.abs(wrapLoop(a.deck, loop, 21) - 17) < 1e-9);
  assert.ok(Math.abs(wrapLoop(a.deck, loop, 29.5) - 17.5) < 1e-9);
});

/** A desk of two form-5 decks with the level 4 strip on the real engine, as the page has it. */
async function desk() {
  const wasm = await compile();
  const row = TABLE.standard;
  const engine = (await NodeEngine.create(wasm, { sampleRate: SR, limits: engineLimits(row, SR) })).run();
  const rig = new Rig(level5Desk(), { makeDeck: (m, r) => new TrackDeck(m, r) });
  rig.keepKeyDecks = row.keepKeyDecks;
  const sound = new Sound({ ctx: /** @type {any} */ ({ sampleRate: SR }), engine: /** @type {any} */ (engine), wasm, row });
  await sound.attach(rig);
  const tick = setInterval(() => rig.step(1 / 60), 5);
  return { engine, rig, sound, close: () => (clearInterval(tick), engine.stop()) };
}

/** An analysis with a beat grid at `bpm` from the track's start, as track-analysis gives one (peaks left flat). */
const gridded = (bpm, seconds) => ({ tempo: { bpm, grid: { first_beat: 0, bpm, bar_beat: 0 }, readings: [{ bpm, grid: { first_beat: 0, bpm, bar_beat: 0 } }], chosen: -1 }, key: null, peaks: new Float32Array(3 * Math.ceil(seconds * 10)), pps: 10 });

/** The frequency of `x` (one channel) over [from, to), from its rising zero crossings. */
function frequency(x, from, to) {
  const at = [];
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) at.push(i - 1 + x[i - 1] / (x[i - 1] - x[i]));
  return ((at.length - 1) / (at.at(-1) - at[0])) * SR;
}

test('on the engine: a loop of a beat holds the place in it exactly and wraps with no click; a cue jump; Keep key keeps the pitch at 8 % faster', async () => {
  const { engine, rig, sound, close } = await desk();
  try {
    const a = rig.get('deck:A');
    const block = sound.made.get('deck:A').blocks[0];
    // 441 Hz: a beat at 120 bpm (24 000 frames) ends at another phase than it starts.
    await sound.load(a, tone(441, 30), { id: 'a', title: 'Tone' }, /** @type {any} */ (gridded(120, 30)));
    assert.equal(a.deck.grid, true);
    a.play(true);
    await sleep(60);
    a.deck.seek(8.2);
    await sleep(60);
    // The engine here renders 0.1 s on every tick of a timer, so how far the deck has played in those 60 ms
    // depends on how often the system's timer fires (on Windows 1 to 16 ms): the loop is checked against the
    // beat the deck is at when it is set, which the jump must have reached (beat 8.2 and on).
    const at = a.deck.beat;
    const loop = a.loopBeats(1);
    assert.ok(at >= 8.2 - 1e-9 && at < 12, `the deck at beat ${at} after the jump to 8.2`);
    assert.equal(sound.blocks.value(block, 'loop'), 1);
    assert.equal(sound.blocks.value(block, 'loop_in'), loop.from * SR);
    assert.equal(sound.blocks.value(block, 'loop_out'), loop.to * SR);
    assert.deepEqual([loop.from, loop.to], [Math.floor(at) / 2, Math.floor(at) / 2 + 0.5]); // the beat at or before the place to the next, at 120 bpm (beat 8: 4 s to 4.5 s)
    const start = engine.frame;
    let lowest = Infinity;
    let highest = 0;
    await until(() => {
      const p = engine.reading(block)?.position ?? 0;
      if (engine.frame > start + SR / 2) [lowest, highest] = [Math.min(lowest, p), Math.max(highest, p)];
      return engine.frame > start + 3 * SR;
    }, 15000, 'three seconds of the loop');
    assert.ok(lowest >= loop.from * SR - 240 && highest < loop.to * SR, `the place stays in the loop: ${lowest} to ${highest}`);
    // no click across the wraps: the largest step stays within the tone's own step and a 5 ms crossfade's
    const own = 2 * 0.5 * Math.sin((Math.PI * 441) / SR);
    const step = largestStep(engine.samples(), start + SR / 2, start + 3 * SR);
    assert.ok(step <= own + (2 * 0.5) / 240, `largest step ${step} over ${own + 1 / 240}`);
    // A cue point set in the loop, the loop left, then a jump back to it.
    assert.equal(a.mark(0), 'set');
    a.loopOn(false);
    await until(() => sound.blocks.value(block, 'loop') === 0);
    await sleep(300);
    const before = engine.reading(block).position / SR;
    assert.ok(before > a.cues[0] + 0.5, `played on past the cue point: ${before}`);
    // every reading from the jump on (the engine renders faster than real time here)
    const seen = [];
    const off = engine.on('r', () => seen.push(engine.reading(block).position / SR));
    assert.equal(a.mark(0), 'went');
    const sent = engine.frame;
    await until(() => engine.frame > sent + SR / 2, 5000, 'half a second after the jump');
    off();
    assert.ok(seen.some((at) => at >= a.cues[0] && at < a.cues[0] + 0.05), `a reading just after the cue point (${a.cues[0]} s): ${seen.slice(0, 8).map((v) => v.toFixed(3)).join(' ')}`);
    // Keep key at 8 % faster: the tone stays at 441 Hz (the plain speed change gives 476.3 Hz).
    rig.set('deck:A', 'tempo', 1);
    assert.equal(rateOf(1), 1.08);
    assert.equal(a.keepKey(true), true);
    assert.equal(sound.blocks.value(block, 'keep'), 1);
    await sleep(200);
    const from = engine.frame;
    await until(() => engine.frame > from + SR, 10000, 'a second with Keep key');
    const kept = frequency(engine.samples(), from, from + SR);
    assert.ok(Math.abs(1200 * Math.log2(kept / 441)) < 1, `with Keep key: ${kept} Hz`);
    a.keepKey(false);
    await sleep(100);
    const then = engine.frame;
    await until(() => engine.frame > then + SR, 10000, 'a second without');
    const moved = frequency(engine.samples(), then, then + SR);
    assert.ok(Math.abs(moved - 441 * 1.08) < 0.5, `without Keep key: ${moved} Hz`);
  } finally {
    close();
  }
});
