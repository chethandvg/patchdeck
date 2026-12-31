// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Space module (kinds.js, "space"; space.js): sounds at a place.
//   - a place as the desk holds it, as the engine takes it and as the room from above shows it: there and back;
//   - on the free desk: which sounds may be placed, the limit of the device in words, what a strip that changes, a deck that
//     leaves and an edit elsewhere do to a placed sound, a desk saved and read again, also by a device that places fewer, and
//     files no page makes;
//   - in the engine: each placed sound has one block between it and what takes it, the sounds one module takes share a chain and
//     need no gain; the looper records a sound before its place;
//   - what is heard, left and right, on the real engine (WebAssembly, in Node): a sound to the right is on the right, under its
//     own fader and the crossfader; near and far; a circle in time with the desk, whose reading is where it is heard; on
//     headphones both ears hear it; and placing, moving, turning, going to headphones, switching off and on, removing, and a
//     source that leaves make no click.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE, engineLimits, keepPhones, keptEars } from '../../src/device.js';
import { KINDS, addModule, addable, freeOf, fromSaved, holdsWords, placeSound, placeable, problemsOf, toSaved } from '../../src/free.js';
import { refusal } from '../../src/link/roles.js';
import { controlWords, idOf, moduleWords, typeOf } from '../../src/names.js';
import { Rig, removeModule } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { FAR, MOVES, MOVE_BEATS, NEAR, PARTS, PLACE, homeOf, metresOf, movedTo, pickOf, placeName, pointOf, sayHeard, sayPlace, shareOf, spotOf } from '../../src/space.js';
import { HALVES, blocksAtPeak, blocksNeeded, sumsOf } from '../../src/sound.js';
import { t } from '../../src/text.js';
import { across, dbOf, desk, fullest, rmsOf, tone, until } from './node-engine.mjs';

const SR = 48000;
const STANDARD = engineLimits(TABLE.standard, SR);
const at = (setup, id) => setup.modules.find((m) => m.id === id);
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
/** `setup` with a Space module that places `ids`. */
const placing = (setup, ...ids) => ids.reduce((s, id) => placeSound(s, id, true), addModule(setup, 'space'));
/** A place from its parts by name, the rest a new one's: side in degrees, distance in metres. */
const placeOf = ({ side = 0, distance = 1, height = 0.5, move = 'none', beats = 8, size = 1 } = {}) => [side / 360 + 0.5, height, shareOf(distance), pickOf(MOVES, MOVES.indexOf(move)), pickOf(MOVE_BEATS, MOVE_BEATS.indexOf(beats)), size];

