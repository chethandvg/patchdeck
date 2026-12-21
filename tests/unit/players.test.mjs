// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The players of level 6 on the real engine (web-audio-kit's WebAssembly in Node): the pads, the drum
// machine and the synth are made, given the built-in sounds and heard through the master; a pad's hit lands
// on the desk's beat; the desk's clock follows the deck that plays; a loop roll comes back to where the deck
// would have been; the synth's keys have pitch-math's pitches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRUM_PATTERNS, PADS, hzOfNote } from '../../src/kinds.js';
import { ENVELOPE_RATE, blocksNeeded, envelopeOf, sumsOf } from '../../src/sound.js';
import { TABLE, heardAt } from '../../src/device.js';
import { setupOf } from '../../src/setups.js';
import { Rig, beatOf, removeModule } from '../../src/rig.js';
import { desk, sleep, tone, until } from './node-engine.mjs';

const SR = 48000;
const blocksOf = (sound, id) => sound.made.get(id)?.blocks ?? [];
const readingOf = (sound, id) => sound.engine.reading(blocksOf(sound, id)[0]);
const valueOf = (sound, id, control) => sound.blocks.value(blocksOf(sound, id)[0], control);

/** A desk at level 6 with every built-in sound loaded. */
async function level6() {
  const d = await desk(6);
  await d.sound.loading;
  await until(() => !!d.engine.reading(0), 2000, 'a reading');
  return d;
}

test('level 6: the players are made, the master sums its four inputs with two gains, the built-in sounds load', async (t) => {
  const { engine, rig, sound, close } = await level6();
  try {
    for (const [id, kind] of [['pads', 'pads'], ['drums', 'drums'], ['synth', 'synth']]) assert.deepEqual(blocksOf(sound, id).map((b) => sound.blocks.blocks[b].kind), [kind], id);
    const mixes = sumsOf('master', [].concat(setupOf(6).modules.find((m) => m.type === 'master').in), 2).gains.map((g) => blocksOf(sound, g.id)[0]);
    assert.ok(mixes.every((b) => sound.blocks.blocks[b]?.kind === 'gain' && sound.blocks.blocks[b].present), 'two gains sum the master\'s inputs');
    const master = blocksOf(sound, 'master')[0];
    // the master's gain reads the second mix and the synth; the mixes read the effects unit (after the crossfader), the pads and the drums
    assert.deepEqual(sound.blocks.inputs(master), [mixes[1], blocksOf(sound, 'synth')[0]]);
    assert.deepEqual(sound.blocks.inputs(mixes[1]), [mixes[0], blocksOf(sound, 'drums')[0]]);
    assert.deepEqual(sound.blocks.inputs(mixes[0]), [blocksOf(sound, 'fx:1')[0], blocksOf(sound, 'pads')[0]]);
    assert.deepEqual(sound.blocks.inputs(blocksOf(sound, 'fx:1')[0]), [blocksOf(sound, 'cross')[0], -1]);
    assert.deepEqual(blocksNeeded(setupOf(6)), { decks: 2, splits: 2, filters: 2, gains: 7, crossfaders: 1, limiters: 1, fx: 1, pads: 1, drums: 1, synths: 1 });
    // the built-in sounds: their envelopes are kept for the lights, and a hit of each sounds
    assert.equal([...sound.envelopes.keys()].filter((k) => k.startsWith('pads|')).length, PADS);
    assert.equal([...sound.envelopes.keys()].filter((k) => k.startsWith('drums|')).length, 4);
    assert.equal(engine.x.eng_refused(), 0);
    t.diagnostic(`level 6 holds ${sound.blocks.blocks.filter((b) => b.present).length} blocks`);
  } finally {
    close();
  }
});

