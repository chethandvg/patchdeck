// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Save and share (src/share.js, src/free.js's file form, src/theme-file.js, src/qr.js), in Node: every kind (a desk, a body
// colour, a controller's mapping) goes through a file, a link packed both ways and, where it fits, a QR code (made by uqr, drawn
// as pixels, read back by jsQR as the page's worker reads it) and comes back exactly; a desk with every kind of the kind table
// (free.js KINDS, walked as it stands, so a kind another part of the app adds is in it), every control off its default, loads
// back to the same rig; broken and tampered files and links are refused with words that say why, and none throws; a desk this
// device cannot fully run gives the rest, computed from the device table; the largest desk's sizes and the most binds a QR code
// holds are measured; a saved desk holds no track's name; and the three schemas keep to the checker's keywords.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import jsQR from 'jsqr';
import { SEED_NAMES } from '@chethandvg/design-system/core.js';
import { TABLE, capabilities, engineLimits } from '../../src/device.js';
import { CHOICES, DEVICE_CONTROLS, KINDS, MASKS, addModule, addable, freeOf, fromSaved, openingLevel, overLimit, placeSound, placeable, problemsOf, toSaved } from '../../src/free.js';
import { MOST_BINDS, mappingOf } from '../../src/mapping.js';
import { FORMS } from '../../src/midi.js';
import { QUIET, pixelsOf, qrOf, readQr } from '../../src/qr.js';
import { Rig, controlsOf, kindOf, removeModule } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { MOST_BYTES, MOST_FRAGMENT, SHARE, KINDS as SHARED, base64url, fileNameOf, fromLink, fromText, kindOf as kindOfValue, open, toLink, toText } from '../../src/share.js';
import { blocksNeeded } from '../../src/sound.js';
import { lightOf } from '@chethandvg/design-system/core.js';
import { EXT, MOST_LIGHT_C, MOST_LIGHT_SPAN, THEMES, seedsOf, themeFileOf } from '../../src/theme-file.js';
import { builtInSeeds, rampTilts } from '../theme-seeds.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SR = 48000;
const STANDARD = engineLimits(TABLE.standard, SR);
const SMALL = engineLimits(TABLE.small, SR);
/** The app's own address on the site (the page makes it from its own: new URL("./", location.href)). */
const BASE = 'https://chethandvg.github.io/patchdeck/';

/** A small seeded random source (mulberry32), so a "random" desk is the same desk in every run. @param {number} seed */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A value of control `name` other than its kind's default `def`, as the file form takes it (free.js: one of its CHOICES, a
 * switch, a drum row's steps, a list of the default's shape, else a share from 0 to 1): computed from the rules, never written
 * out per control, so a control another part of the app adds is covered.
 */
function offDefault(name, def, rnd) {
  if (Object.hasOwn(CHOICES, name)) {
    const others = CHOICES[name].filter((c) => c !== String(def));
    const c = others[Math.floor(rnd() * others.length)];
    return typeof def === 'number' ? Number(c) : c;
  }
  if (typeof def === 'boolean') return !def;
  if (Array.isArray(def)) return def.map((d) => offDefault(name, d, rnd));
  if (MASKS.has(name)) return 1 + Math.floor(rnd() * 0xfffe);
  let v;
  do v = Math.round(rnd() * 1e5) / 1e5; // a share as a file holds it (free.js, written)
  while (v === def);
  return v;
}

/** A rig with every control of every module set off its default, and every other module switched off. */
function everyControl(setup, seed) {
  const rig = new Rig(setup);
  const rnd = random(seed);
  [...rig.modules.values()].forEach((m, i) => {
    for (const [name, def] of Object.entries(controlsOf(m.spec))) if (!DEVICE_CONTROLS.has(name)) rig.set(m.id, name, offDefault(name, def, rnd));
    if (i % 2 && m.type !== 'master') rig.power(m.id, false);
  });
  return rig;
}

/** Every module of a rig as it plays: its id, kind, inputs, sides, power and controls (the device's own route and output aside). */
const desk = (rig) => [...rig.modules.values()].map((m) => ({ id: m.id, type: m.type, inputs: m.inputs, left: m.spec.left ?? null, right: m.spec.right ?? null, on: m.on, controls: { ...m.controls, route: undefined, sink: undefined } }));

/** The text a QR code holds, read as the page's worker reads it: the code drawn 4 px a module with its quiet zone, then jsQR. */
function readBack(code) {
  const { pixels, side } = pixelsOf(code, 4, [0, 0, 0], [255, 255, 255]);
  const found = jsQR(pixels, side, side);
  return found ? new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(found.binaryData)) : null;
}

/**
 * One value of `kind` through every way it travels: its file (the text read back is the same value, and written again the
 * same text, byte for byte), a link packed with deflate-raw and one packed plain, and the QR code of the packed link where one
 * holds it. Gives the sizes.
 */