test('a place: a new one is straight ahead at 1 m; metres and shares, a point of the room and a place, there and back; a sound carried over the ears keeps its height', () => {
  assert.deepEqual(spotOf(PLACE), { azimuth: 0, elevation: 0, distance: metresOf(0.5), move: 0, move_beats: 8, size: 1 });
  near(metresOf(0.5), NEAR, 1e-12, 'halfway out');
  assert.deepEqual([metresOf(0), metresOf(1), shareOf(0), shareOf(FAR)], [0, FAR, 0, 1]);
  assert.deepEqual([PARTS.length, MOVE_BEATS[0], MOVE_BEATS.at(-1)], [PLACE.length, 1, 64]);
  for (const m of [0.01, 0.5, 1, 3, 20]) near(metresOf(shareOf(m)), m, 1e-9, `${m} m`);
  assert.deepEqual(pointOf([0, 0]).map(Math.abs), [0, 0]);
  for (const [x, y] of [[0.3, 0.1], [-0.7, 0.7], [0, -1], [0.02, -0.01], [-0.5, 0]]) {
    for (const turn of [0, 90, -135]) {
      const [px, py] = pointOf(homeOf(movedTo(PLACE, x, y, turn), turn));
      near(Math.hypot(px - x, py - y), 0, 1e-9, `the point ${x}, ${y}, turned by ${turn}`);
    }
  }
  // a point outside the room is at its edge, and the middle keeps the side it had
  near(metresOf(movedTo(PLACE, 3, 0)[2]), FAR, 1e-9, 'the edge');
  assert.equal(movedTo(placeOf({ side: 90 }), 0, 0)[0], 0.75);
  // 2 m off and 45 degrees up is 1.41 m over the ears: carried out it keeps that height, brought in it goes over the head
  const high = placeOf({ distance: 2, height: 0.75 });
  const out = spotOf(movedTo(high, 0.8, 0));
  near(out.distance * Math.sin((out.elevation * Math.PI) / 180), Math.SQRT2, 1e-9, 'its height in metres');
  near(spotOf(movedTo(high, 0, 0)).elevation, 90, 1e-9, 'over the head');
  // under the ears it goes no lower than the head was measured, and still stands where the hand is
  const low = movedTo(placeOf({ distance: 2, height: 0 }), 0, -0.4);
  near(spotOf(low).elevation, -40, 1e-9, 'the lowest');
  near(pointOf(homeOf(low))[1], -0.4, 1e-9, 'under the hand');
  assert.equal(sayPlace(PLACE), 'ahead, 1.0 m, level');
  assert.equal(sayPlace(placeOf({ side: -60, distance: 4, height: 0.75, move: 'circle', beats: 1 })), '60° left, 4.0 m, 45° up; a circle in 1 beat');
  assert.equal(sayPlace([0, 0.5, 0, 1, 1, 1]), 'behind, inside the head, level; a fly-past in 64 beats');
});

// --- on the free desk ---------------------------------------------------------------------------------------------

test('which sounds may be placed: the end of each strip, the players and the looper, up to what the device places, with why past it; a strip that changes, a crossfader and an effects unit that come leave a sound placed; a source that goes takes its place with it', () => {
  const free = addModule(freeOf(setupOf(7)), 'space');
  assert.deepEqual(problemsOf(free), []);
  assert.equal(addModule(free, 'space'), null, 'a desk has one');
  assert.deepEqual(placeable(free, STANDARD).map((s) => s.id).sort(), ['ch:A', 'ch:B', 'ch:C', 'ch:D', 'drums', 'looper', 'pads', 'synth']);
  let s = free;
  for (const id of ['ch:A', 'ch:C', 'pads', 'drums', 'synth', 'looper']) {
    assert.ok(placeable(s, STANDARD).find((x) => x.id === id).ok, id);
    s = placeSound(s, id, true);
    assert.deepEqual(problemsOf(s), [], id);
  }
  assert.equal(at(s, 'space').in.length, TABLE.standard.spaces, 'the device places no more');
  const [turned] = placeable(s, STANDARD).filter((x) => !x.placed);
  assert.deepEqual([turned.ok, holdsWords(turned.why)], [false, `This device holds ${TABLE.standard.spaces} placed sounds at most`]);
  assert.equal(placeable(placeSound(s, 'pads', false), STANDARD).every((x) => x.ok), true, 'one taken back makes room');
  // the strip of deck A loses its channel, then its filter, and gets them back: the sound is the same one, by its letter
  let strip = placing(freeOf(setupOf(6)), 'ch:A', 'pads');
  strip = removeModule(strip, 'ch:A');
  assert.deepEqual(at(strip, 'space').in, ['filter:A', 'pads']);
  strip = addModule(strip, 'channel', { deck: 'A' });
  assert.deepEqual([at(strip, 'space').in, placeName('ch:A'), placeName('filter:A')], [['ch:A', 'pads'], 'atA', 'atA']);
  // without a crossfader the effects unit takes the decks, and a crossfader that comes takes them too: they stay placed
  for (const type of ['fx', 'crossfader']) {
    let bare = freeOf(setupOf(6));
    for (const id of ['cross', 'fx:1']) bare = removeModule(bare, id);
    const next = addModule(placing(bare, 'ch:A', 'ch:B'), type);
    assert.deepEqual([at(next, 'space').in, problemsOf(next)], [['ch:A', 'ch:B'], []], type);
  }
  assert.deepEqual(at(removeModule(strip, 'deck:A'), 'space').in, ['pads']);
  assert.deepEqual(at(removeModule(strip, 'pads'), 'space').in, ['ch:A']);
  // on the rig a place stays through all of it, and a new sound comes with a new one
  const rig = new Rig(placing(freeOf(setupOf(6)), 'ch:A'));
  const place = placeOf({ side: 90, distance: 3 });
  rig.set('space', 'atA', place);
  rig.load(removeModule(rig.current(), 'ch:A'));
  rig.load(placeSound(rig.current(), 'pads', true));
  assert.deepEqual([rig.get('space').controls.atA, rig.get('space').controls.atPads], [place, [...PLACE]]);
});

