// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Desk 4, Match, on the real engine (WebAssembly, in Node) and the real analysis (track-analysis's
// WebAssembly build, through its worker's own function): the Tempo fader's speed is exact, a nudge comes
// back to the very same speed, Sync brings two analysed tracks of different tempos to one tempo with
// their beats together, the waveform's bar marks fall on the grid's bars, and a track is analysed once.
// The engine is driven frame by frame here, so every figure is exact and does not depend on timers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import init, { mono_mix, tempo_alternatives } from '@chethandvg/track-analysis/web';
import { analyzeChannels } from '@chethandvg/track-analysis/worker';
import { ANALYSIS_FORM, Analyses, MOST_READINGS, analysisBytes, analysisDue, factsOf, fitsAnalysis, kept, sayFacts, withReading } from '../../src/analysis.js';
import { TABLE } from '../../src/device.js';
import { NUDGE, Rig, matchRate, phaseShift, rateOf, tempoBpm, tempoOf } from '../../src/rig.js';
import { setupOf } from '../desks.mjs';
import { Sound, TrackDeck, trackOf } from '../../src/sound.js';
import { MATCH, beatTrack, samplesOf, trueOffsetMs } from '../beat-track.mjs';
import { NodeEngine, compile, sleep, tone } from './node-engine.mjs';

const SR = 48000;
const MAX = TABLE.standard.analysisSeconds;
await init({ module_or_path: readFileSync(new URL('../../node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', import.meta.url)) });

/** The analysis of one channel, as the app keeps it. */
const analyse = (ch, sr) => kept(analyzeChannels(sr, [ch], undefined, MAX), MAX);

/** Desk 2 with form-4 decks on the real engine; the engine stops rendering by itself once the desk stands. */
async function desk() {
  const wasm = await compile();
  const engine = (await NodeEngine.create(wasm, { sampleRate: SR })).run();
  const setup = { ...setupOf(2), modules: setupOf(2).modules.map((m) => (m.type === 'deck' ? { ...m, form: 4 } : m)) };
  const rig = new Rig(setup, { makeDeck: (m, r) => new TrackDeck(m, r) });
  const sound = new Sound({ ctx: /** @type {any} */ ({ sampleRate: SR }), engine: /** @type {any} */ (engine), wasm, row: TABLE.standard });
  await sound.attach(rig);
  return { engine, rig, sound, block: (id) => sound.made.get(id).blocks[0] };
}

/** Renders until `promise` settles, 800 frames (one reading) at a time; gives its value. */
async function renderUntil(engine, promise) {
  let done = false;
  const value = promise.finally(() => (done = true));
  while (!done) {
    engine.render(800);
    await sleep(0);
  }
  return value;
}

/** A deck's speed from two readings `frames` apart: track seconds per output second. */
function speedOf(engine, block, trackRate, frames = 96000) {
  const r1 = engine.reading(block);
  engine.render(frames);
  const r2 = engine.reading(block);
  return ((r2.position - r1.position) / trackRate) / ((r2.frame - r1.frame) / SR);
}

test('a track and its beat grid: the first bar start of the grid falls on a bar mark, and the waveform is the peaks, beat by beat', () => {
  // A grid at 120 bpm whose bar starts at 0.8 s (a beat at 0.3 s, the next one starts a bar), and peaks
  // (100 a second) that are silent but for a low peak at 0.8 s and a high one at 10.3 s.
  const peaks = new Float32Array(3 * 1200);
  peaks[3 * 80] = 0.5;
  peaks[3 * 1030 + 2] = 0.5;
  const grid = { first_beat: 0.3, bpm: 120, bar_beat: 1 };
  const analysis = { form: ANALYSIS_FORM, seconds: 12, pps: 100, peaks, tempo: { bpm: 120, confidence: 0.5, grid, readings: [{ bpm: 120, num: 1, den: 1, grid }], chosen: -1 }, key: { name: 'Am', tonic: 9, minor: true, confidence: 0.7 }, maxSeconds: MAX, fileHash: '' };
  const t = trackOf({ id: 'x', title: 'X' }, { seconds: 12, sampleRate: 44100 }, { analysis });
  assert.equal(t.t0, 0.8 - 2); // the bar start at or before the start of the track
  assert.equal(t.from, 2.4); // the track starts 2.4 beats in
  assert.equal(t.beats, (12 + 1.2) / 0.5);
  assert.equal(t.columns, Math.round(t.beats * 24));
  const cpb = t.columns / t.beats; // what the kit's waveform takes as columns a beat
  const lit = (band) => [...t[band].keys()].filter((j) => t[band][j] > 0).map((j) => j / cpb);
  // the low peak at 0.8 s is beat 4: a bar mark (every fourth beat from beat 0)
  assert.ok(lit('low').length > 0 && lit('low').every((b) => Math.abs(b - 4) < 1 / 12), `low lit at beats ${lit('low')}`);
  // the high one at 10.3 s is beat (10.3 + 1.2) / 0.5 = 23
  assert.ok(lit('high').every((b) => Math.abs(b - 23) < 1 / 12), `high lit at beats ${lit('high')}`);
  assert.equal(t.key, 'Am');
  assert.equal(t.grid, true);
  // No tempo found: a "beat" is a second from the start, and the peaks still draw the waveform.
  const flat = trackOf({ id: 'y', title: 'Y' }, { seconds: 12, sampleRate: 44100 }, { analysis: { ...analysis, tempo: null } });
  assert.deepEqual([flat.bpm, flat.t0, flat.from, flat.beats, flat.grid, flat.analysed], [60, 0, 0, 12, false, true]);
});

