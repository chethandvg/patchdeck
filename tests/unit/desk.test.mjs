// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Level 7's frame: four decks, the free desk and edit mode. On the real engine (WebAssembly, in Node), while the
// decks play: adding, switching off and on and removing every kind of module makes no click; four decks stand in
// the order C, A, B, D and each channel goes to its own side of the crossfader; a free desk saved as a file loads
// back to the same rig, and tampered files are refused in words; and the Add list turns modules away before the
// engine would refuse them. The full rig's time limit is in time/desk-time.test.mjs, which runs alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE, engineLimits } from '../../src/device.js';
import { CHANNEL_ORDER, KINDS, LETTERS, SETUP_SCHEMA, addModule, addable, freeOf, fromSaved, inFlowOrder, itemWords, moveModule, placeSound, placeable, problemsOf, removable, removeWords, toSaved, unfollowedWords } from '../../src/free.js';
import { Rig, removeModule } from '../../src/rig.js';
import { check } from '../../src/schema.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { HALVES, blocksNeeded } from '../../src/sound.js';
import { across, dbOf, desk, fullest, sleep, tone, until } from './node-engine.mjs';

const SR = 48000;
const blocksOf = (sound, id) => sound.made.get(id)?.blocks ?? [];
/** A mono tone (half the memory of a stereo one). */
const monoTone = (hz, seconds, level) => ({ sampleRate: SR, channels: [tone(hz, seconds, level).channels[0]] });

// --- the free desk: edits while the music plays ------------------------------------------------------------

/** Loads the next setup (every edit of the desk is one: free.js) and waits until the engine follows. */
async function edit(rig, sound, next) {
  assert.ok(next, 'the edit gives a setup');
  rig.load(next);
  await sound.follow();
}

/**
 * One edit `act` while the music plays, measured as web-audio-kit's no-click test measures (across): its largest step and
 * its loudest moment each at most 1.0 of the bound (no click, nothing heard twice), and its quietest 10 ms at most 3 dB
 * under the quieter of before and after (no gap: an effect switched on or off crossfades its sound with its input, which
 * measured up to 0.95 dB less for a moment; a gap is silence); the engine follows it (every module made, nothing refused,
 * no problem).
 * @param {{ diagnostic: (s: string) => void }} t
 * @param {{ engine: any, rig: Rig, sound: any }} d
 * @param {string} name
 * @param {(rig: Rig, sound: any) => Promise<void>} act
 * @param {{ step: number, level: number, dip: number }} worst
 */
async function noClick(t, { engine, rig, sound }, name, act, worst) {
  const [m] = await across(engine, () => act(rig, sound));
  t.diagnostic(`${name} in ${m.frames} frames: step ${m.step.toFixed(3)}, loudest ${m.level.toFixed(3)} of the bound (${m.db >= 0 ? '+' : ''}${m.db.toFixed(2)} dB), quietest 10 ms ${m.dip.toFixed(2)} dB`);
  worst.step = Math.max(worst.step, m.step);
  worst.level = Math.max(worst.level, m.level);
  worst.dip = Math.min(worst.dip, m.dip);
  assert.equal(sound.problem, null, `${name}: ${sound.problem?.message}`);
  assert.equal(engine.x.eng_refused(), 0, `${name}: the engine refused nothing`);
  for (const id of rig.modules.keys()) if (HALVES[rig.get(id).type]) assert.ok(sound.made.has(id), `${name}: ${id} is in the engine`);
  assert.ok(m.step <= 1, `${name}: step ${m.step} of the bound`);
  assert.ok(m.level <= 1, `${name}: ${m.level} of the bound louder than before and after (${m.db} dB)`);
  assert.ok(m.dip >= -3, `${name}: a gap, its quietest 10 ms ${m.dip} dB under the quieter of before and after`);
}

/**
 * A free desk from level 6 on the real engine, deck A playing 443 Hz at 0.4 and deck B 2999.7 Hz at 0.3, the crossfader
 * at `cross`, a sine held on the synth, the drum machine running. Each step of `path` (a name and what it does) is
 * measured by noClick.
 */
async function editPath(t, cross, path, worst) {
  const d = await desk(6);
  const { rig, sound, close } = d;
  try {
    await edit(rig, sound, freeOf(rig.current()));
    await sound.load(rig.get('deck:A'), monoTone(443, 240, 0.4), { id: 'a', title: 'A' });
    await sound.load(rig.get('deck:B'), monoTone(2999.7, 240, 0.3), { id: 'b', title: 'B' });
    rig.set('cross', 'value', cross);
    rig.get('deck:A').play(true);
    rig.get('deck:B').play(true);
    // The synth holds a sine at 330 Hz, a player that sounds in the master's sum. The drum machine runs with no step
    // on: drum hits make steps of their own that the bound cannot know (with every step on and no edit at all, a
    // stretch measured up to 1.27 of it), so they are not what is measured.
    rig.set('synth', 'wave', 'sine');
    rig.get('synth').press(4);
    rig.set('drums', 'steps', [0, 0, 0, 0]);
    rig.set('drums', 'play', true);
    await sleep(40);
    for (const [name, act] of path) await noClick(t, d, `crossfader ${cross === 0 ? 'A only' : 'middle'}: ${name}`, act, worst);
  } finally {
    close();
  }
}

