// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The hardware controller without a page (src/midi.js, src/mapping.js, src/schema.js): every message form at
// its ends and middle, exactly; decoding; 14-bit pairs (once a move, in either order); pickup; what Map mode
// guesses, and that it reads a run of new values one way as a fader or knob; what a message does to each kind
// of screen control and what it refuses; the jog; the lights; the ports, with the stand-in MIDI device
// (tests/stand-in-midi.mjs); the mapping file through export and import, broken files each refused with its
// problem, and its schema against the checker's keywords and the written file.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { JOG_QUIET_MS, Jog, MOST_TICKS, PICKUP_NEAR, Pairs, Pickup, Ports, REFUSED, RELATIVE, abs14, abs7, decode, guess, guessForm, lightsOut, optionAt, pairValue, probeOf, route } from '../../src/midi.js';
import { FORMAT, MAPPING_SCHEMA, MOST_BINDS, check, fromFile, mappingOf, sourceWords, toFile } from '../../src/mapping.js';
import { check as checkSchema } from '../../src/schema.js';
import { install } from '../stand-in-midi.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('absolute forms: 7-bit, 14-bit and pitch bend give 0, exactly 0.5 and 1 at their ends and middle, and rise at every step', () => {
  assert.deepEqual([abs7(0), abs7(64), abs7(127)], [0, 0.5, 1]);
  for (let v = 1; v < 128; v++) assert.ok(abs7(v) > abs7(v - 1), `7-bit ${v}`);
  const pair = (msb, lsb) => abs14((msb << 7) | lsb);
  assert.deepEqual([pair(0, 0), pair(64, 0), pair(127, 127)], [0, 0.5, 1]);
  for (let v = 1; v < 16384; v++) assert.ok(abs14(v) > abs14(v - 1), `14-bit ${v}`);
  // pitch bend's bytes come fine half first: (0, 0), (0, 64) the middle, (127, 127) the top
  const bend = (lsb, msb) => abs14(decode([0xe0, lsb, msb]).value);
  assert.deepEqual([bend(0, 0), bend(0, 64), bend(127, 127)], [0, 0.5, 1]);
});

test('relative forms: ticks at the ends and the middle of each', () => {
  const at = (form, values) => values.map((v) => RELATIVE[form](v));
  assert.deepEqual(at('twos', [1, 63, 64, 65, 127]), [1, 63, -64, -63, -1]);
  assert.deepEqual(at('sign', [1, 63, 65, 127, 0, 64]), [1, 63, -1, -63, 0, 0]);
  assert.deepEqual(at('offset', [64, 65, 127, 63, 0]), [0, 1, 63, -1, -64]);
});

test('decode: a note-on of velocity 0 is a release, the channel comes from the status, and what no control takes is null', () => {
  assert.deepEqual(decode([0x93, 36, 0]), { type: 'note', channel: 4, number: 36, value: 0 });
  assert.deepEqual(decode([0x80, 36, 90]), { type: 'note', channel: 1, number: 36, value: 0 });
  assert.deepEqual(decode([0xbf, 7, 100]), { type: 'cc', channel: 16, number: 7, value: 100 });
  for (const bytes of [[0xf8, 0, 0], [0xf0, 0x7e, 0x7f, 0xf7], [0xa0, 36, 50], [0xd0, 50, 0], [0xc0, 5, 0], [0xb0, 123, 0], [0x90, 36]]) assert.equal(decode(bytes), null, bytes.join(' '));
});