test('names: the module, each of its controls, and the place of each sound', () => {
  assert.deepEqual([idOf('space'), typeOf('space'), moduleWords('space'), KINDS.space.tag], ['space', 'space', 'Space', 'dj-space']);
  const rig = new Rig(placing(addModule(freeOf(setupOf(7)), 'synth'), 'ch:A', 'synth:2'));
  for (const name of [...Object.keys(rig.get('space').controls), 'sounds', 'sound', ...PARTS]) assert.doesNotMatch(controlWords('space', name), /[“”]/, name);
  assert.deepEqual(['atA', 'atSynth2', 'atZebra', 'ats'].map((name) => controlWords('space', name)), ['Place of A', 'Place of Synth 2', '“atZebra”', '“ats”']);
});

test('what can be heard of a place is said for the way out in use: Split sends the mix out in mono, whether Speakers or Headphones is chosen', async () => {
  assert.deepEqual([[false, false], [true, false], [false, true], [true, true]].map(([phones, split]) => sayHeard(phones, split)), ['space.on.speakers', 'space.on.phones', 'space.on.split', 'space.on.split'].map((key) => t(key)));
  // and so it is: with Split a sound on the right and one on the left leave alike, and one farther off is softer
  const { rig, heard, close } = await playing((s) => placing(s, 'ch:A'));
  try {
    rig.set('master', 'route', 'split');
    const mix = async (place) => (rig.set('space', 'atA', placeOf(place)), (await heard())[0]);
    const [right, left, far] = [await mix({ side: 90 }), await mix({ side: -90 }), await mix({ side: 90, distance: 4 })];
    near(right, left, 0.05, 'to the right and to the left');
    near(far, right - 12.04, 0.05, 'four times as far');
  } finally {
    close();
  }
});

