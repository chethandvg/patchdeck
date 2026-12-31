// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every phone a speaker (0.9, experimental) and the delay tools, in Node: the real modules of src/event/ and src/taps.js on simulated
// devices (room-of-devices.mjs), the real host and guests over stand-in links, the real engine where a frame is judged.
//   - the packed form gives every sample back; damaged bytes end in an error, never in a wrong sound or a hang
//   - ten simulated minutes: devices with drifting clocks, jitter, unequal delays and unequal ways stay together, by no jump
//   - a device says when it cannot be near enough, and is silent: a slow network, a likely Bluetooth output nobody checked
//   - the check sweep under noise, with an echo louder than itself, and missing
//   - taps: even, uneven, missing, double; a habit taken off
//   - the host and its guests: only the host plays; a late guest; one that stops; one too many; a broken link; the event's end
//   - what a guest says of its own delays holds nobody back for long; a check ends when it is stopped, its microphone with it, and
//     none is opened while the browser holds the sound back
//   - another sound picked silences every device at once; the check tone is no louder than the device's own level
//   - an offset found on one output says nothing of another; the host's own output is the one the others are compared with
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quantize } from '@chethandvg/web-audio-kit/host.js';
import { LIMIT_KEYS } from '@chethandvg/web-audio-kit/table.js';
import { TABLE, bluetoothSign, keepHabit, keptOffset, outputName, sameOutput, setOffset } from '../../src/device.js';
import { APART_MS, FAR_FOR_MS, Follower, MOST_BEND, OWN_MS, STAY_MS } from '../../src/event/follow.js';
import { BLOCK, Unpacker, packer } from '../../src/event/pack.js';
import { ALONE_MS, GuestSpeaker, HostSpeakers, LEAD_MS, MOST_LATE_MS, SLOT_MS } from '../../src/event/speakers.js';
import { SWEEP_LEVEL, findSweep, sweepAt } from '../../src/event/sweep.js';
import { openEar } from '../../src/ear.js';
import { HERE, STEP_MS, Voice } from '../../src/event/voice.js';
import { heardLight } from '../../src/levels.js';
import { FarClock, MOST_DRIFT } from '../../src/link/clock.js';
import { Guest } from '../../src/link/guest.js';
import { Host } from '../../src/link/host.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { HALVES } from '../../src/sound.js';
import { CLICK_MS, MOST_SPREAD_MS, TAPS, Taps } from '../../src/taps.js';
import { relay } from '../relay.mjs';
import { NodeEngine, compile, sleep, until } from './node-engine.mjs';
import { Device, SR } from './room-of-devices.mjs';
import { Net } from './stand-in-peer.mjs';

/** A small seeded random source (mulberry32). @param {number} seed */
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
/** Nearly normal noise. @param {() => number} rnd */
const normal = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
/** A store like the browser's. */
const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
};
const pack = (sound) => {
  const p = packer(sound);
  while (p.step(4));
  return p.packed;
};
const unpack = (packed, step = 3000) => {
  const u = new Unpacker(packed, packed.bytes);
  const out = [];
  for (let some; (some = u.read(step)).length; ) out.push(...some);
  return Int16Array.from(out);
};

test('the packed form: every sample comes back as the engine would round it, whatever the sound', (t) => {
  const rnd = random(3);
  const make = (n, f) => Float32Array.from({ length: n }, (_, i) => f(i));
  const n = 3 * BLOCK + 777;
  const tone = make(n, (i) => 0.6 * Math.sin(i / 13) + 0.2 * Math.sin(i / 3.1));
  const sounds = {
    silence: [make(n, () => 0), make(n, () => 0)],
    tone: [tone, make(n, (i) => 0.5 * tone[i] + 0.01 * (rnd() - 0.5))],
    'alike on both sides': [tone, tone],
    'noise at full scale': [make(n, () => 2 * rnd() - 1), make(n, () => 2 * rnd() - 1)],
    'from one end of the scale to the other': [make(n, (i) => (i % 2 ? 1 : -1)), make(n, (i) => (i % 3 ? -1 : 1))],
    'one click': [make(n, (i) => (i === 5000 ? 1 : 0)), make(n, () => 0)],
    'over full scale and no number': [make(n, (i) => (i % 97 ? 3 * Math.sin(i) : NaN)), tone],
    mono: [tone],
    'a single frame': [Float32Array.of(0.25), Float32Array.of(-0.5)],
  };
  for (const [name, channels] of Object.entries(sounds)) {
    const packed = pack({ sampleRate: SR, channels });
    assert.deepEqual([packed.frames, packed.rate, packed.channels], [channels[0].length, SR, channels.length], name);
    const got = unpack(packed);
    assert.equal(got.length, packed.frames * packed.channels, name);
    for (let i = 0; i < got.length; i += 1) if (got[i] !== quantize(channels[i % channels.length][Math.floor(i / channels.length)])) assert.fail(`${name}: sample ${i} is ${got[i]}`);
    t.diagnostic(`${name}: ${((100 * packed.bytes.length) / (got.length * 2)).toFixed(1)} % of 16-bit samples`);
    assert.ok(packed.frames < 100 || packed.bytes.length < got.length * 2 * 1.15, `${name}: never much larger than the samples`);
  }
});

test('the packed form: damaged or cut bytes end in an error, or give as many samples as said; never a hang', () => {
  const rnd = random(5);
  const x = Float32Array.from({ length: 2 * BLOCK }, (_, i) => 0.4 * Math.sin(i / 9) + 0.02 * (rnd() - 0.5));
  const packed = pack({ sampleRate: SR, channels: [x, x] });
  assert.throws(() => unpack({ ...packed, bytes: packed.bytes.slice(0, -5) }));
  assert.throws(() => unpack({ ...packed, bytes: new Uint8Array(40) }));
  let refused = 0;
  for (let i = 0; i < 300; i += 1) {
    const bytes = packed.bytes.slice();
    bytes[Math.floor(rnd() * bytes.length)] ^= 1 << Math.floor(rnd() * 8);
    try {
      assert.equal(unpack({ ...packed, bytes }).length, packed.frames * 2);
    } catch (err) {
      if (err.name === 'AssertionError') throw err;
      refused += 1;
    }
  }
  assert.ok(refused > 0);
});

