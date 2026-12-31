// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How two devices that know nothing but an invite find each other: a few public Nostr relays run by others. A guest leaves them
// once it is linked; the host stays on them while its event is open, to hear who joins or comes back. This is the whole client: NIP-01 (signed events over a WebSocket: EVENT, REQ, CLOSE, and the relay's EVENT, OK
// and CLOSED) and nothing more. Every event is of one ephemeral kind (NIP-01: relays pass it on and do not keep it), carries
// one tag that only the invite's holders can compute, and holds sealed bytes (invite.js): a relay sees the network address of
// each device that asks it, that tag, the time and the size, and neither a name nor what is said. The host listens for a tag
// of each guest it let in, so a relay also sees how many there are, and when one was let in or left.
//   Relays   several relays at once: listen(tags), say(tag, content), close(). An event is taken once however many relays
//            bring it, and only when its id and its signature are right
// Signatures: @noble/secp256k1 (MIT, public/licenses/link.txt); hashes: the browser's own.

import { schnorr, utils } from "@noble/secp256k1";
import { Bucket } from "./message.js";

/**
 * The relays, each run by another operator. Chosen on 22 Dec 2026 by each one's public information page (NIP-11) alone: open
 * to all (none asks for a payment, a sign-in or proof of work), messages of 128 KiB and more, at least 20 subscriptions a
 * connection. Nothing was published to any of them. Change this list one relay at a time: two versions of the app must share
 * some, or a guest on the older one finds nobody.
 */
export const RELAYS = Object.freeze(["wss://relay.damus.io", "wss://nos.lol", "wss://relay.primal.net", "wss://relay.nostr.net", "wss://offchain.pub"]);
/** Our kind of event: ephemeral (20000 to 29999), and in no use the protocol's registry of kinds knew on 22 Dec 2026. */
export const KIND = 21748;
/** The most characters of an event's content, and of any message of a relay. */
const MOST_CONTENT = 65536;
const MOST_MESSAGE = 80000;
/** A relay that went is asked again after this long (ms), twice as long each time up to the second. */
const AGAIN_MS = /** @type {const} */ ([1000, 30000]);
/** What is said is also said to a relay that opens this much later (ms). */
const HELD_MS = 10000;
const HEARD_MOST = 500;
/**
 * Events whose signature is looked at, a second and at once, for each relay and tag: a stranger who sends more finds the rest
 * unread, and takes nothing from another relay or from a guest who comes back by its own tag.
 */
const READS = /** @type {const} */ ([6, 30]);

const hex = (/** @type {Uint8Array} */ bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
/** @param {string} text */
export const unhex = (text) => Uint8Array.from(text.match(/../g) ?? [], (b) => parseInt(b, 16));
const isHex = (/** @type {any} */ v, /** @type {number} */ n) => typeof v === "string" && v.length === n && /^[0-9a-f]+$/.test(v);

/** A device's key for one event, made new each time: it says nothing of the person or the device. */
export const newKey = () => utils.randomSecretKey();
/** The public half of a key, as events name it (32 bytes in hex). @param {Uint8Array} key */
export const publicOf = (key) => hex(schnorr.getPublicKey(key));

/** @typedef {{ id: string, pubkey: string, created_at: number, kind: number, tags: string[][], content: string, sig: string }} NostrEvent */

/** An event's id: the hash of what it says, in NIP-01's one way of writing it. @param {Omit<NostrEvent, "id" | "sig">} e */
const idOf = async (e) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])))));

/** A signed event of ours. @param {Uint8Array} key @param {string} tag @param {string} content @param {number} [seconds] @returns {Promise<NostrEvent>} */
export async function eventOf(key, tag, content, seconds = Math.floor(Date.now() / 1000)) {
  const e = { pubkey: publicOf(key), created_at: seconds, kind: KIND, tags: [["x", tag]], content };
  const id = await idOf(e);
  return { ...e, id, sig: hex(await schnorr.signAsync(unhex(id), key)) };
}

/** Whether a relay's word is an event of our kind, whole and signed by the one it names. @param {any} e @returns {Promise<boolean>} */
export async function genuine(e) {
  if (e === null || typeof e !== "object" || e.kind !== KIND || !isHex(e.id, 64) || !isHex(e.pubkey, 64) || !isHex(e.sig, 128)) return false;
  if (!Number.isInteger(e.created_at) || typeof e.content !== "string" || e.content.length > MOST_CONTENT) return false;
  if (!Array.isArray(e.tags) || e.tags.length !== 1 || !Array.isArray(e.tags[0]) || e.tags[0].length !== 2 || e.tags[0][0] !== "x" || !isHex(e.tags[0][1], 32)) return false;
  return (await idOf(e)) === e.id && schnorr.verifyAsync(unhex(e.sig), unhex(e.id), unhex(e.pubkey));
}

/** One relay's state: `no` is why it refused, in its own machine words ("blocked", "invalid"), "" when it did not; `shut`: it ended the subscription, so it brings nothing until it is asked again; `reads`: what it may still have read, by tag. @typedef {{ url: string, open: boolean, no: string, shut: boolean, ws: any, wait: number, timer: any, reads: Map<string, Bucket> }} Line */