const add = (type, of) => (rig, sound) => edit(rig, sound, addModule(rig.current(), type, of));
const drop = (id) => (rig, sound) => edit(rig, sound, removeModule(rig.current(), id));
const power = (id, on) => async (rig, sound) => {
  rig.power(id, on);
  await sound.follow();
};
const set = (id, control, value) => async (rig, sound) => {
  rig.set(id, control, value);
  await sound.follow();
};

test('every kind of module added, switched off, switched on and removed while two decks and the drum machine play makes no click', async (t) => {
  const worst = { step: 0, level: -Infinity, dip: 0 };
  // deck C with its strip comes in on the left of the crossfader, beside deck A (a gain sums them), plays a tone, and leaves while A sounds
  const deckC = [
    ['deck C with its strip added (a third input on the left)', add('deck')],
    ['a tone loaded and played on deck C', async (rig, sound) => {
      await sound.load(rig.get('deck:C'), monoTone(1201.3, 240, 0.25), { id: 'c', title: 'C' });
      rig.get('deck:C').play(true);
      await sound.follow();
    }],
    ['deck C switched off', power('deck:C', false)],
    ['deck C switched on', power('deck:C', true)],
    ['deck D with its strip added', add('deck')],
    ['deck C removed while A sounds on the same side', drop('deck:C')],
    ['deck D removed', drop('deck:D')],
  ];
  // the strip of deck A, part by part; the crossfader taken out and put back; the master switched off and on
  const strip = [
    ["deck A's channel removed", drop('ch:A')],
    ["deck A's channel added back", add('channel', { deck: 'A' })],
    ["deck A's EQ switched off", power('eq:A', false)],
    ["deck A's EQ removed", drop('eq:A')],
    ["deck A's EQ added back", add('eq', { deck: 'A' })],
    ["deck B's filter removed", drop('filter:B')],
    ["deck B's filter added back", add('filter', { deck: 'B' })],
    ['the crossfader removed', drop('cross')],
    ['the crossfader added', add('crossfader')],
    ['the master switched off', power('master', false)],
    ['the master switched on', power('master', true)],
  ];
  // a second effects unit, engaged; the players: a third input to the master's sum while two sound, and more
  const more = [
    ['effects 2 added', add('fx')],
    ['effects 2 on (an echo)', set('fx:2', 'engaged', true)],
    ['effects 2 switched off', power('fx:2', false)],
    ['effects 2 switched on', power('fx:2', true)],
    ['a second drum machine added (into the sum of the master\'s inputs)', add('drums')],
    ['the second drum machine running', async (rig, sound) => {
      rig.set('drums:2', 'steps', [0, 0, 0, 0]);
      await set('drums:2', 'play', true)(rig, sound);
    }],
    ['second pads added', add('pads')],
    ['a second synth added', add('synth')],
    ['the first drum machine switched off', power('drums', false)],
    ['the first drum machine removed (the sum of the master\'s inputs changes)', drop('drums')],
    ['the synth removed', drop('synth')],
    ['effects 1 removed (effects 2 takes the crossfader)', drop('fx:1')],
    ['effects 2 removed', drop('fx:2')],
  ];
  for (const cross of [0.5, 0]) {
    await editPath(t, cross, deckC, worst);
    await editPath(t, cross, strip, worst);
    await editPath(t, cross, more, worst);
  }
  t.diagnostic(`worst: step ${worst.step.toFixed(3)}, loudest ${worst.level.toFixed(3)} of the bound, quietest 10 ms ${worst.dip.toFixed(2)} dB`);
});

// --- sums that change their groups: four decks, one heard at a time ------------------------------------------------

/** Each deck's tone in Hz: one heard at a time, so a sum that loses it or takes it twice shows. */
const TONES = { A: 443, B: 2999.7, C: 1201.3, D: 701.9 };

/**
 * A free desk from level 6 with four decks on the real engine (`row`'s limits), a tone at 0.2 loaded on each, the decks
 * in `playing` playing.
 */
async function fourDecks(playing, row = TABLE.standard) {
  const d = await desk(6, row);
  await edit(d.rig, d.sound, freeOf(d.rig.current()));
  await edit(d.rig, d.sound, addModule(addModule(d.rig.current(), 'deck'), 'deck'));
  for (const l of LETTERS) await d.sound.load(d.rig.get(`deck:${l}`), monoTone(TONES[l], 30, 0.2), { id: l, title: l });
  for (const l of playing) d.rig.get(`deck:${l}`).play(true);
  await d.sound.follow();
  await sleep(40);
  return d;
}

