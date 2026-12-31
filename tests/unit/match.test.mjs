// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Match, the deck's loudness switch, on the real engine (WebAssembly, in Node) and the real analysis (track-analysis's
// WebAssembly build, through its worker's own function): the rule (how far a track is moved, the most it is turned
// up, and no further than its peaks reach the limiter's ceiling), when the switch can be turned on and what the
// engine's deck is told (on a load, on the switch, when the analysis arrives), and what is heard: two tracks about
// 13 LU apart leave the master at one loudness with Match on, nothing clicks as it is switched while a track plays, and
// quiet tracks with high peaks are turned up only as far as leaves the master's limiter nothing to do.
// The loudness at the master is read with the meter that reads the tracks (track-analysis, ITU-R BS.1770 with its
// gates), from the engine's own output samples; what the limiter does, from every reading the engine sends.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import init from '@chethandvg/track-analysis/web';
import { analyzeChannels } from '@chethandvg/track-analysis/worker';
import { LIMITER_CEILING_DB, READING_STRIDE } from '@chethandvg/web-audio-kit/table.js';
import { kept } from '../../src/analysis.js';
import { TABLE } from '../../src/device.js';
import { MATCH_MAX_BOOST_DB, MATCH_TARGET_LUFS, matchGain, matchMove, matchOf, matchSaid, tempoOf } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { across, desk, largestPeak, until } from './node-engine.mjs';

const SR = 48000;
const MAX = TABLE.standard.analysisSeconds;
await init({ module_or_path: readFileSync(new URL('../../node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', import.meta.url)) });

/**
 * `seconds` of a steady sound on two channels (five partials, the right channel a little apart), brought to `lufs`
 * exactly as the meter reads it. It repeats every tenth of a second, so it has the same loudness in any stretch of
 * ten seconds as in the whole, and the same largest step in any stretch the no-click measure looks at (across reads
 * the sound's own step from a fifth of a second before and after a change: under a slow tremolo that step was now
 * and then smaller than the step at the change itself, and the measure read 1.006 of its bound with no click there).
 */
function steady(seconds, lufs, shade) {
  const n = seconds * SR;
  const parts = [[110, 1], [220, 0.7], [440 + 30 * shade, 0.5], [1320, 0.35], [3520, 0.2]];
  const channels = [0, 0.4].map((turn) =>
    Float32Array.from({ length: n }, (_, i) => {
      const t = i / SR;
      return parts.reduce((s, [hz, g]) => s + g * Math.sin(2 * Math.PI * hz * t + turn * hz * 0.01), 0);
    }));
  const by = 10 ** ((lufs - analyzeChannels(SR, channels).loudness) / 20);
  for (const c of channels) for (let i = 0; i < n; i++) c[i] *= by;
  return { sampleRate: SR, channels };
}

/**
 * `seconds` of a drum loop at 120 BPM over a quiet pad, on two channels (a kick on every beat, a snare on the second and
 * fourth, a hat on every half beat, each dying away within `decay` of the usual time; the pad `padDb` under the hits),
 * scaled so that its sample peak is `peakDb` dBFS: a track whose peaks stand far above its loudness, as acoustic music,
 * jazz and older masters do.
 */
function hits(seconds, padDb, peakDb, seed, decay) {
  const n = seconds * SR;
  let s = seed;
  const noise = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const channels = [new Float32Array(n), new Float32Array(n)];
  const beat = SR / 2;
  const pad = 10 ** (padDb / 20) / 3;
  for (let i = 0; i < n; i++) {
    const t = (i % beat) / SR;
    const kick = Math.exp(-t / (0.12 * decay)) * Math.sin(2 * Math.PI * (50 + 80 * Math.exp(-t / 0.03)) * t);
    const snare = Math.floor(i / beat) % 2 === 1 ? Math.exp(-t / (0.06 * decay)) * noise() * 0.9 : 0;
    const hat = Math.exp(-(i % (beat / 2)) / SR / (0.015 * decay)) * noise() * 0.35;
    const under = pad * [220, 277.2, 329.6].reduce((sum, hz) => sum + Math.sin((2 * Math.PI * hz * i) / SR), 0);
    channels[0][i] = kick + snare + hat + under;
    channels[1][i] = kick + 0.8 * snare + 1.1 * hat + under;
  }
  const by = 10 ** (peakDb / 20) / Math.max(...channels.map((c) => largestPeak(c, 0, n)));
  for (const c of channels) for (let i = 0; i < n; i++) c[i] *= by;
  return { sampleRate: SR, channels };
}

