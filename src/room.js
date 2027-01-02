// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Storage on the device, said once for everything that writes into the origin's private files: the Library's copies
// (library/<fingerprint>, reader.js and read.worker.js), the recorder's takes (takes/, recorder.js and record.worker.js) and what
// the sound workshop lays aside while it works (workshop/, workshop.worker.js; its results are takes).
// Each kind of thing kept has a top folder of its own (FOLDERS): whatever else keeps files there picks another name.
// This module imports nothing, so the workers that write there load it without the app's words and settings.

/** One mebibyte, in bytes. */
export const MIB = 1048576;

/** The top folders of the origin's private files. A lesson's practice desk (practice.js) has a folder of its own for its takes: the person's are never seen there. */
export const FOLDERS = Object.freeze({ library: "library", takes: "takes", practice: "takes-practice", workshop: "workshop" });

/** Whether an error says that storage is full. @param {any} err */
export const isFull = (err) => err?.name === "QuotaExceededError" || /quota|space|full/i.test(String(err?.message ?? ""));

/**
 * The room left for this site, in bytes (Infinity when the browser does not say).
 * @param {any} [nav]
 */
export async function roomLeft(nav = globalThis.navigator) {
  const e = await nav?.storage?.estimate?.();
  return e?.quota ? Math.max(0, e.quota - (e.usage ?? 0)) : Infinity;
}

/**
 * A top folder of the origin's private files, made if it is not there.
 * @param {string} name One of FOLDERS.
 * @param {any} [nav]
 * @returns {Promise<FileSystemDirectoryHandle>}
 */
export const privateFolder = async (name, nav = globalThis.navigator) => (await nav.storage.getDirectory()).getDirectoryHandle(name, { create: true });
