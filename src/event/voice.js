// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One device as a loudspeaker of the room (every phone a speaker, 0.9, experimental): the host's own device and each guest's
// are the same Voice. It holds the packed sound's samples in an engine of its own (web-audio-kit: one deck, nothing else),
// beside the desk's, and brings each of them out at the moment the host's word says.
//   host's word   { on, at, from }: from the host's time `at` (ms) the sound is at `from` seconds and runs, or rests there
//   told(word)    it is put on the engine's frame that will be heard at that time; one that comes late is joined where it is by now
//   own           how far off this device may be, by its own honest word (ms), of what it is made, and what is the most of it
//   refer()       this output is what the others were compared with (the host's own, once the check has heard it)
//   state         "empty" (no sound yet), "ready", "playing", "unsure" (its own error is over the limit: it stays silent, and
//                 goes on trying) or "stopped" (the browser holds the sound back: it needs a tap)
// While it plays it is steered five times a second (Follower): bent by at most MOST_BEND, never moved while it is close.
// Events: "change" (state, own). Nothing of it is written anywhere; end() lets go of the sound.

import { Engine } from "@chethandvg/web-audio-kit/host.js";
import { Rig as Blocks } from "@chethandvg/web-audio-kit/rig.js";
import { bluetoothSign, engineLimits, heardAt, keptOffset, outputName, outputNow, sameOutput, watchDevices } from "../device.js";
import { only } from "../ear.js";
import { mostGain } from "../level-limit.js";
import { APART_MS, FAR_FOR_MS, Follower, OWN_MS, OutClock, STAY_MS, median } from "./follow.js";
import { Unpacker } from "./pack.js";
import { SPEAKER_WHY } from "./speaker-words.js";
import { playAt, sweepAt } from "./sweep.js";

/** It is steered this often (ms). */
export const STEP_MS = 200;
/** The least time in which a message with a frame surely reaches the engine before that frame (s), a jump's own fade counted in. */
const REACH = 0.15;
/** A place is read again only so long after it was put (s): the readings before still show the old one. */
const LANDED = 0.1;
/** A bend that differs by less than this is not sent. */
const SAME_BEND = 2e-6;

/** The host's clock as its own voice asks for it: its own, never off. */
export const HERE = Object.freeze({ ready: true, far: (/** @type {number} */ t) => t, near: (/** @type {number} */ t) => t, error: () => 0 });

/** @typedef {{ on: boolean, at: number, from: number }} Word */
/** @typedef {{ ready: boolean, far: (at: number) => number, near: (far: number) => number, error: (at: number) => number, hurry?: boolean }} Clock The host's clock, told from this device's (link/clock.js, FarClock). */
/** @typedef {{ ms: number, clock: number, out: number, off: number, set: number, checked: boolean, why: "" | "clock" | "output" | "bluetooth" | "changed" | "off" | "tap" }} Own `checked`: somebody has found how late its output really is; else `ms` stands on the browser's word. */
/** @typedef {Pick<ReturnType<typeof keptOffset>, "how" | "spread"> & Partial<Pick<ReturnType<typeof keptOffset>, "out" | "at">>} Found How the offset was found, and for which output. */
/** @typedef {{ ctx: AudioContext, engine: any, row: import("../device.js").Settings, clock: Clock, now?: () => number, heard?: (at: number) => number, found?: () => Found }} Parts `now`, `heard` (when a context time is heard, by the browser's figures alone) and `found` (how the offset was found): the page's, or a test's. */

export class Voice extends EventTarget {
  /** @param {Parts} parts */
  constructor({ ctx, engine, row, clock, now = () => performance.now(), heard, found = () => keptOffset() }) {
    super();
    this.ctx = ctx;
    this.engine = engine;
    this.row = row;
    this.clock = clock;
    this.now = now;
    this.found = found;
    const bare = { ...row };
    this.heard = heard ?? ((/** @type {number} */ at) => heardAt(ctx, at, Object.assign(bare, { outputOffsetMs: 0 })));
    this.deck = new Blocks(engine).add("deck", { into: [[0, "in_a"]] });
    this.out = new OutClock();
    this.follower = new Follower();
    /** The largest output delay the browser has said (ms): a Bluetooth output may be told truly only at first. */
    this.most = 0;
    /** The output's name, where a page may know it (learn). */
    this.outName = "";
    /** The browser's last words on the output's delay (ms), as many as OutClock keeps. @type {number[]} */
    this.said = [];
    /** When a sound device was last connected or taken away (the clock of the day, ms): an offset found before may be another output's. */
    this.movedAt = 0;
    /** This output is what the others were compared with (refer), and the person's offset it had then. @type {(Found & { offset: number }) | null} */
    this.reference = null;
    /** How loud this device plays (level). */
    this.gain = 1;
    this.unwatch = () => {};
    /** @type {import("./pack.js").Head | null} */
    this.sound = null;
    /** @type {Word | null} */
    this.word = null;
    /** @type {Word | null} the word the engine has */
    this.done = null;
    /** Whether the engine's deck sounds, or will from `frame` on. */
    this.sounding = false;
    this.frame = 0;
    this.bend = 0;
    /** For how long it has been further off than it may play on with (ms). */
    this.over = 0;
    this.stepped = 0;
    /** @type {"empty" | "ready" | "playing" | "unsure" | "stopped"} */
    this.state = "empty";
    /** @type {any} */
    this.timer = 0;
  }