test('a desk with placed sounds is saved and read again; what the desk is heard on stays with the device; a device that places fewer says which it leaves; files no page makes are refused in words', () => {
  const ids = ['ch:A', 'ch:B', 'pads', 'drums', 'synth', 'looper'];
  const rig = new Rig(placing(addModule(freeOf(setupOf(6)), 'looper'), ...ids));
  rig.set('space', 'atPads', placeOf({ side: 123.4, distance: 7, move: 'circle', beats: 16, size: 0.3 }));
  rig.set('space', 'turn', 0.7);
  rig.set('space', 'ears', 'phones');
  rig.load(placeSound(placeSound(rig.current(), 'synth', false), 'synth', true));
  const file = JSON.parse(JSON.stringify(toSaved(rig)));
  assert.deepEqual(Object.keys(at(file, 'space').controls).sort(), ['atPads', 'turn'], 'only what differs from a new place');
  const back = fromSaved(file, STANDARD);
  assert.ok('setup' in back, back.error);
  const read = new Rig(back.setup).get('space');
  assert.deepEqual(read.inputs, rig.get('space').inputs);
  near(Math.max(...read.controls.atPads.map((v, i) => Math.abs(v - rig.get('space').controls.atPads[i]))), 0, 1e-5, 'its place');
  assert.deepEqual([spotOf(read.controls.atPads).move, spotOf(read.controls.atPads).move_beats, read.controls.ears], [1, 16, 'speakers']);
  // a sound taken back leaves no place in the file
  rig.load(placeSound(rig.current(), 'pads', false));
  assert.deepEqual(Object.keys(at(toSaved(rig), 'space').controls), ['turn']);
  const small = fromSaved(file, { ...STANDARD, spaces: 4 });
  assert.ok('setup' in small, small.error);
  assert.deepEqual([at(small.setup, 'space').in.length, small.dropped.map((d) => [d.what, d.why])], [4, [['Place of Synth', 'This device holds 4 placed sounds at most'], ['Place of Looper', 'This device holds 4 placed sounds at most']]]);
  assert.ok(small.setup.modules.some((m) => m.id === 'synth'), 'the sound itself stays');
  const tamper = (fn) => {
    const copy = structuredClone(file);
    fn(at(copy, 'space'));
    return fromSaved(copy, STANDARD).error ?? 'it loaded';
  };
  assert.match(tamper((m) => (m.in = ['eq:A'])), /Space places a sound it cannot place/);
  assert.match(tamper((m) => (m.in = ['master'])), /Space places a sound it cannot place/);
  assert.match(tamper((m) => (m.in = ['ch:A', 'ch:A'])), /twice/);
  assert.match(tamper((m) => (m.controls.atPads = [0.5, 0.5])), /Space has a value its control Place of Pads cannot take/);
  assert.match(tamper((m) => (m.controls.atPads[2] = 1.5)), /Place of Pads cannot take/);
  assert.match(tamper((m) => (m.controls.atZebra = [...PLACE])), /does not know \(“atZebra”\)/);
  assert.match(tamper((m) => (m.controls.ears = 'phones')), /does not know \(Heard on\)/);
  // the device keeps what it is heard on
  const kept = new Map();
  const store = /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
  assert.equal(keptEars(store), 'speakers');
  keepPhones('ears', 'phones', store);
  assert.equal(keptEars(store), 'phones');
});

test('another desk brings its own places: one the last desk had is not kept for a sound the new one does not place; what the desk is heard on is; within one desk a sound taken back comes again where it was', () => {
  const rig = new Rig(placing(freeOf(setupOf(6)), 'ch:A'), { limits: STANDARD });
  const far = placeOf({ side: 173, distance: 16 });
  rig.set('space', 'atA', far);
  rig.set('space', 'ears', 'phones');
  const again = (on) => rig.load(placeSound(rig.current(), 'ch:A', on));
  again(false);
  again(true);
  assert.deepEqual(rig.get('space').controls.atA, far);
  const other = placing(freeOf(setupOf(6)), 'pads');
  rig.load(other, { take: true });
  assert.deepEqual([rig.get('space').controls.atA, rig.get('space').controls.ears], [undefined, 'phones']);
  again(true);
  assert.deepEqual(rig.get('space').controls.atA, [...PLACE]);
});

test("a guest who plays the Space moves what is placed; it cannot say what the host's desk is heard on, nor place a sound that is not", () => {
  const rig = new Rig(placing(freeOf(setupOf(6)), 'pads'));
  const guest = { state: 'in', role: 'play', modules: new Map([['space', null]]), muted: false, record: false };
  const why = (control, value) => refusal({ t: 'set', module: 'space', control, value }, /** @type {any} */ (guest), rig, 0);
  assert.deepEqual([why('atPads', placeOf({ side: 40 })), why('turn', 0.2), why('ears', 'phones'), why('atDrums', [...PLACE]), why('atPads', [2, 0, 0, 0, 0, 0]), why('on', false)], ['', '', 'control', 'control', 'value', '']);
});

// --- the engine's blocks --------------------------------------------------------------------------------------------

