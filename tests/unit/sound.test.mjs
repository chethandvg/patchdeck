// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rig and its sound half on the real engine (WebAssembly, in Node): the engine's blocks follow
// the rig through levels 1, 2 and 3, the controls arrive, the readings fill module.out, a deck plays
// and stops at its end, and changing the level while a deck plays makes no click.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainOf } from '@chethandvg/design-system/core.js';
import { freeOf, levelsHeld, overLimit } from '../../src/free.js';
import { Rig } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { HALVES, Sound, TrackDeck, blocksNeeded } from '../../src/sound.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { LIGHT_FLOOR_DB, lightOfLevel } from '../../src/levels.js';
import { cutoffOf, filterControl } from '../../src/response.js';
import { NodeEngine, across, compile, dbOf, desk, largestPeak, largestStep, sleep, tone, until } from './node-engine.mjs';
import { silencedDecks } from '../../src/rig.js';

const SR = 48000;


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
    rig.set('master', 'level', 0.25);
    assert.equal(sound.level, gainOf(0.25), 'what plays beside the desk (the click of the delay tool) goes down with it');
    rig.set('master', 'level', 1);
    rig.power('master', false);
    assert.equal(sound.level, 0);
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

test('a load the engine does not take in time says so in words and leaves the deck with no track; one that a newer track overtook leaves that track on the deck', async () => {
  const d = await desk(1);
  try {
    const { sound, rig, engine } = d;
    const deck = rig.get('deck:A');
    const take = engine.load.bind(engine);
    const late = Object.assign(new Error('the engine did not take the track in 120 s'), { code: 'load-late', values: { seconds: 120 } });
    engine.load = () => Promise.reject(late);
    await assert.rejects(sound.load(deck, tone(440, 1), { id: 'a', title: 'A' }, null, true), { message: 'the sound engine did not take it in 2 min' });
    assert.deepEqual([deck.deck.track.title, deck.deck.track.loading ?? false], ['No track', false], 'the title does not stay "Reading A"');
    // the kit's Engine ends the older load of a deck when a newer one begins (host.js, load): replaced
    let replaced;
    engine.load = () => new Promise((resolve) => (replaced = () => resolve({ ok: false, replaced: true })));
    const older = sound.load(deck, tone(440, 1), { id: 'a', title: 'A' }, null, true);
    await until(() => replaced);
    engine.load = async (...of) => (replaced(), await new Promise((r) => setTimeout(r, 20)), take(...of));
    const titles = [];
    const newer = sound.load(deck, tone(880, 1), { id: 'b', title: 'B' }, null, true);
    await assert.rejects(older, { message: 'another track was loaded onto this deck meanwhile' });
    titles.push(deck.deck.track.title);
    await newer;
    titles.push(deck.deck.track.title);
    assert.deepEqual(titles, ['B', 'B'], 'the deck says the newer track from the moment it is read');
  } finally {
    d.close();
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
    const from = engine.outs[0].length;
    await sleep(40);
    const peak = engine.outs[0].slice(from).reduce((m, p) => Math.max(m, ...p.map(Math.abs)), 0);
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
/** Level `level` chosen (0: Free, the free desk made from the desk in use, as on a first visit). */
async function change(engine, rig, sound, level) {
  const [m] = await across(engine, async () => {
    rig.load(level ? setupOf(level) : freeOf(rig.current()));
    await sound.follow();
  });
  return m;
}

test('every change between levels 1 to 7 and Free while both decks play makes no click and is never louder on the way than before and after', async (t) => {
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
    { cross: 0.5, levels: [4, 6, 3, 6, 1] }, // level 6 adds the players, and sums the master's inputs with two gains
    // levels 5 and 6: the form-5 decks, the effects unit, the headphones; then the players
    { cross: 0.5, levels: [5, 6, 5, 4, 5, 3, 6, 2, 5, 1] },
    { cross: 0, levels: [6, 1] },
    { cross: 0.5, levels: [5, 2], channel: { gain: 1, level: 0.4 } },
    // level 7: four decks, the second effects unit, the looper, the watchers; and Free
    { cross: 0.5, levels: [6, 7, 0, 7, 5, 0, 3, 7, 1] },
    { cross: 0, levels: [7, 2, 0, 1] },
    { cross: 0.5, levels: [7, 4], channel: { gain: 1, level: 0.4 } },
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

test('level 5: the effects unit stands between the crossfader and the master; added it changes nothing heard, it keeps time with the desk\'s one clock (the deck that leads, not the crossfader), and levels 4 -> 5 -> 4 make no click', async (t) => {
  const { engine, rig, sound, close } = await desk(4);
  try {
    await sound.load(rig.get('deck:A'), monoTone(443, 240, 0.4), { id: 'a', title: 'A' });
    await sound.load(rig.get('deck:B'), monoTone(2999.7, 240, 0.3), { id: 'b', title: 'B' });
    // Beat grids, as an analysis gives them: A at 124 BPM, B at 128 BPM.
    for (const [id, bpm] of [['deck:A', 124], ['deck:B', 128]]) {
      const deck = rig.get(id).deck;
      deck.regrid({ ...deck.track, grid: true, bpm, t0: 0, from: 0, beats: (deck.track.seconds * bpm) / 60 });
    }
    rig.set('cross', 'value', 0.2); // mostly A
    rig.get('deck:A').play(true);
    rig.get('deck:B').play(true);
    await sleep(40);
    const up = await change(engine, rig, sound, 5);
    t.diagnostic(`level 4 to 5: step ${up.step.toFixed(3)} of the bound, loudest ${up.level.toFixed(3)} of it (${up.db.toFixed(2)} dB)`);
    assert.ok(up.step <= 1 && up.level <= 1, JSON.stringify(up));
    const [fx] = blocksOf(sound, 'fx:1');
    const b = sound.blocks;
    assert.equal(b.blocks[fx].kind, 'fx');
    assert.deepEqual(b.inputs(fx), [blocksOf(sound, 'cross')[0], -1]);
    assert.deepEqual(b.inputs(blocksOf(sound, 'master')[0]), [fx, -1]);
    assert.deepEqual(['effect', 'beats', 'amount', 'engage'].map((c) => b.value(fx, c)), [0, 0.5, 0.5, 0]);
    // Not engaged, it passes what reaches it: the same peak and band levels in one reading.
    await sleep(300);
    const [into, out] = [engine.reading(blocksOf(sound, 'cross')[0]), engine.reading(fx)];
    assert.ok(into.frame === out.frame && into.peak === out.peak && Math.abs(into.mid - out.mid) <= 1e-9 * into.mid, `${JSON.stringify(into)} / ${JSON.stringify(out)}`);
    // The effects keep time with the desk's one clock (the engine's own, which the drum machine and the
    // pads' snap keep too). It follows the deck that leads (deck A: it plays and is not synced), not the
    // crossfader, so an echo's time does not flip as the crossfader passes the middle: 124 BPM, also at B.
    await until(() => sound.leadName() === 'A' && sound.deskBpm === 124, 3000, 'the desk on deck A');
    assert.equal(rig.bpm, 124);
    rig.set('cross', 'value', 0.9); // now mostly B
    await sleep(400);
    assert.equal(sound.deskBpm, 124);
    assert.equal(rig.bpm, 124);
    // Engaged: its controls arrive, and the reverb's tail and the flanger's sweep come from the engine.
    rig.set('fx:1', 'engaged', true);
    rig.set('fx:1', 'effect', 'flanger');
    rig.set('fx:1', 'time', 0.75);
    rig.set('fx:1', 'amount', 0.8);
    assert.deepEqual(['effect', 'beats', 'amount', 'engage'].map((c) => b.value(fx, c)), [2, 0.75, 0.8, 1]);
    await sleep(300);
    rig.step(1 / 60);
    const sweep = rig.get('fx:1').sweep;
    assert.ok(sweep > 0 && sweep <= 1, `the sweep ${sweep}`);
    rig.set('fx:1', 'effect', 'echo');
    await sleep(200);
    const down = await change(engine, rig, sound, 4);
    t.diagnostic(`level 5 to 4 with the echo engaged: step ${down.step.toFixed(3)} of the bound, loudest ${down.level.toFixed(3)} of it (${down.db.toFixed(2)} dB)`);
    assert.ok(down.step <= 1, JSON.stringify(down));
    assert.ok(!sound.made.has('fx:1'));
    assert.equal(engine.x.eng_refused(), 0, 'the engine refused nothing');
  } finally {
    close();
  }
});

test('the desk tempo: with no deck that has a beat grid the rig says the engine\'s own tempo (the one the effects keep), and a deck\'s tempo reaches the desk\'s clock unrounded', async () => {
  const { rig, sound, close } = await desk(4);
  try {
    // No track: the rig says the tempo the engine's clock keeps (its default, 120 BPM), so the effects
    // unit says the time it really keeps.
    rig.step(1 / 60);
    assert.equal(rig.bpm, 120);
    assert.equal(sound.deskBpm, 120);
    // A track analysed at 87.3456 BPM: an echo of 2 beats at 120 to 40 BPM moves by 4 to 36 frames per
    // 0.01 BPM (48 kHz), so the tempo goes to the engine as it is, not rounded to a hundredth.
    await sound.load(rig.get('deck:A'), monoTone(443, 30, 0.4), { id: 'a', title: 'A' });
    const deck = rig.get('deck:A').deck;
    deck.regrid({ ...deck.track, grid: true, bpm: 87.3456, t0: 0, from: 0, beats: (deck.track.seconds * 87.3456) / 60 });
    rig.get('deck:A').play(true);
    await until(() => sound.deskBpm === 87.3456, 3000, 'the desk at 87.3456 BPM');
    rig.step(1 / 60);
    assert.equal(rig.bpm, 87.3456);
  } finally {
    close();
  }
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

test('the level choice offers on each row of the device table the levels it holds, counted as the Add list counts (every limit, not only the decks), and says in words why it leaves one out', () => {
  /** @type {Record<string, { held: number[], words: string }>} */
  const offered = {};
  for (const [name, row] of Object.entries(TABLE)) {
    const limits = engineLimits(row, SR);
    offered[name] = levelsHeld(LEVELS, limits);
    for (const level of offered[name].held) assert.equal(overLimit(blocksNeeded(setupOf(level)), limits), null, `the ${name} row at level ${level}`);
  }
  // level 7 (four decks, two effects units, 14 gains) is the standard row's only; its gains are within the row's, which
  // hold the fullest free desk (desk.test.mjs). The small row holds two decks, one effects unit and 10 gains.
  assert.deepEqual(offered, {
    standard: { held: [1, 2, 3, 4, 5, 6, 7], words: '' },
    small: { held: [1, 2, 3, 4, 5, 6], words: 'Level 7 needs 4 decks, and this device holds 2 decks at most.' },
  });
});

test('every level a row offers is built whole on every row of the device table, going up one level at a time', async (t) => {
  for (const [name, row] of Object.entries(TABLE)) {
    const { engine, rig, sound, close } = await desk(1, row);
    const { held } = levelsHeld(LEVELS, engineLimits(row, SR));
    try {
      for (const setup of LEVELS.filter((s) => held.includes(s.level))) {
        if (setup.level > 1) {
          rig.load(setup);
          await sound.follow();
        }
        assert.equal(sound.problem, null, `the ${name} row at level ${setup.level}: ${sound.problem?.message}`);
        for (const module of setup.modules) {
          const half = HALVES[module.type];
          if (half) assert.deepEqual(blocksOf(sound, module.id).map((b) => sound.blocks.blocks[b].kind), half.chain, `the ${name} row at level ${setup.level}: ${module.id}`);
        }
        const used = sound.blocks.blocks.filter((b, i) => b.present && i > 0).reduce((n, b) => ((n[b.kind] = (n[b.kind] ?? 0) + 1), n), /** @type {Record<string, number>} */ ({}));
        assert.equal(used.gain ?? 0, blocksNeeded(setup).gains ?? 0, `the ${name} row at level ${setup.level}: the gains, with those that sum the master's inputs`);
        assert.equal(engine.x.eng_refused(), 0);
      }
      t.diagnostic(`the ${name} row: levels up to ${rig.setup.level} built, ${sound.blocks.blocks.filter((b) => b.present).length} blocks present there`);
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

// --- level 5: the headphone cue, and a silenced deck when the strips leave ------------------------------

/** A stereo track: `hzL` at `levelL` on the left, `hzR` at `levelR` on the right. */
const stereoTones = (hzL, hzR, seconds, levelL, levelR) => ({ sampleRate: SR, channels: [tone(hzL, seconds, levelL).channels[0], tone(hzR, seconds, levelR).channels[0]] });

/** The RMS of channel `c` of the output over its last `frames` frames. */
const rmsOf = (engine, c, frames = 9600) => {
  const x = engine.samples(c);
  let sum = 0;
  for (let i = x.length - frames; i < x.length; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / frames);
};

/** The largest difference between two channels of the output over their last `frames` frames. */
const apart = (engine, c1, c2, frames = 9600) => {
  const [x, y] = [engine.samples(c1), engine.samples(c2)];
  let d = 0;
  for (let i = x.length - frames; i < x.length; i++) d = Math.max(d, Math.abs(x[i] - y[i]));
  return d;
};

/** Level 5 with deck A (443 Hz left at 0.4, 997 Hz right at 0.2) and deck B (2999.7 Hz at 0.3) playing; the crossfader at A only. */
async function cueDesk() {
  const d = await desk(5);
  await d.sound.load(d.rig.get('deck:A'), stereoTones(443, 997, 60, 0.4, 0.2), { id: 'a', title: 'A' });
  await d.sound.load(d.rig.get('deck:B'), monoTone(2999.7, 60, 0.3), { id: 'b', title: 'B' });
  d.rig.set('cross', 'value', 0);
  d.rig.get('deck:A').play(true);
  d.rig.get('deck:B').play(true);
  await sleep(60);
  return d;
}

test('level 5: Cue sends a channel\'s sound after Gain to the headphones; Split is the master in mono on the left and the headphones in mono on the right', async (t) => {
  const { engine, rig, sound, close } = await cueDesk();
  try {
    const [trimB] = blocksOf(sound, 'ch:B');
    const fresh = [rig.get('master').controls.route, sound.blocks.value(0, 'route'), rmsOf(engine, 0), rmsOf(engine, 1)];
    t.diagnostic(`a fresh device at level 5: route ${fresh[0]} (engine ${fresh[1]}), left ${fresh[2].toFixed(5)}, right ${fresh[3].toFixed(5)}`);
    assert.ok(fresh[0] === 'master' && fresh[1] === 0, 'a fresh device starts with Master only: going up to level 5 leaves the speakers as they were');
    assert.ok(Math.abs(fresh[2] / (0.4 / Math.SQRT2) - 1) < 0.01 && Math.abs(fresh[3] / (0.2 / Math.SQRT2) - 1) < 0.01, 'the master in stereo, as at level 4');
    rig.set('master', 'route', 'split'); // chosen on purpose
    rig.set('master', 'cueMix', 0); // the headphones: the cue only
    rig.set('ch:B', 'cue', true);
    rig.set('ch:B', 'level', 0); // the cue is taken before the Level fader
    await sleep(250);
    assert.deepEqual([sound.blocks.value(trimB, 'cue'), sound.blocks.value(0, 'route'), sound.blocks.value(0, 'blend'), sound.blocks.value(0, 'phones')], [1, 1, 0, 1]);
    const split = [0, 1, 2, 3].map((c) => rmsOf(engine, c));
    const mono = 0.5 * Math.sqrt(0.4 ** 2 / 2 + 0.2 ** 2 / 2); // deck A's two channels summed to mono
    const cue = 0.3 / Math.SQRT2;
    t.diagnostic(`Split: left ${split[0].toFixed(5)} (the master in mono: ${mono.toFixed(5)}), right ${split[1].toFixed(5)}, headphones ${split[2].toFixed(5)} and ${split[3].toFixed(5)} (deck B: ${cue.toFixed(5)}); right against the headphones' mono ${apart(engine, 1, 2).toExponential(2)}`);
    assert.ok(Math.abs(split[0] / mono - 1) < 0.01, 'the left is the master (deck A only) in mono');
    assert.ok([1, 2, 3].every((c) => Math.abs(split[c] / cue - 1) < 0.01), 'the right and the headphones are deck B, cued with its Level at 0');
    assert.ok(apart(engine, 1, 2) <= 1e-6 && apart(engine, 2, 3) <= 1e-6, 'the right is the headphones (a mono deck) exactly');
    rig.set('master', 'route', 'master');
    await sleep(250);
    const stereo = [0, 1].map((c) => rmsOf(engine, c));
    t.diagnostic(`Master only: left ${stereo[0].toFixed(5)}, right ${stereo[1].toFixed(5)} (deck A's own channels: ${(0.4 / Math.SQRT2).toFixed(5)}, ${(0.2 / Math.SQRT2).toFixed(5)})`);
    assert.ok(Math.abs(stereo[0] / (0.4 / Math.SQRT2) - 1) < 0.01 && Math.abs(stereo[1] / (0.2 / Math.SQRT2) - 1) < 0.01, 'Master only: the master in stereo');
    rig.set('ch:B', 'cue', false);
    await sleep(250);
    assert.ok(rmsOf(engine, 2) < 1e-6, 'nothing cued and the blend at the cue: the headphones are silent');
    rig.set('ch:B', 'cue', true);
    rig.power('ch:B', false);
    await sound.follow();
    await sleep(250);
    assert.equal(sound.blocks.value(trimB, 'cue'), 0, 'a channel switched off sends nothing to the headphones');
    rig.power('ch:B', true);
    await sound.follow();
    rig.load(setupOf(4));
    await sound.follow();
    assert.deepEqual([sound.blocks.value(trimB, 'cue'), sound.blocks.value(0, 'route'), sound.blocks.value(0, 'blend')], [0, 0, 1], 'below level 5: no cue, the master in stereo, the headphones\' channels carry the master');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('level 5: a Cue key, the blend, the Phones level, the route and levels 4 and 5 make no click on any of the four channels', async (t) => {
  const { engine, rig, sound, close } = await cueDesk();
  try {
    const steps = [
      ['Cue B on', async () => rig.set('ch:B', 'cue', true)],
      ['the blend to the middle', async () => rig.set('master', 'cueMix', 0.5)],
      ['Phones to +3 dB', async () => rig.set('master', 'phones', 1)],
      ['the route to Split', async () => rig.set('master', 'route', 'split')],
      ['the route back to Master only', async () => rig.set('master', 'route', 'master')],
      ['the limiter off', async () => rig.set('master', 'limit', false)],
      ['the limiter on', async () => rig.set('master', 'limit', true)],
      // back to 0 dB: with both decks cued at +3 dB the headphones would pass the ceiling, and their limiter
      // would then work all the time (the engine's own test measures a cue that takes them over it)
      ['Phones back to 0 dB', async () => rig.set('master', 'phones', 0.5)],
      ['Cue A on', async () => rig.set('ch:A', 'cue', true)],
      ['Cue B off', async () => rig.set('ch:B', 'cue', false)],
      ['level 4', async () => (rig.load(setupOf(4)), await sound.follow())],
      ['level 5', async () => (rig.load(setupOf(5)), await sound.follow())],
    ];
    let worst = 0;
    for (const [what, act] of steps) {
      await sleep(30);
      const m = await across(engine, act, [0, 1, 2, 3]);
      const step = Math.max(...m.map((x) => x.step));
      worst = Math.max(worst, step);
      t.diagnostic(`${what}: step ${m.map((x) => x.step.toFixed(3)).join(', ')} of the bound (channels 1 to 4)`);
      assert.ok(step <= 1, `${what}: ${step} of the bound`);
    }
    t.diagnostic(`worst: ${worst.toFixed(3)} of the bound`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('level 5: a deck cued and on the master is heard in line with itself at the default blend, through the master\'s limiter', async (t) => {
  // The master's limiter delays it by its look-ahead (1.5 ms); the engine delays the cue mix as much. Without
  // that, a deck cued and heard in the master cancelled in the headphones at 333 Hz and 1000 Hz.
  for (const hz of [333.3333, 666.6667, 1000]) {
    const { engine, rig, sound, close } = await desk(5);
    try {
      await sound.load(rig.get('deck:B'), stereoTones(hz, hz, 60, 0.3, 0.3), { id: 'b', title: 'B' });
      rig.set('cross', 'value', 1);
      rig.get('deck:B').play(true);
      rig.set('ch:B', 'cue', true);
      assert.deepEqual([rig.get('master').controls.cueMix, rig.get('master').controls.limit], [0.5, true], 'the default blend (Middle), the limiter on');
      await sleep(300);
      const mid = rmsOf(engine, 2);
      rig.set('master', 'cueMix', 0);
      await sleep(300);
      const cue = rmsOf(engine, 2);
      rig.set('master', 'cueMix', 1);
      await sleep(300);
      const mix = rmsOf(engine, 2);
      const want = Math.SQRT1_2 * (cue + mix);
      t.diagnostic(`${Math.round(hz)} Hz: headphones in the middle ${mid.toFixed(5)}, the cue only ${cue.toFixed(5)}, the master only ${mix.toFixed(5)} (in line: ${want.toFixed(5)})`);
      assert.ok(Math.abs(mid / want - 1) < 0.01, `${hz} Hz: ${mid} against ${want}`);
    } finally {
      close();
    }
  }
});

test('going down to a level without the strips pauses a playing deck its strip had silenced; one only quieter plays on', async (t) => {
  // Deck A 443 Hz at 0.4, deck B 2999.7 Hz at 0.3, both playing, the crossfader in the middle. Deck B's strip
  // silences it (each way in turn); going from level 3, or from level 6 with its effects unit, headphones and
  // players, down to 2 must not let it be heard.
  const ways = [
    ['its Level at 0', (rig) => rig.set('ch:B', 'level', 0), true],
    ['its channel switched off', (rig) => rig.power('ch:B', false), true],
    ['all three cuts on', (rig) => ['cutLow', 'cutMid', 'cutHigh'].forEach((c) => rig.set('eq:B', c, true)), true],
    ['its Level at 0.3 (only quieter)', (rig) => rig.set('ch:B', 'level', 0.3), false],
  ];
  for (const [top, how, silence, pauses] of ways.flatMap((w) => [[3, ...w], [6, ...w]])) {
    const { engine, rig, sound, close } = await desk(top);
    try {
      await sound.load(rig.get('deck:A'), monoTone(443, 60, 0.4), { id: 'a', title: 'A' });
      await sound.load(rig.get('deck:B'), monoTone(2999.7, 60, 0.3), { id: 'b', title: 'B' });
      rig.get('deck:A').play(true);
      rig.get('deck:B').play(true);
      silence(rig);
      await sound.follow();
      await sleep(250);
      const found = silencedDecks(rig, setupOf(2)).map((m) => m.id);
      assert.deepEqual(silencedDecks(rig, setupOf(4)), [], 'the strip stays at level 4');
      const before = rmsOf(engine, 0);
      let paused = /** @type {string[]} */ ([]);
      const [m] = await across(engine, async () => {
        ({ paused } = rig.load(setupOf(2)));
        await sound.follow();
      });
      await sleep(250);
      const after = rmsOf(engine, 0);
      const rise = dbOf(after / before);
      t.diagnostic(`deck B silenced by ${how}: the mix ${dbOf(before).toFixed(2)} dBFS at level ${top}, ${dbOf(after).toFixed(2)} dBFS at level 2 (${rise >= 0 ? '+' : ''}${rise.toFixed(2)} dB); deck B ${rig.get('deck:B').deck.playing ? 'plays' : 'paused'}; step ${m.step.toFixed(3)} of the bound, loudest on the way ${m.level.toFixed(3)} of it`);
      assert.deepEqual([found, paused], pauses ? [['deck:B'], ['deck:B']] : [[], []], how);
      assert.equal(rig.get('deck:B').deck.playing, !pauses, how);
      assert.equal(rig.get('deck:A').deck.playing, true);
      if (pauses) {
        assert.ok(Math.abs(rise) < 0.1, `${how}: the mix moved ${rise} dB`);
        assert.ok(m.step <= 1 && m.level <= 1, `${how}: step ${m.step}, level ${m.level} of the bound`);
      } else assert.ok(rise > 0.5, `${how}: deck B is heard at level 2 (${rise} dB)`);
      assert.equal(engine.x.eng_refused(), 0);
    } finally {
      close();
    }
  }
});

test('going down from level 5 with a loop and Keep key on: below form 5 the deck leaves its loop and plays on, Keep key stays (as the tempo does), and nothing clicks', async (t) => {
  // Deck A 443 Hz at +4 % with Keep key and a loop of a beat; deck B 2999.7 Hz; the crossfader in the middle.
  const gridded = (bpm, seconds) => ({ peaks: new Float32Array(3 * Math.ceil(seconds * 10)), pps: 10, tempo: { grid: { bpm, first_beat: 0, bar_beat: 0 } }, key: null });
  const { engine, rig, sound, close } = await desk(5);
  try {
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    await sound.load(a, monoTone(443, 240, 0.4), { id: 'a', title: 'A' }, gridded(120, 240));
    await sound.load(b, monoTone(2999.7, 240, 0.3), { id: 'b', title: 'B' }, gridded(126, 240));
    rig.set('cross', 'value', 0.5);
    a.play(true);
    b.play(true);
    rig.set('deck:A', 'tempo', 0.75);
    assert.equal(a.keepKey(true), true);
    await sleep(300);
    const loop = a.loopBeats(1);
    await sound.follow();
    await sleep(800);
    const block = () => blocksOf(sound, 'deck:A')[0];
    const engineOf = () => ({ loop: sound.blocks.value(block(), 'loop'), keep: sound.blocks.value(block(), 'keep') });
    assert.deepEqual(engineOf(), { loop: 1, keep: 1 });
    let said = { paused: /** @type {string[]} */ ([]), left: /** @type {string[]} */ ([]) };
    for (const [n, left] of [[4, ['deck:A']], [1, []], [5, []]]) {
      const m = await across(engine, async () => {
        said = rig.load(setupOf(n));
        await sound.follow();
      }, [0, 1]);
      const span = [];
      for (let i = 0; i < 10; i += 1) {
        span.push(a.deck.beatAt(engine.reading(block()).position));
        await sleep(60);
      }
      const step = Math.max(...m.map((x) => x.step));
      const louder = Math.max(...m.map((x) => x.level));
      t.diagnostic(`level ${n}: left ${JSON.stringify(said.left)}; engine ${JSON.stringify(engineOf())}; deck A at beats ${span[0].toFixed(2)} to ${span.at(-1).toFixed(2)}; step ${step.toFixed(3)}, louder ${louder.toFixed(3)} of the bound`);
      assert.deepEqual(said.left, left, `level ${n}: the decks that left their loop`);
      assert.deepEqual(engineOf(), { loop: 0, keep: 1 }, `level ${n}: the loop off, Keep key kept`);
      assert.equal(a.loop.on, false);
      assert.ok(span.every((v, i) => i === 0 || v > span[i - 1]), `level ${n}: the deck plays on, out of its loop: ${span.map((v) => v.toFixed(2)).join(' ')}`);
      assert.ok(step <= 1 && louder <= 1, `level ${n}: step ${step}, louder ${louder} of the bound`);
    }
    // back at level 5 the loop's keys bring it back (Loop goes back into the last loop)
    assert.ok(a.loopOn(true) && a.loop.from === loop.from && a.loop.to === loop.to);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});
