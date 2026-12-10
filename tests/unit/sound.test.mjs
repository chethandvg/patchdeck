// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rig and its sound half on the real engine (WebAssembly, in Node): the engine's blocks follow
// the rig through levels 1 and 2, the controls arrive, the readings fill module.out, a deck plays
// and stops at its end, and changing the level while a deck plays makes no click.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainOf } from '@chethandvg/design-system/core.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { Sound, TrackDeck } from '../../src/sound.js';
import { TABLE } from '../../src/device.js';
import { NodeEngine, compile, largestStep, sleep, tone, until } from './node-engine.mjs';

const SR = 48000;
const row = TABLE.standard;

async function desk(level = 1) {
  const wasm = await compile();
  const engine = (await NodeEngine.create(wasm, { sampleRate: SR })).run();
  const rig = new Rig(setupOf(level), { makeDeck: (m, r) => new TrackDeck(m, r) });
  const sound = new Sound({ ctx: /** @type {any} */ ({ sampleRate: SR }), engine: /** @type {any} */ (engine), wasm, row });
  await sound.attach(rig);
  const tick = setInterval(() => rig.step(1 / 60), 5);
  return { engine, rig, sound, close: () => (clearInterval(tick), engine.stop()) };
}

const blocksOf = (sound, id) => sound.made.get(id)?.blocks ?? [];
const power = (r) => (r ? r.low ** 2 + r.mid ** 2 + r.high ** 2 : 0);

test('level 1: a deck through the master (gain, limiter) to the output', async () => {
  const { sound, close } = await desk(1);
  try {
    const [deck] = blocksOf(sound, 'deck:A');
    const [gain, limiter] = blocksOf(sound, 'master');
    const b = sound.blocks;
    assert.equal(b.blocks[deck].kind, 'deck');
    assert.deepEqual([b.blocks[gain].kind, b.blocks[limiter].kind], ['gain', 'limiter']);
    assert.deepEqual(b.inputs(gain), [deck, -1]);
    assert.deepEqual(b.inputs(limiter), [gain, -1]);
    assert.deepEqual(b.inputs(0), [limiter, -1]);
    assert.equal(b.value(gain, 'gain'), gainOf(0.5));
    assert.equal(b.value(limiter, 'on'), 1);
  } finally {
    close();
  }
});

test('a loaded track plays, its place moves, the master level and power arrive, the deck stops at the end', async () => {
  const { engine, rig, sound, close } = await desk(1);
  try {
    const a = rig.get('deck:A');
    const master = rig.get('master');
    await sound.load(a, tone(440, 60), { id: 't1', title: 'Tone' });
    assert.equal(a.deck.track.loaded, true);
    assert.equal(a.deck.track.columns, 60 * 40);
    a.play(true);
    await sleep(40);
    const first = engine.reading(blocksOf(sound, 'deck:A')[0]).position;
    await sleep(40);
    const second = engine.reading(blocksOf(sound, 'deck:A')[0]).position;
    assert.ok(second > first, `the place moves (${first} -> ${second})`);
    assert.ok(master.out.mid > 0.8, `the master's mid band is lit (${master.out.mid})`);
    rig.set('master', 'level', 1);
    assert.equal(sound.blocks.value(blocksOf(sound, 'master')[0], 'gain'), gainOf(1));
    rig.power('master', false);
    await sound.follow();
    assert.equal(sound.blocks.value(blocksOf(sound, 'master')[0], 'gain'), 0);
    await sleep(30);
    assert.ok(power(engine.reading(0)) < 1e-12, 'a master switched off is silent');
    rig.power('master', true);
    await sound.follow();
    a.deck.seek(a.deck.track.beats - 0.5); // half a second before the end: the deck stops by itself there
    await until(() => a.deck.ended, 5000, 'the end of the track');
    assert.equal(a.deck.playing, false);
    assert.equal(sound.blocks.value(blocksOf(sound, 'deck:A')[0], 'play'), 0);
  } finally {
    close();
  }
});