  /**
   * A voice that sounds from `ctx`: call it once the context runs (its start needs a tap).
   * @param {{ ctx: AudioContext, wasm: { module: WebAssembly.Module, bytes: ArrayBuffer }, row: import("../device.js").Settings, clock: Clock }} parts
   */
  static async open({ ctx, wasm, row, clock }) {
    const engine = await Engine.create(ctx, wasm, { limits: only({ decks: 1, trackSamples: engineLimits(row, ctx.sampleRate).trackSamples }), readingsPerSecond: 20 });
    await engine.ready;
    engine.node.connect(ctx.destination);
    const voice = new Voice({ ctx, engine, row, clock });
    voice.timer = setInterval(() => voice.step(), STEP_MS);
    voice.unwatch = watchDevices(() => {
      voice.movedAt = Date.now();
      void voice.learn();
    });
    void voice.learn();
    voice.step();
    return voice;
  }

  /** Asks for the output's name: as it opens, when a sound device comes or goes, and once the microphone was allowed, before which no browser tells it. */
  async learn() {
    this.outName = await outputName(this.ctx);
  }

  /** Lets go of the sound and of the engine. */
  end() {
    clearInterval(this.timer);
    this.unwatch();
    if (this.sounding) this.#silence();
    this.#hurry(false);
    this.sound = this.word = null;
    // the deck fades out first
    setTimeout(() => this.engine.end?.(), 60);
  }