test('Sync takes the other deck\'s tempo, half or twice it, within the Tempo fader; the beats are moved the short way', () => {
  assert.deepEqual(matchRate(120, 124), { rate: 124 / 120, times: 1 });
  assert.deepEqual(matchRate(124, 63), { rate: 126 / 124, times: 2 }); // read at half tempo: twice it
  assert.deepEqual(matchRate(70, 136), { rate: 68 / 70, times: 0.5 });
  assert.equal(matchRate(100, 120), null); // 20 % is past the fader's 8 %
  assert.equal(phaseShift(10.25, 3.5, 1), 0.25);
  assert.equal(phaseShift(10.75, 3, 1), 0.25); // the short way, across the beat
  assert.ok(Math.abs(phaseShift(4.1, 3.0, 2) + 0.1) < 1e-12); // twice the tempo: the other's beats and the halves between
  // A deck whose track starts at beat 2 stands at 2.1: the short way (0.4 back) would go before the
  // start, where the engine stops a move, so it goes one beat on instead (0.6 on), which lines up as well.
  assert.ok(Math.abs(phaseShift(2.1, 0.7, 1, 2) - 0.6) < 1e-12, `${phaseShift(2.1, 0.7, 1, 2)}`);
  assert.ok(Math.abs(phaseShift(2.5, 1.1, 1, 2) + 0.4) < 1e-12); // back to 2.1: still in the track, the short way
});

test('a tempo of +x % plays x % faster, within 1e-9, at both sample rates', async (t) => {
  const { engine, rig, sound, block } = await desk();
  try {
    await sound.load(rig.get('deck:A'), tone(300, 30, 0.3, 48000), { id: 'a', title: 'A' });
    await sound.load(rig.get('deck:B'), tone(300, 30, 0.3, 44100), { id: 'b', title: 'B' });
    engine.stop();
    for (const id of ['deck:A', 'deck:B']) rig.get(id).play(true);
    for (const x of [8, 3.7, 0, -2.5, -8]) {
      for (const [id, trackRate] of [['deck:A', 48000], ['deck:B', 44100]]) {
        rig.set(id, 'tempo', tempoOf(1 + x / 100));
        engine.render(1600); // the new speed lands
        const speed = speedOf(engine, block(id), trackRate);
        const off = Math.abs(speed / (1 + x / 100) - 1);
        t.diagnostic(`${id} (${trackRate} Hz track), tempo ${x >= 0 ? '+' : ''}${x} %: ${speed.toFixed(12)} times as fast, off by ${off.toExponential(2)}`);
        assert.ok(off < 1e-9, `${id} at ${x} %: ${speed}`);
      }
    }
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    engine.stop();
  }
});

test('a nudge bends the speed by 4 % while it is held and comes back to the exact speed', async (t) => {
  const { engine, rig, sound, block } = await desk();
  try {
    const a = rig.get('deck:A');
    await sound.load(a, tone(300, 30, 0.3, 48000), { id: 'a', title: 'A' });
    engine.stop();
    a.play(true);
    rig.set('deck:A', 'tempo', tempoOf(1.025));
    const base = rateOf(a.controls.tempo);
    engine.render(1600);
    for (const way of [1, -1]) {
      a.nudge(way);
      engine.render(1600);
      const bent = speedOf(engine, block('deck:A'), 48000);
      a.nudge(0);
      engine.render(1600);
      const back = speedOf(engine, block('deck:A'), 48000);
      t.diagnostic(`nudge ${way > 0 ? 'faster' : 'slower'}: ${bent.toFixed(12)} (asked ${(base * (1 + way * NUDGE)).toFixed(12)}); let go: ${back.toFixed(12)} (the fader's ${base.toFixed(12)})`);
      assert.ok(Math.abs(bent / (base * (1 + way * NUDGE)) - 1) < 1e-9, `bent ${bent}`);
      assert.ok(Object.is(sound.blocks.value(block('deck:A'), 'rate'), base), 'the engine holds the fader\'s speed exactly again');
      assert.ok(Object.is(a.deck.rate, base), 'and so does the deck');
      assert.ok(Math.abs(back / base - 1) < 1e-9, `back ${back}`);
    }
  } finally {
    engine.stop();
  }
});

