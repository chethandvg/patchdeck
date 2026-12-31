// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The check sweep of devices that play together: each plays it in turn, and where it stands in what one microphone heard says
// how late each device is against the others (speakers.js). A sweep is found by correlation also under noise, and its first
// arrival is told from its echoes; one that is not there is said to be missing, never guessed.

import { mostGain } from "../level-limit.js";

/** The sweep: this long (s), rising between these pitches (Hz), which a phone's small speaker and Bluetooth carry; and how loud. */
const SECONDS = 0.06;
const RISES = /** @type {const} */ ([1500, 7500]);
export const SWEEP_LEVEL = 0.4;
/** Soft ends (s). */
const ENDS = 0.008;
/** A peak this many times the middle of the correlation stands out; noise alone stays under 7 (over a window of a second and a bit). */
const CLEAR = 10;
/**
 * And what is heard there has to be the sweep: of its strength this share at least is the sweep's own (0 to 1). A beep, a clap or music stands
 * out too, but has under 0.2 of it; a sweep half as strong as the noise around it has 0.45.
 */
const LIKE = 0.3;
/** The first arrival is the earliest peak this near (s) before the highest that has this share of it: an echo can be the louder. */
const BEFORE = 0.03;
const SHARE = 0.5;

/** The sweep at `rate`. @param {number} rate */
export function sweepAt(rate) {
  const n = Math.round(SECONDS * rate);
  const out = new Float32Array(n);
  const [from, to] = RISES;
  for (let i = 0; i < n; i += 1) {
    const s = i / rate;
    const end = Math.min(1, s / ENDS, (n - 1 - i) / rate / ENDS);
    out[i] = Math.sin(2 * Math.PI * (from * s + ((to - from) * s * s) / (2 * SECONDS))) * Math.sin((Math.PI / 2) * end) ** 2 * SWEEP_LEVEL;
  }
  return out;
}

/** Places looked at in one go: well under a millisecond's work. */
const PART = 64;
/** Looking for a sweep stops this often for the page to work (ms). */
const SLICE_MS = 8;

/**
 * Where `sweep` begins in `x` between frames `from` and `to`: { at, clear }, the frame (with its part of a frame) of its first arrival and how
 * far its peak stands out; null where it is not there.
 * @param {Float32Array} x @param {Float32Array} sweep @param {number} rate @param {number} from @param {number} to
 */
export function findSweep(x, sweep, rate, from, to) {
  const looks = look(x, sweep, rate, from, to);
  for (;;) {
    const { done, value } = looks.next();
    if (done) return value;
  }
}

/** The same in slices, so that the page answers meanwhile: a quarter of a second's sums on a laptop. `rest` waits between two. @param {Float32Array} x @param {Float32Array} sweep @param {number} rate @param {number} from @param {number} to @param {() => Promise<unknown>} rest */
export async function seekSweep(x, sweep, rate, from, to, rest) {
  const looks = look(x, sweep, rate, from, to);
  for (;;) {
    for (const until = performance.now() + SLICE_MS; performance.now() < until; ) {
      const { done, value } = looks.next();
      if (done) return value;
    }
    await rest();
  }
}

/** @param {Float32Array} x @param {Float32Array} sweep @param {number} rate @param {number} from @param {number} to @returns {Generator<undefined, { at: number, clear: number } | null, undefined>} */
function* look(x, sweep, rate, from, to) {
  const first = Math.max(0, Math.floor(from));
  const n = Math.min(x.length - sweep.length, Math.ceil(to)) - first;
  if (n < 3) return null;
  const c = new Float32Array(n);
  let best = 0;
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    for (let j = 0, o = first + i; j < sweep.length; j += 1) sum += x[o + j] * sweep[j];
    c[i] = Math.abs(sum);
    if (c[i] > c[best]) best = i;
    if (i % PART === PART - 1) yield;
  }
  const middle = Float32Array.from(c).sort()[n >> 1];
  if (!(c[best] > 0) || c[best] < CLEAR * middle) return null;
  let [own, there] = [0, 0];
  for (let j = 0; j < sweep.length; j += 1) {
    own += sweep[j] ** 2;
    there += x[first + best + j] ** 2;
  }
  if (c[best] < LIKE * Math.sqrt(own * there)) return null;
  let at = best;
  for (let i = Math.max(1, best - Math.round(BEFORE * rate)); i < best; i += 1) {
    // a crest of the envelope, not of the sweep's own wave: none higher within half a millisecond
    if (c[i] < SHARE * c[best]) continue;
    let top = i;
    for (let j = i; j <= Math.min(best, i + Math.round(rate / 2000)); j += 1) if (c[j] > c[top]) top = j;
    at = top;
    break;
  }
  // the crest between the frames, by the parabola through its three
  const [a, b, d] = [c[at - 1] ?? c[at], c[at], c[at + 1] ?? c[at]];
  const bow = a - 2 * b + d;
  return { at: first + at + (bow < 0 ? (a - d) / (2 * bow) : 0), clear: middle > 0 ? c[best] / middle : Infinity };
}

/**
 * Plays samples at a context's time, exact to the frame, past the desk's engine: the check sweep, the click of the delay tool.
 * @param {AudioContext} ctx @param {Float32Array} samples @param {number} when Seconds.
 * @param {number} gain What the person set for the sound it stands beside: these are turned down with it, and never up.
 * @returns {() => void} Takes it back.
 */
export function playAt(ctx, samples, when, gain) {
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  const loud = Math.min(1, gain) * mostGain(); // under the device's locked highest level too
  buffer.copyToChannel(samples.map((v) => v * loud), 0);
  const node = new AudioBufferSourceNode(ctx, { buffer });
  node.connect(ctx.destination);
  node.start(Math.max(when, ctx.currentTime));
  return () => {
    node.stop();
    node.disconnect();
  };
}
