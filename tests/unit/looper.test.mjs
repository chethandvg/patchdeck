// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The looper (desk 7): its sound half on the real engine (web-audio-kit's WebAssembly in Node), the page following
// its takes and turns from the readings, and its rules on the demo desk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLEAR_GAP_MS, CLEAR_MS, LOOP_BARS, deskBpmOf, followLoop } from '../../src/kinds.js';
import { TABLE, loopBars, loopRoom } from '../../src/device.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../desks.mjs';
import { HALVES, blocksNeeded, sumsOf } from '../../src/sound.js';
import { LOOPER_DESK, NodeEngine, desk, sleep, until } from './node-engine.mjs';

const SR = 48000;
const blocksOf = (sound, id) => sound.made.get(id)?.blocks ?? [];

/**
 * The looper's desk on the real engine, its room made, with the engine's and the page's timers stopped: the test
 * renders (`go`, the page stepping every 800 frames, a sixtieth of a second, unless `steps` is false) and so picks
 * the order of renders and page steps.
 */
async function driven() {
  const d = await desk(LOOPER_DESK);
  await d.sound.loading;
  const looper = /** @type {any} */ (d.rig.get('looper'));
  await until(() => looper.ready, 3000, "the looper's room");
  d.close();
  const step = () => d.rig.step(1 / 60);
  const go = (frames, steps = true) => {
    for (let left = frames; left > 0; left -= 800) {
      d.engine.render(Math.min(800, left));
      if (steps) step();
    }
  };
  /** Renders until `ok()`, at most `frames`; else fails, saying what the page held. */
  const until_ = (ok, frames, what) => {
    for (let n = 0; !ok(); n += 800) {
      if (n > frames) throw new Error(`no ${what} after ${frames} frames: the page holds ${looper.layers.map((l) => l.state).join() || 'no layer'}`);
      go(800);
    }
  };
  const block = blocksOf(d.sound, 'looper')[0];
  const layers = () => looper.layers.map((l) => l.state).join();
  return { ...d, looper, block, step, go, until: until_, layers, inEngine: () => d.engine.reading(block).state };
}

test('the looper is one engine block with its level and Play; desk 7 counts it, and one gain that sums its three inputs', () => {
  assert.deepEqual(HALVES.looper.chain, ['looper']);
  assert.deepEqual(HALVES.looper.values(/** @type {any} */ ({ on: true, controls: { level: 0.6, playing: false } })), [[0, 'on', 1], [0, 'level', 0.6], [0, 'play', 0]]);
  assert.deepEqual(HALVES.looper.values(/** @type {any} */ ({ on: false, controls: { level: 2, playing: true } })), [[0, 'on', 0], [0, 'level', 1], [0, 'play', 1]]);
  const seven = blocksNeeded(setupOf(7));
  const without = blocksNeeded({ modules: setupOf(7).modules.filter((m) => m.type !== 'looper') });
  assert.equal(seven.loopers, 1);
  assert.equal(seven.gains - without.gains, 1, "the gain that sums the looper's three inputs");
  // two a channel, the master's, one a crossfader side (A and C, B and D), two that sum the second effects unit's four
  // inputs, and the looper's
  assert.equal(seven.gains, 14);
  // every row holds a looper, and the lengths that fit its room: 8 bars down to 60 BPM (standard), 120 BPM (small)
  for (const row of Object.values(TABLE)) assert.equal(row.loopers, 1);
  assert.deepEqual([loopBars(loopRoom(TABLE.standard, SR), 60, SR), loopBars(loopRoom(TABLE.small, SR), 120, SR), loopBars(loopRoom(TABLE.small, SR), 60, SR)], [LOOP_BARS, LOOP_BARS, [1, 2, 4]]);
});

