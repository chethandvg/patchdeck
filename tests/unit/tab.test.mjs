// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The tab input (kind "tab"), a pad's own sound from the microphone, and the locked highest level.
//   - on the desk (src/free.js): it takes a deck's letter as an outside input does; where the browser cannot give a tab's sound
//     the Add list says so; a kept desk never holds an open one;
//   - opening (src/inputs.js, with a stand-in for the browser): the dialog at every opening, no device kept, why it did not open;
//   - the one rule (src/tabs.js), each way for each who would take a sound: the recorder, the mix to a guest (link/host.js), the
//     phones that play along (event/speakers.js), the looper, a pad's own take; and after a tab input closed, on the real engine,
//     for as long as the desk's echo still gives back its sound;
//   - src/own-take.js with a stand-in microphone: the silence before the sound is cut, the longest sound, what ends it, kept or not;
//   - src/level-limit.js and the real engine (WebAssembly, in Node): a locked level holds for every hand and whatever is boosted
//     before the master, the headphones too; its code is kept as a salted hash.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainOf } from '@chethandvg/design-system/core.js';
import { LIMITER_CEILING_DB } from '@chethandvg/web-audio-kit/table.js';
import { LEVEL_KEY, TABLE, capabilities, engineLimits } from '../../src/device.js';
import { HostSpeakers } from '../../src/event/speakers.js';
import { addModule, addable, freeOf, fromSaved, itemWords, problemsOf, toSaved } from '../../src/free.js';
import { Inputs, whyClosed } from '../../src/inputs.js';
import { CODE_LEAST, LevelLimit, mostGain } from '../../src/level-limit.js';
import { Hands } from '../../src/link/desk.js';
import { Host } from '../../src/link/host.js';
import { moduleWords } from '../../src/names.js';
import { OwnTake, cutStart } from '../../src/own-take.js';
import { Rig, inputsOf, removeModule } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { tabRule } from '../../src/tabs.js';
import { across, dbOf, desk, largestPeak, rmsOf, tone, until } from './node-engine.mjs';

// The recorder speaks through the design system, which looks at the page as it loads: a page with nothing on it stands in for one.
const nothing = () => new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : key === 'length' ? 0 : nothing()), set: () => true, apply: () => nothing(), construct: () => nothing() });
class Watcher {
  observe() {}
}
for (const [name, value] of Object.entries({ document: nothing(), HTMLElement: class {}, customElements: { get() {}, define() {} }, matchMedia: nothing(), devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, getComputedStyle: nothing(), requestAnimationFrame: () => 0, addEventListener() {}, IntersectionObserver: Watcher, ResizeObserver: Watcher, MutationObserver: Watcher })) globalThis[name] ??= value;
const { Recorder } = await import('../../src/recorder.js');

const SR = 48000;
const ROW = TABLE.standard;
const STANDARD = engineLimits(ROW, SR);
const settled = () => new Promise((r) => setTimeout(r, 5));
/** The free desk of level 2 with a tab input in deck C's place, the pads and the looper. */
const TABBED = ['pads', 'looper', 'tab'].reduce((s, type) => /** @type {any} */ (addModule(s, type)), /** @type {any} */ (freeOf(setupOf(2))));

// --- on the desk ---------------------------------------------------------------------------------------------------

test('a tab input takes a free letter with its place on the crossfader, as an outside input does; a browser that cannot give a tab\'s sound has it in the Add list with why; past the device\'s live inputs the newest leaves', () => {
  const before = freeOf(setupOf(6));
  const offer = (s, caps, limits = STANDARD) => addable(s, limits, caps).find((i) => i.type === 'tab');
  assert.deepEqual([offer(before, { tabSound: true }).ok, itemWords(offer(before, { tabSound: true })).name], [true, 'Tab input C']);
  assert.deepEqual(itemWords(offer(before, { tabSound: false })), { name: 'Tab input', why: 'This browser cannot give a page the sound of another tab.' });
  const s = addModule(before, 'tab');
  assert.deepEqual([problemsOf(s), s.modules.find((m) => m.type === 'crossfader').left, inputsOf(s.modules.find((m) => m.id === 'eq:C'))], [[], ['ch:A', 'ch:C'], ['tab:C']]);
  assert.equal(moduleWords('tab:C'), 'Tab input C');
  assert.equal(itemWords(addable(/** @type {any} */ (removeModule(s, 'eq:C')), STANDARD).find((i) => i.type === 'eq'), 'EQ').name, 'EQ for tab input C');
  assert.deepEqual(removeModule(s, 'tab:C').modules.map((m) => m.id).sort(), before.modules.map((m) => m.id).sort());
  assert.ok(problemsOf({ modules: [...s.modules, { id: 'line:C', type: 'line', deck: 'C' }] }).includes('letter C names more than one source'));
  // kept: neither open nor heard; two live inputs of two kinds share the device's room
  const rig = new Rig(addModule(s, 'line'));
  rig.set('tab:C', 'hear', true);
  rig.set('tab:C', 'level', 0.4);
  rig.get('tab:C').live = { ...rig.get('tab:C').live, state: 'open' };
  const file = JSON.parse(JSON.stringify(toSaved(rig)));
  assert.deepEqual(file.modules.find((m) => m.id === 'tab:C').controls, { level: 0.4 });
  const back = fromSaved(file, STANDARD);
  assert.deepEqual([back.dropped, new Rig(back.setup).get('tab:C').live.state, new Rig(back.setup).get('tab:C').controls.hear], [[], 'closed', false]);
  assert.deepEqual(fromSaved(file, { ...STANDARD, inputs: 1 }).dropped.map((d) => d.id), ['line:D', 'eq:D', 'filter:D', 'ch:D']);
});

