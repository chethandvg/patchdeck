// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Library without a page: its rules (src/library.js: keys on the circle of fifths, which keys go together, which
// tracks fit one that plays, the search, the order) and its model (src/tracks.js) with a stand-in for what keeps the
// copies: kept, freed, lost, held, the crates, and what is done as the list opens. Also the device module's part for
// it: the settings table's columns, what the browser says of its storage, the lock screen's keys.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEMPO_RANGE } from '@chethandvg/design-system/units.js';
import { LIBRARY_KEY, TABLE, capabilities, isVideo, keepLibrary, keptLibrary, lockScreen, storageState } from '../../src/device.js';
import { LENGTH_SLACK, SORTS, fitOf, keysFit, matches, order, query, wheelOf } from '../../src/library.js';
import { FOLDERS, MIB, isFull, roomLeft } from '../../src/room.js';
import { Store } from '../../src/store.js';
import { Tracks } from '../../src/tracks.js';
import { memoryStore } from './memory-store.mjs';

/** The 24 keys as track-analysis names them, in the order of the circle of fifths: each major key, and under it its relative minor. */
const MAJOR = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const MINOR = ['Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm'];
/**
 * Which keys go with each key, written out by hand: a fifth up, a fifth down, and the relative key. (C: G, F and A minor.)
 * @type {Record<string, [string, string, string]>}
 */
const GOES_WITH = {
  'C': ['G', 'F', 'Am'], 'G': ['D', 'C', 'Em'], 'D': ['A', 'G', 'Bm'], 'A': ['E', 'D', 'F#m'], 'E': ['B', 'A', 'C#m'], 'B': ['F#', 'E', 'G#m'],
  'F#': ['Db', 'B', 'Ebm'], 'Db': ['Ab', 'F#', 'Bbm'], 'Ab': ['Eb', 'Db', 'Fm'], 'Eb': ['Bb', 'Ab', 'Cm'], 'Bb': ['F', 'Eb', 'Gm'], 'F': ['C', 'Bb', 'Dm'],
  'Am': ['Em', 'Dm', 'C'], 'Em': ['Bm', 'Am', 'G'], 'Bm': ['F#m', 'Em', 'D'], 'F#m': ['C#m', 'Bm', 'A'], 'C#m': ['G#m', 'F#m', 'E'], 'G#m': ['Ebm', 'C#m', 'B'],
  'Ebm': ['Bbm', 'G#m', 'F#'], 'Bbm': ['Fm', 'Ebm', 'Db'], 'Fm': ['Cm', 'Bbm', 'Ab'], 'Cm': ['Gm', 'Fm', 'Eb'], 'Gm': ['Dm', 'Cm', 'Bb'], 'Dm': ['Am', 'Gm', 'F'],
};

test('the circle of fifths: each of the 24 keys has its place, a minor key that of its relative major, in any spelling', () => {
  MAJOR.forEach((key, at) => assert.deepEqual(wheelOf(key), { at, minor: false }, key));
  MINOR.forEach((key, at) => assert.deepEqual(wheelOf(key), { at, minor: true }, key));
  for (const [one, other] of [['C#', 'Db'], ['Gb', 'F#'], ['D#', 'Eb'], ['G#', 'Ab'], ['A#', 'Bb'], ['Cb', 'B'], ['D#m', 'Ebm'], ['A#m', 'Bbm'], ['Abm', 'G#m'], ['Dbm', 'C#m'], ['Gbm', 'F#m']]) {
    assert.deepEqual(wheelOf(one), wheelOf(other), `${one} is ${other}`);
  }
  for (const none of ['', undefined, null, 'H', 'c', 'Cmaj', 'Am7', '8A']) assert.equal(wheelOf(none), null, String(none));
});

test('which keys go together: all 24 by 24 pairs against the list written by hand', () => {
  const keys = [...MAJOR, ...MINOR];
  let fits = 0;
  for (const b of keys) {
    const [up, down, relative] = GOES_WITH[b];
    for (const a of keys) {
      const want = a === b ? 'same' : a === up ? 'up' : a === down ? 'down' : a === relative ? 'relative' : null;
      assert.equal(keysFit(a, b), want, `${a} against ${b}`);
      fits += want ? 1 : 0;
    }
  }
  assert.equal(fits, 24 * 4); // each key goes with itself and three others
  assert.equal(keysFit('Gbm', 'A'), 'relative'); // another spelling of F#m
  assert.equal(keysFit('', 'C'), null);
  assert.equal(keysFit('C', undefined), null);
});

