// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rig and its sound half on the real engine (WebAssembly, in Node): the engine's blocks follow
// the rig through levels 1, 2 and 3, the controls arrive, the readings fill module.out, a deck plays
// and stops at its end, and changing the level while a deck plays makes no click.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainOf } from '@chethandvg/design-system/core.js';
import { Rig } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { HALVES, Sound, TrackDeck } from '../../src/sound.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { LIGHT_FLOOR_DB, lightOfLevel } from '../../src/levels.js';
import { cutoffOf, filterControl } from '../../src/response.js';
import { NodeEngine, compile, largestStep, sleep, tone, until } from './node-engine.mjs';

const SR = 48000;

/** A desk at `level` on the real engine, with the limits of a row of the device table, as the page has them. */
async function desk(level = 1, row = TABLE.standard) {
  const wasm = await compile();
  const engine = (await NodeEngine.create(wasm, { sampleRate: SR, limits: engineLimits(row, SR) })).run();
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

// --- level 3: the channel strip (EQ, filter, channel) ----------------------------------------------

const STRIP = { 'eq:A': ['split'], 'filter:A': ['filter'], 'ch:A': ['gain', 'gain'], 'eq:B': ['split'], 'filter:B': ['filter'], 'ch:B': ['gain', 'gain'] };
const dbOf = (x) => 20 * Math.log10(x);
const largestPeak = (x, from, to) => x.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('levels 2 -> 3 -> 2 while a deck plays: the strips follow the rig, block by block, and nothing clicks', async (t) => {
  const { engine, rig, sound, close } = await desk(2);
  try {
    await sound.load(rig.get('deck:A'), tone(440, 120), { id: 'a', title: 'A' });
    rig.get('deck:A').play(true);
    await sleep(60);
    const at3 = engine.frame;
    rig.load(setupOf(3));
    await sound.follow();
    const done3 = engine.frame;
    const b = sound.blocks;
    for (const [id, kinds] of Object.entries(STRIP)) assert.deepEqual(blocksOf(sound, id).map((k) => b.blocks[k].kind), kinds, id);
    for (const deck of ['A', 'B']) {
      const [split] = blocksOf(sound, `eq:${deck}`);
      const [filter] = blocksOf(sound, `filter:${deck}`);
      const [trim, level] = blocksOf(sound, `ch:${deck}`);
      assert.deepEqual([b.inputs(split)[0], b.inputs(filter)[0], b.inputs(trim)[0], b.inputs(level)[0]], [blocksOf(sound, `deck:${deck}`)[0], split, filter, trim], deck);
    }
    const [cross] = blocksOf(sound, 'cross');
    assert.deepEqual(b.inputs(cross), [blocksOf(sound, 'ch:A')[1], blocksOf(sound, 'ch:B')[1]]);
    // At rest the strip leaves the sound as it was: the filter in the middle, Gain and Level at 0 dB.
    assert.deepEqual([b.value(blocksOf(sound, 'filter:A')[0], 'filter'), b.value(blocksOf(sound, 'ch:A')[0], 'gain'), b.value(blocksOf(sound, 'ch:A')[1], 'gain')], [0, 1, 1]);
    await sleep(60);
    const at2 = engine.frame;
    rig.load(setupOf(2));
    await sound.follow();
    const done2 = engine.frame;
    for (const id of Object.keys(STRIP)) assert.equal(sound.made.has(id), false, id);
    assert.deepEqual(b.inputs(cross), [blocksOf(sound, 'deck:A')[0], blocksOf(sound, 'deck:B')[0]]);
    assert.equal(b.blocks.filter((x) => x.present).length, 6, 'the output, two decks, the crossfader, the master gain and limiter');
    await sleep(40);
    const x = engine.samples();
    // The bound of web-audio-kit's no-click test: the sound's own largest step, measured where it is
    // steady, plus 2 · its peak / the glide (240 frames at 48 kHz).
    const own = largestStep(x, at3 - 9600, at3 - 64);
    const bound = own + (2 * largestPeak(x, at3 - 9600, at3)) / 240;
    const up = largestStep(x, at3 - 64, done3 + 960);
    const down = largestStep(x, at2 - 64, done2 + 960);
    t.diagnostic(`own step ${own.toFixed(5)}, bound ${bound.toFixed(5)}; level 2 to 3 (frames ${at3} to ${done3}) ${up.toFixed(5)} (${(up / bound).toFixed(3)} of the bound), level 3 to 2 (frames ${at2} to ${done2}) ${down.toFixed(5)} (${(down / bound).toFixed(3)})`);
    assert.ok(own > 0.01, 'the tone plays through');
    assert.ok(up <= bound, `level 2 to 3: ${up} > ${bound}`);
    assert.ok(down <= bound, `level 3 to 2: ${down} > ${bound}`);
    assert.equal(engine.x.eng_refused(), 0, 'the engine refused nothing');
  } finally {
    close();
  }
});

/** A mono tone (half the memory of a stereo one). */
const monoTone = (hz, seconds, level) => ({ sampleRate: SR, channels: [tone(hz, seconds, level).channels[0]] });

/**
 * One change of the level while the engine plays, measured on the output's left channel as
 * web-audio-kit's no-click test measures: the largest step from 64 frames before the change to
 * 960 after it, over the bound of the sound before and after (its own largest step plus 2 · its
 * peak / the 240 frames of a glide); and the loudest sample on the way, over the louder of before
 * and after, in the same bound (and in dB).
 */
async function change(engine, rig, sound, level) {
  const at = engine.frame;
  rig.load(setupOf(level));
  await sound.follow();
  const done = engine.frame;
  await until(() => engine.frame > done + 12000, 5000, 'the sound after the change');
  const x = engine.samples();
  const [b0, b1, a0, a1] = [at - 9600, at - 64, done + 960, done + 9600];
  const peak = Math.max(largestPeak(x, b0, b1), largestPeak(x, a0, a1));
  const bound = Math.max(largestStep(x, b0, b1), largestStep(x, a0, a1)) + (2 * peak) / 240;
  const step = largestStep(x, at - 64, done + 960) / bound;
  const loudest = largestPeak(x, at, done + 960);
  return { step, level: (loudest - peak) / bound, db: dbOf(loudest / peak), frames: done - at };
}

test('every change between levels 1, 2, 3 and 4 while both decks play makes no click and is never louder on the way than before and after', async (t) => {
  // Deck A plays 443 Hz at 0.4, deck B 2999.7 Hz at 0.3; the crossfader stands at A only (deck B
  // plays but is not heard) or in the middle. Each path ends at level 1, where deck B goes. With
  // the channel's Gain at +3 dB and its Level at 0.4, its two blocks leave together.
  const paths = [
    { cross: 0, levels: [3, 4, 3, 2, 4, 2, 1] },
    { cross: 0.5, levels: [3, 4, 3, 2, 4, 2, 1] },
    { cross: 0, levels: [4, 1] },
    { cross: 0.5, levels: [3, 1] },
    { cross: 0.5, levels: [3, 2], channel: { gain: 1, level: 0.4 } },
    { cross: 0.5, levels: [4, 1], channel: { gain: 1, level: 0.4 } },
  ];
  let worst = { step: 0, level: -Infinity, db: -Infinity };
  for (const { cross, levels, channel } of paths) {
    const { engine, rig, sound, close } = await desk(2);
    try {
      await sound.load(rig.get('deck:A'), monoTone(443, 240, 0.4), { id: 'a', title: 'A' });
      await sound.load(rig.get('deck:B'), monoTone(2999.7, 240, 0.3), { id: 'b', title: 'B' });
      rig.set('cross', 'value', cross);
      rig.get('deck:A').play(true);
      rig.get('deck:B').play(true);
      let from = 2;
      for (const level of levels) {
        if (channel && from > 2) for (const [name, v] of Object.entries(channel)) rig.set('ch:A', name, v);
        await sleep(20);
        const m = await change(engine, rig, sound, level);
        t.diagnostic(`crossfader ${cross === 0 ? 'A only' : 'middle'}${channel ? ', Gain +3 dB and Level 0.4' : ''}: level ${from} to ${level} in ${m.frames} frames: step ${m.step.toFixed(3)}, loudest ${m.level.toFixed(3)} of the bound over before and after (${m.db >= 0 ? '+' : ''}${m.db.toFixed(2)} dB)`);
        worst = { step: Math.max(worst.step, m.step), level: Math.max(worst.level, m.level), db: Math.max(worst.db, m.db) };
        assert.ok(m.step <= 1, `level ${from} to ${level}: step ${m.step} of the bound`);
        assert.ok(m.level <= 1, `level ${from} to ${level}: ${m.level} of the bound louder than before and after (${m.db} dB)`);
        from = level;
      }
      assert.equal(engine.x.eng_refused(), 0, 'the engine refused nothing');
    } finally {
      close();
    }
  }
  t.diagnostic(`worst: step ${worst.step.toFixed(3)} of the bound; loudest ${worst.level.toFixed(3)} of it over before and after (${worst.db.toFixed(2)} dB)`);
});

test("the master's left and right meters each show their own channel", async (t) => {
  // A stereo track: a 443 Hz tone at 0.6 on the left, a 1 kHz tone at 0.15 on the right (RMS 0.424 and 0.106).
  const { rig, sound, close } = await desk(1);
  try {
    const [l, r] = [tone(443, 30, 0.6).channels[0], tone(1000, 30, 0.15).channels[0]];
    await sound.load(rig.get('deck:A'), { sampleRate: SR, channels: [l, r] }, { id: 'lr', title: 'LR' });
    rig.get('deck:A').play(true);
    await sleep(400);
    const m = rig.get('master');
    const want = [0.6, 0.15].map((x) => lightOfLevel(x / Math.SQRT2));
    t.diagnostic(`left ${m.lr[0].toFixed(3)} (its light ${want[0].toFixed(3)}), right ${m.lr[1].toFixed(3)} (${want[1].toFixed(3)}); the whole ${m.rms.toFixed(4)}`);
    assert.ok(m.lr.every((v, i) => Math.abs(v - want[i]) < 0.01), JSON.stringify(m.lr));
  } finally {
    close();
  }
});

test('the EQ: a cut takes its band down (Low and High past the light floor); the knobs and cuts arrive', async (t) => {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const [split] = blocksOf(sound, 'eq:A');
    for (const [band, hz] of [['low', 60], ['mid', 800], ['high', 8000]]) {
      await sound.load(rig.get('deck:A'), tone(hz, 60), { id: band, title: band });
      rig.get('deck:A').play(true);
      await sleep(60);
      const open = engine.reading(split)[band];
      rig.set('eq:A', { low: 'cutLow', mid: 'cutMid', high: 'cutHigh' }[band], true);
      assert.equal(sound.blocks.value(split, `kill_${band}`), 1);
      await sleep(60);
      const cut = engine.reading(split)[band];
      rig.step(1 / 60);
      t.diagnostic(`${band} (${hz} Hz): ${dbOf(open).toFixed(2)} dBFS open, ${dbOf(cut).toFixed(2)} dBFS cut; light ${rig.get('eq:A').out[band]}`);
      // The split's crossovers fall 24 dB an octave, so a cut is deepest away from them: the low and
      // the high cut take a tone in the band's middle past the light floor; the mid band is narrower
      // (250 Hz to 2.5 kHz), and its cut leaves the edges of the two other bands at 800 Hz.
      assert.ok(dbOf(open) > -10 && dbOf(open) - dbOf(cut) > 30, `${band}: ${dbOf(open)} -> ${dbOf(cut)} dBFS`);
      if (band !== 'mid') assert.ok(dbOf(cut) < LIGHT_FLOOR_DB && rig.get('eq:A').out[band] === 0, `${band}: no light`);
      rig.set('eq:A', { low: 'cutLow', mid: 'cutMid', high: 'cutHigh' }[band], false);
      rig.get('deck:A').play(false);
      await sleep(30);
    }
    rig.set('eq:A', 'low', 1);
    rig.set('eq:A', 'mid', 0);
    assert.deepEqual([sound.blocks.value(split, 'low'), sound.blocks.value(split, 'mid')], [gainOf(1), 0]);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the filter: in the middle it passes the sound unchanged (its readings equal its input\'s, bound 0); turned down it cuts the highs', async (t) => {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const [split] = blocksOf(sound, 'eq:A');
    const [filter] = blocksOf(sound, 'filter:A');
    await sound.load(rig.get('deck:A'), tone(5000, 60), { id: 'a', title: 'A' });
    rig.get('deck:A').play(true);
    rig.set('filter:A', 'edge', 1); // Edge does nothing in the middle
    await sleep(80);
    const before = engine.reading(split);
    const after = engine.reading(filter);
    const worst = Math.max(...['low', 'mid', 'high'].map((band) => Math.abs(after[band] - before[band])));
    t.diagnostic(`middle, Edge 1: input ${JSON.stringify(before)}, output ${JSON.stringify(after)}, largest difference ${worst}`);
    assert.equal(after.frame, before.frame);
    assert.equal(worst, 0, 'the same readings, number for number');
    assert.equal(after.peak, before.peak);
    rig.set('filter:A', 'filter', 0.2); // a low-pass at 20 Hz · 1000^0.4 = 317 Hz
    assert.equal(sound.blocks.value(filter, 'filter'), filterControl(0.2));
    await sleep(80);
    const shut = engine.reading(filter);
    t.diagnostic(`low-pass at ${cutoffOf(0.2).toFixed(0)} Hz: the 5 kHz tone from ${dbOf(before.rms).toFixed(1)} to ${dbOf(shut.rms).toFixed(1)} dBFS`);
    assert.ok(dbOf(shut.rms) < dbOf(before.rms) - 30);
    rig.power('filter:A', false); // off, it passes the sound again
    await sound.follow();
    await sleep(80);
    assert.equal(sound.blocks.value(filter, 'on'), 0);
    assert.equal(engine.reading(filter).high, engine.reading(split).high);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the channel: Gain at its top is exactly +3 dB, Level and power arrive, Clip and the meter come from the readings', async (t) => {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const [filter] = blocksOf(sound, 'filter:A');
    const [trim, level] = blocksOf(sound, 'ch:A');
    await sound.load(rig.get('deck:A'), tone(1000, 60, 0.9), { id: 'a', title: 'A' });
    rig.get('deck:A').play(true);
    rig.set('ch:A', 'gain', 1);
    assert.equal(sound.blocks.value(trim, 'gain'), 10 ** (3 / 20));
    await sleep(80);
    const into = engine.reading(filter);
    const out = engine.reading(trim);
    const db = dbOf(out.rms / into.rms);
    t.diagnostic(`Gain at its top: ${db.toFixed(9)} dB; peak after Gain ${out.peak.toFixed(4)}`);
    assert.ok(Math.abs(db - 3) < 1e-6, `${db} dB`);
    rig.step(1 / 60);
    const ch = rig.get('ch:A');
    assert.equal(ch.clip, true, 'a 0.9 tone at +3 dB goes over full scale');
    assert.ok(ch.rms > 0.5 && ch.pre.mid > 0, `meter ${ch.rms}, pre ${ch.pre.mid}`);
    rig.set('ch:A', 'gain', 0.5);
    rig.set('ch:A', 'level', 0.5);
    assert.equal(sound.blocks.value(level, 'gain'), 0.5);
    await sleep(80);
    rig.step(1 / 60);
    assert.equal(rig.get('ch:A').clip, false);
    const half = dbOf(engine.reading(level).rms / engine.reading(trim).rms);
    assert.ok(Math.abs(half - dbOf(0.5)) < 1e-6, `${half} dB`);
    rig.power('ch:A', false);
    await sound.follow();
    await sleep(60);
    assert.equal(sound.blocks.value(level, 'gain'), 0);
    assert.ok(engine.reading(level).rms < 1e-9, 'a channel switched off is silent');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

// --- the device table, the meter's number and the Clip sign -----------------------------------------

/** The engine blocks of each kind a setup's modules are made of, as the limits name them ("gains"). */
function blocksNeeded(setup) {
  /** @type {Record<string, number>} */
  const need = {};
  for (const module of setup.modules) for (const kind of HALVES[module.type]?.chain ?? []) need[`${kind}s`] = (need[`${kind}s`] ?? 0) + 1;
  return need;
}

test('every row of the device table holds the blocks of every level whose decks it holds', () => {
  /** @type {Record<string, number[]>} */
  const held = {};
  for (const [name, row] of Object.entries(TABLE)) {
    const limits = engineLimits(row, SR);
    held[name] = [];
    for (const setup of LEVELS) {
      const need = blocksNeeded(setup);
      // The deck limit is the row's memory budget: a level with more decks needs a larger row.
      if ((need.decks ?? 0) > limits.decks) continue;
      for (const [key, n] of Object.entries(need)) assert.ok(n <= limits[key], `the ${name} row at level ${setup.level}: ${n} ${key}, it holds ${limits[key]}`);
      held[name].push(setup.level);
    }
  }
  assert.deepEqual(held, { standard: [1, 2, 3, 4, 5, 6, 7], small: [1, 2, 3, 4, 5, 6] });
});

test('every level the sound half builds today is built whole on every row of the device table, going up one level at a time', async (t) => {
  // Levels 6 and 7 mix more than two sources into one block, which this version's sound half refuses;
  // their blocks are counted in the test above.
  for (const [name, row] of Object.entries(TABLE)) {
    const { engine, rig, sound, close } = await desk(1, row);
    try {
      for (const setup of LEVELS.filter((s) => s.level <= 5)) {
        if (setup.level > 1) {
          rig.load(setup);
          await sound.follow();
        }
        assert.equal(sound.problem, null, `the ${name} row at level ${setup.level}: ${sound.problem?.message}`);
        for (const module of setup.modules) {
          const half = HALVES[module.type];
          if (half) assert.deepEqual(blocksOf(sound, module.id).map((b) => sound.blocks.blocks[b].kind), half.chain, `the ${name} row at level ${setup.level}: ${module.id}`);
        }
        assert.equal(engine.x.eng_refused(), 0);
      }
      t.diagnostic(`the ${name} row: levels 1 to 5 built, ${sound.blocks.blocks.filter((b) => b.present).length} blocks present at level 5`);
    } finally {
      close();
    }
  }
});

test("the meter's number is the RMS of what leaves the channel, also at the crossovers of the bands (250 Hz and 2.5 kHz)", async (t) => {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const ch = rig.get('ch:A');
    for (const hz of [250, 2500, 1000]) {
      await sound.load(rig.get('deck:A'), tone(hz, 30), { id: `t${hz}`, title: `${hz} Hz` });
      rig.get('deck:A').play(true);
      await sleep(200);
      rig.step(1 / 60);
      // One reading spans 768 to 896 frames, not a whole number of the tone's periods: within 0.2 dB.
      const db = dbOf(ch.rms) - dbOf(0.5 / Math.SQRT2);
      t.diagnostic(`${hz} Hz at 0.5: the channel's number ${dbOf(ch.rms).toFixed(3)} dBFS, ${db.toFixed(3)} dB from the tone's RMS`);
      assert.ok(Math.abs(db) < 0.2, `${hz} Hz: ${db} dB`);
    }
  } finally {
    close();
  }
});

test('the Clip sign lights for a short clip between two frames, which the latest reading alone would miss', async () => {
  const { engine, rig, sound, close } = await desk(3);
  try {
    const [trim] = blocksOf(sound, 'ch:A');
    // A quiet tone with one clip 1 s in: 1 ms at 0.95, over full scale once Gain adds 3 dB.
    const track = tone(1000, 3, 0.3);
    for (const c of track.channels) for (let i = 48000; i < 48048; i += 1) c[i] *= 0.95 / 0.3;
    await sound.load(rig.get('deck:A'), track, { id: 'clip', title: 'Clip' });
    rig.set('ch:A', 'gain', 1);
    await sleep(60);
    close(); // from here the test renders and steps the desk by hand
    engine.render(1600);
    rig.step(1 / 60); // takes what came so far
    // Played from here: the clip comes 48 000 frames on; 1600 frames (two readings) are rendered after it.
    const start = engine.frame;
    rig.get('deck:A').play(true);
    engine.render(48048 + 1600);
    assert.ok(engine.frame >= start + 48048 + 1600);
    assert.ok(engine.reading(trim).peak < 1, 'the latest reading holds no clip');
    rig.step(1 / 60);
    assert.equal(rig.get('ch:A').clip, true, 'the Clip sign');
    engine.render(1600);
    rig.step(1 / 60);
    assert.equal(rig.get('ch:A').clip, false, 'and only for that clip');
  } finally {
    close();
  }
});
