// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The form in which finished sound goes to the phones that play it together (speakers.js): 16-bit samples, packed with
// nothing lost, so that every device holds the same ones. The file itself is smaller, but each browser's own decoder would
// read it, and those begin a compressed file at different places (docs/events.md, "Every phone a speaker", has the sizes and times).
// Samples as they are would take longer to send and the same room to hold.
//   packer({ rate, channels })   the sound as the deck of the engine would hold it, packed a block at a time (step), so a page can
//                                draw between two blocks; then { frames, rate, channels, bytes }
//   Unpacker(head, bytes)        read(frames): the next frames as interleaved 16-bit samples. The bytes may still be arriving:
//                                ready(end) says how many frames the first `end` bytes surely hold
// A block holds BLOCK frames (the last what is left) and begins on a whole byte: its length in bytes (3 bytes), how its two channels
// are kept (left and right, or one of them or their middle with their difference; 1 byte), then each channel: the order of
// the difference it is kept as (0 to 4: a sample, less what its last ones say it would be) and, for each PART samples, the size k
// of its Rice code. That is how lossless audio files work; the predictors are the fixed ones of Shorten (T. Robinson, 1994).

import { quantize } from "@chethandvg/web-audio-kit/host.js";

/** Frames of a block. */
export const BLOCK = 4096;
/** Samples of a block that share one size of code. */
const PART = 512;
/** A code this long is given up for the number itself. */
const LONG = 24;
/** Bytes before a block's bits: its length and how its channels are kept. */
const HEAD = 4;
/** The pairs two channels may be kept as; of [left, right, middle, side] which two. */
const PAIRS = /** @type {const} */ ([[0, 1], [0, 3], [3, 1], [2, 3]]);

/** @typedef {{ frames: number, rate: number, channels: number }} Head */

class Bits {
  /** @param {Uint8Array} bytes @param {number} at */
  constructor(bytes, at) {
    this.bytes = bytes;
    this.at = at;
    /** The bits not written or read yet: the lowest n of them. */
    this.hold = 0;
    this.n = 0;
  }
  /** Writes the `n` low bits of v (n at most 24). @param {number} v @param {number} n */
  put(v, n) {
    this.hold = (this.hold << n) | (v & ((1 << n) - 1)); // never more than 7 + 24 bits held
    this.n += n;
    while (this.n >= 8) {
      this.n -= 8;
      this.bytes[this.at++] = this.hold >>> this.n;
    }
  }
  /** Fills the last byte. */
  end() {
    if (this.n) this.put(0, 8 - this.n);
  }
  /** Reads n bits (at most 24). @param {number} n */
  get(n) {
    while (this.n < n) {
      this.hold = (this.hold << 8) | this.bytes[this.at++];
      this.n += 8;
    }
    this.n -= n;
    return (this.hold >>> this.n) & ((1 << n) - 1);
  }
}

/** Each sample less what its last `order` ones say, into `out`; the first ones of a block are predicted from silence. @param {Int32Array} x @param {number} n @param {number} order @param {Int32Array} out */
function differ(x, n, order, out) {
  let [a, b, c, d] = [0, 0, 0, 0];
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const v = x[i];
    const r = order === 0 ? v : order === 1 ? v - a : order === 2 ? v - 2 * a + b : order === 3 ? v - 3 * a + 3 * b - c : v - 4 * a + 6 * b - 4 * c + d;
    d = c;
    c = b;
    b = a;
    a = v;
    out[i] = r;
    sum += r < 0 ? -r : r;
  }
  return sum;
}

/** The order whose differences are least, and their sum. @param {Int32Array} x @param {number} n @param {Int32Array} room */
function bestOrder(x, n, room) {
  let best = { order: 0, sum: Infinity };
  for (let order = 0; order <= 4; order += 1) {
    const sum = differ(x, n, order, room);
    if (sum < best.sum) best = { order, sum };
  }
  return best;
}

/** @param {Bits} out @param {Int32Array} r @param {number} n */
function writeCodes(out, r, n) {
  for (let from = 0; from < n; from += PART) {
    const to = Math.min(n, from + PART);
    let sum = 0;
    for (let i = from; i < to; i += 1) sum += r[i] < 0 ? -r[i] : r[i];
    // the size at which the code of the mean is shortest
    const mean = (2 * sum) / (to - from);
    let k = 0;
    while (k < 20 && mean > 1.4 * (1 << k)) k += 1;
    out.put(k, 5);
    for (let i = from; i < to; i += 1) {
      const u = r[i] < 0 ? -2 * r[i] - 1 : 2 * r[i];
      const q = u >>> k;
      if (q < LONG) {
        out.put(1, q + 1 > 24 ? 24 : q + 1);
        if (k) out.put(u, k);
      } else {
        out.put(0, 24);
        out.put(u >>> 12, 12);
        out.put(u, 12);
      }
    }
  }
}

/** @param {Bits} from @param {Int32Array} x @param {number} n */
function readChannel(from, x, n) {
  const order = from.get(3);
  let [a, b, c, d] = [0, 0, 0, 0];
  for (let at = 0; at < n; at += PART) {
    const to = Math.min(n, at + PART);
    const k = from.get(5);
    for (let i = at; i < to; i += 1) {
      let q = 0;
      while (q < LONG && !from.get(1)) q += 1;
      const u = q === LONG ? from.get(12) * 4096 + from.get(12) : (q << k) | (k ? from.get(k) : 0);
      const r = u & 1 ? -((u + 1) >>> 1) : u >>> 1;
      const v = order === 0 ? r : order === 1 ? r + a : order === 2 ? r + 2 * a - b : order === 3 ? r + 3 * a - 3 * b + c : r + 4 * a - 6 * b + 4 * c - d;
      d = c;
      c = b;
      b = a;
      a = v;
      x[i] = v;
    }
  }
}