/** One guest's clock of the host, kept by probes over a link of its own; time is the test's. */
class Link {
  /** @param {{ device: Device, host: Device, rnd: () => number, there: number, back: number, jitter: number }} o */
  constructor(o) {
    Object.assign(this, o, { mail: [], due: o.device.time(), clock: new FarClock(() => o.device.page()) });
  }
  way(least) {
    return least + this.jitter * -Math.log(1 - this.rnd() * 0.999) * 0.4;
  }
  tick() {
    const { device, host, clock, rnd } = this;
    const t = device.time();
    for (const m of this.mail.filter((x) => x.at <= t)) clock.echo(m.m, device.page(m.at));
    this.mail = this.mail.filter((x) => x.at > t);
    if (t < this.due) return;
    const { n, at, next } = clock.probe();
    this.due = t + next;
    if (rnd() < 0.05) return; // lost
    const got = t + this.way(this.there);
    this.mail.push({ at: got + this.way(this.back), m: { n, at, got: host.page(got), sent: host.page(got) } });
  }
}

test('ten simulated minutes: devices with drifting clocks, jitter and unequal delays stay together', async (t) => {
  const worst = { apart: 0, settled: 0, own: 0, ratio: 0, bend: 0 };
  let jumps = 0;
  for (let run = 0; run < 6; run += 1) {
    const rnd = random(run + 11);
    let now = 1e6 * rnd();
    const time = () => now;
    const crystal = () => (rnd() * 2 - 1) * (MOST_DRIFT / 2);
    const some = () => new Device({ time, rnd, pageDrift: crystal(), soundDrift: crystal(), late: 10 + rnd() * 400, zero: rnd() * 1e8 });
    const devices = Array.from({ length: 5 }, some);
    const [host] = devices;
    const links = devices.slice(1).map((device) => new Link({ device, host, rnd, there: 1 + rnd() * 4, back: 1 + rnd() * 4, jitter: rnd() * 12 }));
    // what each browser leaves out of its delay, found by the microphone and set as the offset, to a millisecond
    const voices = devices.map((d, i) => {
      d.unsaid = rnd() * d.late;
      const row = { ...TABLE.standard, outputOffsetMs: Math.round(d.unsaid) };
      return new Voice({ ctx: d.ctx, engine: d.engine, row, clock: i ? links[i - 1].clock : HERE, now: () => d.page(), heard: d.heard, found: () => ({ how: 'mic', spread: 1, habit: null }) });
    });
    const seconds = 660;
    for (const [i, v] of voices.entries()) {
      v.sound = { frames: seconds * 44100, rate: 44100, channels: 2 };
      devices[i].engine.ratio = 44100 / SR;
    }
    const lines = () => voices.map((v, i) => (v.state === 'playing' && devices[i].engine.reading(1).frame > v.frame + 4800 ? devices[i].heardLine() : null));
    let begun = 0;
    const first = now;
    for (let step = 0; now < first + 10 * 60000 + 8000; step += 1) {
      now += 10;
      for (const l of links) l.tick();
      if (step % (STEP_MS / 10) === 0) for (const v of voices) v.step();
      if (!begun && now - first > 6000) {
        begun = now;
        const word = { on: true, at: host.page() + 900, from: 3 };
        for (const v of voices) v.told(word);
      }
      if (!begun || step % 25) continue;
      const at = lines();
      if (at.some((x) => x === null)) {
        assert.ok(now - begun < 5000, `run ${run}: not all play after ${now - begun} ms: ${voices.map((v) => `${v.state} ${v.own.why} ${v.own.ms.toFixed(1)}`)}`);
        continue;
      }
      const apart = Math.max(...at) - Math.min(...at);
      worst.apart = Math.max(worst.apart, apart);
      if (now - begun > 60000) worst.settled = Math.max(worst.settled, apart);
      voices.forEach((v, i) => {
        // it and the host's own are never further apart than the two of them say
        if (i) worst.ratio = Math.max(worst.ratio, Math.abs(at[i] - at[0]) / (v.own.ms + voices[0].own.ms));
        worst.own = Math.max(worst.own, v.own.ms);
        worst.bend = Math.max(worst.bend, Math.abs(v.bend));
      });
    }
    jumps += devices.reduce((sum, d) => sum + d.engine.sent.filter((m) => m.control === 'seek').length - 1, 0);
  }
  t.diagnostic(`5 devices, 6 runs of 10 minutes: at most ${worst.apart.toFixed(2)} ms apart, ${worst.settled.toFixed(2)} ms after the first minute; a device said at most ${worst.own.toFixed(1)} ms of itself; two were apart by at most ${worst.ratio.toFixed(2)} of what they said together; ${jumps} jumps; a bend of at most ${(worst.bend * 1e6).toFixed(0)} parts in a million`);
  assert.ok(worst.apart < APART_MS, 'within the one limit');
  assert.ok(worst.ratio <= 1, 'no device is further off than it says');
  assert.equal(jumps, 0, 'none was moved after it began');
  assert.ok(worst.bend <= MOST_BEND);
});

/** One device alone with the host's clock told by `error`. */
function alone({ late = 30, clock = HERE, how = '', spread = 0, out = null, at = Infinity, row = {}, ...more } = {}) {
  let now = 5000;
  const device = new Device({ time: () => now, rnd: random(2), late, ...more });
  const voice = new Voice({ ctx: device.ctx, engine: device.engine, row: { ...TABLE.standard, ...row }, clock, now: () => device.page(), heard: device.heard, found: () => ({ how, spread, habit: null, out, at }) });
  voice.sound = { frames: 60 * SR, rate: SR, channels: 2 };
  const run = (ms) => {
    for (const end = now + ms; now < end; ) {
      now += STEP_MS;
      voice.step();
    }
  };
  return { device, voice, run, wait: (ms) => (now += ms) };
}

test('a device that cannot be near enough is silent and says why; it begins once it can', () => {
  const clock = { ...HERE, error: () => clock.off, off: 25 };
  const slow = alone({ clock });
  slow.run(2000);
  slow.voice.told({ on: true, at: slow.device.page() + 500, from: 0 });
  slow.run(2000);
  assert.deepEqual([slow.voice.state, slow.voice.own.why], ['unsure', 'clock']);
  assert.equal(clock.hurry, true, "it looks at the host's clock more often while that alone keeps it silent");
  clock.off = 3;
  slow.run(1000);
  assert.equal(slow.voice.state, 'playing', 'the network is better now: it joins where the sound is');
  assert.equal(clock.hurry, false);
  slow.run(3000);
  assert.ok(Math.abs(slow.voice.follower.off) < 2);
  clock.off = 9;
  slow.run(1000);
  assert.equal(slow.voice.state, 'playing', 'a little worse: it plays on');
  clock.off = APART_MS + 1;
  slow.run(1000);
  assert.equal(slow.voice.state, 'unsure');
  assert.ok(slow.voice.own.ms > APART_MS);

  // an output that looked like Bluetooth once, as the owner's phone's did: silent until its delay was checked
  const blue = alone();
  blue.device.ctx.outputLatency = 0.28;
  blue.run(1000);
  blue.device.ctx.outputLatency = 0.008;
  blue.voice.told({ on: true, at: blue.device.page(), from: 0 });
  blue.run(1000);
  assert.deepEqual([blue.voice.state, blue.voice.own.why, blue.voice.own.ms], ['unsure', 'bluetooth', Infinity]);
  assert.equal(blue.voice.own.checked, false, 'its delay is the browser’s word');
  blue.voice.found = () => ({ how: 'mic', spread: 1, habit: null });
  assert.equal(blue.voice.own.checked, true);
  blue.run(1000);
  assert.equal(blue.voice.state, 'playing');
  // one set by tapping is no better than a tapping habit is
  blue.voice.found = () => ({ how: 'tap', spread: 55, habit: -90 });
  blue.run(600);
  assert.deepEqual([blue.voice.state, blue.voice.own.why], ['unsure', 'tap']);
});

