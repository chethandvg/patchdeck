// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A guest of an event: one device linked to its host. It sends what a hand does and shows what the host says; it makes no
// sound of the desk's and decides nothing.
//   state   "" (not asked yet, or with why "elsewhere": another tab has its place, rest()), "finding" (asking under the invite, by relay or QR codes), "linking" (the host answered),
//           "waiting" (until the host lets it in), "in", "back" (its link went: it asks for its place again by itself) and
//           "ended"; `why` says what is in the way now, or why it ended (index.js, WHY_WORDS): while it is finding it goes on
//           trying, also with "offline" or "nohost" said
// Events (CustomEvent): "change" (state, why, what it may do, the desk's list of requests, what plays, a recording offered:
// read them again), "desk" (the whole desk came: `setup`), "set" ({ module, control, value }: the host's desk moved), "beat"
// (the desk's beat was told anew), "light" ({ bands }), "refused" ({ type, why, module, control }), "sound" (`stream`: the mix),
// "speaker" (what the host says to the devices that play together, and the pieces of their sound: src/event/speakers.js).
// The clock is asked in bursts for as long as the link stands (clock.js): beat() and hitBeat() are told from it.

import { keepGuest, keptGuest, peerConnection } from "../device.js";
import { base64url, bytesOf } from "../share.js";
import { FarBeat, FarClock, snapBeat } from "./clock.js";
import { Codes, codesOf, inviteOf, linkOf, seal, sealKey, tagsOf, unseal } from "./invite.js";
import { MOST_NAME, MOST_TITLE, MOST_TRIP, plain, read, readPiece, write } from "./message.js";
import { RELAYS, Relays, newKey, publicOf, unhex } from "./nostr.js";
import { Peer, STUN } from "./peer.js";
import { Newest, Sets } from "./sets.js";

/** An ask goes out again this often while nobody answers (ms): a relay keeps none, so the host hears only those sent while it listens. */
const REPEAT_MS = 4000;
/** After RENEW_MS it goes out only this often (ms): the relays are others'. */
const SELDOM_MS = 15000;
/** After this long with no answer the page says that nobody answers; the asking goes on (ms). */
const NOBODY_MS = 12000;
/** An ask's addresses grow old: a new one is made after this long, unless its QR codes were shown (ms). */
const RENEW_MS = 60000;
/** An answered link that does not open in this time has no way through (ms). */
const LINK_MS = 25000;
/** A hit is asked for a beat this much later than the way to the host takes (ms): the host's own handling. */
const HANDLING_MS = 10;
/** The tab keeps when the host was heard last, at most this often (ms). */
const KEEP_MS = 5000;

const now = () => performance.now();

