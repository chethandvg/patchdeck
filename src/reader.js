// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Files off the page's thread. In Firefox, while the page read Genesis (54 MB) itself, a gap of
// 267 ms between two frames came; with the file read by a worker, no gap over 154 ms came in two runs
// (10 Dec 2026). The gap only fell in the same time as the read; its cause was not proven.
// One small worker (read.worker.js, no WebAssembly) does the page's file work, each job answered by its number:
//   read   a file's bytes, handed over without a copy, with a SHA-256 of the whole file when asked (an analysis is kept
//          with it, and a deck's load compares it)
//   keep   a copy of a file in the origin's private files, library/<name>, written piece by piece (the Library's stored
//          tracks, tracks.js), with the share done told as it goes
//   drop   kept copies deleted
//   names  the kept copies there are, each with its size
// The page makes two of them (main.js): one reads for the decks and the analyses, one keeps the Library's copies, so a
// load never waits behind a copy. Whether a worker can be used is the device module's to say.

import { FOLDERS, privateFolder } from "./room.js";

/** @typedef {(file: Blob, hash?: boolean) => Promise<{ bytes: ArrayBuffer, hash: string }>} Reader */
/**
 * What keeps the Library's copies (tracks.js): fileWorker's, or a stand-in in the tests.
 * @typedef {object} Keeper
 * @property {(file: Blob, name: string, how: { piece: number, margin: number, onShare?: (share: number) => void }) => Promise<number>} keep
 *   Writes the copy library/`name` in pieces of `piece` bytes, while more than `margin` bytes of room stay free; resolves
 *   with its size. It rejects with `full` true on the error when the room runs out, and leaves no part of a copy behind.
 * @property {(names: string[]) => Promise<void>} drop Deletes copies; one that is not there, or is in use, is passed over.
 * @property {() => Promise<[string, number][]>} names Every copy, with its size in bytes.
 * @property {(name: string) => Promise<File | null>} file A copy as a file to read; null when it is not there.
 * @property {(on: boolean) => void} hold While on, a copy being written waits before its next piece.
 */

/**
 * SHA-256 of `bytes`, in hexadecimal.
 * @param {ArrayBuffer} bytes
 */
export async function hashOf(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Reads a file on the page: where no worker can be used.
 * @type {Reader}
 */
export async function pageReader(file, hash = false) {
  const bytes = await file.arrayBuffer();
  return { bytes, hash: hash ? await hashOf(bytes) : "" };
}

/**
 * A kept copy as a file, read on the page: no byte moves until it is read.
 * @param {string} name
 * @returns {Promise<File | null>}
 */
export async function keptFile(name) {
  try {
    return await (await (await privateFolder(FOLDERS.library)).getFileHandle(name)).getFile();
  } catch {
    return null; // not there (never kept, freed, or deleted by the browser), or no private files here
  }
}

/**
 * The page's side of one file worker (made by `make` at its first job, kept): `read`, and a Keeper.
 * @param {() => Worker} make
 * @returns {{ read: Reader } & Keeper}
 */
export function fileWorker(make) {
  /** @type {Worker | null} */
  let worker = null;
  let n = 0;
  /** @type {Map<number, { resolve: (answer: any) => void, reject: (err: Error) => void, onShare?: (share: number) => void }>} */
  const waiting = new Map();
  const start = () => {
    const w = make();
    w.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      if (data.share !== undefined) return job.onShare?.(data.share);
      waiting.delete(data.id);
      if (data.error !== undefined) job.reject(Object.assign(new Error(data.error), { full: !!data.full }));
      else job.resolve(data);
    };
    w.onerror = (e) => {
      e.preventDefault();
      // code "worker": the worker could not start or stopped (a file of the app that did not load), not the file read
      for (const job of waiting.values()) job.reject(Object.assign(new Error(e.message || "the file worker stopped"), { code: "worker" }));
      waiting.clear();
      w.terminate();
      worker = null; // the next job starts a new one
    };
    return w;
  };
  /** One job: its message goes to the worker, its answer comes back. @param {Record<string, any>} message @param {(share: number) => void} [onShare] @returns {Promise<any>} */
  const ask = (message, onShare) =>
    new Promise((resolve, reject) => {
      const id = ++n;
      waiting.set(id, { resolve, reject, onShare });
      (worker ??= start()).postMessage({ id, ...message });
    });
  return {
    read: (file, hash = false) => ask({ read: file, hash }).then(({ bytes, hash: sum }) => ({ bytes, hash: sum })),
    keep: (file, name, { piece, margin, onShare }) => ask({ keep: file, name, piece, margin }, onShare).then(({ kept }) => kept),
    drop: (names) => ask({ drop: names }).then(() => {}),
    names: () => ask({ names: true }).then(({ names }) => names),
    file: keptFile,
    hold: (on) => worker?.postMessage({ hold: on }),
  };
}
