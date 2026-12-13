// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder's worker: it writes a take into the origin's private storage (takes/), piece by piece, as the
// engine's recording tap sends the master (web-audio-kit's Engine.tap: the port comes straight from the audio
// thread, so the page's own thread is not on the samples' way), and gives each buffer back. A 16-bit take is
// made by signal-core's writer inside the engine's WebAssembly (eng_wav16), on an instance of its own here.
// The small file (the browser's own recorder, on the page) arrives as pieces and is added to its file.
// Messages from the page:
//   probe                       what this worker can do (device.js, workerStore)
//   open { name, format, sampleRate, pieceFrames, seed, headerSeconds, marginBytes, module? }   a new take's file
//   take { port }               the tap's port: samples from now on
//   small { blob }              a piece of the small file
//   meta { name, json, final? } the take's sidecar (takes/<name>.json): what was played, the markers, the strip
//   close { force? }            the small file is done (a tap take ends with the tap's last message; force: the sound stopped)
//   recover { name, format, sampleRate }   mends a take whose page closed while it recorded
//   stall { ms }                blocks this worker on purpose (tests)
// Replies: opened, progress { frames, bytes, room } once a second, stopped { reason, frames, bytes, error },
// closed { frames, bytes, gaps, doubles, grown, firstFrame, reason, lastPieceFrames }, meta-done, recovered, error { words }.
import { workerStore } from "./device.js";
import { SIDECAR_ROOM, TakeWriter, bytesPerSecond, recover, wav16Of } from "./take.js";

/** @type {FileSystemDirectoryHandle | null} */
let folder = null;
const takes = async () => (folder ??= await (await navigator.storage.getDirectory()).getDirectoryHandle("takes", { create: true }));

/**
 * A file of the private storage as a take's file (take.js, TakeFile), through a handle that writes at a place.
 * @param {string} name
 */
async function fileOf(name) {
  const handle = await /** @type {any} */ (await (await takes()).getFileHandle(name, { create: true })).createSyncAccessHandle();
  return {
    write: (/** @type {Uint8Array} */ bytes, /** @type {number} */ at) => handle.write(bytes, { at }),
    truncate: (/** @type {number} */ n) => handle.truncate(n),
    flush: () => handle.flush(),
    close: () => handle.close(),
    size: () => handle.getSize(),
    read: (/** @type {Uint8Array} */ into, /** @type {number} */ at) => handle.read(into, { at }),
  };
}

/** The room left for this site, in bytes (Infinity when the browser does not say). */
async function room() {
  const e = await navigator.storage.estimate?.();
  return e?.quota ? Math.max(0, e.quota - (e.usage ?? 0)) : Infinity;
}

/** @type {null | { name: string, format: string, writer: TakeWriter | null, file: any, small: number, sampleRate: number, marginBytes: number, headerSeconds: number, port: MessagePort | null, timer: any, room: number, stopped: boolean, ticks: number }} */
let take = null;

/** Tells the page where the take stands, once a second; every headerSeconds the room left too, and a take stops by itself under the margin. */
async function progress() {
  const t = take;
  if (!t) return;
  const bytes = t.writer ? t.writer.bytes : t.small;
  if (t.ticks++ % t.headerSeconds === 0) t.room = await room();
  postMessage({ type: "progress", name: t.name, frames: t.writer?.taken ?? 0, bytes, room: t.room });
  if (t.writer && !t.stopped && t.room < t.marginBytes) stopTake("full");
}

/** Ends a take by itself (full storage, the size limit, an error): the writer keeps whole frames and closes. @param {string} reason */
function stopTake(reason) {
  const t = take;
  if (!t?.writer || t.stopped) return;
  t.stopped = true;
  const r = t.writer.halt(reason);
  postMessage({ type: "stopped", name: t.name, reason: r.reason || reason, frames: r.frames, bytes: r.bytes, error: r.error });
}

/** One message of the tap. @param {MessagePort} port @param {any} m */
function fromTap(port, m) {
  const t = take;
  if (!t?.writer) return;
  if (!t.stopped && !t.writer.push(m)) {
    t.stopped = true;
    const r = t.writer.finish();
    postMessage({ type: "stopped", name: t.name, reason: r.reason, frames: r.frames, bytes: r.bytes, error: r.error });
  }
  if (m.type === "pcm") port.postMessage({ type: "back", buffer: m.data.buffer }, [m.data.buffer]);
  else end();
}