test('a track fits the playing one by tempo within the Tempo fader\'s reach, also at half and double, and by key', () => {
  const near = 0.001;
  const at = (rate) => fitOf({ bpm: 100 }, { bpm: 100 * rate });
  // the edges of the reach: just inside fits, just outside does not
  assert.equal(at(1 + TEMPO_RANGE - near)?.times, 1);
  assert.equal(at(1 - TEMPO_RANGE + near)?.times, 1);
  assert.equal(at(1 + TEMPO_RANGE + near), null);
  assert.equal(at(1 - TEMPO_RANGE - near), null);
  assert.ok(Math.abs(at(1.05).rate - 1.05) < 1e-12);
  // the playing track at half the tempo: the track fits it with two of the other's beats to one of its own, and the other way round
  assert.deepEqual([at(0.5 * (1 + TEMPO_RANGE - near)).times, at(0.5 * (1 + TEMPO_RANGE + near))], [2, null]);
  assert.deepEqual([at(2 * (1 - TEMPO_RANGE + near)).times, at(2 * (1 - TEMPO_RANGE - near))], [0.5, null]);
  assert.ok(Math.abs(at(0.5 * 1.03).rate - 1.03) < 1e-12 && Math.abs(at(2 * 0.97).rate - 0.97) < 1e-12);
  // no tempo on either side: no fit
  assert.equal(fitOf({ bpm: null }, { bpm: 120 }), null);
  assert.equal(fitOf({ bpm: 120 }, {}), null);
  // the keys: together, apart, unknown (which rules nothing out), and uncertain
  const playing = { bpm: 120, key: 'Am', keySure: true };
  assert.deepEqual(fitOf({ bpm: 120, key: 'Em', keySure: true }, playing), { rate: 1, times: 1, key: 'up', sure: true });
  assert.equal(fitOf({ bpm: 120, key: 'C', keySure: false }, playing).key, 'relative');
  assert.equal(fitOf({ bpm: 120, key: 'C', keySure: false }, playing).sure, false);
  assert.equal(fitOf({ bpm: 120, key: 'Am', keySure: true }, { ...playing, keySure: false }).sure, false);
  assert.equal(fitOf({ bpm: 120, key: 'Bm', keySure: true }, playing), null);
  assert.deepEqual(fitOf({ bpm: 120, key: '' }, playing), { rate: 1, times: 1, key: 'unknown', sure: true });
  assert.equal(fitOf({ bpm: 120, key: 'Bm' }, { bpm: 120 }).key, 'unknown');
});

/** A made-up library: every n-th track has no tempo, no key or no length, as tracks not analysed yet have. */
const library = (n) =>
  Array.from({ length: n }, (_, i) => {
    const keys = [...MAJOR, ...MINOR];
    const j = (i * 7919) % n; // scattered, the same every run
    return { id: `id${i}`, name: `Track ${String(j).padStart(3, '0')} ${['Élan', 'alpha', 'Zebra', 'mañana'][i % 4]}`, size: 1000 + i, type: 'audio/wav', added: i, seconds: i % 11 === 0 ? null : 120 + (j % 300), bpm: i % 13 === 0 ? undefined : i % 17 === 0 ? null : 80 + (j % 100) + 0.5, key: i % 19 === 0 ? '' : keys[j % 24] };
  });

test('the order of the list: by each fact both ways, tracks alike in the order they came, a track without the fact last either way', () => {
  const list = library(60);
  const value = { added: (e) => e.added, tempo: (e) => e.bpm || null, length: (e) => e.seconds, key: (e) => (wheelOf(e.key) ? wheelOf(e.key).at * 2 + (wheelOf(e.key).minor ? 0 : 1) : null) };
  for (const by of ['added', 'tempo', 'length', 'key']) {
    for (const dir of [1, -1]) {
      const out = order(list, by, dir);
      assert.equal(out.length, list.length);
      const first = out.findIndex((e) => value[by](e) == null);
      const withValue = first < 0 ? out : out.slice(0, first);
      assert.ok(out.slice(withValue.length).every((e) => value[by](e) == null), `${by} ${dir}: those without it stand last`);
      assert.deepEqual(out.slice(withValue.length).map((e) => e.added), out.slice(withValue.length).map((e) => e.added).sort((a, b) => a - b), `${by} ${dir}: and in the order they came`);
      withValue.forEach((e, i) => {
        if (!i) return;
        const [a, b] = [value[by](withValue[i - 1]), value[by](e)];
        assert.ok(dir * (b - a) >= 0, `${by} ${dir}: in order`);
        if (a === b) assert.ok(withValue[i - 1].added < e.added, `${by} ${dir}: tracks alike keep their order`);
      });
    }
  }
  // names: numbers by their value, capitals and accents alike
  const names = order([{ name: 'b10' }, { name: 'B2' }, { name: 'élan' }, { name: 'Elan 2' }, { name: 'a' }].map((e, i) => ({ ...e, added: i })), 'name').map((e) => e.name);
  assert.deepEqual(names, ['a', 'B2', 'b10', 'élan', 'Elan 2']);
  assert.deepEqual(order([{ name: 'x', added: 0 }, { name: 'y', added: 1 }], 'added', -1).map((e) => e.name), ['y', 'x']);
  // key order: the circle of fifths, the minor key of a place before its major
  assert.deepEqual(order(['G', 'Am', 'F', 'C', 'Em', ''].map((key, i) => ({ key, added: i })), 'key').map((e) => e.key), ['Am', 'C', 'Em', 'G', 'F', '']);
  assert.deepEqual([...SORTS], ['added', 'name', 'tempo', 'key', 'length']);
});

test('500 tracks are put in order in 5 ms or less, each order, on average over 20 runs', () => {
  const list = library(500);
  const worst = {};
  for (const by of SORTS) {
    for (const dir of [1, -1]) {
      order(list, by, dir); // once before the clock: the engine has seen the code
      const t0 = performance.now();
      for (let i = 0; i < 20; i += 1) order(list, by, dir);
      worst[`${by} ${dir}`] = (performance.now() - t0) / 20;
    }
  }
  const most = Math.max(...Object.values(worst));
  console.log(`     500 tracks in order: at most ${most.toFixed(2)} ms on average (${Object.entries(worst).map(([k, v]) => `${k}: ${v.toFixed(2)}`).join(', ')})`);
  assert.ok(most <= 5, JSON.stringify(worst));
  // and a search over them, a keystroke's work
  const t0 = performance.now();
  for (let i = 0; i < 20; i += 1) list.filter((e) => matches(e, query('elan 12')));
  const search = (performance.now() - t0) / 20;
  console.log(`     a search over 500 tracks: ${search.toFixed(2)} ms on average`);
  assert.ok(search <= 5, String(search));
});

