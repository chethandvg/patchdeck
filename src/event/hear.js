// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A guest hears the host's mix (link/guest.js, `stream`) at a level of its own, and sees the light of what it hears.
//   tap()          inside the tap that asks to listen: a browser lets sound start only there
//   take(stream)   the mix came, or (null) goes no more
//   level          how loud here, 0 to 1, as a channel's Level (0: silent, 1: as it came), never over this device's locked level
//   lights(out)    the light of the three bands now, written into `out`, from the very sound that goes to the speaker
//   stop()         no more sound here
// The browser's own analyser gives the spectrum of the last 43 ms; a band's level is the power between the band's edges
// (design-system, BANDS), and its light is the desk's one rule (levels.js), so a light here means what it means on the desk.

import { BANDS, BAND_NAMES, bandOf } from "@chethandvg/design-system/core.js";
import { startFromTap, watchSound } from "../device.js";
import { mostGain } from "../level-limit.js";
import { lightOfLevel } from "../levels.js";

const SIZE = 2048;
/** What the analyser's window (Blackman, by the standard) leaves of a sound's power, summed over the spectrum: its mean square. */
const WINDOW_POWER = 0.42 ** 2 + 0.5 ** 2 / 2 + 0.08 ** 2 / 2;
/** A new level is reached in about three times this (s), so no step is heard. */
const GLIDE = 0.02;

/** Which band each bin of the analyser belongs to; -1 for what is under or over all of them. @param {number} bins @param {number} rate */
export function bandsOfBins(bins, rate) {
  return Int8Array.from({ length: bins }, (_, i) => {
    const hz = (i * rate) / (2 * bins);
    return hz < BANDS.low.from || hz > BANDS.high.to ? -1 : BAND_NAMES.indexOf(/** @type {any} */ (bandOf(hz)));
  });
}

/**
 * The lights of a spectrum in decibels, as an analyser gives it: a band's RMS level is the root of twice its bins' power (the
 * other half of the spectrum mirrors them), with what the window took given back.
 * @param {ArrayLike<number>} db @param {Int8Array} of bandsOfBins @param {Record<string, number>} out
 */
export function lightsOf(db, of, out) {
  const power = [0, 0, 0];
  for (let i = 0; i < db.length; i += 1) if (of[i] >= 0 && db[i] > -160) power[of[i]] += 10 ** (db[i] / 10);
  BAND_NAMES.forEach((band, i) => (out[band] = lightOfLevel(Math.sqrt((2 * power[i]) / WINDOW_POWER))));
  return out;
}

export class Hear {
  /** @type {AudioContext | null} */
  #ctx;
  /** @type {{ source: MediaStreamAudioSourceNode, el: HTMLAudioElement } | null} */
  #from = null;
  /** @type {GainNode | null} */
  #gain = null;
  /** @type {AnalyserNode | null} */
  #look = null;
  #db = new Float32Array(SIZE / 2);
  /** @type {Int8Array} */
  #bins = new Int8Array(0);
  #level;
  #most = mostGain();
  /** @type {MediaStream | null} */
  #stream = null;
  /** A tap has let sound start here. */
  on = false;
  /** The device stopped the sound (a call, another app): it takes a new tap. */
  stopped = false;

  /** @param {{ ctx: AudioContext | null, level: number, changed: () => void }} o `ctx`: the page's own, still silent; null makes one with the tap. */
  constructor({ ctx, level, changed }) {
    this.#ctx = ctx;
    this.#level = level;
    this.changed = changed;
  }

  /** Whether the mix is heard here now. */
  get hears() {
    return this.on && !this.stopped && !!this.#from;
  }

  get level() {
    return this.#level;
  }
  set level(level) {
    this.#level = level;
    this.#most = mostGain();
    if (this.#ctx) this.#gain?.gain.setTargetAtTime(Math.min(level, this.#most), this.#ctx.currentTime, GLIDE);
  }

  /** @returns {Promise<boolean>} Whether sound may play now. */
  async tap() {
    const first = !this.#gain;
    const ctx = (this.#ctx ??= new AudioContext());
    const started = startFromTap(ctx); // first, while the tap still counts
    if (first) {
      this.#gain = new GainNode(ctx, { gain: Math.min(this.#level, mostGain()) });
      this.#look = new AnalyserNode(ctx, { fftSize: SIZE, smoothingTimeConstant: 0 }); // the desk's own rise and fall comes after
      this.#gain.connect(this.#look);
      this.#gain.connect(ctx.destination);
      this.#bins = bandsOfBins(SIZE / 2, ctx.sampleRate);
      watchSound(ctx, ({ needsTap }) => {
        if (this.stopped === (this.on && needsTap)) return;
        this.stopped = this.on && needsTap;
        this.changed();
      });
    }
    this.on = await started;
    this.stopped = false;
    this.#join();
    this.changed();
    return this.on;
  }

  /** @param {MediaStream | null} stream */
  take(stream) {
    if (stream === this.#stream) return;
    this.#part();
    this.#stream = stream;
    this.#join();
  }

  #join() {
    if (!this.on || !this.#stream || this.#from || !this.#ctx || !this.#gain) return;
    // Chromium hands a far stream's sound on only while an element of the page plays it: a silent one does
    const el = Object.assign(new Audio(), { srcObject: this.#stream, muted: true });
    el.play().catch(() => {});
    const source = this.#ctx.createMediaStreamSource(this.#stream);
    source.connect(this.#gain);
    this.#from = { source, el };
  }

  #part() {
    if (!this.#from) return;
    this.#from.source.disconnect();
    this.#from.el.pause();
    this.#from.el.srcObject = null;
    this.#from = null;
  }

  /** @param {Record<string, number>} out */
  lights(out) {
    if (this.#most !== mostGain()) this.level = this.#level; // the highest level was locked or taken away
    if (!this.hears || !this.#look) return Object.assign(out, { low: 0, mid: 0, high: 0 });
    this.#look.getFloatFrequencyData(this.#db);
    return lightsOf(this.#db, this.#bins, out);
  }

  stop() {
    this.#part();
    this.on = this.stopped = false;
    if (this.#ctx?.state === "running") this.#ctx.suspend().catch(() => {});
  }
}