test('four decks, one heard at a time: the crossfader removed and added (in the middle, at A only, at B only) and, with no crossfader, the effects unit removed and added: no click, nothing heard twice, no gap', async (t) => {
  const worst = { step: 0, level: -Infinity, dip: 0 };
  for (const playing of LETTERS) {
    const d = await fourDecks(playing);
    try {
      for (const x of [0.5, 0, 1]) {
        d.rig.set('cross', 'value', x);
        await sleep(20);
        await noClick(t, d, `deck ${playing} alone, the crossfader at ${x}: removed (each side's sum goes into the effects unit's)`, drop('cross'), worst);
        await noClick(t, d, `deck ${playing} alone: the crossfader added (in the middle; it takes the effects unit's sum apart)`, add('crossfader'), worst);
      }
      await edit(d.rig, d.sound, removeModule(d.rig.current(), 'cross'));
      await noClick(t, d, `deck ${playing} alone, no crossfader: the effects unit removed (the four decks go into the master's sum)`, drop('fx:1'), worst);
      await noClick(t, d, `deck ${playing} alone: an effects unit added (it takes the four decks)`, add('fx'), worst);
      await noClick(t, d, `deck ${playing} alone: the crossfader added (the effects unit takes it)`, add('crossfader'), worst);
    } finally {
      d.close();
    }
  }
  t.diagnostic(`worst: step ${worst.step.toFixed(3)}, loudest ${worst.level.toFixed(3)} of the bound, quietest 10 ms ${worst.dip.toFixed(2)} dB`);
});

/**
 * The modules a Remove key may take out now (removable: all but the master, where the engine holds the change), but for
 * decks A and B, which play through the walk so that every edit is heard.
 */
const offeredRemovals = (setup, limits) => setup.modules.filter((m) => m.id !== 'deck:A' && m.id !== 'deck:B' && removable(setup, m.id, limits).ok);

test('a walk of 40 edits the page offers (the Add list, the Remove keys and the sounds the Space places), on the real engine with each row of the device table while decks A and B play: each is followed, nothing is refused, nothing clicks, no gap', async (t) => {
  for (const [name, row] of Object.entries(TABLE)) {
    const limits = engineLimits(row, SR);
    const worst = { step: 0, level: -Infinity, dip: 0 };
    const d = await desk(6, row);
    try {
      await edit(d.rig, d.sound, addModule(freeOf(d.rig.current()), 'space'));
      await d.sound.load(d.rig.get('deck:A'), monoTone(443, 60, 0.4), { id: 'a', title: 'A' });
      await d.sound.load(d.rig.get('deck:B'), monoTone(2999.7, 60, 0.3), { id: 'b', title: 'B' });
      d.rig.get('deck:A').play(true);
      d.rig.get('deck:B').play(true);
      await d.sound.follow();
      let seed = 23;
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const pick = (list) => list[Math.floor(next() * list.length)];
      for (let i = 0; i < 40; i += 1) {
        const cur = d.rig.current();
        const adds = addable(cur, limits).filter((x) => x.ok).map((x) => [`add ${x.id}`, addModule(cur, x.type, { deck: x.deck })]);
        const removes = offeredRemovals(cur, limits).map((m) => [`remove ${m.id}`, removeModule(cur, m.id)]);
        const places = cur.modules.some((m) => m.type === 'space') ? placeable(cur, limits).filter((x) => x.ok).map((x) => [`${x.placed ? 'take back' : 'place'} ${x.id}`, placeSound(cur, x.id, !x.placed)]) : [];
        const [what, setup] = pick(places.length && next() < 0.3 ? places : (next() < 0.55 && adds.length) || !removes.length ? adds : removes);
        await noClick(t, d, `${name} row, edit ${i + 1}: ${what}`, (rig, sound) => edit(rig, sound, setup), worst);
      }
    } finally {
      d.close();
    }
    t.diagnostic(`${name} row: worst step ${worst.step.toFixed(3)}, loudest ${worst.level.toFixed(3)} of the bound, quietest 10 ms ${worst.dip.toFixed(2)} dB`);
  }
});