test('14-bit pairs: a move works once, on the half that completes it, in either order, and never steps back; a 7-bit control mapped as a pair works on each coarse half', () => {
  /** The values a pair bind acts on, message by message (null: the half waits for its partner). */
  const run = (fineFirst, messages, p = new Pairs()) => messages.map(([number, value]) => pairValue(p.take(1, number, value), number >= 32, fineFirst));
  const v = (coarse, fine) => (coarse << 7) | fine;
  // coarse half first (MIDI 1.0's order), the coarse half sent again on every move: (64, 40), (64, 80), (64, 120)
  assert.deepEqual(run(false, [[0, 64], [32, 40], [0, 64], [32, 80], [0, 64], [32, 120]]), [v(64, 0), v(64, 40), null, v(64, 80), null, v(64, 120)], 'the first coarse half works alone only while no fine half has come');
  // coarse half first, sent only when it changes (MIDI 1.0 allows a fine half alone), across a coarse step
  assert.deepEqual(run(false, [[0, 64], [32, 10], [32, 20], [0, 65], [32, 0], [32, 5]]), [v(64, 0), v(64, 10), v(64, 20), null, v(65, 0), v(65, 5)]);
  // fine half first: (0, 65), (40, 65), (80, 65) end on the controller's own value
  assert.deepEqual(run(true, [[32, 0], [0, 65], [32, 40], [0, 65], [32, 80], [0, 65]]), [null, v(65, 0), null, v(65, 40), null, v(65, 80)]);
  // a 7-bit control mapped as a pair: no fine half ever comes, so each coarse half is a move
  assert.deepEqual(run(false, [[7, 1], [7, 2], [7, 3]]), [v(1, 0), v(2, 0), v(3, 0)]);
  // each channel and each pair keeps its own halves
  const p = new Pairs();
  run(false, [[32, 9]], p);
  assert.equal(pairValue(p.take(2, 0, 1), false, false), v(1, 0), 'channel 2 has heard no fine half');
  assert.equal(pairValue(p.take(1, 1, 1), false, false), v(1, 0), 'CC 1 has heard no fine half');
});

test('pickup: no move below the screen, caught within one step or on crossing, let go when a hand moved the screen', () => {
  const p = new Pickup();
  assert.equal(p.take(0.1, 0.5), false, 'far below');
  assert.equal(p.take(0.3, 0.5), false, 'still below');
  assert.equal(p.take(0.6, 0.5), true, 'crossed');
  p.left(0.6);
  assert.equal(p.take(0.62, 0.6), true, 'held while the screen is where it left it');
  p.left(0.62);
  assert.equal(p.take(0.65, 0.2), false, 'a hand moved the screen: let go');
  const near = new Pickup();
  assert.equal(near.take(0.5 + PICKUP_NEAR, 0.5), true, 'within one 7-bit step');
  assert.equal(new Pickup().take(0.5 + 2 * PICKUP_NEAR, 0.5), false, 'two steps away, first message');
  // a knob at its centre detent turned one notch either way catches a screen control at its middle; two notches do not
  assert.deepEqual([abs7(65), abs7(63), abs7(66), abs7(62)].map((n) => new Pickup().take(n, 0.5)), [true, true, false, false]);
});

