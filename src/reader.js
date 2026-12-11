// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Reading a file off the page's thread. In Firefox, while the page read Genesis (54 MB) itself, a gap of
// 267 ms between two frames came; with the file read by a worker, no gap over 154 ms came in two runs
// (10 Dec 2026). The gap only fell in the same time as the read; its cause was not proven.
// One small worker (read.worker.js, no WebAssembly) reads the files one after the other and hands each
// file's bytes over without a copy, with a SHA-256 of the whole file when asked (an analysis is kept
// with it, and a deck's load compares it). Loading a deck and analysing a track both read through it,
// so a long analysis never makes a load wait. Whether a worker can be used is the device module's to say.

/** @typedef {(file: Blob, hash?: boolean) => Promise<{ bytes: ArrayBuffer, hash: string }>} Reader */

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
 * A function that reads a file's bytes (and its hash, when asked) with the worker `make` gives (made at
 * the first read, kept).
 * @param {() => Worker} make
 * @returns {Reader}
 */
export function workerReader(make) {
  /** @type {Worker | null} */
  let worker = null;
  let n = 0;
  /** @type {Map<number, { resolve: (read: { bytes: ArrayBuffer, hash: string }) => void, reject: (err: Error) => void }>} */
  const waiting = new Map();
  const start = () => {
    const w = make();
    w.onmessage = (e) => {
      const job = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (e.data.error) job?.reject(new Error(e.data.error));
      else job?.resolve({ bytes: e.data.bytes, hash: e.data.hash });
    };
    w.onerror = (e) => {
      e.preventDefault();
      for (const job of waiting.values()) job.reject(new Error(e.message || "the reading worker stopped"));
      waiting.clear();
      w.terminate();
      worker = null; // the next read starts a new one
    };
    return w;
  };
  return (file, hash = false) =>
    new Promise((resolve, reject) => {
      const id = ++n;
      waiting.set(id, { resolve, reject });
      (worker ??= start()).postMessage({ id, read: file, hash });
    });
}
