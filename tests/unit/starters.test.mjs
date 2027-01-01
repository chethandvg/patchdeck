// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The two songs every visit begins with (src/starters.js): what is said of them without listening (the tempo, where the beats are,
// the key, the loudness) is what the app's own analysis reads in them, they sound in all three bands, and they stand in the Library
// for the visit without a file and without a copy kept.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import init from '@chethandvg/track-analysis/web';
import { analyzeChannels } from '@chethandvg/track-analysis/worker';
import { TABLE } from '../../src/device.js';
import { RATE, STARTERS, isOurs, lend, makeTrack, starterFiles, starterId, starterNames } from '../../src/starters.js';
import { compile } from './node-engine.mjs';

const { module } = await compile();
const engine = new WebAssembly.Instance(module, {}).exports;
await init({ module_or_path: readFileSync(new URL('../../node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', import.meta.url)) });
const songs = STARTERS.map((song) => {
  const x = makeTrack(engine, song);
  const channels = [0, 1].map((c) => Float32Array.from({ length: x.length / 2 }, (_, i) => x[2 * i + c]));
  return { song, channels, read: analyzeChannels(RATE, channels, undefined, TABLE.standard.analysisSeconds) };
});

for (const { song, channels, read } of songs) {
  test(`${song.name}: the analysis reads what the song is said to be`, () => {
    assert.ok(Math.abs(read.tempo.bpm - song.bpm) < 0.05, `${read.tempo.bpm} bpm`);
    const beat = (read.tempo.grid.first_beat * song.bpm) / 60;
    assert.ok(Math.abs(beat - Math.round(beat)) < 0.06, `its beats are ${beat} off`);
    assert.deepEqual([read.key.name, read.key.tonic, read.key.minor], [song.key.name, song.key.tonic, song.key.minor]);
    assert.ok(Math.abs(read.loudness - song.lufs) < 0.3, `${read.loudness} LUFS`);
    for (const band of [0, 1, 2]) assert.ok(read.peaks.values.some((v, i) => i % 3 === band && v > 0.02), `band ${band}`);
    assert.ok(channels.every((c) => c.every((v) => Math.abs(v) < 1)), 'nothing is cut off');
  });
}

test('they come as files for a practice desk, and lent to the Library for a visit: known without listening, with no file and no fingerprint', async () => {
  assert.deepEqual(starterNames(), ['Morning tram', 'Night bus']);
  const files = starterFiles(engine);
  assert.deepEqual(files.map((f) => f.name), starterNames().map((name) => `${name}.wav`));
  files.forEach((f, n) => assert.equal(f.size, 44 + 4 * songs[n].channels[0].length));
  const [lentTracks, given] = [[], new Map()];
  await lend(/** @type {any} */ ({ tracks: { lend: (/** @type {any} */ one) => lentTracks.push(one), list: new Map() }, analyses: { give: (/** @type {string} */ id, /** @type {any} */ a) => given.set(id, a), view: () => {} }, module }));
  assert.deepEqual([lentTracks.length, [...given.keys()].sort()], [2, [starterId(0), starterId(1)]]);
  for (const [n, song] of STARTERS.entries()) assert.equal(given.get(starterId(n)).tempo.bpm, song.bpm);
  assert.deepEqual(['ours:1', 'ours:2', 'sha256:ab'].map(isOurs), [true, true, false]);
});
