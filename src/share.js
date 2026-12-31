// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Save and share (DJ_BUILD_PLAN.md section 10, M10): a desk (a setup), a body colour (a theme) and a controller's mapping, each
// as a small file, a link or a QR code that holds the link. One JSON form per kind, each with its JSON Schema through the one
// checker (schema.js): these are the forms Patchdeck 1.0 keeps (docs/file-formats.md, "The three files"). No page in it: it runs in Node.
//   SHARE          each kind: its format id, its schema, the name it carries, and read(value, ctx): what the page would put to
//                  use and what it says of it, or why it cannot be (a setup this device cannot fully run gives the rest)
//   toText         a value as its file's text: JSON with 2-space indents and a final newline
//   fromText       a file's text read: its kind and value, or why not, in words
//   toLink         a value as a link: the app's own address, then after the # (which a browser never sends to the site)
//                  `<kind>.<packing>.<base64url>`, packing z (deflate-raw, where the browser can) or b (the plain bytes)
//   fromLink       a link read back, with the same refusals in words
//   open           a file's text or a link, read through its kind's read: what the page shows before the person's yes
// Every refusal comes back in words, and nothing here throws on what a file or a link holds: the sizes are capped before
// anything is parsed or unpacked, a lookup by a name a file gives goes through Object.hasOwn, and unpacking stops at the cap.

import { FORMAT as SETUP_FORMAT, SETUP_SCHEMA, VERSION as SETUP_VERSION, fromSaved } from "./free.js";
import { FORMAT as MAPPING_FORMAT, MAPPING_SCHEMA, VERSION as MAPPING_VERSION, check as checkMapping } from "./mapping.js";
import { EXT, THEME_FORMAT, THEME_SCHEMA, THEME_VERSION, seedsOf } from "./theme-file.js";
import { toText } from "./schema.js";
import { joined, t } from "./text.js";

/** The most a file may hold, and the most a link may unpack to: 256 KiB. */
export const MOST_BYTES = 262144;
/** The most characters a link's part after the # may have. */
export const MOST_FRAGMENT = 65536;
/** How a link's bytes are packed: z, deflate-raw (where the browser can); b, as they are. */
export const PACKINGS = Object.freeze(["z", "b"]);

/**
 * @typedef {"setup" | "theme" | "mapping"} Kind
 * @typedef {{ limits?: Record<string, number>, midi?: boolean }} Ctx
 *   What the page knows that a file is read against: the engine's limits on this device (a setup), whether the browser has
 *   MIDI (a mapping).
 * @typedef {{ use: any, dropped?: import("./free.js").Dropped[], level?: number, named?: string }} Read
 */

/** @type {Readonly<Record<Kind, { format: string, version: number, schema: object, versionOf: (v: any) => unknown, nameOf: (v: any) => string, read: (v: any, ctx: Ctx) => Read | { error: string } }>>} */
export const SHARE = Object.freeze({
  setup: {
    format: SETUP_FORMAT,
    version: SETUP_VERSION,
    schema: SETUP_SCHEMA,
    versionOf: (v) => v.version,
    nameOf: (v) => v.name,
    read: (v, { limits = {} }) => {
      const r = fromSaved(v, limits);
      return "error" in r ? r : { use: r.setup, dropped: r.dropped, ...(r.level && { level: r.level }) };
    },
  },
  theme: {
    format: THEME_FORMAT,
    version: THEME_VERSION,
    schema: THEME_SCHEMA,
    versionOf: (v) => v.$extensions?.[EXT]?.version,
    nameOf: (v) => v.$extensions[EXT].name,
    read: (v) => {
      const r = seedsOf(v);
      return "error" in r ? r : { use: r.seeds, ...(r.named && { named: r.named }) };
    },
  },
  mapping: {
    format: MAPPING_FORMAT,
    version: MAPPING_VERSION,
    schema: MAPPING_SCHEMA,
    versionOf: (v) => v.version,
    nameOf: (v) => v.name,
    read: (v, { midi = false }) => {
      const problems = checkMapping(v);
      if (problems.length) return { error: t("share.mapping.cannot", { why: joined(problems.slice(0, 3), "kit.problems") }) };
      return midi ? { use: v } : { error: t("share.mapping.nomidi") };
    },
  },
});
/** The kinds, in the order the panel offers them. */
export const KINDS = /** @type {Kind[]} */ (Object.keys(SHARE));

