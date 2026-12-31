// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The whole-track overview: the light of the low, mid and high band, a few dozen times a second,
// for the deck's whole-track bar. It is measured by the sound engine itself, on a second instance
// of it on the page, so the overview uses the same three-band split as every meter and light
// (mixing-core's, one split used everywhere). The work is done in slices (the track going into the
// engine, then the measuring), so the page stays responsive while a track is read. A track whose
// analysis is on its way does without it: the analysis's peaks draw the bar (sound.js).

import { CHUNK_SAMPLES, CONTROLS, READING_STRIDE, limitArgs } from "@chethandvg/web-audio-kit/table.js";
import { pcm16 } from "@chethandvg/web-audio-kit/host.js";
import { lightOfLevel } from "./levels.js";
import { t } from "./text.js";
import { because } from "./why.js";

/** Columns per second of music. 40 a second is 12 000 for five minutes: 144 kB as three Float32Arrays. */
export const OVERVIEW_PER_SECOND = 40;
const DECK = 1; // with one deck in the limits, block 1 is the deck (block 0 is the output)
const BLOCK = 128;

/**
 * @typedef {object} Overview
 * @property {number} columns
 * @property {Float32Array} low
 * @property {Float32Array} mid
 * @property {Float32Array} high
 */

/**
 * Measures the overview of a decoded track.
 * @param {WebAssembly.Module} module The compiled engine (compileEngine).
 * @param {{ sampleRate: number, channels: Float32Array[] }} track
 * @param {{ perSecond?: number, sliceMs?: number, now?: () => number, pause?: () => Promise<void> }} [options]
 * @returns {Promise<Overview>}
 */
export async function overview(module, { sampleRate, channels }, { perSecond = OVERVIEW_PER_SECOND, sliceMs = 8, now = () => performance.now(), pause = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
  const ch = channels.slice(0, 2);
  const n = ch.length;
  const frames = ch[0].length;
  const x = /** @type {any} */ ((await WebAssembly.instantiate(module, {})).exports);
  if (!x.eng_init(sampleRate, ...limitArgs({ decks: 1, trackSamples: frames * n })) || !x.eng_load(DECK, frames, n, sampleRate)) throw because(t("load.unmeasured"));
  const per = Math.floor(CHUNK_SAMPLES / n);
  let since = now();
  const breathe = async () => {
    if (now() - since <= sliceMs) return;
    await pause();
    since = now();
  };
  for (let start = 0; start < frames; start += per) {
    const part = pcm16(ch, start, Math.min(per, frames - start));
    new Int16Array(x.memory.buffer, x.eng_chunk_ptr(), part.length).set(part); // a fresh view: memory may have grown
    if (!x.eng_append(DECK, part.length / n)) throw because(t("load.piece"));
    await breathe(); // in slices too: in one stretch, a long track held up the page
  }
  const event = (/** @type {number} */ block, /** @type {string} */ control, /** @type {number} */ value) => x.eng_event(0, block, CONTROLS[control].id, value);
  event(DECK, "present", 1);
  event(DECK, "play", 1);
  event(0, "in_a", DECK);
  const columns = Math.max(1, Math.ceil((frames / sampleRate) * perSecond));
  const out = { columns, low: new Float32Array(columns), mid: new Float32Array(columns), high: new Float32Array(columns) };
  const hop = sampleRate / perSecond;
  let done = 0; // frames rendered
  for (let i = 0; i < columns; i += 1) {
    const end = Math.min(frames, Math.round((i + 1) * hop));
    while (done < end) {
      const step = Math.min(BLOCK, end - done);
      x.eng_render(step);
      done += step;
    }
    const at = x.eng_readings() + 8 * (1 + READING_STRIDE * DECK); // the deck's low, mid and high
    const r = new Float64Array(x.memory.buffer, at, 3);
    out.low[i] = lightOfLevel(r[0]);
    out.mid[i] = lightOfLevel(r[1]);
    out.high[i] = lightOfLevel(r[2]);
    await breathe();
  }
  return out;
}