test('each placed sound has one block, on the way to what takes it; what one module takes stands in one chain and needs no gain; the looper takes a sound before its place; no desk needs more of the engine for a placed sound but its place', () => {
  const placed = new Map([['b', 's~b'], ['d', 's~d']]);
  assert.deepEqual(sumsOf('m', ['a', 'b', 'c', 'd', 'e'], 2, placed), { gains: [{ id: 'm~a+c', a: 'a', b: 'c' }], places: [{ id: 's~b', a: 'b', b: 'm~a+c' }, { id: 's~d', a: 'd', b: 's~b' }], ports: ['s~d', 'e'] });
  assert.deepEqual(sumsOf('m', ['b', 'd'], 1, placed), { gains: [], places: [{ id: 's~b', a: 'b', b: null }, { id: 's~d', a: 'd', b: 's~b' }], ports: ['s~d'] });
  for (const row of Object.values(TABLE)) {
    const limits = engineLimits(row, SR);
    let s = fullest(limits);
    const bare = blocksNeeded(s);
    const order = placeable(s, limits).map((x) => x.id);
    for (const id of order.slice(0, row.spaces)) {
      const next = placeSound(s, id, true);
      for (const need of [blocksAtPeak(s, next), blocksAtPeak(next, s)]) for (const [key, n] of Object.entries(need)) assert.ok(n <= limits[key], `${id}: ${n} ${key}`);
      s = next;
    }
    const need = blocksNeeded(s);
    assert.equal(need.spaces, row.spaces);
    assert.ok(need.gains <= bare.gains, `${need.gains} gains, ${bare.gains} with nothing placed`);
    assert.equal(addable(s, limits).some((i) => i.type === 'space'), false);
  }
});

/** `make`'s desk on the real engine, a tone at 0.2 on deck A (and on B), the synth holding a sine; what is heard, left and right, in dB. */
async function playing(make, { b = false, synth = false } = {}) {
  const d = await desk(1);
  d.rig.limits = STANDARD;
  d.rig.load(make(freeOf(setupOf(6))));
  await d.sound.follow();
  for (const [letter, hz] of [['A', 443], ...(b ? [['B', 2999.7]] : [])]) {
    await d.sound.load(d.rig.get(`deck:${letter}`), { sampleRate: SR, channels: [tone(hz, 120, 0.2).channels[0]] }, { id: letter, title: letter });
    d.rig.get(`deck:${letter}`).play(true);
  }
  d.rig.set('cross', 'value', b ? 0.5 : 0);
  if (synth) {
    d.rig.set('synth', 'wave', 'sine');
    d.rig.get('synth').press(4);
  }
  await d.sound.follow();
  const heard = async () => {
    const from = d.engine.frame + 4800;
    await until(() => d.engine.frame > from + 9600, 5000, 'the sound');
    return [0, 1].map((c) => dbOf(Math.max(1e-9, rmsOf(d.engine.samples(c), from, from + 9600))));
  };
  return { ...d, heard };
}
const FLAT = dbOf(0.2 / Math.SQRT2);
const NOTHING = -Infinity;

test('a sound placed to the right is on the right, louder there by 3 dB, softer by 6 dB at 2 m; under its own fader and the crossfader; on headphones both ears hear it, the right one more; switched off it is as it was', async () => {
  const { rig, sound, engine, heard, close } = await playing((s) => placing(s, 'ch:A'));
  const is = async (left, right, what) => {
    const [l, r] = await heard();
    const as = (now, want) => (want === NOTHING ? now < -90 : Math.abs(now - want) < 0.05);
    assert.ok(as(l, left) && as(r, right), `${what}: ${l.toFixed(2)} and ${r.toFixed(2)} dB, not ${left.toFixed(2)} and ${right.toFixed(2)}`);
  };
  try {
    await is(FLAT, FLAT, 'a new place: as it was');
    rig.set('space', 'atA', placeOf({ side: 90 }));
    await is(NOTHING, FLAT + 3.01, 'to the right');
    rig.set('space', 'atA', placeOf({ side: 90, distance: 2 }));
    await is(NOTHING, FLAT + 3.01 - 6.02, 'to the right at 2 m');
    rig.set('ch:A', 'level', 0.5);
    await is(NOTHING, FLAT + 3.01 - 12.04, "its channel's Level at half");
    rig.set('ch:A', 'level', 1);
    rig.set('space', 'turn', 0);
    await is(FLAT + 3.01 - 6.02, NOTHING, 'the field turned round');
    rig.set('space', 'turn', 0.5);
    rig.set('space', 'ears', 'phones');
    const [l, r] = await heard();
    assert.ok(r > l + 2 && l > FLAT - 40, `on headphones: ${l.toFixed(2)} and ${r.toFixed(2)} dB`);
    rig.set('cross', 'value', 1);
    assert.ok(Math.max(...(await heard())) < -90, 'the crossfader away from it');
    rig.set('cross', 'value', 0);
    rig.power('space', false);
    await is(FLAT, FLAT, 'the Space switched off, still on headphones');
    assert.equal(engine.x.eng_refused(), 0);
    assert.equal(sound.problem, null);
  } finally {
    close();
  }
});