const own = (/** @type {any} */ v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The kind of a value, by the format id it carries (a theme's sits in its $extensions); undefined for none. @param {any} value */
export function kindOf(value) {
  if (!own(value)) return undefined;
  const ext = own(value.$extensions) && Object.hasOwn(value.$extensions, EXT) ? value.$extensions[EXT] : undefined;
  const format = Object.hasOwn(value, "format") ? value.format : own(ext) && Object.hasOwn(ext, "format") ? ext.format : undefined;
  return KINDS.find((k) => SHARE[k].format === format);
}

export { toText }; // a value as its file's text (schema.js: the one form of the app's small files)

/** The name a file of `kind` called `name` is saved under: patchdeck-setup-My-desk.json. @param {Kind} kind @param {string} name */
export const fileNameOf = (kind, name) => `patchdeck-${kind}-${name.replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "") || kind}.json`;

/**
 * A value read from JSON, checked for its kind and version before anything else: its kind, or why not, in words (`what`:
 * "file" or "link", for the words).
 * @param {unknown} value @param {"file" | "link"} what
 * @returns {{ kind: Kind, value: any } | { error: string }}
 */
function kindAndVersion(value, what) {
  const kind = kindOf(value);
  if (!kind) return { error: t(what === "file" ? "share.file.cannot" : "share.link.cannot", { why: t("share.not.ours") }) };
  const version = SHARE[kind].versionOf(value);
  if (typeof version === "number" && Number.isInteger(version) && version > SHARE[kind].version) return { error: t(what === "file" ? "share.file.cannot" : "share.link.cannot", { why: t("share.later", { version, ours: SHARE[kind].version }) }) };
  return { kind, value };
}

/**
 * A file's text read: its kind and value, or why not, in words. A leading byte order mark is left out; a text over MOST_BYTES
 * is refused before it is parsed (the page refuses a larger file before it reads it).
 * @param {string} text
 * @returns {{ kind: Kind, value: any } | { error: string }}
 */
export function fromText(text) {
  const cannot = (/** @type {string} */ why) => ({ error: t("share.file.cannot", { why }) });
  if (text.length > MOST_BYTES) return cannot(t("share.too.large", { most: 256 }));
  if (!text.trim()) return cannot(t("share.empty"));
  let value;
  try {
    value = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return cannot(t("share.not.json"));
  }
  return kindAndVersion(value, "file");
}

/** Bytes as base64url, without padding. @param {Uint8Array} bytes */
export function base64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** base64url back to bytes; null where it holds another character or cannot be whole bytes. @param {string} text */
export function bytesOf(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "="));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

/** The bytes through a stream of the browser's (CompressionStream or DecompressionStream), stopping past `most` bytes (null then). @param {Uint8Array} bytes @param {TransformStream} through @param {number} most @returns {Promise<Uint8Array | null>} */
async function streamed(bytes, through, most) {
  const reader = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (bytes)]).stream().pipeThrough(through).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > most) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Bytes packed by one of the PACKINGS. @param {Uint8Array} bytes @param {string} packing @returns {Promise<Uint8Array>} */
export const packBytes = async (bytes, packing) => (packing === "z" ? /** @type {Uint8Array} */ (await streamed(bytes, new CompressionStream("deflate-raw"), Infinity)) : bytes);

/** Packed bytes unpacked: null where they would be more than `most`; damaged ones throw. @param {Uint8Array} bytes @param {string} packing @param {number} most @returns {Promise<Uint8Array | null>} */
export const unpackBytes = async (bytes, packing, most) => (packing === "z" ? streamed(bytes, new DecompressionStream("deflate-raw"), most) : bytes.length > most ? null : bytes);

