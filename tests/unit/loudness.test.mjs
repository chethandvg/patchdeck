// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instruments and the pads are as loud as each other under the same hand (src/instruments.js, EVENED; src/kinds.js,
// PAD_SOUNDS): each is played on the real engine as a finger plays it, and the loudest moment is read by the broadcast standard.
// The recorded instruments need a browser's decoder; they were measured the same way by hand (EVENED says how).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTROLS } from '@chethandvg/web-audio-kit/table.js';
import { TABLE } from '../../src/device.js';
import { BETTER, DRUM_NAMES, EVENED, Packs, SOUNDS, evened, isMade } from '../../src/instruments.js';
import { PADS, PAD_SOUNDS } from '../../src/kinds.js';
import { loudest } from './loud.mjs';
import { MadeWorker, compile, desk, largestPeak, sleep } from './node-engine.mjs';

const SR = 48000;
globalThis.Worker ??= /** @type {any} */ (MadeWorker);
const wasm = await compile();

/** A desk of one player whose clock the test moves, and `heard(act)`: what the main output played during it. */
async function player(type) {
  const d = await desk({ modules: [{ id: type, type }, { id: 'master', type: 'master', in: [type] }] }, TABLE.standard, SR, wasm, new Packs({ base: 'https://none.invalid/', get: () => Promise.reject(new TypeError('no network')) }));
  d.close(); // from here on only play() moves it
  const play = (seconds) => {
    for (let k = 0; k < Math.round(seconds * 60); k += 1) {
      d.rig.step(1 / 60);
      d.engine.render(SR / 60);
    }
  };
  const heard = (act) => {
    const from = d.engine.frame;
    act();
    return [0, 1].map((c) => d.engine.samples(c).slice(from));
  };
  const ready = async (ok, what) => {
    for (let k = 0; !ok(); k += 1) {
      assert.ok(k < 5000, `waited for ${what}`);
      play(1 / 60);
      await sleep(1);
    }
  };
  return { ...d, m: /** @type {any} */ (d.rig.get(type)), play, heard, ready };
}

test('every instrument has its number, every drum of a kit one, and the engine can play a note that much louder', () => {
  // the two that play in a better one's place where there is little room have one too
  assert.deepEqual(Object.keys(EVENED).filter((id) => !BETTER[id]), Object.keys(SOUNDS));
  for (const [id, db] of Object.entries(EVENED)) {
    assert.equal(typeof db === 'object', SOUNDS[id]?.tuned === 'kit', id);
    for (const note of typeof db === 'object' ? Object.keys(DRUM_NAMES[id]).map(Number) : [60]) assert.ok(evened(id, note) <= CONTROLS.velocity.max, `${id} ${note}: ${evened(id, note)}`);
    if (typeof db === 'object') for (const note of Object.keys(db)) assert.ok(note === 'rest' || Object.hasOwn(DRUM_NAMES[id], note), `${id}: no drum on ${note}`);
  }
});

test('the made instruments are as loud as each other: the loudest 0.4 s of six notes and a chord within 0.5 dB of -17 LUFS', async () => {
  const { rig, m, play, heard, ready } = await player('instrument');
  const all = [];
  for (const id of Object.keys(SOUNDS).filter(isMade)) {
    rig.set('instrument', 'sound', id);
    await ready(() => m.info?.id === id && !m.loading, id);
    play(3); // what the last one left rings out
    const notes = m.surface().cells.filter((c) => !c.off && c.note !== null).map((c) => c.note);
    const six = notes.slice(0, 6);
    const strum = SOUNDS[id].tuned === 'chord';
    const chord = strum ? six : [notes[0], notes[2], notes[4]].filter((n) => n !== undefined);
    const sound = heard(() => {
      for (const note of six) {
        m.press(note);
        play(0.45);
        m.lift(note);
        play(0.05);
      }
      play(0.5);
      for (const note of chord) {
        m.press(note);
        if (strum) play(0.034);
      }
      play(1.2);
      for (const note of chord) m.lift(note);
    });
    all.push([id, loudest(sound, 0.4)]);
  }
  assert.equal(all.length, 13);
  for (const [id, lufs] of all) assert.ok(Math.abs(lufs + 17) < 0.5, `${id}: ${lufs.toFixed(1)} LUFS (${all.map(([i, l]) => `${i} ${l.toFixed(1)}`).join(', ')})`);
});

test('no pad is far louder than the kick, none is lost beside it, and none goes over full scale', async () => {
  const { rig, sound, m, play, heard, ready } = await player('pads');
  let loaded = false;
  sound.loading.then(() => (loaded = true));
  await ready(() => loaded, 'the built-in sounds');
  rig.set('pads', 'snap', '0');
  play(0.5);
  const all = Array.from({ length: PADS }, (_x, n) => {
    const x = heard(() => (m.press(n), play(1.5)));
    assert.ok(largestPeak(x[0], 0, x[0].length) < 0.966, `${PAD_SOUNDS[n].name}: the limiter has nothing to do`);
    return loudest(x, 0.1);
  });
  const said = all.map((l, n) => `${PAD_SOUNDS[n].name} ${(l - all[0]).toFixed(1)}`).join(', ');
  for (const l of all) assert.ok(l - all[0] < 1 && l - all[0] > -6.5, said);
});