async function roundTrip(kind, value, what) {
  const text = toText(value);
  const file = fromText(text);
  assert.ok('kind' in file, `${what}: ${file.error}`);
  assert.equal(file.kind, kind, what);
  assert.deepEqual(file.value, value, `${what}: through a file`);
  assert.equal(toText(file.value), text, `${what}: the file written again is the same text`);
  const sizes = { bytes: Buffer.byteLength(text) };
  for (const packing of ['z', 'b']) {
    const link = await toLink(kind, value, BASE, { packing });
    if (link === null) {
      // longer than a link may be: no link is made, and the file holds it
      assert.ok(Buffer.byteLength(JSON.stringify(value)) * (packing === 'b' ? 4 / 3 : 0.05) > MOST_FRAGMENT - 64, `${what}: no ${packing} link for ${Buffer.byteLength(JSON.stringify(value))} bytes`);
      sizes[packing] = 'too long for a link';
      continue;
    }
    assert.ok(link.startsWith(`${BASE}#${kind}.${packing}.`), link.slice(0, 60));
    const back = await fromLink(link);
    assert.ok('kind' in back, `${what}, link ${packing}: ${back.error}`);
    assert.deepEqual(back.value, value, `${what}: through a link packed ${packing}`);
    sizes[packing] = link.length;
    if (packing === 'z') {
      const code = qrOf(link);
      if ('error' in code) sizes.qr = 'too large';
      else {
        assert.equal(readBack(code), link, `${what}: the QR code reads back as the link`);
        sizes.qr = `${code.version}-${code.ecc}`;
      }
    }
  }
  return sizes;
}

/** A mapping of `n` binds that goes through every kind of hardware control, every form of a control change and both orders of a pair. */
function mappingOfSize(n) {
  const parts = [['deck:A', 'tempo'], ['ch:B', 'level'], ['fx:1', 'amount'], ['pads', 'pads'], ['cross', 'value'], ['drums', 'steps'], ['deck:B', 'jog'], ['eq:A', 'power']];
  const binds = Array.from({ length: n }, (_, i) => {
    const kind = ['note', 'cc', 'cc14', 'bend'][i % 4];
    const [module, part] = parts[i % parts.length];
    const from = { kind, channel: 1 + (Math.floor(i / 4) % 16), ...(kind === 'note' && { number: Math.floor(i / 64) % 128 }), ...(kind === 'cc' && { number: Math.floor(i / 64) % 120 }), ...(kind === 'cc14' && { number: Math.floor(i / 64) % 32 }) };
    return { from, ...(kind === 'cc' && { form: FORMS[Math.floor(i / 4) % FORMS.length] }), ...(kind === 'cc14' && { first: i % 8 < 4 ? 'coarse' : 'fine' }), to: { module, part, ...((part === 'pads' || part === 'steps') && { cell: i % 16 }) }, ...(i % 5 === 0 && { lights: false }), ...(part === 'jog' && { turn: 16 + (i % 4000) }) };
  });
  return mappingOf(binds, { name: `Mapping of ${n}`, port: 'A controller' });
}

/** The desk with as many of its sounds placed by its Space module as the standard row holds. */
function allPlaced(setup) {
  for (let s = setup; ; ) {
    const next = placeable(s, STANDARD).find((x) => !x.placed && x.ok);
    if (!next) return s;
    s = placeSound(s, next.id, true);
  }
}

/** The largest desk the standard row holds: the full rig's free desk, then the first item the Add list offers, until none is offered, its sounds placed. */
function largestDesk() {
  let s = freeOf(setupOf(7));
  for (;;) {
    const item = addable(s, STANDARD).find((i) => i.ok);
    if (!item) return allPlaced(s);
    s = /** @type {any} */ (addModule(s, item.type, { deck: item.deck }));
  }
}
/** 80 letters of Kannada (each a character the schema counts, marks included). */
const KANNADA = [...'ನನ್ನ ಸಂಗೀತದ ಮೇಜು '.repeat(10)].slice(0, 80).join('');
/** 80 letters of 4 bytes each (CJK Extension B, seeded): no name of 80 characters is longer in bytes, nor packs smaller. */
const wideName = (seed) => {
  const rnd = random(seed);
  return Array.from({ length: 80 }, () => String.fromCodePoint(0x20000 + Math.floor(rnd() * 0xa6d0))).join('');
};
/** The longest link the largest desk gives (docs/file-formats.md, "Sizes"; claims.yaml SHARE-SIZE): a merge whose kinds make it longer says so here. */
const LONGEST_LINK = 2750;

test('every kind of the kind table: a desk with each, every control off its default and every other module off, goes through a file, both links and a QR code exactly, and loads back to the same rig', async (t) => {
  let s = removeModule(removeModule(freeOf(setupOf(7)), 'deck:D'), 'deck:C'); // their letters are free, for an outside input and a tab input in a deck's place
  for (const type of Object.keys(KINDS)) if (!s.modules.some((m) => m.type === type)) s = addModule(s, type) ?? s;
  s = allPlaced(s);
  assert.deepEqual(Object.keys(KINDS).filter((type) => !s.modules.some((m) => m.type === type)), [], 'a module of every kind of the kind table is on the desk');
  assert.deepEqual(problemsOf(s), []);
  const rig = everyControl(s, 23);
  const value = toSaved(rig);
  const sizes = await roundTrip('setup', value, 'every kind');
  const back = fromSaved(JSON.parse(toText(value)), { ...STANDARD, inputs: 3 }); // one live input of each kind: more than a device's two
  assert.ok('setup' in back, back.error);
  assert.deepEqual(back.dropped, []);
  assert.deepEqual(desk(new Rig(back.setup)), desk(rig), 'the same modules, power and controls');
  // loaded over another desk (Rig.load with take), every control left out of the file takes its kind's default again
  const over = everyControl(s, 99);
  over.load(back.setup, { take: true });
  assert.deepEqual(desk(over), desk(rig), 'loaded over a desk whose every control differs');
  t.diagnostic(`every kind: ${JSON.stringify(sizes)}`);
});

