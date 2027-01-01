// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The host of an event: the one device that makes sound and decides. Each guest is linked to it alone (peer.js), never to
// another guest. There are two doors. Whoever has the link that was sent reaches the waiting line and no further: until the host
// lets a guest in, nothing it sends but its name, the clock's probes and bye is taken. Whoever reads the code on the host's screen
// stands in the room, and is let in at once: that code is another secret, made anew each time it is shown, and lets in only while
// it is shown and NEAR_MS after; later the host is asked, as for a link.
//   A guest picks what it plays (take) among what the page offers (offers, give): a part nobody else has.
//   A guest has a place: its name, role, modules and rights, kept while its link is away for up to RETURN_MS. It comes back
//   into it without asking, known by its key (its asks open under no other, invite.js).
//   Remove drops the place and what it could come back by, and makes the invite new: the old link leads nowhere, for
//   everybody. The guests who are in are not touched.
// Every message passes, in this order: its size and shape (message.js, read), its type's rate (Limits), the guest's rights
// (roles.js, refusal, asked by the code that applies it), and only then does anything.
// Events (CustomEvent): "change" (the guests, the requests, the invite: read them again), "played" ({ id, module, control }:
// a guest's hand did something, for the mark on its link), "refused" ({ id, why }), "speaker" ({ id, m }: what a guest said
// as a speaker, already read and allowed; src/event/speakers.js does it).

import { MASTER_OUTPUT } from "@chethandvg/web-audio-kit/host.js";
import { peerConnection, trackOfNode } from "../device.js";
import { DEVICE_CONTROLS, toSaved } from "../free.js";
import { typeOf } from "../names.js";
import { base64url } from "../share.js";
import { DeskBeat, Hands } from "./desk.js";
import { moved, playsNow } from "./decks.js";
import { Codes, codesOf, linkOf, newSecret, seal, sealKey, tagsOf, unseal } from "./invite.js";
import { Bucket, Limits, MOST_NAME, MOST_TITLE, PIECE, ROLES, looksOf, plain, pieceOf, read, write } from "./message.js";
import { RELAYS, Relays, newKey, publicOf } from "./nostr.js";
import { Peer, STUN } from "./peer.js";
import { actOf, mayWork, playable, refusal, unasked } from "./roles.js";
import { Newest, Sets } from "./sets.js";
import { tabRule } from "../tabs.js";
import { MOST_EVENT } from "./words.js";

/** How long a guest whose link went keeps its place (ms). */
export const RETURN_MS = 120000;
/** How long the code lets in after it went off the screen (ms): a phone that has just read it still has to load the page. */
export const NEAR_MS = 180000;
/** A link that is not open this long after its answer is given up (ms); one by QR codes has the time to show and read them. */
const OPEN_MS = 30000;
const CODES_MS = 180000;
/** A link that is open and has not given its guest's name after this long is let go (ms): the app's own does at once. */
const HELLO_MS = 5000;
/** The most links that have given no name yet: a further one takes the place of the oldest. They fill no guest's place. */
const MOST_NAMELESS = 12;
/** The host's round: levels go every round, the beat when it changed or this often (ms). */
const ROUND_MS = 100;
const BEAT_MS = 2000;
/** The beat is told again when the guests' line is off by more than this (ms): under what an ear hears as early or late. */
const BEAT_OFF_MS = 4;
/** Asks that are answered, a second and at once, each of which costs the host a link: those of all new keys together, and those of one guest that has a place, so no stranger's keep it from coming back. */
const ASKS = /** @type {const} */ ([2, 12]);
const ASKS_ONE = /** @type {const} */ ([0.25, 4]);
/** Requests on the list, and one guest's open ones. */
const MOST_REQUESTS = 50;
const MOST_ASKED = 5;
const MOST_SDP = 32768;

/**
 * A guest's place.
 * @typedef {object} Place
 * @property {string} id
 * @property {string} pub The guest's key, public half.
 * @property {string} name
 * @property {"asking" | "waiting" | "in" | "away" | "gone"} state asking: its link is not open yet, or it gave no name.
 * @property {boolean} let The host let it in: it comes back into its place.
 * @property {string} role
 * @property {Map<string, number | null>} modules What it was handed: a module's id, and the host's time (ms) until when, or null.
 * @property {boolean} near It read the code on the host's screen: it is in the room, and is let in without asking.
 * @property {boolean} muted
 * @property {boolean} record It may take the host's recordings.
 * @property {boolean} speaks It takes part as a speaker, by its own word on this link.
 * @property {"off" | "on" | "full" | "none" | "held"} sound Whether the mix is sent to it: full, the device serves no more; none, there is no sound to send; held, another tab's sound is open on the desk (tabs.js).
 * @property {boolean} wants It asked to listen.
 * @property {number | null} trip The latest round trip it measured, ms.
 * @property {number} since When it came, or went away (page time, ms).
 * @property {Peer | null} peer
 * @property {Bucket} asks The asks it may still make.
 * @property {string} attempt The number of its latest ask.
 * @property {number} asked When it made that ask, by its own clock: an older one, which a relay may play again, opens nothing.
 * @property {Uint8Array | null} answer
 * @property {Limits} limits
 * @property {Newest} newest
 * @property {Sets} sets
 * @property {Uint8Array | null} back The secret it comes back by.
 * @property {{ id: number } | null} pour The recording on its way to it.
 * @property {{ id: number } | null} give The sound for its speaker on its way to it (pour).
 * @property {any} timer
 */

