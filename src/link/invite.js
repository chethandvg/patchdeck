// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The invite, and what is sealed under it. An invite is a link of the app's own address with, after the # (which a browser
// never sends to the site), a secret of 16 random bytes and the host's public key: `#event.b.<base64url>`, the form of every
// link of the app (share.js). Its first byte says which door it opens: the one of a link that was sent (1: the host is asked), or
// the one of the code on the host's screen (2: whoever reads it stands in the room, and comes in at once). What is let in is
// decided by the secret alone (host.js); the byte only tells the guest's page where it stands. From the secret come, each by HKDF-SHA-256 and none telling the others:
//   two tags, under which a guest asks and the host answers on the relays, and
//   with the secret two devices share by their keys (ECDH on secp256k1), the AES-GCM key of what the two say while they join.
// So a relay can open nothing, another guest with the same invite cannot read a guest's name or address, and nobody but the
// host the invite names can answer it. A guest that was let in gets a secret of its own to come back by (host.js, "place"): it
// keeps working when the invite is changed, and stops when the guest is removed.
// The same sealed bytes go by relay or, with no internet, by QR codes: codesOf cuts them into as many codes as one camera
// reads well, shown in turn, and Codes puts them together again in any order.

import { getSharedSecret } from "@noble/secp256k1";
import { MOST_BYTES, base64url, bytesOf, packBytes, unpackBytes } from "../share.js";
import { unhex } from "./nostr.js";

const SENT = 1;
const NEAR = 2;
const SECRET = 16;
/** Characters of one QR code: with its head a code of version 13 or less at correction M (qr.js), which a phone reads from a screen. */
export const CODE_CHARS = 300;
/** The most codes one message may take. */
export const MOST_CODES = 24;

const utf8 = new TextEncoder();
/** @param {Uint8Array[]} parts */
const joined = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
};
const hex = (/** @type {ArrayBuffer} */ bits) => Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");

/** @typedef {{ secret: Uint8Array, host: string, near?: boolean }} Invite A secret, the public key (hex) of the host it leads to, and whether it was read off the host's screen. */

/** A new secret: an invite's, or the one a guest comes back by. */
export const newSecret = () => crypto.getRandomValues(new Uint8Array(SECRET));

/** An invite as a link of the app at `base` (its own address: never a host written here). @param {string} base @param {Invite} invite */
export const linkOf = (base, { secret, host, near = false }) => `${base.split("#")[0]}#event.b.${base64url(joined(Uint8Array.of(near ? NEAR : SENT), secret, unhex(host)))}`;

/** The invite in a link; null for a link that is none, or a later version's. @param {string} href @returns {Invite | null} */
export function inviteOf(href) {
  const bytes = bytesOf(/#event\.b\.([A-Za-z0-9_-]+)$/.exec(href.trim())?.[1] ?? "");
  if (bytes?.length !== 1 + SECRET + 32 || (bytes[0] !== SENT && bytes[0] !== NEAR)) return null;
  return { secret: bytes.slice(1, 1 + SECRET), host: Array.from(bytes.slice(1 + SECRET), (b) => b.toString(16).padStart(2, "0")).join(""), near: bytes[0] === NEAR };
}

/** @param {Uint8Array} secret */
const hkdf = (secret) => crypto.subtle.importKey("raw", /** @type {any} */ (secret), "HKDF", false, ["deriveBits", "deriveKey"]);
const from = (/** @type {string} */ info) => ({ name: "HKDF", hash: "SHA-256", salt: utf8.encode("patchdeck.event"), info: utf8.encode(info) });

/** The two tags of a secret: a guest asks under `ask`, the host answers under `answer`. @param {Uint8Array} secret */
export async function tagsOf(secret) {
  const key = await hkdf(secret);
  const [ask, answer] = await Promise.all(["ask", "answer"].map(async (info) => hex(await crypto.subtle.deriveBits(from(info), key, 128))));
  return { ask, answer };
}

/**
 * The key two devices seal with under a secret: from the secret and what `mine` (a private key) and `theirs` (the other's
 * public key) share. Throws for a public key that is none.
 * @param {Uint8Array} secret @param {Uint8Array} mine @param {string} theirs
 */
export async function sealKey(secret, mine, theirs) {
  const shared = getSharedSecret(mine, joined(Uint8Array.of(2), unhex(theirs))).slice(1);
  return crypto.subtle.deriveKey(from("seal"), await hkdf(joined(secret, shared)), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** What stands beside a sealed value and is checked with it: who seals, so an ask is never taken for an answer. */
const beside = (/** @type {"ask" | "answer"} */ way) => utf8.encode(`patchdeck.event.${way}`);

/**
 * A value sealed: how it is packed (share.js: z where the browser can and the reader is known to), 12 random bytes, then
 * AES-GCM's bytes.
 * @param {CryptoKey} key @param {"ask" | "answer"} way @param {unknown} value @param {boolean} [small]
 */
export async function seal(key, way, value, small = false) {
  const packing = small ? "z" : "b";
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await packBytes(utf8.encode(JSON.stringify(value)), packing);
  return joined(utf8.encode(packing), iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: beside(way) }, key, /** @type {any} */ (bytes))));
}

/** A sealed value opened; null where the key, the way or a single byte is another. @param {CryptoKey} key @param {"ask" | "answer"} way @param {Uint8Array} bytes @returns {Promise<any>} */
export async function unseal(key, way, bytes) {
  const packing = String.fromCharCode(bytes[0] ?? 0);
  if (bytes.length < 30 || (packing !== "z" && packing !== "b")) return null;
  try {
    const open = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(1, 13), additionalData: beside(way) }, key, /** @type {any} */ (bytes.slice(13))));
    const raw = await unpackBytes(open, packing, MOST_BYTES);
    return raw && JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return null;
  }
}

// --- with no internet: the same bytes as QR codes ---------------------------------------------------------

/** What tells the codes of one message from another's: the first characters of its hash. @param {string} text */
const markOf = async (text) => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode(text)))).slice(0, 6);

/** Bytes as the texts of one or more QR codes: `event:<number>/<of>:<mark>:<part>`. @param {Uint8Array} bytes */
export async function codesOf(bytes) {
  const text = base64url(bytes);
  const mark = await markOf(text);
  const of = Math.ceil(text.length / CODE_CHARS);
  return Array.from({ length: of }, (_, i) => `event:${i + 1}/${of}:${mark}:${text.slice(i * CODE_CHARS, (i + 1) * CODE_CHARS)}`);
}

/** The codes a camera reads, in any order and as often as it sees them; a code of another message starts again. */
export class Codes {
  mark = "";
  /** @type {string[]} */
  parts = [];
  /** How many codes the message has, and how many were read. */
  of = 0;
  get have() {
    return this.parts.filter(Boolean).length;
  }
  /** Takes a code's text; gives the message's bytes once all are read, else null. @param {string} text @returns {Promise<Uint8Array | null>} */
  async take(text) {
    const [, number, of, mark, part] = /^event:(\d{1,2})\/(\d{1,2}):([A-Za-z0-9_-]{6}):([A-Za-z0-9_-]+)$/.exec(text.trim()) ?? [];
    if (!part || +of > MOST_CODES || +number < 1 || +number > +of || part.length > CODE_CHARS) return null;
    if (mark !== this.mark || +of !== this.of) Object.assign(this, { mark, of: +of, parts: [] });
    this.parts[+number - 1] = part;
    if (this.have < this.of) return null;
    const whole = this.parts.join("");
    return (await markOf(whole)) === this.mark ? bytesOf(whole) : null;
  }
}
