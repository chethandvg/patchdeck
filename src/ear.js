// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// This device's microphone as samples, for as long as something listens and no longer: the check of the phones that play together
// (event/speaker-host.js) and a pad's own sound (own-take.js). An engine of its own beside the desk's, an input block and nothing
// else, hands them on by its recording tap; nothing of it is heard, and nothing is kept but what stop() gives.

import { Engine } from "@chethandvg/web-audio-kit/host.js";
import { Rig as Blocks } from "@chethandvg/web-audio-kit/rig.js";
import { LIMIT_KEYS } from "@chethandvg/web-audio-kit/table.js";
import { captureSession, openInput, startFromTap } from "./device.js";
import { t } from "./text.js";
import { plain } from "./why.js";

/** The browser's and the engine's words are waited for this long at most (ms): where no sound is made they never come. */
const WORD_MS = 5000;

/** An engine with only these blocks. @param {Record<string, number>} some */
export const only = (some) => /** @type {import("@chethandvg/web-audio-kit/host.js").Limits} */ (/** @type {unknown} */ ({ ...Object.fromEntries(LIMIT_KEYS.map((k) => [k, 0])), ...some }));

/**
 * Opens the microphone, inside a press's handler (the browser asks the person). The sound is started first, for where it is held back
 * nothing would be heard: then no microphone is opened. It is asked for no voice processing (web-audio-kit's kind "line"), which would
 * take a sweep, a clap or a note for noise. The errors are openInput's, or say why themselves (inputs.js, whyClosed).
 * @param {{ ctx: AudioContext, wasm: any, row: import("./device.js").Settings, most: number, part?: (samples: Float32Array) => void, signal?: AbortSignal }} o
 *   `most`: the seconds kept, no more; `part`: each piece as it comes, stereo and interleaved; `signal` closes it at any time, also
 *   while it is still opening.
 */
export async function openEar({ ctx, wasm, row, most, part, signal = new AbortController().signal }) {
  /** What is waited for, for `ms` at most and until it is called off. @template T @param {Promise<T>} what @param {number} [ms] @returns {Promise<T>} */
  const or = (what, ms = WORD_MS) =>
    new Promise((done, fail) => {
      const off = () => fail(signal.reason);
      const timer = ms < Infinity ? setTimeout(() => fail(new Error("a wait of the microphone ran out")), ms) : 0;
      if (signal.aborted) off();
      signal.addEventListener("abort", off, { once: true });
      what.then(done, fail).finally(() => {
        clearTimeout(timer);
        signal.removeEventListener("abort", off);
      });
    });
  if (!(await or(startFromTap(ctx)).catch(() => false))) throw signal.aborted ? signal.reason : plain(t("input.no.sound"));
  const who = {}; // this ear: another one, or a live input, may be open beside it, and keeps its session
  /** @type {Awaited<ReturnType<typeof openInput>> | null} */
  let input = null;
  /** @type {any} */
  let engine = null;
  let closed = false;
  /** @type {MessagePort | null} */
  let heard = null;
  /** @type {{ frame: number, data: Float32Array }[]} */
  const parts = [];
  const still = new GainNode(ctx, { gain: 0 });
  const close = () => {
    if (closed) return;
    closed = true;
    input?.stop();
    heard?.close();
    captureSession(false, undefined, who);
    still.disconnect();
    engine?.end();
  };
  signal.addEventListener("abort", close, { once: true });
  captureSession(true, undefined, who);
  try {
    const asked = openInput(ctx, "line");
    asked.then((late) => closed && late.stop(), () => {}); // the person allowed it after it was called off
    input = await or(asked, Infinity);
    engine = await or(Engine.create(ctx, await or(Promise.resolve(wasm), Infinity), { limits: only({ inputs: 1 }) }));
    await or(engine.ready);
    engine.node.connect(still).connect(ctx.destination); // a node that leads nowhere may not be run at all
    new Blocks(engine).add("input", { into: [[0, "in_a"]] });
    const { port, started } = engine.tap({ frames: row.tapFrames, pool: row.tapPool });
    heard = port;
    const room = Math.ceil((most * ctx.sampleRate) / row.tapFrames);
    port.onmessage = ({ data: m }) => {
      if (!m.data || parts.length >= room) return;
      parts.push({ frame: m.frame, data: m.data });
      part?.(m.data);
    };
    await or(started);
    await or(engine.input(0, input.source));
    await or(engine.next("r"));
  } catch (err) {
    close();
    throw err;
  }
  const { stream } = input;
  return {
    /** The browser's own track of it: it ends by itself when the microphone is unplugged or taken away. */
    track: stream.getAudioTracks()[0],
    /** Ends it, and gives what it heard: one channel, and the context's frame of its first sample. */
    async stop() {
      const { origin } = engine;
      stream.getTracks().forEach((track) => track.stop()); // the browser's own sign goes out at once
      await or(engine.untap()).catch(() => {}); // what came until then counts
      close();
      const first = parts[0]?.frame ?? 0;
      const last = parts.at(-1);
      const x = new Float32Array(last ? last.frame - first + last.data.length / 2 : 0);
      for (const { frame, data } of parts) for (let i = 0, o = frame - first; i < data.length; i += 2, o += 1) x[o] = (data[i] + data[i + 1]) / 2;
      return { x, rate: ctx.sampleRate, first: first + origin };
    },
  };
}