test('a search: words in the name whatever the capitals and accents, a tempo, a range of tempos, a key in any spelling, a length', () => {
  const track = { name: 'Señor Élan (Club Mix).flac', bpm: 127.6, key: 'F#m', seconds: 212 };
  const found = (text, entry = track) => matches(entry, query(text));
  assert.deepEqual(query('  F#m  128 120-126 3:30 mix ').map((w) => w.text), ['f#m', '128', '120-126', '3:30', 'mix']);
  assert.deepEqual(query('128')[0].tempo, [127.5, 128.5]);
  assert.deepEqual(query('127.6')[0].tempo.map((v) => +v.toFixed(2)), [127.55, 127.65]);
  assert.deepEqual(query('126-120')[0].tempo, [120, 126]);
  assert.equal(query('3:30')[0].seconds, 210);
  assert.deepEqual(query('gbm')[0].key, wheelOf('F#m'));
  assert.equal(found(''), true); // no word finds every track
  assert.ok(found('senor') && found('ELAN') && found('club mix') && found('élan señor'));
  assert.equal(found('senor house'), false); // every word must be found
  assert.ok(found('128') && found('127.6') && found('120-130') && !found('129') && !found('100-120'));
  assert.ok(found('F#m') && found('gbm') && !found('F#') && !found('Am'));
  assert.ok(found(`3:${32 + LENGTH_SLACK}`) && found('3:30') && !found(`3:${33 + LENGTH_SLACK}`) && !found('2:00'));
  assert.ok(found('f#m 128 3:30 club')); // each word by what it can mean
  // a number or a key's name that stands in the track's name is found there too
  assert.ok(found('1999', { name: 'Party 1999', bpm: 100 }) && found('am', { name: 'Dreams' }));
  // a track without the fact is not found by it
  assert.ok(!found('128', { name: 'x' }) && !found('3:30', { name: 'x', seconds: null }) && !found('Am', { name: 'x', key: '' }));
});

// --- the model with kept copies ---------------------------------------------------------------------------------

const file = (name, bytes, type = 'audio/wav') => new File([bytes], name, { type });
const noise = (n, seed) => Uint8Array.from({ length: n }, (_, i) => Math.imul(i + 1, 2654435761 ^ Math.imul(seed, 40503)) >>> 24);
/**
 * What keeps the copies, in memory (reader.js, Keeper): `files` are the copies, `log` what it was asked, `room` the bytes
 * left for the site, and `wait` a promise each keep waits for first (a copy that takes its time).
 */
function standInKeeper(files = new Map()) {
  const k = {
    files,
    log: { kept: [], dropped: [], held: [], read: [] },
    room: Infinity,
    wait: Promise.resolve(),
    keep: async (f, name, { margin, onShare }) => {
      await k.wait;
      if (k.room - f.size < margin) throw Object.assign(new Error('not enough room for the copy'), { full: true });
      onShare?.(0.5);
      files.set(name, new File([f], name));
      k.room -= f.size;
      onShare?.(1);
      k.log.kept.push(name);
      return f.size;
    },
    drop: async (names) => {
      k.log.dropped.push([...names].sort());
      for (const n of names) files.delete(n);
    },
    names: async () => [...files].map(([name, f]) => [name, f.size]),
    file: async (name) => (k.log.read.push(name), files.get(name) ?? null),
    hold: (on) => k.log.held.push(on),
  };
  return k;
}
/** Waits until the model writes no copy and none waits: each copy ends with a "kept" change. */
const settled = async (t) => {
  for (let quiet = 0; quiet < 3; quiet = t.copying.size ? 0 : quiet + 1) await new Promise((r) => setTimeout(r, 0));
};
const idOf = (t, name) => [...t.list.values()].find((e) => e.name === name)?.id;
const visit = async (store, keeper, limits = {}, keepNew = true) => {
  const t = new Tracks({ store: /** @type {any} */ (store), keeper, limits });
  t.keepNew = keepNew;
  await t.open();
  return t;
};

test('a file the person adds gets a kept copy, and plays from it on a later visit with no question; a video, a folder\'s track and a file too large get none by themselves', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper, { most: 5000 });
  const shares = [];
  one.addEventListener('change', (e) => e.detail.what === 'keeping' && shares.push(e.detail.share));
  const [song, clip, large, other] = [file('song.wav', noise(3000, 1)), file('clip.mp4', noise(3000, 2), 'video/mp4'), file('large.wav', noise(6000, 3)), file('other.wav', noise(2000, 4))];
  await one.add([song, clip, large]);
  await one.add([other], { folder: 'f1', paths: ['other.wav'] }); // read from a kept folder
  await settled(one);
  const id = idOf(one, 'song.wav');
  assert.deepEqual(keeper.log.kept, [id]);
  assert.equal(one.list.get(id).stored, 3000);
  assert.deepEqual([one.list.get(idOf(one, 'clip.mp4')).stored, one.list.get(idOf(one, 'large.wav')).stored, one.list.get(idOf(one, 'other.wav')).stored], [undefined, undefined, undefined]);
  assert.deepEqual(shares, [0, 0.5, 1]);
  assert.deepEqual(await one.room(), { count: 1, used: 3000, left: Infinity, lasting: 'absent' });
  // on purpose, a video is kept too; a track that has its copy is not copied again
  assert.deepEqual(await one.keep([idOf(one, 'clip.mp4'), id]), { asked: 1, nofile: 0 });
  await settled(one);
  assert.deepEqual(keeper.log.kept, [id, idOf(one, 'clip.mp4')]);
  // the next visit: no file at hand, the copy is the track's file, under its own name and type, and nothing is asked
  const two = await visit(store, keeper);
  assert.equal(two.status(id), 'stored');
  assert.equal(two.status(idOf(two, 'large.wav')), 'missing');
  const read = await two.file(id, false);
  assert.deepEqual([read.name, read.type, read.size], ['song.wav', 'audio/wav', 3000]);
  assert.deepEqual(new Uint8Array(await read.arrayBuffer()), noise(3000, 1));
  assert.equal(two.status(id), 'ready');
  assert.equal(keeper.log.dropped.length, 0); // nothing was deleted as the list opened
  // with the Keep switch off nothing is copied by itself
  const off = await visit(memoryStore(), keeper, {}, false);
  await off.add([file('later.wav', noise(1000, 9))]);
  await settled(off);
  assert.equal(off.list.get(idOf(off, 'later.wav')).stored, undefined);
});

