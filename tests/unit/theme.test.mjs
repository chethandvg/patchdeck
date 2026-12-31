// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The body colour editor's changes and the person's own colours, in Node: every slider pulled to both its ends from every built-in
// body colour passes every rule on every ramp; ten thousand random editings give only themes the file's own check takes; a slider
// stops at the first rule it would break and says it; the nearest theme that passes; Undo and the start; the list of own colours,
// with the one the app kept before it had a list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RAMPS, hexOf, oklchOfHex, seedContrast, seedLight } from '@chethandvg/design-system/seeds.js';
import { ROOM, Steps, SLIDERS, distance, farApart, hueWords, mixLooks, reach, readable, recolour, same } from '../../src/theme-edit.js';
import { MOST_LIGHT_SPAN, SATURATED_RED, THEMES, brokenBy, brokenSaid, lookOf, passes, seedsFrom, seedsOf, themeFileOf } from '../../src/theme-file.js';
import { open as openShared, toText } from '../../src/share.js';
import { MOST_THEMES, THEMES_KEY, Themes } from '../../src/themes.js';
import { memoryStore } from './memory-store.mjs';
import { builtInSeeds } from '../theme-seeds.mjs';

const LOOKS = Object.fromEntries(Object.entries(builtInSeeds()).map(([name, seeds]) => [name, lookOf(seeds)]));
const IDS = Object.keys(SLIDERS);
/** A seeded random source: from lo to hi. @param {number} seed */
const random = (seed) => {
  let a = seed;
  return (lo = 0, hi = 1) => ((a = (a * 48271) % 2147483647), lo + ((hi - lo) * a) / 2147483647);
};
/** What the app says of a theme that comes as a file: "" where it takes it. @param {any} look */
const refusal = (look) => {
  const got = seedsOf(themeFileOf(seedsFrom(look), 'Tried'));
  return 'error' in got ? got.error : '';
};

test('every slider pulled to both its ends, from every built-in body colour: what it gives holds every pair on every ramp, its light is no stronger and no redder than allowed, and the file is taken', () => {
  for (const [name, look] of Object.entries(LOOKS)) {
    for (const id of IDS) {
      for (const end of [SLIDERS[id].min, SLIDERS[id].max]) {
        const got = reach(look, id, end);
        const l = got.look;
        for (const ramp of Object.keys(RAMPS)) {
          const seeds = { body: l.body, ink: l.ink, light: l.light, lit: l.lit, restL: l['rest-l'], lightC: l['light-c'] };
          for (const row of seedContrast(seeds, ramp)) assert.ok(row.ratio >= row.need, `${name}, ${id} to ${end}, ${ramp}: ${row.pair} ${row.ratio}`);
          const light = seedLight(seeds, ramp);
          assert.ok(light.span <= MOST_LIGHT_SPAN && light.red < SATURATED_RED, `${name}, ${id} to ${end}, ${ramp}: ${JSON.stringify(light)}`);
        }
        assert.equal(refusal(l), '', `${name}, ${id} to ${end}`);
        // it arrived, or it says why not, and one place further on the way a rule breaks
        assert.equal(got.stopped.length > 0, got.value !== end, `${name}, ${id} to ${end}: ${got.value}`);
        if (got.stopped.length) assert.ok(brokenSaid(got.stopped[0]).length > 10);
      }
    }
  }
});

test('ten thousand random editings: no theme the editor gives is refused by the file\'s own check, whatever was pulled, typed or made readable', async (t) => {
  const rnd = random(20261222);
  let [stops, codes, mended] = [0, 0, 0];
  let look = LOOKS.olive;
  for (let i = 0; i < 10000; i += 1) {
    if (i % 25 === 0) look = LOOKS[THEMES[Math.floor(rnd(0, 4))]];
    const id = IDS[Math.floor(rnd(0, IDS.length))];
    const { min, max } = SLIDERS[id];
    const wide = max - min;
    // also past the slider's ends, as a typed number may be
    const got = i % 9 === 0 ? recolour(look, i % 2 ? 'ink' : 'body', oklchOfHex(`#${Math.floor(rnd(0, 0xffffff)).toString(16).padStart(6, '0')}`)) : reach(look, id, rnd(min - wide / 5, max + wide / 5));
    codes += i % 9 === 0 ? 1 : 0;
    look = got.look;
    if (got.stopped.length) stops += 1;
    if (got.stopped.length && i % 40 < 2) {
      look = readable(got.wish, i % 9 === 0 ? [] : [id]);
      mended += 1;
    }
    assert.ok(passes(look), `${i}: ${id} ${JSON.stringify(look)}`);
    // the whole way a file goes, for every twentieth; its own check for each
    if (i % 20 === 0) {
      const read = await openShared(toText(themeFileOf(seedsFrom(look), `Random ${i}`)));
      assert.ok(!('error' in read), `${i}: ${read.error}`);
      assert.deepEqual(lookOf(read.use), look, `${i}: it comes back as it was`);
    } else assert.equal(refusal(look), '', `${i}`);
  }
  t.diagnostic(`${stops} pulls stopped at a rule, ${codes} colour codes, ${mended} made readable`);
  assert.ok(stops > 1000 && mended > 50, `${stops} ${mended}`);
});

