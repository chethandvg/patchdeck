// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The live inputs of the free desk: the microphone (kind "mic") and the outside input (kind "line").
//   - where they stand on a desk (src/free.js): the microphone takes all the music just before the master, an outside input a
//     deck's place and letter with its strip; what the Add list says at the limits; what a kept desk holds of them, and what
//     never (a device, an open input, Talk, Hear);
//   - what is heard, on the real engine (WebAssembly, in Node) with stand-in voices fed to its ports: Talk and Hold to talk
//     let the voice out and dip the music by the depth asked for, Hear lets the outside input through its strip, the meter
//     moves before either; adding, switching and removing them makes no click, and what is not heard is not heard on the way;
//   - when an input opens and closes (src/inputs.js), with a stand-in for the browser: only by open(), and closed by every way
//     a desk, a device or a page ends; why it did not open, in words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INPUTS_KEY, TABLE, captureSession, engineLimits, inputDevices, keepInputs, keptInputs, startFromTap } from '../../src/device.js';
import { KINDS, addModule, addable, freeOf, fromSaved, inFlowOrder, itemWords, moveModule, problemsOf, toSaved } from '../../src/free.js';
import { Inputs, appliedWords, delayWords, whyClosed } from '../../src/inputs.js';
import { DIP_FALLS, dipDb } from '../../src/kinds.js';
import { controlWords, idOf, kindWords, moduleWords, typeOf } from '../../src/names.js';
import { Rig, inputsOf, removeModule } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { across, dbOf, desk, tone, until } from './node-engine.mjs';

const SR = 48000;
const STANDARD = engineLimits(TABLE.standard, SR);
const at = (s, id) => s.modules.find((m) => m.id === id);
const ins = (s, id) => inputsOf(at(s, id));

// --- on the desk ---------------------------------------------------------------------------------------------------

test('no level holds a live input; the free desk offers both, each once more until the device holds no more, with why in words', () => {
  for (const { modules } of LEVELS) assert.ok(!modules.some((m) => m.type === 'mic' || m.type === 'line'));
  let s = freeOf(setupOf(6));
  const offer = (type) => addable(s, STANDARD).find((i) => i.type === type);
  assert.deepEqual([offer('mic').ok, offer('line').ok, offer('line').deck], [true, true, 'C']);
  assert.deepEqual([itemWords(offer('mic')).name, itemWords(offer('line')).name], ['Microphone', 'Outside input C']);
  s = addModule(s, 'mic');
  assert.deepEqual(itemWords(offer('mic')), { name: 'Microphone 2', why: 'This device holds one microphone at most' });
  s = addModule(s, 'line');
  assert.deepEqual(itemWords(offer('line')), { name: 'Outside input D', why: 'This device holds 2 live inputs at most' });
  // four letters in use: a fifth source has no place, and the outside input says why
  let four = freeOf(setupOf(6));
  four = addModule(addModule(four, 'deck'), 'deck');
  const item = addable(four, STANDARD).find((i) => i.type === 'line');
  assert.deepEqual([item.ok, itemWords(item)], [false, { name: 'Outside input', why: 'All four letters, A to D, are in use: remove a deck first' }]);
  assert.equal(addModule(four, 'line'), null);
  // on a small device, which holds two EQs: with both in use, that is why
  const small = addable(freeOf(setupOf(6)), engineLimits(TABLE.small, SR)).find((i) => i.type === 'line');
  assert.deepEqual([small.ok, itemWords(small).why], [false, 'This device holds 2 EQs at most']);
});

test('the microphone takes all the music just before the master, and whatever is added after it goes through it too; taken out, the flow closes', () => {
  const before = freeOf(setupOf(6));
  let s = addModule(before, 'mic');
  assert.deepEqual([ins(s, 'mic'), ins(s, 'master')], [ins(before, 'master'), ['mic']]);
  for (const type of ['drums', 'looper', 'fx', 'deck', 'line']) {
    s = addModule(s, type) ?? s;
    assert.deepEqual([problemsOf(s), ins(s, 'master'), inFlowOrder(s)], [[], ['mic'], true], `after ${type}`);
  }
  assert.ok(ins(s, 'mic').includes('drums:2') && ins(s, 'mic').includes('looper'));
  assert.deepEqual(ins(removeModule(s, 'mic'), 'master'), ins(s, 'mic'));
  // on a desk with nothing but a master, a player and a deck added after it feed the microphone
  let bare = { ...before, modules: [{ id: 'master', type: 'master', phones: true }] };
  for (const type of ['mic', 'pads', 'deck']) bare = addModule(bare, type);
  assert.deepEqual([ins(bare, 'mic'), problemsOf(bare)], [['pads', 'deck:A'], []]);
  // it stands where its kind puts it: no grip
  assert.equal(moveModule(s, 'mic', -1), null);
  assert.equal(new Rig(s).get('mic').still, true);
});

