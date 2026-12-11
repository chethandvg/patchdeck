// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A small worker that reads files for the page (reader.js): { id, read: file, hash } is answered with
// { id, bytes, hash } (the bytes handed over, not copied; hash: SHA-256 of the whole file when asked,
// else "") or { id, error }.
import { hashOf } from "./reader.js";

self.onmessage = async (e) => {
  const { id, read, hash } = e.data;
  try {
    const bytes = await read.arrayBuffer();
    self.postMessage({ id, bytes, hash: hash ? await hashOf(bytes) : "" }, { transfer: [bytes] });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