test('the browser is judged by what it can do: getDisplayMedia alone is no sign of a tab\'s sound', () => {
  const g = (known, ask = true) => ({ navigator: { mediaDevices: { getSupportedConstraints: () => known, ...(ask && { getDisplayMedia: () => {} }) } } });
  assert.deepEqual([g({ suppressLocalAudioPlayback: true }), g({ echoCancellation: true }), g({ suppressLocalAudioPlayback: true }, false), {}].map((x) => capabilities(x).tabSound), [true, false, false, false]);
});

// --- opening -------------------------------------------------------------------------------------------------------

/** A desk with a tab input, the pads and the looper, and the page's inputs with a stand-in for the browser; everything taken down. */
function page({ fails = null, tabs = true } = {}) {
  const asked = [];
  const said = [];
  const tracks = [];
  const kept = new Map();
  const rig = new Rig(TABBED);
  const inputs = new Inputs({
    rig,
    ctx: /** @type {any} */ ({ baseLatency: 0.01, outputLatency: 0.02 }),
    row: ROW,
    start: async () => ({ follow: async () => {}, portOf: () => 0, engine: { input: async (_port, source) => void asked.push(source ? 'fed' : 'off') } }),
    say: (text) => said.push(text),
    tabs,
    open: /** @type {any} */ (async (_ctx, kind, options) => {
      asked.push(kind, options);
      if (fails) throw fails;
      const track = Object.assign(new EventTarget(), { label: 'Tab audio' });
      tracks.push(track);
      return { source: {}, stream: { getAudioTracks: () => [track] }, applied: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, suppressLocalAudioPlayback: true }, stop: () => asked.push('stopped') };
    }),
    find: async () => [{ id: 'usb', name: 'USB' }],
    session: () => 'absent',
    store: /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }),
    g: Object.assign(new EventTarget(), { navigator: {} }),
  });
  /** @type {any} */ (rig).inputs = inputs;
  return { rig, inputs, asked, said, tracks, kept, tab: /** @type {any} */ (rig.get('tab:C')) };
}

test('a tab is asked for by Open alone, at every opening anew, with no device to choose or to keep; closed by the browser\'s own sign it says so', async () => {
  const p = page();
  await p.inputs.open('tab:C');
  assert.deepEqual([p.asked, p.tab.live.state, p.kept.size, p.said], [['tab', {}, 'fed'], 'open', 0, ['Tab input C open.']]);
  p.tracks[0].dispatchEvent(new Event('ended'));
  await settled();
  assert.deepEqual([p.tab.live.state, p.tab.live.why, p.asked.slice(3)], ['closed', 'The tab was closed, or sharing it was ended.', ['off', 'stopped']]);
  await p.inputs.open('tab:C');
  assert.deepEqual(p.asked.slice(5, 7), ['tab', {}], 'nothing of the first pick is remembered');
});

test('a tab that does not open says why, in its own words', async () => {
  const refused = (code) => Object.assign(new Error('x'), { code, values: {} });
  for (const [code, words] of [['input-refused', /Nothing was shared/], ['input-silent', /without its sound/], ['input-not-tab', /window or a screen/], ['input-absent', /cannot give a page/], ['input-unusable', /another sample rate/], ['input-missing', /did not open/]]) assert.match(whyClosed(refused(code), 'tab'), words, code);
  assert.match(whyClosed(Object.assign(new Error('x'), { code: 'input-missing', values: { reason: 'InvalidStateError' } }), 'tab'), /only for a press on this page/, 'a key of a hardware controller');
  const p = page({ fails: refused('input-silent') });
  await p.inputs.open('tab:C');
  assert.deepEqual([p.tab.live.state, p.inputs.active], ['closed', false]);
  assert.match(p.tab.live.why, /shared without its sound/);
});

// --- the one rule, both ways -----------------------------------------------------------------------------------------

/**
 * Opens the tab input while `runs` holds, then once it has ended: refused in words with nothing asked of the browser, then open.
 * @param {ReturnType<typeof page>} p @param {RegExp} words @param {() => void} ends
 */
async function waitsFor(p, words, ends) {
  await p.inputs.open('tab:C');
  assert.deepEqual([p.asked, p.tab.live.state], [[], 'closed'], 'the browser is not asked');
  assert.match(p.tab.live.why, words);
  assert.deepEqual(p.said, [p.tab.live.why]);
  ends();
  await p.inputs.open('tab:C');
  assert.equal(p.tab.live.state, 'open', 'once it has ended');
  await p.inputs.close('tab:C');
}