test('an offset found on one output counts as unchecked on another: a Bluetooth speaker that is connected, or taken away again; the check of a host makes its own output the one the others are compared with', () => {
  const phone = { said: 20, wireless: false, name: '' };
  const begin = (o) => {
    const x = alone(o);
    x.run(2000);
    x.voice.told({ on: true, at: x.device.page() + 500, from: 0 });
    x.run(3000);
    return x;
  };
  // checked on its own speaker; then a Bluetooth speaker, of which the browser says 280 ms for a moment and then 8
  const a = begin({ late: 30, unsaid: 12, how: 'mic', spread: 1, out: phone, row: { outputOffsetMs: 12 } });
  assert.deepEqual([a.voice.state, a.voice.own.checked], ['playing', true]);
  Object.assign(a.device, { late: 280, unsaid: 250 });
  a.device.ctx.outputLatency = 0.28;
  a.run(400);
  a.device.ctx.outputLatency = 0.008;
  a.run(2000);
  assert.deepEqual([a.voice.state, a.voice.own.checked, a.voice.own.why, a.voice.own.ms], ['unsure', false, 'changed', Infinity]);
  // the other way round: an offset of a Bluetooth speaker, on the phone's own speaker again: it may be wrong by all of itself
  const b = begin({ late: 30, how: 'mic', spread: 1, out: { said: 150, wireless: true, name: '' }, row: { outputOffsetMs: 200 } });
  assert.deepEqual([b.voice.state, b.voice.own.checked, b.voice.own.why], ['unsure', false, 'changed']);
  assert.ok(b.voice.own.ms >= 200);
  // a device that was plugged in since the offset was found: nobody can tell, so it is no longer known
  const c = begin({ late: 30, unsaid: 40, how: 'mic', spread: 1, out: phone, at: 1000, row: { outputOffsetMs: 40 } });
  assert.equal(c.voice.state, 'playing');
  c.voice.movedAt = 2000;
  c.run(1000);
  assert.deepEqual([c.voice.state, c.voice.own.why], ['unsure', 'changed']);

  // the host itself, on a Bluetooth speaker nobody can check for it: silent, until its own sweep was what the others were compared with
  const host = begin({ late: 200 });
  host.device.ctx.outputLatency = 0.2;
  host.run(2000);
  assert.deepEqual([host.voice.state, host.voice.own.why], ['unsure', 'bluetooth']);
  host.voice.refer();
  host.run(1000);
  assert.deepEqual([host.voice.state, host.voice.own.checked], ['playing', true]);
  host.voice.row.outputOffsetMs = 30; // set by hand since: it is another word of the output now
  assert.equal(host.voice.own.checked, false);
});

test('no word any more: what sounds falls silent at once, and what was put on a later frame does not begin', () => {
  const { voice, device, run } = alone();
  const sounds = () => (device.engine.reading(1), device.engine.pos.play);
  run(2000);
  voice.told({ on: true, at: device.page() + 500, from: 0 });
  run(2000);
  assert.equal(sounds(), 1);
  voice.told(null);
  run(400);
  assert.deepEqual([sounds(), voice.state], [0, 'ready']);
  voice.told({ on: true, at: device.page() + 1500, from: 0 });
  run(400);
  voice.told(null);
  run(3000);
  assert.equal(sounds(), 0, 'the word for later is taken back too');
});

test('the check tone is no louder than the device is set, and one turned down to nothing plays none', () => {
  const { voice, run } = alone();
  run(2000);
  const played = [];
  const had = globalThis.AudioBufferSourceNode;
  globalThis.AudioBufferSourceNode = class { constructor(_ctx, { buffer }) { this.buffer = buffer; } connect() {} start(at) { played.push([at, Math.max(...this.buffer.x.map(Math.abs))]); } };
  voice.ctx.createBuffer = () => ({ copyToChannel(x) { this.x = x; } });
  try {
    for (const [level, most] of [[1, SWEEP_LEVEL], [0.02, 0.02 * SWEEP_LEVEL], [1.4, SWEEP_LEVEL]]) {
      voice.level = level;
      assert.equal(voice.sweep(voice.now() + 500), true);
      const [, peak] = played.pop();
      assert.ok(peak <= most * 1.0001 && peak > most * 0.9, `at ${level}: ${peak}`);
    }
    voice.level = 0;
    assert.equal(voice.sweep(voice.now() + 500), false);
    assert.deepEqual(played, []);
  } finally {
    globalThis.AudioBufferSourceNode = had;
  }
});