test('a slider stops at the first rule on its way, says it, and leaves the theme as far as it came; pulled back it goes back', () => {
  const up = reach(LOOKS.olive, 'body-l', 0.9); // a light body with a light ink: behind the limit nothing passes, and far behind it neither
  assert.ok(up.value > 0.425 && up.value < 0.5, `${up.value}`);
  assert.equal(up.look.body[0], up.value);
  assert.match(brokenSaid(up.stopped[0]), /^the (quieter )?text on (the body|a key|a display) has a contrast of 4\.\d\d : 1, under the 4\.5 : 1 it needs$/);
  assert.equal(up.wish.body[0], 0.9);
  assert.ok(!passes({ ...up.look, body: [up.value + SLIDERS['body-l'].fine, ...up.look.body.slice(1)] }));
  const back = reach(up.look, 'body-l', 0.3);
  assert.deepEqual([back.value, back.stopped], [0.3, []]);
  // each rule in words
  const lit = reach(LOOKS.graphite, 'lit', 0.96);
  assert.match(brokenSaid(lit.stopped[0]), /light is stronger than that of every built-in body colour/);
  const rest = reach(LOOKS.putty, 'rest', 0.1);
  assert.match(brokenSaid(rest.stopped[0]), /a full light looks too much like an unlit lamp \(they lie 0\.\d\d apart, where the least is 0\.20\)/);
  const red = reach({ ...LOOKS.putty, lit: 0.36 }, 'chroma', 0.15);
  assert.match(brokenSaid(red.stopped[0]), /saturated red/);
  assert.match(brokenSaid(brokenBy({ ...LOOKS.olive, slow: 400 })[0]), /slow time is 400 ms/);
  assert.match(brokenSaid(brokenBy({ ...LOOKS.olive, spring: [1.4, 0, 0, 1] })[0]), /runs back in time/);
});

test('a colour code goes straight to its colour, or as far as every colour on the way passes; a grey keeps the hue there was', () => {
  const near = recolour(LOOKS.olive, 'body', oklchOfHex('#3b4a5a'));
  assert.deepEqual(near.stopped, []);
  assert.equal(hexOf(near.look.body), '#3b4a5a');
  const far = recolour(LOOKS.olive, 'body', oklchOfHex('#ffffff'));
  assert.ok(far.stopped.length && passes(far.look) && far.look.body[0] > 0.425);
  assert.equal(recolour(LOOKS.olive, 'ink', [0.95, 0, 96]).look.ink[2], 96);
});