test('the recorder does not record while a tab input is open, or being opened, and a tab input waits for a take', async () => {
  const p = page();
  const recorder = /** @type {any} */ (p.rig).recorder = new Recorder({ row: ROW, caps: { privateFiles: true, audioWorklet: true }, worker: () => assert.fail('nothing is written') });
  recorder.device = { syncFiles: true };
  recorder.attach(/** @type {any} */ ({ engine: { on: () => {} }, ctx: new EventTarget() }), p.rig);
  assert.equal(recorder.can('f32'), '');
  const opening = p.inputs.open('tab:C');
  assert.match(recorder.can('f32'), /never recorded: close it to record/, 'while the dialog is open');
  await opening;
  for (const format of ['f32', 's16', 'small']) await assert.rejects(recorder.start(format), (err) => /** @type {any} */ (err).plain && /never recorded/.test(/** @type {any} */ (err).message), format);
  assert.equal(recorder.state.recording, false);
  await p.inputs.close('tab:C');
  assert.equal(recorder.can('f32'), '');
  Object.assign(p, { asked: Object.assign(p.asked, { length: 0 }), said: Object.assign(p.said, { length: 0 }) });
  recorder.state.recording = true;
  await waitsFor(p, /stays closed while a take is recorded/, () => (recorder.state.recording = false));
});

test('a guest does not get the mix while a tab input is open, and is told why; it comes once it is closed; a tab input waits while a guest hears', async () => {
  const p = page();
  let mixes = 0;
  const host = new Host({ rig: p.rig, row: ROW, base: 'https://example.test/', mix: /** @type {any} */ (() => ((mixes += 1), { track: 'the mix', stop: () => {} })) });
  /** @type {any} */ (p.rig).event = { host };
  const played = [];
  const told = [];
  const place = /** @type {any} */ ({ id: 'g1', state: 'in', let: true, wants: true, sound: 'off', role: 'listen', modules: new Map(), muted: false, record: false, peer: { play: (track) => played.push(track), send: (text) => told.push(JSON.parse(text).sound), end: () => {} } });
  await p.inputs.open('tab:C');
  host.places.set('g1', place);
  host.soundOn(); // the guest has asked to listen
  assert.deepEqual([place.sound, mixes, host.mix, played, told], ['held', 0, null, [null], ['held']]);
  await p.inputs.close('tab:C');
  assert.deepEqual([place.sound, mixes, played.at(-1), told.at(-1)], ['on', 1, 'the mix', 'on'], 'closed: the guest hears the host');
  p.asked.length = p.said.length = 0;
  await waitsFor(p, /stays closed while a guest hears the mix/, () => {
    place.wants = false;
    host.soundOn();
  });
  host.listeners.abort();
});

test('no phone plays along while a tab input is open, and a tab input waits while they do', async () => {
  const p = page();
  const host = Object.assign(new EventTarget(), { rig: p.rig, guests: [], hush: () => {}, say: () => {} });
  /** @type {any} */ (p.rig).event = { host };
  const speakers = new HostSpeakers({ host: /** @type {any} */ (host), row: ROW, name: 'This device' });
  const voice = () => /** @type {any} */ (Object.assign(new EventTarget(), { own: { ms: 0, why: '', checked: true }, end: () => {} }));
  await p.inputs.open('tab:C');
  assert.match(speakers.held, /never sent on: close it before phones play along/);
  speakers.start(voice());
  assert.deepEqual([speakers.open, speakers.voice], [false, null]);
  await p.inputs.close('tab:C');
  assert.equal(speakers.held, '');
  speakers.start(voice());
  assert.equal(speakers.open, true);
  p.asked.length = p.said.length = 0;
  await waitsFor(p, /stays closed while phones play along/, () => speakers.end());
  speakers.close();
});

test('the looper takes nothing while a tab input is open, and a tab input waits for its take; a loop that is only heard is in nobody\'s way', async () => {
  const p = page();
  const looper = /** @type {any} */ (p.rig.get('looper'));
  await p.inputs.open('tab:C');
  const layers = looper.layers.length;
  for (const act of ['record', 'overdub']) assert.match(looper[act](), /the looper takes nothing while it is/, act);
  assert.equal(looper.layers.length, layers);
  await p.inputs.close('tab:C');
  p.asked.length = p.said.length = 0;
  assert.ok(looper.layers.every((l) => l.state === 'heard'), 'a loop plays');
  assert.equal(tabRule(p.rig), '');
  assert.match(looper.overdub(), /layer 3 records/);
  await waitsFor(p, /stays closed while the looper records/, () => looper.undo());
});

