// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The full rig's time limit. On the real engine (WebAssembly, in Node), level 7 and the heaviest desk the Add list
// allows keep the time limit of a block, and the device's warning (warnShare) comes while that still fits. It has a
// file of its own: package.json's test:time runs this file alone, after the other files (test:side), so the test is
// found by its file and never by its title (a pattern that matches no title runs nothing and still passes).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE, engineLimits, tooBusy } from '../../../src/device.js';
import { placeSound, placeable } from '../../../src/free.js';
import { Packs } from '../../../src/instruments.js';
import { setupOf } from '../../../src/setups.js';
import { blocksNeeded } from '../../../src/sound.js';
import { placeName } from '../../../src/space.js';
import { beatTrack, samplesOf } from '../../beat-track.mjs';
import { compile, desk, fullest, playInstruments, sleep, spread, timeBlocks, until } from '../node-engine.mjs';

const SR = 48000;
/** The time of one block of 128 frames at 48 kHz, in µs. */
const BLOCK_US = (128 / SR) * 1e6;
/**
 * The full rig's limit, as shares of a block: the mean, the 99th percentile, and the slowest block that comes back in every
 * tenth of a pass (5 s; spread's `slow`). The single largest block of a pass is reported, not judged: in Node the test's
 * thread runs at a normal priority, and another program's work lands on single blocks (2.4 to 6 ms with the laptop at about
 * a third of its processor, up to 168 ms while another program built; measured), which no desk causes; a path of the desk that is
 * slow comes back in every stretch (a jump every 2 s, the pads every half second, the looper every bar).
 */
const LIMIT = { mean: 0.25, p99: 0.5, max: 0.9 };
/** A beat track of known tempo (beat-track.mjs), mono. */
const beats = (bpm, seconds) => ({ sampleRate: SR, channels: [samplesOf(beatTrack(bpm), seconds, SR)] });

/** Every player at its heaviest: all four drum rows on every step and playing, 16 pads struck, 8 synth notes held. */
function playersOn(rig) {
  for (const m of rig.modules.values()) {
    if (m.type === 'drums') {
      rig.set(m.id, 'steps', [0xffff, 0xffff, 0xffff, 0xffff]);
      rig.set(m.id, 'play', true);
    } else if (m.type === 'pads') rig.set(m.id, 'snap', '0');
    else if (m.type === 'synth') for (let key = 0; key < 8; key += 1) m.press(key);
  }
}
const strikePads = (rig) => {
  for (const m of rig.modules.values()) if (m.type === 'pads') for (let pad = 0; pad < 16; pad += 1) m.press(pad);
};

/**
 * The time per block of one pass of a desk, in µs, on a fresh engine: four decks playing beat tracks at four speeds,
 * `keep` of them on Keep key, every deck jumping every 2 s, both effects units engaged (the first an echo, the second a
 * reverb, at full amount), every sound its Space module places circling in a beat on headphones, every player at its heaviest (the pads struck again every half second), each looper keeping
 * a layer and recording a second, each instrument at sixteen voices (eight new notes every half second). `n` blocks, timed one
 * by one.
 */
async function timePass(setup, { keep, n, wasm }) {
  const { engine, rig, sound, close } = await desk(1, TABLE.standard, SR, wasm, new Packs());
  try {
    rig.load(setup);
    await sound.follow();
    assert.equal(sound.problem, null, sound.problem?.message);
    const decks = [...rig.modules.values()].filter((m) => m.type === 'deck');
    for (const [i, d] of decks.entries()) await sound.load(d, beats(118 + 4 * i, 20), { id: `t${i}`, title: d.id });
    decks.forEach((d, i) => {
      rig.set(d.id, 'tempo', [0.25, 0.8, 0.4, 0.65][i]);
      if (i < keep) rig.set(d.id, 'keep', true);
      d.play(true);
    });
    for (const [k, m] of [...rig.modules.values()].filter((x) => x.type === 'fx').entries()) {
      rig.set(m.id, 'effect', k ? 'reverb' : 'echo');
      rig.set(m.id, 'amount', 1);
      rig.set(m.id, 'engaged', true);
    }
    for (const m of [...rig.modules.values()].filter((x) => x.type === 'space')) {
      rig.set(m.id, 'ears', 'phones');
      for (const id of m.inputs) rig.set(m.id, placeName(id), [0.7, 0.6, 0.6, 0.5, 0, 1]);
    }
    playersOn(rig);
    const strikeInstruments = await playInstruments(rig);
    strikeInstruments();
    strikePads(rig);
    await sound.follow();
    // each looper keeps a layer of one bar and records a second one while the blocks are timed
    const loopers = [...rig.modules.values()].filter((m) => m.type === 'looper');
    for (const l of loopers) {
      await until(() => l.ready, 5000, "the looper's room");
      rig.set(l.id, 'bars', 1);
      l.record();
    }
    for (const l of loopers) await until(() => l.layers[0]?.state === 'heard', 10000, 'the first layer heard');
    for (const l of loopers) l.overdub();
    await sleep(300); // the stages start, the effects ring
    const every = Math.round((2 * SR) / 128);
    const script = (/** @type {number} */ i) => {
      if (i % every === every - 1) decks.forEach((d, k) => d.deck.seek(((i / every + k) % 4) * 8 + 2));
      if (i % 188 === 0) {
        strikePads(rig);
        strikeInstruments();
      }
    };
    return { ...spread(timeBlocks(engine, n, script)), refused: engine.x.eng_refused() };
  } finally {
    close();
  }
}

