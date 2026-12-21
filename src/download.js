// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Saving files to the device, said once: every file the app gives a person leaves the page here. A shared desk, body colour
// or mapping (share-panel.js), a QR code's picture, a controller's mapping (modules/controller.js) and a recorder's take and
// its sidecar (recorder.js) go as the browser's own download, from an anchor and the address of a blob, which works in every
// browser; a take and its sidecar can also go together into a folder the person picks (saveInFolder), where the device
// module says the browser has a folder picker that writes (folderSave). The system's share sheet would be a third path that
// cannot be tried here.

/**
 * Gives `blob` to the person as a file called `name`.
 * @param {string} name @param {Blob} blob
 */
export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000); // a large take is still being written to the disk for a while
}

/**
 * Writes `files` side by side into a folder the person picks, each under its own name, streamed from where it lies (a take
 * is never read whole). Only where device.js's folderSave says the browser has a folder picker that writes; it rejects (an
 * AbortError) when the person closes the picker.
 * @param {File[]} files
 * @param {string} id The picker's id: the browser opens it where it was last time.
 */
export async function saveInFolder(files, id) {
  const to = await /** @type {any} */ (globalThis).showDirectoryPicker({ id, mode: "readwrite" });
  for (const file of files) await file.stream().pipeTo(await (await to.getFileHandle(file.name, { create: true })).createWritable());
}