test('Sync: two analysed tracks of 120 and 124 bpm play at one tempo, their beats together, and stay so', async (t) => {
  const { engine, rig, sound, block } = await desk();
  try {
    const sr = 44100;
    const [A, B] = MATCH;
    const chans = MATCH.map((m) => samplesOf(beatTrack(m.bpm, { first: m.first }), 60, sr));
    const [aa, ab] = chans.map((ch) => analyse(ch, sr));
    t.diagnostic(`analysed: ${aa.tempo.bpm} bpm (first beat ${aa.tempo.grid.first_beat.toFixed(4)} s, true ${A.first}), ${ab.tempo.bpm} bpm (first beat ${ab.tempo.grid.first_beat.toFixed(4)} s, true ${B.first})`);
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    await sound.load(a, { sampleRate: sr, channels: [chans[0]] }, { id: 'a', title: 'A' }, aa);
    await sound.load(b, { sampleRate: sr, channels: [chans[1]] }, { id: 'b', title: 'B' }, ab);
    assert.equal(a.deck.track.grid && b.deck.track.grid, true);
    engine.stop();
    a.play(true);
    b.play(true);
    engine.render(48000 * 3);
    const offset = () => {
      const [ra, rb] = [engine.reading(block('deck:A')), engine.reading(block('deck:B'))];
      assert.equal(ra.frame, rb.frame); // one reading of both
      const rate = rateOf(b.controls.tempo);
      const truth = trueOffsetMs({ time: ra.position / sr, bpm: A.bpm, first: A.first }, { time: rb.position / sr, bpm: B.bpm, first: B.first, rate });
      const grid = phaseShift(b.deck.beatAt(rb.position), a.deck.beatAt(ra.position), 1) * (60 / tempoBpm(b)) * 1000;
      return { truth, grid };
    };
    const before = offset();
    const said = await renderUntil(engine, b.sync(true));
    engine.render(4800); // the move lands: a fade out, the jump, a fade in
    const after = offset();
    const same = Math.abs(tempoBpm(b) / tempoBpm(a) - 1);
    engine.render(48000 * 30);
    const later = offset();
    t.diagnostic(`said "Deck B: ${said}"`);
    t.diagnostic(`tempo: deck A ${tempoBpm(a).toFixed(9)} bpm, deck B ${tempoBpm(b).toFixed(9)} bpm (off by ${same.toExponential(2)})`);
    t.diagnostic(`beats apart before Sync ${before.truth.toFixed(2)} ms; after it ${after.truth.toFixed(3)} ms by the true beats, ${after.grid.toExponential(2)} ms by the two grids; 30 s later ${later.truth.toFixed(3)} ms`);
    assert.equal(b.controls.sync, true);
    assert.match(said, /^Same beat as song A, 120\.0 BPM; beats lined up\. The speeds of song B and song A are as the app read them$/);
    assert.ok(same < 1e-9, `tempos ${tempoBpm(a)} and ${tempoBpm(b)}`);
    assert.ok(Math.abs(after.grid) < 0.001, `by the grids ${after.grid} ms`);
    assert.ok(Math.abs(after.truth) < 5, `by the true beats ${after.truth} ms`);
    assert.ok(Math.abs(later.truth - after.truth) < 0.5, `drift over 30 s: ${later.truth - after.truth} ms`);
    // Sync off, then a deck with no grid cannot sync, and says why.
    assert.equal(await b.sync(false), 'Same beat off');
    await sound.load(a, tone(300, 30, 0.3, 48000), { id: 'c', title: 'C' }).catch(() => {});
    assert.equal(await b.sync(true), 'Same beat needs a second song with a steady beat');
    assert.equal(b.controls.sync, false);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    engine.stop();
  }
});

test('Cue: on the nearest beat with a beat grid, at the exact place without one', async () => {
  const { engine, rig, sound } = await desk();
  try {
    const a = rig.get('deck:A');
    await sound.load(a, tone(300, 30, 0.3, 48000), { id: 'plain', title: 'No grid' });
    a.deck.seek(3.37); // a "beat" is a second without a grid
    assert.equal(a.cue(), 'set');
    assert.equal(a.deck.cue, 3.37);
    const ch = samplesOf(beatTrack(MATCH[0].bpm, { first: MATCH[0].first }), 30, 44100);
    await sound.load(a, { sampleRate: 44100, channels: [ch] }, { id: 'grid', title: 'Grid' }, analyse(ch, 44100));
    a.deck.seek(10.3);
    assert.equal(a.cue(), 'set');
    assert.equal(a.deck.cue, 10);
    assert.equal(a.deck.beat, 10);
  } finally {
    engine.stop();
  }
});