/** How many timed passes a desk gets; each figure is the median of theirs, so a pause must fall on three of five to move it. */
const PASSES = 5;

/**
 * A desk timed in PASSES passes, each on a fresh engine from the same start with the same script (timePass), so that each
 * pass does the same work: its mean, 99th percentile, largest block and slowest block of a stretch (spread's `slow`) are
 * each the median of the passes'. A pause of the system (another program, the laptop's own work) falls on some passes and
 * moves their largest block: the single largest of one pass moved with such pauses (1319.5 µs in one run, 2407.3 µs in
 * the next, at the same mean; 55393.7 µs beside 920.4 µs in another pass of the same run), so each pass's
 * largest is reported beside the median. The engines share one compiled module, as a page's do, and an untimed pass of
 * the same script on a fresh engine goes first: the WebAssembly runtime compiles a function the first time it is called
 * (Node 24's V8: --wasm-lazy-compilation is on by default), so on a freshly compiled engine the first call of a rare path
 * (a jump with Keep key, once every 2 s) fell into the timed blocks: with four decks on Keep key the largest block of
 * every pass was 2.2 to 6.6 ms on freshly compiled engines, and 1.5 to 1.8 ms warm in five of six passes (measured, 12 Dec 2026).
 */
async function timeDesk(setup, { keep, n = 18750 }) {
  const wasm = await compile();
  await timePass(setup, { keep, n: 3000, wasm }); // warm: every path of the script runs once (four jumps, sixteen strikes)
  const passes = [];
  for (let k = 0; k < PASSES; k += 1) passes.push(await timePass(setup, { keep, n, wasm }));
  const mid = (/** @type {string} */ key) => passes.map((p) => p[key]).sort((a, b) => a - b)[Math.floor(PASSES / 2)];
  return { mean: mid('mean'), p99: mid('p99'), max: mid('max'), slow: mid('slow'), maxes: passes.map((p) => p.max), refused: Math.max(...passes.map((p) => p.refused)), blocks: blocksNeeded(setup) };
}

const share = (us) => +(us / BLOCK_US).toFixed(3);

test('the full rig of level 7 keeps the time limit of a block: mean, 99th percentile and the slowest block that comes back in every tenth of a pass, the looper playing a layer and recording one; so does the heaviest desk the Add list allows; tooBusy warns while the slowest block of the heaviest desk a row allows, in proportion to its mean, still fits nine tenths of a block', async (t) => {
  const runs = [];
  const limits = engineLimits(TABLE.standard, SR);
  let heaviest = fullest(limits);
  for (let next; (next = placeable(heaviest, limits).find((x) => !x.placed && x.ok)); ) heaviest = placeSound(heaviest, next.id, true);
  for (const [name, setup, keep] of [['level 7 (two decks on Keep key)', setupOf(7), 2], ['level 7, four decks on Keep key', setupOf(7), 4], ['the heaviest desk the Add list allows, four decks on Keep key', heaviest, 4]]) {
    const m = await timeDesk(setup, { keep });
    t.diagnostic(`${name}: mean ${m.mean.toFixed(1)} µs, p99 ${m.p99.toFixed(1)} µs, the slowest block that comes back in every tenth of a pass ${m.slow.toFixed(1)} µs (each the median of ${PASSES} passes on fresh engines): ${share(m.mean)}, ${share(m.p99)} and ${share(m.slow)} of a block (${BLOCK_US.toFixed(0)} µs); the single largest block of each pass ${m.maxes.map((x) => x.toFixed(1)).join(', ')} µs (their median ${m.max.toFixed(1)}, ${share(m.max)}); refused ${m.refused}`);
    runs.push({ name, m });
  }
  for (const { name, m } of runs) {
    assert.equal(m.refused, 0, name);
    assert.ok(m.mean <= LIMIT.mean * BLOCK_US, `${name}: the mean ${m.mean} µs over ${LIMIT.mean} of a block`);
    assert.ok(m.p99 <= LIMIT.p99 * BLOCK_US, `${name}: the 99th percentile ${m.p99} µs over ${LIMIT.p99} of a block`);
    assert.ok(m.slow <= LIMIT.max * BLOCK_US, `${name}: the slowest block that comes back in every tenth of a pass, ${m.slow} µs, over ${LIMIT.max} of a block`);
  }
  // the warning (device.js, warnShare): the heaviest desk a row allows is four decks on Keep key (the standard row's
  // keepKeyDecks; the small row's desks are lighter, and it takes the same share until a small device is measured)
  // the slowest block taken is the one that comes back in every tenth of the run (spread's `slow`): one pause of the
  // system, which no desk causes, does not move it
  const { m } = runs.at(-1);
  const ratio = m.slow / m.mean;
  for (const [name, row] of Object.entries(TABLE)) {
    t.diagnostic(`${name} row: warns past ${row.warnShare} of a block; four decks on Keep key had their slowest block of a stretch ${ratio.toFixed(2)} times their mean (the slowest of all ${(m.max / m.mean).toFixed(2)} times), so at the warning it would take ${(row.warnShare * ratio).toFixed(2)} of a block`);
    assert.ok(row.warnShare * ratio <= 0.9, `${name}: ${row.warnShare} x ${ratio}`);
    assert.equal(tooBusy(row.warnShare - 0.01, row), null);
    assert.match(tooBusy(row.warnShare + 0.01, row), /switch off or remove a module/);
  }
});