test('a kept copy comes before a kept handle: the browser is never asked', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  let asked = 0;
  const song = file('song.wav', noise(2500, 5));
  const handle = { queryPermission: async () => (asked += 1, 'prompt'), requestPermission: async () => (asked += 1, 'granted'), getFile: async () => song };
  const one = await visit(store, keeper);
  await one.add([song], { handles: [handle] });
  await settled(one);
  const two = await visit(store, keeper);
  const id = idOf(two, 'song.wav');
  assert.ok(two.list.get(id).handle && two.list.get(id).stored === 2500);
  assert.equal((await two.file(id, true)).size, 2500);
  assert.equal(asked, 0);
});

test('remove and Remove all free exactly the copies of what they take off the list; freeing a copy leaves its track', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const t = await visit(store, keeper);
  await t.add(['a', 'b', 'c', 'd'].map((n, i) => file(`${n}.wav`, noise(1000 + i, 30 + i))));
  await settled(t);
  const ids = ['a', 'b', 'c', 'd'].map((n) => idOf(t, `${n}.wav`));
  assert.deepEqual([...keeper.files.keys()].sort(), [...ids].sort());
  assert.equal(await t.remove([ids[0], ids[2]]), 2); // the copies freed
  assert.deepEqual(keeper.log.dropped, [[ids[0], ids[2]].sort()]);
  assert.deepEqual([...keeper.files.keys()].sort(), [ids[1], ids[3]].sort());
  // free: the copy goes, the track stays; its file of this visit is still there, on a later visit it is asked for
  assert.equal(await t.free([ids[1]]), 1);
  assert.ok(t.list.has(ids[1]) && t.list.get(ids[1]).stored === undefined && t.status(ids[1]) === 'ready');
  assert.deepEqual(keeper.log.dropped.at(-1), [ids[1]]);
  const later = await visit(store, keeper);
  assert.deepEqual([later.status(ids[1]), later.status(ids[3])], ['missing', 'stored']);
  // a track that played from its copy loses that file when the copy is freed
  await later.file(ids[3], false);
  assert.equal(later.status(ids[3]), 'ready');
  await later.free([ids[3]]);
  assert.equal(later.status(ids[3]), 'missing');
  assert.equal(await later.file(ids[3], false), null);
  // Remove all frees what is left
  const again = await visit(store, keeper);
  await again.add([file('e.wav', noise(900, 40))]);
  await settled(again);
  const e = idOf(again, 'e.wav');
  assert.equal(await again.clear(), 1);
  assert.deepEqual(keeper.log.dropped.at(-1), [e]);
  assert.equal(keeper.files.size, 0);
  assert.equal(again.list.size, 0);
});

test('as the list opens: a copy no track has, and one cut short, are deleted; a whole copy its track did not know of is taken; a copy the browser deleted is said once, and its track stays', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper);
  await one.add(['kept', 'gone', 'cut', 'whole'].map((n, i) => file(`${n}.wav`, noise(2000 + i, 50 + i))));
  await settled(one);
  const id = (n) => idOf(one, `${n}.wav`);
  // between the visits: the browser deletes one copy; one is cut short; one track forgets its whole copy; a stray file appears
  keeper.files.delete(id('gone'));
  keeper.files.set(id('cut'), new File([noise(700, 1)], id('cut')));
  await store.put('tracks', id('whole'), { ...one.list.get(id('whole')), stored: undefined });
  keeper.files.set('stray', new File([noise(10, 1)], 'stray'));
  keeper.log.dropped.length = 0;
  const two = new Tracks({ store: /** @type {any} */ (store), keeper });
  const said = [];
  two.addEventListener('change', (e) => e.detail.what === 'lost' && said.push(e.detail.n));
  await two.open();
  assert.deepEqual(keeper.log.dropped, [[id('cut'), 'stray'].sort()]);
  assert.deepEqual([...keeper.files.keys()].sort(), [id('kept'), id('whole')].sort());
  assert.deepEqual(['kept', 'gone', 'cut', 'whole'].map((n) => two.list.get(id(n)).stored), [2000, undefined, undefined, 2003]);
  assert.deepEqual(said, [2]); // said once, for both
  assert.equal(two.lost, 2);
  assert.equal(two.list.size, 4); // every track is still on the list
  assert.equal(two.status(id('gone')), 'missing');
  // what is kept says the same on the visit after: nothing more is lost
  const three = new Tracks({ store: /** @type {any} */ (store), keeper });
  three.addEventListener('change', (e) => e.detail.what === 'lost' && said.push(e.detail.n));
  await three.open();
  assert.deepEqual(said, [2]);
  // a copy deleted while the page is open is found when the track is read: it falls back, and says so
  keeper.files.delete(id('kept'));
  assert.equal(await three.file(id('kept'), false), null);
  assert.deepEqual([said, three.list.get(id('kept')).stored, three.status(id('kept'))], [[2, 1], undefined, 'missing']);
  // a window with no private files (the copies cannot be listed): nothing is changed
  const blind = new Tracks({ store: /** @type {any} */ (store), keeper: { ...keeper, names: async () => Promise.reject(new Error('SecurityError')) } });
  await blind.open();
  assert.equal(blind.list.get(id('whole')).stored, 2003);
});

