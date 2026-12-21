// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A small worker that does the page's file work (reader.js, fileWorker), one message an answer:
//   { id, read: file, hash }                  -> { id, bytes, hash }   the bytes handed over, not copied; hash: SHA-256 of the
//                                                whole file when asked, else ""
//   { id, keep: file, name, piece, margin }   -> { id, share } after each piece, then { id, kept: bytes }: a copy of the file
//                                                as library/<name> in the origin's private files, written in pieces of `piece`
//                                                bytes; before it begins and before each piece, the room must hold the rest
//                                                of the file and `margin` bytes more, else nothing more is read or written
//   { id, drop: names }                       -> { id, dropped }       those copies deleted
//   { id, names: true }                       -> { id, names }         every copy there is: [name, bytes]
//   { hold: on }                              no answer: while on, a copy being written waits before its next piece
// or { id, error, full }: full when the room ran out. A copy that fails leaves nothing behind: what was written is deleted.
import { workerStore } from "./device-worker.js";
import { hashOf } from "./reader.js";
import { FOLDERS, isFull, privateFolder, roomLeft } from "./room.js";

let held = false;
let resume = () => {};
/** Between two pieces: lets a hold, or any other message, in. */
const pause = () => new Promise((go) => (held ? (resume = () => go(undefined)) : setTimeout(go, 0)));

/**
 * Writes `file` as library/`name`: through a handle that writes at a place where the browser has one for workers, else
 * through a writable stream, which shows the file only once it is whole.
 * @param {number} id @param {Blob} file @param {string} name @param {number} piece @param {number} margin
 */
async function keep(id, file, name, piece, margin) {
  /** The rest of the file must fit with the margin to spare. @param {number} rest */
  const fits = async (rest) => {
    if ((await roomLeft()) - rest < margin) throw Object.assign(new Error("not enough room for the copy"), { full: true });
  };
  await fits(file.size); // a copy that cannot fit is not begun: no file is made, no byte read
  const folder = await privateFolder(FOLDERS.library);
  const handle = /** @type {any} */ (await folder.getFileHandle(name, { create: true }));
  /** @type {{ write: (bytes: Uint8Array, at: number) => unknown, close: () => unknown } | null} */
  let out = null;
  try {
    if (workerStore().syncFiles) {
      const at = await handle.createSyncAccessHandle();
      at.truncate(0);
      out = {
        write: (bytes, place) => {
          if (at.write(bytes, { at: place }) !== bytes.length) throw Object.assign(new Error("the copy was cut short"), { full: true });
        },
        close: () => (at.flush(), at.close()),
      };
    } else {
      const stream = await handle.createWritable();
      out = { write: (bytes) => stream.write(bytes), close: () => stream.close() };
    }
    for (let at = 0; at < file.size; at += piece) {
      if (at) await fits(file.size - at); // the room may have shrunk meanwhile (another page, the recorder)
      const bytes = new Uint8Array(await file.slice(at, at + piece).arrayBuffer());
      await out.write(bytes, at);
      postMessage({ id, share: Math.min(1, (at + bytes.length) / file.size) });
      await pause();
    }
    const done = out;
    out = null;
    await done.close();
    return file.size;
  } catch (err) {
    try {
      await out?.close();
    } catch {
      // it is deleted next
    }
    await folder.removeEntry(name).catch(() => {});
    throw err;
  }
}

/** @param {string[]} names */
async function drop(names) {
  const folder = await privateFolder(FOLDERS.library);
  await Promise.all(names.map((name) => folder.removeEntry(name).catch(() => {}))); // one that is not there, or that another page writes, is passed over
}

async function names() {
  /** @type {[string, number][]} */
  const out = [];
  for await (const [name, handle] of /** @type {any} */ (await privateFolder(FOLDERS.library)).entries()) {
    if (handle.kind === "file") out.push([name, (await handle.getFile()).size]);
  }
  return out;
}

self.onmessage = async ({ data }) => {
  const { id } = data;
  if (data.hold !== undefined) {
    held = !!data.hold;
    if (!held) resume();
    return;
  }
  try {
    if (data.read) {
      const bytes = await data.read.arrayBuffer();
      self.postMessage({ id, bytes, hash: data.hash ? await hashOf(bytes) : "" }, { transfer: [bytes] });
    } else if (data.keep) self.postMessage({ id, kept: await keep(id, data.keep, data.name, data.piece, data.margin) });
    else if (data.drop) self.postMessage({ id, dropped: (await drop(data.drop), data.drop.length) });
    else if (data.names) self.postMessage({ id, names: await names() });
  } catch (err) {
    self.postMessage({ id, error: String(/** @type {any} */ (err)?.message ?? err), full: !!(/** @type {any} */ (err)?.full) || isFull(err) });
  }
};