test('a share is written to the nearest 1/100 000, one that then is its default is left out, and a drum row keeps every step', () => {
  const rig = new Rig(freeOf(setupOf(7)));
  rig.set('deck:A', 'tempo', 0.123456789);
  rig.set('master', 'level', kindOf('master').controls.level + 1e-7);
  rig.set('drums', 'steps', kindOf('drums').controls.steps.map((_, i) => 0xffff - i));
  const written = (id) => toSaved(rig).modules.find((m) => m.id === id).controls ?? {};
  assert.equal(written('deck:A').tempo, 0.12346);
  assert.ok(!('level' in written('master')), JSON.stringify(written('master')));
  assert.deepEqual(written('drums').steps, rig.get('drums').controls.steps);
  assert.equal(rig.get('deck:A').controls.tempo, 0.123456789, 'the desk itself keeps what it has');
});

test('every level, the free desk of each and the largest desk; the four built-in body colours and one of its own; mappings of 0, 1, 64 and 512 binds: through a file, both links and a QR code, exactly', async (t) => {
  for (const setup of LEVELS) {
    const rig = new Rig(setup);
    const value = toSaved(rig, { level: setup.level });
    const sizes = await roundTrip('setup', value, `level ${setup.level}`);
    const read = await open(await toLink('setup', value, BASE), { limits: STANDARD });
    assert.ok('use' in read, read.error);
    assert.equal(openingLevel(read, LEVELS.map((l) => l.level)), setup.level, `level ${setup.level} opens at its level`);
    assert.deepEqual(desk(new Rig(read.use)).map((m) => ({ ...m, left: null, right: null })), desk(rig).map((m) => ({ ...m, left: null, right: null })), `level ${setup.level} loads back`);
    t.diagnostic(`level ${setup.level}: ${JSON.stringify(sizes)}`);
    if (setup.level === 7) assert.ok(/^(\d+)-[LMQH]$/.test(sizes.qr) && Number.parseInt(sizes.qr, 10) <= 20 && sizes.qr.endsWith('M'), `level 7 as loaded fits version 20 at M or lower: ${sizes.qr}`);
    const free = freeOf(setup);
    await roundTrip('setup', toSaved(new Rig(free)), `the free desk of level ${setup.level}`);
    assert.equal(openingLevel({ use: free, level: setup.level }, [setup.level]), 0, 'a free desk names no level it does not match');
  }
  const seeds = builtInSeeds();
  for (const name of THEMES) {
    const file = themeFileOf(seeds[name], name[0].toUpperCase() + name.slice(1), name);
    assert.ok(file, name);
    await roundTrip('theme', file, `the body colour ${name}`);
    const read = seedsOf(file);
    assert.ok('seeds' in read, read.error);
    assert.deepEqual(read.seeds, seeds[name], `${name}: the seeds come back as the page wears them`);
    assert.equal(read.named, name);
  }
  // as a packed page computes them: numbers without their 0, a time in seconds, a linear() spring (no type in the format: left out)
  const packed = themeFileOf({ ...seeds.olive, '--seed-lit': '.8', '--seed-slow': '.28s', '--seed-spring': 'linear(0, 0.22 6%, 1)' }, 'Packed');
  assert.deepEqual([packed.seed.lit.$value, packed.seed.slow.$value, 'spring' in packed.seed], [0.8, { value: 0.28, unit: 's' }, false]);
  const packedSeeds = seedsOf(packed);
  assert.ok('seeds' in packedSeeds && !('--seed-spring' in packedSeeds.seeds) && packedSeeds.seeds['--seed-slow'] === '0.28s', JSON.stringify(packedSeeds));
  const own = { ...seeds.clay, '--seed-body': 'oklch(0.8 0.05 200)', '--seed-ink': 'oklch(0.18 0.03 220)', '--seed-radius': '9px', '--seed-slow': '0.25s' };
  const ownFile = themeFileOf(own, KANNADA);
  await roundTrip('theme', ownFile, 'a body colour of its own');
  assert.deepEqual(seedsOf(ownFile).seeds, own);
  for (const n of [0, 1, 64, MOST_BINDS]) {
    const sizes = await roundTrip('mapping', mappingOfSize(n), `a mapping of ${n} binds`);
    t.diagnostic(`mapping of ${n}: ${JSON.stringify(sizes)}`);
  }
  // the largest desk the standard row holds, every control off its default (seed 23) and a name of 80 Kannada letters
  const largest = toSaved(everyControl(largestDesk(), 23), { name: KANNADA });
  const sizes = await roundTrip('setup', largest, 'the largest desk');
  t.diagnostic(`the largest desk: ${largest.modules.length} modules, ${JSON.stringify(sizes)}`);
  assert.match(String(sizes.qr), /^\d+-[LMQH]$/, 'the largest desk has a QR code');
  assert.equal(fileNameOf('setup', KANNADA).startsWith('patchdeck-setup-ನನ್ನ-ಸಂಗೀತದ'), true, fileNameOf('setup', KANNADA));
});

