// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The other device's clock, told from this one's (DJ build plan, 5.5). A guest sends probes on the fast channel; the host
// answers with the times it got the probe and sent the answer. Of one exchange, with `at` and `back` on this clock and `got`
// and `sent` on the far one, the far clock is ahead by an amount that is surely between sent - back and got - at, whatever
// the two ways took: the width of that span is the round trip.
//   FarClock   probes in bursts; of each burst the exchange with the least round trip is kept (it waited least in queues).
//              A line through the kept ones follows the drift between the two clocks. error() is the most the answer can be
//              wrong by, as long as the two clocks run within MOST_DRIFT of each other: it comes from the spans alone, so it
//              holds also where one way is slower than the other, which no measurement between two devices can tell
//   FarBeat    the host's beat as a line in the host's time: so the beat now, and when a beat comes
//   snapBeat   the first beat of a grid at or after a place
// A phone that slept can come back with its clock behind (a browser may stop counting while the device sleeps): the kept spans
// then contradict the newest, and the clock starts again from that one. Nothing here knows of a network or of sound, so
// "every phone a speaker" (0.9) uses it as it is.

/** Probes in a burst, the time between them, the pause after a burst: short for the first bursts and while somebody waits for a better answer (`hurry`), then long (ms). */
export const BURST = 8;
export const PROBE_MS = 40;
const PAUSES = Object.freeze({ first: 400, bursts: 4, later: 4000 });
/** The most two clocks are taken to run apart: 200 parts in a million, each device's crystal 100 off its mark (they are made to be within 20 to 100). */
export const MOST_DRIFT = 200e-6;
/** What a browser rounds its clock to at most (Firefox and Safari: 1 ms; Chromium 0.1 ms): each span is wider by it on both sides. */
export const GRAIN_MS = 1;
/** Kept bursts (about two minutes), and the least time and number of them a drift is told from. */
const KEPT = 30;
const DRIFT_FROM = Object.freeze({ ms: 15000, bursts: 5 });

/** @typedef {{ t: number, off: number, low: number, high: number, trip: number }} Exchange At time t (this clock), the far clock is ahead by off, surely from low to high; its round trip. */

export class FarClock {
  /** @param {() => number} [now] This device's clock, in ms. */
  constructor(now = () => performance.now()) {
    this.now = now;
    /** What is known is not enough for somebody (event/voice.js: a loudspeaker that may not begin yet): the bursts follow each other quickly until it is. */
    this.hurry = false;
    this.sent = 0;
    /** @type {Map<number, number>} probes on their way: number -> when it was sent */
    this.out = new Map();
    /** @type {Map<number, Exchange>} the best exchange of each burst */
    this.best = new Map();
    /** @type {{ t: number, off: number, slope: number } | null} */
    this.line = null;
  }

  /** The next probe's fields, and in how many ms the one after it is due. */
  probe() {
    const n = (this.sent += 1);
    const at = this.now();
    this.out.set(n, at);
    if (this.out.size > 4 * BURST) this.out.delete(/** @type {number} */ (this.out.keys().next().value)); // lost ones
    const bursts = n / BURST;
    return { n, at, next: n % BURST ? PROBE_MS : bursts < PAUSES.bursts || this.hurry ? PAUSES.first : PAUSES.later };
  }

  /**
   * An answer came: `at` is checked against the probe it names, so an answer to no probe, or a second one, counts for nothing.
   * @param {{ n: number, at: number, got: number, sent: number }} m @param {number} [back]
   * @returns {boolean} Whether it was taken.
   */
  echo({ n, at, got, sent }, back = this.now()) {
    if (this.out.get(n) !== at || sent < got || back < at) return false;
    this.out.delete(n);
    const [low, high] = [sent - back - GRAIN_MS, got - at + GRAIN_MS];
    if (low > high) return false; // the answer says it was held for longer than the round trip took
    /** @type {Exchange} */
    const e = { t: (at + back) / 2, off: (low + high) / 2, low, high, trip: Math.max(0, back - at - (sent - got)) };
    const burst = Math.floor((n - 1) / BURST);
    const [lowest, highest] = this.#span(e.t);
    if (low > highest || high < lowest) this.best.clear(); // a clock jumped: what was known of it is gone
    const had = this.best.get(burst);
    if (!had || e.trip < had.trip) this.best.set(burst, e);
    if (this.best.size > KEPT) this.best.delete(/** @type {number} */ (this.best.keys().next().value));
    this.#fit();
    return true;
  }