test('the microphone of a check: none is opened while the browser holds the sound back; called off, it closes at once, also when the person allows it only then', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const [gain, worklet] = [globalThis.GainNode, globalThis.AudioWorkletNode];
  let [asked, stopped] = [0, 0];
  let allow = null;
  const stream = { getTracks: () => [{ stop: () => (stopped += 1) }], getAudioTracks: () => [{ getSettings: () => ({}) }] };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: () => ((asked += 1), new Promise((done) => (allow = () => done(stream)))), getSupportedConstraints: () => ({}) } } });
  const node = () => ({ connect: (x) => x, disconnect() {} });
  globalThis.GainNode = class { connect(x) { return x; } disconnect() {} };
  // an engine that is ready; only once it is `rendered` does its word come that the tap began, that it hears the input, and its readings
  let rendered = false;
  globalThis.AudioWorkletNode = class {
    constructor() {
      Object.assign(this, node(), { numberOfInputs: 1, context: {} });
      const tell = (data) => setTimeout(() => this.port.onmessage({ data }), 5);
      this.port = {
        onmessage: null,
        postMessage: (m) => {
          if (!rendered) return;
          if (m.type === 'tap') tell({ type: 'tapped', on: m.on, frame: 0 });
          if (m.type === 'input') (tell({ type: 'input', port: m.port, on: m.on, frame: 0 }), setTimeout(() => tell({ type: 'r', v: new Float64Array(64) }), 20));
        },
      };
      tell({ type: 'probe', kinds: [0, 13], glideFrames: 240 });
    }
  };
  const ctx = (state) => ({ state, sampleRate: SR, currentTime: 1, resume: async () => {}, audioWorklet: { addModule: async () => {} }, createMediaStreamSource: node, destination: node() });
  const open = (state, signal) => openEar({ ctx: ctx(state), wasm: { module: null, bytes: null }, row: TABLE.standard, most: 60, signal });
  try {
    await assert.rejects(open('suspended', AbortSignal.timeout(2000)), (err) => err.plain === true, 'it says why');
    assert.equal(asked, 0, 'the browser was not asked for a microphone');
    // called off while it waits for the engine's word
    const stop = new AbortController();
    const ear = open('running', stop.signal);
    ear.catch(() => {});
    await until(() => asked === 1, 1000, 'the browser asks');
    allow();
    await sleep(60);
    assert.equal(stopped, 0);
    stop.abort();
    await assert.rejects(ear);
    assert.equal(stopped, 1, 'the capture ended');
    // called off while the browser still asks: allowed after that, it ends at once
    const late = new AbortController();
    const second = open('running', late.signal);
    second.catch(() => {});
    await until(() => asked === 2, 1000, 'the browser asks again');
    late.abort();
    await assert.rejects(second);
    allow();
    await until(() => stopped === 2, 1000, 'the late capture to end');
    // called off while it listens
    rendered = true;
    const listens = new AbortController();
    const third = open('running', listens.signal);
    await until(() => asked === 3, 1000, 'the browser asks once more');
    allow();
    await third;
    assert.equal(stopped, 2, 'it is open');
    listens.abort();
    assert.equal(stopped, 3, 'and ends with the press');
  } finally {
    Object.defineProperty(globalThis, 'navigator', had);
    Object.assign(globalThis, { GainNode: gain, AudioWorkletNode: worklet });
  }
});

test('the word: pause and play again, a jump, a word that comes late, the end, a sound the browser held back', () => {
  const { voice, device, run } = alone({ late: 200 });
  const at = () => voice.place;
  const line = () => device.heardLine() + device.time();
  const near = (want) => assert.ok(Math.abs(line() / 1000 - want()) < 0.012, `heard at ${line() / 1000}, wanted ${want()}`);
  run(2000);
  voice.told({ on: true, at: device.page() + 500, from: 10 });
  run(3000);
  near(at);
  voice.told({ on: true, at: device.page() + 500, from: 40 }); // a jump
  run(2000);
  near(at);
  assert.ok(at() > 41 && at() < 42);
  voice.told({ on: false, at: device.page() + 500, from: 45 });
  run(1000);
  assert.deepEqual([voice.state, device.engine.pos.play, at()], ['ready', 0, 45]);
  voice.told({ on: true, at: device.page() - 4000, from: 45 }); // it came four seconds late: it joins where the others are
  run(1000);
  assert.ok(at() > 49.9, `${at()}`);
  near(at);
  device.ctx.state = 'interrupted';
  run(400);
  assert.equal(voice.state, 'stopped');
  device.ctx.state = 'running';
  run(3000);
  assert.equal(voice.state, 'playing');
  near(at);
  run(15000);
  assert.equal(voice.state, 'ready', 'it is over');
  assert.equal(at(), 60);
});

test('a device that plays falls silent once it can no longer say it is near: past the stated most for a while, not for a moment; its place alone being wrong moves it', () => {
  const clock = { ...HERE, error: () => clock.off, off: 1 };
  const x = alone({ clock });
  x.run(2000);
  x.voice.told({ on: true, at: x.device.page() + 500, from: 0 });
  x.run(3000);
  assert.equal(x.voice.state, 'playing');
  clock.off = STAY_MS;
  x.run(FAR_FOR_MS / 2);
  clock.off = 1;
  x.run(1000);
  assert.equal(x.voice.state, 'playing', 'a moment is no reason');
  clock.off = STAY_MS;
  x.run(FAR_FOR_MS + 3 * STEP_MS);
  assert.deepEqual([x.voice.state, x.voice.own.why], ['unsure', 'clock']);
  assert.ok(STAY_MS < APART_MS);
});

test('a sleep, or another output: what sounds is silent before anything is known of the new clock, and begins again where the others are', () => {
  const x = alone({ late: 30 });
  const plays = () => (x.device.engine.reading(1), x.device.engine.pos.play);
  x.run(2000);
  x.voice.told({ on: true, at: x.device.page() + 500, from: 0 });
  x.run(3000);
  assert.equal(plays(), 1);
  x.device.ctx.state = 'suspended';
  x.run(400);
  assert.deepEqual([plays(), x.voice.state], [0, 'stopped']);
  x.device.ctx.state = 'running';
  x.run(3000);
  assert.deepEqual([plays(), x.voice.state], [1, 'playing']);
  // the output is 150 ms later from one moment to the next, and the context never stopped: known anew within a few readings
  x.device.late = 180;
  x.run(3000);
  assert.equal(x.voice.state, 'playing');
  assert.ok(Math.abs(x.device.heardLine() + x.device.time() - x.voice.place * 1000) < 12, 'heard where the word wants it');
});

test('the output\'s name: of the default output too, which the list of choices leaves out; of the same device under another id; none before the page may know it', async () => {
  const nav = (list) => ({ mediaDevices: { enumerateDevices: async () => list } });
  const out = (deviceId, label, groupId = '') => ({ kind: 'audiooutput', deviceId, label, groupId });
  const list = [{ kind: 'audioinput', deviceId: 'default', label: 'Mic', groupId: 'b' }, out('default', 'Default - Buds Pro (Bluetooth)', 'a'), out('x1', 'Buds Pro (Bluetooth)', 'a'), out('x2', 'Speaker', 'c')];
  assert.equal(await outputName({ sinkId: '' }, nav(list)), 'Default - Buds Pro (Bluetooth)');
  assert.equal(await outputName({}, nav(list)), 'Default - Buds Pro (Bluetooth)');
  assert.equal(await outputName({ sinkId: 'x2' }, nav(list)), 'Speaker');
  assert.equal(await outputName({ sinkId: '' }, nav([out('default', '', 'a'), out('x1', 'Buds Pro', 'a')])), 'Buds Pro');
  assert.equal(await outputName({}, nav([out('', '')])), '');
  assert.equal(await outputName({}, {}), '');
});

test('the follower: bent a little while it is close, moved only when it has not been for a while', () => {
  const f = new Follower();
  assert.deepEqual(f.step(0, STEP_MS), { bend: -0, jump: false });
  let r = f.step(4, 60000);
  assert.deepEqual([r.bend, r.jump], [-MOST_BEND, false], 'ahead: slower, by no more than nobody hears');
  f.reset();
  for (let i = 0; i < 2; i += 1) assert.equal(f.step(OWN_MS + 5, STEP_MS).jump, false, 'a moment is no reason');
  assert.equal(f.step(OWN_MS + 5, STEP_MS).jump, true);
});