/**
 * Packs a decoded sound (its first two channels), as the engine's deck rounds it to 16 bits.
 * @param {{ sampleRate: number, channels: Float32Array[] }} sound
 */
export function packer({ sampleRate, channels: all }) {
  const channels = Math.min(2, all.length);
  const frames = all[0].length;
  const x = [0, 1, 2, 3].map(() => new Int32Array(BLOCK));
  const r = new Int32Array(BLOCK);
  /** The largest a block can be: every code given up for its number, and what a size takes. */
  const most = HEAD + channels * Math.ceil((BLOCK * 48 + (BLOCK / PART) * 5 + 3) / 8) + 1;
  let bytes = new Uint8Array(Math.max(most, Math.ceil(frames * channels * 1.5)));
  let [frame, at] = [0, 0];
  return {
    /** Packs up to `blocks` blocks; false once all of it is packed. */
    step(blocks = 1) {
      for (let i = 0; i < blocks && frame < frames; i += 1) {
        const n = Math.min(BLOCK, frames - frame);
        if (at + most > bytes.length) {
          const more = new Uint8Array(bytes.length + Math.max(most, bytes.length >> 2));
          more.set(bytes.subarray(0, at));
          bytes = more;
        }
        for (let c = 0; c < channels; c += 1) for (let j = 0; j < n; j += 1) x[c][j] = quantize(all[c][frame + j]);
        let kept = [{ x: x[0], ...bestOrder(x[0], n, r) }];
        let pair = 0;
        if (channels === 2) {
          for (let j = 0; j < n; j += 1) {
            x[2][j] = (x[0][j] + x[1][j]) >> 1;
            x[3][j] = x[0][j] - x[1][j];
          }
          const tried = [kept[0], ...[1, 2, 3].map((c) => ({ x: x[c], ...bestOrder(x[c], n, r) }))];
          const cost = PAIRS.map(([a, b]) => tried[a].sum + tried[b].sum);
          pair = cost.indexOf(Math.min(...cost));
          kept = PAIRS[pair].map((c) => tried[c]);
        }
        const out = new Bits(bytes, at + HEAD);
        for (const one of kept) {
          out.put(one.order, 3);
          differ(one.x, n, one.order, r);
          writeCodes(out, r, n);
        }
        out.end();
        const size = out.at - at;
        bytes.set([size & 255, (size >> 8) & 255, size >> 16, pair], at);
        at = out.at;
        frame += n;
      }
      return frame < frames;
    },
    /** How much of it is packed, 0 to 1. */
    get share() {
      return frames ? frame / frames : 1;
    },
    /** All of it, once step() said false. */
    get packed() {
      return { frames, rate: Math.round(sampleRate), channels, bytes: bytes.subarray(0, at) };
    },
  };
}

export class Unpacker {
  /** @param {Head} head @param {Uint8Array} bytes */
  constructor({ frames, channels }, bytes) {
    this.frames = frames;
    this.channels = channels;
    this.bytes = bytes;
    /** The block being given: its samples, and how many of them went out; where the next one begins. */
    this.x = [0, 1].map(() => new Int32Array(BLOCK));
    this.have = 0;
    this.given = 0;
    this.at = 0;
    this.done = 0;
  }

  /** The next block's samples in this.x. Throws for bytes that hold no block: whoever sent them, nothing past them is read. */
  #block() {
    const { bytes, at, channels, x } = this;
    const n = Math.min(BLOCK, this.frames - this.done);
    const size = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
    const pair = PAIRS[bytes[at + 3]];
    if (n <= 0 || !pair || size <= HEAD || at + size > bytes.length) throw new Error("no block of a packed sound");
    const from = new Bits(bytes.subarray(0, at + size), at + HEAD);
    for (let c = 0; c < channels; c += 1) readChannel(from, x[c], n);
    if (from.at !== at + size) throw new Error("a block of a packed sound with another length");
    const [l, r] = x;
    if (channels === 2 && pair !== PAIRS[0]) {
      for (let j = 0; j < n; j += 1) {
        const [a, b] = [l[j], r[j]];
        if (pair === PAIRS[1]) r[j] = a - b;
        else if (pair === PAIRS[2]) l[j] = a + b;
        else {
          const sum = 2 * a + (b & 1); // the halving lost the last bit, which the difference has too
          l[j] = (sum + b) >> 1;
          r[j] = (sum - b) >> 1;
        }
      }
    }
    this.at += size;
    this.done += n;
    this.have = n;
    this.given = 0;
  }

  /** The next `frames` frames (fewer at the end), interleaved. @param {number} frames */
  read(frames) {
    const { channels, x } = this;
    const n = Math.min(frames, this.have - this.given + this.frames - this.done);
    const out = new Int16Array(n * channels);
    for (let o = 0; o < n; ) {
      if (this.given === this.have) this.#block();
      const some = Math.min(n - o, this.have - this.given);
      for (let c = 0; c < channels; c += 1) for (let j = 0; j < some; j += 1) out[(o + j) * channels + c] = x[c][this.given + j];
      this.given += some;
      o += some;
    }
    return out;
  }
}