test('load, Sync, then Play: a deck that stands at its track\'s start lines its beats up by moving on, not back past the start', async (t) => {
  const { engine, rig, sound, block } = await desk();
  try {
    const sr = 44100;
    const [A, B] = MATCH;
    const chans = MATCH.map((m) => samplesOf(beatTrack(m.bpm, { first: m.first }), 40, sr));
    const [aa, ab] = chans.map((ch) => analyse(ch, sr));
    const [a, b] = [rig.get('deck:A'), rig.get('deck:B')];
    await sound.load(a, { sampleRate: sr, channels: [chans[0]] }, { id: 'a', title: 'A' }, aa);
    await sound.load(b, { sampleRate: sr, channels: [chans[1]] }, { id: 'b', title: 'B' }, ab);
    engine.stop();
    a.play(true);
    engine.render(48000);
    // Sync while deck B stands at the start of its track: it takes the tempo; the beats wait for Play
    assert.match(await renderUntil(engine, b.sync(true)), /the beats line up once both play/);
    // deck A plays on until the short way for B's beats is back by 0.3 to 0.45 of a beat: past its start
    const short = () => phaseShift(b.deck.track.from, a.deck.beatAt(engine.reading(block('deck:A')).position), 1);
    for (let n = 0; n < 2000 && !(short() < -0.3 && short() > -0.45); n += 1) engine.render(128);
    const asked = short();
    const aligned = [];
    const align = sound.align.bind(sound);
    sound.align = (m) => aligned[aligned.push(align(m)) - 1];
    b.play(true); // the deck starts: its beats are lined up
    const moved = await renderUntil(engine, aligned[0]);
    engine.render(4800); // the move lands: a fade out, the jump, a fade in
    const [ra, rb] = [engine.reading(block('deck:A')), engine.reading(block('deck:B'))];
    const truth = trueOffsetMs({ time: ra.position / sr, bpm: A.bpm, first: A.first }, { time: rb.position / sr, bpm: B.bpm, first: B.first, rate: rateOf(b.controls.tempo) });
    const grid = phaseShift(b.deck.beatAt(rb.position), a.deck.beatAt(ra.position), 1) * (60 / tempoBpm(b)) * 1000;
    t.diagnostic(`the short way was ${asked.toFixed(3)} beats; moved ${moved.toFixed(3)} beats; beats apart ${truth.toFixed(3)} ms by the true beats, ${grid.toExponential(2)} ms by the grids`);
    assert.ok(moved > 0.5 && moved < 0.75, `moved ${moved} beats`);
    assert.ok(Math.abs(grid) < 0.001, `by the grids ${grid} ms`);
    assert.ok(Math.abs(truth) < 5, `by the true beats ${truth} ms`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    engine.stop();
  }
});

test('a track loaded before its analysis has no overview made for it, takes the analysis once, where it is, and gets an overview from the engine if the analysis does not come', async () => {
  const { engine, rig, sound } = await desk();
  try {
    const sr = 44100;
    const ch = samplesOf(beatTrack(MATCH[0].bpm, { first: MATCH[0].first }), 30, sr);
    const a = rig.get('deck:A');
    await sound.load(a, { sampleRate: sr, channels: [ch] }, { id: 'x', title: 'X' }, null, true);
    assert.deepEqual([a.deck.track.columns, a.deck.track.analysing, a.deck.track.grid], [0, true, false], 'no overview: the analysis draws the bar');
    a.deck.seek(7.25); // seconds, without a grid
    const analysis = analyse(ch, sr);
    sound.analysed('x', analysis);
    const track = a.deck.track;
    assert.ok(track.grid && track.columns > 0 && Math.abs(a.deck.time - 7.25) < 1e-9, `${track.columns} columns, at ${a.deck.time} s`);
    sound.analysed('x', analysis); // the same analysis again (it comes by two ways): nothing changes
    assert.equal(a.deck.track, track);
    // another reading of the tempo (twice it): the deck takes its grid and stays where it is in the music
    const twice = analysis.tempo.readings.findIndex((r) => r.num === 2 && r.den === 1);
    sound.analysed('x', withReading(analysis, twice));
    assert.ok(Math.abs(a.deck.track.bpm - 2 * analysis.tempo.bpm) < 1e-9 && Math.abs(a.deck.time - 7.25) < 1e-9, `${a.deck.track.bpm} bpm at ${a.deck.time} s`);
    // a track whose analysis will not come: the deck stops waiting
    await sound.load(a, { sampleRate: sr, channels: [ch] }, { id: 'y', title: 'Y' }, null, true);
    sound.analysed('y', null);
    assert.equal(a.deck.track.analysing, false);
    // with the track decoded once more, the engine measures its waveform, and the deck stays where it is
    a.deck.seek(3.5);
    let decodes = 0;
    const again = async () => ((decodes += 1), { sampleRate: sr, channels: [ch] });
    await Promise.all([sound.analysed('y', null, again), sound.analysed('y', null, again)]); // the news can come by two ways: measured once
    assert.ok(a.deck.track.columns > 0 && !a.deck.track.analysing && Math.abs(a.deck.time - 3.5) < 1e-9 && decodes === 1, `${a.deck.track.columns} columns at ${a.deck.time} s, decoded ${decodes} times`);
    // and one loaded with no analysis coming has the engine's overview at once
    await sound.load(a, { sampleRate: sr, channels: [ch] }, { id: 'z', title: 'Z' });
    assert.ok(a.deck.track.columns > 0 && !a.deck.track.analysing);
  } finally {
    engine.stop();
  }
});

test('the decoded channels the page hands to the worker give the peaks, tempo and key that the one-channel mix it handed over before gave, bit for bit; the loudness is that of the channels, not of their mix', () => {
  const sr = 44100;
  const l = samplesOf(beatTrack(124, { first: 0.311 }), 20, sr);
  const r = Float32Array.from(l, (v, i) => 0.6 * v + 0.1 * Math.sin(i / 7));
  const both = new Float32Array(2 * l.length);
  l.forEach((v, i) => ((both[2 * i] = v), (both[2 * i + 1] = r[i])));
  const mono = mono_mix(both, 2); // track-analysis's own mix, which the page made itself until it handed the channels over
  const [one, two] = [analyzeChannels(sr, [mono], undefined, MAX), analyzeChannels(sr, [l, r], undefined, MAX)];
  assert.ok(Buffer.from(one.peaks.values.buffer).equals(Buffer.from(two.peaks.values.buffer)), 'the same peaks');
  assert.deepEqual(one.tempo, two.tempo);
  assert.deepEqual(one.key, two.key);
  assert.ok(Number.isFinite(one.loudness) && Number.isFinite(two.loudness) && Math.abs(one.loudness - two.loudness) > 0.1, `the mix on both sides reads ${one.loudness} LUFS, the two channels ${two.loudness}`);
});

test('a deck lays its Tempo reading row out for the most readings a track can have: the tracker\'s own and track-analysis\'s related tempos', () => {
  // the analysis offers the tracker's tempo and its tempo_alternatives (kept, above); swept far past the tracker's 40 to 240 bpm
  const counts = new Map();
  for (let bpm = 10; bpm <= 400; bpm += 0.25) counts.set(bpm, 1 + tempo_alternatives(bpm).length);
  assert.equal(Math.max(...counts.values()), MOST_READINGS);
  assert.equal(counts.get(100), MOST_READINGS, 'all of them at 100 bpm');
  assert.equal(kept({ duration_s: 1, peaks: { points_per_second: 100, values: new Float32Array(3) }, tempo: { bpm: 100, confidence: 1, grid: {}, alternatives: tempo_alternatives(100) }, key: null }, MAX).tempo.readings.length, MOST_READINGS, 'as the app keeps them');
});

test('a track is analysed only when its length is known and its analysis fits the device; the list says the doubt the deck says', () => {
  const wav = (s) => s * 44100 * 4; // bytes of a 16-bit stereo WAV
  const mp3 = (s) => s * 24000; // bytes of an MP3 at 192 kbit/s
  const mib = (s, size, max) => analysisBytes(s, size, max) / 2 ** 20;
  assert.equal(analysisBytes(600, wav(600), 120), 3 * wav(600) + 600 * 44100 * 20 + (120 * 2.25 + 96) * 2 ** 20);
  assert.equal(fitsAnalysis(null, 1e6, TABLE.standard), false, 'an unknown length waits');
  assert.equal(fitsAnalysis(600, wav(600), TABLE.standard), true, `a 10-minute WAV on a standard device (${mib(600, wav(600), 120).toFixed(1)} MiB)`);
  assert.equal(fitsAnalysis(600, mp3(600), TABLE.small), false, 'longer than a small device\'s deck holds (6 minutes)');
  assert.equal(fitsAnalysis(360, mp3(360), TABLE.small), true, `a 6-minute MP3 on a small device (${mib(360, mp3(360), 60).toFixed(1)} MiB)`);
  assert.equal(fitsAnalysis(300, wav(300), TABLE.small), true, `a 5-minute WAV on a small device (${mib(300, wav(300), 60).toFixed(1)} MiB)`);
  assert.equal(fitsAnalysis(360, wav(360), TABLE.small), false, `a 6-minute WAV on a small device: past its analysis memory (${mib(360, wav(360), 60).toFixed(1)} MiB)`);
  assert.equal(fitsAnalysis(300, 300 * 2 ** 20, TABLE.standard), false, 'a 5-minute file of 300 MiB: past the analysis memory');
  const grid = { first_beat: 0, bpm: 128, bar_beat: 0 };
  const a = { tempo: { bpm: 128, grid, confidence: 0, readings: [{ bpm: 128, num: 1, den: 1, grid }, { bpm: 64, num: 1, den: 2, grid: { ...grid, bpm: 64 } }], chosen: -1 }, key: { name: 'Gm', tonic: 7, minor: true, confidence: 0.286 } };
  assert.equal(sayFacts(factsOf(/** @type {any} */ (a))), '128.0 BPM (as analysed), key Gm (uncertain)');
  assert.equal(sayFacts(factsOf(withReading(/** @type {any} */ ({ ...a, key: { ...a.key, confidence: 0.7 } }), 1))), '64.0 BPM, key Gm');
  assert.equal(sayFacts({ bpm: null, key: 'Am', keySure: true }), 'No steady beat, key Am');
  // the loudness, where one was measured: kept with the track's other facts, and said after them
  assert.equal(factsOf(/** @type {any} */ (a)).lufs, null);
  assert.equal(factsOf(/** @type {any} */ ({ ...a, loudness: -9.26 })).lufs, -9.26);
  assert.equal(sayFacts(factsOf(/** @type {any} */ ({ ...a, loudness: -9.26 }))), '128.0 BPM (as analysed), key Gm (uncertain), loudness −9.3 LUFS');
  assert.equal(sayFacts({ bpm: null, key: '', lufs: -30 }), 'No steady beat, loudness −30.0 LUFS');
});

/** A store in memory, with what the Analyses use of the IndexedDB one. */
function memoryStore() {
  const data = new Map();
  return { data, keys: async () => [...data.keys()], get: async (_s, k) => data.get(k), put: async (_s, k, v) => data.set(k, v), remove: async (_s, ks) => ks.forEach((k) => data.delete(k)) };
}

/** A worker that runs track-analysis's own function, as the real worker does, a moment later. */
function fakeWorker(log) {
  const w = new EventTarget();
  w.postMessage = (m, transfer) => {
    log.posted += 1;
    log.message = m;
    log.transfer = transfer;
    setTimeout(() => {
      const result = analyzeChannels(m.sampleRate, m.channels, (done) => w.dispatchEvent(new MessageEvent('message', { data: { id: m.id, progress: done } })), m.maxSeconds);
      w.dispatchEvent(new MessageEvent('message', { data: { id: m.id, result } }));
    });
  };
  w.terminate = () => (log.ended += 1);
  return /** @type {any} */ (w);
}

test('a track is analysed once, in the worker, from its decoded channels, and kept: a later visit reads it; one kept in an older form is made again, with the tempo reading the person chose; another file under its fingerprint, a removed one, a failure and a silent worker', async () => {
  const sr = 44100;
  const l = samplesOf(beatTrack(120, { first: 0.137 }), 20, sr);
  const r = Float32Array.from(l, (v) => 0.5 * v);
  const decoder = () => ({ decodeAudioData: async () => ({ sampleRate: sr, numberOfChannels: 2, getChannelData: (c) => [l, r][c] }) });
  const store = memoryStore();
  const log = { posted: 0, read: 0, ended: 0 };
  let hash = 'h1'; // the whole file's hash, as the reader gives it
  const reader = (/** @type {Blob} */ f, /** @type {boolean} */ withHash) => ((log.read += 1), f.arrayBuffer().then((bytes) => ({ bytes, hash: withHash ? hash : '' })));
  const parts = { able: true, maxSeconds: MAX, stallSeconds: 5, decoder, worker: () => fakeWorker(log), read: reader };
  const first = new Analyses(/** @type {any} */ (store), /** @type {any} */ (parts));
  await first.open();
  const file = new Blob([new Uint8Array(16)]);
  const [one, two] = await Promise.all([first.want('t', file), first.want('t', file, true)]);
  assert.equal(one, two);
  assert.equal(log.read, 1, 'the file read once, through the reader');
  assert.equal(log.posted, 1, 'analysed once');
  // the decoded channels go to the worker as they are, handed over (each buffer once): the page makes no mix and keeps no copy
  assert.ok(log.message.channels.length === 2 && log.message.channels[0] === l && log.message.channels[1] === r);
  assert.deepEqual(log.transfer, [l.buffer, r.buffer]);
  assert.ok(Number.isFinite(one.loudness), `its loudness is kept with it: ${one.loudness} LUFS`);
  const top = l.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(one.peakDbfs - 20 * Math.log10(top)) < 1e-12, `and its sample peak: ${one.peakDbfs} dBFS`);
  assert.equal(first.runs, 1);
  assert.equal(log.ended, 1, 'the worker is ended once the queue is empty');
  assert.equal(first.worker, null);
  assert.equal(one.tempo.bpm, 120);
  assert.equal(one.fileHash, 'h1');
  assert.equal(first.state('t'), 'done');
  // the person chooses another reading of the tempo: kept, and said
  let told = '';
  first.addEventListener('change', (e) => (told = e.detail.what));
  const half = one.tempo.readings.findIndex((x) => x.num === 1 && x.den === 2);
  const chosen = await first.choose('t', half);
  assert.deepEqual([chosen.tempo.bpm, chosen.tempo.chosen, chosen.tempo.grid, told], [60, half, one.tempo.readings[half].grid, 'tempo']);
  assert.equal(store.data.get('t').tempo.chosen, half);
  // a later visit: the kept analysis, read, not made again
  const again = new Analyses(/** @type {any} */ (store), /** @type {any} */ (parts));
  await again.open();
  assert.equal(again.state('t'), 'done');
  const read = await again.want('t', file);
  assert.equal(log.posted, 1);
  assert.equal(read.form, ANALYSIS_FORM);
  assert.equal(read.tempo.bpm, 60);
  assert.deepEqual([...read.peaks.slice(0, 30)], [...one.peaks.slice(0, 30)]);
  // one kept in the form before (it has no loudness) is not used: the track is analysed again, and the new one is kept;
  // it keeps the tempo reading the person chose in the old one (the same multiple of the tracker's, at the same tempo),
  // and one the new analysis does not offer is not guessed: the person is asked again
  const { loudness: _none, peakDbfs: _nor, ...before } = chosen;
  store.data.set('old', { ...before, form: ANALYSIS_FORM - 1 });
  store.data.set('odd', { ...before, form: ANALYSIS_FORM - 1, tempo: { ...before.tempo, readings: before.tempo.readings.map((x, i) => (i === half ? { ...x, bpm: 61 } : x)) } });
  const later = new Analyses(/** @type {any} */ (store), /** @type {any} */ (parts));
  await later.open();
  assert.equal(later.state('old'), 'done', 'kept, until it is read');
  const made = await later.want('old', file);
  assert.deepEqual([log.posted, made.form, made.loudness, made.peakDbfs, store.data.get('old').form], [2, ANALYSIS_FORM, one.loudness, one.peakDbfs, ANALYSIS_FORM]);
  assert.deepEqual([made.tempo.chosen, made.tempo.bpm, made.tempo.grid, store.data.get('old').tempo.chosen], [half, 60, one.tempo.readings[half].grid, half], 'the chosen reading is kept');
  const odd = await later.want('odd', file);
  assert.deepEqual([log.posted, odd.form, odd.tempo.chosen, odd.tempo.bpm], [3, ANALYSIS_FORM, -1, 120], 'a reading not offered again is not guessed');
  // the list's walk (main.js, analysisDue): a kept analysis of an older form, and one whose form the list does not know yet,
  // come after the tracks with none; asked for, the older one is made again and the other is taken as it is, and once their
  // facts (with the form) are noted, neither is due again
  store.data.set('stale', { ...before, form: ANALYSIS_FORM - 1 });
  store.data.set('t2', store.data.get('t'));
  const walk = new Analyses(/** @type {any} */ (store), /** @type {any} */ (parts));
  await walk.open();
  const entries = [{ id: 'new' }, { id: 'stale' }, { id: 't' }, { id: 't2', form: ANALYSIS_FORM }];
  const due = analysisDue(entries, walk, () => true);
  assert.deepEqual([due.fresh.map((e) => e.id), due.older.map((e) => e.id)], [['new'], ['stale', 't']]);
  const [stale, kept] = await Promise.all(due.older.map((e) => walk.want(e.id, file)));
  assert.deepEqual([log.posted, stale.form, kept.form, factsOf(stale).form], [4, ANALYSIS_FORM, ANALYSIS_FORM, ANALYSIS_FORM], 'the older one made again, the other read');
  const noted = entries.map((e) => (e.id === 'stale' || e.id === 't' ? { ...e, ...factsOf(e.id === 'stale' ? stale : kept) } : e));
  assert.deepEqual(analysisDue(noted, walk, () => true).older, []);
  // two channels that share one buffer (a reader may give such): the buffer is handed over once
  const shared = new Float32Array(2 * l.length);
  shared.set(l);
  shared.set(r, l.length);
  const halves = [shared.subarray(0, l.length), shared.subarray(l.length)];
  const one_buffer = new Analyses(/** @type {any} */ (memoryStore()), /** @type {any} */ ({ ...parts, decoder: () => ({ decodeAudioData: async () => ({ sampleRate: sr, numberOfChannels: 2, getChannelData: (c) => halves[c] }) }) }));
  assert.equal((await one_buffer.want('s', file)).loudness, one.loudness);
  assert.deepEqual(log.transfer, [shared.buffer]);
  // the same file: its analysis stays; another file with the same fingerprint (its pieces are the same): analysed again
  assert.equal(await again.check('t', 'h1'), read);
  assert.equal(await again.check('t', 'h2'), undefined);
  assert.equal(store.data.has('t'), false);
  hash = 'h2';
  assert.equal((await again.want('t', file)).fileHash, 'h2');
  assert.equal(log.posted, 6);
  again.forget(['t']);
  assert.equal(again.state('t'), undefined);
  // a sound the decoder cannot read: failed, said, and not tried again this visit
  const broken = new Analyses(/** @type {any} */ (memoryStore()), /** @type {any} */ ({ ...parts, decoder: () => ({ decodeAudioData: async () => Promise.reject(new Error('cannot decode')) }) }));
  assert.equal(await broken.want('b', file), null);
  assert.equal(broken.state('b'), 'failed');
  assert.match(broken.problem, /cannot decode/);
  assert.equal(await broken.want('b', file), null);
  // a browser that cannot analyse: nothing is tried
  assert.equal(await new Analyses(/** @type {any} */ (memoryStore()), /** @type {any} */ ({ ...parts, able: false })).want('c', file), null);
});