/**
 * One deck alone at the master, from its track's start (the crossfader at its end, the other deck paused): the
 * loudness at the master over `seconds` from `skip` seconds after the deck plays (half a second: a start's fade has
 * passed; 0: from just before it plays, so that a whole track is measured, the silence after it gated out), and the
 * decibels the master's limiter took off the largest sample that reached it meanwhile (0 when it had nothing to do),
 * from every reading the engine sent of the master's level, before the limiter, and of the limiter.
 */
async function alone({ engine, rig, sound }, deck, other, end, { skip = 0.5, seconds = 10 } = {}) {
  const blocks = sound.made.get('master').blocks;
  const peaks = [0, 0];
  other.play(false);
  rig.set('cross', 'value', end);
  deck.deck.seek(0);
  let from = skip ? Infinity : engine.frame;
  const off = engine.on('r', ({ v }) => v[0] > from && blocks.forEach((b, i) => (peaks[i] = Math.max(peaks[i], v[1 + READING_STRIDE * b + 4]))));
  deck.play(true);
  await until(() => sound.blocks.value(sound.made.get('cross').blocks[0], 'x') === end && sound.blocks.value(sound.made.get(deck.id).blocks[0], 'play') === 1, 5000, 'the deck alone');
  if (skip) from = engine.frame + skip * SR;
  await until(() => engine.frame >= from + seconds * SR, 30000, `${seconds} s of the master`);
  off();
  const lufs = analyzeChannels(SR, [0, 1].map((c) => engine.samples(c).slice(from, from + seconds * SR))).loudness;
  return { lufs, cut: 20 * Math.log10(peaks[0] / peaks[1]) };
}

test('the rule: a track is brought to the target; a quiet one is turned up by no more than the most, and no further than its peaks reach the limiter\'s ceiling; an unknown one is left as it is', () => {
  assert.equal(MATCH_TARGET_LUFS, -18);
  assert.equal(MATCH_MAX_BOOST_DB, 6);
  assert.equal(LIMITER_CEILING_DB, -0.3);
  const move = (loudness, peakDbfs = -20) => matchMove({ loudness, peakDbfs });
  assert.deepEqual(move(-8), { db: -10, held: '' });
  assert.deepEqual(move(-21), { db: 3, held: '' });
  assert.deepEqual(move(-18), { db: 0, held: '' });
  assert.deepEqual(move(-24), { db: 6, held: '' });
  assert.deepEqual(move(-24.01), { db: 6, held: 'most' }, 'the most it adds');
  assert.deepEqual(move(-60), { db: 6, held: 'most' });
  // its peaks: turned up only until they reach the ceiling (ReplayGain 2.0's clipping prevention)
  assert.deepEqual(move(-23, -1), { db: LIMITER_CEILING_DB - -1, held: 'peaks' });
  assert.deepEqual(move(-20, -3), { db: 2, held: '' }, 'room enough');
  assert.deepEqual(move(-30, -10), { db: 6, held: 'most' }, 'the most holds before the peaks');
  assert.deepEqual(move(-23, LIMITER_CEILING_DB), { db: 0, held: 'peaks' });
  assert.deepEqual(move(-23, 0), { db: 0, held: 'peaks' }, 'peaks past the ceiling already: not turned up');
  assert.deepEqual(move(-8, 0), { db: -10, held: '' }, 'and not turned down for them');
  assert.deepEqual([matchMove(null), matchMove(undefined), matchMove({ loudness: null, peakDbfs: -3 }), matchGain(null)], [{ db: 0, held: '' }, { db: 0, held: '' }, { db: 0, held: '' }, 1]);
  assert.equal(matchGain({ loudness: -18, peakDbfs: -1 }), 1);
  assert.equal(matchGain({ loudness: -8, peakDbfs: 0 }), 10 ** -0.5);
  assert.equal(matchGain({ loudness: -40, peakDbfs: -40 }), 10 ** (6 / 20));
  assert.ok(matchGain({ loudness: -40, peakDbfs: -40 }) < 4 && matchGain({ loudness: 0, peakDbfs: 0 }) > 0, 'within what the engine\'s deck takes as a gain (0 to 4)');
});