test('levels 1 -> 2 -> 1 while a deck plays: the blocks follow and nothing clicks', async (t) => {
  const { engine, rig, sound, close } = await desk(1);
  try {
    await sound.load(rig.get('deck:A'), tone(440, 120), { id: 'a', title: 'A' });
    rig.get('deck:A').play(true);
    await sleep(30);
    const before2 = engine.frame;
    rig.load(setupOf(2));
    await sound.follow();
    const after2 = engine.frame;
    const [cross] = blocksOf(sound, 'cross');
    const [deckA] = blocksOf(sound, 'deck:A');
    const [deckB] = blocksOf(sound, 'deck:B');
    const [gain] = blocksOf(sound, 'master');
    assert.deepEqual(sound.blocks.inputs(cross), [deckA, deckB]);
    assert.deepEqual(sound.blocks.inputs(gain), [cross, -1]);
    await sleep(20);
    const before1 = engine.frame;
    rig.load(setupOf(1));
    await sound.follow();
    const after1 = engine.frame;
    assert.equal(sound.made.has('cross'), false);
    assert.equal(sound.made.has('deck:B'), false);
    assert.deepEqual(sound.blocks.inputs(gain), [deckA, -1]);
    assert.equal(sound.blocks.blocks[cross].present, false);
    await sleep(20);
    const x = engine.samples();
    const own = 2 * 0.5 * Math.sin((Math.PI * 440) / SR); // the tone's own largest step
    const steady = largestStep(x, before2 - 4800, before2);
    const up = largestStep(x, before2 - 64, after2 + 960);
    const down = largestStep(x, before1 - 64, after1 + 960);
    assert.ok(steady > 0.9 * own && steady < 1.1 * own, `the tone plays through (${steady} against ${own})`);
    // A straight 5 ms glide adds at most peak/240 to a step (web-audio-kit's NO-CLICK bound).
    const bound = own + (2 * 0.5) / 240;
    t.diagnostic(`tone's own step ${own.toFixed(5)}, steady ${steady.toFixed(5)}, level 1 to 2 ${up.toFixed(5)} (${(up / own).toFixed(3)} times), level 2 to 1 ${down.toFixed(5)} (${(down / own).toFixed(3)} times), bound ${bound.toFixed(5)}`);
    assert.ok(up <= bound, `level 1 to 2: largest step ${up} within ${bound}`);
    assert.ok(down <= bound, `level 2 to 1: largest step ${down} within ${bound}`);
    assert.equal(engine.x.eng_refused(), 0, 'the engine refused nothing');
  } finally {
    close();
  }
});

test('the crossfader: A only, B only, and the curve', async (t) => {
  const { engine, rig, sound, close } = await desk(2);
  try {
    await sound.load(rig.get('deck:A'), tone(100, 120, 0.5), { id: 'a', title: 'Low' });
    await sound.load(rig.get('deck:B'), tone(6000, 120, 0.5), { id: 'b', title: 'High' });
    rig.get('deck:A').play(true);
    rig.get('deck:B').play(true);
    rig.set('cross', 'value', 0);
    await sleep(40);
    let r = engine.reading(0);
    t.diagnostic(`A only: low ${r.low.toFixed(4)}, high ${r.high.toExponential(2)}`);
    assert.ok(r.low > 0.2 && r.high < 1e-3, `A only: low ${r.low}, high ${r.high}`);
    rig.set('cross', 'value', 1);
    await sleep(40);
    r = engine.reading(0);
    t.diagnostic(`B only: low ${r.low.toExponential(2)}, high ${r.high.toFixed(4)}`);
    assert.ok(r.high > 0.2 && r.low < 1e-3, `B only: low ${r.low}, high ${r.high}`);
    rig.set('cross', 'value', 0.5);
    rig.set('cross', 'curve', 'sharp');
    assert.equal(sound.blocks.value(blocksOf(sound, 'cross')[0], 'curve'), 1);
    await sleep(40);
    r = engine.reading(0);
    // sharp keeps both decks at full level in the middle; each tone's RMS is 0.354
    assert.ok(Math.abs(r.low - 0.354) < 0.03 && Math.abs(r.high - 0.354) < 0.03, `sharp, middle: low ${r.low}, high ${r.high}`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the limiter holds a loud mix under full scale, and the master says it is limiting', async (t) => {
  const { engine, rig, sound, close } = await desk(1);
  try {
    await sound.load(rig.get('deck:A'), tone(200, 120, 1), { id: 'a', title: 'Loud' });
    rig.get('deck:A').play(true);
    rig.set('master', 'level', 1); // +3 dB on a full-scale tone
    await sleep(60);
    const from = engine.out.length;
    await sleep(40);
    const peak = engine.out.slice(from).reduce((m, p) => Math.max(m, ...p.map(Math.abs)), 0);
    t.diagnostic(`a full-scale 200 Hz tone at +3 dB: output peak ${peak.toFixed(5)}`);
    assert.ok(peak <= 1, `peak ${peak}`);
    rig.step(1 / 60);
    assert.equal(rig.get('master').limiting, true);
    rig.set('master', 'limit', false);
    rig.set('master', 'level', 0.5);
    await sleep(40);
    rig.step(1 / 60);
    assert.equal(rig.get('master').limiting, false);
  } finally {
    close();
  }
});