test('the nearest theme that passes: one that passes is itself; what the hand asked for stays as asked where any theme has it; none found by 20,000 random tries lies nearer', (t) => {
  assert.equal(readable(LOOKS.clay), LOOKS.clay);
  for (const [name, id, want] of [['olive', 'body-l', 0.8], ['putty', 'body-l', 0.7], ['clay', 'ink-l', 0.36], ['olive', 'lit', 0.9], ['graphite', 'body-l', 0.49]]) {
    const { wish, stopped } = reach(LOOKS[name], id, want);
    assert.ok(stopped.length, `${name} ${id}`);
    const got = readable(wish, [id]);
    assert.ok(passes(got), `${name} ${id}`);
    assert.equal(SLIDERS[id].get(got), want, `${name}: ${id} stays at ${want}`);
    assert.equal(refusal(got), '');
  }
  // and there is room to go on: a hue may turn all the way round
  const roomy = readable(reach(LOOKS.olive, 'body-l', 0.46).wish, ['body-l']);
  assert.equal(roomy.body[0], 0.46);
  assert.ok(passes(roomy, ROOM) && reach(roomy, 'body-h', 300).value > 200, `${reach(roomy, 'body-h', 300).value}`);
  // a body between dark and light can hold no text at 4.5 : 1 on its keys and displays: the nearest there is
  const middle = readable(reach(LOOKS.olive, 'body-l', 0.6).wish, ['body-l']);
  assert.ok(passes(middle) && Math.abs(middle.body[0] - 0.6) < 0.15, JSON.stringify(middle));
  const rnd = random(7);
  let worst = 1;
  for (let i = 0; i < 10; i += 1) {
    const wish = { ...LOOKS.olive, light: i % 2, body: [rnd(0.2, 0.96), rnd(0, 0.16), rnd(0, 360)], ink: [rnd(0.05, 1), rnd(0, 0.16), rnd(0, 360)], lit: rnd(0.2, 0.96), 'rest-l': rnd(0.1, 0.96), 'light-c': rnd(0, 0.15) };
    const got = readable(wish);
    assert.ok(passes(got), JSON.stringify(wish));
    const far = distance(got, wish);
    for (let k = 0; k < 2000; k += 1) {
      const tried = { ...wish, light: k % 2, body: [rnd(0.2, 0.96), rnd(0, 0.16), wish.body[2]], ink: [rnd(0.05, 1), rnd(0, 0.16), wish.ink[2]], lit: rnd(0.2, 0.96), 'rest-l': rnd(0.1, 0.96), 'light-c': rnd(0, 0.15) };
      const d = distance(tried, wish);
      if (d < far && passes(tried, ROOM)) worst = Math.min(worst, d / far);
    }
  }
  t.diagnostic(`the nearest random theme lay at ${worst.toFixed(2)} of the way of the one found`);
  assert.ok(worst > 0.95, `${worst}`);
});