test('an outside input takes a free letter with a strip like the other decks, on its side of the crossfader; its strip goes with it; a letter has one source', () => {
  const before = freeOf(setupOf(6));
  const s = addModule(before, 'line');
  assert.deepEqual(['line:C', 'eq:C', 'filter:C', 'ch:C'].map((id) => (at(s, id).in ? ins(s, id) : null)), [null, ['line:C'], ['eq:C'], ['filter:C']]);
  assert.deepEqual(at(s, 'cross').left, ['ch:A', 'ch:C']);
  assert.deepEqual(problemsOf(s), []);
  assert.deepEqual(removeModule(s, 'line:C').modules.map((m) => m.id).sort(), before.modules.map((m) => m.id).sort());
  // the next deck takes the next letter; a part of its strip taken out can be added back, and is named for what it is part of
  assert.ok(at(addModule(s, 'deck'), 'deck:D'));
  const noEq = removeModule(s, 'eq:C');
  const eq = addable(noEq, STANDARD).find((i) => i.type === 'eq');
  assert.deepEqual([eq.id, itemWords(eq, 'EQ').name], ['eq:C', 'EQ for outside input C']);
  assert.deepEqual(ins(addModule(noEq, 'eq', { deck: 'C' }), 'eq:C'), ['line:C']);
  // a letter with two sources, and a source that takes a sound, are refused in words
  const both = { modules: [...s.modules, { id: 'deck:C', type: 'deck', deck: 'C' }] };
  assert.ok(problemsOf(both).some((p) => p === 'letter C names more than one source'));
  assert.ok(problemsOf({ modules: s.modules.map((m) => (m.id === 'line:C' ? { ...m, in: ['deck:A'] } : m)) }).includes('Outside input C makes its own sound and takes none'));
});

test('a kept desk holds the modules and how they are set, never a device, an open input, Talk or Hear; what a module comes with', () => {
  const s = addModule(addModule(freeOf(setupOf(6)), 'mic'), 'line');
  const rig = new Rig(s);
  for (const [id, control, value] of [['mic', 'talk', true], ['mic', 'level', 0.4], ['mic', 'depth', 0.25], ['mic', 'fall', '1'], ['line:C', 'hear', true]]) rig.set(id, control, value);
  rig.get('mic').live = { ...rig.get('mic').live, state: 'open', name: 'A microphone', applied: { deviceId: 'secret-id' } };
  const file = JSON.parse(JSON.stringify(toSaved(rig)));
  assert.deepEqual([at(file, 'mic').controls, at(file, 'line:C').controls], [{ level: 0.4, depth: 0.25, fall: '1' }, undefined]);
  assert.doesNotMatch(JSON.stringify(file), /secret-id|A microphone|open|talk|hear/);
  const back = fromSaved(file, STANDARD);
  assert.ok('setup' in back, back.error);
  const over = new Rig(back.setup);
  assert.deepEqual([over.get('mic').live.state, over.get('mic').controls.talk, over.get('line:C').controls.hear], ['closed', false, false]);
  // a file that asks for Talk is refused as any control a desk does not hold; how soon is one of three
  at(file, 'mic').controls.talk = true;
  assert.match(fromSaved(file, STANDARD).error, /Microphone has a control this version does not know \(Talk\)/);
  at(file, 'mic').controls = { fall: '3' };
  assert.match(fromSaved(file, STANDARD).error, /Microphone has a value its control How soon cannot take/);
  // the engine's own dip is where a new microphone stands
  assert.deepEqual([dipDb(new Rig(s).get('mic').controls.depth), dipDb(0), dipDb(1), new Rig(s).get('mic').controls.fall, DIP_FALLS[0]], [-12, 0, -24, '0.02', 0.02]);
});

test('names: ids and words of both kinds and of every control', () => {
  assert.deepEqual([idOf('mic'), idOf('mic', { n: 2 }), idOf('line', { deck: 'B' })], ['mic', 'mic:2', 'line:B']);
  assert.deepEqual(['mic', 'mic:2', 'line:B', 'line', 'mic:B'].map(typeOf), ['mic', 'mic', 'line', '', '']);
  assert.deepEqual([moduleWords('mic'), moduleWords('line:B'), kindWords('line')], ['Microphone', 'Outside input B', 'Outside input']);
  for (const type of ['mic', 'line']) for (const name of Object.keys(new Rig({ modules: [{ id: idOf(type, { deck: 'A' }), type, deck: 'A' }] }).get(idOf(type, { deck: 'A' })).controls)) assert.doesNotMatch(controlWords(type, name), /[“”]/, `${type} ${name}`);
  assert.deepEqual([KINDS.mic.tag, KINDS.line.tag], ['dj-mic', 'dj-line']);
});

// --- what is heard -------------------------------------------------------------------------------------------------

