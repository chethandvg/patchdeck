// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The device module's part for the recorder's worker (record.worker.js): what can only be asked inside a worker. It is a
// module of its own, and imports nothing, so that the worker does not load the app's words and settings (device.js) with it.

/**
 * What a worker can do with the origin's private storage: write a file as it grows, with a handle that writes at a
 * place (FileSystemSyncAccessHandle; it exists in workers only).
 * @param {any} [g] The worker's global object.
 */
export const workerStore = (g = globalThis) => ({ syncFiles: typeof g.navigator?.storage?.getDirectory === "function" && typeof g.FileSystemFileHandle?.prototype?.createSyncAccessHandle === "function" });
