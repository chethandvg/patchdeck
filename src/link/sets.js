// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One side's sets on their way out, the same for a guest's hand and for the host's desk. A number that moves (a slider) goes
// on the fast channel, at most once in MOVE_MS a control, the newest value only; when it has stood still for REST_MS its last
// value goes once more on the channel that never loses one. Anything else (a switch, a choice, a pad's hit) goes there at once.
// Each set carries a growing number `n`; Newest drops one that comes after a newer one of the same control.

/** The least time between two sets of one moving control, and how long it stands before its last value is sent for good (ms). */
export const MOVE_MS = 33;
export const REST_MS = 120;

const nameOf = (/** @type {string} */ module, /** @type {string} */ control) => `${module} ${control}`;

export class Sets {
  /** @param {(set: Record<string, any>, fast: boolean) => void} send */
  constructor(send) {
    this.send = send;
    this.n = 0;
    /** @type {Map<string, { set: Record<string, any>, due: boolean, move: any, rest: any }>} controls that move now */
    this.moving = new Map();
  }

  /** A control has a new value. @param {string} module @param {string} control @param {any} value */
  put(module, control, value) {
    const name = nameOf(module, control);
    const was = this.moving.get(name);
    if (typeof value !== "number") {
      this.#still(name);
      return this.now({ module, control, value });
    }
    const m = was ?? { set: {}, due: false, move: 0, rest: 0 };
    m.set = { module, control, value };
    m.due = true;
    clearTimeout(m.rest);
    m.rest = setTimeout(() => {
      this.#still(name);
      this.now(m.set);
    }, REST_MS);
    if (!was) this.moving.set(name, m);
    if (!m.move) this.#move(m);
  }

  /** @param {{ set: Record<string, any>, due: boolean, move: any }} m */
  #move(m) {
    m.move = 0;
    if (!m.due) return;
    m.due = false;
    this.send({ ...m.set, n: (this.n += 1) }, true);
    m.move = setTimeout(() => this.#move(m), MOVE_MS);
  }

  /** @param {string} name */
  #still(name) {
    const m = this.moving.get(name);
    if (!m) return;
    clearTimeout(m.move);
    clearTimeout(m.rest);
    this.moving.delete(name);
  }

  /** Sends a set at once, on the channel that loses none. @param {Record<string, any>} set */
  now(set) {
    this.send({ ...set, n: (this.n += 1) }, false);
  }

  /** Nothing more is sent. */
  stop() {
    for (const name of [...this.moving.keys()]) this.#still(name);
  }
}

/** Which of the other side's sets are news: per control, only a larger number than the last. */
export class Newest {
  /** @type {Map<string, number>} */
  last = new Map();
  /** @param {{ module: string, control: string, n?: number }} set */
  take({ module, control, n }) {
    if (n === undefined) return true;
    const name = nameOf(module, control);
    if (n <= (this.last.get(name) ?? -1)) return false;
    this.last.set(name, n);
    return true;
  }
}
