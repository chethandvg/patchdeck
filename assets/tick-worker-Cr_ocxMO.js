// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A timer in a thread of its own (clocks.js, Waker): it wakes the page every so many milliseconds, 0 stops it. A browser slows
// a hidden page's own timers down, to once a second and in some to once a minute.

let timer = 0;

self.onmessage = ({ data }) => {
  clearInterval(timer);
  if (data > 0) timer = setInterval(() => self.postMessage(0), data);
};