test('on the real engine: after a tab input closed nobody gets the desk\'s sound until its last echo is 60 dB down, then the guest who listens has it by itself; without an effect it is at once', async (t) => {
  for (const [effect, amount, time, engaged, most] of /** @type {[string, number, number, boolean, number][]} */ ([['echo', 1, 2, true, 30], ['echo', 0.5, 0.5, true, 3.5], ['reverb', 0.2, 0.25, true, 1.25], ['echo', 0.5, 0.5, false, 0]])) {
    const d = await desk(/** @type {any} */ (addModule(removeModule(freeOf(setupOf(6)), 'deck:B') ?? freeOf(setupOf(6)), 'tab')));
    try {
      const { rig, sound, engine } = d;
      const id = [...rig.modules.values()].find((m) => m.type === 'tab').id;
      const inputs = /** @type {any} */ (rig).inputs = new Inputs({ rig, ctx: /** @type {any} */ (sound.ctx), row: ROW, start: async () => sound, say: () => {}, open: /** @type {any} */ (async () => ({ source: { sample: (i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / SR) }, stream: { getAudioTracks: () => [new EventTarget()] }, applied: {}, stop: () => {} })), find: async () => [], session: () => 'absent', store: null, g: new EventTarget() });
      const host = new Host({ rig, row: ROW, base: 'https://example.test/', mix: /** @type {any} */ (() => ({ track: 'the mix', stop: () => {} })) });
      /** @type {any} */ (rig).event = { host };
      host.places.set('g1', /** @type {any} */ ({ id: 'g1', state: 'in', let: true, wants: true, sound: 'off', role: 'listen', modules: new Map(), muted: false, record: false, peer: { play: () => {}, send: () => {}, end: () => {} } }));
      const sent = () => host.guests[0].sound;
      await inputs.open(id);
      rig.set(id, 'hear', true);
      rig.set('cross', 'value', 0.5);
      for (const [control, value] of Object.entries({ effect, amount, time, engaged })) rig.set('fx:1', control, value);
      const from = engine.frame;
      await until(() => engine.frame > from + 3 * SR, 8000, 'the tab to sound');
      const loud = largestPeak(engine.samples(0), engine.frame - SR / 2, engine.frame);
      assert.ok(loud > 0.1, `the tab is heard: ${loud}`);
      const shut = engine.frame;
      const closing = inputs.close(id);
      assert.deepEqual([sent(), tabRule(rig, 'record') !== ''], ['held', true], 'in the moment it closes');
      await closing;
      const closed = engine.frame;
      if (most) {
        assert.equal(sent(), 'held');
        assert.match(tabRule(rig, 'record'), /last echo/);
      }
      await until(() => tabRule(rig, 'record') === '', 20000, 'the echo to ring out');
      const free = engine.frame;
      await until(() => sent() === 'on', 2000, 'the guest to have the mix, by itself'); // looked at now and again, by the page's clock
      await until(() => engine.frame > free + SR, 8000, 'the sound after it');
      const x = engine.samples(0);
      const left = dbOf(largestPeak(x, free, free + SR) / loud);
      const waited = ((free - closed) / SR) * (rig.bpm / 60);
      t.diagnostic(`${effect}, amount ${amount}, time ${time}, ${engaged ? 'on' : 'off'}: held for ${waited.toFixed(1)} beats, then ${left.toFixed(1)} dB of it`);
      assert.ok(left < -59, `what is left is ${left} dB`);
      assert.ok(waited < most + 1.5, `held for ${waited} beats`);
      // a tenth of a second after the press the tab itself is silent; `closed` is read later still on a busy machine, when a short reverb is gone
      if (most) assert.ok(largestPeak(x, shut + SR / 10, shut + SR * 0.6) > loud / 100, `the ${effect} was there`);
      host.listeners.abort();
    } finally {
      d.close();
    }
  }
});

test('an echo made longer after the tab input closed is waited for as it is now; while the sound is stopped nothing rings out', async () => {
  const p = page();
  const ctx = Object.assign(p.inputs.ctx, { currentTime: 0 });
  p.rig.load(/** @type {any} */ (addModule(p.rig.current(), 'fx')));
  p.rig.bpm = 120;
  await p.inputs.open('tab:C');
  p.rig.set('fx:1', 'engaged', true); // half a beat, half the amount: seven times half a beat
  await p.inputs.close('tab:C');
  ctx.currentTime = 1;
  assert.equal(p.inputs.rings, true);
  p.rig.set('fx:1', 'amount', 1);
  p.rig.set('fx:1', 'time', 2);
  ctx.currentTime = 15;
  assert.match(tabRule(p.rig, 'own'), /last echo/, 'fifteen repeats of two beats');
  await settled();
  assert.equal(p.inputs.rings, true, 'no time went by for the sound');
  ctx.currentTime = 17;
  assert.deepEqual([p.inputs.rings, tabRule(p.rig, 'own')], [false, '']);
});

// --- a pad's own sound -----------------------------------------------------------------------------------------------