export class Guest extends EventTarget {
  /**
   * @param {{ link?: string, name?: string, back?: string, row: import("../device.js").Settings, relays?: readonly string[], Socket?: any, connect?: () => any, packs?: boolean, store?: Storage | null, linkMs?: number }} o
   *   `link`: the invite; `back`: instead of it, what an earlier page of this tab kept (Guest.kept()); `row`: this device's
   *   settings; `packs`: this browser packs and unpacks (capabilities().compress and .decompress). `relays`, `Socket`,
   *   `connect`, `store`, `linkMs`: other ones than the app's, for the tests.
   */
  constructor({ link = "", name = "", back = "", row, relays = RELAYS, Socket, connect = () => peerConnection(STUN), packs = false, store, linkMs = LINK_MS }) {
    super();
    const kept = back ? JSON.parse(back) : null;
    this.link = kept?.link ?? link;
    this.invite = inviteOf(this.link);
    this.name = plain(kept?.name ?? name, MOST_NAME);
    this.key = kept ? /** @type {Uint8Array} */ (bytesOf(kept.key)) : newKey();
    /** @type {Uint8Array | null} the secret it comes back by, once it was let in */
    this.place = kept?.place ? bytesOf(kept.place) : null;
    this.row = row;
    this.connect = connect;
    this.packs = packs;
    this.store = store;
    this.linkMs = linkMs;
    this.relayUrls = relays;
    this.Socket = Socket;
    this.state = "";
    this.why = this.invite ? "" : "invite";
    this.event = "";
    this.host = "";
    /** What the host says this guest may do: { role, modules: [{ id, until? }], muted, record, sound }. */
    this.you = { role: "listen", modules: /** @type {{ id: string, until?: number }[]} */ ([]), muted: false, record: false, sound: "off" };
    /** @type {any} the host's desk as a saved one (free.js, fromSaved) */
    this.setup = null;
    /** @type {import("./decks.js").DeckSaid[]} what the host says of its decks and loopers (decks.js) */
    this.decks = [];
    /** @type {import("./decks.js").LoopSaid[]} */
    this.loops = [];
    /** @type {{ deck: string, key?: any } | null} the host's deck that leads, and the key it sounds in (scales.js, leadKey) */
    this.lead = null;
    /** @type {{ module: string, sound: string, keys: [number, number], ring: boolean, release: number, lasts?: number }[]} what each instrument of the host plays now */
    this.instruments = [];
    /** @type {{ part: string, free: boolean, by: string }[]} what it may pick, and who plays what; empty where the host hands things out itself */
    this.parts = [];
    /** @type {{ id: number, title: string, by: string, votes: number, mine: number, played: boolean }[]} */
    this.requests = [];
    /** Whether the host takes requests. */
    this.takesRequests = true;
    /** @type {{ id: number, name: string, type: string, bytes: number, piece: number }[]} */
    this.recordings = [];
    /** @type {MediaStream | null} */
    this.stream = null;
    /** @type {Record<string, any> | null} what the host says to the devices that play together, kept for a part of the page that is made later (src/event/speakers.js): whether they may, and the sound; and where it plays */
    this.speakers = null;
    /** @type {Record<string, any> | null} */
    this.play = null;
    this.wants = false;
    this.seconds = Number(kept?.seconds) || 0;
    /** When it asked last (ms, the clock of the day, always growing): the host takes no older ask. */
    this.askedAt = Number(kept?.heard) || 0;
    /** When the host was heard last, by the clock of the day (ms): it goes on while the device sleeps, and holds in a page that is loaded again. Its place there is kept for `seconds` from then on. */
    this.heardAt = Number(kept?.heard) || Date.now();
    /** @type {Record<string, any> | null} what the tab keeps to come back by */
    this.back = kept?.place ? kept : null;
    this.keptAt = 0;
    this.clock = new FarClock(now);
    this.line = new FarBeat();
    this.newest = new Newest();
    this.sets = new Sets((set, fast) => this.#send("set", set, fast));
    /** @type {{ n: string, peer: Peer, key: CryptoKey, at: number, bytes: Uint8Array, tags: { ask: string, answer: string }, shown: boolean, answered: boolean } | null} */
    this.ask = null;
    /** @type {Peer | null} the link that stands */
    this.peer = null;
    /** @type {Relays | null} */
    this.relays = null;
    this.codes = new Codes();
    /** @type {{ id: number, next: number, last: number, write: (bytes: Uint8Array, at: number) => unknown, done: (whole: boolean) => void, busy: Promise<unknown> } | null} */
    this.taking = null;
    /** @type {any} */
    this.timer = 0;
    /** @type {any} */
    this.probes = 0;
    this.turn = 0;
  }

  /** What an earlier page of this tab kept to come back by, for `back`; "" for nothing. @param {Storage | null} [store] */
  static kept(store) {
    try {
      const json = keptGuest(store);
      const kept = JSON.parse(json || "null");
      return inviteOf(String(kept?.link)) && bytesOf(String(kept?.key))?.length === 32 && (kept.place === "" || bytesOf(String(kept?.place))?.length === 16) ? json : "";
    } catch {
      return "";
    }
  }

  /** @param {string} type @param {any} [detail] */
  #tell(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /** @param {string} state @param {string} [why] */
  #to(state, why = "") {
    if (this.state === state && this.why === why) return;
    Object.assign(this, { state, why });
    this.#tell("change");
  }

  // --- finding the host ----------------------------------------------------------------------------------