/** The take is over: the file closed (if it was not already), the counts told. */
function end() {
  const t = take;
  if (!t) return;
  clearInterval(t.timer);
  t.port?.close();
  const r = t.writer ? t.writer.finish() : { frames: 0, bytes: t.small, reason: "", gaps: 0, doubles: 0, grown: 0, firstFrame: -1 };
  if (!t.writer) {
    t.file.flush();
    t.file.close();
  }
  take = null;
  postMessage({ type: "closed", name: t.name, ...r });
}

/** @param {any} m */
async function handle(m) {
  switch (m.type) {
    case "probe":
      return postMessage({ type: "probe", ...workerStore() });
    case "open": {
      if (take) end();
      const file = await fileOf(`${m.name}.${m.format === "small" ? m.ext : "wav"}`);
      // 16-bit pieces: signal-core's write_wav through eng_wav16, on the engine's own instance in this worker
      const pcm16 = m.format === "s16" ? wav16Of(/** @type {any} */ (await WebAssembly.instantiate(m.module, {})).exports, m.sampleRate).pcm16 : undefined;
      const writer = m.format === "small" ? null : new TakeWriter(file, { format: m.format, sampleRate: m.sampleRate, pieceFrames: m.pieceFrames, seed: m.seed, headerSeconds: m.headerSeconds, pcm16, limitFrames: m.limitFrames });
      if (!writer) file.truncate(0);
      take = { name: m.name, format: m.format, writer, file, small: 0, sampleRate: m.sampleRate, marginBytes: m.marginBytes, headerSeconds: Math.max(1, Math.round(m.headerSeconds)), port: null, timer: 0, room: await room(), stopped: false, ticks: 1 };
      take.timer = setInterval(progress, 1000);
      return postMessage({ type: "opened", name: m.name, room: take.room, perSecond: bytesPerSecond(m.format, m.sampleRate) });
    }
    case "take": {
      if (!take) return;
      const port = (take.port = m.port);
      port.onmessage = ({ data }) => fromTap(port, data);
      return;
    }
    case "small": {
      const t = take;
      if (!t || t.writer || t.stopped) return;
      const bytes = new Uint8Array(await m.blob.arrayBuffer());
      try {
        t.file.write(bytes, t.small);
        t.small += bytes.length;
      } catch (err) {
        t.stopped = true;
        postMessage({ type: "stopped", name: t.name, reason: "full", frames: 0, bytes: t.small, error: String(/** @type {any} */ (err)?.message ?? err) });
      }
      return;
    }
    case "close": // the small file is done; or (force) a take whose tap cannot end (the sound stopped)
      if (take && (!take.writer || m.force)) end();
      return;
    case "meta": {
      // While a take records, its sidecar keeps the room it took at the start (SIDECAR_ROOM, padded with spaces, which
      // JSON allows): a rewrite never grows the file, so it is written even when storage has run out. The last one
      // (final) shrinks it to its text, which never fails either.
      const file = await fileOf(`${m.name}.json`);
      const text = new TextEncoder().encode(m.json);
      try {
        const keep = m.final ? text.length : Math.max(text.length, file.size(), SIDECAR_ROOM);
        const bytes = new Uint8Array(keep).fill(32);
        bytes.set(text);
        file.write(bytes, 0);
        file.truncate(keep);
        file.flush();
      } finally {
        file.close();
      }
      return postMessage({ type: "meta-done", name: m.name });
    }
    case "recover": {
      // the page before this one may still hold the file for a moment while it closes: try again a few times
      for (let tries = 0; ; tries += 1) {
        try {
          const frames = recover(await fileOf(`${m.name}.wav`), m);
          return postMessage({ type: "recovered", name: m.name, frames });
        } catch (err) {
          if (tries >= 5) throw err;
          await new Promise((r) => setTimeout(r, 300));
        }
      }
    }
    case "stall": {
      const until = performance.now() + m.ms;
      while (performance.now() < until);
      return;
    }
  }
}

// One message at a time, in the order sent: an open's file is made before its first samples arrive.
let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(() => handle(data)).catch((err) => postMessage({ type: "error", name: data?.name ?? "", words: String(err?.message ?? err) }));
};