/** A stand-in microphone that hears `x` piece by piece, faster than time; and the pads' take of it. */
function mic(p, { fails = null } = {}) {
  const say = [];
  const puts = [];
  const took = { stopped: 0, ear: /** @type {any} */ (null), takes: true, asked: 0, clock: /** @type {{ act: () => void, ms: number } | null} */ (null) };
  const own = new OwnTake({
    rig: p.rig, ctx: /** @type {any} */ ({ sampleRate: SR }), row: ROW, say: (text) => say.push(text),
    start: async () => ({ wasm: {} }),
    put: async (...args) => (puts.push(args), took.takes),
    open: /** @type {any} */ (async ({ part, most }) => {
      took.asked += 1;
      if (fails) throw fails;
      const heard = [];
      const room = Math.ceil((most * SR) / ROW.tapFrames) * ROW.tapFrames; // what openEar keeps, and tells of (ear.js)
      const ear = {
        most,
        track: new EventTarget(),
        /** @param {Float32Array} x */
        hears(x) {
          for (let i = 0; i < x.length && heard.length < room; i += ROW.tapFrames) {
            const mono = x.subarray(i, i + ROW.tapFrames);
            heard.push(...mono);
            part(Float32Array.from({ length: 2 * mono.length }, (_, k) => mono[k >> 1]));
          }
        },
        stop: async () => ((took.stopped += 1), { x: Float32Array.from(heard), rate: SR, first: 0 }),
      };
      return (took.ear = ear);
    }),
    g: Object.assign(new EventTarget(), { setTimeout: (act, ms) => void (took.clock = { act, ms }) }),
  });
  /** @type {any} */ (p.rig).own = own;
  return { own, say, puts, took };
}
/** `wait` seconds of a quiet room, then a hit of `long` seconds. */
const clap = (wait, long, level = 0.5) => Float32Array.from({ length: Math.round((wait + long) * SR) }, (_, i) => (i < wait * SR ? 0.0005 * Math.sin(i * 1.7) : level * Math.sin(i * 0.3)));

test('the silence before a sound is cut, a hundredth of a second before it kept and faded in; what holds no sound gives nothing', () => {
  const cut = cutStart(clap(1.5, 0.4), SR);
  assert.ok(Math.abs(cut.length / SR - 0.41) <= 0.011, `${cut.length / SR} s`);
  assert.equal(Math.abs(cut[0]), 0);
  assert.ok(largestPeak(cut, 0, 240) < 0.001 && largestPeak(cut, 1200, 4800) > 0.49);
  const now = cutStart(clap(0, 0.2), SR);
  assert.equal(now.length, 0.2 * SR, 'a sound at once loses nothing');
  assert.deepEqual([cutStart(clap(1, 0), SR), cutStart(new Float32Array(0), SR)], [null, null]);
});

test('a pad\'s own sound: the microphone opens by the press and closes as the take ends, by the second press or at the longest sound; heard, kept on a pad, or thrown away', async () => {
  const p = page();
  const m = mic(p);
  await m.own.record('pads');
  assert.deepEqual([m.own.state, m.own.taking, m.say.at(-1)], ['recording', true, 'The microphone is open: 8.00 s at most. Press Record again to end it.']);
  assert.ok(m.took.ear.most > ROW.soundSeconds, 'the wait before the sound has room of its own');
  m.took.ear.hears(clap(2, 0.5));
  assert.ok(Math.abs(m.own.seconds - 0.5) < 0.1, `the time counts from the sound: ${m.own.seconds}`);
  await m.own.stop();
  assert.deepEqual([m.own.state, m.own.taking, m.took.stopped], ['made', false, 1]);
  assert.ok(Math.abs(m.own.seconds - 0.51) < 0.011, `${m.own.seconds}`);
  // a pad that is busy leaves it here; then it is kept
  m.took.takes = false;
  await m.own.keep(18, 'Mine 3');
  assert.equal(m.own.state, 'made');
  m.took.takes = true;
  await m.own.keep(18, 'Mine 3');
  assert.deepEqual([m.puts.length, m.puts[1].slice(0, 3), m.puts[1][3].channels.length, m.own.state, m.own.sound], [2, ['pads', 18, 'Mine 3'], 1, 'idle', null]);
  // the longest sound ends it by itself
  await m.own.record('pads');
  m.took.ear.hears(clap(1, ROW.soundSeconds + 2));
  await until(() => m.own.state === 'made', 2000, 'the take to end by itself');
  assert.equal(m.own.sound.channels[0].length, ROW.soundSeconds * SR);
  m.own.drop('Thrown away.');
  assert.deepEqual([m.own.state, m.own.sound, m.puts.length, m.took.stopped], ['idle', null, 2, 2]);
});

