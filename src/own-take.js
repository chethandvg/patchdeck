// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A sound of the person's own for a pad of bank 2, taken with the microphone (the pads' Record key; the file choice stands beside
// it). One for the page:
//   record(id)   inside a press: the microphone opens (ear.js) and closes when the take ends: at stop(), once the sound has lasted
//                the settings table's soundSeconds, when nothing was heard for as long, when the microphone is taken away, and
//                when its pads leave the desk or are switched off, or the page goes; at the latest by the clock (TIMES)
//   hear()       plays what was taken past the desk's engine, as loud as the pad will be: no take of the recorder and no guest gets it.
//                Under a locked highest level it is softer where it has to be, and the desk makes room for it (Rig.beside)
//   keep(n)      puts it on pad sound n, as a file's sound is put there (main.js, padSound); drop() throws it away
//   state        "idle", "opening", "recording" or "made"; seconds: how long the sound is so far (0 while none was heard)
//   taking       whether the microphone is open now, or being opened; it is not while another tab's sound is open (tabs.js), and
//                never while visitors work the desk (Rig.visitors)
// The silence before the sound is cut (cutStart). Nothing is written anywhere: a pad's own sound lasts for the visit, as a file's does.

import { gainOf } from "@chethandvg/design-system/core.js";
import { openEar } from "./ear.js";
import { whyClosed } from "./inputs.js";
import { tabRule } from "./tabs.js";
import { t } from "./text.js";
import { sayShort } from "./units.js";
import { whyOf } from "./why.js";

/** What counts as sound: a hundredth of a second whose peak is over this share of the loudest one's (30 dB under it), and over the floor (-50 dBFS), which a quiet room's noise stays under. */
const SHARE = 10 ** (-30 / 20);
const FLOOR = 10 ** (-50 / 20);
/** This much before the first of them is kept, faded in, so that a soft beginning is not cut off (s). */
const LEAD = 0.01;
/**
 * The microphone is open for at most this many times the longest sound, and OVER seconds more. The take's beginning moves on when a sound
 * comes that is far louder than what was heard before: nothing is heard for nearly as long as the longest sound, then something soft
 * for as long, then what was meant.
 */
const TIMES = 3;
const OVER = 2;
/** A take is heard this much after the desk is told to make room for it (s): the way to the engine, and its limiter's glide. */
const ROOM_S = 0.05;

/** The loudest sample. @param {Float32Array} x */
const peakOf = (x) => x.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
/** Which of these peaks is the first that is sound; -1 for none. @param {number[]} peaks */
const firstOf = (peaks) => {
  const bar = Math.max(FLOOR, SHARE * Math.max(0, ...peaks));
  return peaks.findIndex((p) => p >= bar);
};

/**
 * The samples from where the sound begins, or null where there is none in them.
 * @param {Float32Array} x @param {number} rate
 */
export function cutStart(x, rate) {
  const per = Math.max(1, Math.round(rate / 100));
  const first = firstOf(Array.from({ length: Math.ceil(x.length / per) }, (_, i) => peakOf(x.subarray(i * per, (i + 1) * per))));
  if (first < 0) return null;
  const lead = Math.min(first * per, Math.round(LEAD * rate));
  const out = x.slice(first * per - lead);
  for (let i = 0; i < lead; i += 1) out[i] *= i / lead;
  return out;
}

export class OwnTake extends EventTarget {
  /** @type {"idle" | "opening" | "recording" | "made"} */
  state = "idle";
  /** The pads that take it. */
  id = "";
  seconds = 0;
  /** What was last said, for the pads' own line. */
  said = "";
  /** @type {{ sampleRate: number, channels: Float32Array[] } | null} */
  sound = null;
  /** @type {Awaited<ReturnType<typeof openEar>> | null} */
  #ear = null;
  /** @type {any} the module as it was when the take began */
  #module = null;
  /** Each take's own number: what comes back late belongs to none. */
  #turn = 0;
  /** @type {AudioBufferSourceNode | null} */
  #playing = null;