export class Relays {
  /**
   * @param {{ key: Uint8Array, heard: (from: { pub: string, tag: string, content: string }) => void, urls?: readonly string[], Socket?: any }} o
   *   `heard`: a genuine event with a tag listened for; `urls`, `Socket`: other relays and another WebSocket (the tests').
   */
  constructor({ key, heard, urls = RELAYS, Socket = globalThis.WebSocket }) {
    this.key = key;
    this.heard = heard;
    this.Socket = Socket;
    /** @type {string[]} */
    this.tags = [];
    this.from = "";
    this.closed = false;
    /** @type {{ e: NostrEvent, until: number }[]} */
    this.said = [];
    /** @type {Set<string>} */
    this.seen = new Set();
    /** @type {Line[]} */
    this.lines = urls.map((url) => ({ url, open: false, no: "", shut: false, ws: null, wait: AGAIN_MS[0], timer: 0, reads: new Map() }));
    for (const line of this.lines) this.#open(line);
  }

  /**
   * How it stands: the relays that are open, those of them that take what this device says (`good`), and the refusals. A relay
   * that turns an event away stays open; its "mute" and "duplicate" are no refusal: nobody listened there, or it has the event
   * already.
   */
  get state() {
    const refuses = (/** @type {Line} */ l) => l.no !== "" && l.no !== "mute" && l.no !== "duplicate";
    return { open: this.lines.filter((l) => l.open).length, good: this.lines.filter((l) => l.open && !refuses(l)).length, of: this.lines.length, no: this.lines.filter(refuses).map((l) => l.no) };
  }

  /** @param {Line} line */
  #open(line) {
    if (this.closed) return;
    const again = () => {
      if (line.ws !== ws || this.closed) return;
      clearTimeout(line.timer);
      Object.assign(line, { ws: null, open: false, timer: setTimeout(() => this.#open(line), line.wait), wait: Math.min(AGAIN_MS[1], line.wait * 2) });
    };
    /** @type {any} */
    let ws;
    try {
      ws = line.ws = new this.Socket(line.url);
    } catch {
      line.no = "blocked"; // an address this page may not open
      return;
    }
    ws.onopen = () => {
      Object.assign(line, { open: true, wait: AGAIN_MS[0], ...(line.shut && { shut: false, no: "" }) });
      this.#ask(line);
      this.said = this.said.filter((s) => s.until > performance.now());
      for (const { e } of this.said) ws.send(JSON.stringify(["EVENT", e]));
    };
    ws.onmessage = (/** @type {MessageEvent} */ { data }) => this.#take(line, data);
    ws.onclose = again;
  }

  /** Tells a relay which tags are listened for. @param {Line} line */
  #ask(line) {
    if (!line.open) return;
    line.ws.send(JSON.stringify(this.tags.length ? ["REQ", "pd", { kinds: [KIND], "#x": this.tags, ...(this.from && { authors: [this.from] }) }] : ["CLOSE", "pd"]));
  }

  /** @param {Line} line @param {unknown} data */
  async #take(line, data) {
    if (typeof data !== "string" || data.length > MOST_MESSAGE) return;
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (!Array.isArray(m)) return;
    if (m[0] === "OK") line.no = m[2] === true ? "" : String(m[3] ?? "").split(":")[0].slice(0, 24);
    else if (m[0] === "CLOSED" && m[1] === "pd") this.#shut(line, String(m[2] ?? "").split(":")[0].slice(0, 24));
    else if (m[0] === "EOSE" && m[1] === "pd" && line.shut) Object.assign(line, { shut: false, no: "" }); // it listens again
    if (m[0] !== "EVENT" || m[1] !== "pd") return;
    const e = m[2];
    const tag = e?.tags?.[0]?.[1];
    if (this.seen.has(e?.id) || !this.tags.includes(tag)) return;
    if (!line.reads.has(tag)) line.reads.set(tag, new Bucket(READS, () => performance.now()));
    if (!line.reads.get(tag)?.take() || !(await genuine(e))) return;
    if (this.seen.has(e.id) || this.closed) return; // another relay brought it meanwhile
    this.seen.add(e.id);
    if (this.seen.size > HEARD_MOST) this.seen.delete(/** @type {string} */ (this.seen.values().next().value));
    this.heard({ pub: e.pubkey, tag, content: e.content });
  }

  /** A relay ended the subscription while its connection stands: it is asked again a while later, unless it wants a sign-in. @param {Line} line @param {string} why */
  #shut(line, why) {
    Object.assign(line, { shut: true, no: why || "closed" });
    if (why === "auth-required" || why === "restricted") return;
    clearTimeout(line.timer);
    line.timer = setTimeout(() => !this.closed && this.#ask(line), line.wait);
    line.wait = Math.min(AGAIN_MS[1], line.wait * 2);
  }

  /** Listens for events with any of `tags` (none: for nothing), from now on; with `from`, only those one key signed. @param {string[]} tags @param {string} [from] */
  listen(tags, from = "") {
    if (tags.join() === this.tags.join() && from === this.from) return;
    this.tags = [...tags];
    this.from = from;
    for (const line of this.lines) {
      for (const tag of line.reads.keys()) if (!tags.includes(tag)) line.reads.delete(tag);
      this.#ask(line);
    }
  }

  /** Says `content` under `tag` to every relay that is open, and to each that opens in the next seconds. @param {string} tag @param {string} content */
  async say(tag, content) {
    const e = await eventOf(this.key, tag, content);
    if (this.closed) return;
    this.said.push({ e, until: performance.now() + HELD_MS });
    if (this.said.length > 20) this.said.shift();
    for (const line of this.lines) if (line.open) line.ws.send(JSON.stringify(["EVENT", e]));
  }

  close() {
    this.closed = true;
    for (const line of this.lines) {
      clearTimeout(line.timer);
      line.open = false;
      line.ws?.close();
    }
  }
}