test("the looper on the desk: made with its room, fed by the players summed, heard beside them; a bar recorded from the desk's next bar, an overdub, undo and clear, followed by the page", async (t) => {
  const { engine, rig, sound, close } = await desk(LOOPER_DESK);
  try {
    await sound.loading;
    const looper = /** @type {any} */ (rig.get('looper'));
    await until(() => looper.ready, 3000, "the looper's room");
    // its block reads the sum of the pads and the drums (a gain) and the synth; the second effects unit reads the players' sum and the looper
    const [block] = blocksOf(sound, 'looper');
    /** The gain that sums module `id`'s inputs into its first input (sound.js, sumsOf). @param {string} id */
    const sumOf = (id) => blocksOf(sound, /** @type {string} */ (sumsOf(id, rig.get(id).inputs, 2).ports[0]))[0];
    const sum = sumOf('looper');
    assert.equal(sound.blocks.blocks[block].kind, 'looper');
    assert.deepEqual(sound.blocks.inputs(block), [sum, blocksOf(sound, 'synth')[0]]);
    assert.deepEqual(sound.blocks.inputs(sum), [blocksOf(sound, 'pads')[0], blocksOf(sound, 'drums')[0]]);
    assert.deepEqual(sound.blocks.inputs(blocksOf(sound, 'fx:2')[0]), [sumOf('fx:2'), block]);
    assert.equal(engine.x.eng_loop_room(block), Math.round(TABLE.standard.loopSeconds * SR) + 2);
    // the drum machine plays; one bar is recorded from the desk's next bar
    rig.set('drums', 'play', true);
    rig.set('looper', 'bars', 1);
    assert.match(looper.record(), /recording 1 bar from the next bar/);
    assert.match(looper.overdub(), /the first recording is still waiting or running/, 'an Overdub during the first take says so');
    await until(() => looper.layers[0]?.from >= 0, 3000, 'the take\'s first frame');
    const from = looper.layers[0].from;
    // the take begins on the first frame of a bar of the desk's clock (a whole multiple of 4 beats, its frame rounded up)
    const out = engine.reading(0);
    const per = (60 * SR) / sound.deskBpm;
    const beat = out.position + (from - out.frame) / per;
    const bar = Math.round(beat / 4) * 4;
    assert.equal(from, Math.ceil(out.frame + (bar - out.position) * per - 1e-6), `the take began on frame ${from}, beat ${beat}`);
    await until(() => looper.layers[0].state === 'heard', 8000, 'the first layer heard');
    assert.ok(looper.turnAt > from, 'its turns run on');
    await until(() => engine.reading(block).rms > 1e-4, 3000, 'the loop heard');
    t.diagnostic(`take on frame ${from} (beat ${beat.toFixed(6)}); loop heard from frame ${looper.turnAt}`);
    // an overdub records the next turn and is heard from the one after; refusals are said
    assert.match(looper.record(), /a loop is there/);
    assert.match(looper.overdub(), /layer 2 records the next turn/);
    assert.match(looper.overdub(), /one is waiting or running already/);
    await until(() => looper.layers[1]?.state === 'recording', 8000, 'the overdub recording');
    assert.ok(looper.layers[1].from > from);
    await until(() => looper.layers[1].state === 'heard', 8000, 'the overdub heard');
    // undo takes the newest away; Clear asks for a second press, then the loop ends in the engine too
    assert.match(looper.undo(), /layer 2 taken away/);
    assert.equal(looper.layers.length, 1);
    assert.match(looper.clear(), /press Clear again/);
    await sleep(CLEAR_GAP_MS);
    assert.match(looper.clear(), /the loop is cleared/);
    await until(() => engine.reading(block).position === -1, 3000, 'no loop in the engine');
    assert.equal(looper.layers.length, 0);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test("the loop keeps the tempo it was recorded at when the desk's clock moves, which the module's words compare it with", async () => {
  const { rig, sound, close } = await desk(LOOPER_DESK);
  try {
    const looper = /** @type {any} */ (rig.get('looper'));
    await until(() => looper.ready, 3000, "the looper's room");
    rig.set('looper', 'bars', 1);
    looper.record();
    await until(() => looper.layers[0]?.state === 'heard', 8000, 'the loop heard');
    assert.equal(looper.loopBpm, sound.deskBpm);
    // the desk's clock follows a deck; here it is moved as a deck would move it
    sound.deskBpm = 126;
    sound.engine.send({ block: 0, control: 'tempo', value: 126 });
    rig.step(1 / 60);
    assert.equal(deskBpmOf(rig), 126);
    assert.equal(looper.loopBpm, 120, 'the loop keeps the tempo it was recorded at');
  } finally {
    close();
  }
});

test('a looper that is not made yet carries nothing: a module made before it never takes its inputs in its place', async () => {
  // The second effects unit first in the list: it is made before the looper, and must not hear the players a second time.
  const modules = [...LOOPER_DESK.modules];
  const at = (id) => modules.findIndex((m) => m.id === id);
  modules.splice(at('looper'), 0, ...modules.splice(at('fx:2'), 1));
  assert.ok(at('fx:2') < at('looper'));
  const { engine, rig, sound, close } = await desk(1);
  try {
    const sent = [];
    const send = engine.send.bind(engine);
    engine.send = (messages, options) => (sent.push(...[messages].flat()), send(messages, options));
    rig.load({ name: 'fx before the looper', modules });
    await sound.follow();
    const fx2 = blocksOf(sound, 'fx:2')[0];
    const looper = blocksOf(sound, 'looper')[0];
    const heard = sent.filter((m) => m.block === fx2 && m.control === 'in_b').map((m) => m.value);
    assert.deepEqual(heard.filter((v) => v !== -1 && v !== looper), [], `the effects unit's second input took ${heard}`);
    const sumOf = (/** @type {string} */ id) => blocksOf(sound, /** @type {string} */ (sumsOf(id, rig.get(id).inputs, 2).ports[0]))[0];
    assert.deepEqual(sound.blocks.inputs(fx2), [sumOf('fx:2'), looper]);
    assert.equal(engine.x.eng_refused(), 0);
    // going back to desk 6 removes the looper into nothing: the master hears the players once, through its sums
    rig.load(setupOf(6));
    await sound.follow();
    assert.ok(!sound.blocks.blocks[looper].present);
    const master = blocksOf(sound, 'master')[0];
    assert.deepEqual(sound.blocks.inputs(master), [sumOf('master'), blocksOf(sound, 'synth')[0]]);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('on the demo desk the looper plays its rules on the made-up signal: Record waits for a loop to be cleared, a take records one turn, four layers at most, Clear takes two presses', async () => {
  const rig = new Rig(LOOPER_DESK);
  const looper = /** @type {any} */ (rig.get('looper'));
  // 3 s of the desk at 124 BPM: past at least one bar of 1.94 s, so past a turn of a 1-bar loop
  const turn = () => {
    for (let i = 0; i < 60 * 3; i += 1) rig.step(1 / 60);
  };
  rig.set('drums', 'play', true); // the made-up drums give it something to hear
  assert.equal(looper.layers.length, 2, 'two layers to start with, so the ring is not empty');
  assert.match(looper.record(), /a loop is there/);
  // Clear takes two presses, the second a new one: one that comes within CLEAR_GAP_MS (a held key, a bounce) is not counted
  assert.match(looper.clear(), /press Clear again/);
  assert.match(looper.clear(), /press Clear again/);
  assert.equal(looper.layers.length, 2);
  looper.clearing = performance.now() - CLEAR_GAP_MS;
  assert.match(looper.clear(), /the loop is cleared/);
  rig.set('looper', 'bars', 1);
  assert.match(looper.record(), /recording 1 bar from the next bar/);
  assert.equal(looper.layers[0].state, 'waiting');
  turn(); // a bar at 124 BPM is 1.94 s: the take began and ended
  turn();
  assert.equal(looper.layers[0].state, 'heard');
  assert.ok(Math.max(...looper.layers[0].low, ...looper.layers[0].high) > 0, 'its picture holds the sound it heard');
  for (const n of [2, 3, 4]) {
    assert.match(looper.overdub(), new RegExp(`layer ${n} records the next turn`));
    turn();
    turn();
  }
  assert.deepEqual(looper.layers.map((l) => l.state), ['heard', 'heard', 'heard', 'heard']);
  assert.match(looper.overdub(), /holds 4 layers/);
  assert.match(looper.undo(), /layer 4 taken away/);
  rig.power('looper', false);
  assert.match(looper.overdub(), /switched off/);
  // a second press of Clear clears only within CLEAR_MS of the first
  assert.match(looper.clear(), /press Clear again/);
  looper.clearing = performance.now() - CLEAR_MS - 1;
  assert.match(looper.clear(), /press Clear again/, `after ${CLEAR_MS} ms the first press is forgotten`);
});

test("switched off just after a take ended in the engine, before a reading of it reached the page: the page keeps the layer the engine keeps, and Undo takes it away in both", async () => {
  const { engine, rig, sound, looper, block, go, step, until, layers, inEngine } = await driven();
  rig.set('drums', 'play', true);
  rig.set('looper', 'bars', 1);
  step();
  assert.match(looper.record(), /recording 1 bar/);
  until(() => looper.layers[0]?.state === 'recording', 400_000, 'take recording');
  const from = looper.layers[0].from;
  const turn = Math.round((4 * 60 * 48000) / sound.deskBpm);
  // the engine runs 20 ms past the take's end with no page step: the page still shows it recording
  while (engine.frame < from + turn + 960) go(128, false);
  const before = layers();
  rig.power('looper', false);
  step();
  go(48000);
  // the engine kept the layer (its take had ended, so Off cancelled nothing): so does the page
  assert.deepEqual([before, layers(), inEngine()], ['recording', 'heard', 1]);
  rig.power('looper', true);
  step();
  go(9600);
  assert.ok(engine.reading(block).rms > 1e-4, 'on again, the loop is heard');
  assert.match(looper.undo(), /layer 1 taken away/);
  go(9600);
  assert.deepEqual([layers(), inEngine(), engine.reading(block).position], ['', 0, -1]);
  assert.equal(engine.x.eng_refused(), 0);
});

test('Undo then Overdub at once with four layers: the page refuses the Overdub while the layer taken away fades out, and the page and the engine keep the same layers', async () => {
  const { engine, rig, looper, go, step, until, layers, inEngine } = await driven();
  rig.set('drums', 'play', true);
  rig.set('looper', 'bars', 1);
  step();
  looper.record();
  until(() => looper.layers[0]?.state === 'heard', 600_000, 'first layer heard');
  for (const n of [2, 3, 4]) {
    assert.match(looper.overdub(), new RegExp(`layer ${n} records the next turn`));
    until(() => looper.layers[n - 1]?.state === 'heard', 600_000, `layer ${n} heard`);
  }
  // both before the next block: the engine would refuse the Overdub (the undone layer still holds its place)
  const said = [looper.undo(), looper.overdub()];
  assert.match(said[0], /layer 4 taken away/);
  assert.match(said[1], /still fading out; try again in a moment/);
  go(9600);
  assert.deepEqual([layers(), inEngine()], ['heard,heard,heard', 3]);
  assert.match(looper.overdub(), /layer 4 records the next turn/);
  go(9600);
  assert.deepEqual([layers(), inEngine()], ['heard,heard,heard,waiting', -4]);
  assert.match(looper.undo(), /the recording is cancelled/);
  go(9600);
  assert.match(looper.undo(), /layer 3 taken away/);
  go(9600);
  assert.deepEqual([layers(), inEngine()], ['heard,heard', 2]);
  assert.equal(engine.x.eng_refused(), 0);
});

test("when the device gives the looper no memory for its layers, the page says so instead of making room for ever", async () => {
  const made = NodeEngine.prototype.room;
  // as the audio thread answers when memory runs out: the room there is (none)
  NodeEngine.prototype.room = async function (block) {
    return this.x.eng_loop_room(block);
  };
  const { rig, close } = await desk(LOOPER_DESK);
  try {
    const looper = /** @type {any} */ (rig.get('looper'));
    await until(() => looper.ready, 3000, "the looper's answer");
    rig.set('looper', 'bars', 1);
    assert.deepEqual([looper.room, looper.short, looper.fits], [0, true, []]);
    assert.match(looper.record(), /this device gave its layers no memory: no length fits/);
  } finally {
    NodeEngine.prototype.room = made;
    close();
  }
});

test('a take the engine cancels by itself is said, with why; one the page took away is not said again', () => {
  const take = (state) => ({ state, from: -1 });
  const looper = (over) => ({ on: true, bars: 8, fits: [1, 2, 4], layers: [take('waiting')], controls: { bars: 8 }, turnAt: -1, loopBpm: 120, ...over });
  // the desk went to 59 BPM, where 8 bars no longer fit the room: the engine's reading keeps no layer
  assert.equal(followLoop(looper({}), -1, 1000, 0, 59), 'the recording is cancelled: 8 bars no longer fit at 59.0 BPM');
  assert.equal(followLoop(looper({ on: false }), -1, 1000, 0, 120), 'the recording is cancelled: Loops is off');
  // an overdub's take dropped (two layers heard, the third waiting): the reading keeps two
  assert.equal(followLoop(looper({ fits: LOOP_BARS, layers: [take('heard'), take('heard'), take('waiting')] }), 500, 1000, 2, 120), 'the recording is cancelled');
  // the page's own Undo took the take away before it asked: nothing more is said
  assert.equal(followLoop(looper({ layers: [] }), -1, 1000, 0, 120), '');
  // a reading that keeps the take says nothing
  assert.equal(followLoop(looper({}), 4000, 1000, -1, 120), '');
});
