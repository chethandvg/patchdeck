// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder's files against what was heard, in Node (tests/browser/features.mjs): a take downloaded with the app's
// own Download key, and a capture of the engine's output channels 1 and 2 (what the speakers got) made in the same
// browser by a worklet of the test. Each frame of the take is found in the capture by the engine's frame (the
// capture's frames are the context's; the engine's readings say which context frame is engine frame 0), and
// compared: a float take bit for bit, a 16-bit take byte for byte against signal-core's writer (the engine's
// eng_wav16 through the app's own glue, take.js wav16Of, on an instance of its own here) on the capture's frames,
// piece by piece with the take's seeds, its last piece made of as many frames as its sidecar says.
import { readFileSync } from 'node:fs';
import { readHeader, wav16Of } from '../../src/take.js';
import { compile } from '../unit/node-engine.mjs';

/** The audio-thread module of the capture: the engine's channels 1 and 2 as the context renders them, with each piece's first context frame. */
const CAPTURE = `class PdTestCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(8192); this.at = 0; this.first = -1; this.next = 0; this.on = true;
    this.port.onmessage = () => { this.flush(); this.on = false; this.port.postMessage({ done: true }); }; }
  flush() { if (this.at) this.port.postMessage({ first: this.first, frames: this.at, data: this.buf.slice(0, 2 * this.at) }); this.at = 0; this.first = -1; }
  process(inputs) {
    const ch = inputs[0];
    if (!this.on) return true;
    // (Chromium now and then gives a block the frame of the one before it, and the next its own: a block begins where the last one ended, or later)
    const frame = Math.max(currentFrame, this.next);
    // a piece holds frames one after the other: a frame the context did not render here starts a new piece (a gap),
    // and a block with no sound coming in (no channels) is kept as silence in its place, so nothing after it slides
    if (this.first >= 0 && frame !== this.first + this.at) this.flush();
    if (this.first < 0) this.first = frame;
    const n = ch[0]?.length ?? 128;
    this.next = frame + n;
    for (let i = 0, o = 2 * this.at; i < n; i++, o += 2) { this.buf[o] = ch.length < 2 ? 0 : ch[0][i]; this.buf[o + 1] = ch.length < 2 ? 0 : ch[1][i]; }
    this.at += n;
    if (this.at === 4096) this.flush();
    return true;
  }
}
registerProcessor('pd-test-capture', PdTestCapture);`;

/**
 * Starts the capture on Playwright's `page`, the sound on: of what the speakers get (the engine's channels 1 and 2), or
 * of the engine's output `output` (web-audio-kit's MASTER_OUTPUT: the master in stereo, what the recorder takes, also
 * where the headphones' route makes the speakers' channels something else).
 * @param {any} page @param {number} [output]
 */
export const startCapture = (page, output = 0) =>
  page.evaluate(async ([code, out]) => {
    const s = window.patchdeck.sound;
    await s.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const node = new AudioWorkletNode(s.ctx, 'pd-test-capture', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 4, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
    const mute = s.ctx.createGain();
    mute.gain.value = 0;
    s.engine.node.connect(node, out, 0);
    node.connect(mute).connect(s.ctx.destination);
    const chunks = [];
    node.port.onmessage = ({ data }) => data.frames && chunks.push(data);
    window.__capture = { node, chunks, origin0: s.engine.origin };
  }, [CAPTURE, output]);

/** Ends the capture, saves it at `path` (a download of the page's own) and reads it (readCapture). @param {any} page @param {string} path */
export async function endCapture(page, path) {
  const [url, where] = await page.evaluate(async () => {
    const c = window.__capture;
    c.node.port.postMessage('stop');
    await new Promise((r) => setTimeout(r, 300));
    c.node.disconnect();
    const chunks = c.chunks;
    const first = chunks[0].first;
    // a gap: context frames that were not rendered here; the frames that were lie one after the other in the file
    let [next, gaps, skipped] = [first, 0, 0];
    const where = []; // the first of them, for a failure's words: seconds from the start, frames passed over
    for (const k of chunks) {
      if (k.first !== next) (gaps += 1), (skipped += k.first > next ? k.first - next : NaN), where.push([+((next - first) / c.node.context.sampleRate).toFixed(2), k.first - next]); // never back
      next = k.first + k.frames;
    }
    const frames = chunks.reduce((n, k) => n + k.frames, 0);
    return [URL.createObjectURL(new Blob([Float64Array.of(first, frames, gaps, window.patchdeck.sound.engine.origin, c.origin0, skipped), ...chunks.map((k) => k.data)])), where.slice(0, 12)];
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate((u) => Object.assign(document.createElement('a'), { href: u, download: 'capture.bin' }).click(), url)]);
  await dl.saveAs(path);
  return { ...readCapture(path), where };
}

/**
 * Waits until the take is in the list, written to the end (its sidecar says so): a moment after Record lets go. `until` the runner's.
 * @param {any} page @param {any} until @param {string} take
 */
export async function takeWritten(page, until, take) {
  await until(page, (n) => window.patchdeck.recorder.list.some((t) => t.name === n && t.state !== 'recording'), take, 15000).catch(async () => {
    throw new Error(`${take} is not listed as written: ${JSON.stringify(await page.evaluate(() => ({ list: window.patchdeck.recorder.list, state: window.patchdeck.recorder.state })))}`);
  });
}

/**
 * A take's file (`list`: its sidecar) through the app's own keys, saved as `${prefix}<its name>`; `until` the runner's.
 * @param {any} page @param {any} until @param {string} take @param {string} prefix @param {boolean} [list]
 */
export async function downloadTake(page, until, take, prefix, list = false) {
  await takeWritten(page, until, take);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(`dj-recorder button[data-act="${list ? 'list' : 'download'}"][data-take="${take}"]`)]).catch(async (err) => {
    throw new Error(`${err.message.split('\n')[0]}; the recorder says: ${await page.locator('dj-recorder [name="say"]').textContent()}`);
  });
  const path = `${prefix}${dl.suggestedFilename()}`;
  await dl.saveAs(path);
  return path;
}