test('what Match\'s line says: the decibels to a tenth, a track at the target already, what holds a quiet one below it, and why it cannot be switched on', () => {
  const said = (loudness, peakDbfs = -20, on = true) => matchSaid({ on, ...matchMove({ loudness, peakDbfs }), why: '' });
  const level = 'Match on: this track is at Match\'s loudness already';
  assert.equal(said(-8), 'Match on: this track is turned down by 10.0 dB');
  assert.equal(said(-21), 'Match on: this track is turned up by 3.0 dB');
  assert.deepEqual([said(-18), said(-18.04), said(-17.96)], [level, level, level], 'under a twentieth of a decibel: no "0.0 dB"');
  assert.deepEqual([said(-18.06), said(-17.94)], ['Match on: this track is turned up by 0.1 dB', 'Match on: this track is turned down by 0.1 dB']);
  assert.equal(said(-30), 'Match on: this track is quiet. It is turned up by 6.0 dB, the most Match adds');
  assert.equal(said(-23, -1), 'Match on: this track is quiet. Its peaks let it be turned up by only 0.7 dB');
  assert.equal(said(-23, 0), 'Match on: this track is quiet. Its peaks reach the limiter: it is not turned up');
  assert.equal(said(-8, -20, false), 'Match off: each track plays at its own loudness');
  assert.deepEqual(['track', 'analysis', 'loudness'].map((why) => matchSaid({ on: false, db: 0, held: '', why })), ['Match needs a track on this deck', 'Match needs this track\'s loudness, and the track is still being analysed', 'Match needs this track\'s loudness, and none could be measured']);
  assert.equal(matchSaid({ on: true, db: 0, held: '', why: 'analysis' }), 'Match on: it starts once this deck has a track whose loudness is known');
});

test('Match on the real engine: refused until the loudness is known; the deck\'s gain is sent on a load, on the switch and when the analysis arrives; it stays on for the next track and at every level', async () => {
  const { engine, rig, sound, close } = await desk(2);
  try {
    const a = rig.get('deck:A');
    const block = () => sound.made.get('deck:A').blocks[0];
    const gain = () => sound.blocks.value(block(), 'gain');
    const loud = steady(12, -8, 0);
    const quiet = steady(12, -30, 1);
    const [la, lq] = [loud, quiet].map((t) => kept(analyzeChannels(SR, t.channels, undefined, MAX), MAX));
    assert.ok(Math.abs(la.loudness + 8) < 1e-3 && Math.abs(lq.loudness + 30) < 1e-3, `the tracks read ${la.loudness} and ${lq.loudness} LUFS`);
    // no track: it cannot be switched on, and says why
    assert.deepEqual(matchOf(a), { on: false, db: 0, held: '', why: 'track' });
    assert.equal(a.matching(true), false);
    assert.equal(a.controls.match, false);
    // a track whose analysis is still to come: not yet
    await sound.load(a, loud, { id: 'loud', title: 'Loud' }, null, true);
    assert.deepEqual(matchOf(a), { on: false, db: 0, held: '', why: 'analysis' });
    assert.equal(a.matching(true), false);
    assert.equal(gain(), 1);
    // its analysis arrives: now it can, and the engine's deck takes the gain
    await sound.analysed('loud', la);
    assert.equal(matchOf(a).why, '');
    assert.ok(Math.abs(matchOf(a).db + 10) < 1e-3);
    assert.equal(gain(), 1, 'Match is off: the track plays as it is');
    assert.equal(a.matching(true), true);
    assert.equal(gain(), matchGain(la), 'on the switch');
    // the next track, loaded with its analysis: Match stays on, and the gain is the new track's (the most it adds)
    await sound.load(a, quiet, { id: 'quiet', title: 'Quiet' }, lq);
    assert.equal(a.controls.match, true);
    assert.deepEqual([matchOf(a).db, gain()], [MATCH_MAX_BOOST_DB, 10 ** (MATCH_MAX_BOOST_DB / 20)], 'on a load');
    // a track loaded before its analysis plays as it is until the analysis arrives
    await sound.load(a, loud, { id: 'loud', title: 'Loud' }, null, true);
    assert.deepEqual([matchOf(a), gain()], [{ on: true, db: 0, held: '', why: 'analysis' }, 1]);
    await sound.analysed('loud', la);
    assert.equal(gain(), matchGain(la), 'when the analysis arrives');
    // one whose analysis will not come: Match stays on and does nothing; off, it cannot be switched on again
    await sound.load(a, loud, { id: 'other', title: 'Other' });
    assert.deepEqual([matchOf(a), gain()], [{ on: true, db: 0, held: '', why: 'loudness' }, 1]);
    assert.equal(a.matching(false), true);
    assert.equal(a.matching(true), false);
    // down to level 1 (where Match shows too) and up again: the switch stays as it is, as Keep key does
    await sound.load(a, loud, { id: 'loud', title: 'Loud' }, la);
    assert.equal(a.matching(true), true);
    rig.load(setupOf(1));
    await sound.settle();
    assert.equal(rig.get('deck:A').controls.match, true);
    assert.equal(gain(), matchGain(la));
    rig.load(setupOf(2));
    await sound.settle();
    assert.deepEqual([rig.get('deck:A').controls.match, rig.get('deck:B').controls.match, gain()], [true, false, matchGain(la)]);
    assert.deepEqual([engine.refused ?? 0, engine.rejected ?? 0], [0, 0]);
  } finally {
    close();
  }
});

