// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The hardware controller's glue (src/control.js) in Node: what a controller or a MIDI keyboard holds down is let go, whatever
// happens before its own let-go comes. The real Control, Ports, PlayKeys, rig and hold key; the page is a stand-in: nodes that
// pass an event down from the stage to its target and up again, as a browser does, and a global page on which every other thing
// is there and does nothing (the design system's modules need one to load). The same on a real page: tests/browser/controller.mjs.
//   - Hold to talk held by a pad, and a pad of the desk, when Map mode starts or a control is picked
//   - in the visitor mode what the style sheet takes away is out of its reach, and what it works counts as a hand
//   - a note of a MIDI keyboard when it is unplugged beside a controller, when the controller is, and when a control is picked
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addModule } from '../../src/free.js';
import { madeInfo } from '../../src/instruments.js';
import { PlayKeys } from '../../src/play-keys.js';
import { Rig } from '../../src/rig.js';
import { FREE } from '../../src/setups.js';
import { install } from '../stand-in-midi.mjs';
import { sleep } from './node-engine.mjs';

/** Something of a page: any property of it is there, any call of it does nothing. @returns {any} */
const nothing = () => new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : key === 'length' ? 0 : nothing()), set: () => true, apply: () => nothing(), construct: () => nothing() });
class Watcher {
  observe() {}
}
class KeyboardEvent_ extends Event {
  constructor(type, { key, code }) {
    super(type, { cancelable: true });
    Object.assign(this, { key, code });
  }
}
for (const [name, value] of Object.entries({ document: nothing(), HTMLElement: class {}, customElements: { get() {}, define() {} }, matchMedia: nothing(), devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, getComputedStyle: nothing(), requestAnimationFrame: () => 0, addEventListener() {}, IntersectionObserver: Watcher, ResizeObserver: Watcher, MutationObserver: Watcher, KeyboardEvent: KeyboardEvent_, CSS: { escape: (s) => s } })) globalThis[name] ??= value;
const { Control } = await import('../../src/control.js');
const { holdKey } = await import('../../src/modules/hold.js');

/** A node of the stand-in desk: an event goes from the stage down to it (capture), then to it, and up only where it bubbles. */
class Node_ {
  isConnected = true;
  constructor(localName, parent = null, more = {}) {
    this.localName = localName;
    this.parent = parent;
    this.heard = [];
    Object.assign(this, more);
  }
  addEventListener(type, run, o) {
    this.heard.push({ type, run, capture: !!o?.capture });
  }
  removeEventListener(type, run, o) {
    this.heard = this.heard.filter((h) => h.type !== type || h.run !== run || h.capture !== !!o?.capture);
  }
  dispatchEvent(event) {
    let stopped = false;
    const e = { type: event.type, key: event.key, code: event.code, repeat: false, target: this, stopPropagation: () => (stopped = true), preventDefault() {} };
    const above = [];
    for (let n = this.parent; n; n = n.parent) above.unshift(n);
    const tell = (node, capture) => !stopped && node.heard.filter((h) => h.type === e.type && h.capture === capture).forEach((h) => h.run(e));
    above.forEach((n) => tell(n, true));
    [true, false].forEach((capture) => tell(this, capture));
    return true;
  }
  /** The nearest node, from this one up, that is what a list of element names and `is` names. @param {string} what */
  closest(what) {
    for (let n = this; n; n = n.parent) if (what.split(',').some((one) => [n.localName, n.is].includes(one.trim()))) return n;
    return null;
  }
  getAttribute() {
    return this.name;
  }
  toggleAttribute() {}
}