test('a worker that gives no sign is ended, its track has failed, and the next one goes on', { timeout: 20000 }, async () => {
  const sr = 44100;
  const ch = samplesOf(beatTrack(120, { first: 0.137 }), 8, sr);
  const decoder = () => ({ decodeAudioData: async () => ({ sampleRate: sr, numberOfChannels: 1, getChannelData: () => ch }) });
  const log = { posted: 0, ended: 0, silent: 0 };
  // the first worker takes the track and says nothing more, as one that died without an error event
  const silent = () => Object.assign(new EventTarget(), { postMessage: () => (log.silent += 1), terminate: () => (log.ended += 1) });
  let made = 0;
  const parts = { able: true, maxSeconds: MAX, stallSeconds: 0.2, decoder, worker: () => (made++ ? fakeWorker(log) : silent()), read: async (f) => ({ bytes: await f.arrayBuffer(), hash: '' }) };
  const a = new Analyses(/** @type {any} */ (memoryStore()), /** @type {any} */ (parts));
  const file = new Blob([new Uint8Array(16)]);
  const [stuck, next] = await Promise.all([a.want('s', file), a.want('n', file)]);
  assert.equal(stuck, null);
  assert.equal(a.state('s'), 'failed');
  assert.match(a.problem, /no sign for 0\.2 s/);
  assert.ok(Math.abs(next?.tempo?.bpm - 120) < 1, `the next track was analysed by a new worker: ${next?.tempo?.bpm} bpm`);
  assert.deepEqual([log.silent, log.posted, made], [1, 1, 2]);
  assert.ok(log.ended >= 2, 'the silent worker was ended, and the new one once the queue was empty');
});

