// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound workshop's own thread (workshop-view.js asks it): it holds the recordings, listens to them, makes a stretch to be heard
// at once, and does the whole work into a new file of the takes' folder. A WAV file is read as it is needed and the result is
// written as it is made, so that a long recording fits on a phone. One message after the other, each with the id it is answered by.
//   open { id, name, file | sound }     what look says of it
//   stretch { id, work, only, bare }    the stretch as it will be, and as it was
//   render { id, work, to, tags }       the file's size and loudness; or the file itself, where the browser has no such storage
//   close                               all of it is let go

import { Kept, WavWriter, fileStore, look, renderWork, soundOf, wavSource } from "@chethandvg/web-audio-kit/workshop.js";
import { FOLDERS, MIB, privateFolder } from "./room.js";

/** @type {Map<string, import("@chethandvg/web-audio-kit/workshop.js").Source>} */
const sources = new Map();
/** What was learnt of them, for the next stretch. */
let known = new Map();
/** @type {WebAssembly.Module | undefined} */
let module;
const source = (/** @type {string} */ id) => /** @type {any} */ (sources.get(id));
const say = (/** @type {any} */ m, /** @type {Transferable[]} */ moved = []) => /** @type {any} */ (globalThis).postMessage(m, moved);

/** A file of the device, read where it lies. @param {Blob} file */
const reading = (file) => {
  const reader = new /** @type {any} */ (globalThis).FileReaderSync();
  // a mebibyte at a time: asking for a little takes as long as asking for much
  let [from, have] = [0, new Uint8Array(0)];
  return wavSource({ size: file.size, read: (into, at) => {
    for (let done = 0; done < into.length; ) {
      if (at + done < from || at + done >= from + have.length) {
        from = at + done;
        have = new Uint8Array(reader.readAsArrayBuffer(file.slice(from, from + Math.max(MIB, into.length))));
        if (!have.length) return;
      }
      const some = have.subarray(at + done - from, at + into.length - from);
      into.set(some, done);
      done += some.length;
    }
  } });
};

/** Files of our own that are open, or null where this browser has none. @param {string} folder @param {readonly string[]} names @returns {Promise<any[] | null>} */
async function files(folder, names) {
  /** @type {any[]} */
  const open = [];
  try {
    const dir = await privateFolder(folder);
    for (const name of names) {
      const file = await /** @type {any} */ (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();
      file.truncate(0);
      open.push({ write: (/** @type {Uint8Array} */ b, /** @type {number} */ at) => file.write(b, { at }), read: (/** @type {Uint8Array} */ b, /** @type {number} */ at) => file.read(b, { at }), size: () => file.getSize(), close: () => { file.flush(); file.close(); } });
    }
    return open;
  } catch {
    for (const file of open) file.close();
    return null;
  }
}
const away = async (/** @type {string} */ folder, /** @type {readonly string[]} */ names) => {
  const dir = await privateFolder(folder).catch(() => null);
  for (const name of names) await dir?.removeEntry(name).catch(() => {});
};

const DOES = {
  /** @param {any} m */
  open: ({ id, name, file, sound }) => {
    sources.set(name, file ? reading(file) : soundOf(sound.channels, sound.sampleRate));
    known = new Map();
    const { curve, ...seen } = look(source(name), { progress: (part) => say({ id, part }) });
    source(name).curve = curve; // so that no stretch has to hear all of it again
    return [seen, [seen.shape.buffer]];
  },
  /** @param {any} m */
  stretch: ({ work, only, bare }) => {
    const one = (/** @type {any} */ w) => {
      const sink = new Kept();
      renderWork(w, { sources: source, sink, module, only, known });
      return sink;
    };
    const [after, before] = [one(work), one(bare)];
    return [{ rate: after.rate, after: after.channels, before: before.channels }, [...after.channels, ...before.channels].map((c) => c.buffer)];
  },
  /** @param {any} m */
  render: async ({ id, work, to, tags }) => {
    // as many stores as there are steps that must hear the whole first
    const need = work.tracks.reduce((/** @type {number} */ n, /** @type {any} */ t) => n + (t.steps ?? []).filter((/** @type {any} */ s) => s.do === "clean" || s.do === "even").length + (t.under ? 1 : 0), 1);
    const names = Array.from({ length: need }, (_, i) => `wait-${i}`);
    const wait = await files(FOLDERS.workshop, names);
    const out = wait && (await files(FOLDERS.takes, [to]));
    /** @type {Uint8Array[]} */
    const parts = [];
    let next = 0;
    let done = false;
    try {
      const sink = new WavWriter(out?.[0] ?? { write: (b) => parts.push(b) }, { bits: 16, tags });
      const said = renderWork(work, { sources: source, sink, module, progress: (part) => say({ id, part }), ...(wait && { store: (/** @type {number} */ _frames, /** @type {number} */ channels) => fileStore({ ...wait[next++], close: () => {} }, channels) }) });
      done = true;
      const { loudness, truePeak } = said.after;
      return [{ seconds: said.seconds, rate: said.rate, channels: said.channels, frames: said.frames, notes: said.notes, loudness, truePeak, bytes: out?.[0].size() ?? 0, ...(!out && { blob: new Blob(/** @type {BlobPart[]} */ (parts), { type: "audio/wav" }) }) }, []];
    } finally {
      for (const file of [...(wait ?? []), ...(out ?? [])]) file.close();
      await away(FOLDERS.workshop, names);
      if (!done && out) await away(FOLDERS.takes, [to]);
    }
  },
};

let queue = Promise.resolve();
globalThis.onmessage = ({ data }) => {
  if (data.module) return void (module = data.module);
  queue = queue.then(async () => {
    try {
      const [result, moved] = await DOES[/** @type {keyof typeof DOES} */ (data.type)](data);
      say({ id: data.id, result }, /** @type {Transferable[]} */ (moved));
    } catch (err) {
      const { message, code, name } = /** @type {any} */ (err);
      say({ id: data.id, error: { message: String(message ?? err), code, name } });
    }
  });
};