  /**
   * @param {{ rig: import("./rig.js").Rig, ctx: AudioContext | null, row: import("./device.js").Settings, start: () => Promise<any>, say: (text: string) => void,
   *   put: (id: string, n: number, name: string, sound: { sampleRate: number, channels: Float32Array[] }) => Promise<boolean>, open?: typeof openEar, g?: any }} parts
   *   `start` starts the page's sound, `say` speaks one event, `put` puts a sound on a pad and says so; `open` and `g`: the microphone and the page, or a test's.
   */
  constructor({ rig, ctx, row, start, say, put, open = openEar, g = globalThis }) {
    super();
    Object.assign(this, { rig, ctx, row, start, tell: say, put, open, g });
    /** @type {import("./rig.js").Rig} */
    this.rig = rig;
    /** @type {AudioContext | null} */
    this.ctx = ctx;
    rig.addEventListener("change", () => {
      if (this.state !== "idle" && (rig.get(this.id) !== this.#module || !this.#module.on)) this.drop();
    });
    g.addEventListener?.("pagehide", () => this.drop());
  }

  get taking() {
    return this.state === "opening" || this.state === "recording";
  }

  /** @param {OwnTake["state"]} state @param {string} [said] */
  #to(state, said = "") {
    Object.assign(this, { state, said });
    if (said) /** @type {any} */ (this).tell(said);
    this.dispatchEvent(new Event("change"));
  }

  /** Begins a take for the pads `id`; one that was made before and not kept goes. @param {string} id */
  async record(id) {
    const module = this.rig.get(id);
    if (this.taking || !module?.on || this.rig.visitors) return;
    const { row, start, open, tell, g } = /** @type {any} */ (this);
    const held = tabRule(this.rig, "own"); // another tab's sound is open: the pads say so for as long as it is
    if (held) return tell(held);
    this.drop();
    this.id = id;
    this.#module = module;
    const turn = (this.#turn += 1);
    this.seconds = 0;
    this.#to("opening");
    const begun = start(); // first, while the press still counts
    begun.catch(() => {});
    /** @type {number[]} */
    const peaks = [];
    try {
      if (!this.ctx) await begun; // no sound here at all: it says why
      const long = row.tapFrames / /** @type {AudioContext} */ (this.ctx).sampleRate; // each piece, in seconds
      const part = (/** @type {Float32Array} */ data) => {
        if (turn !== this.#turn || this.state === "made") return;
        peaks.push(peakOf(data));
        const first = firstOf(peaks);
        this.seconds = first < 0 ? 0 : Math.min(row.soundSeconds, (peaks.length - first) * long);
        // (a piece more than the longest sound: the cut finds its beginning inside the first one)
        if ((first < 0 ? peaks.length : peaks.length - first - 1) * long >= row.soundSeconds) void this.stop();
      };
      const most = TIMES * row.soundSeconds + OVER;
      const ear = await open({ ctx: this.ctx, wasm: begun.then((/** @type {any} */ s) => s.wasm), row, most, part });
      if (turn !== this.#turn) return void ear.stop(); // thrown away while the browser asked
      this.#ear = ear;
      // by the clock too, whatever comes from the microphone: a phone call stops the sound, and no piece comes any more
      g.setTimeout(() => turn === this.#turn && void this.stop(), most * 1000);
      ear.track?.addEventListener("ended", () => turn === this.#turn && void this.stop());
      this.#to("recording", t("pads.take.now", { time: sayShort(row.soundSeconds) }));
    } catch (/** @type {any} */ err) {
      if (turn !== this.#turn) return;
      this.#to("idle", err?.code || err?.plain ? whyClosed(err) : t("pads.take.failed", { why: whyOf(err) }));
    }
  }

  /** Ends the take: the microphone closes at once, and the sound waits to be heard, kept or thrown away. */
  async stop() {
    const ear = this.#ear;
    if (!ear) return this.state === "opening" ? this.drop() : undefined;
    this.#ear = null;
    const turn = this.#turn;
    const { x, rate } = await ear.stop();
    if (turn !== this.#turn) return;
    const { soundSeconds } = /** @type {any} */ (this).row;
    const cut = cutStart(x, rate)?.slice(0, Math.round(soundSeconds * rate));
    if (!cut) return this.#to("idle", t("pads.take.silent"));
    this.sound = { sampleRate: rate, channels: [cut] };
    this.seconds = cut.length / rate;
    this.#to("made", t("pads.take.made", { time: sayShort(this.seconds) }));
  }

  /** Plays it, as loud as its pads and the master would. */
  hear() {
    const { ctx, sound } = this;
    if (!ctx || !sound) return;
    this.#hush();
    const loud = peakOf(sound.channels[0]) * this.#module.controls.level * gainOf(this.rig.get("master")?.controls.level ?? 0.5);
    const level = this.rig.beside("take", loud) / (peakOf(sound.channels[0]) || 1);
    const buffer = ctx.createBuffer(1, sound.channels[0].length, sound.sampleRate);
    buffer.copyToChannel(/** @type {Float32Array<ArrayBuffer>} */ (sound.channels[0]), 0);
    const node = new AudioBufferSourceNode(ctx, { buffer });
    node.connect(new GainNode(ctx, { gain: level })).connect(ctx.destination);
    node.addEventListener("ended", () => this.#playing === node && this.#hush());
    node.start(ctx.currentTime + ROOM_S);
    this.#playing = node;
  }
  #hush() {
    if (!this.#playing) return;
    this.#playing.stop();
    this.#playing = null;
    this.rig.beside("take", 0, false);
  }

  /** Puts it on pad sound `n` of its pads; it stays here where the pad did not take it. @param {number} n @param {string} name */
  async keep(n, name) {
    const { sound, id } = this;
    if (this.state !== "made" || !sound) return;
    const turn = this.#turn;
    if ((await /** @type {any} */ (this).put(id, n, name, sound)) && turn === this.#turn) this.drop();
  }

  /** Throws away what was taken, or ends a take that runs with nothing kept. @param {string} [said] */
  drop(said = "") {
    this.#turn += 1;
    void this.#ear?.stop();
    this.#ear = null;
    this.#hush();
    this.sound = null;
    this.seconds = 0;
    if (this.state !== "idle" || said) this.#to("idle", said);
  }
}