test('Undo takes back one move at a time, a drag of one slider as one; the way between two themes ends exactly on the second', () => {
  const steps = new Steps(LOOKS.olive);
  let look = LOOKS.olive;
  const pull = (id, v, at) => {
    const next = reach(look, id, v).look;
    steps.note(look, id, at);
    look = next;
  };
  for (let i = 0; i < 20; i += 1) pull('body-h', 124 + 5 * i, 100 * i); // one drag
  pull('radius', 4, 2100);
  pull('body-h', 10, 2200); // another slider was moved between: a move of its own
  assert.equal(look.body[2], 10);
  assert.equal(steps.undo().body[2], 219);
  const two = steps.undo();
  assert.deepEqual([two.radius, two.body[2]], [12, 219]);
  assert.equal(steps.undo(), LOOKS.olive);
  assert.deepEqual([steps.undo(), steps.any, steps.start], [null, false, LOOKS.olive]);
  assert.equal(mixLooks(LOOKS.olive, look, 1), look);
  const half = mixLooks(LOOKS.olive, LOOKS.graphite, 0.5);
  assert.ok(half.body[0] > 0.425 && half.body[0] < 0.44 && half.radius === 9, JSON.stringify(half));
  assert.equal(farApart(LOOKS.olive, LOOKS.putty), 1);
  assert.ok(farApart(LOOKS.olive, { ...LOOKS.olive, radius: 0 }) === 0 && same(LOOKS.olive, { ...LOOKS.olive }));
  assert.deepEqual([29, 60, 100, 142, 195, 264, 305, 0, 360, 350].map(hueWords), ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink', 'pink', 'pink']);
});

test('the colours of one\'s own: made, renamed, copied, changed and deleted, each kept; a name is never given twice; the one the app kept before is the list\'s first', async () => {
  const seeds = builtInSeeds();
  const store = memoryStore();
  const taken = ['System', 'Olive', 'Putty', 'Graphite', 'Clay'];
  // today's app: one colour of the person's own, with the settings
  const prefs = { theme: 'own', seeds: seeds.clay, seedsName: 'Lagoon' };
  const themes = new Themes(store, taken);
  assert.equal(await themes.open(prefs), true);
  const one = themes.list[0].id;
  assert.deepEqual([prefs, themes.list.map((x) => x.name)], [{ theme: one }, ['Lagoon']]);
  assert.deepEqual(themes.get(one).seeds, seeds.clay);
  assert.equal(themes.add('Lagoon', seeds.clay).id, one, 'the same colour again is the one that is there');
  const { id: two, name } = themes.add('Lagoon', seeds.putty);
  assert.ok(two !== one && name === 'Lagoon 2');
  assert.equal(themes.free('Lagoon 2'), 'Lagoon 3');
  assert.equal(themes.rename(two, ' olive '), 'olive 2', 'a built-in colour keeps its name for itself');
  assert.equal(themes.rename(two, 'olive 2'), 'olive 2');
  assert.equal(themes.rename(two, ''), 'olive 2');
  themes.change(two, seeds.graphite);
  themes.remove(one);
  // the editor begins from the same colour with the same change as once before: what was kept then is not what it changes now
  const kept = themes.add('New', seeds.olive);
  const fresh = themes.add('New', seeds.olive, true);
  assert.deepEqual([fresh.id === kept.id, fresh.name, themes.list.length], [false, 'New 2', 3]);
  themes.remove(fresh.id);
  await themes.kept;
  const again = new Themes(store, taken);
  assert.equal(await again.open({ theme: two }), false);
  assert.deepEqual(again.list, themes.list);
  assert.deepEqual(again.get(two).seeds, seeds.graphite);
  // what a page wears (the desk's, and the guide's in Help): the person's own by its seeds, a built-in one by its name, one that is gone as the system's
  assert.deepEqual([two, 'clay', '', one].map((name) => again.look(name)), [{ seeds: seeds.graphite, theme: '' }, { seeds: null, theme: 'clay' }, { seeds: null, theme: '' }, { seeds: null, theme: '' }]);
  // what is not a colour is left out, and no more are kept than there is room for
  await store.put('settings', THEMES_KEY, [{ id: 'own:1', name: 'Broken', seeds: { '--seed-body': 'red' } }, null, ...again.list]);
  const third = new Themes(store, taken);
  await third.open({ theme: '' });
  assert.deepEqual(third.list, themes.list);
  while (third.room) third.add('Many', { ...seeds.olive, '--seed-radius': `${third.list.length % 24}px` });
  assert.deepEqual([third.list.length, third.add('One more', seeds.clay)], [MOST_THEMES, null]);
  assert.equal(new Set(third.list.map((x) => x.name)).size, MOST_THEMES);
});

test('the app open twice: what one page makes, renames, changes or deletes takes nothing of the other\'s away, and each shows it', async () => {
  const seeds = builtInSeeds();
  const store = memoryStore();
  /** A channel between pages of this test's own. */
  const ends = [new EventTarget(), new EventTarget()];
  const end = (i) => ({ addEventListener: (type, fn) => ends[i].addEventListener(type, fn), postMessage: () => queueMicrotask(() => ends[1 - i].dispatchEvent(new Event('message'))) });
  const [a, b] = [0, 1].map((i) => new Themes(store, [], /** @type {any} */ (end(i))));
  await Promise.all([a.open({ theme: '' }), b.open({ theme: '' })]);
  const names = async () => {
    await Promise.all([a.kept, b.kept]);
    await new Promise((go) => setTimeout(go, 5));
    const kept = (await store.get('settings', THEMES_KEY)).map((x) => x.name);
    assert.deepEqual([a, b].map((x) => x.list.map((y) => y.name)), [kept, kept], 'both pages show what is kept');
    return kept.join();
  };
  // both at once, neither yet told of the other's: each colour is there, under an id and a name of its own
  const lagoon = a.add('Lagoon', seeds.clay);
  const rust = b.add('Lagoon', seeds.putty);
  assert.equal(await names(), 'Lagoon,Lagoon 2');
  assert.ok(lagoon.id !== rust.id);
  assert.deepEqual([a, b].map((x) => x.get(rust.id)?.seeds), [seeds.putty, seeds.putty]);
  let told = 0;
  b.addEventListener('beside', () => (told += 1));
  a.change(lagoon.id, seeds.graphite);
  b.rename(rust.id, 'Rust');
  assert.equal(await names(), 'Lagoon,Rust');
  assert.deepEqual(b.get(lagoon.id).seeds, seeds.graphite);
  a.remove(rust.id);
  b.add('Third', seeds.olive);
  assert.equal(await names(), 'Lagoon,Third');
  assert.ok(told > 0 && b.look(rust.id).seeds === null, 'whoever wears it is told that it is gone');
  // a store that cannot be read says nothing of what is kept
  const deaf = new Themes(/** @type {any} */ ({ get: async () => undefined, read: async () => ({ ok: false }), update: async () => ({ ok: false }) }), [], /** @type {any} */ (end(0)));
  await deaf.open({ theme: '' });
  deaf.add('For this visit', seeds.clay);
  ends[0].dispatchEvent(new Event('message'));
  await new Promise((go) => setTimeout(go, 5));
  assert.deepEqual(deaf.list.map((x) => x.name), ['For this visit']);
});