const now = () => performance.now();

/** Leaves of what a guest was handed what its role works anyway (roles.js, unasked): neither taking it back nor its time would change anything there. @param {Pick<Place, "role" | "modules">} p */
const byName = (p) => {
  for (const id of [...p.modules.keys()]) if (unasked(p.role, typeOf(id))) p.modules.delete(id);
};

export class Host extends EventTarget {
  /**
   * @param {{ rig: import("../rig.js").Rig, row: import("../device.js").Settings, base: string, event?: string, name?: string,
   *   relays?: readonly string[], Socket?: any, connect?: () => any, mix?: () => { track: MediaStreamTrack, stop: () => void } | null, packs?: boolean }} o
   *   `row`: this device's settings (how many guests and listeners it serves, the mix's bit rate); `base`: the app's address,
   *   for the invite; `event`, `name`: what the guests read; `packs`: this browser can pack (capabilities().compress).
   *   `relays`, `Socket`, `connect`, `mix`: other ones than the app's, for the tests.
   */
  constructor({ rig, row, base, event = "", name = "", relays = RELAYS, Socket, connect = () => peerConnection(STUN), mix, packs = false }) {
    super();
    this.rig = rig;
    this.row = row;
    this.base = base;
    this.event = plain(event, MOST_EVENT);
    this.name = plain(name, MOST_NAME);
    this.connect = connect;
    this.packs = packs;
    this.makeMix = mix ?? (() => {
        const sound = /** @type {any} */ (rig.sound);
        return sound ? trackOfNode(sound.ctx, sound.engine.node, MASTER_OUTPUT) : null;
      });
    /** @type {{ track: MediaStreamTrack, stop: () => void } | null} */
    this.mix = null;
    /** @type {{ open: boolean } | null} The phones that play together, while their part stands (event/speakers.js). */
    this.speakers = null;
    this.key = newKey();
    this.pub = publicOf(this.key);
    /** @type {Map<string, Place>} by the guest's public key */
    this.places = new Map();
    /** @type {Map<string, { secret: Uint8Array, answer: string }>} the secrets asked under now, by their tag */
    this.doors = new Map();
    this.secret = newSecret();
    /** The invite before this one, while it still leads here (renew). @type {Uint8Array | null} */
    this.before = null;
    this.link = linkOf(base, { secret: this.secret, host: this.pub });
    /** The code on the host's screen, and the one before it: each lets in until its time. @type {{ secret: Uint8Array, until: number }[]} */
    this.near = [];
    /** The code's link, while it is shown; "" else. */
    this.code = "";
    /** What guests may pick, and the module that one gets for a part ("": none is free). null: nothing is picked here. @type {{ offers: () => { part: string, free: boolean, by: string }[], give: (part: string, id: string) => string } | null} */
    this.picks = null;
    this.offered = "[]";
    this.open = false;
    /** @type {{ id: number, title: string, by: string, from: string, votes: Map<string, number>, played: boolean }[]} */
    this.asked = [];
    /** Whether guests may ask for tracks and vote (takeRequests). */
    this.takesRequests = true;
    /** @type {Map<number, { id: number, name: string, type: string, bytes: number, read: (from: number, to: number) => Promise<Uint8Array> | Uint8Array }>} */
    this.recordings = new Map();
    this.count = 0;
    this.asks = new Bucket(ASKS, now);
    this.codes = new Codes();
    this.hands = new Hands(rig, { now, done: (place, m) => this.#done(place.id, m) });
    this.beat = new DeskBeat(rig, now);
    /** @type {ReturnType<DeskBeat["read"]>} */
    this.told = null;
    this.toldAt = -Infinity;
    /** What the guests were last told of what plays. @type {ReturnType<typeof playsNow> | null} */
    this.plays = null;
    /** @type {Relays | null} */
    this.relays = null;
    this.relayUrls = relays;
    this.Socket = Socket;
    /** @type {any} */
    this.timer = 0;
    this.listeners = new AbortController();
    const on = (/** @type {string} */ type, /** @type {(d: any) => void} */ fn) => rig.addEventListener(type, (e) => fn(/** @type {CustomEvent} */ (e).detail), { signal: this.listeners.signal });
    on("set", ({ id, control, value }) => this.#passOn(id, control, value));
    on("change", ({ what, id }) => {
      if (what === "power") return this.#passOn(id, "on", rig.get(id)?.on);
      if (what === "track") return this.#now();
      for (const p of this.#in()) this.hands.check(p);
      for (const p of this.#in()) this.#desk(p);
      this.#parts();
    });
    on("transport", () => this.#now());
    on("live", () => this.soundOn()); // a tab input opened or closed
  }

  /** @param {string} type @param {any} [detail] */
  #tell(type, detail) {
    if (type === "change") this.#parts();
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  // --- the event -----------------------------------------------------------------------------------------

  /** Opens the event: guests may ask from now on. `relays` false: by QR codes alone. @param {{ relays?: boolean }} [o] */
  async start({ relays = true } = {}) {
    this.open = true;
    this.timer ||= setInterval(() => this.#round(), ROUND_MS);
    if (relays) this.relays ??= new Relays({ key: this.key, urls: this.relayUrls, ...(this.Socket && { Socket: this.Socket }), heard: ({ pub, tag, content }) => this.#asked(pub, tag, content).catch(() => {}) }); // an ask that is none is left
    await this.#listen();
  }

  /** Ends the event: every guest is told, every link closed. */
  end() {
    this.open = false;
    for (const p of [...this.places.values()]) this.#drop(p, "ended");
    clearInterval(this.timer);
    this.listeners.abort();
    this.relays?.close();
    this.relays = null;
    this.#serve();
  }

  /** The guests, as a screen shows them: those that wait, are in, or are away. */
  get guests() {
    return [...this.places.values()].filter((p) => p.state !== "asking").map(({ id, name, state, role, modules, muted, record, sound, trip, since, near }) => Object.freeze({ id, name, near, state, role, modules: [...modules].map(([m, until]) => ({ id: m, until })), muted, record, sound, trip, since }));
  }

  /** Links under the invite that have given no name yet: many that stay are no guests, and a new invite (renew) turns them all away. */
  get nameless() {
    return this.#nameless().length;
  }

  #nameless() {
    return [...this.places.values()].filter((p) => !p.name);
  }

  /** Whether every guest's place is taken: by those that gave a name. */
  #full() {
    return this.places.size - this.nameless >= this.row.guests;
  }

  /** The requests, the most wanted first, those played last. */
  get requests() {
    const votes = (/** @type {{ votes: Map<string, number> }} */ r) => [...r.votes.values()].reduce((a, b) => a + b, 0);
    return this.asked.map((r) => ({ id: r.id, title: r.title, by: r.by, votes: votes(r), played: r.played })).sort((a, b) => Number(a.played) - Number(b.played) || b.votes - a.votes || a.id - b.id);
  }

  /** How the relays stand: { open, of, no }; null with none in use. */
  get finding() {
    return this.relays?.state ?? null;
  }

  // --- the host's decisions --------------------------------------------------------------------------------

  /** @param {string} id */
  #place(id) {
    return [...this.places.values()].find((p) => p.id === id);
  }

  /** Those whose link stands and who were let in. */
  #in() {
    return [...this.places.values()].filter((p) => p.state === "in");
  }

  /**
   * Lets a waiting guest in, with a role: "listen", "play" (with `modules`) or "cohost".
   * @param {string} id @param {{ role?: string, modules?: string[] }} [as]
   */
  letIn(id, { role = "listen", modules = [] } = {}) {
    const p = this.#place(id);
    if (!p || p.state !== "waiting") return false;
    Object.assign(p, { state: "in", let: true, since: now(), back: newSecret(), role: ROLES.includes(role) ? role : ROLES[0], modules: new Map(modules.map((m) => [m, null])) });
    byName(p);
    this.#listen();
    this.#welcome(p);
    this.#tell("change");
    return true;
  }

  /** Gives a guest a role; `modules`, what it plays (left out, what it had; a co-host keeps only what it does not work anyway). An unknown role gives the least. @param {string} id @param {string} role @param {string[]} [modules] */
  setRole(id, role, modules) {
    this.#rights(id, (p) => {
      p.role = ROLES.includes(role) ? role : ROLES[0];
      if (modules) p.modules = new Map(modules.map((m) => [m, null]));
    });
  }

  /** Hands a module over, for good or for `minutes`; a listener becomes a player with it. @param {string} id @param {string} module @param {number | null} [minutes] */
  hand(id, module, minutes = null) {
    this.#rights(id, (p) => {
      p.modules.set(module, minutes === null ? null : now() + minutes * 60000);
      if (p.role === "listen") p.role = "play";
    });
  }

  /** Takes a module back. @param {string} id @param {string} module */
  takeBack(id, module) {
    this.#rights(id, (p) => p.modules.delete(module));
  }

  /** Takes everything back at once: every guest only listens, what they held is let go, nothing of theirs waits for a beat. */
  takeAllBack() {
    for (const { id } of this.places.values()) this.setRole(id, "listen", []);
  }

  /** @param {string} id @param {boolean} muted */
  mute(id, muted) {
    this.#rights(id, (p) => (p.muted = muted));
  }

  /** The right to take the host's recordings. @param {string} id @param {boolean} record */
  setRecord(id, record) {
    this.#rights(id, (p) => {
      p.record = record;
      if (!record) p.pour = null;
    });
    const p = this.#place(id);
    if (record && p?.state === "in") for (const r of this.recordings.values()) this.#offer(p, r);
  }

  /** @param {string} id @param {(p: Place) => void} change */
  #rights(id, change) {
    const p = this.#place(id);
    if (!p) return;
    change(p);
    byName(p);
    this.hands.check(p);
    if (p.state === "in") {
      this.#you(p);
      this.#desk(p); // a module it did not have before may have moved meanwhile
    }
    this.#tell("change");
  }

  /** Turns a guest away, or removes one that is in: its link ends, and the invite is a new one, so the old link leads nowhere. @param {string} id */
  remove(id) {
    const p = this.#place(id);
    if (!p) return;
    this.#drop(p, "removed");
    this.renew();
  }

  /** Shows the code: a new one each time, which lets in whoever reads it. Its link. */
  async showCode() {
    if (!this.code) {
      const secret = newSecret();
      this.near = [{ secret, until: Infinity }, ...this.near.slice(0, 1)];
      this.code = linkOf(this.base, { secret, host: this.pub, near: true });
      await this.#listen();
    }
    return this.code;
  }

  /** The code went off the screen: it lets in for a moment more, for a phone that has just read it. */
  hideCode() {
    if (!this.code) return;
    this.code = "";
    this.near[0].until = now() + NEAR_MS;
  }

  /** A new invite; the old one leads nowhere from now on, or with `still` only once the next is made (an invite that changes by itself: visitors.js, Usher). @param {boolean} [still] */
  renew(still = false) {
    this.before = still ? this.secret : null;
    this.secret = newSecret();
    this.link = linkOf(this.base, { secret: this.secret, host: this.pub });
    if (!still) {
      for (const p of [...this.places.values()]) if (p.state === "asking") this.#drop(p, "closed");
      const shown = !!this.code;
      Object.assign(this, { near: [], code: "" });
      if (shown) void this.showCode(); // what stands on the screen is a new one too
    }
    this.#tell("change");
    return this.#listen();
  }

  /** @param {Place} p @param {string} why */
  #drop(p, why) {
    this.#send(p, "bye", { why });
    p.state = "gone";
    this.hands.check(p);
    clearTimeout(p.timer);
    p.sets.stop();
    p.peer?.end();
    p.peer = null;
    if (this.places.get(p.pub) === p) this.places.delete(p.pub);
    for (const r of this.asked) r.votes.delete(p.id);
    this.#listen();
    this.#serve();
    this.#requests();
    this.#tell("change");
  }

  // --- finding each other ----------------------------------------------------------------------------------

  /** Listens under the invite's secret (and the one's before it that still leads here), and under each let-in guest's own. */
  async #listen() {
    const secrets = this.open ? [this.secret, ...(this.before ? [this.before] : []), ...this.near.map((x) => x.secret), ...[...this.places.values()].flatMap((p) => p.back ?? [])] : [];
    const turn = (this.turn = {});
    const doors = await Promise.all(secrets.map(async (secret) => ({ secret, ...(await tagsOf(secret)) })));
    if (this.turn !== turn) return; // a later change is on its way
    this.doors = new Map(doors.map(({ ask, answer, secret }) => [ask, { secret, answer }]));
    this.relays?.listen([...this.doors.keys()]);
  }

  /** An ask came by a relay. @param {string} pub @param {string} tag @param {string} content */
  async #asked(pub, tag, content) {
    const door = this.doors.get(tag);
    if (!door) return;
    const answer = await this.#answer(pub, door.secret, Uint8Array.from(atob(content), (c) => c.charCodeAt(0)), OPEN_MS);
    if (answer && this.doors.get(tag)?.secret === door.secret) await this.relays?.say(door.answer, btoa(String.fromCharCode(...answer)));
  }

  /**
   * A QR code's text of a guest's ask, as the camera reads it: { have, of } while codes are missing; then { codes }, the
   * texts of the answer's codes to show the guest in turn, and `id`, its place once it is there; { why: "code" } for one that
   * is no ask under this invite.
   * @param {string} text
   * @returns {Promise<{ have: number, of: number } | { codes: string[], id: string } | { why: string }>}
   */
  async takeCode(text) {
    const bytes = await this.codes.take(text);
    if (!bytes) return this.codes.of ? { have: this.codes.have, of: this.codes.of } : { why: "code" };
    this.codes = new Codes();
    const pub = Array.from(bytes.slice(0, 32), (b) => b.toString(16).padStart(2, "0")).join("");
    for (const secret of [...this.doors.values()].map((d) => d.secret)) {
      const answer = await this.#answer(pub, secret, bytes.slice(32), CODES_MS);
      if (answer) return { codes: await codesOf(answer), id: this.places.get(pub)?.id ?? "" };
    }
    return { why: "code" };
  }

  /**
   * A guest's sealed ask, answered: the sealed answer, or null for one that does not open or comes too often. A guest known by
   * its key gets its place back; a new one gets one in the waiting line, where there is room.
   * @param {string} pub @param {Uint8Array} secret @param {Uint8Array} bytes @param {number} wait
   */
  async #answer(pub, secret, bytes, wait) {
    let key;
    try {
      key = await sealKey(secret, this.key, pub);
    } catch {
      return null; // no public key
    }
    const ask = await unseal(key, "ask", bytes);
    if (!this.open || typeof ask?.n !== "string" || ask.n.length > 32 || !Number.isFinite(ask.at) || typeof ask.sdp !== "string" || ask.sdp.length > MOST_SDP) return null;
    // looked up only now: nothing is waited for from here until the place is made, so two asks of one key never make two
    const had = this.places.get(pub);
    // the same ask again (it goes out until it is answered, by several relays): the same answer, once it is there
    if (had?.attempt === ask.n) return had.answer;
    // an ask older than its last one, heard before or not: anybody can keep one from a relay and send it again, which would cut the link that stands
    if ((had && ask.at <= had.asked) || !(had?.asks ?? this.asks).take()) return null;
    const small = this.packs && ask.z === true;
    if (!had) {
      if (this.#full()) return seal(key, "answer", { n: ask.n, why: "full" }, small);
      const waiting = this.#nameless();
      if (waiting.length >= MOST_NAMELESS) this.#drop(waiting[0], "lost");
    }
    const p = had ?? this.#newPlace(pub);
    if (!had) p.near = this.near.some((x) => x.secret === secret && now() < x.until);
    clearTimeout(p.timer);
    p.peer?.close();
    p.attempt = ask.n;
    p.asked = ask.at;
    p.answer = null;
    p.limits = new Limits(now); // a link that comes and goes says hello each time
    const peer = (p.peer = new Peer(this.connect(), {
      bits: this.row.mixBits,
      heard: (data) => p.peer === peer && this.#heard(p, data),
      state: (state) => {
        if (p.peer !== peer) return;
        if (state !== "open") return this.#away(p);
        clearTimeout(p.timer);
        p.timer = setTimeout(() => p.peer === peer && this.#away(p), HELLO_MS); // #hello ends it
      },
    }));
    if (p.state === "in" || p.state === "waiting") this.#away(p, true); // it asks again before its old link was missed
    p.timer = setTimeout(() => !peer.opened && p.peer === peer && this.#away(p), wait);
    try {
      const sdp = await peer.answer(ask.sdp, wait === CODES_MS);
      if (p.peer !== peer) return null;
      p.answer = await seal(key, "answer", { n: ask.n, sdp }, small);
      return p.answer;
    } catch {
      if (p.peer === peer) this.#away(p); // an offer the browser does not take
      return null;
    }
  }

  /** @param {string} pub @returns {Place} */
  #newPlace(pub) {
    /** @type {Place} */
    const p = {
      id: `g${(this.count += 1)}`, pub, name: "", state: "asking", let: false, role: ROLES[0], modules: new Map(), muted: false, record: false, sound: "off", wants: false, trip: null, since: now(),
      peer: null, asks: new Bucket(ASKS_ONE, now), attempt: "", asked: -Infinity, answer: null, limits: new Limits(now), newest: new Newest(), sets: new Sets((set, fast) => this.#send(p, "set", set, fast)), back: null, pour: null, timer: 0,
      speaks: false, give: null, near: false,
    };
    this.places.set(pub, p);
    return p;
  }

  /** A guest's link went: one that was let in keeps its place for a time (`again`: its new link is on its way already), another has none. @param {Place} p @param {boolean} [again] */
  #away(p, again = false) {
    if (!again) {
      p.peer?.close();
      p.peer = null;
      p.attempt = "";
      if (!p.let) return this.#drop(p, "lost");
    }
    if (p.state !== "away") Object.assign(p, { state: again && !p.let ? "asking" : "away", since: now() });
    p.pour = null;
    Object.assign(p, { give: null, speaks: false }); // its new link says it again
    p.sets.stop();
    this.hands.check(p);
    this.#serve();
    this.#tell("change");
  }

  // --- what a guest says -----------------------------------------------------------------------------------

  /** @param {Place} p @param {string | ArrayBuffer} data */
  #heard(p, data) {
    const { m, why } = read(data, "guest");
    if (!p.limits.take(m ? m.t : "bad")) return p.limits.flood ? this.#drop(p, "flood") : undefined;
    if (!m) return this.#refuse(p, { t: "" }, why);
    // before its name nothing else is taken but the clock's probes
    if (p.state === "asking" || p.state === "away") {
      if (m.t === "hello") return this.#hello(p, m.name);
      if (m.t !== "probe" && m.t !== "bye") return;
    }
    let no = m.t === "probe" || m.t === "bye" ? "" : refusal(m, p, this.rig, now());
    // only a set its rights allow is remembered (Newest), so nothing but the names of the desk's own controls is ever kept
    if (!no && m.t === "set") no = p.newest.take(/** @type {any} */ (m)) ? this.hands.take(p, m) : "";
    if (no) return this.#refuse(p, m, no);
    this.#does[m.t]?.(p, m);
  }

  /** @param {Place} p @param {Record<string, any>} m @param {string} why */
  #refuse(p, m, why) {
    this.#send(p, "refused", { type: m.t, why, ...(m.t === "set" && { module: m.module, control: m.control }) });
    this.#tell("refused", { id: p.id, why });
  }

  /** A guest's set was applied. Where it was an act that turns a control, its guest is told how that stands now: the deck may not have been able to. @param {string} id @param {Record<string, any>} m */
  #done(id, m) {
    const { type, controls } = /** @type {import("../rig.js").Module} */ (this.rig.get(m.module));
    // an act's control, and a value the desk did not take as it was sent (the master over its locked highest level): what it is now
    if (Object.hasOwn(controls, m.control) && (actOf(type, m.control) || String(controls[m.control]) !== String(m.value))) this.#place(id)?.sets.put(m.module, m.control, controls[m.control]);
    this.#tell("played", { id, module: m.module, control: m.control });
  }

  /** What each type a guest sends does, once it is allowed (a set is done by Hands). @type {Record<string, (p: Place, m: any) => void>} */
  #does = {
    probe: (p, { n, at, trip }) => {
      const got = now();
      if (trip !== undefined) p.trip = trip;
      this.#send(p, "echo", { n, at, got, sent: now() }, true);
    },
    bye: (p) => this.#drop(p, "bye"),
    hello: (p, { name }) => p.let && this.#renamed(p, name),
    take: (p, { part }) => {
      if (p.role === "cohost") return; // it has the whole desk
      const no = (/** @type {string} */ why) => this.#refuse(p, { t: "take" }, why);
      if (!this.picks) return no("role");
      const module = part && this.picks.give(part, p.id);
      if (part && !module) return no("taken");
      this.setRole(p.id, part ? "play" : "listen", module ? [module] : []);
      this.#tell("picked", { id: p.id, module });
    },
    listen: (p, { on }) => {
      p.wants = on;
      this.#serve();
    },
    request: (p, { title }) => {
      if (!this.takesRequests) return this.#refuse(p, { t: "request" }, "form"); // its page shows no key for it
      const said = plain(title, MOST_TITLE);
      const open = this.asked.filter((r) => !r.played);
      if (!said || open.length >= MOST_REQUESTS || open.filter((r) => r.from === p.id).length >= MOST_ASKED) return this.#refuse(p, { t: "request" }, said ? "many" : "form");
      // the same title again is a vote for it
      const same = open.find((r) => r.title.toLowerCase() === said.toLowerCase());
      if (same) same.votes.set(p.id, 1);
      else this.asked.push({ id: (this.count += 1), title: said, by: p.name, from: p.id, votes: new Map([[p.id, 1]]), played: false });
      if (this.asked.length > MOST_REQUESTS) this.asked.splice(this.asked.findIndex((r) => r.played), 1);
      this.#requests();
      this.#tell("change");
      this.#tell("request", { id: p.id, name: p.name, title: said });
    },
    vote: (p, { id, way }) => {
      const r = this.asked.find((x) => x.id === id && !x.played);
      if (!r || !this.takesRequests) return;
      if (way) r.votes.set(p.id, way);
      else r.votes.delete(p.id);
      this.#requests();
      this.#tell("change");
    },
    fetch: (p, { id, from }) => void this.#pour(p, id, from),
    halt: (p, { id }) => {
      if (p.pour?.id === id) p.pour = null;
    },
    speak: (p, m) => {
      p.speaks = m.on;
      if (!m.on) p.give = null;
      this.#tell("speaker", { id: p.id, m });
    },
    load: (p, m) => this.#tell("speaker", { id: p.id, m }),
    sync: (p, m) => this.#tell("speaker", { id: p.id, m }),
  };

  /** A guest gives its name: it waits, or it is back in its place. @param {Place} p @param {string} name */
  #hello(p, name) {
    if (!p.name && this.#full()) return this.#drop(p, "full");
    clearTimeout(p.timer);
    if (!p.let) p.name = this.#called(p, plain(name, MOST_NAME) || p.id); // the name the host let in stays, whatever its page says when it comes back
    // its new page, or its new link, counts its sets from the start, and asks for the mix again
    Object.assign(p, { state: p.let ? "in" : "waiting", since: now(), newest: new Newest(), wants: false, sound: "off" });
    this.#send(p, "welcome", { event: this.event, host: this.name });
    if (p.let) this.#welcome(p);
    else if (p.near) return void this.letIn(p.id);
    else this.#you(p);
    this.#tell("change");
  }

  /** A guest that is in calls itself something else. @param {Place} p @param {string} name */
  #renamed(p, name) {
    const was = p.name;
    p.name = this.#called(p, plain(name, MOST_NAME) || was);
    if (p.name === was) return;
    this.#tell("named", { id: p.id, was, name: p.name });
    this.#tell("change");
  }

  /** A guest's name on the host's lists: where somebody there has one that looks the same, also the host, it gets a number. @param {Place} p @param {string} name */
  #called(p, name) {
    const taken = new Set([this.name, ...[...this.places.values()].filter((x) => x !== p).map((x) => x.name)].map(looksOf));
    let called = name;
    for (let n = 2; taken.has(looksOf(called)); n += 1) called = `${[...name].slice(0, MOST_NAME - 4).join("")} ${n}`;
    return called;
  }

  /** Everything a guest that is in needs to know. @param {Place} p */
  #welcome(p) {
    this.#send(p, "place", { key: base64url(/** @type {Uint8Array} */ (p.back)), seconds: RETURN_MS / 1000 });
    this.#you(p);
    this.#desk(p);
    this.#parts(p);
    if (this.told) this.#send(p, "beat", this.told);
    this.#now(p);
    this.#requests(p);
    if (p.record) for (const r of this.recordings.values()) this.#offer(p, r);
    this.#serve();
  }

  // --- what the host says ----------------------------------------------------------------------------------

  /** @param {Place} p @param {string} t @param {Record<string, any>} has @param {boolean} [fast] */
  #send(p, t, has, fast = false) {
    return p.peer?.send(write(t, has), fast) ?? false;
  }

  /** @param {Place} p */
  #you(p) {
    this.#send(p, "you", { state: p.let ? "in" : "waiting", role: p.role, modules: [...p.modules].map(([id, until]) => ({ id, ...(until !== null && { until }) })), muted: p.muted, record: p.record, sound: p.sound });
  }

  /** @param {Place} p */
  #desk(p) {
    if (this.rig.modules.size) this.#send(p, "desk", { setup: toSaved(this.rig) });
  }

  /** A control of the desk moved: every guest that works its module hears it, but the one whose own hand it was. @param {string} module @param {string} control @param {any} value */
  #passOn(module, control, value) {
    for (const p of this.#in()) if (p.id !== this.hands.by && !mayWork(p, module, this.rig, now()) && !DEVICE_CONTROLS.has(control)) p.sets.put(module, control, value);
  }

  /** What plays, for one guest or all (decks.js). @param {Place | null} [one] @param {ReturnType<typeof playsNow>} [plays] */
  #now(one = null, plays = playsNow(this.rig, now())) {
    if (!one) this.plays = plays;
    for (const p of one ? [one] : this.#in()) this.#send(p, "now", plays);
  }

  /** Whether guests may ask for tracks: not where nobody sees what they ask for (the visitor mode: visitors.js, Usher). Their pages then show neither the list nor the key; what was asked before is there again once they may. @param {boolean} on */
  takeRequests(on) {
    if (on === this.takesRequests) return;
    this.takesRequests = on;
    this.#requests();
  }

  /** What guests may pick, for one of them, or for all where it changed. @param {Place} [one] */
  #parts(one) {
    if (!this.picks || !this.open) return;
    const list = this.picks.offers();
    const said = JSON.stringify(list);
    if (!one && said === this.offered) return;
    if (!one) this.offered = said;
    for (const p of one ? [one] : this.#in()) this.#send(p, "parts", { list });
  }

  /** The requests, for one guest or all. @param {Place} [one] */
  #requests(one) {
    if (!this.takesRequests) {
      for (const p of one ? [one] : this.#in()) this.#send(p, "requests", { list: [], off: true });
      return;
    }
    const list = this.requests;
    for (const p of one ? [one] : this.#in()) this.#send(p, "requests", { list: list.map((r) => ({ ...r, mine: this.asked.find((x) => x.id === r.id)?.votes.get(p.id) ?? 0 })) });
  }

  /** A request was played (it goes to the end of the list), or leaves it. @param {number} id @param {boolean} [gone] */
  settle(id, gone = false) {
    if (gone) this.asked = this.asked.filter((r) => r.id !== id);
    else for (const r of this.asked) if (r.id === id) r.played = true;
    this.#requests();
    this.#tell("change");
  }

  /** The host's round: places whose time is over, the beat, what plays where it changed (a deck that went elsewhere, a key that moves with a tempo, an instrument's new sound), the levels. */
  #round() {
    const at = now();
    for (const p of [...this.places.values()]) {
      if (p.state === "away" && !p.peer && at - p.since > RETURN_MS) this.#drop(p, "lost");
      const over = [...p.modules].filter(([, until]) => until !== null && at >= until);
      if (over.length) this.#rights(p.id, () => over.forEach(([id]) => p.modules.delete(id)));
    }
    const guests = this.#in();
    if (!guests.length) return;
    const beat = this.beat.read();
    if (beat) {
      const off = this.told && this.told.bpm === beat.bpm ? Math.abs(this.told.beat + ((beat.at - this.told.at) * beat.bpm) / 60000 - beat.beat) * (60000 / beat.bpm) : Infinity;
      const changed = off > (this.rig.sound ? BEAT_OFF_MS : 2 * BEAT_OFF_MS + 17); // without sound the page's frames move the beat
      if (changed || at - this.toldAt > BEAT_MS) {
        this.told = beat;
        this.toldAt = at;
        for (const p of guests) this.#send(p, "beat", beat, !changed);
      }
    }
    const plays = playsNow(this.rig, at);
    if (moved(this.plays, plays)) this.#now(null, plays);
    const lit = (/** @type {import("../rig.js").Module} */ m) => [m.lit.low, m.lit.mid, m.lit.high].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100);
    for (const p of guests) {
      const seen = [...this.rig.modules.values()].filter((m) => m.type === "master" || (playable(m.type) && !mayWork(p, m.id, this.rig, at)));
      this.#send(p, "light", { bands: Object.fromEntries(seen.map((m) => [m.id, lit(m)])) }, true);
    }
  }

  // --- the mix as sound, and recordings --------------------------------------------------------------------

  /** Sends the mix to those who asked for it, the first to ask first, as many as this device serves; to nobody while another tab's sound is open (tabs.js).
   * Whoever is away asks again once it is back. */
  #serve() {
    const held = tabRule(this.rig, "mix") !== "";
    const want = held ? [] : this.#in().filter((p) => p.wants);
    if (want.length) this.mix ??= this.makeMix();
    const served = this.mix ? want.slice(0, this.row.listeners) : [];
    for (const p of this.places.values()) {
      const sound = served.includes(p) ? "on" : !p.wants || p.state !== "in" ? "off" : held ? "held" : this.mix ? "full" : "none";
      if (sound === p.sound) continue;
      p.sound = /** @type {Place["sound"]} */ (sound);
      p.peer?.play(sound === "on" ? /** @type {any} */ (this.mix).track : null);
      if (p.state === "in") this.#you(p);
    }
    if (!served.length && this.mix) {
      this.mix.stop();
      this.mix = null;
    }
  }

  /** The sound started, or came back, after guests had asked for the mix; or whether it may be sent has changed. */
  soundOn() {
    this.#serve();
    this.#tell("change");
  }

  /**
   * Offers a finished recording to the guests with the right to record; they fetch it when they want it. `read` gives its bytes
   * from one place to another (a file's slice: never the whole of it in memory). Returns its id.
   * @param {{ name: string, type: string, bytes: number, read: (from: number, to: number) => Promise<Uint8Array> | Uint8Array }} file
   */
  share(file) {
    const r = { id: (this.count += 1), ...file, name: plain(file.name, 200) };
    this.recordings.set(r.id, r);
    for (const p of this.#in()) if (p.record) this.#offer(p, r);
    return r.id;
  }

  /** @param {Place} p @param {{ id: number, name: string, type: string, bytes: number }} r */
  #offer(p, { id, name, type, bytes }) {
    this.#send(p, "recording", { id, name, type, bytes, piece: PIECE });
  }

  /** Sends a recording's pieces from number `from`, one recording at a time, as fast as the link takes them; one that cannot be read any more (its take was deleted) is gone. @param {Place} p @param {number} id @param {number} from */
  async #pour(p, id, from) {
    const r = this.recordings.get(id);
    if (!r) return this.#refuse(p, { t: "fetch" }, "gone");
    const mine = (p.pour = { id });
    const whole = await this.#pieces(p, r, from, () => p.pour === mine && p.record);
    if (p.pour === mine) p.pour = null;
    if (whole) return;
    this.recordings.delete(id);
    this.#refuse(p, { t: "fetch" }, "gone");
  }

  /** @param {Place} p @param {{ id: number, bytes: number, read: (from: number, to: number) => Promise<Uint8Array> | Uint8Array }} source @param {number} from @param {() => boolean} still Whether they are still wanted. @returns {Promise<boolean>} False where the source could not be read. */
  async #pieces(p, { id, bytes: all, read: take }, from, still) {
    const peer = p.peer;
    for (let i = from; i * PIECE < all; i += 1) {
      const bytes = await (async () => take(i * PIECE, Math.min(all, (i + 1) * PIECE)))().catch(() => null);
      if (!bytes) return false;
      if (!(await peer?.room()) || !still()) return true;
      if (!peer?.send(pieceOf(id, i, bytes))) return true;
    }
    return true;
  }

  // --- for a part of the event with messages of its own (every phone a speaker, src/event/speakers.js) ----------

  /** Says something to a guest that is in. @param {string} id @param {string} t @param {Record<string, any>} has */
  say(id, t, has) {
    const p = this.#place(id);
    return p?.state === "in" && this.#send(p, t, has);
  }

  /** Sends a speaker the pieces of a sound from number `from`; what was on its way to it before stops. @param {string} id @param {{ id: number, bytes: number, read: (from: number, to: number) => Uint8Array }} source @param {number} from */
  async pour(id, source, from) {
    const p = this.#place(id);
    if (p?.state !== "in" || !p.speaks) return;
    const mine = (p.give = { id: source.id });
    await this.#pieces(p, source, from, () => p.give === mine);
    if (p.give === mine) p.give = null;
  }

  /** A guest takes no part as a speaker any more (too many do already): it is told why. @param {string} id @param {string} why */
  hush(id, why) {
    const p = this.#place(id);
    if (!p?.speaks) return;
    Object.assign(p, { speaks: false, give: null });
    this.#refuse(p, { t: "speak" }, why);
  }

  /** A number for something this host offers (a recording, a request, a sound): each is given once. */
  number() {
    return (this.count += 1);
  }
}