test('when the room runs out a copy is not kept, the track stays and still reads from its own file; no copy starts while a take is recorded', async () => {
  const keeper = standInKeeper();
  keeper.room = 5000;
  const t = await visit(memoryStore(), keeper, { margin: 2000 });
  const kinds = [];
  t.addEventListener('change', (e) => e.detail.what === 'kept' && e.detail.id && kinds.push(t.unkept.get(e.detail.id) ?? 'kept'));
  await t.add([file('fits.wav', noise(2500, 60)), file('toomuch.wav', noise(1500, 61))]); // 5000 - 2500 leaves 2500; 2500 - 1500 < 2000
  await settled(t);
  assert.deepEqual(kinds, ['kept', 'full']);
  const id = idOf(t, 'toomuch.wav');
  assert.deepEqual([t.list.get(id).stored, t.unkept.get(id), t.status(id)], [undefined, 'full', 'ready']);
  assert.equal((await t.file(id, false)).size, 1500);
  assert.equal(keeper.files.size, 1);
  assert.equal((await t.room()).count, 1);
  // a copy that cannot be written for another reason says so, not that the room ran out
  const broken = await visit(memoryStore(), { ...standInKeeper(), keep: async () => Promise.reject(new Error('the disk said no')) });
  const warn = console.warn;
  console.warn = () => {};
  await broken.add([file('x.wav', noise(500, 62))]);
  await settled(broken);
  console.warn = warn;
  assert.equal(broken.unkept.get(idOf(broken, 'x.wav')), 'error');
  // held: nothing is copied until the hold ends, and the keeper is told both times
  const held = standInKeeper();
  const h = await visit(memoryStore(), held);
  h.held = true;
  await h.add([file('wait.wav', noise(800, 63))]);
  await settled(h);
  assert.deepEqual([held.log.kept.length, held.log.held], [0, [true]]);
  h.held = false;
  await settled(h);
  assert.deepEqual([held.log.kept.length, held.log.held, h.list.get(idOf(h, 'wait.wav')).stored], [1, [true, false], 800]);
});

test('a track removed while its copy is written leaves no copy behind', async () => {
  const keeper = standInKeeper();
  let go;
  keeper.wait = new Promise((r) => (go = r));
  const t = await visit(memoryStore(), keeper);
  await t.add([file('quick.wav', noise(1200, 70))]);
  const id = idOf(t, 'quick.wav');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(t.copying.has(id), true);
  await t.remove([id]);
  go();
  await settled(t);
  assert.deepEqual([keeper.files.size, t.list.size, t.copying.size], [0, 0, 0]);
});

test('a copy freed while it is written is deleted once it is whole, and is not taken back as the list next opens; asked for again meanwhile, it is kept', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  let go;
  keeper.wait = new Promise((r) => (go = r));
  const t = await visit(store, keeper);
  await t.add([file('slow.wav', noise(1500, 80))]);
  const id = idOf(t, 'slow.wav');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(t.copying.has(id), true);
  assert.equal(await t.free([id]), 1); // the panel says a copy was freed, not that there was none
  go();
  await settled(t);
  assert.deepEqual([t.list.get(id).stored, keeper.files.has(id), t.status(id)], [undefined, false, 'ready']);
  // as if the page had closed after the copy was whole and before it was deleted: it is not taken back
  keeper.files.set(id, new File([noise(1500, 80)], id));
  const later = await visit(store, keeper);
  assert.deepEqual([later.list.get(id).stored, keeper.files.has(id)], [undefined, false]);
  // freed while written, then asked for again before it is whole: it is kept, and stays kept
  keeper.wait = new Promise((r) => (go = r));
  await t.keep([id]);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(t.copying.has(id), true);
  await t.free([id]);
  await t.keep([id]);
  go();
  await settled(t);
  assert.deepEqual([t.list.get(id).stored, t.list.get(id).freed, keeper.files.has(id)], [1500, undefined, true]);
  const again = await visit(store, keeper);
  assert.deepEqual([again.list.get(id).stored, again.status(id), keeper.files.has(id)], [1500, 'stored', true]);
});

test('switching Keep off takes the copies waiting by themselves out of the line; those asked for on purpose stay', async () => {
  const keeper = standInKeeper();
  let go;
  keeper.wait = new Promise((r) => (go = r));
  const t = await visit(memoryStore(), keeper, {}, false);
  await t.add([file('chosen.wav', noise(900, 85))]);
  t.keepNew = true;
  await t.add(['a', 'b', 'c'].map((n, i) => file(`${n}.wav`, noise(1000 + i, 86 + i))));
  const chosen = idOf(t, 'chosen.wav');
  assert.deepEqual(await t.keep([chosen]), { asked: 1, nofile: 0 });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(t.copying.has(idOf(t, 'a.wav')), true);
  t.keepNew = false; // the copy being written ends; b and c leave the line, the chosen one stays
  go();
  await settled(t);
  assert.deepEqual(keeper.log.kept, [idOf(t, 'a.wav'), chosen]);
  assert.deepEqual(['a', 'b', 'c', 'chosen'].map((n) => t.list.get(idOf(t, `${n}.wav`)).stored), [1000, undefined, undefined, 900]);
});

