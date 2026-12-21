// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// share.js's open() on a thread of its own, for tests/unit/share.test.mjs: one case at a time, and how each went (refused with
// its words; accepted, with whether the desk is whole and loads back; or what it threw). A file that made the reader walk
// forever would hold its thread: the test ends a worker that does not answer in time, which it could not do on its own thread.
import { parentPort } from 'node:worker_threads';
import { TABLE, engineLimits } from '../../src/device.js';
import { fromSaved, problemsOf, toSaved } from '../../src/free.js';
import { Rig } from '../../src/rig.js';
import { open, toText } from '../../src/share.js';

const LIMITS = { standard: engineLimits(TABLE.standard, 48000), small: engineLimits(TABLE.small, 48000) };

parentPort.on('message', async ({ i, text, row = 'standard' }) => {
  try {
    const got = await open(text, { limits: LIMITS[row] });
    if ('error' in got) return parentPort.postMessage({ i, error: got.error });
    const again = got.kind === 'setup' ? fromSaved(JSON.parse(toText(toSaved(new Rig(got.use)))), LIMITS[row]) : {};
    parentPort.postMessage({ i, dropped: got.dropped ?? [], gaps: got.kind === 'setup' ? problemsOf(got.use) : [], again: 'error' in again ? again.error : '' });
  } catch (err) {
    parentPort.postMessage({ i, threw: String(err?.stack ?? err).split('\n').slice(0, 2).join(' | ') });
  }
});