/** A desk with a controller module, the microphone, the pads and an instrument, and a controller beside a MIDI keyboard. */
async function page({ binds = [] } = {}) {
  const nav = {};
  const midi = install({ EventTarget, Event, DOMException, performance, navigator: nav });
  const keyboard = Object.assign(new EventTarget(), { type: 'input', id: 'a-keyboard', name: 'A keyboard', state: 'connected', onmidimessage: null });
  midi.access.inputs.set('a-keyboard', keyboard);
  const add = (s, type) => /** @type {any} */ (addModule(s, type));
  const rig = new Rig(['mic', 'pads', 'instrument', 'controller'].reduce(add, { ...FREE, modules: [{ id: 'master', type: 'master', phones: true }] }));
  const [mic, instrument] = /** @type {any[]} */ (['mic', 'instrument'].map((id) => rig.get(id)));
  rig.set('instrument', 'sound', 'organ-synth');
  instrument.info = madeInfo('organ-synth');
  rig.keys = new PlayKeys(rig, { midi: true });
  const stage = new Node_('dj-stage', null, { ownerDocument: new Node_('document') });
  const modules = Object.fromEntries(['mic', 'pads'].map((id) => [id, new Node_(`dj-${id}`, stage, { is: '.dj-module[module]', name: id, state: rig.get(id), label: id, parts: {} })]));
  const hold = (modules.mic.parts.hold = new Node_('dj-button', modules.mic, { name: 'hold', button: { click() {}, getAttribute: () => null }, text: 'Hold to talk' }));
  holdKey(hold, () => mic.hold(true), () => mic.hold(false));
  const cells = [];
  modules.pads.parts.pads = new Node_('dj-grid', modules.pads, { list: [{ name: 'Kick', button: new Node_('button') }], holdCell: (cell, on) => cells.push([cell, on]) });
  Object.assign(stage, { querySelector: (what) => modules[/module="([^"]+)"/.exec(what)?.[1]] ?? null, contains: () => true });
  const control = new Control({ rig, stage: /** @type {any} */ (stage), store: /** @type {any} */ ({ get: async () => null, put() {} }), caps: { midi: true }, nav });
  await control.connect();
  control.binds = binds;
  const strike = (note, on = true) => keyboard.onmidimessage({ data: Uint8Array.from([on ? 0x90 : 0x80, note, on ? 100 : 0]), timeStamp: 0 });
  const plug = async (what, on) => {
    if (what === midi) midi.plug(on);
    else {
      what.state = on ? 'connected' : 'disconnected';
      midi.access.dispatchEvent(new Event('statechange'));
    }
    await sleep(5);
  };
  const held = () => [...instrument.notes].filter(([, n]) => n.held).map(([note]) => note);
  return { midi, keyboard, rig, mic, instrument, control, hold, cells, strike, plug, held };
}
const bind = (number, to) => ({ from: { kind: 'note', channel: 1, number }, to });

test('Hold to talk held by a pad: let go with the pad, and at once when Map mode starts, where the pad letting go is not heard', async () => {
  const p = await page({ binds: [bind(36, { module: 'mic', part: 'hold' })] });
  p.midi.send([0x90, 36, 100]);
  assert.equal(p.mic.holding, true, 'the pad holds it');
  p.midi.send([0x80, 36, 0]);
  assert.equal(p.mic.holding, false, 'and lets it go');
  p.midi.send([0x90, 36, 100]);
  p.control.map(true);
  assert.equal(p.mic.holding, false, 'Map mode takes the keys: the voice is off');
  p.midi.send([0x80, 36, 0]);
  p.midi.send([0x90, 36, 100]);
  assert.equal(p.mic.holding, false, 'and no pad opens it there');
  p.midi.send([0x80, 36, 0]);
  p.control.map(false);
  p.midi.send([0x90, 36, 100]);
  assert.equal(p.mic.holding, true);
});

test('a pad of the desk that the controller holds in Map mode is let go as a control is picked; so is a note of a MIDI keyboard', async () => {
  const p = await page({ binds: [bind(40, { module: 'pads', part: 'pads', cell: 0 })] });
  p.control.map(true);
  p.midi.send([0x90, 40, 100]);
  p.midi.send([0x90, 60, 100]); // the controller's own keys, which no mapping has
  p.strike(64);
  assert.deepEqual([p.cells, p.held()], [[[0, true]], [60, 64]]);
  assert.ok(p.control.pick(p.hold), 'picked');
  assert.deepEqual([p.cells.at(-1), p.held()], [[0, false], []], 'the pick takes the messages from now on');
  p.midi.send([0x80, 40, 0]);
  p.midi.send([0x80, 60, 0]);
  assert.ok(p.control.picked, 'a key let go is no answer to the pick');
  assert.equal(p.cells.length, 2);
});

test('while visitors work the desk the controller presses no key that only the style sheet takes away (Unload, a sound of one\'s own); on the owner\'s desk it does; what it works is told as a hand, but no slider at rest that sends all the time', async () => {
  const p = await page({ binds: [bind(40, { module: 'pads', part: 'pads', cell: 0 }), { from: { kind: 'cc', channel: 1, number: 7 }, to: { module: 'pads', part: 'level' } }] });
  const { parts } = /** @type {any} */ (p.control.stage.querySelector('[module="pads"]'));
  const level = (parts.level = new Node_('dj-fader', parts.pads.parent, { min: 0, max: 1, value: 0.5, text: 'half', norm: (v) => v, set: (v) => void (level.value = v), checkVisibility: () => true, getAttribute: () => 'Level' }));
  let hands = 0;
  p.control.addEventListener('hand', () => (hands += 1));
  let seen = false;
  /** @type {any} */ (p.control.stage.querySelector('[module="pads"]')).parts.pads.checkVisibility = () => seen;
  const strike = () => {
    p.midi.send([0x90, 40, 100]);
    p.midi.send([0x80, 40, 0]);
    return p.cells.splice(0).length;
  };
  assert.equal(strike(), 2, 'a part folded away on the owner\'s own desk is worked still');
  p.rig.visitors = ['pads'];
  hands = 0;
  assert.deepEqual([strike(), hands], [0, 0]);
  seen = true;
  assert.deepEqual([strike(), hands], [2, 2], 'the pads change no control of the rig: this alone says that somebody is there');
  for (const v of [64, 65, 64, 65]) p.midi.send([0xb0, 7, v]);
  assert.deepEqual([Math.round(level.value * 127), hands], [65, 2], 'a fader worked');
});

test('a MIDI keyboard unplugged beside a controller lets go of what it held, and so does the controller; what another holds sounds on', async () => {
  const p = await page();
  assert.equal(p.control.ports.input.name, 'Stand-in controller');
  p.midi.send([0x90, 60, 100]);
  p.strike(60);
  p.strike(64);
  p.keyboard.onmidimessage({ data: Uint8Array.from([0xe0, 0, 96]), timeStamp: 0 });
  assert.ok(p.instrument.bend > 1);
  await p.plug(p.keyboard, false);
  assert.deepEqual([p.instrument.notes.get(64).held, p.instrument.bend], [false, 1], 'its note, and its wheel');
  await p.plug(p.keyboard, true);
  p.strike(67);
  p.midi.send([0x90, 62, 100]);
  await p.plug(p.midi, false);
  assert.deepEqual([p.control.ports.input.name, p.held()], ['A keyboard', [67]], 'the controller goes: only its own notes end');
  p.strike(67, false);
  assert.deepEqual(p.held(), []);
  // the sustain pedal of one keyboard holds nothing of the other
  await p.plug(p.midi, true);
  p.midi.send([0xb0, 64, 127]);
  p.strike(67);
  p.strike(67, false);
  assert.deepEqual(p.held(), []);
});

test('a key that was struck before its input got a mapping with the same note is let go all the same', async () => {
  const p = await page();
  p.strike(60);
  p.control.store = /** @type {any} */ ({ get: async () => ({ name: 'mine', binds: [bind(60, { module: 'pads', part: 'pads', cell: 0 })] }), put() {} });
  await p.plug(p.midi, false); // the keyboard is the controller now, with a mapping of its own
  assert.deepEqual([p.control.binds.length, p.held()], [1, [60]]);
  p.strike(60, false);
  assert.deepEqual(p.held(), []);
});