test('the size of a link and a QR code: the largest desk at its worst, and the most binds one QR code holds', async (t) => {
  // the largest desk the standard row holds, every control off its default by 40 seeded sets of values (a share takes its five
  // digits, which pack worst), each with a name of 80 Kannada letters and one of 80 letters of 4 bytes: every link has a QR code
  // and is at most LONGEST_LINK characters long
  const desk = largestDesk();
  const seen = { Kannada: [], '4-byte': [] };
  for (let seed = 1; seed <= 40; seed += 1) {
    const rig = everyControl(desk, seed);
    for (const [label, name] of [['Kannada', KANNADA], ['4-byte', wideName(seed)]]) {
      const value = toSaved(rig, { name });
      const link = await toLink('setup', value, BASE);
      const code = qrOf(link);
      assert.ok(!('error' in code), `seed ${seed}, a name of 80 ${label} letters: a link of ${link.length} characters has no QR code`);
      seen[label].push({ seed, bytes: Buffer.byteLength(toText(value)), chars: link.length, qr: `${code.version}-${code.ecc}` });
    }
  }
  for (const [label, list] of Object.entries(seen)) {
    const by = [...list].sort((a, b) => a.chars - b.chars);
    t.diagnostic(`the largest desk (${desk.modules.length} modules), a name of 80 ${label} letters, 40 seeds: ${by[0].chars} to ${by.at(-1).chars} characters as a link (QR ${by[0].qr} to ${by.at(-1).qr}), ${Math.min(...list.map((x) => x.bytes))} to ${Math.max(...list.map((x) => x.bytes))} bytes as a file`);
    assert.ok(by.at(-1).chars <= LONGEST_LINK, `${label}: ${JSON.stringify(by.at(-1))}`);
  }
  // the most binds of a mapping one QR code holds, by bisection
  let [lo, hi] = [0, MOST_BINDS];
  const fits = async (n) => !('error' in qrOf(await toLink('mapping', mappingOfSize(n), BASE)));
  assert.ok(await fits(0));
  if (await fits(hi)) lo = hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (await fits(mid)) lo = mid;
    else hi = mid;
  }
  const most = qrOf(await toLink('mapping', mappingOfSize(lo), BASE));
  t.diagnostic(`the most binds one QR code holds: ${lo} (version ${most.version} at ${most.ecc})`);
  assert.ok(lo >= 64, `at least 64 binds fit one QR code: ${lo}`);
});

