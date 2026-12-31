// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How devices in one room stay together (every phone a speaker, 0.9, experimental), as plain sums with no sound and no network
// in them, so tests/unit/speaker.test.mjs can run them for ten simulated minutes.
//   APART_MS, OWN_MS, STAY_MS   how far apart two loudspeakers may be, and so how far off one device may be to begin, and to play on
//   OutClock           when this device's output is heard: its audio context's clock against the page's
//   Follower           from how far ahead the sound is: a change of speed too small to hear, or a jump where it is not close
// The way from the host's clock to the sound: the host's time (FarClock, link/clock.js) -> this page's time -> OutClock and the
// person's output offset -> the context's time -> the engine's frame (voice.js).

/**
 * Two loudspeakers that play the same music in one room may be this far apart (ms). Heard from two loudspeakers a sound and its
 * late copy are one sound up to a delay that depends on the sound: 5 to 10 ms for clicks (Freyman, Clifton and Litovsky, J.
 * Acoust. Soc. Am. 1991, who name Thurlow and Parks 1961), 50 ms and more for speech and for music (the same paper; Atten.
 * Percept. Psychophys. 2015, doi:10.3758/s13414-015-0907-4). 20 ms lies between: music stays one, while a sharp drum may already
 * be heard twice. The way through the air is not in it: 1 m between two loudspeakers is 3 ms for a listener beside one of them.
 */
export const APART_MS = 20;
/** So one device may be this far from the host's time, by its own word, to begin (ms). */
export const OWN_MS = APART_MS / 2;
/**
 * One that plays goes on up to here (ms), so that a network a little worse for a moment does not switch it on and off: past it for
 * FAR_FOR_MS it falls silent. At their very worst, by their own words, two are then twice this apart: still one sound for music.
 */
export const STAY_MS = 15;
/**
 * The most a device bends its speed to follow: half a part in a thousand, 0.9 of a hundredth of a semitone. The best listeners
 * tell two tones near 1 kHz apart from a little under one part in a thousand on. It is 2.5 times the most two clocks drift apart
 * (link/clock.js, MOST_DRIFT), so a device that is late catches up by at least 0.3 ms a second.
 */
export const MOST_BEND = 0.0005;

/** The bend grows with the distance: all of it from this far off (ms). */
const FULL_MS = 2;
/** The distance is smoothed over this long (ms): each reading holds the jitter of two clocks. */
const SMOOTH_MS = 1500;
/** A distance over OWN_MS that lasts this long is jumped over (ms). */
export const FAR_FOR_MS = 600;
/** The output's clock went elsewhere (a sleep, another output) when so many readings in a row lie this far (ms, and four times their own spread) from the middle of those before. */
const ELSEWHERE = Object.freeze({ ms: APART_MS, spreads: 4, readings: 3 });

/** The middle value. @param {number[]} list */
export const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Half of the values lie within this of their middle value (the median absolute deviation). @param {number[]} list */
export const spreadOf = (list) => {
  const mid = median(list);
  return median(list.map((v) => Math.abs(v - mid)));
};

export class OutClock {
  /** Readings kept: at five a second the last eight seconds, in which two clocks drift apart by a millisecond at most. */
  static KEPT = 40;
  /** @type {number[]} the page's time at which the context's time 0 would have been heard, by each reading */
  list = [];
  mid = 0;
  spread = Infinity;
  #odd = 0;

  /** What the device module says: the sound of context time `context` is heard at page time `heard` (both ms). Whether it begins anew with it: the clock went elsewhere. @param {number} context @param {number} heard */
  take(context, heard) {
    if (!Number.isFinite(heard)) return false;
    const { readings, ms, spreads } = ELSEWHERE;
    this.#odd = this.ready && Math.abs(heard - context - this.mid) > Math.max(ms, spreads * this.spread) ? this.#odd + 1 : 0;
    this.list.push(heard - context);
    if (this.list.length > OutClock.KEPT) this.list.shift();
    const anew = this.#odd >= readings;
    if (anew) (this.list = this.list.slice(-readings)), (this.#odd = 0);
    this.mid = median(this.list);
    this.spread = spreadOf(this.list);
    return anew;
  }
  /** Whether enough is known to begin. */
  get ready() {
    return this.list.length >= 5;
  }
  /** The page's time at which the context's time `context` is heard (ms). @param {number} context */
  heard(context) {
    return context + this.mid;
  }
  /** The context's time that is heard at the page's time `page` (ms). @param {number} page */
  contextOf(page) {
    return page - this.mid;
  }
}

export class Follower {
  /** How far ahead of the host's word the sound is, smoothed (ms); 0 before the first reading. */
  off = 0;
  #begun = false;
  #far = 0;

  /**
   * The sound is `off` ms ahead (behind: less than 0), `dt` ms after the last time. `bend`: play this much faster than the
   * sound's own speed; `jump`: it is not close and has not been for a while: go to the place at once.
   * @param {number} off @param {number} dt
   */
  step(off, dt) {
    this.off = this.#begun ? this.off + (off - this.off) * Math.min(1, dt / SMOOTH_MS) : off;
    this.#begun = true;
    this.#far = Math.abs(off) > OWN_MS ? this.#far + dt : 0;
    const jump = this.#far >= FAR_FOR_MS;
    return { bend: Math.max(-MOST_BEND, Math.min(MOST_BEND, (-this.off / FULL_MS) * MOST_BEND)), jump };
  }
  /** It has just begun, or jumped: what was measured before says nothing any more. */
  reset() {
    this.off = 0;
    this.#begun = false;
    this.#far = 0;
  }
}