test('on the real engine a word lands on its frame: the place and the first sound, also for a jump while it plays', async () => {
  const wasm = await compile();
  const limits = { ...Object.fromEntries(LIMIT_KEYS.map((k) => [k, 0])), decks: 1, trackSamples: 2 * SR * 20 };
  const engine = await NodeEngine.create(wasm, { sampleRate: SR, limits });
  const x = Float32Array.from({ length: SR * 10 }, (_, i) => 0.5 * Math.sin(i / 20));
  const { load } = engine;
  // the page's engine takes a held track; this one takes channels: the same samples
  engine.load = (block, held, o) => {
    const all = held.read(0, held.frames);
    return load.call(engine, block, { sampleRate: held.sampleRate, channels: [0, 1].map((c) => Float32Array.from({ length: held.frames }, (_, i) => all[2 * i + c] / 32768)) }, o);
  };
  engine.origin = 0;
  const ctx = { sampleRate: SR, state: 'running', outputLatency: 0, get currentTime() { return engine.frame / SR; } };
  const now = () => (engine.frame / SR) * 1000;
  const voice = new Voice({ ctx, engine, row: { ...TABLE.standard, outputOffsetMs: 0 }, clock: HERE, now, heard: (s) => s * 1000 + 40, found: () => ({ how: '', spread: 0, habit: null }) });
  const run = (ms) => {
    for (let left = ms; left > 0; left -= STEP_MS) {
      engine.render((SR * STEP_MS) / 1000);
      voice.step();
    }
  };
  run(1400);
  const loading = voice.load(pack({ sampleRate: SR, channels: [x, x] }));
  await until(() => (engine.render(4800), voice.sound), 5000, 'the engine to take the track');
  await loading;
  const at = Math.ceil(now() / 100) * 100 + 500; // heard then: made 40 ms sooner
  voice.told({ on: true, at, from: 2 });
  run(1000);
  const frame = ((at - 40) * SR) / 1000;
  const out = engine.samples(0);
  assert.ok(out.subarray(frame - 2000, frame).every((v) => v === 0), 'silent until its frame');
  /** The largest difference, past the fade, between what came out from frame `f` on and the track from `place` on. */
  const after = (f, place) => {
    const heard = engine.samples(0);
    return Math.max(...Array.from({ length: 2000 }, (_, i) => Math.abs(heard[f + 400 + i] - x[place + 400 + i])));
  };
  assert.ok(after(frame, 2 * SR) < 1e-3, `the place is on its frame: ${after(frame, 2 * SR)}`);
  const to = at + 1500;
  voice.told({ on: true, at: to, from: 7 });
  run(1600);
  assert.ok(after(((to - 40) * SR) / 1000, 7 * SR) < 1e-3, 'a jump lands on its frame');
  assert.equal(engine.x.eng_refused(), 0);
});

test('the check sweep: found to a tenth of a millisecond in noise and behind an echo louder than itself; a missing one is missing', (t) => {
  const rnd = random(9);
  const sweep = sweepAt(SR);
  const put = (x, at, gain) => sweep.forEach((v, i) => (x[Math.floor(at) + i] += v * gain));
  const room = (noise) => Float32Array.from({ length: 1.5 * SR }, () => noise * normal(rnd));
  let off = 0;
  for (let i = 0; i < 6; i += 1) {
    const at = 8000 + Math.floor(rnd() * 30000);
    const x = room(0.02);
    put(x, at, 0.05); // a quiet phone at the far side: its wave as loud as the noise
    const hit = findSweep(x, sweep, SR, 0, 1.3 * SR);
    assert.ok(hit, `run ${i}: heard`);
    off = Math.max(off, Math.abs(hit.at - at));
  }
  t.diagnostic(`in noise as loud as the sweep: at most ${((off / SR) * 1000).toFixed(3)} ms off`);
  assert.ok(off < SR / 10000);
  const x = room(0.002);
  put(x, 20000, 0.1);
  put(x, 20000 + 0.007 * SR, 0.16); // a wall that gives back more than what comes straight
  put(x, 20000 + 0.021 * SR, 0.08);
  assert.ok(Math.abs(findSweep(x, sweep, SR, 0, 1.3 * SR).at - 20000) < SR / 10000, 'the first arrival, not the loudest');
  for (let i = 0; i < 6; i += 1) assert.equal(findSweep(room(0.05), sweep, SR, 0, 1.3 * SR), null, 'noise alone is nothing');
  // what stands out and is no sweep: a beep (the browsers' own stand-in microphones give one), a clap, a chord
  const [beep, clap, chord] = [room(0.0005), room(0.0005), room(0.0005)];
  for (let i = 0; i < 0.2 * SR; i += 1) beep[20000 + i] += 0.4 * Math.sin((2 * Math.PI * 2000 * i) / SR);
  for (let i = 0; i < 0.01 * SR; i += 1) clap[20000 + i] += 0.8 * normal(rnd) * Math.exp(-i / 100);
  for (let i = 0; i < chord.length; i += 1) for (const hz of [440, 1760, 2217, 2637, 5274]) chord[i] += 0.1 * Math.sin((2 * Math.PI * hz * i) / SR) * Math.exp(-((i % 12000) / 6000));
  for (const [what, z] of Object.entries({ beep, clap, chord })) assert.equal(findSweep(z, sweep, SR, 0, 1.3 * SR), null, `a ${what} is no sweep`);
  const y = room(0.001);
  put(y, 60000, 0.2);
  assert.equal(findSweep(y, sweep, SR, 0, 50000), null, "another device's, outside this one's time");
  assert.equal(findSweep(new Float32Array(SR), sweep, SR, 0, SR), null, 'a microphone that gives nothing');
});

test('taps: even ones give their middle and spread; uneven, missing and double ones are told apart', () => {
  const rnd = random(4);
  const run = (late, wide, skip = () => false, twice = () => false) => {
    const taps = new Taps();
    for (let i = 0; taps.count < TAPS && !taps.stopped(500 + i * CLICK_MS, 0); i += 1) {
      if (skip(i)) continue;
      const at = i * CLICK_MS + late + (rnd() * 2 - 1) * wide;
      taps.take(at, 0);
      if (twice(i)) taps.take(at + 60, 0);
    }
    return taps.result();
  };
  for (const late of [-200, -87, 0, 45, 280, 440, 700]) {
    const r = run(late, 30);
    assert.ok(Math.abs(r.late - late) < 20 && r.spread < 25 && r.sure < 15, `${late}: ${JSON.stringify(r)}`);
  }
  const uneven = run(100, 250);
  assert.equal(uneven.why, 'uneven');
  assert.ok(uneven.spread > MOST_SPREAD_MS);
  assert.ok(Math.abs(run(150, 20, (i) => i % 3 === 2).late - 150) < 20, 'a click left out now and then');
  assert.ok(Math.abs(run(150, 20, undefined, () => true).late - 150) < 20, 'a finger that bounces');
  assert.deepEqual(run(0, 10, (i) => i > 6), { why: 'few' }, 'the person stopped');
  assert.deepEqual(new Taps().result(), { why: 'few' });
});