test('a circle goes round in its beats of the desk, and the reading the picture draws is where it is heard', async () => {
  const { rig, sound, engine, close } = await playing((s) => placing(s, 'ch:A'));
  try {
    rig.set('space', 'atA', placeOf({ side: 90, distance: 2, move: 'circle', beats: 4 }));
    await sound.follow();
    const start = engine.frame + 4800;
    const seen = [];
    const off = engine.on('r', () => {
      const r = engine.reading(sound.made.get('space~atA').blocks[0]);
      seen.push([r.frame, r.position, r.state]);
    });
    const turn = (4 * 60 * SR) / sound.deskBpm;
    await until(() => engine.frame > start + 1.5 * turn, 8000, 'a turn and a half');
    off();
    const [left, right] = [engine.samples(0), engine.samples(1)];
    let most = 0;
    const quarters = new Set();
    for (const [frame, x, y] of seen.filter(([f]) => f > start && f + 480 < left.length)) {
      near(Math.hypot(x, y), 2, 1e-6, 'its distance');
      const [l, r] = [left, right].map((c) => rmsOf(c, frame - 240, frame + 240));
      const pan = (r * r - l * l) / (r * r + l * l); // equal power: how far to the right it points
      most = Math.max(most, Math.abs(pan - x / 2));
      quarters.add(`${x > 0}${y > 0}`);
    }
    assert.equal(quarters.size, 4, 'all the way round');
    assert.ok(most < 0.05, `heard where the reading says, within ${most.toFixed(3)} of the way across`);
    // the module holds the latest reading for the picture
    await until(() => rig.get('space').now.has('atA'), 1000, 'the module to read it');
    near(Math.hypot(...rig.get('space').now.get('atA')), 2, 1e-6, "the picture's place");
  } finally {
    close();
  }
});

test('on an output that is far behind, the light is where the sound was that is heard now', () => {
  const lights = new Map();
  let late = 400;
  let now = 1000;
  const had = performance.now;
  performance.now = () => now;
  try {
    const m = { id: 'space', inputs: ['ch:A'], out: { low: 0, mid: 0, high: 0 }, now: lights, past: new Map() };
    const reading = { position: 0, state: 0 };
    const sound = { rig: null, get lateMs() { return late; }, made: new Map([['space~atA', { blocks: [3] }]]), engine: { reading: () => ({ ...reading }) } };
    const read = () => HALVES.space.read(/** @type {any} */ (m), [], 0.05, /** @type {any} */ (sound));
    for (let k = 0; k <= 20; k += 1) {
      Object.assign(reading, { position: k, state: 50 - k });
      read();
      assert.deepEqual(lights.get('atA'), k < 8 ? undefined : [k - 8, 58 - k], `${now} ms`);
      now += 50;
    }
    late = null;
    read();
    assert.deepEqual([lights.get('atA'), m.past.size], [[20, 30], 0], 'a wired output waits for nothing');
  } finally {
    performance.now = had;
  }
});