test('a take ends, the microphone with it, when nothing is heard, when it is unplugged, when its pads are switched off or leave, and when it is thrown away while the browser asks; a refusal is said', async () => {
  const p = page();
  const m = mic(p);
  await m.own.record('pads');
  m.took.ear.hears(clap(ROW.soundSeconds + 1, 0));
  await until(() => m.own.state === 'idle', 2000, 'the silence to end it');
  assert.deepEqual([m.say.at(-1), m.took.stopped], ['No sound was heard, so nothing was kept. The microphone is closed.', 1]);
  await m.own.record('pads');
  m.took.ear.hears(clap(0, 0.3));
  m.took.ear.track.dispatchEvent(new Event('ended'));
  await until(() => m.own.state === 'made', 2000, 'the unplugged microphone to end it');
  await m.own.record('pads');
  p.rig.power('pads', false);
  assert.deepEqual([m.own.state, m.took.stopped], ['idle', 3]);
  p.rig.power('pads', true);
  await m.own.record('pads');
  p.rig.load(/** @type {any} */ (removeModule(p.rig.current(), 'pads')));
  assert.deepEqual([m.own.state, m.took.stopped], ['idle', 4]);
  const q = page();
  const n = mic(q);
  const asking = n.own.record('pads');
  await n.own.stop();
  await asking;
  assert.deepEqual([n.own.state, n.took.stopped], ['idle', 1], 'what the browser then gave is closed');
  const r = page();
  const no = mic(r, { fails: Object.assign(new Error('x'), { code: 'input-refused', values: {} }) });
  await no.own.record('pads');
  assert.match(no.say.at(-1), /did not allow it/);
});

test('the microphone always closes by itself: a louder sound that comes late moves the beginning on, and the take still ends; where no piece comes any more the clock ends it', async () => {
  /** Parts of a sound, each its seconds and its peak in dBFS, one after the other. */
  const parts = (...all) => Float32Array.from(all.flatMap(([seconds, db]) => Array.from({ length: Math.round(seconds * SR) }, (_, i) => 10 ** (db / 20) * Math.sin(i * 0.3))));
  const long = ROW.soundSeconds;
  for (const [name, x] of /** @type {[string, Float32Array][]} */ ([
    ['a quiet room, soft talk, a clap', parts([3, -60], [8, -45], [0.2, -6], [20, -60])],
    ['each just before the take would end', parts([long - 0.5, -60], [long - 0.6, -44], [20, -3])],
  ])) {
    const p = page();
    const m = mic(p);
    await m.own.record('pads');
    m.took.ear.hears(x);
    await until(() => m.own.state === 'made', 2000, `the take to end by itself: ${name}`);
    assert.deepEqual([m.took.stopped, m.own.taking], [1, false], name);
    assert.ok(largestPeak(m.own.sound.channels[0], 0, long * SR) > 0.4, `${name}: the loud sound is in it`);
  }
  const p = page();
  const m = mic(p);
  await m.own.record('pads');
  assert.ok(m.took.clock.ms <= 3 * long * 1000 + 2000 && m.took.clock.ms >= m.took.ear.most * 1000, `${m.took.clock.ms} ms`);
  m.took.ear.hears(clap(0, 0.3)); // and then nothing comes: the system took the sound away
  m.took.clock.act();
  await until(() => m.own.state === 'made', 2000, 'the clock to end it');
  assert.equal(m.took.stopped, 1);
  m.took.clock.act();
  assert.deepEqual([m.own.state, m.took.stopped], ['made', 1], 'a take that has ended is not touched');
});

test('a take is heard as loud as its pads would be; under a locked highest level at most at half of it, the desk keeping to the rest until it is over', async () => {
  const p = page();
  const m = mic(p);
  await m.own.record('pads');
  m.took.ear.hears(clap(0.2, 0.5, 0.9));
  await m.own.stop();
  /** @type {any[]} */
  const played = [];
  const were = [globalThis.AudioBufferSourceNode, globalThis.GainNode];
  Object.assign(globalThis, {
    AudioBufferSourceNode: class extends EventTarget { connect(to) { played.push({ node: this, gain: to.gain }); return to; } start(at) { this.at = at; } stop() { this.stopped = true; } },
    GainNode: class { constructor(_ctx, { gain }) { this.gain = gain; } connect() {} },
  });
  Object.assign(m.own.ctx, { currentTime: 1, destination: {}, createBuffer: () => ({ copyToChannel() {} }) });
  try {
    const { rig } = p;
    const master = /** @type {any} */ (rig.get('master'));
    const pads = rig.get('pads').controls.level;
    rig.set('master', 'level', 0.5);
    m.own.hear();
    assert.ok(Math.abs(played[0].gain - pads * gainOf(0.5)) < 1e-9 && !master.aside, `${played[0].gain}`);
    rig.most = 0.25;
    const loud = Math.max(...m.own.sound.channels[0].map(Math.abs));
    m.own.hear();
    assert.ok(played[0].node.stopped && played[1].node.at > 1, 'the one before stops, and the desk is told first');
    assert.ok(Math.abs(played[1].gain * loud - gainOf(0.25) / 2) < 1e-6, `${played[1].gain * loud}`);
    assert.ok(Math.abs(master.aside - gainOf(0.25) / 2) < 1e-6);
    played[1].node.dispatchEvent(new Event('ended'));
    assert.equal(master.aside, 0);
    m.own.hear();
    m.own.drop();
    assert.equal(master.aside, 0, 'thrown away while it is heard');
  } finally {
    [globalThis.AudioBufferSourceNode, globalThis.GainNode] = were;
  }
});