test('a copy freed or removed while the page still reads it is deleted once it does not, or as the list next opens if the page closes first', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper);
  await one.add(['p', 'q', 's'].map((n, i) => file(`${n}.wav`, noise(1200 + i, 95 + i))));
  await settled(one);
  const [p, q, s] = ['p', 'q', 's'].map((n) => idOf(one, `${n}.wav`));
  // a later visit: the tracks play from their copies; a deck waits for the waveform of p and q (main.js, inUse)
  const two = await visit(store, keeper);
  const reading = new Set([p, q]);
  two.inUse = (id) => reading.has(id);
  for (const id of [p, q, s]) assert.ok(await two.file(id, false));
  assert.equal(await two.remove([p]), 1);
  assert.equal(await two.free([q, s]), 2);
  assert.deepEqual(keeper.log.dropped, [[s]]); // only the copy the page reads no more
  await two.release();
  assert.deepEqual([keeper.log.dropped.length, keeper.files.has(p), keeper.files.has(q)], [1, true, true]);
  reading.delete(p);
  await two.release();
  assert.deepEqual([keeper.log.dropped.at(-1), keeper.files.has(p)], [[p], false]);
  // the page closes while it still reads q: as the list next opens its copy is deleted, not taken back
  const three = await visit(store, keeper);
  assert.deepEqual([keeper.files.has(q), three.list.get(q).stored, three.status(q)], [false, undefined, 'missing']);
  // added again with Keep on, it is kept again, and stays kept
  await three.add([file('q.wav', noise(1201, 96))]);
  await settled(three);
  assert.deepEqual([three.list.get(q).stored, three.list.get(q).freed], [1201, undefined]);
  assert.equal((await visit(store, keeper)).status(q), 'stored');
});

test('two pages open: a track removed, or its copy freed, in one is not said to be deleted by the browser in the other, and does not come back', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper);
  await one.add(['r', 'f', 'g'].map((n, i) => file(`${n}.wav`, noise(1100 + i, 90 + i))));
  await settled(one);
  const [r, f, g] = ['r', 'f', 'g'].map((n) => idOf(one, `${n}.wav`));
  const two = await visit(store, keeper);
  const said = [];
  two.addEventListener('change', (e) => e.detail.what === 'lost' && said.push(e.detail.n));
  await one.remove([r]);
  await one.free([f]);
  assert.equal(await two.file(r, false), null);
  assert.equal(await two.file(f, false), null);
  assert.deepEqual([said, two.lost, two.list.has(r), await store.get('tracks', r), two.list.get(f).stored, two.status(f)], [[], 0, false, undefined, undefined, 'missing']);
  // a copy the browser deleted is still said so, once
  keeper.files.delete(g);
  assert.equal(await two.file(g, false), null);
  assert.deepEqual([said, two.list.get(g).stored], [[1], undefined]);
});

test('two pages open: a fact one page learns is written onto the track as kept now, so a track the other removed does not come back and a copy it freed is not blamed on the browser; a kept copy it freed is not read again', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper);
  await one.add(['r', 'f', 'k'].map((n, i) => file(`${n}.wav`, noise(1300 + i, 90 + i))));
  await settled(one);
  const [r, f, k] = ['r', 'f', 'k'].map((n) => idOf(one, `${n}.wav`));
  const two = await visit(store, keeper);
  assert.ok(await two.file(k, false), 'the kept copy as this page\'s file');
  const said = [];
  two.addEventListener('change', (e) => said.push(e.detail.what));
  await one.remove([r, k]);
  await one.free([f]);
  // the other page learns a track's length (a deck decoded it) or its analysis after that
  await two.note(r, { seconds: 12 });
  await two.setSeconds(f, 13);
  assert.deepEqual([await store.get('tracks', r), two.list.has(r)], [undefined, false]);
  assert.deepEqual([(await store.get('tracks', f)).stored, (await store.get('tracks', f)).seconds, two.list.get(f).stored], [undefined, 13, undefined]);
  // the copy-file this page held is read again: its track was removed in the other page
  assert.equal(await two.file(k, false), null);
  assert.equal(two.list.has(k), false);
  assert.deepEqual(said.filter((w) => w === 'remove').length, 2);
  // the next visit: the removed track stays removed, the freed one is no copy lost to the browser
  const three = await visit(store, keeper);
  assert.deepEqual([three.list.has(r), three.list.has(k), three.status(f), three.lost], [false, false, 'missing', 0]);
});

test('a fact learnt while the page writes or frees a track\'s copy keeps what the page did meanwhile, and a track it removed meanwhile is not written back', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  let let_go = () => {};
  keeper.wait = new Promise((r) => (let_go = r));
  const t = await visit(store, keeper);
  await t.add(['w', 'g', 'x'].map((n, i) => file(`${n}.wav`, noise(900 + i, 130 + i))));
  const [w, g, x] = ['w', 'g', 'x'].map((n) => idOf(t, `${n}.wav`));
  // the store answers what it holds as it is asked, a moment later (as IndexedDB does): the copy is written meanwhile
  const { get, read } = store;
  let held = Promise.resolve();
  store.read = (s, k) => { const v = read(s, k); return held.then(() => v); };
  let open = () => {};
  held = new Promise((r) => (open = r));
  const noted = t.setSeconds(w, 21);
  let_go();
  await settled(t);
  assert.equal(t.list.get(w).stored, 900, 'the copy is written while the length is noted');
  open();
  await noted;
  assert.deepEqual([t.list.get(w).stored, t.list.get(w).seconds, (await get('tracks', w)).stored, (await get('tracks', w)).seconds], [900, 21, 900, 21]);
  // freed while a fact is noted: it stays freed; removed while a fact is noted: it stays removed
  held = new Promise((r) => (open = r));
  const freeing = t.setSeconds(g, 22);
  await t.free([g]);
  const removing = t.note(x, { seconds: 23 });
  await t.remove([x]);
  open();
  await Promise.all([freeing, removing]);
  assert.deepEqual([t.list.get(g).stored, t.list.get(g).freed, t.list.get(g).seconds, (await get('tracks', g)).stored], [undefined, true, 22, undefined]);
  assert.deepEqual([t.list.has(x), await get('tracks', x)], [false, undefined]);
  store.read = read;
  const later = await visit(store, keeper);
  assert.deepEqual([later.status(w), later.list.get(g)?.freed, later.list.has(x), later.lost], ['stored', true, false, 0]);
});