test('guess: a relative form only on evidence (a value twice in a row, or a turn back that turns the ticks); a steady sweep of new values one way is absolute, also through the middle without 64; a shorter run one way is unsure (Map asks for one more turn); CC n then n+32 a pair, in its order; a note a key', () => {
  assert.equal(guessForm([20, 24, 31, 40, 52]), 'absolute');
  assert.equal(guessForm([1, 1, 127, 127, 1]), 'twos');
  assert.equal(guessForm([1, 2, 65, 65, 1]), 'sign');
  assert.equal(guessForm([65, 66, 63, 63]), 'offset');
  // a steady sweep (also an absolute knob turned through its middle without sending 64), a fader with big steps, a CC
  // key pressed and let go, a knob turned back on one side of 64: absolute
  for (const values of [[61, 63, 66, 68, 70], [50, 53, 57, 61, 65, 69, 73, 78], [70, 66, 62, 58], [61, 63, 64, 66, 68], [65, 66, 67], [10, 40, 90], [127, 0], [64, 65, 64, 65], [65, 66, 67, 66, 65]]) assert.equal(guessForm(values), 'absolute', values.join(' '));
  // too short to tell, one way, small ticks of some form: a knob turned two notches from its centre detent, a fader
  // from its end, a CC key held: unsure, Map asks for one more turn
  for (const values of [[65, 66], [63, 62], [65], [1, 2], [3], [127], [62, 66], [63, 65]]) assert.equal(guessForm(values), 'unsure', values.join(' '));
  // an endless knob: the same tick twice, or ticks both ways that fit one form
  for (const [values, form] of [[[1, 1, 1], 'twos'], [[1, 1], 'twos'], [[65, 65], 'offset'], [[1, 127, 1], 'twos'], [[127, 127], 'twos'], [[65, 63, 65], 'offset'], [[63, 62, 65, 66], 'offset'], [[65, 65, 65], 'offset']]) assert.equal(guessForm(values), form, values.join(' '));
  const cc = (number, value, channel = 1) => ({ type: 'cc', channel, number, value });
  assert.deepEqual(guess([cc(3, 64), cc(35, 10), cc(3, 65)]), { from: { kind: 'cc14', channel: 1, number: 3 } });
  assert.deepEqual(guess([cc(35, 10), cc(3, 64), cc(35, 20), cc(3, 64)]), { from: { kind: 'cc14', channel: 1, number: 3 }, first: 'fine' }, 'the fine half first');
  assert.deepEqual(guess([cc(35, 10), cc(35, 20), cc(3, 65), cc(35, 0)]), { from: { kind: 'cc14', channel: 1, number: 3 } }, 'a fine half alone, then the coarse: MIDI 1.0 order');
  assert.deepEqual(guess([{ type: 'note', channel: 2, number: 40, value: 100 }]), { from: { kind: 'note', channel: 2, number: 40 } });
  assert.deepEqual(guess([cc(16, 1), cc(16, 1), cc(16, 127)]), { from: { kind: 'cc', channel: 1, number: 16 }, form: 'twos' });
  assert.deepEqual(guess([cc(7, 10), cc(7, 20), cc(7, 30)]), { from: { kind: 'cc', channel: 1, number: 7 } });
  assert.deepEqual(guess([cc(30, 65), cc(30, 66)]), { from: { kind: 'cc', channel: 1, number: 30 }, unsure: true }, 'a knob turned two notches from its centre: one more turn tells');
  assert.deepEqual(guess([cc(30, 65), cc(30, 66), cc(30, 67)]), { from: { kind: 'cc', channel: 1, number: 30 } }, 'turned one notch more: a knob');
  assert.deepEqual(guess([cc(30, 61), cc(30, 63), cc(30, 66), cc(30, 68), cc(30, 70)]), { from: { kind: 'cc', channel: 1, number: 30 } }, 'a knob swept through its middle without sending 64');
});

