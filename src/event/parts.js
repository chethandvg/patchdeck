// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What other features add to the two screens of an event: the host's (the Event module) and a guest's page. Each part is an
// element, shown under the screen's own things in the order of its list and loaded only when its screen is.
//   mount(x)    with what its screen has: { host, rig, sound, say } or { guest, rig, say } (host and guest: src/link/index.js;
//               sound: null until it is started; say: a text for the screen reader's one live region)
//   unmount()   the event has ended, or the guest has left
// Between the two the element may be taken off the page and put on it again (the Event module moved, another level: the event
// goes on), so what must last begins in mount and ends in unmount, not in connectedCallback and disconnectedCallback.

/** @typedef {{ tag: string, load: () => Promise<unknown> }} Part `load` brings the module that defines the element. */

/** @type {readonly Part[]} */
export const HOST_PARTS = Object.freeze([
  { tag: "pd-speakers", load: () => import("./speaker-host.js") },
]);

/** @type {readonly Part[]} */
export const GUEST_PARTS = Object.freeze([
  { tag: "pd-speaker", load: () => import("./speaker-guest.js") },
]);