test('two tracks about 13 LU apart leave the master within 0.5 LU of each other and of the target with Match on, the limiter after it; nothing clicks as Match is switched while a track plays', async (t) => {
  const d = await desk(2);
  const { engine, rig, sound, close } = d;
  try {
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    const tracks = [steady(40, -8, 0), steady(40, -21, 1)];
    const read = tracks.map((x) => kept(analyzeChannels(SR, x.channels, undefined, MAX), MAX));
    const peaks = tracks.map((x) => Math.max(...x.channels.map((c) => largestPeak(c, 0, c.length))));
    assert.ok(peaks.every((p) => p < 1), `no track clips: peaks ${peaks}`);
    await sound.load(a, tracks[0], { id: 'a', title: 'A' }, read[0]);
    await sound.load(b, tracks[1], { id: 'b', title: 'B' }, read[1]);
    assert.equal(rig.get('master').controls.limit, true, 'the limiter is on, after the decks');
    // Match off: each track at its own loudness
    const off = [(await alone(d, a, b, 0)).lufs, (await alone(d, b, a, 1)).lufs];
    // Match on, on both; switched while deck B plays: no click
    const [click] = await across(engine, async () => {
      assert.equal(b.matching(true), true);
      await until(() => sound.blocks.value(sound.made.get('deck:B').blocks[0], 'gain') === matchGain(read[1]), 5000, 'the gain sent');
    });
    assert.equal(a.matching(true), true);
    const on = [(await alone(d, a, b, 0)).lufs, (await alone(d, b, a, 1)).lufs];
    const [back] = await across(engine, async () => {
      b.matching(false);
      await until(() => sound.blocks.value(sound.made.get('deck:B').blocks[0], 'gain') === 1, 5000, 'the gain back');
    });
    t.diagnostic(`the tracks read ${read.map((x) => x.loudness.toFixed(3)).join(' and ')} LUFS; at the master with Match off ${off.map((x) => x.toFixed(3)).join(' and ')} LUFS (${(off[0] - off[1]).toFixed(3)} LU apart), with Match on ${on.map((x) => x.toFixed(3)).join(' and ')} LUFS (${Math.abs(on[0] - on[1]).toFixed(3)} LU apart)`);
    t.diagnostic(`Match switched while a track plays: the largest step was ${click.step.toFixed(3)} (on) and ${back.step.toFixed(3)} (off) of the bound of a 5 ms glide`);
    assert.ok(Math.abs(off[0] - off[1] - 13) < 0.5, `Match off: ${off[0] - off[1]} LU apart`);
    assert.ok(Math.abs(off[0] - read[0].loudness) < 0.5 && Math.abs(off[1] - read[1].loudness) < 0.5, 'Match off: each track as it is');
    assert.ok(Math.abs(on[0] - on[1]) < 0.5, `Match on: ${on[0] - on[1]} LU apart`);
    assert.ok(on.every((x) => Math.abs(x - MATCH_TARGET_LUFS) < 0.5), `Match on: ${on} LUFS`);
    assert.ok(click.step <= 1.0005 && back.step <= 1.0005, `a step of ${click.step} and ${back.step} of the bound`);
  } finally {
    close();
  }
});