test('route: every pairing of a hardware control and a screen control, and the three refusals with words', () => {
  const b = (kind, form) => ({ from: { kind, channel: 1, number: 1 }, ...(form && { form }), to: { module: 'm', part: 'p' } });
  const note = b('note');
  assert.deepEqual(route(note, 100, 'key'), { act: 'press', on: true });
  assert.deepEqual(route(note, 0, 'key'), { act: 'press', on: false });
  assert.deepEqual(route(note, 100, 'cell'), { act: 'press', on: true });
  assert.deepEqual(route(note, 100, 'power'), { act: 'press', on: true });
  assert.deepEqual(route(note, 100, 'choice'), { act: 'next' });
  assert.equal(route(note, 0, 'choice'), null);
  assert.deepEqual(route(note, 100, 'range'), { refuse: REFUSED.noteToRange });
  assert.deepEqual(route(note, 100, 'jog'), { refuse: REFUSED.noteToPlace });
  const knob = b('cc');
  assert.deepEqual(route(knob, 64, 'range'), { act: 'set', n: 0.5 });
  assert.deepEqual(route(knob, 127, 'choice'), { act: 'pick', n: 1 });
  assert.deepEqual(route(knob, 64, 'key'), { act: 'press', on: true });
  assert.deepEqual(route(knob, 63, 'cell'), { act: 'press', on: false });
  assert.deepEqual(route(knob, 64, 'jog'), { refuse: REFUSED.absoluteToPlace });
  assert.deepEqual(route(b('cc14'), 8192, 'range'), { act: 'set', n: 0.5 });
  assert.deepEqual(route(b('bend'), 16383, 'range'), { act: 'set', n: 1 });
  const encoder = b('cc', 'twos');
  assert.deepEqual(route(encoder, 127, 'range'), { act: 'step', ticks: -1 });
  assert.deepEqual(route(encoder, 3, 'jog'), { act: 'jog', ticks: 3 });
  assert.deepEqual(route(encoder, 3, 'choice'), { act: 'move', by: 1 });
  assert.deepEqual(route(encoder, 1, 'key'), { refuse: REFUSED.relativeToKey });
  assert.deepEqual(route(b('cc', 'offset'), 62, 'range'), { act: 'step', ticks: -2 });
  assert.deepEqual(route(b('cc', 'sign'), 66, 'range'), { act: 'step', ticks: -2 });
  // no message steps a slider more than MOST_TICKS, in any form; a jog takes its ticks whole
  assert.deepEqual([route(encoder, 64, 'range'), route(b('cc', 'offset'), 127, 'range'), route(b('cc', 'sign'), 127, 'range')], [{ act: 'step', ticks: -MOST_TICKS }, { act: 'step', ticks: MOST_TICKS }, { act: 'step', ticks: -MOST_TICKS }]);
  assert.deepEqual(route(encoder, 64, 'jog'), { act: 'jog', ticks: -64 });
  // Map mode tries a bind with a value that does not change the answer
  assert.deepEqual([probeOf({ kind: 'note' }), probeOf({ kind: 'cc' }), probeOf({ kind: 'bend' })], [127, 64, 8192]);
  assert.deepEqual([optionAt(0, 3), optionAt(0.5, 3), optionAt(1, 3), optionAt(0.99, 4)], [0, 1, 2, 3]);
});

test('jog: ticks at 0, 10 and 20 ms hold Faster, it lets go after 100 ms still, a reverse lets one go and holds the other; paused, 128 ticks are 4 beats', () => {
  const jog = new Jog();
  assert.deepEqual(jog.tick(1, true, 0), { release: 0, hold: 1 });
  assert.equal(jog.tick(2, true, 10), null);
  assert.equal(jog.tick(1, true, 20), null);
  assert.equal(jog.quiet(20 + JOG_QUIET_MS - 1), 0, 'not still long enough');
  assert.equal(jog.quiet(20 + JOG_QUIET_MS), 1, 'let go');
  assert.equal(jog.held, 0);
  jog.tick(1, true, 200);
  assert.deepEqual(jog.tick(-1, true, 210), { release: 1, hold: -1 });
  assert.equal(jog.quiet(210 + JOG_QUIET_MS), -1);
  const paused = new Jog(128);
  for (let i = 0; i < 128; i++) assert.equal(paused.tick(1, false, i), null);
  assert.equal(paused.beats(), 4);
  assert.equal(paused.beats(), 0, 'taken once');
  assert.equal(new Jog(512).tick(64, false, 0) ?? 0, 0);
});

