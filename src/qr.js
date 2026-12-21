// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A QR code that holds a shared link (share.js): made with uqr (MIT, a port of Nayuki's reference generator), drawn in the
// theme's ink on its body colour, and read back from a picture or a camera frame with jsQR (Apache-2.0) in a worker
// (qr.worker.js). Their notices: public/licenses/qr.txt. Pictures and camera frames take the one path, readQr.
//   qrOf(text)                the code: { version, ecc, size, dark(x, y) }, or { error } where the text fits no code
//   pixelsOf(code, k, ink, ground)   its pixels (RGBA), k pixels a module, with the quiet zone of 4 modules the standard asks
//   drawQr(canvas, code, k, ink, ground)   the code on a canvas (share-panel.js gives the darker of --dj-ink and --dj-body
//                             as `ink`, the lighter as `ground`)
//   readQr(imageData)         the text a picture holds (UTF-8), or null
// qrOf and pixelsOf need no page: the tests read their codes in Node with jsQR, as the worker does.
import { encode } from "uqr";

/** The quiet zone round a code, in modules (ISO/IEC 18004). */
export const QUIET = 4;
/** Error correction from least to most: a code takes M (15 % of it may be lost), raised while its version stays the same, and L only when M fits no version. */
const ECC = /** @type {const} */ (["L", "M", "Q", "H"]);

/**
 * The QR code of `text` (byte mode, UTF-8): the smallest version at error correction M, its correction then raised as far as
 * that version allows; at L where M fits no version; { error } where not even version 40 at L holds it (2953 bytes).
 * @param {string} text
 * @returns {{ version: number, ecc: "L" | "M" | "Q" | "H", size: number, dark: (x: number, y: number) => boolean } | { error: string }}
 */
export function qrOf(text) {
  for (const least of /** @type {const} */ (["M", "L"])) {
    let version;
    try {
      version = encode(text, { ecc: least, border: 0 }).version;
    } catch {
      continue; // too long at this correction
    }
    for (const ecc of ECC.slice(ECC.indexOf(least)).reverse()) {
      try {
        const { data, size } = encode(text, { ecc, minVersion: version, maxVersion: version, border: 0 });
        return { version, ecc, size, dark: (x, y) => data[y][x] };
      } catch {
        // this correction needs a larger version
      }
    }
  }
  return { error: "too-large" };
}

/**
 * A code's pixels: `k` pixels a module, the quiet zone round it, dark modules in `ink` on `ground` ([r, g, b] each).
 * @param {{ size: number, dark: (x: number, y: number) => boolean }} code @param {number} k @param {number[]} ink @param {number[]} ground
 * @returns {{ pixels: Uint8ClampedArray, side: number }}
 */
export function pixelsOf(code, k, ink, ground) {
  const side = (code.size + 2 * QUIET) * k;
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    const my = Math.floor(y / k) - QUIET;
    for (let x = 0; x < side; x += 1) {
      const mx = Math.floor(x / k) - QUIET;
      const c = mx >= 0 && my >= 0 && mx < code.size && my < code.size && code.dark(mx, my) ? ink : ground;
      pixels.set([c[0], c[1], c[2], 255], (y * side + x) * 4);
    }
  }
  return { pixels, side };
}

/**
 * Draws a code on a canvas at `k` pixels a module, dark modules in `ink` on `ground` ([r, g, b] each).
 * @param {HTMLCanvasElement} canvas @param {{ size: number, dark: (x: number, y: number) => boolean }} code @param {number} k @param {number[]} ink @param {number[]} ground
 */
export function drawQr(canvas, code, k, ink, ground) {
  const { pixels, side } = pixelsOf(code, k, ink, ground);
  Object.assign(canvas, { width: side, height: side });
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d")).putImageData(new ImageData(/** @type {any} */ (pixels), side, side), 0, 0);
}

/** @type {Worker | null} */
let worker = null;
let asked = 0;
/** @type {Map<number, (bytes: Uint8Array | null | undefined, err?: Error) => void>} */
const waiting = new Map();

/**
 * The text of the QR code in a picture (its pixels: a file's or a camera frame's), read in a worker, as UTF-8; null where no
 * code is found or its bytes are not UTF-8 text. It fails (an Error with the code "worker") when the worker stops.
 * @param {ImageData} image
 * @returns {Promise<string | null>}
 */
export function readQr(image) {
  if (!worker) {
    const w = (worker = new Worker(new URL("./qr.worker.js", import.meta.url), { type: "module" }));
    w.onmessage = ({ data }) => {
      waiting.get(data.id)?.(data.bytes);
      waiting.delete(data.id);
    };
    // a worker that could not start (a file of the app that did not load) or a message it could not read: every read that
    // waits fails with the code "worker", and the next read starts a new one
    /** @param {Event} e */
    const stopped = (e) => {
      e.preventDefault();
      for (const read of waiting.values()) read(undefined, Object.assign(new Error("the QR code reader stopped"), { code: "worker" }));
      waiting.clear();
      w.terminate();
      worker = null;
    };
    w.onerror = stopped;
    w.onmessageerror = stopped;
  }
  const id = (asked += 1);
  const pixels = new Uint8ClampedArray(image.data);
  return new Promise((done, fail) => {
    waiting.set(id, (bytes, err) => {
      if (err) return fail(err);
      try {
        done(bytes ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : null);
      } catch {
        done(null);
      }
    });
    /** @type {Worker} */ (worker).postMessage({ id, pixels, width: image.width, height: image.height }, [pixels.buffer]);
  });
}