test('a read of the store that fails says nothing of the track: it stays on the list, with the new fact and its copy; one that says it is gone takes it off', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const t = await visit(store, keeper);
  await t.add(['a', 'b'].map((n, i) => file(`${n}.wav`, noise(950 + i, 140 + i))));
  await settled(t);
  const [a, b] = ['a', 'b'].map((n) => idOf(t, `${n}.wav`));
  const { read } = store;
  const what = [];
  t.addEventListener('change', (e) => what.push(e.detail.what));
  store.read = async () => ({ ok: false });
  await t.note(a, { seconds: 31 });
  assert.deepEqual([t.list.get(a)?.seconds, t.list.get(a)?.stored, what], [31, 950, ['facts']], 'the read failed: the track stays');
  store.read = read;
  assert.equal((await store.get('tracks', a)).seconds, 31, 'and the fact is kept');
  await store.remove('tracks', [b]); // another page of the app removed it
  await t.note(b, { seconds: 32 });
  assert.deepEqual([t.list.has(b), t.list.has(a), what.at(-1)], [false, true, 'remove']);
});

test('the Store tells a read that failed from a key that holds nothing (a stand-in database: one that answers, one whose reads fail, one that throws, none)', async () => {
  /** A database whose one transaction ends as `ends` says. */
  const factory = (ends) => ({
    open: () => {
      const db = {
        transaction: () => {
          if (ends === 'throws') throw new Error('closing');
          const tx = { objectStore: () => ({ get: (key) => ({ result: key === 'there' ? 7 : undefined }) }) };
          queueMicrotask(() => (ends === 'done' ? tx.oncomplete() : tx.onerror()));
          return tx;
        },
      };
      const req = { result: db };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  });
  const read = (ends, key) => new Store(/** @type {any} */ (ends && factory(ends))).read('tracks', key);
  assert.deepEqual([await read('done', 'there'), await read('done', 'gone')], [{ ok: true, value: 7 }, { ok: true, value: undefined }]);
  assert.deepEqual([await read('fails', 'there'), await read('throws', 'there'), await read(null, 'there')], [{ ok: false }, { ok: false }, { ok: false }]);
  assert.equal(await new Store(/** @type {any} */ (factory('done'))).get('tracks', 'there'), 7);
});

test('the kept copies of many tracks are taken as one change of the list', async () => {
  const [store, keeper] = [memoryStore(), standInKeeper()];
  const one = await visit(store, keeper);
  await one.add(Array.from({ length: 6 }, (_, i) => file(`t${i}.wav`, noise(700 + i, 110 + i))));
  await settled(one);
  const ids = [...one.list.keys()];
  const two = await visit(store, keeper);
  const changes = [];
  two.addEventListener('change', (e) => changes.push(e.detail.what));
  await two.copies(ids);
  assert.deepEqual(changes, ['found']);
  assert.deepEqual(ids.map((id) => two.status(id)), ids.map(() => 'ready'));
  await two.copies(ids); // all at hand now: nothing to tell
  assert.deepEqual(changes, ['found']);
});

test('crates: a track may be in several; taking it out, or deleting a crate, removes no track; removing a track takes it out of every crate', async () => {
  const store = memoryStore();
  const t = await visit(store, null);
  await t.add(['a', 'b', 'c'].map((n, i) => file(`${n}.wav`, noise(600 + i, 80 + i))));
  const [a, b, c] = ['a', 'b', 'c'].map((n) => idOf(t, `${n}.wav`));
  const warm = await t.makeCrate('Warm up');
  const peak = await t.makeCrate('Peak');
  assert.equal(await t.toCrate(warm, [a, b]), 2);
  assert.equal(await t.toCrate(warm, [b, c, 'not-on-the-list']), 1); // b is in it already; what is not on the list is not put in
  assert.equal(await t.toCrate(peak, [b]), 1);
  assert.deepEqual([t.crates.get(warm).ids, t.crates.get(peak).ids], [[a, b, c], [b]]);
  assert.equal(await t.outOfCrate(warm, [a]), 1);
  assert.equal(t.list.size, 3); // a is still in the Library
  await t.renameCrate(peak, 'Peak time');
  // the next visit has them, in the order made
  const two = await visit(store, null);
  assert.deepEqual([...two.crates.values()].map((k) => [k.name, k.ids]), [['Warm up', [b, c]], ['Peak time', [b]]]);
  // removing a track takes it out of every crate, and that is kept
  await two.remove([b]);
  assert.deepEqual([...two.crates.values()].map((k) => k.ids), [[c], []]);
  assert.deepEqual((await store.all('crates')).map((k) => k.ids).sort(), [[], [c]]);
  // deleting a crate removes no track
  await two.dropCrate(warm);
  assert.deepEqual([[...two.crates.keys()], two.list.size], [[peak], 2]);
  // Remove all empties the crates and keeps them
  await two.toCrate(peak, [a, c]);
  await two.clear();
  assert.deepEqual([...two.crates.values()].map((k) => [k.name, k.ids]), [['Peak time', []]]);
  assert.deepEqual((await store.all('crates')).map((k) => k.ids), [[]]);
});

// --- the device module's part ------------------------------------------------------------------------------------

test('the settings table has the Library\'s columns on both rows; copies are kept where there are private files and a worker', () => {
  assert.deepEqual([TABLE.standard.libraryMarginMB, TABLE.standard.libraryPieceMB, TABLE.small.libraryMarginMB, TABLE.small.libraryPieceMB], [2048, 8, 512, 4]);
  // a worker as a browser makes one: it reads its options (so it runs modules), then refuses an address that is none
  const able = { navigator: { storage: { getDirectory() {} } }, Worker: function (_url, options) { void options?.type; throw new SyntaxError('no address'); } };
  assert.equal(capabilities(able).keepCopies, true);
  assert.equal(capabilities({ ...able, Worker: undefined }).keepCopies, false);
  assert.equal(capabilities({ navigator: { storage: {} }, Worker: able.Worker }).keepCopies, false);
  assert.equal(capabilities({ ...able, Worker: function () {} }).keepCopies, false); // a worker that runs no module
  assert.ok(isVideo({ name: 'a.wav', type: 'video/mp4' }) && isVideo({ name: 'a.MOV', type: '' }) && !isVideo({ name: 'a.mp4', type: 'audio/mp4' }) && !isVideo({ name: 'a.wav', type: '' }) && !isVideo({ name: 'mp4', type: '' }));
  assert.deepEqual(FOLDERS, { library: 'library', takes: 'takes', practice: 'takes-practice', workshop: 'workshop' });
});

test('the choices for the Library are kept on the device as they are made, and read back; what cannot be read gives none', () => {
  const data = new Map();
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.deepEqual(keptLibrary(store), {});
  keepLibrary({ sort: 'tempo', down: true, crate: 'abc', keep: false }, store);
  assert.deepEqual(keptLibrary(store), { sort: 'tempo', down: true, crate: 'abc', keep: false });
  for (const broken of ['{', '[1]', 'null', '7']) {
    data.set(LIBRARY_KEY, broken);
    assert.deepEqual(keptLibrary(store), {}, broken);
  }
  assert.deepEqual(keptLibrary(null), {}); // storage blocked: nothing kept
  keepLibrary({ keep: true }, { setItem: () => { throw new Error('blocked'); } }); // and nothing fails
});

test('what the browser says of its storage, by what it can do: promised, not promised, not to be asked; the room left', async () => {
  const nav = (persisted, estimate) => ({ storage: { persist: async () => persisted, persisted: async () => persisted, estimate } });
  assert.deepEqual(await storageState(nav(true, async () => ({ usage: 10 * MIB, quota: 100 * MIB }))), { lasting: 'granted', usage: 10 * MIB, quota: 100 * MIB });
  assert.deepEqual(await storageState(nav(false, async () => ({ usage: 0, quota: 5 }))), { lasting: 'refused', usage: 0, quota: 5 });
  assert.deepEqual(await storageState({ storage: { estimate: async () => ({}) } }), { lasting: 'absent', usage: null, quota: null });
  assert.deepEqual(await storageState({}), { lasting: 'absent', usage: null, quota: null });
  assert.deepEqual(await storageState({ storage: { persist: async () => true, persisted: async () => Promise.reject(new Error('no')), estimate: async () => Promise.reject(new Error('no')) } }), { lasting: 'absent', usage: null, quota: null });
  assert.equal(await roomLeft(nav(true, async () => ({ usage: 30, quota: 100 }))), 70);
  assert.equal(await roomLeft(nav(true, async () => ({ usage: 130, quota: 100 }))), 0);
  assert.equal(await roomLeft({}), Infinity);
  assert.ok(isFull({ name: 'QuotaExceededError' }) && isFull(new Error('The quota has been exceeded.')) && !isFull(new Error('not found')));
});

test('the lock screen\'s keys work the deck that leads, and say what plays, where the browser has them', () => {
  const calls = [];
  const handlers = {};
  class MediaMetadata {
    constructor(init) {
      Object.assign(this, init);
    }
  }
  const session = { metadata: undefined, playbackState: 'none', setActionHandler: (action, fn) => (handlers[action] = fn) };
  const lock = lockScreen((on) => calls.push(on), { navigator: { mediaSession: session }, MediaMetadata });
  assert.equal(lock.able, true);
  handlers.play();
  handlers.pause();
  assert.deepEqual(calls, [true, false]);
  lock.show({ title: 'Song', artist: 'Patchdeck', playing: true });
  const first = session.metadata;
  assert.deepEqual([first.title, first.artist, session.playbackState], ['Song', 'Patchdeck', 'playing']);
  lock.show({ title: 'Song', artist: 'Patchdeck', playing: false });
  assert.ok(session.metadata === first && session.playbackState === 'paused'); // the same track: only its state is told again
  lock.show(null);
  assert.deepEqual([session.metadata, session.playbackState], [null, 'none']);
  // a browser without them: nothing is done, nothing fails
  const none = lockScreen(() => calls.push('never'), { navigator: {} });
  assert.equal(none.able, false);
  none.show({ title: 'x', artist: 'y', playing: true });
  assert.deepEqual(calls, [true, false]);
});