  /** Asks to join (or, with `back`, for its place): goes on until the host answers, or leave(). */
  async join() {
    if (!this.invite || this.state === "ended") return;
    if (this.#gone()) return this.#end("lost");
    this.#to(this.place ? "back" : "finding");
    this.relays ??= new Relays({ key: this.key, urls: this.relayUrls, ...(this.Socket && { Socket: this.Socket }), heard: ({ content }) => this.#answered(Uint8Array.from(atob(content), (c) => c.charCodeAt(0))).catch(() => {}) });
    await this.#seek((this.turn += 1), now());
  }

  /** Whether the host has given its place up: it keeps one only so long, and then answers under the invite alone. */
  #gone() {
    return !!this.place && this.seconds > 0 && Date.now() - this.heardAt > this.seconds * 1000;
  }

  /** One round of asking, then the next. @param {number} turn @param {number} since */
  async #seek(turn, since) {
    if (turn !== this.turn) return;
    clearTimeout(this.timer);
    if (this.#gone()) return this.#end("lost");
    if (this.ask && !this.ask.shown && now() - this.ask.at > RENEW_MS) this.#forget();
    try {
      this.ask ??= await this.#make();
    } catch {
      return this.#end("noway"); // no link can be made in this browser
    }
    if (turn !== this.turn || !this.ask) return;
    if (!this.ask.answered) {
      this.relays?.listen([this.ask.tags.answer], /** @type {any} */ (this.invite).host);
      await this.relays?.say(this.ask.tags.ask, btoa(String.fromCharCode(...this.ask.bytes)));
    }
    if (turn !== this.turn) return;
    const { open = 0, of = 0, no = [] } = this.relays?.state ?? {};
    const why = !open && now() - since > NOBODY_MS / 3 ? "offline" : of && no.length === of ? (no.every((w) => w === "invalid") ? "clock" : "refused") : now() - since > NOBODY_MS ? "nohost" : "";
    if (this.state !== "linking") this.#to(this.state, why);
    this.timer = setTimeout(() => this.#seek(turn, since), !open ? REPEAT_MS / 4 : now() - since > RENEW_MS ? SELDOM_MS : REPEAT_MS);
  }

  /** A new link's offer, sealed for the host. */
  async #make() {
    const { secret, host } = /** @type {import("./invite.js").Invite} */ (this.invite);
    const under = this.place ?? secret;
    const n = base64url(crypto.getRandomValues(new Uint8Array(9)));
    /** @type {Peer} */
    const peer = new Peer(this.connect(), {
      bits: this.row.mixBits,
      heard: (data) => peer === this.peer && this.#heard(data),
      state: (state) => (state === "open" ? this.#open(peer) : this.#lost(peer)),
      sound: (stream) => {
        this.stream = stream;
        this.#tell("sound");
      },
    });
    const [sdp, key, tags] = await Promise.all([peer.offer(), sealKey(under, this.key, host), tagsOf(under)]);
    this.askedAt = Math.max(Date.now(), this.askedAt + 1);
    return { n, peer, key, tags, at: now(), bytes: await seal(key, "ask", { n, at: this.askedAt, sdp, z: this.packs }, this.packs), shown: false, answered: false };
  }

  #forget() {
    if (this.ask && this.ask.peer !== this.peer) this.ask.peer.close();
    this.ask = null;
  }

  /** The host's sealed answer. @param {Uint8Array} bytes @returns {Promise<boolean>} */
  async #answered(bytes) {
    const ask = this.ask;
    if (!ask || ask.answered) return false;
    const answer = await unseal(ask.key, "answer", bytes);
    if (answer?.n !== ask.n || ask.answered || this.ask !== ask) return false;
    ask.answered = true;
    if (typeof answer.sdp !== "string") {
      this.#end(answer.why === "full" ? "full" : "closed");
      return true;
    }
    this.turn += 1;
    clearTimeout(this.timer);
    if (this.state !== "back") this.#to("linking");
    this.timer = setTimeout(() => this.#noWay(ask.peer), this.linkMs);
    await ask.peer.accept(answer.sdp).catch(() => this.#noWay(ask.peer));
    return true;
  }

  /** The two devices know of each other and no way leads from one to the other. @param {Peer} peer */
  #noWay(peer) {
    if (this.ask?.peer !== peer || this.peer) return;
    this.#forget();
    if (this.place) void this.join(); // its network may still be coming back
    else this.#end("noroute");
  }

  /**
   * With no internet: the texts of the QR codes to show the host, in turn (one or more). They stay the same until the host
   * answered. The host's screen then shows its answer's codes: takeCode.
   */
  async showCodes() {
    if (!this.invite || this.state === "ended") return [];
    if (!this.state) this.#to(this.place ? "back" : "finding");
    this.ask ??= await this.#make();
    this.ask.shown = true;
    const whole = new Uint8Array(32 + this.ask.bytes.length);
    whole.set(unhex(this.pub));
    whole.set(this.ask.bytes, 32);
    return codesOf(whole);
  }

  /** A code of the host's answer, as the camera reads it: { have, of } while codes are missing, { done: true } once the host is found, { why: "code" } for another code. @param {string} text */
  async takeCode(text) {
    const bytes = await this.codes.take(text);
    if (!bytes) return this.codes.of ? { have: this.codes.have, of: this.codes.of } : { why: "code" };
    this.codes = new Codes();
    return (await this.#answered(bytes)) ? { done: true } : { why: "code" };
  }

  // --- the link ------------------------------------------------------------------------------------------

  /** @param {Peer} peer */
  #open(peer) {
    if (this.ask?.peer !== peer) return peer.close();
    this.turn += 1;
    clearTimeout(this.timer);
    this.peer = peer;
    this.ask = null;
    this.relays?.close(); // relays are asked only while somebody joins
    this.relays = null;
    this.newest = new Newest();
    this.#send("hello", { name: this.name || "?" });
    this.#probe();
  }

  /** @param {Peer} peer */
  #lost(peer) {
    if (peer !== this.peer) return this.#noWay(peer);
    this.#unlink();
    if (!this.place) this.#to("finding"); // it was still waiting: it asks again under the invite
    void this.join();
  }

  #unlink() {
    clearTimeout(this.probes);
    this.sets.stop();
    this.peer?.close();
    this.peer = null;
    if (this.stream) {
      this.stream = null;
      this.#tell("sound");
    }
    this.#untake();
  }