/**
 * A value as a link: `base` (the app's own address, never a host written here) then `#<kind>.<packing>.<base64url>`. Packing
 * z is deflate-raw of the compact UTF-8 JSON, for a browser that can pack (device.js, capabilities().compress); b is the
 * plain UTF-8 JSON. Null where the part after the # would be longer than MOST_FRAGMENT (no link reads it back; the file holds it).
 * @param {Kind} kind @param {unknown} value @param {string} base @param {{ packing?: "z" | "b" }} [o]
 * @returns {Promise<string | null>}
 */
export async function toLink(kind, value, base, { packing = "z" } = {}) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const fragment = `${kind}.${packing}.${base64url(await packBytes(bytes, packing))}`;
  return fragment.length > MOST_FRAGMENT ? null : `${base.split("#")[0]}#${fragment}`;
}

/**
 * A link read back: its kind and value, or why not, in words. `unpack`: whether this browser can unpack a z link (device.js,
 * capabilities().decompress); unpacking stops at MOST_BYTES, so a link that would unpack to far more is refused at once.
 * @param {string} href @param {{ unpack?: boolean }} [o]
 * @returns {Promise<{ kind: Kind, value: any } | { error: string }>}
 */
export async function fromLink(href, { unpack = true } = {}) {
  const cannot = (/** @type {string} */ why) => ({ error: t("share.link.cannot", { why }) });
  const fragment = href.includes("#") ? href.slice(href.indexOf("#") + 1) : "";
  if (fragment.length > MOST_FRAGMENT) return cannot(t("share.link.long", { most: MOST_FRAGMENT }));
  const [kind, packing, data, ...more] = fragment.split(".");
  if (!Object.hasOwn(SHARE, kind) || more.length || data === undefined) return cannot(t("share.link.form"));
  if (!PACKINGS.includes(packing)) return cannot(t("share.link.packing", { packing }));
  const bytes = bytesOf(data);
  if (!bytes) return cannot(t("share.link.characters"));
  if (packing === "z" && !unpack) return cannot(t("share.link.nounpack"));
  let value;
  try {
    const raw = await unpackBytes(bytes, packing, MOST_BYTES);
    if (!raw) return cannot(t("share.too.large", { most: 256 }));
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return cannot(t("share.link.damaged"));
  }
  const read = kindAndVersion(value, "link");
  if ("kind" in read && read.kind !== kind) return cannot(t("share.link.form"));
  return read;
}

/** Whether a text is one of our links (a page's address with #<kind>.<packing>.): it is read as a link, anything else as a file. @param {string} text */
export const isLink = (text) => /^[a-z][a-z0-9+.-]*:\/\/[^\s#]*#[a-z]+\.[a-z]\./i.test(text.trim());
/** Whether a link is an invite to an event (its form; link/invite.js reads it): it opens the guest's page, never the question whether to use what a link shares. @param {string} href */
export const isInvite = (href) => /#event\.[a-z]\./.test(href);

/**
 * A file's text or a link, read and put through its kind's read: what the page shows before the person's yes. `kind`,
 * `value` (the file's own value: a round trip gives it back exactly), the name it carries, and its kind's Read.
 * @param {string} text @param {Ctx & { unpack?: boolean }} [ctx]
 * @returns {Promise<{ kind: Kind, value: any, name: string } & Read | { error: string }>}
 */
export async function open(text, ctx = {}) {
  const link = isLink(text);
  try {
    const got = link ? await fromLink(text.trim(), ctx) : fromText(text);
    if ("error" in got) return got;
    const read = SHARE[got.kind].read(got.value, ctx);
    if ("error" in read) return read;
    return { kind: got.kind, value: got.value, name: SHARE[got.kind].nameOf(got.value), ...read };
  } catch {
    // what no check foresaw (a value nested past what the browser can walk) is refused in words too, never thrown
    return { error: t(link ? "share.link.cannot" : "share.file.cannot", { why: t("share.link.damaged") }) };
  }
}