test('while visitors work the desk no microphone opens: not for a pad, whatever presses its key, and not for a live input', async () => {
  const p = page();
  const m = mic(p);
  p.rig.visitors = ['pads'];
  await m.own.record('pads');
  await p.inputs.open('tab:C');
  assert.deepEqual([m.took.asked, m.own.state, p.asked, p.tab.live.state], [0, 'idle', [], 'closed']);
  p.rig.visitors = null;
  await m.own.record('pads');
  assert.equal(m.own.state, 'recording');
  m.own.drop();
});

test('nothing is recorded for a pad while a tab input is open, whose sound the microphone would hear, and a tab input waits for it', async () => {
  const p = page();
  const m = mic(p);
  await p.inputs.open('tab:C');
  await m.own.record('pads');
  assert.deepEqual([m.own.state, m.took.ear], ['idle', null]);
  assert.match(m.say.at(-1), /nothing is recorded while it is/);
  await p.inputs.close('tab:C');
  p.asked.length = p.said.length = 0;
  await m.own.record('pads');
  await waitsFor(p, /stays closed while a sound for a pad is recorded/, () => m.own.drop());
});

// --- the locked highest level ------------------------------------------------------------------------------------------

/** A device's small storage. */
const storage = () => {
  const kept = new Map();
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
};

test('a level is locked and unlocked by a code, which the device keeps as a salted hash alone; another page of the app follows', async () => {
  const store = /** @type {any} */ (storage());
  const other = new EventTarget();
  const rig = new Rig(setupOf(5));
  const limit = new LevelLimit({ rig, store, g: Object.assign(new EventTarget(), { crypto }) });
  const beside = new LevelLimit({ rig: new Rig(setupOf(1)), store, g: Object.assign(other, { crypto }) });
  assert.deepEqual([limit.locked, limit.able, await limit.lock(0.125, 'x'.repeat(CODE_LEAST - 1)), store.kept.size], [false, true, 'short', 0]);
  assert.equal(await limit.lock(0.125, 'blue door'), '');
  assert.deepEqual([limit.locked, limit.most, rig.most, mostGain()], [true, 0.125, 0.125, 0.25]);
  const text = store.kept.get(LEVEL_KEY);
  const first = JSON.parse(text);
  assert.ok(!text.includes('blue') && /^[0-9a-f]{64}$/.test(first.hash) && /^[0-9a-f]{32}$/.test(first.salt), text);
  assert.deepEqual([await limit.lock(0.5, 'another one'), await limit.unlock('blue doors'), limit.most], ['locked', false, 0.125]);
  other.dispatchEvent(Object.assign(new Event('storage'), { key: LEVEL_KEY }));
  assert.deepEqual([beside.locked, beside.rig.most], [true, 0.125]);
  assert.deepEqual([await limit.unlock('blue door'), limit.locked, rig.most, store.kept.size, mostGain()], [true, false, 1, 0, 1]);
  await limit.lock(0.125, 'blue door');
  const again = JSON.parse(store.kept.get(LEVEL_KEY));
  assert.ok(again.salt !== first.salt && again.hash !== first.hash, 'the same code is kept as another hash');
  await limit.unlock('blue door');
  // where the device keeps nothing, nothing is said to be locked
  const deaf = new LevelLimit({ rig: new Rig(setupOf(1)), store: /** @type {any} */ ({ getItem: () => null, setItem: () => { throw new Error('full'); } }), g: Object.assign(new EventTarget(), { crypto }) });
  assert.deepEqual([await deaf.lock(0.2, 'blue door'), deaf.locked], ['unkept', false]);
});

test('a locked level holds for every hand: a control set, a guest who has the master, a level, a loaded desk; the Limiter stays on; unlocked, all is free again', () => {
  const rig = new Rig(setupOf(5));
  const master = () => /** @type {any} */ (rig.get('master')).controls;
  rig.set('master', 'limit', false);
  const told = [];
  rig.addEventListener('set', (e) => told.push([/** @type {CustomEvent} */ (e).detail.control, /** @type {CustomEvent} */ (e).detail.value]));
  rig.most = 0.2;
  assert.deepEqual([master().level, master().phones, master().limit], [0.2, 0.2, true]);
  assert.deepEqual(told.sort(), [['level', 0.2], ['limit', true], ['phones', 0.2]], 'whoever shows the desk hears of it');
  for (const [control, value, held] of [['level', 0.9, 0.2], ['phones', 1, 0.2], ['limit', false, true], ['level', 0.1, 0.1]]) {
    rig.set('master', control, value);
    assert.equal(master()[control], held, `${control} ${value}`);
  }
  const guest = /** @type {any} */ ({ id: 'g1', state: 'in', role: 'play', modules: new Map([['master', null]]), muted: false, record: false });
  assert.equal(new Hands(rig, { now: () => 0 }).take(guest, { t: 'set', module: 'master', control: 'level', value: 0.95 }), '');
  assert.equal(master().level, 0.2, 'a guest who was handed the master');
  const loud = { ...setupOf(3), modules: setupOf(3).modules.map((m) => (m.id === 'master' ? { ...m, controls: { level: 1, limit: false } } : m)) };
  rig.load(loud, { take: true });
  assert.deepEqual([master().level, master().limit], [0.2, true], 'a desk that is loaded');
  const fresh = new Rig(setupOf(1));
  fresh.most = 0.2;
  fresh.load({ modules: [] });
  fresh.load(loud);
  assert.equal(fresh.get('master').controls.level, 0.2, 'a master that is new on the desk');
  rig.most = 1;
  rig.set('master', 'level', 0.9);
  rig.set('master', 'limit', false);
  assert.deepEqual([master().level, master().limit], [0.9, false]);
});