  /** The recording on its way comes no further. Its id, 0 for none. */
  #untake() {
    const { taking } = this;
    this.taking = null;
    taking?.done(false);
    return taking?.id ?? 0;
  }

  /** @param {string} why */
  #end(why) {
    this.turn += 1;
    clearTimeout(this.timer);
    this.#forget();
    this.#unlink();
    this.relays?.close();
    this.relays = null;
    keepGuest("", this.store);
    this.#to("ended", why);
  }

  /** Whether it read the code on the host's screen: it is in the same room. */
  get near() {
    return !!this.invite?.near;
  }

  /** This device's key for the event, public half. */
  get pub() {
    return publicOf(this.key);
  }

  /** Another tab of this browser has this place now: this one lets go of its link and asks for nothing more, and still knows its way back. join() takes it up again. */
  rest() {
    if (this.state === "ended") return;
    this.turn += 1;
    clearTimeout(this.timer);
    this.wants = false;
    this.#forget();
    this.#unlink();
    this.relays?.close();
    this.relays = null;
    this.#to("", "elsewhere");
  }

  /** Leaves the event, for good. */
  leave() {
    if (this.state === "ended") return;
    const peer = this.peer;
    this.#send("bye", {});
    this.peer = null; // its last word goes out before the link closes
    peer?.end();
    this.#end("bye");
  }

  /** Keeps the way back in this tab, with when the host was heard last. */
  #keep() {
    this.keptAt = this.heardAt;
    keepGuest(JSON.stringify({ ...this.back, heard: this.heardAt }), this.store);
  }

  /** @param {string} t @param {Record<string, any>} has @param {boolean} [fast] */
  #send(t, has, fast = false) {
    return this.peer?.send(write(t, has), fast) ?? false;
  }

  #probe() {
    const { n, at, next } = this.clock.probe();
    this.#send("probe", { n, at, ...(this.clock.ready && { trip: Math.min(MOST_TRIP, Math.round(this.clock.trip * 10) / 10) }) }, true);
    this.probes = setTimeout(() => this.#probe(), next);
  }

  /** @param {string | ArrayBuffer} data */
  #heard(data) {
    this.heardAt = Date.now();
    if (this.back && this.heardAt - this.keptAt > KEEP_MS) this.#keep();
    if (typeof data !== "string") return this.#piece(data);
    const { m } = read(data, "host");
    if (m) this.#takes[m.t]?.(m);
  }

  /** What each type the host sends does here. @type {Record<string, (m: any) => void>} */
  #takes = {
    echo: (m) => void this.clock.echo(m),
    welcome: ({ event, host }) => Object.assign(this, { event: plain(event, 80), host: plain(host, MOST_NAME) }),
    you: ({ state, role, modules, muted, record, sound }) => {
      this.you = { role, modules, muted, record, sound };
      if (!record) {
        this.recordings = [];
        this.#untake(); // the host just stops sending
      }
      if (state === "in" && this.state !== "in" && this.wants) this.#send("listen", { on: true });
      Object.assign(this, { state, why: "" });
      this.#tell("change");
    },
    place: ({ key, seconds }) => {
      this.place = bytesOf(key);
      this.seconds = seconds;
      this.back = { link: linkOf(this.link, /** @type {import("./invite.js").Invite} */ (this.invite)), name: this.name, key: base64url(this.key), place: key, seconds };
      this.#keep();
    },
    desk: ({ setup }) => {
      this.setup = setup;
      this.#tell("desk");
    },
    set: (m) => {
      if (this.newest.take(m)) this.#tell("set", { module: m.module, control: m.control, value: m.value });
    },
    parts: ({ list }) => {
      this.parts = list;
      this.#tell("change");
    },
    beat: (m) => {
      this.line.take(m);
      this.#tell("beat");
    },
    now: ({ decks, loops = [], lead = null, instruments }) => {
      Object.assign(this, { decks, loops, lead, instruments });
      this.#tell("change");
    },
    light: ({ bands }) => this.#tell("light", { bands }),
    requests: ({ list, off = false }) => {
      Object.assign(this, { requests: list, takesRequests: !off });
      this.#tell("change");
    },
    refused: ({ type, why, module, control }) => {
      const id = type === "fetch" ? this.#untake() : 0; // the recording it waits for does not come
      if (id) {
        if (why === "gone") this.recordings = this.recordings.filter((r) => r.id !== id);
        this.#tell("change");
      }
      this.#tell("refused", { type, why, module, control });
    },
    recording: ({ id, name, type, bytes, piece }) => {
      this.recordings = [...this.recordings.filter((r) => r.id !== id), { id, name: plain(name, 200), type, bytes, piece }];
      this.#tell("change");
    },
    bye: ({ why }) => this.#end(why ?? "closed"),
    speakers: (m) => {
      Object.assign(this, { speakers: m, play: null }); // where another sound plays is told anew
      this.#tell("speaker", m);
    },
    play: (m) => {
      this.play = m;
      this.#tell("speaker", m);
    },
    sweep: (m) => this.#tell("speaker", m),
    offset: (m) => this.#tell("speaker", m),
  };

  // --- what a hand does ------------------------------------------------------------------------------------

  /** Moves a control of a module, or its switch ("on"). @param {string} module @param {string} control @param {any} value */
  set(module, control, value) {
    this.sets.put(module, control, value);
  }

  /**
   * An act on a module (roles.js, PLAYABLE: a pad's "press" and "lift", a deck's "play"), at once, or with `snap` (beats) for
   * the next beat of that grid the host can still sound it on. Returns that beat, or null. `velocity`: how hard a key was struck, 1 the usual.
   * @param {string} module @param {string} act @param {any} [value] @param {number} [snap] @param {number} [velocity]
   */
  act(module, act, value = true, snap = 0, velocity = 1) {
    const beat = snap > 0 ? this.hitBeat(snap) : null;
    this.sets.now({ module, control: act, value, ...(beat !== null && { beat }), ...(velocity !== 1 && { velocity }) });
    return beat;
  }

  /** Picks the part it plays; "": none, it only listens. @param {string} part */
  take(part) {
    return this.#send("take", { part });
  }

  /** Calls itself something else, also for the next time this tab comes back. @param {string} name */
  rename(name) {
    this.name = plain(name, MOST_NAME) || this.name;
    if (this.back) {
      this.back.name = this.name;
      this.#keep();
    }
    return this.#send("hello", { name: this.name });
  }

  /** Asks for a track. @param {string} title */
  request(title) {
    const said = plain(title, MOST_TITLE);
    return !!said && this.#send("request", { title: said });
  }

  /** Votes for a request (1), against it (-1), or takes the vote back (0). @param {number} id @param {-1 | 0 | 1} way */
  vote(id, way) {
    return this.#send("vote", { id, way });
  }

  /** Asks for the mix as sound, or no more; `you.sound` says whether it comes, `stream` has it. @param {boolean} on */
  listen(on) {
    this.wants = on;
    return this.#send("listen", { on });
  }

  /** For a part of the event with messages of its own (src/event/speakers.js). @param {string} t @param {Record<string, any>} has */
  say(t, has) {
    return this.#send(t, has);
  }

  // --- the host's clock and beat -----------------------------------------------------------------------------

  /** The host's time now, in ms of its own clock. */
  hostNow() {
    return this.clock.far();
  }

  /** The way to the host and back, and the most the host's clock can be told wrong by (ms); null before the first answer. */
  get delay() {
    return this.clock.ready ? { trip: this.clock.trip, error: this.clock.error() } : null;
  }

  /** The desk's beat at this device's time `at` (page time, ms), as the engine makes it; `heard`: as it leaves the host's speaker. Null before the clock and the beat are known. @param {number} [at] @param {{ heard?: boolean }} [o] */
  beat(at = now(), { heard = false } = {}) {
    const { said } = this.line;
    return said && this.clock.ready ? this.line.beatAt(this.clock.far(at) - (heard ? said.late : 0)) : null;
  }

  /** This device's time (page time, ms) at which the desk's beat `beat` comes. @param {number} beat */
  timeOf(beat) {
    return this.clock.near(this.line.timeOf(beat));
  }

  /** The first beat of a grid (beats) that a hit made now can still sound on at the host; null before the clock and the beat are known. @param {number} snap */
  hitBeat(snap) {
    const beat = this.beat(now() + this.clock.trip / 2 + HANDLING_MS);
    return beat === null ? null : snapBeat(beat, snap);
  }

  // --- the host's recording ----------------------------------------------------------------------------------

  /**
   * Fetches a recording the host offered, from byte `at` (a multiple of its `piece`: where an earlier try stopped). Each piece goes
   * to `write(bytes, at)`, one after the other. Resolves with true once all of it came, false when it stopped.
   * @param {number} id @param {(bytes: Uint8Array, at: number) => unknown} write @param {number} [at]
   * @returns {Promise<boolean>}
   */
  fetch(id, write, at = 0) {
    const r = this.recordings.find((x) => x.id === id);
    if (!r || this.taking) return Promise.resolve(false);
    if (at >= r.bytes) return Promise.resolve(true);
    const next = Math.floor(at / r.piece);
    return new Promise((done) => {
      this.taking = { id, next, last: Math.ceil(r.bytes / r.piece), write, done, busy: Promise.resolve() };
      if (!this.#send("fetch", { id, from: next })) this.stopFetch();
    });
  }

  /** Stops a fetch. */
  stopFetch() {
    const taking = this.taking;
    if (!taking) return;
    this.taking = null;
    this.#send("halt", { id: taking.id });
    taking.done(false);
  }

  /** @param {ArrayBuffer} data */
  #piece(data) {
    const p = readPiece(data);
    const taking = this.taking;
    const r = p && this.recordings.find((x) => x.id === p.id);
    if (p && !r) return this.#tell("speaker", { t: "piece", ...p }); // no recording's: a sound for this device as a speaker
    if (!p || !r || !taking || taking.id !== p.id || p.index !== taking.next || p.bytes.length !== Math.min(r.piece, r.bytes - p.index * r.piece)) return;
    taking.next += 1;
    taking.busy = taking.busy.then(() => taking.write(p.bytes, p.index * r.piece)).catch(() => this.taking === taking && this.stopFetch());
    if (taking.next < taking.last) return;
    this.taking = null;
    void taking.busy.then(() => taking.done(true));
  }
}
