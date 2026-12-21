// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Reads a QR code off the page's thread (qr.js, readQr): a picture's or a camera frame's pixels in, the code's bytes out
// (null where none is found). jsQR (Apache-2.0, public/licenses/qr.txt) does the reading.
import jsQR from "jsqr";

self.onmessage = (/** @type {MessageEvent} */ { data: { id, pixels, width, height } }) => {
  const code = jsQR(pixels, width, height);
  self.postMessage({ id, bytes: code ? Uint8Array.from(code.binaryData) : null });
};