test('a change the engine has no room for leaves the engine as it was, and is said once in words; the next change that fits is followed in full', async () => {
  // level 6's desk needs 7 gains (two per channel, the master's, two that sum its four inputs), and 7 without its
  // crossfader too; without the crossfader and the effects unit the master sums five inputs and the desk needs 8: a row
  // of 7 cannot follow that
  const row = { ...TABLE.small, gains: 7 };
  const d = await desk(6, row);
  const said = [];
  d.sound.onproblem = (err) => said.push(err.message);
  try {
    await edit(d.rig, d.sound, removeModule(freeOf(d.rig.current()), 'cross'));
    assert.equal(d.sound.problem, null);
    await edit(d.rig, d.sound, removeModule(d.rig.current(), 'fx:1'));
    assert.match(String(d.sound.problem?.message), /room|no free/);
    assert.equal(said.length, 1, 'said once');
    for (const [id, made] of d.sound.made) assert.equal(made.blocks.length, (HALVES[made.type]?.chain ?? []).length, `${id}: all its blocks or none`);
    assert.equal(d.engine.x.eng_refused(), 0);
    await edit(d.rig, d.sound, addModule(d.rig.current(), 'fx'));
    assert.equal(d.sound.problem, null, String(d.sound.problem?.message));
    for (const id of d.rig.modules.keys()) if (HALVES[d.rig.get(id).type]) assert.ok(d.sound.made.has(id), `${id} is in the engine`);
    assert.equal(d.engine.x.eng_refused(), 0);
  } finally {
    d.close();
  }
});

test('a change the engine could not follow is said in words that fit the desk: at Free a module can be removed, a level has no Remove keys', () => {
  assert.match(unfollowedWords(true), /could not follow the last change of the desk.*Remove a module, or choose a level\.$/);
  assert.match(unfollowedWords(false), /could not follow the last change of the desk.*Choose the level again, or a lower one\.$/);
  assert.doesNotMatch(unfollowedWords(false), /Remove/);
});

test('the Remove key keeps a module the engine could not do without, and says why in words, as the Add list does', () => {
  const limits = engineLimits({ ...TABLE.small, gains: 7 }, SR);
  const s = removeModule(freeOf(setupOf(6)), 'cross');
  const verdict = removable(s, 'fx:1', limits);
  assert.equal(verdict.ok, false);
  assert.match(removeWords(verdict, 'Effects'), /^Effects stays: the sound engine on this device has no room/);
  assert.equal(removable(s, 'pads', limits).ok, true);
  assert.equal(removable(s, 'master', limits).ok, false, 'the master stays');
});

test('a kept free desk, chosen where the page opened at a level: the modules that stay take its power and controls, and a deck its strip would now let be heard is paused', () => {
  const kept = new Rig(freeOf(setupOf(6)));
  kept.set('ch:A', 'level', 0.3);
  kept.set('eq:A', 'low', 0.1);
  kept.power('eq:B', false);
  kept.set('drums', 'steps', [1, 3, 7, 15]);
  kept.set('cross', 'value', 0.2);
  kept.load(addModule(kept.current(), 'deck'));
  kept.set('ch:C', 'level', 0.6);
  const file = JSON.parse(JSON.stringify(toSaved(kept)));
  const back = fromSaved(file, engineLimits(TABLE.standard, SR));
  assert.ok('setup' in back, back.error);
  // the page opened at level 6 (its made-up decks play), and deck A's channel there is at 0: deck A is not heard
  const page = new Rig(setupOf(6));
  page.set('ch:A', 'level', 0);
  page.set('ch:B', 'level', 0.9);
  const done = page.load(back.setup, { take: true });
  const [was, now] = sameRig(kept, page);
  assert.deepEqual(now, was);
  assert.deepEqual(done.paused, ['deck:A'], 'deck A, silenced by its channel, would be heard at the kept level: it is paused');
  assert.equal(page.get('deck:A').deck.playing, false);
});