test('the offset: held at once by the page’s one row, kept with how it was found; a habit; a guess at Bluetooth', () => {
  const store = memory();
  const row = { ...TABLE.standard, outputOffsetMs: 0 };
  assert.deepEqual(keptOffset(store), { how: '', spread: 0, habit: null, out: null, at: 0 });
  keepHabit(-87, store);
  const out = { said: 24, wireless: false, name: '' };
  const before = Date.now();
  assert.equal(setOffset(row, 310, { how: 'tap', spread: 55, out }, store), true);
  assert.equal(row.outputOffsetMs, 310);
  const { at, ...kept } = keptOffset(store);
  assert.deepEqual(kept, { how: 'tap', spread: 55, habit: -87, out });
  assert.ok(at >= before && at <= Date.now(), 'and when');
  assert.ok(sameOutput(out, { ...out, said: 30 }), 'a browser’s word wanders a little');
  for (const other of [{ said: 40 }, { said: 8 }, { wireless: true }]) assert.ok(!sameOutput(out, { ...out, ...other }), JSON.stringify(other));
  assert.ok(!sameOutput({ ...out, name: 'Speakers' }, { ...out, name: 'Headset' }) && sameOutput({ ...out, name: 'Speakers' }, out), 'a name counts where both are known');
  assert.equal(setOffset(row, row.offsetRangeMs[1] + 1, { how: 'hand' }, store), false);
  assert.equal(row.outputOffsetMs, 310);
  store.setItem('patchdeck.offsetHow', '{"how":"x","spread":"y","habit":"z","out":7,"at":"q"}');
  assert.deepEqual(keptOffset(store), { how: '', spread: 0, habit: null, out: null, at: 0 });
  const of = (outputLatency, known) => bluetoothSign({ outputLatency }, row, known);
  assert.deepEqual([of(0.024), of(0.28), of(0.008, { most: 280 }), of(0.01, { name: 'Headphones (Galaxy Buds2)' }), of(undefined)], ['', 'late', 'late', 'name', '']);
});

test('the lights wait for the sound on an output that is far behind, and only there', () => {
  const module = { out: { low: 1, mid: 0.5, high: 0 } };
  heardLight(module, null, 0);
  assert.deepEqual(module.out, { low: 1, mid: 0.5, high: 0 });
  const seen = [];
  for (let now = 0; now <= 1000; now += 20) {
    module.out = { low: now >= 200 && now < 300 ? 1 : 0, mid: 0, high: 0 };
    heardLight(module, 400, now);
    if (module.out.low) seen.push(now);
  }
  assert.deepEqual([seen[0], seen.at(-1)], [600, 680]);
  assert.ok(module.unheard.length < 30, 'what was shown is let go');
});

test('the drum machine lights each row as it is heard, also where its steps come closer together than the output is late', () => {
  for (const late of [null, 150, 400]) {
    const steps = [0b0001000100010001, 0b0101010101010101, 0xffff, 0];
    const m = { id: 'drums', on: true, step: -1, rowLights: [0, 0, 0, 0], controls: { play: true, level: 1, steps, fill: false, mutes: [false, false, false, false] } };
    // each sound dies away in 60 ms, so its light is a mark of the moment it is heard
    const env = Float32Array.from({ length: 6 }, (_, i) => 1 - i / 6);
    const sound = { hits: new Map(), envelopes: new Map(steps.map((_, r) => [`drums|${r}`, env])), ctx: { currentTime: 0 }, lateMs: late };
    const rises = [[], [], [], []];
    for (let f = 0; f < 60 * 8; f += 1) {
      const now = (sound.ctx.currentTime = f / 60);
      const was = [...m.rowLights];
      HALVES.drums.read(m, [{ position: Math.floor(now / 0.125 + 1e-9) % 16 }], 1 / 60, sound); // sixteenths at 120 bpm
      m.rowLights.forEach((v, r) => v > was[r] + 0.05 && rises[r].push(now));
    }
    const after = (late ?? 0) / 1000;
    for (const [r, every] of [[0, 0.5], [1, 0.25], [2, 0.125]]) {
      const n = Math.floor((8 - after) / every);
      assert.ok(rises[r].length >= n - 1, `row ${r}, ${late} ms late: lit ${rises[r].length} times of ${n}`);
      for (const at of rises[r]) assert.ok(((at - after + 1e-6) % every) < 0.055, `row ${r}, ${late} ms late: lit at ${at} s`);
    }
    assert.deepEqual(rises[3], []);
    assert.ok([...sound.hits.values()].every((times) => times.length < 6), 'what was shown is let go');
  }
});

// --- the host and its guests -----------------------------------------------------------------------------------

/** An event with `n` guests over stand-in links, each a device of its own in real time. */
async function room(n, { row = TABLE.standard } = {}) {
  const [server, net] = [await relay(), new Net()];
  const rig = new Rig(setupOf(6));
  const opts = { relays: [server.url], Socket: WebSocket, connect: net.connect };
  const host = new Host({ rig, row, base: 'https://chethandvg.github.io/patchdeck/', name: 'Asha', ...opts });
  await host.start();
  const time = () => performance.now();
  const voiceOf = (clock, late) => {
    const d = new Device({ time, rnd: Math.random, late, jitter: 1, zero: performance.now() });
    d.start = performance.now();
    d.zero = d.start; // its page is this one
    const voice = new Voice({ ctx: d.ctx, engine: d.engine, row: { ...row, outputOffsetMs: 0 }, clock, heard: d.heard, found: () => ({ how: 'mic', spread: 1, habit: null }) });
    voice.timer = setInterval(() => voice.step(), STEP_MS);
    return { voice, device: d };
  };
  const speakers = new HostSpeakers({ host, row, name: 'This device' });
  const guests = [];
  for (let i = 0; i < n; i += 1) {
    const guest = new Guest({ link: host.link, name: `G${i}`, row, store: null, ...opts });
    const speaker = new GuestSpeaker({ guest, row: { ...row, outputOffsetMs: 0 } });
    await guest.join();
    await until(() => host.guests.some((g) => g.name === `G${i}` && g.state === 'waiting'), 8000, `guest ${i} to wait`);
    host.letIn(host.guests.find((g) => g.name === `G${i}`).id);
    await until(() => guest.state === 'in', 5000, `guest ${i} to be in`);
    guests.push({ guest, speaker, ...{ voiceOf: (late) => voiceOf(guest.clock, late) } });
  }
  const close = async () => {
    speakers.close();
    for (const g of guests) (g.speaker.close(), g.guest.leave());
    host.end();
    await server.close?.();
  };
  return { net, host, speakers, guests, own: () => voiceOf(HERE, 40), close };
}
const tone = (seconds, rate = 8000) => ({ sampleRate: rate, channels: [Float32Array.from({ length: seconds * rate }, (_, i) => 0.3 * Math.sin(i / 11)), Float32Array.from({ length: seconds * rate }, (_, i) => 0.3 * Math.sin(i / 7))] });