test('lights: only what changed is sent, as a note-on or a control change, and a light whose bind is gone goes off', () => {
  const light = (kind, number, on) => ({ kind, channel: 2, number, on });
  const a = new Map([['n36', light('note', 36, false)], ['c20', light('cc', 20, true)]]);
  assert.deepEqual(lightsOut(new Map(), a), [[0x91, 36, 0], [0xb1, 20, 127]], 'all set at first');
  const b = new Map([['n36', light('note', 36, true)], ['c20', light('cc', 20, true)]]);
  assert.deepEqual(lightsOut(a, b), [[0x91, 36, 127]], 'only the change');
  assert.deepEqual(lightsOut(b, b), [], 'no change, nothing sent');
  assert.deepEqual(lightsOut(b, new Map([['c20', light('cc', 20, true)]])), [[0x91, 36, 0]], 'removed: off');
  assert.deepEqual(lightsOut(b, new Map()), [[0x91, 36, 0], [0xb1, 20, 0]], 'all off when every bind is gone');
});

test('ports, with the stand-in: the remembered input or else the first, unplug and plug again, the output of the same name or no lights', () => {
  const g = { EventTarget, Event, performance, DOMException };
  const midi = install(g);
  const heard = [];
  const ports = new Ports(midi.access, { want: 'Another controller', listen: (data) => heard.push([...data]) });
  assert.equal(ports.input?.name, 'Stand-in controller', 'the remembered one is not there: the first');
  assert.equal(ports.output?.name, 'Stand-in controller');
  midi.send([0x90, 36, 100]);
  assert.deepEqual(heard, [[0x90, 36, 100]]);
  let changes = 0;
  ports.addEventListener('change', () => (changes += 1));
  midi.plug(false);
  assert.equal(ports.input, null);
  assert.equal(midi.send([0x90, 36, 0]), false, 'nothing comes from an unplugged controller');
  midi.plug(true);
  assert.equal(ports.input?.name, 'Stand-in controller');
  midi.send([0xb0, 7, 1]);
  assert.deepEqual(heard.at(-1), [0xb0, 7, 1], 'it works again after plugging back in');
  assert.equal(changes, 2);
  ports.send([0x90, 36, 127]);
  assert.deepEqual(midi.sent, [[0x90, 36, 127]], 'a light reaches the output of the same name');
  const dark = install({ EventTarget, Event, performance, DOMException }, { lights: false });
  const alone = new Ports(dark.access, { want: 'Stand-in controller', listen: () => {} });
  assert.equal(alone.input?.name, 'Stand-in controller', 'the remembered input');
  assert.equal(alone.output, null, 'no output of the same name: no lights');
  alone.send([0x90, 1, 127]);
});

/** A file with every kind of bind. */
const every = () => mappingOf(
  [
    { from: { kind: 'note', channel: 1, number: 36 }, to: { module: 'deck:A', part: 'play' } },
    { from: { kind: 'cc', channel: 1, number: 7 }, to: { module: 'ch:A', part: 'level' }, lights: false },
    { from: { kind: 'cc', channel: 2, number: 16 }, form: 'twos', to: { module: 'deck:B', part: 'jog' }, turn: 600 },
    { from: { kind: 'cc', channel: 2, number: 17 }, form: 'sign', to: { module: 'fx:1', part: 'amount' } },
    { from: { kind: 'cc', channel: 2, number: 18 }, form: 'offset', to: { module: 'cross', part: 'curve' } },
    { from: { kind: 'cc14', channel: 3, number: 31 }, to: { module: 'deck:A', part: 'tempo' } },
    { from: { kind: 'cc14', channel: 3, number: 30 }, first: 'fine', to: { module: 'deck:B', part: 'tempo' } },
    { from: { kind: 'bend', channel: 16 }, to: { module: 'cross', part: 'value' } },
    { from: { kind: 'note', channel: 10, number: 0 }, to: { module: 'pads', part: 'pads', cell: 15 } },
    { from: { kind: 'note', channel: 10, number: 127 }, to: { module: 'eq:A', part: 'power' } },
  ],
  { name: 'My controller', port: 'Stand-in controller' },
);