test('broken or tampered files and links are refused with words that say why, and none throws', async (t) => {
  const level7 = toSaved(new Rig(setupOf(7)), { level: 7 });
  const file = (spoil) => {
    const v = structuredClone(level7);
    spoil(v);
    return toText(v);
  };
  const seeds = builtInSeeds();
  const theme = (spoil) => {
    const v = themeFileOf(seeds.olive, 'Spoilt');
    spoil(v.seed);
    return toText(v);
  };
  const z = await toLink('setup', level7, BASE);
  const payload = z.split('.z.')[1];
  const bombBytes = new Uint8Array(await new Response(new Blob([new Uint8Array(16 * 1048576)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  const bomb = `${BASE}#setup.z.${base64url(bombBytes)}`;
  const cases = [
    ['not JSON', '{ "format": ', /is not JSON/],
    ['empty', '   \n', /is empty/],
    ['another format', toText({ format: 'another.app', version: 1 }), /not a Patchdeck desk, body colour or controller mapping/],
    ['version 2', file((v) => (v.version = 2)), /version 2, and this version reads version 1/],
    ['an unknown property', file((v) => (v.colour = 'red')), /unknown property "colour"/],
    ['a control called toString', file((v) => (v.modules.find((m) => m.id === 'deck:A').controls = { toString: 0.5 })), /does not know \(“toString”\)/],
    ['a control called __proto__', file((v) => (v.modules.find((m) => m.id === 'deck:A').controls = {})).replace('"controls": {}', '"controls": { "__proto__": 0.5 }'), /does not know \(“__proto__”\)/],
    ['an id twice', file((v) => v.modules.push({ ...v.modules.find((m) => m.id === 'synth') })), /holds Synth twice/],
    ['a strip without its deck', file((v) => (v.modules = v.modules.filter((m) => m.id !== 'deck:C'))), /Channel C is part of strip C, which has no deck or outside input on the desk|EQ C is part of strip C, which has no deck or outside input on the desk/],
    ['an input not on the desk', file((v) => (v.modules.find((m) => m.id === 'fx:1').in = ['cross:9'])), /not on the desk/],
    ['a tempo of 1.5', file((v) => (v.modules.find((m) => m.id === 'deck:A').controls = { tempo: 1.5 })), /value its control Tempo cannot take/],
    ['a name of 81 letters', file((v) => (v.name = 'x'.repeat(81))), /name is 81 characters long: at most 80/],
    ['49 modules', file((v) => (v.modules = Array.from({ length: 49 }, (_, i) => ({ id: `fx:${i + 1}`, type: 'fx' })))), /modules has 49 items: at most 48/],
    ['a sound taken twice', file((v) => v.modules.find((m) => m.type === 'master').in.push('fx:1')), /heard twice|takes one sound twice/],
    ['a file over 256 KiB', `${toText(level7)}${' '.repeat(MOST_BYTES)}`, /larger than 256 KiB/],
    ['a mapping with control change 120', toText({ ...mappingOfSize(1), binds: [{ from: { kind: 'cc', channel: 1, number: 120 }, to: { module: 'deck:A', part: 'tempo' } }] }), /number is 120: the most is 119/],
    ['a theme whose light spans 0.7', theme((s) => (s.lit.$value = s['rest-l'].$value + 0.7)), /stronger than that of every built-in body colour \(a span of 0\.7/],
    ['a saturated red light: putty\'s seeds with lit 0.19 and light-c 0.4', toText(themeFileOf({ ...seeds.putty, '--seed-lit': '0.19', '--dj-light-c': '0.4' }, 'Red')), /light-c\.\$value is 0\.4: the most is 0\.15/],
    ['a body colour too near its ink: what only a page could measure before', toText(themeFileOf({ ...seeds.putty, '--seed-body': 'oklch(0.55 0.03 190)', '--seed-ink': 'oklch(0.8 0.03 190)' }, 'Dim')), /the text on the body has a contrast of \d\.\d\d : 1, under the 4\.5 : 1 it needs/],
    ['a light that pulses in a saturated red (lit 0.35, chroma 0.15, on a light body)', toText(themeFileOf({ ...seeds.putty, '--seed-lit': '0.35', '--dj-light-c': '0.15' }, 'Red')), /pulse in a saturated red \(a red share of (0\.[89]\d|1\.00), where one of 0\.80 or more is saturated\)/],
    ["a light stronger than the built-in ones' on the blue-yellow ramp only (lit 0.85 on a dark body)", toText(themeFileOf({ ...seeds.olive, '--seed-lit': '0.85' }, 'Strong')), /a span of 0\.68\d*, where the most is 0\.66/],
    ['a theme whose slow time is 400 ms', theme((s) => (s.slow.$value = { value: 400, unit: 'ms' })), /slow time is 400 ms/],
    ['a theme without its ink', theme((s) => delete s.ink), /has no "ink"/],
    ['a theme colour of lightness 1.2', theme((s) => (s.body.$value.components = [1.2, 0.04, 124])), /body colour \(oklch 1\.200 0\.040 124\.0\) lies outside/],
    ['a link with characters base64url never has', `${BASE}#setup.z.${payload.slice(0, 40)}+/=`, /characters a Patchdeck link never has/],
    ['a deflate stream cut short', `${BASE}#setup.z.${payload.slice(0, 4 * Math.floor(payload.length / 8))}`, /cut short or damaged/],
    ['a link of an unknown kind', `${BASE}#zebra.z.${payload}`, /not in the form of a Patchdeck link/],
    ['a link of an unknown packing', `${BASE}#setup.q.${payload}`, /packed in a way this version does not know \(“q”\)/],
    ['a desk link that holds a body colour', (await toLink('theme', themeFileOf(seeds.olive, 'Olive'), BASE)).replace('#theme.', '#setup.'), /not in the form of a Patchdeck link/],
    ['a link longer than 65,536 characters', `${BASE}#setup.b.${'A'.repeat(MOST_FRAGMENT)}`, /longer than 65536 characters/],
    ['a deflate bomb (16 MiB of zeros)', bomb, /larger than 256 KiB/],
    // nested 20 000 deep (82 KiB): a version, and a module's type that the schema's enum checks
    ['a version nested 20 000 deep', file((v) => (v.version = 0)).replace('"version": 0', `"version": ${'['.repeat(20000)}1${']'.repeat(20000)}`), /version|should be|cut short or damaged/],
    ['a type nested 20 000 deep', file(() => {}).replace('"type": "deck"', `"type": ${'['.repeat(20000)}1${']'.repeat(20000)}`), /should be|one of|cut short or damaged/],
  ];
  assert.ok(cases.length >= 26, `${cases.length} cases`);
  for (const [what, text, words] of cases) {
    const started = performance.now();
    let got;
    try {
      got = await open(text, { limits: STANDARD, midi: true });
    } catch (err) {
      assert.fail(`${what}: threw ${err}`);
    }
    const ms = performance.now() - started;
    assert.ok('error' in got, `${what}: was not refused`);
    assert.match(got.error, /^This (file|link|desk|body colour|mapping) cannot be (opened|loaded|used)/, `${what}: ${got.error}`);
    assert.match(got.error, words, what);
    if (what.startsWith('a deflate bomb')) {
      assert.ok(ms < 250, `the bomb was refused in ${ms.toFixed(1)} ms`);
      t.diagnostic(`a link that would unpack to 16 MiB was refused in ${ms.toFixed(1)} ms`);
    }
  }
  // a z link where the browser cannot unpack, and a mapping where it has no MIDI: said, never guessed
  assert.match((await open(z, { limits: STANDARD, unpack: false })).error, /this browser cannot unpack it/);
  assert.match((await open(toText(mappingOfSize(3)), { midi: false })).error, /has no MIDI/);
  assert.equal(kindOfValue(JSON.parse('{"__proto__": {"format": "patchdeck.setup"}}')), undefined, 'a format only in a prototype is no format');
});

/**
 * Each case's text through open() on a worker's thread (tests/unit/open-worker.mjs), one at a time: what each gave, and
 * `hung` for one that gave no answer within `ms` (its worker is ended and a new one takes the next case).
 * @param {{ text: string, row?: string }[]} cases
 */
async function openApart(cases, ms = 5000) {
  const start = () => new Worker(new URL('./open-worker.mjs', import.meta.url));
  let worker = start();
  const out = [];
  try {
    for (const [i, c] of cases.entries()) {
      out.push(
        await new Promise((done) => {
          const timer = setTimeout(async () => {
            await worker.terminate();
            worker = start();
            done({ i, hung: true });
          }, ms);
          worker.once('message', (r) => {
            clearTimeout(timer);
            done(r);
          });
          worker.postMessage({ i, ...c });
        }),
      );
    }
  } finally {
    await worker.terminate();
  }
  return out;
}

test('a desk whose sound reaches itself, or that names one module twice, is refused in words, and no file makes the reader walk forever or throw', async () => {
  const level = (n) => toSaved(new Rig(setupOf(n)), { level: n });
  const spoilt = (n, spoil) => {
    const v = level(n);
    spoil(v, (id) => v.modules.find((m) => m.id === id));
    return v;
  };
  const selfChannel = spoilt(3, (v, at) => (at('ch:A').in = ['filter:A', 'ch:A']));
  const cases = [
    ['a channel that also takes its own sound', toText(selfChannel), /^This desk cannot be loaded: Channel A takes its own sound/],
    ['the same as a packed link', await toLink('setup', selfChannel, BASE), /^This desk cannot be loaded: Channel A takes its own sound/],
    ['an EQ that also takes its filter (a strip that reaches itself)', toText(spoilt(3, (v, at) => (at('eq:A').in = ['deck:A', 'filter:A']))), /^This desk cannot be loaded: EQ A does not take the sound before it in strip A/],
    ['a strip given a deck\'s id', toText(spoilt(3, (v) => v.modules.push({ id: 'deck:A', type: 'channel', deck: 'A', in: ['deck:A'] }))), /^This desk cannot be loaded: it holds Deck A twice\.$/],
    ['an effects unit that takes its own sound', toText(spoilt(5, (v, at) => (at('fx:1').in = ['cross', 'fx:1']))), /^This desk cannot be loaded: Effects takes its own sound/],
  ];
  const got = await openApart(cases.map(([, text]) => ({ text })));
  for (const [i, [what, , words]] of cases.entries()) assert.match(got[i].error ?? JSON.stringify(got[i]), words, what);
  // a kind this version does not know that takes its own sound: left out (the flow closed around it), the rest whole
  const zebra = spoilt(2, (v, at) => {
    at('master').in = ['zebra'];
    v.modules.push({ id: 'zebra', type: 'zebra', in: ['zebra', 'cross'] });
  });
  const [left] = await openApart([{ text: toText(zebra) }]);
  assert.deepEqual([left.dropped?.map((d) => d.id), left.gaps, left.again], [['zebra'], [], ''], JSON.stringify(left));
});

test('2000 tampered desks (seeded: each level\'s desk with one to three random edits, read on the standard or the small row): each is refused in words or loads whole and loads back, none throws, none hangs', async (t) => {
  const rnd = random(4242);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const bases = LEVELS.map((s) => toSaved(new Rig(s), { level: s.level }));
  const ids = [...new Set(bases.flatMap((b) => b.modules.map((m) => m.id))), 'fx:2', 'fx:3', 'pads:2'];
  const types = [...Object.keys(KINDS), 'zebra', 'constructor', 'toString'];
  const values = [null, true, false, 0, 1, 0.5, 2, '', 'A', [], {}, 'deck:A', ['deck:A'], ['constructor'], ['master'], ['deck:A', 'deck:A']];
  const fields = ['id', 'type', 'deck', 'form', 'in', 'left', 'right', 'phones', 'on', 'controls'];
  const cases = Array.from({ length: 2000 }, () => {
    const v = structuredClone(pick(bases));
    for (let k = 1 + Math.floor(rnd() * 3); k > 0; k -= 1) {
      if (!v.modules.length) v.modules.push({ id: 'master', type: 'master' });
      const m = pick(v.modules);
      const op = rnd();
      if (op < 0.3) m[pick(fields)] = pick(values);
      else if (op < 0.4) delete m[pick(fields)];
      else if (op < 0.5) m.type = pick(types);
      else if (op < 0.6) m.id = pick(ids);
      else if (op < 0.8) m.in = [...new Set([...(Array.isArray(m.in) ? m.in : []), pick(ids)])];
      else if (op < 0.9) v.modules.splice(Math.floor(rnd() * v.modules.length), 1);
      else v.modules.push({ id: pick(ids), type: pick(types), ...(rnd() < 0.5 && { deck: pick(['A', 'B', 'C', 'D']) }), ...(rnd() < 0.5 && { in: [pick(ids)] }) });
    }
    return { text: toText(v), row: rnd() < 0.5 ? 'standard' : 'small' };
  });
  const got = await openApart(cases);
  const bad = got.filter((r) => r.hung || r.threw || (r.error !== undefined ? !/^This desk cannot be loaded/.test(r.error) : r.gaps.length || r.again));
  const accepted = got.filter((r) => r.error === undefined && !r.hung && !r.threw).length;
  t.diagnostic(`2000 tampered desks: ${got.length - accepted} refused, ${accepted} loaded whole`);
  assert.deepEqual(bad.slice(0, 3), [], `${bad.length} went wrong`);
  assert.ok(accepted > 50 && accepted < 1950, `${accepted}: the edits both spoil desks and leave some whole`);
});

test("a desk this device cannot fully run gives the rest: what the small row cannot hold is left out, newest first, computed from the device table; a kind this version does not know is left out, with words", () => {
  const value = toSaved(new Rig(setupOf(7)), { level: 7 });
  const read = fromSaved(value, SMALL);
  assert.ok('setup' in read, read.error);
  const ids = (setup) => setup.modules.map((m) => m.id);
  const rest = read.setup;
  assert.deepEqual(problemsOf(rest), [], 'the rest is whole');
  assert.equal(overLimit(blocksNeeded(rest), SMALL, 'decks'), null, 'the rest fits the small row');
  assert.deepEqual([...ids(rest), ...read.dropped.map((d) => d.id)].sort(), value.modules.map((m) => m.id).sort(), 'what is left out and the rest are the whole file');
  // nothing is left out that this device could hold: the Add list on the rest turns away (or does not offer) one more of
  // each kind left out, by the same table
  const groups = [...new Set(read.dropped.map((d) => d.why))];
  assert.ok(groups.every((why) => /^This device holds .+ at most$|^The sound engine on this device has no room/.test(why)), groups.join(' | '));
  const offered = addable(rest, SMALL);
  for (const { id } of read.dropped) {
    const type = value.modules.find((m) => m.id === id).type;
    if (KINDS[type].group === 'strip') continue; // a strip goes with its deck
    assert.ok(!offered.some((i) => i.type === type && i.ok), `the small row could hold one more ${type}: ${id} was left out for nothing`);
  }
  // decks from D back
  assert.deepEqual(read.dropped.filter((d) => d.id.startsWith('deck:')).map((d) => d.id), ['deck:D', 'deck:C']);
  assert.equal(openingLevel(read, [1, 2, 3, 4, 5, 6]), 0, 'level 7 is not held by the small row: the rest opens at Free');
  // a kind a later version has: left out, its flow closed, with words; one named as an object's own property too
  for (const type of ['zebra', 'constructor']) {
    const later = { ...value, modules: [...value.modules.map((m) => (m.type === 'master' ? { ...m, in: ['fx:1', type] } : m)), { id: type, type, in: ['fx:2'] }].map((m) => (m.id === 'master' ? { ...m, in: ['fx:1', type] } : m)) };
    const got = fromSaved(later, STANDARD);
    assert.ok('setup' in got, got.error);
    assert.deepEqual(got.dropped, [{ id: type, why: `this version of Patchdeck does not know it (${type === 'zebra' ? '“zebra”' : '“constructor”'})` }]);
    assert.ok(got.setup.modules.find((m) => m.id === 'master').in.includes('fx:2'), 'the flow closes around it');
    assert.deepEqual(problemsOf(got.setup), []);
  }
});

test('a saved desk holds no title, file name or fingerprint of a track, wherever its tracks came from', () => {
  const rig = new Rig(setupOf(7));
  const secrets = ['Secret Song Title', 'secret-song.flac', 'fp-0123456789abcdef'];
  for (const m of rig.modules.values()) if (m.type === 'deck') Object.assign(m.deck.track, { title: secrets[0], name: secrets[1], id: secrets[2], file: { name: secrets[1] } });
  const text = toText(toSaved(rig));
  assert.deepEqual(secrets.filter((s) => text.includes(s)), [], 'no hit');
  for (const m of setupOf(7).modules) if (m.title) assert.ok(!text.includes(m.title), `the demo desk's made-up title ${m.title}`);
});

test("the three schemas keep to the checker's keywords, and schema/*.schema.json are what src/ gives", () => {
  // the subset src/schema.js applies (its header), and the words that only describe
  const known = new Set(['type', 'const', 'enum', 'required', 'properties', 'additionalProperties', 'items', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern', 'minimum', 'maximum', 'allOf', 'if', 'then', 'else', '$schema', '$id', 'title', 'description', 'default']);
  const unknown = [];
  const walk = (s, at) => {
    if (typeof s !== 'object' || s === null) return;
    for (const [key, v] of Object.entries(s)) {
      if (!known.has(key)) unknown.push(`${at}.${key}`);
      if (key === 'properties') for (const [name, inner] of Object.entries(v)) walk(inner, `${at}.properties.${name}`);
      else if (key === 'allOf') v.forEach((inner, i) => walk(inner, `${at}.allOf[${i}]`));
      else if (['items', 'additionalProperties', 'if', 'then', 'else'].includes(key)) walk(v, `${at}.${key}`);
    }
  };
  for (const kind of SHARED) {
    walk(SHARE[kind].schema, kind);
    assert.equal(readFileSync(`${root}schema/${kind}.schema.json`, 'utf8'), toText(SHARE[kind].schema), kind);
    assert.match(SHARE[kind].schema.description, /Version 1 is the form Patchdeck 1\.0 keeps/);
  }
  assert.deepEqual(unknown, []);
  // the theme file holds every seed of the design system, and the strongest and most colourful light a file may have are the
  // built-in ones': the span over every frequency place and ramp by the light formula (design-system's lightOf, the lightness of
  // a full light tokens.css gives: lit less half the ramp's tilt on a light body), from tokens.css's own numbers
  const seeds = builtInSeeds();
  assert.deepEqual(Object.keys(themeFileOf(seeds.olive, 'x').seed), SEED_NAMES.map((s) => s.replace(/^--(seed|dj)-/, '')));
  const tilts = rampTilts();
  assert.deepEqual(Object.keys(tilts).sort(), ['blue-yellow', 'one-hue', 'spectrum']);
  const spans = THEMES.flatMap((n) => {
    const [lit, rest, light, chroma] = ['--seed-lit', '--dj-rest-l', '--seed-light', '--dj-light-c'].map((k) => Number(seeds[n][k]));
    return Object.values(tilts).flatMap((tilt) => [0, 1].map((f) => Math.abs(Number(/oklch\(([\d.]+)/.exec(lightOf({ restL: rest, fullL: lit - 0.5 * tilt * light, chroma, hueLo: 0, hueHi: 0, tilt }, f))[1]) - rest)));
  });
  assert.ok(Math.abs(Math.max(...spans) - MOST_LIGHT_SPAN) < 1e-9, `${spans}`);
  assert.equal(Math.max(...THEMES.map((n) => Number(seeds[n]['--dj-light-c']))), MOST_LIGHT_C);
  assert.equal(EXT, 'io.github.chethandvg.patchdeck');
});

test('a QR code: error correction M raised while the version stays, L only where M fits no version, nothing past version 40 at L; its quiet zone is 4 modules', () => {
  const at = (n) => qrOf(`${BASE}#setup.b.${'A'.repeat(n - BASE.length - 9)}`);
  const small = at(60);
  assert.ok(!('error' in small) && ['M', 'Q', 'H'].includes(small.ecc), JSON.stringify(small));
  // 2331 bytes is the most version 40 holds at M; one more needs L, and 2953 is the most at L
  assert.deepEqual([at(2331), at(2953)].map((c) => ('error' in c ? 'error' : `${c.version}-${c.ecc}`)), ['40-M', '40-L']);
  assert.equal(at(2332).ecc, 'L', 'one byte more than version 40 holds at M: L, at the smallest version that holds it');
  assert.equal('error' in at(2954), true);
  assert.equal(QUIET, 4);
});

test('the QR reader\'s worker that cannot start fails every read that waits with the code "worker" (the panel says so), and the next read starts a new one; a module worker is found by ability', async (t) => {
  const made = [];
  const Fake = class {
    constructor(_url, options) {
      made.push(options.type);
      this.ended = false;
      setTimeout(() => this.onerror?.({ preventDefault() {} }));
    }
    postMessage() {}
    terminate() {
      this.ended = true;
    }
  };
  const was = globalThis.Worker;
  globalThis.Worker = /** @type {any} */ (Fake);
  t.after(() => (globalThis.Worker = was));
  const image = { data: new Uint8ClampedArray(4), width: 1, height: 1 };
  const reads = await Promise.allSettled([readQr(/** @type {any} */ (image)), readQr(/** @type {any} */ (image))]);
  assert.deepEqual(reads.map((r) => r.status === 'rejected' && /** @type {any} */ (r).reason.code), ['worker', 'worker']);
  await assert.rejects(readQr(/** @type {any} */ (image)), (e) => /** @type {any} */ (e).code === 'worker');
  assert.equal(made.length, 2, 'a new worker for the read after the failure');
  // by ability: a Worker that reads its type runs modules; one that does not, or none, does not (no camera then either)
  const nav = { mediaDevices: { getUserMedia() {} } };
  const of = (W) => capabilities(/** @type {any} */ ({ Worker: W, navigator: nav, isSecureContext: true }));
  const ignores = class { constructor() { throw new SyntaxError('no address'); } };
  assert.deepEqual([of(Fake).moduleWorker, of(Fake).camera, of(ignores).moduleWorker, of(ignores).camera, of(undefined).moduleWorker], [true, true, false, false, false]);
});