test('on the real engine locking a level makes no click, and music that is already under it does not change', async (t) => {
  const d = await desk(1);
  try {
    const { rig, sound, engine } = d;
    await sound.load(rig.get('deck:A'), { sampleRate: SR, channels: [tone(440, 60, 0.3).channels[0]] }, { id: 'a', title: 'A' });
    rig.set('master', 'level', 0.3);
    rig.get('deck:A').play(true);
    await sound.follow();
    await until(() => engine.frame > 24000, 5000, 'the sound');
    const level = async () => {
      const from = engine.frame + 4800;
      await until(() => engine.frame > from + 9600, 5000, 'the sound');
      return dbOf(rmsOf(engine.samples(0), from, from + 9600));
    };
    const change = async (name, act) => {
      const [m] = await across(engine, async () => (act(), sound.follow()));
      assert.ok(m.step <= 1 && m.level <= 1 && m.dip >= -3, `${name}: step ${m.step.toFixed(3)}, loudest ${m.level.toFixed(3)} of the bound, quietest ${m.dip.toFixed(2)} dB`);
      t.diagnostic(`${name}: step ${m.step.toFixed(3)} of the bound`);
    };
    const before = await level();
    await change('locked over the music', () => (rig.most = 0.4));
    assert.ok(Math.abs((await level()) - before) < 0.001, 'under it: as it was');
    await change('locked under it', () => (rig.most = 0.2));
    assert.ok(Math.abs((await level()) - before - dbOf(0.2 / 0.3)) < 0.01, 'the master is at the locked level');
    await change('unlocked', () => (rig.most = 1));
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    d.close();
  }
});

test('on the real engine nothing leaves the desk over a locked level, whatever is boosted before the master, the headphones too', async (t) => {
  const d = await desk(5);
  try {
    const { rig, sound, engine } = d;
    // two decks at full scale, on top of each other, every Gain and band at its top
    for (const deck of ['A', 'B']) {
      await sound.load(rig.get(`deck:${deck}`), { sampleRate: SR, channels: [tone(220, 60, 0.99).channels[0]] }, { id: deck, title: deck });
      rig.set(`ch:${deck}`, 'gain', 1);
      rig.set(`ch:${deck}`, 'cue', true);
      for (const band of ['low', 'mid', 'high']) rig.set(`eq:${deck}`, band, 1);
      rig.get(`deck:${deck}`).play(true);
    }
    rig.set('master', 'phones', 1);
    rig.set('master', 'cueMix', 0);
    await sound.follow();
    const most = 0.125; // a quarter: 12 dB down
    const cap = gainOf(most) * 10 ** (LIMITER_CEILING_DB / 20);
    /** The loudest sample of the main output and of the headphones over a tenth of a second, from a while after now. */
    const loudest = async () => {
      const from = engine.frame + 9600;
      await until(() => engine.frame > from + 4800, 5000, 'the sound');
      return [0, 1, 2, 3].map((c) => largestPeak(engine.samples(c), from, from + 4800));
    };
    const free = await loudest();
    assert.ok(Math.min(...free) > 0.9, `before: ${free}`);
    rig.most = most;
    const held = await loudest();
    rig.set('master', 'level', 1);
    rig.set('master', 'limit', false);
    rig.set('master', 'phones', 1);
    const tried = await loudest();
    for (const peak of [...held, ...tried]) assert.ok(peak <= cap * (1 + 1e-5) && peak > 0.9 * cap, `${peak} over ${cap}`);
    // what sounds beside the desk (a pad's take that is heard) has at most half of it, and the desk keeps to the rest as long as it does
    const beside = rig.beside('take', 0.2);
    assert.ok(Math.abs(beside - gainOf(most) / 2) < 1e-9, `${beside}`);
    const shared = await loudest();
    for (const peak of shared) assert.ok(peak + beside <= gainOf(most) && peak > 0.4 * cap, `${peak} and ${beside} beside it`);
    assert.equal(rig.beside('take', 0.05), 0.05, 'what is softer than that stays as it is');
    rig.beside('take', 0, false);
    for (const peak of await loudest()) assert.ok(peak <= cap * (1 + 1e-5) && peak > 0.9 * cap, `${peak}: the desk has all of it again`);
    t.diagnostic(`locked at ${(20 * Math.log10(gainOf(most))).toFixed(1)} dB: the loudest sample ${Math.max(...held, ...tried).toFixed(5)}, the lower ceiling ${cap.toFixed(5)}; before, ${Math.max(...free).toFixed(5)}`);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    d.close();
  }
});