/** The engine's own 16-bit writer (signal-core's write_wav through eng_wav16, as the recorder's worker uses it), on an instance of its own; copies of what it gives. @param {number} [rate] */
export async function writer16(rate = 48000) {
  const w = wav16Of((await WebAssembly.instantiate((await compile()).module, {})).exports, rate);
  /** @param {Float32Array} f @param {number} seed */
  const raw = (f, seed) => {
    const b = w.file(f, seed);
    return { samples: b.slice(44), header: b.slice(0, 44) };
  };
  return { pcm16: (/** @type {Float32Array} */ f, /** @type {number} */ seed) => w.pcm16(f, seed).slice(), raw };
}

/**
 * A capture file: [first context frame, frames, gaps, origin at its end, origin at its start, the context frames its gaps
 * passed over] as 64-bit floats, then the frames, left and right. (An origin: the context frame of engine frame 0.)
 * @param {string} path
 */
export function readCapture(path) {
  const b = readFileSync(path);
  const head = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + 48));
  return { first: head[0], frames: head[1], gaps: head[2], origin: head[3], origin0: head[4], skipped: head[5], data: new Float32Array(b.buffer.slice(b.byteOffset + 48, b.byteOffset + b.length)) };
}

/**
 * Compares a take with the capture. A 16-bit take's last piece was made of `lastPieceFrames` frames (its sidecar
 * says so; left out, as many as the file holds of it): storage that ran out may have kept fewer of them.
 * @param {{ wav: string, capture: ReturnType<typeof readCapture> & { where?: number[][] }, firstFrame: number, seed?: number, pieceFrames?: number, sampleRate?: number, lastPieceFrames?: number | null }} o
 */
export async function compareTake({ wav, capture, firstFrame, seed = 0, pieceFrames = 32768, sampleRate = 48000, lastPieceFrames = null }) {
  const file = readFileSync(wav);
  const bytes = new Uint8Array(file.buffer, file.byteOffset, file.length);
  const h = readHeader(bytes);
  if (!h) return { error: 'not a WAV file this app writes' };
  const headerOk = h.riff === file.length - 8 && h.data === file.length - h.head && h.channels === 2 && h.sampleRate === sampleRate;
  const frames = h.frames;
  // the last piece: where it starts, and the frames it was made of (the capture holds them all)
  const lastAt = frames ? Math.floor((frames - 1) / pieceFrames) * pieceFrames : 0;
  const made = h.format === 's16' && lastPieceFrames ? lastPieceFrames : frames - lastAt;
  const span = Math.max(frames, lastAt + made);
  // Each frame of the take is found in the capture by its engine frame. The context's clock may jump (Chromium, at a resume
  // after a suspend, or under load, more than once): no block was rendered there, by the engine or by the capture, so the
  // rendered frames go on one after the other in both, and the engine's origin moved by just what the gaps passed over. Where
  // it did not, the capture lost frames the engine rendered, and nothing is compared.
  const clockJump = capture.origin - capture.origin0;
  const lost = capture.skipped !== clockJump;
  const at = firstFrame + capture.origin0 - capture.first;
  const missing = Math.max(0, -at) + Math.max(0, at + span - capture.frames);
  const gapsOf = { captureGaps: capture.gaps, ...((lost || clockJump) && { clockJump, skipped: capture.skipped, where: capture.where }) };
  if (missing || lost) return { frames, headerOk, missing, compared: 0, differ: -1, ...gapsOf };
  const heard = capture.data.slice(2 * at, 2 * (at + span));
  let differ = 0;
  if (h.format === 'f32') {
    const got = new Uint32Array(file.buffer.slice(file.byteOffset + h.head, file.byteOffset + file.length));
    const want = new Uint32Array(heard.buffer, heard.byteOffset, heard.length);
    for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) differ += 1;
  } else {
    const { pcm16 } = await writer16(sampleRate);
    const got = bytes.subarray(h.head);
    for (let k = 0, o = 0; o < frames; k += 1, o += pieceFrames) {
      const n = o === lastAt ? made : pieceFrames;
      const want = pcm16(heard.subarray(2 * o, 2 * (o + n)), seed + k).subarray(0, 4 * (Math.min(frames, o + pieceFrames) - o));
      const part = got.subarray(4 * o, 4 * o + want.length);
      for (let i = 0; i < want.length; i++) if (part[i] !== want[i]) differ += 1;
    }
  }
  let peak = 0;
  for (let i = 0; i < 2 * frames; i++) peak = Math.max(peak, Math.abs(heard[i]));
  return { format: h.format, frames, headerOk, missing: 0, compared: 2 * frames, differ, peak, ...gapsOf, lastPiece: { at: lastAt, made, kept: frames - lastAt } };
}