test('a host and its guests: sent ahead, the same samples, played and paused at one moment, by the host alone', async () => {
  const { host, speakers, guests, own, close } = await room(2, { row: { ...TABLE.standard, speakers: 1 } });
  try {
    const [a, b] = guests;
    assert.equal(a.speaker.offered, false);
    const mine = own();
    speakers.start(mine.voice);
    await until(() => a.speaker.offered && b.speaker.offered, 3000, 'the guests to hear of it');
    assert.equal(speakers.list.length, 1, 'nobody takes part without a tap of its own');
    // what a guest that takes no part asks for is refused
    const refused = [];
    a.guest.addEventListener('refused', (e) => refused.push([e.detail.type, e.detail.why]));
    a.guest.say('load', { id: 1, from: 0 });
    await until(() => refused.length === 1, 3000, 'the refusal');
    assert.deepEqual(refused, [['load', 'speaker']]);

    const sound = tone(8);
    assert.equal(await speakers.pick('Tone', sound), '');
    const his = a.voiceOf(180);
    a.speaker.join(his.voice);
    await until(() => a.speaker.have === 1, 8000, 'the sound to arrive');
    assert.deepEqual(his.device.engine.held.map((x) => [...x]), mine.device.engine.held.map((x) => [...x]), 'both hold the same samples');
    // one more than this device serves
    b.speaker.join(b.voiceOf(20).voice);
    await until(() => !b.speaker.on, 3000, 'the second to be told');
    assert.equal(b.speaker.why, 'full');
    await until(() => speakers.list.length === 2 && speakers.list[1].have === 1 && speakers.list[1].error !== null, 4000, 'the host to hear how it stands');
    assert.equal(speakers.list[1].name, 'G0');

    speakers.play(true);
    assert.ok(speakers.word.at > performance.now() + LEAD_MS, 'far enough ahead for the latest output');
    await until(() => his.voice.state === 'playing' && mine.voice.state === 'playing' && his.voice.follower.off !== 0, 4000, 'both to play');
    await sleep(600);
    const apart = Math.abs(his.device.heardLine() - mine.device.heardLine());
    assert.ok(apart < his.voice.own.ms + mine.voice.own.ms, `${apart} ms apart, said ${his.voice.own.ms} and ${mine.voice.own.ms}`);

    // its link breaks: it plays on by the clock it has, and is told anew when it is back
    a.guest.peer.connection.cut();
    await until(() => a.guest.state === 'back', 3000, 'the link to go');
    assert.equal(his.voice.state, 'playing');
    await until(() => a.guest.state === 'in' && speakers.guests.size === 1, 15000, 'it to be back');
    assert.equal(a.speaker.have, 1, 'what it held is kept');
    speakers.play(false);
    await until(() => his.voice.word?.on === false && his.device.engine.reading(1) && !his.device.engine.pos.play, 3000, 'the pause');
    assert.equal(his.voice.word.from, mine.voice.word.from);

    // it stops when it likes, and what it held is gone
    a.speaker.leave();
    await until(() => speakers.guests.size === 0, 3000, 'the host to see it go');
    assert.equal(a.speaker.have, 0);
    await sleep(100);
    assert.equal(his.device.engine.ended, true);
    // the event's end lets go of everything, on both sides
    const again = a.voiceOf(30);
    a.speaker.join(again.voice);
    await until(() => a.speaker.have === 1, 8000, 'the sound once more');
    host.end();
    await until(() => a.guest.state === 'ended', 3000, 'the end');
    assert.deepEqual([a.speaker.on, a.speaker.voice, again.voice.sound], [false, null, null]);
  } finally {
    await close();
  }
});

test('a device whose link goes for good plays alone for a stated moment and falls silent; the host names it as away as long as it may still sound', async () => {
  const { net, host, speakers, guests, own, close } = await room(1);
  try {
    const [a] = guests;
    speakers.start(own().voice);
    assert.equal(await speakers.pick('Tone', tone(40)), '');
    const his = a.voiceOf(30);
    a.speaker.join(his.voice);
    await until(() => a.speaker.have === 1, 8000, 'the sound to arrive');
    speakers.play(true);
    // it plays once it is sure of its clocks, which takes longer on a busy machine
    await until(() => his.voice.state === 'playing', 15000, 'it to play');
    net.blocked = true; // it finds no way back
    a.guest.peer.connection.cut();
    await until(() => a.guest.state !== 'in' && speakers.astray.length === 1, 5000, 'the link to go');
    assert.deepEqual([speakers.astray, his.voice.state], [['G0'], 'playing']);
    await until(() => his.voice.word === null, ALONE_MS + 1500, 'it to fall silent');
    assert.ok(his.device.engine.reading(1) && his.voice.sounding === false);
    assert.equal(a.speaker.have, 1, 'what it holds is kept');
    assert.equal(host.guests[0].state, 'away');
  } finally {
    await close();
  }
});

test('an engine that does not take the sound is not called a damaged sound; a sound longer than the engine holds is refused by its samples', async () => {
  const { speakers, guests, own, close } = await room(1);
  try {
    const [{ speaker, voiceOf }] = guests;
    const mine = own();
    speakers.start(mine.voice);
    const load = mine.voice.load;
    mine.voice.load = async () => false;
    assert.equal(await speakers.pick('Tone', tone(2)), 'engine');
    mine.voice.load = load;
    assert.equal(await speakers.pick('Tone', tone(2)), '');
    const his = voiceOf(30).voice;
    his.load = async () => false;
    speaker.join(his);
    await until(() => speaker.why !== '', 5000, 'the refusal');
    assert.equal(speaker.why, 'engine');
  } finally {
    await close();
  }
});