test('a mapping with every kind of bind goes through export and import unchanged', () => {
  const file = every();
  assert.deepEqual(check(file), []);
  const text = toFile(file.binds, file);
  assert.ok(text.endsWith('}\n') && !text.includes('\r'));
  const back = fromFile(text);
  assert.deepEqual(back.problems, []);
  assert.deepEqual(back.file, file);
  assert.equal(back.file.format, FORMAT);
  assert.deepEqual(sourceWords(file.binds[5].from), 'CC 31 and 63, channel 3');
});

test('broken mapping files are each refused with their problem named', () => {
  const broken = [
    ['no format', (f) => delete f.format, 'has no "format"'],
    ['version 2', (f) => (f.version = 2), 'version should be 1'],
    ['channel 0', (f) => (f.binds[0].from.channel = 0), 'binds[0].from.channel is 0: the least is 1'],
    ['channel 17', (f) => (f.binds[0].from.channel = 17), 'binds[0].from.channel is 17: the most is 16'],
    ['number 128', (f) => (f.binds[1].from.number = 128), 'binds[1].from.number is 128: the most is 127'],
    ['cc14 number 32', (f) => (f.binds[5].from.number = 32), 'binds[5].from.number is 32: the most is 31'],
    ['an unknown form', (f) => (f.binds[2].form = 'fast'), 'binds[2].form should be one of'],
    ['an extra property', (f) => (f.binds[0].colour = 'red'), 'binds[0] has an unknown property "colour"'],
    ['513 binds', (f) => (f.binds = Array.from({ length: MOST_BINDS + 1 }, () => f.binds[0])), 'binds has 513 items: at most 512'],
    ['a module id with a space', (f) => (f.binds[0].to.module = 'deck A'), 'binds[0].to.module ("deck A") is not in the right form'],
    ['a channel-mode control change (120 to 127), which no control sends', (f) => (f.binds[1].from.number = 123), 'binds[1].from.number is 123: the most is 119'],
    ['a pair\'s order on a control change', (f) => (f.binds[1].first = 'fine'), 'binds[1].from.kind should be "cc14"'],
    ['an extra property named as one every object has', (f) => (f.binds[0].to.toString = { evil: 1 }), 'binds[0].to has an unknown property "toString"'],
  ];
  for (const [what, spoil, words] of broken) {
    const file = every();
    spoil(file);
    const { file: read, problems } = fromFile(JSON.stringify(file));
    assert.equal(read, null, what);
    assert.ok(problems.some((p) => p.includes(words)), `${what}: ${JSON.stringify(problems)}`);
  }
  assert.deepEqual(fromFile('{ not json').problems, ['the file is not JSON: it is not a mapping']);
  // a key named __proto__ (JSON makes it the object's own) is unknown too, and a required name every object has is still required
  const proto = fromFile(JSON.stringify(every()).replace('"format"', '"__proto__":{"evil":1},"format"'));
  assert.ok(proto.file === null && proto.problems.includes('the file has an unknown property "__proto__"'), JSON.stringify(proto.problems));
  assert.deepEqual(checkSchema({ type: 'object', required: ['constructor'], properties: { constructor: { type: 'string' } } }, {}), ['the file has no "constructor"']);
  assert.ok(check({ ...every(), binds: [{ from: { kind: 'note', channel: 1, number: 1 }, form: 'twos', to: { module: 'm', part: 'p' } }] }).some((p) => p.includes('binds[0].from.kind should be "cc"')), 'a form only on a control change');
});

test('the mapping schema uses only the checker\'s keywords, and schema/mapping.schema.json is what src/ gives', () => {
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
  walk(MAPPING_SCHEMA, 'schema');
  assert.deepEqual(unknown, []);
  assert.equal(readFileSync(`${root}schema/mapping.schema.json`, 'utf8'), `${JSON.stringify(MAPPING_SCHEMA, null, 2)}\n`);
  execFileSync(process.execPath, ['scripts/schema.mjs', '--check'], { cwd: root, stdio: 'pipe' });
});