test('Match brings a track to the target at a deck\'s rate of 1: at another rate (the Tempo fader or Sync) the deck\'s cubic read and the moved spectrum change its loudness a little, which Match does not follow', async (t) => {
  const d = await desk(4);
  const { rig, sound, close } = d;
  try {
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    const track = steady(40, -21, 1);
    const read = kept(analyzeChannels(SR, track.channels, undefined, MAX), MAX);
    await sound.load(b, track, { id: 'b', title: 'B' }, read);
    assert.equal(b.matching(true), true);
    const at = {};
    for (const rate of [1, 0.94, 1.06]) {
      rig.set('deck:B', 'tempo', tempoOf(rate));
      await until(() => Math.abs(sound.blocks.value(sound.made.get('deck:B').blocks[0], 'rate') - rate) < 1e-9, 5000, `the rate ${rate}`);
      at[rate] = (await alone(d, b, a, 1)).lufs;
    }
    const gaps = [0.94, 1.06].map((r) => at[r] - at[1]);
    t.diagnostic(`a matched track at the master: ${at[1].toFixed(3)} LUFS at a rate of 1, ${at[0.94].toFixed(3)} at 0.94 (${gaps[0].toFixed(3)} LU), ${at[1.06].toFixed(3)} at 1.06 (${gaps[1].toFixed(3)} LU)`);
    assert.ok(Math.abs(at[1] - MATCH_TARGET_LUFS) < 0.05, `at a rate of 1: ${at[1]} LUFS`);
    // docs/how-it-is-verified.md and patchdeck:MATCH state this: under half a loudness unit either way at plus or minus 6 %
    assert.ok(gaps.every((g) => Math.abs(g) < 0.5), `at 0.94 and 1.06: ${gaps} LU from the rate of 1`);
  } finally {
    close();
  }
});

test('quiet tracks whose peaks stand high are turned up only until their peaks reach the limiter\'s ceiling: the limiter has nothing to do, each leaves the master at its loudness moved by exactly that, and Match says what holds it', async (t) => {
  const d = await desk(2);
  const { rig, sound, close } = d;
  try {
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    // a loud master, and two drum loops whose sample peak is -1 dBFS: a tight one and sparse hits over a quiet pad
    const tracks = [steady(40, -8, 0), hits(40, -45, -1, 1, 0.4), hits(40, -34, -1, 2, 0.15)];
    const read = tracks.map((x) => kept(analyzeChannels(SR, x.channels, undefined, MAX), MAX));
    const moves = read.map(matchMove);
    t.diagnostic(read.map((r, i) => `track ${i}: ${r.loudness.toFixed(3)} LUFS, sample peak ${r.peakDbfs.toFixed(3)} dBFS, Match moves it ${moves[i].db.toFixed(3)} dB (${moves[i].held || 'to the target'})`).join('; '));
    assert.ok(read.slice(1).every((r) => Math.abs(r.peakDbfs + 1) < 1e-6 && r.loudness < MATCH_TARGET_LUFS - 1), 'quiet tracks, peaks at -1 dBFS');
    await sound.load(a, tracks[0], { id: 'a', title: 'A' }, read[0]);
    assert.equal(a.matching(true), true);
    const whole = { skip: 0, seconds: 41 }; // each 40 s track from its start to its end
    const master = await alone(d, a, b, 0, whole);
    for (const i of [1, 2]) {
      await sound.load(b, tracks[i], { id: `b${i}`, title: 'B' }, read[i]);
      assert.equal(b.matching(true), true);
      assert.deepEqual(matchOf(b), { on: true, ...moves[i], why: '' }, 'what the line says comes from this');
      const heard = await alone(d, b, a, 1, whole);
      t.diagnostic(`at the master with Match on: the loud master ${master.lufs.toFixed(3)} LUFS (the limiter took ${master.cut.toFixed(4)} dB), track ${i} ${heard.lufs.toFixed(3)} LUFS (the limiter took ${heard.cut.toFixed(4)} dB)`);
      assert.ok(heard.cut < 0.01, `the limiter has nothing to do: it took ${heard.cut} dB off track ${i}'s largest sample`);
      assert.ok(Math.abs(heard.lufs - (read[i].loudness + moves[i].db)) < 0.05, `track ${i} at the master: ${heard.lufs} LUFS`);
    }
    assert.ok(master.cut < 0.01 && Math.abs(master.lufs - MATCH_TARGET_LUFS) < 0.05, `the loud master at the master: ${master.lufs} LUFS, the limiter took ${master.cut} dB`);
    // what held the quiet ones: their peaks, turned up to the ceiling exactly
    assert.deepEqual(moves.map((m) => m.held), ['', 'peaks', 'peaks']);
    assert.ok(moves.slice(1).every((m, i) => m.db === LIMITER_CEILING_DB - read[i + 1].peakDbfs));
  } finally {
    close();
  }
});