test('a track removed while it is analysed and added again is analysed again, and kept; the first run ends unkept', { timeout: 20000 }, async () => {
  const sr = 44100;
  const ch = samplesOf(beatTrack(120, { first: 0.137 }), 8, sr);
  const decoder = () => ({ decodeAudioData: async () => ({ sampleRate: sr, numberOfChannels: 1, getChannelData: () => ch }) });
  const log = { posted: 0, ended: 0 };
  const parts = { able: true, maxSeconds: MAX, stallSeconds: 5, decoder, worker: () => fakeWorker(log), read: async (f) => ({ bytes: await f.arrayBuffer(), hash: '' }) };
  const store = memoryStore();
  const a = new Analyses(/** @type {any} */ (store), /** @type {any} */ (parts));
  const file = new Blob([new Uint8Array(16)]);
  const first = a.want('t', file);
  while (a.state('t') !== 'running') await new Promise((r) => setTimeout(r, 1));
  a.forget(['t']); // removed from the list while it runs
  assert.equal(a.state('t'), undefined);
  const second = a.want('t', file); // and added again
  assert.notEqual(second, first, 'a new job, not the old one');
  assert.equal(await first, null, 'the first run ends unkept');
  const made = await second;
  assert.ok(Math.abs(made?.tempo?.bpm - 120) < 1, `${made?.tempo?.bpm} bpm`);
  assert.equal(a.state('t'), 'done');
  assert.equal(store.data.get('t'), made);
  assert.equal(log.posted, 2);
});