test('four decks: the channels stand C, A, B, D; A and C go to the left of the crossfader, B and D to its right; deck C is heard at -3.01 dB in the middle (smooth) and not at all at B only', async (t) => {
  assert.deepEqual(CHANNEL_ORDER, ['C', 'A', 'B', 'D']);
  let free = freeOf(setupOf(3));
  free = addModule(addModule(free, 'deck'), 'deck');
  const cross = free.modules.find((m) => m.type === 'crossfader');
  assert.deepEqual([cross.left, cross.right], [['ch:A', 'ch:C'], ['ch:B', 'ch:D']]);
  assert.deepEqual(setupOf(7).modules.filter((m) => m.type === 'channel').map((m) => m.deck), CHANNEL_ORDER, 'level 7 lists its channels C, A, B, D');
  assert.ok(inFlowOrder(free));
  const { engine, rig, sound, close } = await desk(1);
  try {
    await edit(rig, sound, free);
    for (const id of ['cross~ch:A+ch:C', 'cross~ch:B+ch:D']) assert.equal(sound.blocks.blocks[blocksOf(sound, id)[0]]?.kind, 'gain', `${id} sums a side`);
    const level = 0.25;
    await sound.load(rig.get('deck:C'), monoTone(997, 120, level), { id: 'c', title: 'C' });
    rig.get('deck:C').play(true);
    const heard = async (x) => {
      rig.set('cross', 'value', x);
      await sound.follow();
      const from = engine.frame + 4800;
      await until(() => engine.frame > from + 9600, 5000, 'the sound');
      const y = engine.samples(0).subarray(from, from + 9600);
      return dbOf(Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length) / (level / Math.SQRT2));
    };
    const middle = await heard(0.5);
    const bOnly = await heard(1);
    t.diagnostic(`deck C at the crossfader's middle: ${middle.toFixed(3)} dB; at B only: ${bOnly.toFixed(1)} dB`);
    assert.ok(Math.abs(middle + 3.0103) <= 0.1, `middle: ${middle} dB`);
    assert.ok(bOnly < -90, `B only: ${bOnly} dB`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

// --- the free desk as a file ---------------------------------------------------------------------------------

/** A free desk with every kind: four decks, two effects units, two drum machines, controls set, one module switched off. */
function everyKind() {
  let s = freeOf(setupOf(6));
  for (const [type, of] of [['deck'], ['deck'], ['fx'], ['drums']]) s = addModule(s, type, of);
  const rig = new Rig(s);
  rig.set('fx:2', 'effect', 'reverb');
  rig.set('fx:2', 'amount', 0.8);
  rig.set('drums:2', 'swing', 0.3);
  rig.set('drums:2', 'steps', [1, 2, 4, 8]);
  rig.set('deck:C', 'tempo', 0.6);
  rig.set('eq:D', 'cutLow', true);
  rig.set('synth', 'wave', 'square');
  rig.power('pads', false);
  return rig;
}

const sameRig = (a, b) => {
  const of = (rig) => [...rig.modules.values()].map((m) => ({ id: m.id, type: m.type, inputs: m.inputs, left: m.spec.left ?? null, right: m.spec.right ?? null, on: m.on, controls: { ...m.controls, route: undefined, sink: undefined } }));
  return [of(a), of(b)];
};

test('a free desk saved as a file loads back to the same rig: ids, kinds, inputs, sides, power and controls; only what differs from a new module is written; tampered files are refused, each in words; what this version or device cannot run is left out, with why', () => {
  const rig = everyKind();
  const file = JSON.parse(JSON.stringify(toSaved(rig)));
  assert.deepEqual(check(SETUP_SCHEMA, file), []);
  const limits = engineLimits(TABLE.standard, SR);
  const back = fromSaved(file, limits);
  assert.ok('setup' in back, back.error);
  const [was, now] = sameRig(rig, new Rig(back.setup));
  assert.deepEqual(now, was);
  assert.equal(new Rig(back.setup).get('pads').on, false);
  // only what differs from a new module of its kind: a module that is on, and a control at its default, are not written
  assert.equal(file.modules.find((m) => m.id === 'synth').on, undefined);
  assert.equal(file.modules.find((m) => m.id === 'pads').on, false);
  assert.deepEqual(file.modules.find((m) => m.id === 'fx:2').controls, { effect: 'reverb', amount: 0.8 });
  assert.equal(file.modules.find((m) => m.id === 'eq:A').controls, undefined);
  const tamper = (fn) => {
    const copy = structuredClone(file);
    fn(copy);
    return fromSaved(copy, limits);
  };
  const refusals = {
    'an id twice': tamper((f) => f.modules.push({ ...f.modules.find((m) => m.type === 'synth') })),
    'an input that is not on the desk': tamper((f) => (f.modules.find((m) => m.id === 'fx:1').in = ['cross:9'])),
    'two masters': tamper((f) => f.modules.push({ id: 'main', type: 'master', in: ['fx:2'] })),
    'another version': tamper((f) => (f.version = 2)),
    'an id that is not that of its kind (effects 1 as pads)': tamper((f) => (f.modules.find((m) => m.id === 'fx:1').type = 'pads')),
    'two decks with one letter': tamper((f) => (f.modules.find((m) => m.id === 'deck:A').deck = 'B')),
    'a part of a strip whose deck is not on the desk': tamper((f) => {
      f.modules = f.modules.filter((m) => m.id !== 'deck:D');
      f.modules.find((m) => m.id === 'eq:D').in = ['deck:C'];
    }),
    'the crossfader at 7': tamper((f) => ((f.modules.find((m) => m.type === 'crossfader').controls ??= {}).value = 7)),
    'a level of 1000': tamper((f) => ((f.modules.find((m) => m.id === 'ch:A').controls ??= {}).level = 1000)),
    'a level in words': tamper((f) => ((f.modules.find((m) => m.id === 'ch:A').controls ??= {}).level = 'loud')),
    'an effect this version does not know': tamper((f) => ((f.modules.find((m) => m.id === 'fx:1').controls ??= {}).effect = 'phaser')),
    'a control this version does not know': tamper((f) => ((f.modules.find((m) => m.id === 'ch:A').controls ??= {}).volume = 0.5)),
    'the drum steps of another shape': tamper((f) => ((f.modules.find((m) => m.id === 'drums').controls ??= {}).steps = [1, 2, 3])),
    // names every object has: refused in words, never a thrown error
    'a control called toString': tamper((f) => ((f.modules.find((m) => m.id === 'deck:A').controls ??= {}).toString = 0.5)),
    'a control called constructor': tamper((f) => ((f.modules.find((m) => m.id === 'deck:A').controls ??= {}).constructor = 'x')),
    // a desk the page can never make: each would be heard otherwise than the desk shows
    'a sound taken twice (+6 dB)': tamper((f) => (f.modules.find((m) => m.type === 'master').in = ['fx:1', 'fx:1'])),
    "the crossfader's sides swapped": tamper((f) => {
      const c = f.modules.find((m) => m.type === 'crossfader');
      [c.left, c.right] = [c.right, c.left];
    }),
    'a channel read by the crossfader and the master': tamper((f) => f.modules.find((m) => m.type === 'master').in.push('ch:A')),
    'a deck letter on the crossfader': tamper((f) => (f.modules.find((m) => m.type === 'crossfader').deck = 'A')),
    'an EQ left out of the flow': tamper((f) => (f.modules.find((m) => m.id === 'filter:A').in = ['deck:A'])),
  };
  for (const [what, r] of Object.entries(refusals)) {
    assert.ok('error' in r && /^This desk cannot be loaded: .{8,}/.test(r.error), `${what}: ${JSON.stringify(r)}`);
  }
  assert.match(refusals['two masters'].error, /more than one Master/);
  // in the names a person knows, never the code's: only an id or a name this version does not know is quoted as the file has it
  for (const [what, r] of Object.entries(refusals)) assert.doesNotMatch(r.error.replace(/“[^”]*”/g, ''), /\b[a-z]+:[A-Z0-9]|cueMix|\bfx\b|\bcurve\b|splits|synths\b.*\(|"/, what);
  assert.equal(refusals['the crossfader at 7'].error, 'This desk cannot be loaded: Crossfader has a value its control A to B cannot take.');
  assert.equal(refusals['a control this version does not know'].error, 'This desk cannot be loaded: Channel A has a control this version does not know (“volume”).');
  assert.equal(refusals['a control called toString'].error, 'This desk cannot be loaded: Deck A has a control this version does not know (“toString”).');
  assert.match(refusals['an input that is not on the desk'].error, /Effects takes its sound from Crossfader 9, which is not on the desk/);
  assert.match(refusals['an id that is not that of its kind (effects 1 as pads)'].error, /the name “fx:1” does not fit its kind \(Pads\)/);
  // what this version does not know, and what goes past the limits of the device, is left out (newest first), with why in the
  // words of the Add list; a limit of the engine's own blocks that nothing left out can meet is refused
  const theremin = tamper((f) => f.modules.push({ id: 'theremin', type: 'theremin', in: ['deck:A'] }));
  assert.deepEqual(theremin.dropped, [{ id: 'theremin', why: 'this version of Patchdeck does not know it (“theremin”)' }]);
  const small = fromSaved(file, engineLimits(TABLE.small, SR));
  assert.ok('setup' in small, small.error);
  assert.deepEqual(small.dropped.filter((d) => d.id.startsWith('deck:')), [{ id: 'deck:D', why: 'This device holds 2 decks at most' }, { id: 'deck:C', why: 'This device holds 2 decks at most' }]);
  const players = { format: 'patchdeck.setup', version: 1, name: 'Two synths', modules: [{ id: 'synth', type: 'synth' }, { id: 'synth:2', type: 'synth' }, { id: 'master', type: 'master', in: ['synth', 'synth:2'] }] };
  const synths = fromSaved(players, engineLimits(TABLE.small, SR));
  assert.deepEqual([synths.dropped, synths.setup?.modules.map((m) => m.id)], [[{ id: 'synth:2', why: 'This device holds one synth at most' }], ['synth', 'master']]);
  assert.equal(fromSaved(players, { ...limits, gains: 0 }).error, 'This desk cannot be loaded: it needs more of the sound engine than this device has.');
});

test('every level, and the free desk made from each, saved as a file, fits the setup schema (scripts/schema.mjs writes it)', () => {
  for (const setup of [...LEVELS, ...LEVELS.map(freeOf)]) {
    const problems = check(SETUP_SCHEMA, JSON.parse(JSON.stringify(toSaved(new Rig(setup)))), `level ${setup.level}`);
    assert.deepEqual(problems, [], `level ${setup.level} (${setup.name})`);
  }
  assert.deepEqual(check(SETUP_SCHEMA, { format: 'patchdeck.setup', version: 1, name: '', modules: [] }), ['name is empty', 'modules has 0 items: at least 1']);
});

// --- the Add list ----------------------------------------------------------------------------------------------

test("the Add list turns modules away before the engine would refuse them, in words; the device table's gains are what the fullest desk needs", async (t) => {
  for (const [name, row] of Object.entries(TABLE)) {
    const limits = engineLimits(row, SR);
    // every way round: the crossfader and the effects units before or after the decks, or never
    const ways = {
      'as listed': (items) => items,
      'players first': (items) => [...items.filter((i) => KINDS[i.type].group === 'play'), ...items],
      'no crossfader, no effects': (items) => items.filter((i) => i.type !== 'crossfader' && i.type !== 'fx'),
      'effects first, no crossfader': (items) => [...items.filter((i) => i.type === 'fx'), ...items.filter((i) => i.type !== 'crossfader')],
      // the live inputs: an outside input in a deck's place, and the microphone (which sums all the music itself), or a second outside input
      'the microphone and an outside input first, no crossfader, no effects': (items) => liveFirst(items, ['mic', 'line']),
      'two outside inputs first, their channels without EQ and filter': (items) => liveFirst(items, ['line', 'channel']).filter((i) => !['mic', 'eq', 'filter'].includes(i.type)),
    };
    /** The Add list with one of each of `first` before the rest, no crossfader and no effects. */
    const liveFirst = (items, first) => [...first.flatMap((type) => items.filter((i) => i.type === type)), ...items].filter((i) => i.type !== 'crossfader' && i.type !== 'fx');
    let most = { gains: 0, desk: null };
    for (const [way, order] of Object.entries(ways)) {
      const s = fullest(limits, order);
      const need = blocksNeeded(s);
      if ((need.gains ?? 0) > most.gains) most = { gains: need.gains, desk: s };
      for (const [key, n] of Object.entries(need)) assert.ok(n <= limits[key], `${name}, ${way}: ${n} ${key}, the row holds ${limits[key]}`);
      assert.ok(inFlowOrder(s), `${name}, ${way}: in the order of the sound`);
      const refused = addable(s, limits).filter((i) => !i.ok);
      for (const i of refused) assert.match(itemWords(i, i.type).why, /^(This device holds|The sound engine|All four letters)/, `${name}: ${i.id}`);
      t.diagnostic(`${name} row, ${way}: ${s.modules.length} modules, ${JSON.stringify(need)}; turned away: ${refused.map((i) => `${i.id} (${itemWords(i, i.type).why})`).join(', ') || 'none'}`);
    }
    assert.equal(limits.gains, most.gains, `the ${name} row's gains are what its fullest desk needs`);
    // the engine builds the fullest desk (no crossfader, no effects, and the live inputs: the most gains), nothing refused
    const { engine, rig, sound, close } = await desk(1, row);
    try {
      await edit(rig, sound, most.desk);
      assert.equal(sound.problem, null, sound.problem?.message);
      assert.equal(engine.x.eng_refused(), 0);
      for (const id of rig.modules.keys()) if (HALVES[rig.get(id).type]) assert.ok(sound.made.has(id), `${name}: ${id} built`);
    } finally {
      close();
    }
  }
});

// --- names, the order of the sound, moves ------------------------------------------------------------------------

test('names: a second of a kind has its number, decks their letter; a module taken out leaves no input twice; the list stays in the order of the sound after every add, remove and move', () => {
  let s = freeOf(setupOf(5));
  for (const type of ['fx', 'drums', 'drums', 'pads', 'synth', 'synth', 'deck', 'deck']) {
    s = addModule(s, type);
    assert.ok(inFlowOrder(s), `after adding ${type}`);
  }
  const ids = s.modules.map((m) => m.id);
  for (const id of ['fx:1', 'fx:2', 'drums', 'drums:2', 'pads', 'synth', 'synth:2', 'deck:C', 'deck:D', 'ch:C', 'ch:D']) assert.ok(ids.includes(id), id);
  const rig = new Rig(s);
  assert.deepEqual(['fx:1', 'fx:2', 'drums', 'drums:2', 'deck:C'].map((id) => rig.get(id).n), [1, 2, 1, 2, 1]);
  assert.equal(rig.get('master').fixed, true);
  assert.equal(removeModule(s, 'master'), null, 'the master stays');
  assert.equal(rig.remove('master'), null);
  assert.deepEqual(itemWords({ type: 'fx', id: 'fx:2', n: 2, ok: true, why: null }, 'Effects').name, 'Effects 2');
  assert.deepEqual(itemWords({ type: 'eq', id: 'eq:C', deck: 'C', n: 1, ok: true, why: null }, 'EQ').name, 'EQ for deck C');
  // level 7's second effects unit takes the looper and the players; without the looper it takes the players once each
  assert.deepEqual([].concat(removeModule(setupOf(7), 'looper').modules.find((m) => m.id === 'fx:2').in), ['pads', 'drums', 'synth']);
  // removing a deck takes its strip; removing a channel closes the flow (the crossfader takes the filter)
  const noC = removeModule(s, 'deck:C');
  assert.ok(!noC.modules.some((m) => m.deck === 'C'));
  assert.deepEqual(removeModule(s, 'ch:A').modules.find((m) => m.type === 'crossfader').left, ['filter:A', 'ch:C']);
  // moves: a player past its neighbour (the sound does not change); decks and strips stay; the effects units feed one another
  const order = (x) => x.modules.filter((m) => KINDS[m.type]?.group === 'play').map((m) => m.id);
  const moved = moveModule(s, 'drums', 1);
  assert.deepEqual(order(moved).slice(0, 3), [order(s)[1], 'drums', order(s)[2]]);
  assert.equal(moveModule(s, 'deck:A', 1), null);
  assert.equal(moveModule(s, 'fx:2', -1), null, 'effects 2 takes the sound of effects 1');
  assert.ok([moved, noC].every(inFlowOrder));
});

test('random walks of the edits the page offers (Add list, Remove keys, grips) from every level and from a desk with no deck, on both rows: every desk is whole (each sound taken once on its way to the master, each deck on its side of the crossfader, in the order of the sound), fits the row, and its kept file loads back to the same desk', (t) => {
  // every level's desk, and the free desk made from it, is whole
  for (const setup of LEVELS) assert.deepEqual([problemsOf(setup), problemsOf(freeOf(setup))], [[], []], `level ${setup.level}`);
  const starts = [...LEVELS.map(freeOf), removeModule(freeOf(setupOf(1)), 'deck:A'), removeModule(removeModule(freeOf(setupOf(3)), 'deck:A'), 'deck:B')];
  let states = 0;
  for (const [name, row] of Object.entries(TABLE)) {
    const limits = engineLimits(row, SR);
    for (const [k, start] of starts.entries()) {
      if (blocksNeeded(start).decks > limits.decks) continue;
      let seed = 7 + 31 * k + (name === 'small' ? 1000 : 0);
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const pick = (list) => list[Math.floor(next() * list.length)];
      let walk = start;
      for (let i = 0; i < 150; i += 1) {
        const r = next();
        const items = addable(walk, limits).filter((x) => x.ok);
        const can = walk.modules.filter((m) => removable(walk, m.id, limits).ok);
        const one = r < 0.5 && items.length ? pick(items) : null;
        const cand = one ? addModule(walk, one.type, { deck: one.deck }) : r < 0.8 && can.length ? removeModule(walk, pick(can).id) : moveModule(walk, pick(walk.modules).id, next() < 0.5 ? -1 : 1);
        if (!cand) continue;
        const at = `${name} row, walk ${k}, step ${i} (${one ? `add ${one.id}` : 'remove or move'})`;
        walk = cand;
        states += 1;
        assert.deepEqual(problemsOf(walk), [], at);
        for (const [key, n] of Object.entries(blocksNeeded(walk))) assert.ok(n <= limits[key], `${at}: ${n} ${key}`);
        if (i % 10 === 0) {
          const back = fromSaved(JSON.parse(JSON.stringify(toSaved(new Rig({ ...walk, level: 0 })))), limits);
          assert.ok('setup' in back, `${at}: ${back.error}`);
          assert.deepEqual(back.setup.modules.map((m) => m.id), walk.modules.map((m) => m.id), at);
        }
      }
    }
  }
  t.diagnostic(`${states} desks walked, every one whole`);
  assert.ok(states > 1500, `${states} desks walked`);
});

test('a crossfader added to a desk with no deck feeds the master, so a deck added after it is heard (on the real engine, through the edits the page offers)', async () => {
  const limits = engineLimits(TABLE.standard, SR);
  const offered = (s, type) => {
    const item = addable(s, limits).find((i) => i.type === type && i.ok);
    assert.ok(item, `${type} is offered`);
    return addModule(s, type, { deck: item.deck });
  };
  const empty = removeModule(freeOf(setupOf(1)), 'deck:A');
  assert.ok(removable(freeOf(setupOf(1)), 'deck:A', limits).ok);
  const s = offered(offered(empty, 'crossfader'), 'deck');
  assert.deepEqual(problemsOf(s), []);
  assert.deepEqual(s.modules.find((m) => m.type === 'master').in, ['cross']);
  const { engine, rig, sound, close } = await desk(1);
  try {
    await edit(rig, sound, s);
    await sound.load(rig.get('deck:A'), monoTone(443, 20, 0.4), { id: 'a', title: 'A' });
    rig.get('deck:A').play(true);
    await sound.follow();
    const from = engine.frame + 4800;
    await until(() => engine.frame > from + 9600, 5000, 'the sound');
    const y = engine.samples(0).subarray(from, from + 9600);
    const rms = Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length);
    assert.ok(rms > 0.1, `deck A is heard through the crossfader: RMS ${rms}`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});