test('a pad: at once with Snap off, on the first frame of the desk\'s next beat with Snap on; its light follows its sound', async (t) => {
  const { engine, rig, sound, close } = await level6();
  try {
    const pads = rig.get('pads');
    rig.set('pads', 'snap', '0');
    await sleep(30);
    const before = readingOf(sound, 'pads').position;
    const f0 = engine.frame;
    pads.press(0); // the Kick
    await until(() => readingOf(sound, 'pads').position > before, 2000, 'the hit');
    const started = readingOf(sound, 'pads').position;
    assert.ok(started >= f0 && started - f0 < 128, `at once: on frame ${started}, the engine was at ${f0} when it was sent`);
    await until(() => pads.lights[0] > 0, 2000, 'the Kick\'s light');
    // Snap a whole beat: the hit begins on the first frame of a beat of the desk's clock
    rig.set('pads', 'snap', '1');
    await sleep(30);
    pads.press(1);
    await until(() => readingOf(sound, 'pads').position > started, 3000, 'the snapped hit');
    const at = readingOf(sound, 'pads').position;
    const out = engine.reading(0); // the desk's place at out.frame, at 120 BPM (the clock's start)
    const per = (60 * SR) / sound.deskBpm;
    const beat = out.position + (at - out.frame) / per;
    const onBeat = Math.ceil(out.frame + (Math.round(beat) - out.position) * per - 1e-6);
    assert.equal(at, onBeat, `the snapped hit began on frame ${at}, the beat's first frame is ${onBeat}`);
    t.diagnostic(`snapped hit on frame ${at}, beat ${beat.toFixed(6)}`);
    // Off, the pads play nothing
    rig.power('pads', false);
    await sound.follow();
    await sleep(60);
    const last = readingOf(sound, 'pads').position;
    pads.press(2);
    await sleep(200);
    assert.equal(readingOf(sound, 'pads').position, last, 'a pad of switched-off pads plays nothing');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the drum machine: added stopped; Play runs its steps on the desk\'s clock; patterns, steps, mutes, swing and fill reach the engine', async () => {
  const { engine, rig, sound, close } = await level6();
  try {
    const drums = rig.get('drums');
    assert.equal(valueOf(sound, 'drums', 'on'), 0, 'stopped: its block is off');
    rig.set('drums', 'play', true);
    await sleep(40);
    assert.equal(valueOf(sound, 'drums', 'on'), 1);
    const seen = new Set();
    let loudest = 0; // the sounds have silence between them: the loudest reading over the time
    const t0 = Date.now();
    while (Date.now() - t0 < 1500) {
      seen.add(drums.step);
      loudest = Math.max(loudest, readingOf(sound, 'drums').rms);
      await sleep(10);
    }
    assert.ok(seen.size >= 8, `the play column moved through ${[...seen].sort((a, b) => a - b).join(' ')}`);
    assert.ok(loudest > 0, 'it sounds');
    drums.load(2);
    drums.toggle(3, 0);
    await sleep(30);
    assert.deepEqual([1, 2, 3, 4].map((r) => valueOf(sound, 'drums', `steps_${r}`)), [DRUM_PATTERNS[2][0], DRUM_PATTERNS[2][1], DRUM_PATTERNS[2][2], DRUM_PATTERNS[2][3] ^ 1]);
    rig.set('drums', 'mutes', [false, true, false, true]);
    rig.set('drums', 'swing', 0.5);
    rig.set('drums', 'fill', true);
    await sleep(30);
    assert.deepEqual(['mute', 'swing', 'fill'].map((c) => valueOf(sound, 'drums', c)), [10, 0.5, 1]);
    rig.set('drums', 'play', false);
    await sleep(40);
    assert.equal(valueOf(sound, 'drums', 'on'), 0);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the synth: a key sounds at pitch-math\'s pitch (the octave shift doubles it), and is silent once let go', async () => {
  const { engine, rig, sound, close } = await level6();
  try {
    const synth = rig.get('synth');
    assert.equal(sound.noteHz(69), 440);
    for (const key of [0, 7, 23]) assert.ok(Math.abs(sound.noteHz(48 + key) / hzOfNote(48 + key) - 1) < 1e-12, `key ${key}`);
    const sent = [];
    const send = engine.send.bind(engine);
    engine.send = (m, o) => (sent.push(...[m].flat()), send(m, o));
    synth.press(9); // A3, 220 Hz
    rig.set('synth', 'octave', 1);
    synth.press(9 + 12); // A5 now: 880 Hz
    await sleep(200);
    assert.deepEqual(sent.filter((m) => m.control === 'note_on').map((m) => m.value), [220, 880], JSON.stringify(sent));
    assert.ok(readingOf(sound, 'synth').rms > 0, 'the notes sound');
    assert.ok(synth.notes.get(9).level > 0, 'the key is lit');
    synth.lift(9);
    synth.lift(21);
    assert.deepEqual(sent.filter((m) => m.control === 'note_off').map((m) => m.value), [220, 880]);
    await sleep(900); // the release is 0.325 s
    assert.ok(readingOf(sound, 'synth').rms < 1e-9, 'silent once let go');
    assert.equal(synth.notes.size, 0);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

/** A track with a beat grid at `bpm` whose first beat is a bar start at 0: its analysis, made up for the test. */
const gridded = (bpm) => ({ peaks: new Float32Array(3 * 600), pps: 10, tempo: { grid: { bpm, first_beat: 0, bar_beat: 0 } }, key: null });

test('the desk\'s clock follows the deck that plays: its tempo and its beats, also after the Tempo fader moves and a jump', async (t) => {
  const { engine, rig, sound, close } = await level6();
  try {
    const deck = rig.get('deck:A');
    await sound.load(deck, tone(110, 60, 0.3), { id: 'a', title: 'A' }, gridded(125));
    deck.play(true);
    const agree = async (bpm) => {
      await until(() => Math.abs(sound.deskBpm - bpm) < 1e-9 && performance.now() - sound.alignedAt > 400, 3000, `the desk at ${bpm} BPM`);
      const [out, r] = [engine.reading(0), readingOf(sound, 'deck:A')];
      return { frame: out.frame === r.frame, apart: Math.abs(out.position - deck.deck.beatAt(r.position)) };
    };
    let m = await agree(125);
    assert.ok(m.frame && m.apart < 1e-6, `at 125 BPM the desk's beat and the deck's are ${m.apart} beats apart`);
    assert.equal(sound.leadName(), 'A');
    rig.set('deck:A', 'tempo', 0.75); // +4 %
    m = await agree(125 * 1.04);
    assert.ok(m.apart < 1e-6, `at 130 BPM, ${m.apart} beats apart`);
    deck.deck.seek(37.5); // a jump: the desk follows the deck's place
    await sleep(600);
    const jumped = await agree(125 * 1.04);
    assert.ok(jumped.apart < 1e-6, `after a jump, ${jumped.apart} beats apart`);
    t.diagnostic(`the desk's beat and the deck's: ${m.apart.toExponential(1)} beats apart at 130 BPM, ${jumped.apart.toExponential(1)} after the jump`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('Loop roll: the deck repeats a quarter beat while the pad is held, and is where it would have been when it is let go; Cues jump to a cue point', async (t) => {
  const { engine, rig, sound, close } = await level6();
  try {
    const deck = rig.get('deck:A');
    await sound.load(deck, tone(110, 60, 0.3), { id: 'a', title: 'A' }, gridded(120));
    deck.play(true);
    await sleep(500);
    const pads = rig.get('pads');
    rig.set('pads', 'mode', 'roll');
    const r0 = readingOf(sound, 'deck:A');
    pads.press(1); // deck A, a quarter beat
    await sleep(900);
    const held = readingOf(sound, 'deck:A');
    const rolled = sound.rolls.get('deck:A');
    assert.ok(rolled && rolled.count >= 4, `it repeated ${rolled?.count} times`);
    assert.ok(held.position - r0.position < 0.7 * (held.frame - r0.frame), 'while held, the place moved on less than the time');
    pads.lift(1);
    await sleep(500);
    const r1 = readingOf(sound, 'deck:A');
    t.diagnostic(`a quarter-beat roll repeated ${rolled.count} times; let go, the place is ${(r1.position - r0.position - (r1.frame - r0.frame)).toExponential(1)} frames from where it would have been`);
    // as if no roll: the place moved on exactly as the time (the track is at the engine's rate, speed 1)
    assert.ok(Math.abs(r1.position - r0.position - (r1.frame - r0.frame)) < 1e-6, `let go, the place is ${r1.position - r0.position - (r1.frame - r0.frame)} frames from where it would have been`);
    // Cues: an empty cue is set where the music is; pressed again, the deck jumps there on the next beat
    rig.set('pads', 'mode', 'cues');
    pads.press(0);
    const cue = deck.cues[0];
    assert.ok(cue != null);
    await sleep(300);
    const away = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
    pads.press(0);
    // (the engine in Node renders faster than real time: watch for the jump back, then look where it went)
    await until(() => deck.deck.beatAt(readingOf(sound, 'deck:A').position) < away, 3000, 'the jump to the cue point');
    const back = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
    const cueBeat = beatOf(deck.deck, cue); // cue points are kept in seconds, the place in beats
    assert.ok(back >= cueBeat && back - cueBeat < 1, `the deck went back to its cue point (beat ${cueBeat}): beat ${back.toFixed(3)} at the next reading`);
    // a roll ends when the pads are switched off, though its pad was never let go
    rig.set('pads', 'mode', 'roll');
    pads.press(2);
    await until(() => (sound.rolls.get('deck:A')?.count ?? 0) > 0, 3000, 'the second roll');
    rig.power('pads', false);
    await until(() => !sound.rolls.has('deck:A'), 3000, 'the roll to end with the pads switched off');
    // a roll whose deck leaves the desk ends with it, though its pad was never let go: a deck that comes back with the
    // same name must not start rolling by itself
    rig.power('pads', true);
    pads.press(2);
    await until(() => (sound.rolls.get('deck:A')?.count ?? 0) > 0, 3000, 'the third roll');
    rig.load(removeModule(rig.setup, 'deck:A'));
    await until(() => !rig.get('deck:A') && !sound.pending, 3000, 'deck A to leave the desk');
    await until(() => !sound.rolls.has('deck:A'), 3000, 'the roll to end with its deck gone');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test("heardAt: by the browser's output timestamp where it gives one, else by the context's clock and the reported output delay; plus the person's offset", () => {
  const row = { ...TABLE.standard, outputOffsetMs: 7 };
  const delay = { sampleRate: 48000, currentTime: 2.1, baseLatency: 0.01, outputLatency: 0.04 };
  // without a timestamp: now, plus how far the sample is ahead of the context's clock, plus base and output delay and the offset
  let before = performance.now();
  let at = heardAt(/** @type {any} */ (delay), 2.15, row);
  let after = performance.now();
  assert.ok(at >= before + 50 + 50 + 7 - 1e-9 && at <= after + 50 + 50 + 7 + 1e-9, `${at - before} ms on`);
  // a timestamp that puts the output 0.2 s behind the clock: by the timestamp (it is the later)
  const t0 = performance.now();
  const late = { ...delay, getOutputTimestamp: () => ({ contextTime: 1.9, performanceTime: t0 }) };
  assert.equal(heardAt(/** @type {any} */ (late), 2.15, row), t0 + 250 + 7);
  // a timestamp that hears the sample as soon as it is made (headless Firefox): by the reported delay
  const soon = { ...delay, getOutputTimestamp: () => ({ contextTime: 2.1, performanceTime: performance.now() }) };
  before = performance.now();
  at = heardAt(/** @type {any} */ (soon), 2.15, row);
  after = performance.now();
  assert.ok(at >= before + 50 + 50 + 7 - 1e-9 && at <= after + 50 + 50 + 7 + 1e-9, `${at - before} ms on`);
  // the two shapes measured in headless browsers (11 Dec 2026). Firefox: the pair is its clock moved back by its
  // outputLatency on both sides, so it says when a sample is made, and the reported delay is added.
  const fx = { sampleRate: 48000, currentTime: 2.1, baseLatency: 0, outputLatency: 0.048 };
  const t1 = performance.now();
  const made = { ...fx, getOutputTimestamp: () => ({ contextTime: 2.1 - 0.048, performanceTime: performance.now() - 48 }) };
  const heard = heardAt(/** @type {any} */ (made), 2.15, row);
  const t2 = performance.now();
  assert.ok(heard >= t1 + 50 + 48 + 7 - 1e-6 && heard <= t2 + 50 + 48 + 7 + 1e-6, `${heard - t1} ms on, want 105`);
  // Chromium: the pair lags the clock by about the delay (62 ms here) and is 5 ms old, so it says when a sample is
  // heard. Taken from the pair alone, the answer stays right when the page reads a clock that is 10 ms behind.
  const t3 = performance.now();
  const output = { ...delay, currentTime: 2.09, getOutputTimestamp: () => ({ contextTime: 2.1 - 0.062, performanceTime: t3 - 5 }) };
  const at3 = heardAt(/** @type {any} */ (output), 2.15, row);
  assert.ok(Math.abs(at3 - (t3 - 5 + (2.15 - 2.038) * 1000 + 7)) < 1e-6, `${at3 - t3} ms on, want 114`);
});

test("a sound's envelope for its light: its RMS level over each hundredth of a second", () => {
  const sr = 48000;
  const x = new Float32Array(sr / 10); // 0.1 s: a full-scale square for 0.05 s, then silence
  for (let i = 0; i < sr / 20; i += 1) x[i] = i % 2 ? 1 : -1;
  const env = envelopeOf(x, sr);
  assert.equal(ENVELOPE_RATE, 100);
  assert.equal(env.length, 10);
  assert.deepEqual([...env], [1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
});

/**
 * From here on the engine and the page run in step on a page clock of the test's own: each page frame is a
 * 60th of a second of sound, rendered before the page looks, as in a browser (the engine's own timer and the
 * desk's tick are stopped). Returns one page frame, and a function that gives the page its clock back.
 */
function lockstep({ engine, rig, close }) {
  close();
  const real = performance.now.bind(performance);
  let now = real();
  performance.now = () => now;
  const frame = () => {
    now += 1000 / 60;
    engine.render(SR / 60);
    rig.step(1 / 60);
  };
  return { frame, restore: () => (performance.now = real) };
}

test("a loop roll on the deck the desk follows leaves the desk's clock alone: the drum machine keeps its steps", async (t) => {
  const d = await level6();
  const { engine, rig, sound } = d;
  let restore = () => {};
  try {
    const deck = rig.get('deck:A');
    await sound.load(deck, tone(110, 60, 0.3), { id: 'a', title: 'A' }, gridded(120));
    deck.play(true);
    rig.set('drums', 'steps', [0xffff, 0, 0, 0]);
    rig.set('drums', 'play', true);
    await until(() => sound.leadName() === 'A' && Math.abs(sound.deskBpm - 120) < 1e-9 && performance.now() - sound.alignedAt > 400, 3000, 'the desk on deck A');
    const run = lockstep(d);
    restore = run.restore;
    for (let i = 0; i < 30; i += 1) run.frame();
    const drums = blocksOf(sound, 'drums')[0];
    const steps = [];
    const watch = (frames) => {
      for (let i = 0; i < frames; i += 1) {
        run.frame();
        const s = engine.reading(drums).position;
        if (s !== steps.at(-1)) steps.push(s);
      }
    };
    const start = engine.reading(0);
    rig.set('pads', 'mode', 'roll');
    rig.get('pads').press(0); // deck A, an eighth of a beat, held for two seconds
    watch(120);
    const held = engine.reading(0);
    const beats = (held.frame - start.frame) / (SR / 2);
    rig.get('pads').lift(0);
    watch(60);
    const after = engine.reading(0);
    const deckBeat = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
    t.diagnostic(`the steps: ${steps.join(' ')}; the desk moved ${(held.position - start.position).toFixed(4)} beats in ${beats.toFixed(4)} beats of time`);
    assert.ok(sound.rolls.size === 0, 'the roll ended');
    assert.ok(Math.abs(held.position - start.position - beats) < 0.01, `while the roll was held the desk moved ${(held.position - start.position).toFixed(4)} beats in ${beats.toFixed(4)} beats of time`);
    assert.ok(steps.length > 20 && steps.every((s, i) => i === 0 || s === (steps[i - 1] + 1) % 16), `the steps played: ${steps.join(' ')}`);
    assert.ok(Math.abs(after.position - start.position - (after.frame - start.frame) / (SR / 2)) < 0.01, 'let go, the desk is still where the time says');
    assert.ok(Math.abs(deckBeat - after.position) < 0.005, `let go, the deck (beat ${deckBeat.toFixed(4)}) and the desk (${after.position.toFixed(4)}) agree`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    restore();
    d.close();
  }
});

test('a ninth key takes the place of the oldest note let go, and of a held one only when all eight are held, as the engine does', async () => {
  const { engine, rig, close } = await level6();
  try {
    const synth = rig.get('synth');
    rig.set('synth', 'release', 1); // the longest release: two seconds
    synth.press(0); // held throughout
    for (let k = 1; k <= 8; k += 1) {
      synth.press(k);
      await sleep(40); // a short press: it sounds, then goes into its long release
      synth.lift(k);
    }
    assert.ok(synth.notes.get(0)?.held && synth.notes.get(0).level > 0, 'the held key stays lit');
    assert.ok(!synth.notes.has(1), 'the first key let go made room: its light is out');
    assert.deepEqual([...synth.notes.keys()].sort((a, b) => a - b), [0, 2, 3, 4, 5, 6, 7, 8]);
    rig.set('synth', 'release', 0);
    synth.lift(0);
    await sleep(120);
    assert.equal(synth.notes.size, 0);
    for (let k = 10; k <= 18; k += 1) synth.press(k); // eight held, then a ninth
    assert.deepEqual([...synth.notes.keys()].sort((a, b) => a - b), [11, 12, 13, 14, 15, 16, 17, 18], 'the oldest held key made room: its light is out');
    for (let k = 10; k <= 18; k += 1) synth.lift(k);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('the drum machine keeps the steps of each pattern: an edit survives picking another pattern and coming back', () => {
  const rig = new Rig(setupOf(6));
  const drums = rig.get('drums');
  drums.toggle(0, 1); // pattern 1, the Kick on step 2 as well
  const edited = drums.controls.steps.slice();
  drums.load(1);
  assert.deepEqual(drums.controls.steps, DRUM_PATTERNS[1]);
  drums.load(0);
  assert.deepEqual(drums.controls.steps, edited);
  assert.notDeepEqual(edited, DRUM_PATTERNS[0]);
});

test("a deck loop on the deck the desk follows leaves the desk's clock counting on: the drum machine keeps its steps; left, the desk lines up with the deck again", async (t) => {
  for (const beats of [1, 0.25]) {
    const d = await level6();
    const { engine, rig, sound } = d;
    let restore = () => {};
    try {
      const deck = rig.get('deck:A');
      await sound.load(deck, tone(110, 60, 0.3), { id: 'a', title: 'A' }, gridded(120));
      deck.play(true);
      rig.set('drums', 'steps', [0xffff, 0, 0, 0]);
      rig.set('drums', 'play', true);
      await until(() => sound.leadName() === 'A' && Math.abs(sound.deskBpm - 120) < 1e-9 && performance.now() - sound.alignedAt > 400, 3000, 'the desk on deck A');
      const run = lockstep(d);
      restore = run.restore;
      for (let i = 0; i < 30; i += 1) run.frame();
      const drums = blocksOf(sound, 'drums')[0];
      const steps = [];
      let off = 0;
      const start = engine.reading(0);
      assert.ok(deck.loopBeats(beats), `a loop of ${beats} beat`);
      for (let i = 0; i < 240; i += 1) {
        run.frame();
        const out = engine.reading(0);
        off = Math.max(off, Math.abs(out.position - start.position - (out.frame - start.frame) / (SR / 2)));
        const s = engine.reading(drums).position;
        if (s !== steps.at(-1)) steps.push(s);
      }
      const inLoop = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
      t.diagnostic(`a ${beats} beat loop held 4 s: the desk ${off.toExponential(1)} beats off the time; the steps ${steps.slice(0, 24).join(' ')}`);
      assert.ok(off < 1e-6, `while the loop plays, the desk keeps the time (off by ${off} beats)`);
      assert.ok(steps.length >= 30 && steps.every((s, i) => i === 0 || s === (steps[i - 1] + 1) % 16), `the steps played in order: ${steps.join(' ')}`);
      const deskNow = engine.reading(0).position;
      assert.ok(deskNow - inLoop > 6, `the deck stayed in its loop (beat ${inLoop.toFixed(3)}) while the desk went on (beat ${deskNow.toFixed(3)})`);
      // the loop left: the desk takes the deck's place again, once
      deck.loopOn(false);
      const jumps = [];
      let last = engine.reading(0);
      for (let i = 0; i < 60; i += 1) {
        run.frame();
        const out = engine.reading(0);
        if (Math.abs(out.position - last.position - (out.frame - last.frame) / (SR / 2)) > 1e-6) jumps.push(out.frame);
        last = out;
      }
      const deckBeat = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
      assert.ok(Math.abs(deckBeat - last.position) < 0.005, `left, the deck (beat ${deckBeat.toFixed(4)}) and the desk (${last.position.toFixed(4)}) agree`);
      assert.equal(jumps.length, 1, `the desk moved once to line up: ${jumps.join(' ')}`);
      assert.equal(engine.x.eng_refused(), 0);
    } finally {
      restore();
      d.close();
    }
  }
});

test("a snapped Cues jump out of a deck loop on the deck the desk follows: until it lands the desk counts on and the steps stay in order; then the desk lines up once", async (t) => {
  for (const beats of [1, 0.25]) {
    const d = await level6();
    const { engine, rig, sound } = d;
    let restore = () => {};
    try {
      const deck = rig.get('deck:A');
      await sound.load(deck, tone(110, 120, 0.3), { id: 'a', title: 'A' }, gridded(120));
      deck.play(true);
      rig.set('drums', 'steps', [0xffff, 0, 0, 0]);
      rig.set('drums', 'play', true);
      await until(() => sound.leadName() === 'A' && Math.abs(sound.deskBpm - 120) < 1e-9 && performance.now() - sound.alignedAt > 400, 3000, 'the desk on deck A');
      const run = lockstep(d);
      restore = run.restore;
      for (let i = 0; i < 30; i += 1) run.frame();
      assert.ok(deck.loopBeats(beats), `a loop of ${beats} beat`);
      for (let i = 0; i < 20; i += 1) run.frame();
      deck.cues[0] = 20; // beat 40, after the loop
      rig.set('pads', 'mode', 'cues');
      rig.set('pads', 'snap', '4'); // a bar: the jump waits up to two seconds, while the engine still loops
      const drums = blocksOf(sound, 'drums')[0];
      rig.get('pads').press(0);
      const steps = [];
      const jumps = [];
      let last = engine.reading(0);
      for (let i = 0; i < 180; i += 1) {
        run.frame();
        const out = engine.reading(0);
        if (Math.abs(out.position - last.position - (out.frame - last.frame) / (SR / 2)) > 1e-6) jumps.push(`${i}: ${(out.position - last.position - (out.frame - last.frame) / (SR / 2)).toFixed(3)}`);
        last = out;
        const s = engine.reading(drums).position;
        if (s !== steps.at(-1)) steps.push(s);
      }
      const deckBeat = deck.deck.beatAt(readingOf(sound, 'deck:A').position);
      t.diagnostic(`a ${beats} beat loop, then a jump a bar on: desk moves ${jumps.join('; ')}; the steps ${steps.join(' ')}`);
      assert.ok(deckBeat > 40, `the deck jumped to its cue point (beat ${deckBeat.toFixed(3)})`);
      assert.ok(steps.every((s, i) => i === 0 || s === (steps[i - 1] + 1) % 16), `the steps played in order: ${steps.join(' ')}`);
      assert.equal(jumps.length, 1, `the desk moved once, after the jump landed: ${jumps.join('; ')}`);
      assert.ok(Math.abs(deckBeat - last.position) < 0.005, `the deck (beat ${deckBeat.toFixed(4)}) and the desk (${last.position.toFixed(4)}) agree`);
      assert.equal(engine.x.eng_refused(), 0);
    } finally {
      restore();
      d.close();
    }
  }
});

test('Cues mode with a deck loop on: a jump to a cue point outside the loop leaves it, on the snapped frame; one inside keeps it', async (t) => {
  const d = await level6();
  const { engine, rig, sound } = d;
  let restore = () => {};
  try {
    const deck = rig.get('deck:A');
    const block = blocksOf(sound, 'deck:A')[0];
    await sound.load(deck, tone(110, 60, 0.3), { id: 'a', title: 'A' }, gridded(120));
    deck.play(true);
    await until(() => sound.leadName() === 'A' && performance.now() - sound.alignedAt > 300, 3000, 'the desk on deck A');
    const run = lockstep(d);
    restore = run.restore;
    const beatNow = () => deck.deck.beatAt(readingOf(sound, 'deck:A').position);
    const frames = (n) => {
      for (let i = 0; i < n; i += 1) run.frame();
    };
    rig.set('pads', 'mode', 'cues');
    rig.set('pads', 'snap', '0.25');
    const pads = rig.get('pads');
    // A cue point after the loop: the deck leaves the loop and plays from there, landing on a quarter beat of the desk.
    while (beatNow() < 4) run.frame();
    deck.cues[0] = 10; // beat 20 at 120 BPM
    deck.loopBeats(4);
    frames(30);
    assert.equal(sound.blocks.value(block, 'loop'), 1);
    pads.press(0);
    const seen = [];
    let landed = null;
    for (let i = 0; i < 60; i += 1) {
      run.frame();
      const r = readingOf(sound, 'deck:A');
      seen.push(deck.deck.beatAt(r.position));
      if (landed == null && deck.deck.beatAt(r.position) >= 20) {
        const frame = r.frame - (r.position - 10 * SR); // the frame the cue point played on (speed 1, the track at the engine's rate)
        const out = engine.reading(0);
        landed = { frame, desk: out.position + (frame - out.frame) / (SR / 2) };
      }
    }
    t.diagnostic(`a cue point after the loop: the deck read ${seen.filter((_, i) => i % 10 === 9).map((b) => b.toFixed(2)).join(' ')}; it played on the desk's beat ${landed?.desk.toFixed(6)}`);
    assert.ok(landed && seen.at(-1) > 20 && seen.at(-1) < 22, `the deck plays from the cue point at beat 20: ${seen.at(-1).toFixed(3)}`);
    assert.ok(Math.abs(landed.desk * 4 - Math.round(landed.desk * 4)) * (SR / 8) < 1, `it landed on a quarter beat of the desk: beat ${landed.desk}`);
    assert.deepEqual([deck.loop.on, sound.blocks.value(block, 'loop')], [false, 0], 'the loop is left');
    // A cue point before a loop: the loop is left too, so the deck is not caught by it later.
    deck.cues[1] = 1; // beat 2
    deck.loopBeats(1);
    frames(20);
    pads.press(1);
    frames(30);
    const back = beatNow();
    frames(240); // 4 s: past where the loop was
    const later = beatNow();
    t.diagnostic(`a cue point before the loop: beat ${back.toFixed(2)} just after, ${later.toFixed(2)} 4 s later`);
    assert.ok(back >= 2 && back < 3.5 && later > back + 7.5, `the deck went to beat 2 and played on: ${back} then ${later}`);
    assert.deepEqual([deck.loop.on, sound.blocks.value(block, 'loop')], [false, 0], 'that loop is left too');
    // A cue point inside the loop: the loop stays.
    const loop = deck.loopBeats(4);
    deck.cues[2] = loop.from + 0.75; // a beat and a half into it
    frames(20);
    pads.press(2);
    frames(30);
    let [lo, hi] = [Infinity, 0];
    for (let i = 0; i < 180; i += 1) {
      run.frame();
      const b = beatNow();
      [lo, hi] = [Math.min(lo, b), Math.max(hi, b)];
    }
    const [from, to] = [beatOf(deck.deck, loop.from), beatOf(deck.deck, loop.to)];
    assert.ok(deck.loop.on && sound.blocks.value(block, 'loop') === 1, 'the loop is still on');
    assert.ok(lo >= from - 0.02 && hi < to, `the deck stays in its loop (${from} to ${to}): ${lo.toFixed(3)} to ${hi.toFixed(3)}`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    restore();
    d.close();
  }
});