  /** How loud this device plays (1: as the sound is), never over its locked highest level (level-limit.js). @param {number} gain */
  set level(gain) {
    this.gain = gain;
    this.#loud();
  }
  #told = 1;
  /** The level it may have of the one asked for; `on`: it sounds. Where a desk sounds beside it they share the highest level (Rig.beside: speakers.js, start). @type {(gain: number, on: boolean) => number} */
  share = (gain) => Math.min(gain, mostGain());
  /** Its level as it may be now: the one asked for, or the highest that is locked. */
  #loud() {
    const gain = this.share(this.gain, this.sounding || this.frame > this.#frameNow); // told to rest, it sounds until that frame
    if (gain !== this.#told) this.engine.set(this.deck, "gain", (this.#told = gain));
  }

  // --- its clocks -------------------------------------------------------------------------------------------

  /** The context's frame of engine frame 0. */
  get #origin() {
    return this.engine.origin ?? this.ctx.currentTime * this.ctx.sampleRate - (this.engine.reading(0)?.frame ?? 0);
  }
  /** The engine frame that is being made now. */
  get #frameNow() {
    return this.ctx.currentTime * this.ctx.sampleRate - this.#origin;
  }
  /** The host's time at which engine frame `frame` is heard here (ms). @param {number} frame */
  #hostTime(frame) {
    return this.clock.far(this.out.heard(((frame + this.#origin) / this.ctx.sampleRate) * 1000) + this.row.outputOffsetMs);
  }
  /** The context's time that is heard at the host's time `at` (s). @param {number} at */
  #contextAt(at) {
    return this.out.contextOf(this.clock.near(at) - this.row.outputOffsetMs) / 1000;
  }
  /** The place the word wants at the host's time `at` (s). @param {number} at */
  #placeAt(at) {
    const { from, at: since, on } = /** @type {Word} */ (this.word);
    return on ? from + (at - since) / 1000 : from;
  }

  /** How late a sound made now is heard (ms), the person's offset in it. */
  get late() {
    return this.out.ready ? this.out.heard(this.ctx.currentTime * 1000) + this.row.outputOffsetMs - this.now() : 0;
  }

  /** Whether this output looks like Bluetooth (device.js). */
  get sign() {
    return bluetoothSign(this.ctx, this.row, { most: this.most, name: this.outName });
  }

  /** What is known of the output now (device.js), its delay by the middle of the browser's last words. */
  get output() {
    const now = outputNow(this.ctx, this.row, { most: this.most, name: this.outName });
    return this.said.length ? { ...now, said: median(this.said) } : now;
  }

  /** This output is the one the others are compared with, as the check has heard it: what holds for them holds for it, for as long as it is this output with this offset. */
  refer() {
    this.reference = { how: "mic", spread: 1, out: this.output, at: Date.now(), offset: this.row.outputOffsetMs };
    this.step();
  }

  /**
   * How far off this device may be, by its own word: the most the host's clock may be told wrong by, how unsteady the output's clock is, how
   * far the sound is from its place now, and what the way its offset was found leaves open. What the browser says of its output
   * is taken as true unless it looks like Bluetooth, which only a tap, a microphone or the person's own ear can set right. An
   * offset that was found for another output says nothing of this one, and may be wrong by all of itself.
   * @returns {Own}
   */
  get own() {
    const { how, spread, out: of = null, at = Infinity } = this.reference?.offset === this.row.outputOffsetMs ? this.reference : this.found();
    const changed = how !== "" && of !== null && (at < this.movedAt || !sameOutput(of, this.output));
    const known = how !== "" && !changed;
    const clock = this.clock.ready ? this.clock.error(this.now()) : Infinity;
    const out = this.out.ready ? this.out.spread : Infinity;
    const off = this.sounding ? Math.abs(this.follower.off) : 0;
    const blind = this.sign && !known ? Infinity : 0;
    const set = known ? spread : Math.max(blind, changed ? Math.abs(this.row.outputOffsetMs) : 0);
    const ms = clock + out + off + set;
    const most = Math.max(clock, out, off, set);
    return { ms, clock, out, off, set, checked: known, why: ms <= (this.sounding ? STAY_MS : OWN_MS) ? "" : clock === most ? "clock" : changed && set === most ? "changed" : blind ? "bluetooth" : out === most ? "output" : set === most ? "tap" : "off" };
  }

  // --- the sound ---------------------------------------------------------------------------------------------

  /**
   * Takes the packed sound into the engine; its bytes are not needed after. False when a newer one took its place meanwhile.
   * @param {import("./pack.js").Head & { bytes: Uint8Array }} packed
   */
  async load({ bytes, ...head }) {
    if (this.sounding) this.#silence();
    this.sound = this.done = null;
    // the engine takes a track only while its deck is not heard: past what was put on a frame, and the fade
    const quiet = this.frame ? Math.max(this.frame, this.#frameNow) + 2 * this.engine.glideFrames : 0;
    while (quiet && (this.engine.reading(0)?.frame ?? 0) < quiet && this.ctx.state === "running") await this.engine.next("r");
    const from = new Unpacker(head, bytes);
    const { ok } = await this.engine.load(this.deck, { sampleRate: head.rate, channels: /** @type {1 | 2} */ (head.channels), frames: head.frames, read: (_start, n) => from.read(n) }, { chunkSamples: this.row.chunkSamples, window: this.row.loadWindow });
    if (!ok) return false;
    this.sound = head;
    this.step();
    return true;
  }

  /** The host's word (null: none, and what sounds falls silent: its sound is no longer the one picked). @param {Word | null} word */
  told(word) {
    this.word = word;
    if (!word && this.sounding) this.#silence();
    this.step();
  }

  /** The place of the sound that is heard now, by the host's word (s). */
  get place() {
    if (!this.word || !this.sound) return 0;
    const seconds = this.sound.frames / this.sound.rate;
    return Math.min(seconds, Math.max(this.word.from, this.#placeAt(this.clock.far(this.now()))));
  }

  /** The deck fades out now, and does not begin on a frame it was put on that is still to come. */
  #silence() {
    this.engine.send([{ block: this.deck, control: "play", value: 0 }, { block: this.deck, control: "play", value: 0, frame: this.frame }]);
    this.sounding = false;
    this.done = null;
  }

  /** @param {Voice["state"]} state */
  #to(state) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new CustomEvent("change"));
  }

  /** One round: the output's clock is read, the host's word put on its frame, the sound steered. */
  step() {
    const { ctx, engine, deck, sound, word } = this;
    const now = this.now();
    this.#loud(); // the highest level may have been locked, or taken away
    const dt = now - this.stepped;
    if (ctx.state && ctx.state !== "running") {
      if (this.sounding) this.#silence(); // or it would go on from the old place before anything is known of the new one
      this.out = new OutClock(); // when it goes on, the output's clock has moved
      this.done = null;
      return this.#to("stopped");
    }
    if (dt < STEP_MS / 2 && this.done === word) return;
    if (dt >= STEP_MS / 2) {
      if (this.out.take(ctx.currentTime * 1000, this.heard(ctx.currentTime))) this.said = []; // another output, or the sound stood still: what was known of it is over
      this.most = Math.max(this.most, (ctx.outputLatency ?? 0) * 1000);
      this.said.push(outputNow(ctx, this.row).said);
      if (this.said.length > OutClock.KEPT) this.said.shift();
      this.stepped = now;
    }
    // it may not begin, and only a better look at the host's clock can change that: it looks more often meanwhile
    this.#hurry(!!sound && !this.sounding && this.own.why === "clock");
    if (!sound) return this.#to("empty");
    if (!this.out.ready && this.sounding) this.#silence();
    if (!word || !this.out.ready || engine.reading(0) === null) return this.#to(this.sounding ? "playing" : "ready");
    if (word !== this.done) this.#put();
    else if (this.sounding) this.#steer(dt);
    else if (word.on && this.place < sound.frames / sound.rate) this.#put(); // it fell silent: once it may, it goes on
    this.#to(!word.on ? "ready" : this.sounding ? "playing" : this.place >= sound.frames / sound.rate ? "ready" : "unsure");
  }

  /** @param {boolean} on */
  #hurry(on) {
    if (!Object.isFrozen(this.clock)) this.clock.hurry = on; // the host's own clock is this device's: there is nothing to look at
  }

  /** Puts the host's word on the engine: on the frame that is heard at its time, or, where that is past, on one that can still be reached and at the place it has by then. */
  #put() {
    const { engine, deck, sound, word } = this;
    if (!sound || !word) return;
    const asked = this.#contextAt(word.at) * this.ctx.sampleRate - this.#origin;
    const soon = this.#frameNow + REACH * this.ctx.sampleRate;
    const frame = Math.ceil(Math.max(asked, soon));
    if (!word.on) {
      if (this.sounding) engine.set(deck, "play", 0, frame);
      Object.assign(this, { sounding: false, done: word, frame });
      return;
    }
    if (!this.sounding && this.own.ms > OWN_MS) return; // not while it may be this far off: it is asked again at the next step
    const place = this.#placeAt(this.#hostTime(frame));
    if (place >= sound.frames / sound.rate) {
      this.done = word;
      return;
    }
    engine.send([
      { block: deck, control: "rate", value: 1 },
      { block: deck, control: "seek", value: Math.max(0, place) * sound.rate, frame },
      { block: deck, control: "play", value: 1, frame },
    ]);
    Object.assign(this, { sounding: true, done: word, frame, bend: 0 });
    this.follower.reset();
  }

  /** Where the sound is against where the host's word wants it: the speed bent, a jump where it is not close, silence where it cannot say it is near. @param {number} dt */
  #steer(dt) {
    const { engine, deck, sound } = this;
    const r = engine.reading(deck);
    if (!r || !sound || r.frame < this.frame + LANDED * this.ctx.sampleRate) return;
    if (r.position >= sound.frames - 1) {
      this.sounding = false; // it is at its end
      return;
    }
    const off = (r.position / sound.rate - this.#placeAt(this.#hostTime(r.frame))) * 1000;
    const { bend, jump } = this.follower.step(off, dt);
    const { ms, off: far } = this.own;
    this.over = ms > STAY_MS ? this.over + dt : 0;
    if (ms === Infinity || jump || this.over >= FAR_FOR_MS) {
      this.over = 0;
      return ms === Infinity || ms - far > STAY_MS ? this.#silence() : this.#put(); // its place alone is wrong: it goes there
    }
    if (Math.abs(bend - this.bend) < SAME_BEND) return;
    this.bend = bend;
    engine.set(deck, "rate", 1 + bend);
  }

  /**
   * Plays the check sweep so that it is heard at the host's time `at`, whatever the device's own error: this is how it is found.
   * It is no louder than its person set this device: one turned down to nothing plays none. Whether it plays.
   * @param {number} at
   */
  sweep(at) {
    const plays = this.out.ready && this.gain > 0;
    if (plays) playAt(this.ctx, sweepAt(this.ctx.sampleRate), this.#contextAt(at), this.gain);
    return plays;
  }

  /** The context's time, in frames, that is heard here at the host's time `at`: where a microphone's own frames are looked at. @param {number} at */
  frameAt(at) {
    return this.#contextAt(at) * this.ctx.sampleRate;
  }
}