test('placed, moved, circling, turned, on headphones and back, switched off and on, taken back, its source and the module removed, while two decks and the synth play: no click, no gap', async (t) => {
  const { rig, sound, engine, close } = await playing((s) => addModule(s, 'space'), { b: true, synth: true });
  const worst = { step: 0, level: -Infinity, dip: 0 };
  const load = (next) => () => rig.load(next(rig.current()));
  const set = (control, value) => () => rig.set('space', control, value);
  /** `steady`: what is heard before and after is the same loudness on the way; a place that moves changes it, so only its steps count. */
  const change = async (name, act, steady = true) => {
    for (const m of await across(engine, async () => {
      await act();
      await sound.follow();
    }, [0, 1])) {
      assert.equal(sound.problem, null, `${name}: ${sound.problem?.message}`);
      assert.equal(engine.x.eng_refused(), 0, name);
      worst.step = Math.max(worst.step, m.step);
      assert.ok(m.step <= 1, `${name}: step ${m.step.toFixed(3)} of the bound`);
      if (!steady) continue;
      worst.level = Math.max(worst.level, m.level);
      worst.dip = Math.min(worst.dip, m.dip);
      assert.ok(m.level <= 1 && m.dip >= -3, `${name}: loudest ${m.level.toFixed(3)} of the bound, quietest ${m.dip.toFixed(2)} dB`);
    }
  };
  try {
    for (const ears of ['speakers', 'phones']) {
      await change(`heard on ${ears}`, set('ears', ears));
      await change('deck A placed', load((s) => placeSound(s, 'ch:A', true)));
      await change('deck A to the right', set('atA', placeOf({ side: 90, distance: 1.5 })));
      await change('the synth placed', load((s) => placeSound(s, 'synth', true)));
      await change('the synth behind on the left', set('atSynth', placeOf({ side: -140, height: 0.8 })));
      await change('deck B placed on the other side of the crossfader', load((s) => placeSound(s, 'ch:B', true)));
      await change('the pads placed in the same chain, silent', load((s) => placeSound(s, 'pads', true)));
      await change('the synth circles', set('atSynth', placeOf({ side: -140, move: 'circle', beats: 2 })), false);
      await change('the synth flies past', set('atSynth', placeOf({ side: 60, move: 'fly', beats: 1 })), false);
      await change('the synth stands', set('atSynth', placeOf({ side: 60 })), false);
      await change('turned round', set('turn', 0.1));
      await change('switched off', () => rig.power('space', false));
      await change('switched on', () => rig.power('space', true));
      await change("deck A's channel removed", load((s) => removeModule(s, 'ch:A')));
      await change("deck A's channel added", load((s) => addModule(s, 'channel', { deck: 'A' })));
      await change('the pads removed out of the chain', load((s) => removeModule(s, 'pads')));
      await change('the pads added', load((s) => addModule(s, 'pads')));
      await change('the synth taken back', load((s) => placeSound(s, 'synth', false)));
      await change('the module removed with two sounds placed', load((s) => removeModule(s, 'space')));
      await change('the module added', load((s) => addModule(s, 'space')));
      await change('not turned', set('turn', 0.5));
    }
    // a source that leaves while it is placed and plays: it goes, with nothing left behind
    await change('deck B placed', load((s) => placeSound(s, 'ch:B', true)));
    await change('deck B removed while it plays, placed', load((s) => removeModule(s, 'deck:B')));
    assert.deepEqual([...sound.made.keys()].filter((id) => id.startsWith('space~')), []);
    t.diagnostic(`worst: step ${worst.step.toFixed(3)}, loudest ${worst.level.toFixed(3)} of the bound, quietest 10 ms ${worst.dip.toFixed(2)} dB`);
  } finally {
    close();
  }
});

