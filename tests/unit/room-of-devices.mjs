// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Devices of one room for the tests of "every phone a speaker", with no sound and no browser: each has a page clock and a sound clock that
// run apart, an output that is late (and of which its browser says only a part, with jitter), and an engine that keeps a deck's place as
// web-audio-kit's does. The real voice.js runs on it. `time` gives the true time in ms: a test's own, or performance.now.

/** Their engines' rate. */
export const SR = 48000;
/** How unsteady a browser's word on its output is (ms, either way): Chromium's pair of times is 2 to 9 ms old as it is read (device.js, heardAt). */
const OUT_JITTER = 4;

/** web-audio-kit's engine as far as voice.js uses it: one deck, messages on their frames, readings 20 times a second. */
export class StandInEngine {
  layout = ['output', 'deck'];
  glideFrames = 240;
  origin = 0;
  ended = false;
  /** @param {() => number} frame The frame made now. */
  constructor(frame) {
    this.frame = frame;
    this.queue = [];
    this.pos = { frame: 0, place: 0, rate: 1, play: 0 };
    this.ratio = 1;
    this.sent = [];
  }
  send(messages) {
    const first = Math.ceil(this.frame() / 128) * 128;
    for (const m of [messages].flat()) {
      this.sent.push(m);
      this.queue.push({ ...m, frame: Math.max(m.frame ?? 0, first) });
    }
    this.queue.sort((a, b) => a.frame - b.frame); // stable: one frame's keep their order
  }
  set(block, control, value, frame) {
    this.send({ block, control, value, frame });
  }
  #to(frame) {
    const p = this.pos;
    if (p.play) p.place = Math.min(this.frames ?? Infinity, p.place + (frame - p.frame) * p.rate * this.ratio);
    p.frame = frame;
  }
  reading(block) {
    const frame = Math.floor(this.frame() / 2400) * 2400; // 20 a second at 48 kHz
    if (frame <= 0) return null;
    if (frame > this.pos.frame) {
      while (this.queue.length && this.queue[0].frame <= frame) {
        const m = this.queue.shift();
        this.#to(m.frame);
        if (m.control === 'seek') this.pos.place = m.value;
        if (m.control === 'play') this.pos.play = m.value;
        if (m.control === 'rate') this.pos.rate = m.value;
      }
      this.#to(frame);
    }
    return { frame: this.pos.frame, position: block ? this.pos.place : 0 };
  }
  next() {
    return new Promise((go) => setTimeout(go, 20));
  }
  async load(_block, track) {
    this.ratio = track.sampleRate / SR;
    this.frames = track.frames;
    let n = 0;
    this.held = [];
    for (let some; (some = track.read(n, 16384)).length; n += some.length / track.channels) this.held.push(some);
    return { ok: n === track.frames };
  }
  end() {
    this.ended = true;
  }
}

export class Device {
  /** @param {{ time: () => number, rnd: () => number, pageDrift?: number, soundDrift?: number, late?: number, unsaid?: number, jitter?: number, zero?: number }} o `late`: the true delay of its output; `unsaid`: the part its browser does not say (ms). */
  constructor({ time, rnd, pageDrift = 0, soundDrift = 0, late = 30, unsaid = 0, jitter = OUT_JITTER, zero = 0 }) {
    Object.assign(this, { time, rnd, pageDrift, soundDrift, late, unsaid, jitter, zero });
    this.start = time();
    const device = this;
    this.ctx = { sampleRate: SR, state: 'running', outputLatency: 0.02, get currentTime() { return Math.floor((device.sound(time()) * SR) / 1000 / 128) * (128 / SR); } };
    this.engine = new StandInEngine(() => this.ctx.currentTime * SR);
  }
  /** The page's clock at true time t. */
  page(t = this.time()) {
    return this.zero + (t - this.start) * (1 + this.pageDrift);
  }
  /** The sound's clock at true time t, and back (ms). */
  sound(t) {
    return (t - this.start) * (1 + this.soundDrift);
  }
  trueOf(sound) {
    return this.start + sound / (1 + this.soundDrift);
  }
  /** What the browser says: when the context's time `at` is heard. */
  heard = (at) => this.page(this.trueOf(at * 1000) + this.late) - this.unsaid + (this.rnd() * 2 - 1) * this.jitter;
  /** Which moment of the sound is heard at true time 0, told from what plays now (ms): two devices are apart by the difference of theirs. */
  heardLine() {
    const r = this.engine.reading(1);
    return (r.position / (this.engine.ratio * SR)) * 1000 - (this.trueOf((r.frame / SR) * 1000) + this.late);
  }
}
