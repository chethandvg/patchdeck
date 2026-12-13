// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A stand-in for a MIDI controller and the browser's Web MIDI, for the tests: there is no controller on this
// laptop. install(g, options) gives the global object `g` a requestMIDIAccess that resolves with one input
// called "Stand-in controller" and its output of the same name (unless `lights` is false), a permissions
// query that answers "midi" with `permission`, and g.standInMidi to drive it:
//   send(bytes)   the controller sends a message (its timeStamp is performance.now(), as the browser's)
//   plug(on)      the controller is plugged in or out (a "statechange" on the MIDIAccess)
//   sent          every message the page sent to its output (the lights), as arrays of numbers
//   asked         how many times the page asked for MIDI, and with which options (options)
//   access        the MIDIAccess itself (Node tests use it without a page)
// It needs nothing from outside its own body, so a page runs it as an init script:
//   context.addInitScript(`(${install})(globalThis, ${JSON.stringify(options)})`)
// What it cannot stand in for: a real browser's permission question (Chrome's prompt, Firefox's
// site-permission add-on), a real controller's timing, its jog's ticks per turn, its order of 14-bit halves
// and its light numbers.

/**
 * @param {any} g The global object.
 * @param {{ name?: string, permission?: "granted" | "prompt" | "denied", lights?: boolean }} [options]
 */
export function install(g, { name = "Stand-in controller", permission = "granted", lights = true } = {}) {
  /** @param {string} type @param {string} id */
  const port = (type, id) => Object.assign(new g.EventTarget(), { type, id, name, manufacturer: "", version: "", state: "connected", connection: "closed", onmidimessage: null });
  const input = port("input", "stand-in-in");
  const output = Object.assign(port("output", "stand-in-out"), { send: (/** @type {ArrayLike<number>} */ data) => midi.sent.push(Array.from(data)) });
  const access = Object.assign(new g.EventTarget(), { inputs: new Map([[input.id, input]]), outputs: new Map(lights ? [[output.id, output]] : []), sysexEnabled: false, onstatechange: null });
  const midi = {
    access,
    /** @type {number[][]} */
    sent: [],
    asked: 0,
    /** @type {any} */
    options: null,
    permission,
    /** @param {number[]} bytes */
    send(bytes) {
      if (input.state !== "connected") return false;
      input.onmidimessage?.({ data: Uint8Array.from(bytes), timeStamp: g.performance.now(), target: input });
      return true;
    },
    /** @param {boolean} on */
    plug(on) {
      for (const p of [input, output]) Object.assign(p, { state: on ? "connected" : "disconnected", connection: on ? "open" : "closed" });
      access.dispatchEvent(Object.assign(new g.Event("statechange"), { port: input }));
    },
  };
  g.standInMidi = midi;
  const nav = g.navigator;
  if (!nav) return midi;
  Object.defineProperty(nav, "requestMIDIAccess", {
    configurable: true,
    value: async (/** @type {any} */ options) => {
      midi.asked += 1;
      midi.options = options;
      if (midi.permission === "denied") throw new g.DOMException("MIDI is not allowed", "NotAllowedError");
      midi.permission = "granted";
      return access;
    },
  });
  if (nav.permissions) {
    const query = nav.permissions.query.bind(nav.permissions);
    Object.defineProperty(nav.permissions, "query", { configurable: true, value: async (/** @type {any} */ d) => (d?.name === "midi" ? { state: midi.permission } : query(d)) });
  }
  return midi;
}

/** The stand-in as a page's init script (Playwright's addInitScript): install() on the page's own global object. @param {Parameters<typeof install>[1]} [options] */
export const standIn = (options = {}) => `(${install})(globalThis, ${JSON.stringify(options)})`;