  /** Whether anything is known of the far clock. */
  get ready() {
    return this.best.size > 0;
  }

  /** The latest burst's least round trip, in ms (0 before the first). */
  get trip() {
    return [...this.best.values()].at(-1)?.trip ?? 0;
  }

  /** What the kept spans leave possible at time `t`, each widened by the most the clocks may have drifted since. @param {number} t @returns {[number, number]} */
  #span(t) {
    let [low, high] = [-Infinity, Infinity];
    for (const e of this.best.values()) {
      const drift = (Math.abs(t - e.t) + e.trip) * MOST_DRIFT;
      low = Math.max(low, e.low - drift);
      high = Math.min(high, e.high + drift);
    }
    return [low, high];
  }

  /** The line through the kept exchanges, each weighing the more the less it waited beyond the best of them; its slope only once they span long enough to tell one. */
  #fit() {
    const list = [...this.best.values()];
    const least = Math.min(...list.map((e) => e.trip));
    const weigh = (/** @type {Exchange} */ e) => 1 / (GRAIN_MS + e.trip - least) ** 2;
    const sum = (/** @type {(e: Exchange) => number} */ of) => list.reduce((s, e) => s + weigh(e) * of(e), 0);
    const all = sum(() => 1);
    const [t, off] = [sum((e) => e.t) / all, sum((e) => e.off) / all];
    const long = list.length >= DRIFT_FROM.bursts && /** @type {Exchange} */ (list.at(-1)).t - list[0].t >= DRIFT_FROM.ms;
    const slope = long ? sum((e) => (e.t - t) * (e.off - off)) / sum((e) => (e.t - t) ** 2) : 0;
    this.line = { t, off, slope: Math.min(MOST_DRIFT, Math.max(-MOST_DRIFT, slope)) };
  }

  /** How far the far clock is ahead at this device's time `at`, in ms: the line, never outside what the spans allow (0 before anything is known). @param {number} [at] */
  ahead(at = this.now()) {
    if (!this.line) return 0;
    const [low, high] = this.#span(at);
    return Math.min(high, Math.max(low, this.line.off + this.line.slope * (at - this.line.t)));
  }

  /** The most `ahead` can be wrong by at `at`, in ms (Infinity before anything is known). @param {number} [at] */
  error(at = this.now()) {
    if (!this.line) return Infinity;
    const [low, high] = this.#span(at);
    const ahead = this.ahead(at);
    return Math.max(high - ahead, ahead - low);
  }

  /** The far clock's time at this device's time `at`. @param {number} [at] */
  far(at = this.now()) {
    return at + this.ahead(at);
  }

  /** This device's time at the far clock's time `far` (one step of correction: the drift over the few seconds between is under a thousandth of a ms). @param {number} far */
  near(far) {
    const at = far - this.ahead();
    return far - this.ahead(at);
  }
}

/** The first beat of a grid of `grid` beats at or after `beat` (sound.js counts the same way); with no grid, the place itself. @param {number} beat @param {number} grid */
export const snapBeat = (beat, grid) => (grid > 0 ? Math.ceil(beat / grid - 1e-9) * grid : beat);

export class FarBeat {
  /** @type {{ at: number, beat: number, bpm: number, late: number } | null} the host's word: at its time `at` its desk was at `beat`, at `bpm`; its sound leaves its speaker `late` ms after it is made */
  said = null;
  /** The host's word; one that was overtaken by a newer is left out. @param {{ at: number, beat: number, bpm: number, late: number }} m */
  take({ at, beat, bpm, late }) {
    if (!this.said || at >= this.said.at) this.said = { at, beat, bpm, late };
  }
  /** The beat at the host's time `far` (0 before its first word). @param {number} far */
  beatAt(far) {
    return this.said ? this.said.beat + ((far - this.said.at) * this.said.bpm) / 60000 : 0;
  }
  /** The host's time at which `beat` comes. @param {number} beat */
  timeOf(beat) {
    return this.said ? this.said.at + ((beat - this.said.beat) * 60000) / this.said.bpm : Infinity;
  }
}