test('the last step of an analysis (tempo and key, after the peaks) gives no sign and is waited for longer than the other steps', { timeout: 20000 }, async () => {
  const sr = 44100;
  const ch = samplesOf(beatTrack(120, { first: 0.137 }), 8, sr);
  const decoder = () => ({ decodeAudioData: async () => ({ sampleRate: sr, numberOfChannels: 1, getChannelData: () => ch }) });
  // a worker whose peaks are done at once, then silent for 0.5 s (longer than stallSeconds) before its result
  const slow = () => {
    const w = new EventTarget();
    w.postMessage = (m) => {
      const result = analyzeChannels(m.sampleRate, m.channels, () => {}, m.maxSeconds);
      w.dispatchEvent(new MessageEvent('message', { data: { id: m.id, progress: 1 } }));
      setTimeout(() => w.dispatchEvent(new MessageEvent('message', { data: { id: m.id, result } })), 500);
    };
    w.terminate = () => {};
    return /** @type {any} */ (w);
  };
  const a = new Analyses(/** @type {any} */ (memoryStore()), /** @type {any} */ ({ able: true, maxSeconds: MAX, stallSeconds: 0.2, decoder, worker: slow, read: async (f) => ({ bytes: await f.arrayBuffer(), hash: '' }) }));
  const made = await a.want('t', new Blob([new Uint8Array(16)]));
  assert.equal(a.problem, '');
  assert.ok(Math.abs(made?.tempo?.bpm - 120) < 1, `analysed: ${a.state('t')}, ${a.problem}, ${made?.tempo?.bpm} bpm`);
});