test('a desk that places other sounds, opened over one whose places the engine has no more of: followed whole, with no click, and heard where its picture shows it', async () => {
  const d = await playing((s) => placing(s, 'ch:A', 'ch:B', 'pads', 'drums'), { b: true });
  const { rig, sound, engine, heard, close } = d;
  try {
    const from = rig.current();
    const other = new Rig(placing({ ...from, modules: from.modules.filter((m) => m.type !== 'space') }, 'synth', 'ch:A'));
    const next = addModule(addModule(freeOf(setupOf(6)), 'looper'), 'instrument');
    const to = new Rig(placing(next, 'synth', 'looper', 'instrument'));
    to.set('space', 'atSynth', placeOf({ side: 90, distance: 2 }));
    to.set('synth', 'wave', 'sine');
    for (const [name, want] of [['three others', to], ['two, one of them placed before', other]]) {
      const read = fromSaved(JSON.parse(JSON.stringify(toSaved(want))), STANDARD);
      assert.deepEqual(read.dropped, [], name);
      for (const m of await across(engine, async () => {
        rig.load(read.setup, { take: true });
        await sound.follow();
      }, [0, 1])) assert.ok(m.step <= 1, `${name}: step ${m.step.toFixed(3)} of the bound`);
      assert.equal(sound.problem, null, `${name}: ${sound.problem?.message}`);
      assert.deepEqual([...sound.made.keys()].filter((id) => id.startsWith('space~')).sort(), at(read.setup, 'space').in.map((id) => `space~${placeName(id)}`).sort(), name);
      assert.equal(engine.x.eng_refused(), 0, name);
      if (want !== to) continue;
      rig.get('deck:A').play(false);
      rig.get('deck:B').play(false);
      rig.get('synth').press(4);
      const [l, r] = await heard();
      assert.ok(l < -90 && r > -60, `the synth, to the right: ${l.toFixed(1)} and ${r.toFixed(1)} dB`);
      rig.get('synth').silence();
      for (const id of ['deck:A', 'deck:B']) rig.get(id).play(true);
      await heard();
    }
  } finally {
    close();
  }
});

test('any desk a device holds can follow any other it holds: 60 random pairs on each row by the count of the engine\'s blocks, a few of them on the engine itself', async (t) => {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  /** A desk by the page's own edits: the Add list, and the keys that place a sound. */
  const some = (limits) => {
    let s = addModule({ ...freeOf(setupOf(1)), modules: [{ id: 'master', type: 'master', phones: true }] }, 'space');
    for (let left = 8 + 30 * rnd(); left > 0; left -= 1) {
      const item = pick(rnd() < 0.7 ? addable(s, limits).filter((i) => i.ok) : placeable(s, limits).filter((x) => !x.placed && x.ok));
      if (item) s = item.type ? addModule(s, item.type, { deck: item.deck }) : placeSound(s, item.id, true);
    }
    return s;
  };
  let short = 0;
  for (const name of ['standard', 'small']) {
    const limits = engineLimits(TABLE[name], SR);
    const pairs = Array.from({ length: 60 }, () => [some(limits), some(limits)]);
    for (const [from, to] of pairs) for (const [key, n] of Object.entries(blocksAtPeak(from, to))) assert.ok(n <= limits[key], `${name}: ${n} ${key}`);
    // those whose places do not fit beside each other, and the rest
    const both = ([a, b]) => new Set([...(at(a, 'space').in ?? []), ...(at(b, 'space').in ?? [])]).size > limits.spaces;
    const run = [...pairs.filter(both), ...pairs.filter((p) => !both(p))].slice(0, 5);
    short += run.filter(both).length;
    const d = await desk(1, TABLE[name]);
    try {
      d.rig.limits = limits;
      for (const setup of run.flat()) {
        d.rig.load(setup, { take: true });
        await d.sound.follow();
        assert.equal(d.sound.problem, null, `${name}: ${d.sound.problem?.message}`);
        assert.equal(d.engine.x.eng_refused(), 0, name);
      }
    } finally {
      d.close();
    }
  }
  t.diagnostic(`${short} of the pairs on the engine placed more sounds together than it holds`);
  assert.ok(short >= 4);
});