test('what cannot be handed on, or held, is said; a sound changed on the way is not played', async () => {
  const { speakers, guests, own, close } = await room(1, { row: { ...TABLE.small, trackMinutes: 0.1, speakerMB: 0.02 } });
  try {
    const [{ speaker, guest, voiceOf }] = guests;
    speakers.start(own().voice);
    assert.equal(await speakers.pick('Long', tone(7)), 'long');
    const noise = { sampleRate: 8000, channels: [Float32Array.from({ length: 8000 * 5 }, () => Math.random() * 2 - 1)] };
    assert.equal(await speakers.pick('Large', noise), 'large');
    assert.equal(speakers.sound, null);
    speakers.row = { ...speakers.row, speakerMB: 1 };
    assert.equal(await speakers.pick('Fits here', noise), '');
    speaker.join(voiceOf(30).voice);
    await until(() => speaker.why === 'large', 3000, 'the smaller device to refuse it');
    speaker.row = { ...speaker.row, speakerMB: 1 };
    const { sound } = speakers;
    speakers.sound = { ...sound, packed: sound.packed.map((v, i) => (i === 999 ? v ^ 1 : v)) };
    speaker.leave();
    speaker.join(voiceOf(30).voice);
    await until(() => speaker.why === 'bytes', 5000, 'the changed sound to be found');
    assert.equal(speaker.have < 1, true);
    assert.equal(guest.state, 'in');
  } finally {
    await close();
  }
});

test('the check: what the microphone hears is offered to each device, a silent one is named', async () => {
  const { speakers, guests, own, close } = await room(2);
  try {
    const mine = own();
    const at = [];
    mine.voice.sweep = (t) => (at.push(t), true);
    speakers.start(mine.voice);
    for (const [i, g] of guests.entries()) {
      const v = g.voiceOf(30).voice;
      v.sweep = () => true;
      g.speaker.join(v);
      await until(() => speakers.guests.size === i + 1, 3000, 'the guest to take part');
    }
    await sleep(1300);
    const rnd = random(8);
    // a microphone 60 ms behind that hears the host's sweep, the first guest's 23.4 ms late, and nothing of the second
    const ear = {
      closed: 0,
      async stop() {
        this.closed += 1;
        const first = Math.floor(mine.voice.frameAt(at[0])) - SR;
        const x = Float32Array.from({ length: SR * 8 }, () => 0.003 * normal(rnd));
        const sweep = sweepAt(SR);
        for (const [i, late] of [[0, 60], [1, 83.4]]) sweep.forEach((v, j) => (x[Math.round(mine.voice.frameAt(at[0] + i * SLOT_MS) - first + (late * SR) / 1000) + j] += 0.1 * v));
        return { x, rate: SR, first };
      },
    };
    assert.equal(await speakers.check(async () => ear), true);
    assert.equal(ear.closed, 1);
    assert.ok(mine.voice.reference, 'its own output is what the others were compared with');
    assert.equal(speakers.checking, false);
    const [host, one, two] = speakers.found;
    assert.equal(host.late, 0);
    assert.ok(Math.abs(one.late - 23.4) < 0.5, `${one.late}`);
    assert.equal(two.late, null);
    await until(() => guests[0].speaker.add !== null, 3000, 'the offer');
    assert.ok(Math.abs(guests[0].speaker.add - 23.4) < 0.5);
    assert.equal(guests[1].speaker.add, null);
    assert.equal(guests[0].speaker.row.outputOffsetMs, 0, 'nothing is changed before its person says so');
    assert.equal(guests[0].speaker.take(), true);
    assert.ok(Math.abs(guests[0].speaker.row.outputOffsetMs - 23.4) < 0.5);
  } finally {
    await close();
  }
});

test('a guest whose page makes its part only after the host opened it, or that is let in later, is offered it all the same, with the sound picked', async () => {
  const { host, speakers, guests, own, close } = await room(1);
  try {
    speakers.start(own().voice);
    assert.equal(await speakers.pick('Tone', tone(2)), '');
    const [{ guest }] = guests;
    await until(() => guest.play !== null, 3000, 'the host to have said it');
    const later = new GuestSpeaker({ guest, row: { ...TABLE.standard, outputOffsetMs: 0 } }); // made now, as the page does it once its file is there
    assert.deepEqual([later.offered, later.sound?.name], [true, 'Tone']);
    later.close();
    speakers.end();
    await until(() => guest.speakers.open === false, 3000, 'the end');
    assert.equal(new GuestSpeaker({ guest, row: TABLE.standard }).offered, false);
    assert.equal(host.guests.length, 1);
  } finally {
    await close();
  }
});

test('what a guest says of its own delays holds the others back by a stated most, and never the microphone; a check is stopped by the host, by the end, and by a sound that is held back', async () => {
  const { speakers, guests, own, close } = await room(1);
  try {
    const mine = own();
    const [{ guest, speaker, voiceOf }] = guests;
    speakers.start(mine.voice);
    speaker.join(voiceOf(30).voice);
    assert.equal(await speakers.pick('Tone', tone(20)), '');
    await until(() => speakers.list[1]?.have === 1, 5000, 'the sound to arrive');
    const refused = [];
    guest.addEventListener('refused', (e) => refused.push(e.detail.why));
    guest.say('sync', { id: speakers.sound.id, have: 1, sounding: true, late: 3600000 });
    await until(() => refused.length === 1, 3000, 'the refusal');
    assert.deepEqual(refused, ['form'], 'an hour is no delay');
    speaker.voice.timer = clearInterval(speaker.voice.timer);
    guest.say('sync', { id: speakers.sound.id, have: 1, sounding: true, late: 2000 });
    guest.say('probe', { n: 1, at: 1, trip: 2000 });
    await until(() => speakers.list[1].late === 2000, 3000, 'the most it can say');
    const ahead = (act) => (act(), speakers.word.at - performance.now());
    assert.ok(ahead(() => speakers.play(true)) <= LEAD_MS + MOST_LATE_MS, 'Play waits no longer');
    assert.ok(ahead(() => speakers.play(false)) <= LEAD_MS + MOST_LATE_MS, 'nor Pause');

    // the microphone, as long as its signal lets it
    let open = 0;
    const ear = async (signal) => {
      open += 1;
      signal.addEventListener('abort', () => (open -= 1));
      return { stop: async () => ({ x: new Float32Array(0), rate: SR, first: 0 }) };
    };
    mine.voice.sweep = () => true;
    for (const end of [() => speakers.stopCheck(), () => (mine.device.ctx.state = 'interrupted'), () => speakers.end()]) {
      const check = speakers.check(ear);
      assert.equal(speakers.checking, true, 'from the press on');
      await until(() => open === 1, 1000, 'the microphone');
      await sleep(250);
      end();
      assert.equal(await check, false);
      assert.deepEqual([open, speakers.checking], [0, false]);
      mine.device.ctx.state = 'running';
      await sleep(450);
    }
    assert.equal(await speakers.check(ear), false, 'closed, there is nothing to check');
    assert.equal(open, 0);
  } finally {
    await close();
  }
});