/** A level in dB of the part of `x` in [from, from + n) at `hz` (Goertzel over whole samples, a Hann window). */
function partAt(x, from, n, hz) {
  let [re, im, w] = [0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    re += h * x[from + i] * Math.cos((2 * Math.PI * hz * i) / SR);
    im += h * x[from + i] * Math.sin((2 * Math.PI * hz * i) / SR);
    w += h;
  }
  return dbOf(Math.max(1e-9, (2 * Math.hypot(re, im)) / w));
}
const MUSIC = 443;
const VOICE = 1201.3;
const sine = (hz, level) => ({ sample: (frame) => level * Math.sin((2 * Math.PI * hz * frame) / SR) });
/** `make`'s free desk (from level 1's) on the real engine, deck A playing a tone at 0.2, with what is heard of a frequency now. */
async function playing(make) {
  const d = await desk(1);
  d.rig.load(make(freeOf(setupOf(1))));
  await d.sound.follow();
  await d.sound.load(d.rig.get('deck:A'), { sampleRate: SR, channels: [tone(MUSIC, 120, 0.2).channels[0]] }, { id: 'a', title: 'A' });
  d.rig.get('deck:A').play(true);
  await d.sound.follow();
  const heard = async (hz) => {
    const from = d.engine.frame + 4800;
    await until(() => d.engine.frame > from + 9600, 5000, 'the sound');
    return partAt(d.engine.samples(0), from, 9600, hz);
  };
  return { ...d, heard };
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a.toFixed(3)} dB, not ${b.toFixed(3)}`);

test('Talk lets the voice out and dips the music by the depth asked for; Hold to talk does while it is held; the meter moves before either; switched off, the music is as it was', async () => {
  const { rig, sound, engine, heard, close } = await playing((s) => addModule(s, 'mic'));
  try {
    const mic = rig.get('mic');
    const music = await heard(MUSIC);
    near(music, dbOf(0.2), 0.05, 'the music through the talk-over, no voice');
    await engine.input(sound.portOf(mic), sine(VOICE, 0.1));
    await until(() => mic.voice.lit.mid > 0.3, 3000, 'the meter');
    assert.ok(Math.abs(mic.voice.rms - 0.1 / Math.SQRT2) < 0.002, `the meter's number: ${mic.voice.rms}`);
    assert.ok((await heard(VOICE)) < -100, 'nobody hears the voice before Talk');
    near(await heard(MUSIC), music, 0.01, 'the music while Talk is off');
    rig.set('mic', 'talk', true);
    near(await heard(VOICE), dbOf(0.1), 0.05, 'the voice, Talk on');
    near(await heard(MUSIC), music - 12, 0.05, 'the music behind it');
    assert.ok(Math.abs(mic.dip - 10 ** (-12 / 20)) < 1e-3, `the dip the module reads: ${mic.dip}`);
    rig.set('mic', 'depth', 1);
    near(await heard(MUSIC), music - 24, 0.05, 'the music at the deepest dip');
    rig.set('mic', 'depth', 0);
    near(await heard(MUSIC), music, 0.05, 'the music with no dip');
    rig.set('mic', 'depth', 0.5);
    rig.set('mic', 'talk', false);
    await until(() => mic.dip === 1, 5000, 'the music to come back');
    assert.ok((await heard(VOICE)) < -100, 'Talk off');
    mic.hold(true);
    near(await heard(VOICE), dbOf(0.1), 0.05, 'the voice, the key held');
    mic.hold(false);
    assert.ok((await heard(VOICE)) < -100, 'the key let go');
    rig.set('mic', 'talk', true);
    rig.power('mic', false);
    await sound.follow();
    near(await heard(MUSIC), music, 0.01, 'the microphone switched off: the music');
    assert.ok((await heard(VOICE)) < -100, 'switched off: no voice');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('Hear lets an outside input into its strip, at its Level; the meter moves before; the strip works it as a deck', async () => {
  const { rig, sound, engine, heard, close } = await playing((s) => addModule(addModule(s, 'line'), 'channel', { deck: 'B' }));
  try {
    const line = rig.get('line:B');
    await engine.input(sound.portOf(line), sine(VOICE, 0.1));
    await until(() => line.voice.lit.mid > 0.3, 3000, 'the meter');
    assert.ok((await heard(VOICE)) < -100, 'nobody hears it before Hear');
    rig.set('line:B', 'hear', true);
    near(await heard(VOICE), dbOf(0.1), 0.05, 'heard');
    rig.set('ch:B', 'level', 0.5);
    near(await heard(VOICE), dbOf(0.05), 0.05, "its channel's Level at half");
    near(await heard(MUSIC), dbOf(0.2), 0.05, 'deck A beside it');
    // its channel silences it, and leaves: it is not suddenly heard, as a deck there would be paused
    rig.set('ch:B', 'level', 0);
    line.live = { ...line.live, state: 'open' }; // as the page's inputs say it (here the port is fed by hand)
    const done = rig.load(removeModule(rig.current(), 'ch:B'));
    await sound.follow();
    assert.deepEqual([done.paused, line.controls.hear], [['line:B'], false]);
    assert.ok((await heard(VOICE)) < -100, 'still not heard');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('Hear on an outside input leaves the decks alone: a synced deck that was nudged by hand stays where the person set it', async () => {
  const d = await desk(6);
  try {
    const { rig, sound } = d;
    rig.load(addModule(removeModule(freeOf(setupOf(6)), 'deck:D') ?? freeOf(setupOf(6)), 'line'));
    await sound.follow();
    const grid = { bpm: 120, first_beat: 0, bar_beat: 0 };
    const [a, b] = ['deck:A', 'deck:B'].map((id) => rig.get(id));
    for (const m of [a, b]) {
      await sound.load(m, tone(MUSIC, 60, 0.1), { id: m.id, title: m.id }, /** @type {any} */ ({ peaks: new Float32Array(3 * 600), pps: 10, tempo: { grid, readings: [{ bpm: 120, grid }], chosen: -1 }, key: null }));
      m.play(true);
    }
    await b.sync(true);
    /** How far deck B's beats stand from deck A's, in ms, by one reading of both. */
    const apart = async () => {
      await sound.settle();
      await new Promise((r) => setTimeout(r, 120));
      const [x, y] = [a, b].map((m) => m.deck.beatAt(d.engine.reading(sound.made.get(m.id).blocks[0]).position));
      return (x - y - Math.round(x - y)) * 500;
    };
    assert.ok(Math.abs(await apart()) < 0.1, 'in line');
    b.deck.shift(0.1); // the person sets it by ear: 50 ms
    const set = await apart();
    assert.ok(Math.abs(Math.abs(set) - 50) < 0.5, `set by hand: ${set} ms`);
    const line = [...rig.modules.values()].find((m) => m.type === 'line').id;
    const track = Object.assign(new EventTarget(), { label: 'Turntable' });
    const inputs = new Inputs({ rig, ctx: /** @type {any} */ (sound.ctx), row: TABLE.standard, start: async () => sound, say: () => {}, open: /** @type {any} */ (async () => ({ source: sine(VOICE, 0.1), stream: { getAudioTracks: () => [track] }, applied: {}, stop: () => {} })), find: async () => [], session: () => 'absent', store: null, g: new EventTarget() });
    await inputs.open(line);
    const told = [];
    rig.addEventListener('transport', (e) => told.push(e.detail.id));
    rig.set(line, 'hear', true);
    assert.deepEqual(told, [line], 'it is told as a start');
    assert.ok(Math.abs((await apart()) - set) < 0.5, `after Hear: ${await apart()} ms`);
    // a deck that starts still lines them up
    a.play(false);
    await new Promise((r) => setTimeout(r, 60));
    a.play(true);
    await until(() => Math.abs((a.deck.beat - b.deck.beat + 1000.5) % 1 - 0.5) < 0.02, 3000, 'lined up again');
  } finally {
    d.close();
  }
});

test('both added, switched off, on and removed while a deck plays and their inputs are fed: no click, no gap, and what is not heard leaves no trace on the way', async (t) => {
  const { rig, sound, engine, close } = await playing((s) => addModule(s, 'pads'));
  const worst = { step: 0, level: -Infinity, dip: 0 };
  const change = async (name, act) => {
    const from = engine.frame;
    const [m] = await across(engine, async () => {
      await act();
      await sound.follow();
    });
    assert.equal(sound.problem, null, `${name}: ${sound.problem?.message}`);
    assert.equal(engine.x.eng_refused(), 0, name);
    worst.step = Math.max(worst.step, m.step);
    worst.level = Math.max(worst.level, m.level);
    worst.dip = Math.min(worst.dip, m.dip);
    assert.ok(m.step <= 1 && m.level <= 1 && m.dip >= -3, `${name}: step ${m.step.toFixed(3)}, loudest ${m.level.toFixed(3)} of the bound, quietest ${m.dip.toFixed(2)} dB`);
    return from;
  };
  /** Nothing of the unheard input comes through between `from` and now: its loudest 10 ms, in dB. */
  const silent = (from, name) => {
    const x = engine.samples(0);
    let most = -Infinity;
    for (let i = from; i + 480 < x.length; i += 240) most = Math.max(most, partAt(x, i, 480, 8000));
    assert.ok(most < -75, `${name}: ${most.toFixed(1)} dB of the unheard input`);
  };
  try {
    // an input that is fed as loud as it goes, with Talk and Hear off, at 8 kHz, where the deck's tone has nothing
    const loud = sine(8000, 0.9);
    await change('the microphone added', () => rig.load(addModule(rig.current(), 'mic')));
    await engine.input(sound.portOf(rig.get('mic')), loud);
    silent(await change('the microphone switched off', () => rig.power('mic', false)), 'the microphone switched off');
    silent(await change('the microphone switched on', () => rig.power('mic', true)), 'the microphone switched on');
    silent(await change('the microphone removed', () => rig.load(removeModule(rig.current(), 'mic'))), 'the microphone removed');
    engine.sources.clear();
    await change('the outside input added', () => rig.load(addModule(rig.current(), 'line')));
    await engine.input(sound.portOf(rig.get('line:B')), loud);
    silent(await change('the outside input switched off', () => rig.power('line:B', false)), 'the outside input switched off');
    silent(await change('the outside input switched on', () => rig.power('line:B', true)), 'the outside input switched on');
    silent(await change('a microphone added beside it', () => rig.load(addModule(rig.current(), 'mic'))), 'a microphone added beside it');
    silent(await change('the outside input removed', () => rig.load(removeModule(rig.current(), 'line:B'))), 'the outside input removed');
    t.diagnostic(`worst: step ${worst.step.toFixed(3)}, loudest ${worst.level.toFixed(3)} of the bound, quietest 10 ms ${worst.dip.toFixed(2)} dB`);
  } finally {
    close();
  }
});

// --- when an input opens and closes ----------------------------------------------------------------------------------

/** The page's inputs with a stand-in for the browser and for the engine: what was asked, and every step taken, in order. */
function page(make = (s) => addModule(addModule(s, 'mic'), 'line'), { devices = [], fails = null, starts = true, off = async () => {} } = {}) {
  const steps = [];
  const said = [];
  const kept = new Map();
  const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const rig = new Rig(make(freeOf(setupOf(2))), { makeDeck: () => ({ track: { loaded: false }, playing: false }) });
  const events = new EventTarget();
  const media = new EventTarget();
  const tracks = [];
  /** What the browser waits for before it gives an input (a person's yes). */
  let gate = Promise.resolve();
  const sound = {
    follow: async () => {},
    portOf: (m) => (m.type === 'mic' ? 0 : 1),
    engine: { input: async (port, source) => (steps.push(`port ${port} ${source ? 'fed' : 'off'}`), source ? undefined : off()) }, // `off`: what the audio thread does before it says that the port has faded out
  };
  const inputs = new Inputs({
    rig,
    ctx: /** @type {any} */ ({ baseLatency: 0.01, outputLatency: 0.02 }),
    row: TABLE.standard,
    start: async () => (steps.push('start'), starts ? sound : Promise.reject(Object.assign(new Error('No sound here.'), { plain: true }))),
    say: (text) => said.push(text),
    open: /** @type {any} */ (async (_ctx, kind, { deviceId = '' } = {}) => {
      steps.push(`ask ${kind}${deviceId && ` ${deviceId}`}`);
      await gate;
      if (fails) throw fails;
      const track = Object.assign(new EventTarget(), { label: `The ${kind}` });
      tracks.push(track);
      return { source: { kind }, stream: { getAudioTracks: () => [track] }, applied: { echoCancellation: true, channelCount: 1, latency: 0.01, deviceId: deviceId || 'one' }, stop: () => steps.push(`stop ${kind}`) };
    }),
    find: async () => devices,
    session: (on) => (steps.push(`session ${on ? 'capture' : 'playback'}`), 'absent'),
    store: /** @type {any} */ (store),
    g: Object.assign(events, { navigator: { mediaDevices: media } }),
  });
  return { rig, inputs, steps, said, kept, tracks, events, media, hold: () => new Promise((go) => (gate = new Promise((r) => (go(r), undefined)))), live: (id) => rig.get(id)?.live.state };
}
const settled = () => new Promise((r) => setTimeout(r, 5));

test('an input opens by open() alone: a desk that is loaded, in whatever state it was kept, asks for nothing; the browser is asked at once, inside the press', async () => {
  const p = page();
  p.rig.set('mic', 'talk', true);
  p.rig.load(p.rig.current(), { take: true });
  p.rig.load(freeOf(setupOf(3)));
  p.rig.load(addModule(freeOf(setupOf(3)), 'mic'));
  await settled();
  assert.deepEqual([p.steps, p.live('mic'), p.inputs.active], [[], 'closed', false]);
  const opening = p.inputs.open('mic');
  assert.deepEqual(p.steps, ['start', 'session capture', 'ask voice'], 'the sound and the browser, before anything is waited for');
  assert.equal(p.live('mic'), 'opening');
  await opening;
  assert.deepEqual([p.steps.slice(3), p.live('mic'), p.rig.get('mic').live.name, p.rig.get('mic').controls.talk], [['port 0 fed'], 'open', 'The voice', false]);
  assert.deepEqual(p.said, ['Microphone open. A microphone near the speakers can howl: use headphones, or keep it away from them.']);
  await p.inputs.open('mic');
  assert.equal(p.steps.length, 4, 'open already: nothing more is asked');
  // the howl is told once a visit; Talk that was left on while it was closed (a desk that comes back as it was) is off again before anything is heard
  await p.inputs.close('mic');
  p.rig.set('mic', 'talk', true);
  const again = p.inputs.open('mic');
  assert.equal(p.rig.get('mic').controls.talk, false);
  await again;
  assert.deepEqual([p.live('mic'), p.rig.get('mic').controls.talk], ['open', false]);
  assert.deepEqual(p.said.slice(1), ['Microphone closed.', 'Microphone open.']);
});

test('an open input is closed by its key, a power switch, its removal, another desk, the device unplugged (by its track or by the list) and the page going; the port fades before the capture ends; Talk and Hear go off', async () => {
  const ways = {
    'its key': (p, id) => p.inputs.close(id),
    'its power switch': (p, id) => p.rig.power(id, false),
    'its removal': (p, id) => p.rig.remove(id),
    'another desk': (p) => (p.inputs.closeAll(), p.rig.load(setupOf(2))),
    'the device unplugged': (p) => p.tracks[0].dispatchEvent(new Event('ended')),
  };
  for (const [id, control, port, kind] of [['mic', 'talk', 0, 'voice'], ['line:C', 'hear', 1, 'line']]) {
    for (const [name, act] of Object.entries(ways)) {
      const p = page();
      const module = p.rig.get(id);
      await p.inputs.open(id);
      p.rig.set(id, control, true);
      p.steps.length = 0;
      await act(p, id);
      await settled();
      assert.deepEqual([p.steps, module.live.state, p.inputs.active], [[`port ${port} off`, `stop ${kind}`, 'session playback'], 'closed', false], `${id}, ${name}`);
      if (p.rig.get(id) === module) assert.equal(module.controls[control], false, `${id}, ${name}: ${control}`);
      if (name === 'the device unplugged') assert.equal(module.live.why, 'Its device was unplugged, or the browser took it away.');
    }
  }
  // a browser that does not end the track: the device leaves its list
  const devices = [{ id: 'one', name: 'USB' }, { id: 'two', name: 'Built in' }];
  const p = page(undefined, { devices });
  await p.inputs.open('line:C');
  await settled();
  devices.shift();
  p.media.dispatchEvent(new Event('devicechange'));
  await settled();
  assert.deepEqual([p.live('line:C'), p.rig.get('line:C').live.why], ['closed', 'Its device was unplugged, or the browser took it away.']);
  // the page goes for good: the captures end at once, both of them
  const q = page();
  await q.inputs.open('mic');
  await q.inputs.open('line:C');
  q.steps.length = 0;
  q.events.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(q.steps.slice(0, 2), ['stop voice', 'stop line']);
  await settled();
  assert.deepEqual([q.live('mic'), q.live('line:C'), q.inputs.active], ['closed', 'closed', false]);
  // one of two closes alone, and an edit of the desk that leaves its module closes nothing
  const r = page();
  await r.inputs.open('mic');
  await r.inputs.open('line:C');
  r.rig.load(addModule(r.rig.current(), 'pads'));
  await r.inputs.close('mic');
  assert.deepEqual([r.live('mic'), r.live('line:C')], ['closed', 'open']);
  assert.ok(!r.steps.includes('session playback'), 'the session still takes an input');
});

test('the capture ends with Close also where the sound stands still or its engine fails, and the session goes back', async () => {
  const quiet = console.warn;
  console.warn = () => {};
  try {
    for (const off of [() => new Promise(() => {}), () => Promise.reject(new Error('the processor stopped'))]) {
      const p = page(undefined, { off });
      await p.inputs.open('mic');
      p.steps.length = 0;
      const from = performance.now();
      await p.inputs.close('mic');
      assert.deepEqual([p.steps, p.live('mic')], [['port 0 off', 'stop voice', 'session playback'], 'closed']);
      assert.ok(performance.now() - from < 600, `it ended after ${Math.round(performance.now() - from)} ms`);
    }
  } finally {
    console.warn = quiet;
  }
});

test('a device is chosen and another desk loaded in the same moment: the microphone of the new desk stays closed', async () => {
  const p = page(undefined, { devices: [{ id: 'usb', name: 'USB' }], off: () => new Promise((go) => setTimeout(go, 20)) });
  await p.inputs.open('mic');
  p.steps.length = 0;
  const choosing = p.inputs.choose('mic', 'usb');
  await settled();
  p.inputs.closeAll();
  p.rig.load(addModule(freeOf(setupOf(3)), 'mic'));
  await choosing;
  await settled();
  assert.deepEqual([p.steps.filter((s) => s.startsWith('ask')), p.live('mic'), p.inputs.active], [[], 'closed', false]);
});

test('closed while the browser still asks, an input that then comes is ended and never heard', async () => {
  for (const act of [(p) => p.inputs.close('mic'), (p) => p.rig.remove('mic'), (p) => p.inputs.closeAll()]) {
    const p = page();
    const yes = await p.hold();
    const opening = p.inputs.open('mic');
    await settled();
    act(p);
    assert.notEqual(p.rig.get('mic')?.live.state, 'opening');
    yes();
    await opening;
    await settled();
    assert.ok(p.steps.includes('stop voice') && !p.steps.includes('port 0 fed'), p.steps.join(', '));
    assert.equal(p.inputs.active, false);
  }
});

test('an input that does not open says why in plain words, and can be tried again', async () => {
  const refused = (code, reason) => Object.assign(new Error('x'), { code, values: { reason } });
  const why = {
    'input-refused NotAllowedError': /did not allow it.*try again/,
    'input-missing NotFoundError': /No microphone or other input was found/,
    'input-missing OverconstrainedError': /chosen before is not connected/,
    'input-missing NotReadableError': /another program may be using it/,
    'input-unusable NotSupportedError': /runs at another sample rate/,
    'input-absent undefined': /cannot take a live input/,
  };
  for (const [name, words] of Object.entries(why)) {
    const [code, reason] = name.split(' ');
    assert.match(whyClosed(refused(code, reason)), words, name);
  }
  const p = page(undefined, { fails: refused('input-refused', 'NotAllowedError') });
  await p.inputs.open('mic');
  assert.deepEqual([p.live('mic'), p.inputs.active], ['closed', false]);
  assert.match(p.rig.get('mic').live.why, /did not allow it/);
  assert.deepEqual(p.said, [p.rig.get('mic').live.why], 'said once, and not as an input that closed');
  // no sound here: why, in the page's own words, and what the browser gave is ended
  const q = page(undefined, { starts: false });
  await q.inputs.open('mic');
  assert.deepEqual([q.rig.get('mic').live.why, q.steps.includes('stop voice')], ['No sound here.', true]);
});

test('the device chosen is kept on this device for its input, in no desk; an open input opens again from it; one that is away is refused in words', async () => {
  const p = page(undefined, { devices: [{ id: 'usb', name: 'USB' }] });
  await p.inputs.choose('line:C', 'usb');
  const line = (name) => ({ 'line:C': { id: 'usb', name }, line: { id: 'usb', name } }); // its own, and the last for its kind
  assert.deepEqual([p.inputs.chosen('line:C'), JSON.parse(p.kept.get(INPUTS_KEY)), p.inputs.chosen('mic')], ['usb', line(''), ''], 'before the browser may name its devices');
  assert.deepEqual(p.steps, [], 'choosing opens nothing');
  await p.inputs.open('line:C');
  const { mic: _none, ...kept_ } = JSON.parse(p.kept.get(INPUTS_KEY));
  assert.deepEqual(kept_, line('The line'), 'and its name once it has opened');
  p.steps.length = 0;
  await p.inputs.choose('line:C', '');
  assert.deepEqual(p.steps.filter((s) => !/^session|^start/.test(s)), ['port 1 off', 'stop line', 'ask line', 'port 1 fed'], 'the old one closes first');
  assert.doesNotMatch(JSON.stringify(toSaved(p.rig)), /usb/);
  // what the browser lists: each device once; its names stay where it takes them back
  const nav = { mediaDevices: { enumerateDevices: async () => [['default', 'Default - USB'], ['communications', 'Communications - USB'], ['usb', 'USB']].map(([deviceId, label]) => ({ kind: 'audioinput', deviceId, label })) } };
  assert.deepEqual(await inputDevices(nav), [{ id: 'usb', name: 'USB' }]);
  const store = new Map();
  const kept = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  keepInputs({ mic: 'a' }, /** @type {any} */ (kept));
  assert.deepEqual(keptInputs(/** @type {any} */ (kept)), { mic: 'a' });
  store.set(INPUTS_KEY, 'not json');
  assert.deepEqual(keptInputs(/** @type {any} */ (kept)), {});
});

test('two outside inputs each keep their own device: choosing for one changes nothing of the other, shown, opened again or on a later visit; one with no choice yet starts from the last one', async () => {
  const devices = [{ id: 't1', name: 'Turntable 1' }, { id: 't2', name: 'Turntable 2' }];
  const p = page((s) => addModule(addModule(s, 'line'), 'line'), { devices });
  await p.inputs.refresh();
  const from = () => ['line:C', 'line:D'].map((id) => p.rig.get(id).live.applied?.deviceId);
  const both = (inputs) => ['line:C', 'line:D'].map((id) => inputs.chosen(id));
  await p.inputs.choose('line:C', 't1');
  assert.deepEqual(both(p.inputs), ['t1', 't1'], 'the other starts from it');
  await p.inputs.open('line:C');
  await p.inputs.choose('line:D', 't2');
  await p.inputs.open('line:D');
  assert.deepEqual([both(p.inputs), from()], [['t1', 't2'], ['t1', 't2']]);
  await p.inputs.close('line:C');
  await p.inputs.open('line:C');
  assert.deepEqual(from(), ['t1', 't2'], 'closed and opened again, it plays its own');
  const later = new Inputs({ rig: p.rig, ctx: p.inputs.ctx, row: p.inputs.row, start: p.inputs.start, say: () => {}, open: p.inputs.ask, find: p.inputs.find, session: () => 'absent', store: p.inputs.store, g: new EventTarget() });
  await later.refresh();
  assert.deepEqual(both(later), ['t1', 't2'], 'and so it is on the next visit');
  await p.inputs.closeAll();
});

test('a browser that gives its devices new ids on a later visit: the chosen one is found again by its name, also where names come only once an input was allowed; one that is not there is never replaced by another', async () => {
  const away = Object.assign(new Error('x'), { code: 'input-missing', values: { reason: 'OverconstrainedError' } });
  /** A visit whose browser lists `devices`, named only once an input was given where `shy`; an id it does not list is refused. */
  const visit = async (devices, shy) => {
    let given = false;
    const p = page(undefined, { devices: [] });
    p.inputs.find = async () => devices.map((d) => (shy && !given ? { ...d, name: '' } : d));
    const ask = p.inputs.ask;
    p.inputs.ask = async (ctx, kind, { deviceId = '' } = {}) => {
      if (deviceId && !devices.some((d) => d.id === deviceId)) throw (p.steps.push(`no ${deviceId}`), away);
      given = true;
      return ask(ctx, kind, deviceId ? { deviceId } : {});
    };
    await p.inputs.refresh();
    return p;
  };
  const steps = (p) => p.steps.filter((s) => /^(ask|no|stop)/.test(s));
  const mine = JSON.stringify({ line: { id: 'old', name: 'Card' } });
  const [card, other] = [{ id: 'new', name: 'Card' }, { id: 'web', name: 'Webcam' }];
  for (const [shy, asked] of [[false, ['ask line new']], [true, ['no old', 'ask line', 'stop line', 'ask line new']]]) {
    const p = await visit([other, card], shy);
    p.kept.set(INPUTS_KEY, mine);
    const again = new Inputs({ rig: p.rig, ctx: p.inputs.ctx, row: p.inputs.row, start: p.inputs.start, say: () => {}, open: p.inputs.ask, find: p.inputs.find, session: () => 'absent', store: p.inputs.store, g: new EventTarget() });
    await again.refresh();
    await again.open('line:C');
    assert.deepEqual([steps(p), again.chosen('line:C'), p.live('line:C')], [asked, 'new', 'open'], `names ${shy ? 'later' : 'at once'}`);
    await again.closeAll();
  }
  const p = await visit([other], true);
  p.kept.set(INPUTS_KEY, mine);
  const gone = new Inputs({ rig: p.rig, ctx: p.inputs.ctx, row: p.inputs.row, start: p.inputs.start, say: () => {}, open: p.inputs.ask, find: p.inputs.find, session: () => 'absent', store: p.inputs.store, g: new EventTarget() });
  await gone.refresh();
  await gone.open('line:C');
  assert.deepEqual([steps(p), p.live('line:C')], [['no old', 'ask line', 'stop line'], 'closed']);
  assert.match(p.rig.get('line:C').live.why, /chosen before is not connected/);
});

test('an outside input that is heard, and no longer is, is told as a deck\'s start and stop, for the list of what was played', async () => {
  const p = page();
  const told = [];
  p.rig.addEventListener('transport', (e) => told.push(`${e.detail.id} ${e.detail.playing}`));
  p.rig.set('line:C', 'hear', true);
  assert.deepEqual(told, [], 'Hear with nothing open is not heard');
  p.rig.set('line:C', 'hear', false);
  await p.inputs.open('line:C');
  p.rig.set('line:C', 'hear', true);
  p.rig.set('line:C', 'level', 0.4);
  await p.inputs.close('line:C');
  assert.deepEqual(told, ['line:C true', 'line:C false']);
});

test('what the browser applied is said, not what was asked: on, off and not reported; a microphone the speakers reach, and music treated as a voice, are warned of; the delay by the browser\'s figures', () => {
  assert.equal(appliedWords('mic', { echoCancellation: true, noiseSuppression: false, channelCount: 1 }), 'The browser applies: echo cancellation on, noise suppression off, automatic level not reported, one channel.');
  assert.match(appliedWords('mic', { echoCancellation: false }), /echo cancellation off.*headphones are the sure way\.$/);
  assert.match(appliedWords('mic', {}), /echo cancellation not reported.*headphones are the sure way\.$/);
  assert.equal(appliedWords('line', { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 }), 'The browser applies: echo cancellation off, noise suppression off, automatic level off, 2 channels.');
  assert.match(appliedWords('line', { echoCancellation: false, noiseSuppression: true, autoGainControl: false }), /made for voices: music through it can sound thin or pump\.$/);
  assert.equal(delayWords({ captureMs: 10, totalMs: 41.6 }), "From the input to the speakers: about 42 ms, by the browser's figures.");
  assert.match(delayWords({ captureMs: null, totalMs: 30 }), /does not say how late the input itself is.*30 ms/);
});

test('the sound session takes a microphone while an input is open and only plays again after, where the browser has sessions', () => {
  const nav = { audioSession: { type: 'playback' } };
  assert.deepEqual([captureSession(true, nav), nav.audioSession.type], ['play-and-record', 'play-and-record']);
  assert.deepEqual([captureSession(false, nav), nav.audioSession.type], ['playback', 'playback']);
  assert.deepEqual([captureSession(true, {}), captureSession(false, {})], ['absent', 'absent']);
  assert.equal(captureSession(true, { audioSession: Object.freeze({ type: 'playback' }) }), 'refused');
  // a check of the speakers ends while an input is open; the sound is started again by a tap: the input keeps its session
  captureSession(true, nav, 'check');
  assert.deepEqual([captureSession(false, nav, 'check'), nav.audioSession.type], ['play-and-record', 'play-and-record']);
  nav.audioSession.type = 'playback'; // what web-audio-kit asks for with every start
  startFromTap(/** @type {any} */ ({ resume: async () => {}, state: 'running' }), nav);
  assert.equal(nav.audioSession.type, 'play-and-record');
  assert.equal(captureSession(false, nav), 'playback');
  // a live input and a pad's take side by side, either one closed first: the session takes a microphone until both are; closed twice is once
  for (const [first, last] of [['inputs', 'take'], ['take', 'inputs']]) {
    captureSession(true, nav, first);
    captureSession(true, nav, last);
    for (let i = 0; i < 2; i += 1) captureSession(false, nav, first);
    assert.equal(nav.audioSession.type, 'play-and-record', `${first} closed first`);
    captureSession(false, nav, last);
    assert.equal(nav.audioSession.type, 'playback');
  }
});
