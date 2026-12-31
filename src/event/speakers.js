// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every phone in the room a speaker (0.9, experimental): the host's side and a guest's, with no screen (speaker-host.js and
// speaker-guest.js are the screens, and tests/unit/speaker.test.mjs runs both sides in Node).
//   The host picks finished sound: a track of the Library or of a deck, or a take. It is packed once (pack.js), held in memory, and sent ahead to
//   the guests who take part; the host's own device plays the very same bytes. Play, Pause and a jump are one word, { on, at, from }
//   (voice.js), for a moment far enough ahead that it reaches every device first.
//   A guest takes part by its own tap alone, at its own level, and stops when it likes. Nothing it sends plays, pauses or picks
//   anything: link/message.js knows no such message from a guest.
//   The check: every device plays a short sweep in turn. The host's microphone, opened by the press and closed right after, hears them
//   all; how much later than the host's own each one came is offered to that device as a change of its output offset. The host's own
//   output is what they are compared with, so once it was heard it counts as checked.
//   What a guest says of its own delays moves the host's words by MOST_LATE_MS at most.
// A live input is never sent: only what `finished` (main.js) lists can be picked, and it lists files.
// Events of both: "change" (read their fields again).

import { MIB } from "../room.js";
import { base64url } from "../share.js";
import { deckShare, setOffset } from "../device.js";
import { LATE, plain } from "../link/message.js";
import { tabRule } from "../tabs.js";
import { packer } from "./pack.js";
import { seekSweep, sweepAt } from "./sweep.js";

/** A word is for this long after it is said, beyond the latest output of the room (ms): the way to the devices and into their engines. */
export const LEAD_MS = 400;
/** The room waits so long at most for a device whose output or way is late (ms): one that is later still joins late by itself. */
export const MOST_LATE_MS = 1500;
/** Between two devices' sweeps, and how long before and after its moment one is looked for (ms): Bluetooth adds up to about 400 ms. */
export const SLOT_MS = 1500;
const LOOK = Object.freeze({ before: 300, after: 1000 });
/** Packing stops this often for the page to draw (ms). */
const SLICE_MS = 8;
/** The most characters of a sound's name on its way (link/message.js, speakers). */
const MOST_SAID = 200;
/** A guest tells the host how it stands this often (ms). */
const SYNC_MS = 1000;
/** A device whose link went plays on by the clock it has for this long (ms), and then falls silent: nothing the host says reaches it. */
export const ALONE_MS = 3000;
/** A device says that its check tone comes until this long after it began (ms). */
const TONE_MS = 1000;

/** What a device says that is near by its browser's word alone: no reason to be silent, but its person and the host are told. */
export const UNCHECKED = "unchecked";
/** What keeps a device from the others, in one word, the gravest first (speaker-words.js); "" for nothing. @param {Voice} voice */
const standsBy = (voice) => (voice.state === "stopped" ? "stopped" : voice.own.why || (voice.gain > 0 ? "" : "down") || (voice.own.checked ? "" : UNCHECKED));

const now = () => performance.now();
const pause = (/** @type {number} */ ms = 0) => new Promise((go) => setTimeout(go, ms));
/** The fingerprint of the packed sound: a device plays it only when it has these very bytes. @param {Uint8Array} bytes */
const sumOf = async (bytes) => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", /** @type {Uint8Array<ArrayBuffer>} */ (bytes))));

/** @typedef {import("./voice.js").Voice} Voice */
/** @typedef {import("./voice.js").Word} Word */
/** @typedef {import("./pack.js").Head & { id: number, name: string, bytes: number, sum: string }} Offer */
/** @typedef {{ id: string, name: string, have: number, sounding: boolean, late: number, error: number | null, why: string, trip: number }} Speaker One device, as the host's list shows it ("" is the host's own). */
/** @typedef {{ id: string, name: string, late: number | null }} Heard What the check found: how much later than the host's own the device came (ms), null for one that was not heard. */

/** @typedef {{ stop: () => Promise<{ x: Float32Array, rate: number, first: number }> }} Ear The host's microphone while it hears a check (voice.js, openEar). */

/** Whether a sound is longer than a deck of this device holds, by its minutes and by the samples of the engine it would play in. @param {{ frames: number, rate: number, channels: number }} sound @param {import("../device.js").Settings} row @param {Voice | null} voice */
const tooLong = (sound, row, voice) => sound.frames / sound.rate > row.trackMinutes * 60 || (!!voice && deckShare(sound, row, voice.ctx.sampleRate) > 1);

/** The word for a sound at rest at its start. @returns {Word} */
const REST = () => ({ on: false, at: now(), from: 0 });

export class HostSpeakers extends EventTarget {
  /** @type {Voice | null} the host's own */
  voice = null;
  /** Whether guests may take part. */
  open = false;
  /** @type {(Offer & { packed: Uint8Array }) | null} */
  sound = null;
  /** How much of the sound picked last is packed, 0 to 1; null while none is being packed. @type {number | null} */
  packing = null;
  /** @type {Word} */
  word = REST();
  /** @type {Map<string, Speaker>} the guests that take part */
  guests = new Map();
  /** @type {Map<string, string>} those that took part as their link went, by name: each may play on for a moment (ALONE_MS) */
  #astray = new Map();
  /** Whether the check is under way, and what the last one found. */
  checking = false;
  /** @type {Heard[] | null} */
  found = null;
  #turn = 0;
  /** @type {any} */
  #timer = 0;
  /** @type {AbortController | null} ends the check that is under way, and closes its microphone */
  #check = null;
  #off = new AbortController();

  /**
   * @param {{ host: import("../link/host.js").Host, row: import("../device.js").Settings, name: string }} o `name`: what the list calls the host's own device.
   */
  constructor({ host, row, name }) {
    super();
    this.host = host;
    this.row = row;
    this.name = name;
    host.speakers = this; // the rule of a tab input asks whether it is open (tabs.js)
    host.addEventListener("speaker", (e) => this.#heard(/** @type {CustomEvent} */ (e).detail), { signal: this.#off.signal });
    host.addEventListener("change", () => this.#gone(), { signal: this.#off.signal });
  }

  #tell() {
    this.dispatchEvent(new CustomEvent("change"));
  }

  /** Why it may not open now, "" when it may: another tab's sound is open on the desk. */
  get held() {
    return tabRule(this.host.rig, "speakers");
  }

  /** Opens it to the guests, with the host's own device as the first speaker. @param {Voice} voice */
  start(voice) {
    if (this.open || this.held) return;
    this.voice = voice;
    this.open = true;
    voice.share = (gain, on) => this.host.rig.beside("speaker", gain, on); // the desk sounds here too
    voice.addEventListener("change", () => {
      if (voice.state === "stopped") this.stopCheck(); // nothing is played or heard any more
      this.#tell();
    }, { signal: this.#off.signal });
    this.#timer = setInterval(() => this.#round(), 500);
    this.#offer();
    this.#tell();
  }

  /** Closes it: every device falls silent and lets go of the sound. */
  end() {
    this.#turn += 1;
    this.stopCheck();
    this.open = false;
    clearInterval(this.#timer);
    this.#offer();
    for (const id of this.guests.keys()) this.host.hush(id, "gone");
    this.guests.clear();
    this.#astray.clear();
    this.voice?.end();
    this.host.rig.beside("speaker", 0, false);
    Object.assign(this, { voice: null, sound: null, packing: null, word: REST(), found: null });
    this.#tell();
  }

  /** The event is over: nothing of it is listened to any more. */
  close() {
    if (this.open) this.end();
    this.#off.abort();
  }

  /** What a guest is told of the room. @param {string} id */
  #sayTo(id) {
    const { sound, open } = this;
    if (!sound) return this.host.say(id, "speakers", { open });
    const { packed: _bytes, ...offer } = sound;
    this.host.say(id, "speakers", { open, sound: offer });
    this.#sayWord(id);
  }
  /** @param {string} id */
  #sayWord(id) {
    if (this.sound) this.host.say(id, "play", { id: this.sound.id, ...this.word });
  }
  #offer() {
    for (const g of this.host.guests) if (g.state === "in") this.#sayTo(g.id);
  }

  /** Guests came in, or went. */
  #known = new Set();
  #gone() {
    const here = new Set(this.host.guests.filter((g) => g.state === "in").map((g) => g.id));
    for (const id of here) if (!this.#known.has(id) && this.open) this.#sayTo(id);
    this.#known = here;
    let changed = false;
    for (const [id, { name }] of this.guests) {
      if (here.has(id)) continue;
      this.#astray.set(id, name);
      changed = this.guests.delete(id);
    }
    if (changed) this.#tell();
  }

  /** What a guest said as a speaker (host.js let it through). @param {{ id: string, m: Record<string, any> }} said */
  #heard({ id, m }) {
    const guest = this.host.guests.find((g) => g.id === id);
    if (m.t === "speak") {
      if (!m.on) this.guests.delete(id);
      else if (!this.open || (this.guests.size >= this.row.speakers && !this.guests.has(id))) return this.host.hush(id, this.open ? "full" : "gone");
      else {
        this.#astray.delete(id);
        this.guests.set(id, { id, name: guest?.name ?? "", have: 0, sounding: false, late: 0, error: null, why: "", trip: guest?.trip ?? 0 });
        this.#sayTo(id);
      }
      return this.#tell();
    }
    const one = this.guests.get(id);
    if (!one || m.id !== this.sound?.id) return; // of a sound that was picked before
    if (m.t === "load") void this.host.pour(id, { id: m.id, bytes: this.sound.bytes, read: (a, b) => /** @type {Uint8Array} */ (this.sound?.packed ?? new Uint8Array()).subarray(a, b) }, m.from);
    if (m.t === "sync") {
      Object.assign(one, { have: m.have, sounding: m.sounding, late: m.late, error: m.error ?? null, why: m.why ?? "", trip: guest?.trip ?? 0 });
      this.#tell();
    }
  }

  /** Every device that takes part, the host's own first. @returns {Speaker[]} */
  get list() {
    const { voice } = this;
    if (!voice) return [];
    const { ms } = voice.own;
    return [{ id: "", name: this.name, have: voice.sound ? 1 : 0, sounding: voice.state === "playing", late: voice.late, error: Number.isFinite(ms) ? ms : null, why: standsBy(voice), trip: 0 }, ...this.guests.values()];
  }

  /** The names of those whose link went while they took part, and which have not come back. */
  get astray() {
    const away = new Set(this.host.guests.filter((g) => g.state === "away").map((g) => g.id));
    return [...this.#astray].filter(([id]) => away.has(id)).map(([, name]) => name);
  }

  /** How long before its moment a word is said (ms): the latest output of the room has to be told that much sooner, up to MOST_LATE_MS. */
  get #ahead() {
    return LEAD_MS + Math.min(MOST_LATE_MS, Math.max(0, ...this.list.map((s) => s.late + s.trip / 2)));
  }

  // --- the sound ---------------------------------------------------------------------------------------------

  /**
   * Picks a finished sound: packs it, sends it ahead and takes it into the host's own voice. "" when it is ready here, or why not: "long" (no
   * device of this kind holds it), "large", "engine" (the engine here did not take it), or "late" (another was picked meanwhile).
   * @param {string} name @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   */
  async pick(name, decoded) {
    const turn = (this.#turn += 1);
    const { length } = decoded.channels[0];
    if (tooLong({ frames: length, rate: decoded.sampleRate, channels: decoded.channels.length }, this.row, this.voice)) return "long";
    this.sound = null;
    this.word = REST();
    this.voice?.told(null);
    this.#offer();
    const pack = packer(decoded);
    for (let more = true; more; ) {
      const until = now() + SLICE_MS;
      while ((more = pack.step(1)) && now() < until);
      this.packing = pack.share;
      this.#tell();
      await pause();
      if (turn !== this.#turn) return "late";
    }
    this.packing = null;
    const { bytes, ...head } = pack.packed;
    const packed = bytes.slice(); // the room it was packed in goes
    if (packed.length > this.row.speakerMB * MIB) return this.#tell(), "large";
    const sum = await sumOf(packed);
    if (turn !== this.#turn) return "late";
    this.sound = { ...head, id: this.host.number(), name: plain(name, MOST_SAID), bytes: packed.length, sum, packed };
    this.#offer();
    this.#tell();
    const taken = await this.voice?.load({ ...head, bytes: packed }).catch(() => false);
    if (turn !== this.#turn) return "late";
    this.voice?.told(this.word);
    this.#tell();
    return taken === false ? "engine" : "";
  }

  get seconds() {
    return this.sound ? this.sound.frames / this.sound.rate : 0;
  }
  /** Where the sound is now, by the host's word (s). */
  get place() {
    const { on, at, from } = this.word;
    return Math.min(this.seconds, on ? Math.max(from, from + (now() - at) / 1000) : from);
  }

  /** @param {boolean} on @param {number} from */
  #say(on, from) {
    const ahead = this.#ahead;
    const at = now() + ahead;
    const place = this.word.on && !on ? this.place + ahead / 1000 : from; // it runs on until all of them rest
    this.word = { on, at, from: Math.min(this.seconds, Math.max(0, place)) };
    this.voice?.told(this.word);
    for (const id of this.guests.keys()) this.#sayWord(id);
    this.#tell();
  }
  /** Play (from where it is, or from the start once it is over) or Pause, on every device at one moment. @param {boolean} on */
  play(on) {
    if (this.sound && !this.checking) this.#say(on, this.place >= this.seconds ? 0 : this.place);
  }
  /** Goes to `seconds`, on every device at one moment. @param {number} seconds */
  jump(seconds) {
    if (this.sound && !this.checking) this.#say(this.word.on, seconds);
  }

  #round() {
    if (this.word.on && this.sound && this.place >= this.seconds) {
      this.word = REST(); // it is over: the next Play begins it again
      this.voice?.told(this.word);
      for (const id of this.guests.keys()) this.#sayWord(id);
    }
    this.#tell();
  }

  // --- the check ---------------------------------------------------------------------------------------------

  /**
   * Every device plays the sweep in turn. With `open`, which opens the host's microphone (call it in the press; `signal` closes it), that hears
   * them all, is closed, and `found` says how much later than the host's own each one came; each heard one is offered that. Without
   * it the person listens: evenly spaced sweeps are in time. Resolves with whether it went to its end; it rejects with what kept the
   * microphone from opening. It lasts as long as the devices are many, whatever they say (#ahead), and ends with stopCheck.
   * @param {((signal: AbortSignal) => Promise<Ear>) | null} open
   */
  async check(open) {
    const { voice } = this;
    if (this.checking || !voice) return false;
    const stop = (this.#check = new AbortController());
    this.checking = true;
    this.found = null;
    this.#tell();
    try {
      return await this.#sweeps(voice, open && (await open(stop.signal)), stop.signal);
    } catch (err) {
      if (stop.signal.aborted) return false;
      throw err;
    } finally {
      this.#check = null;
      this.checking = false;
      this.#tell();
    }
  }

  /** Ends the check that is under way; its microphone is closed at once, also one that is still opening. */
  stopCheck() {
    this.#check?.abort();
  }

  /** @param {Voice} voice @param {Ear | null} ear @param {AbortSignal} signal */
  async #sweeps(voice, ear, signal) {
    if (signal.aborted) {
      await ear?.stop();
      return false;
    }
    if (this.word.on) this.#say(false, this.place);
    const first = Math.max(now(), this.word.at) + this.#ahead;
    const slots = this.list.map((s, i) => ({ ...s, at: first + i * SLOT_MS }));
    for (const { id, at } of slots) if (id) this.host.say(id, "sweep", { at });
    const own = voice.sweep(slots[0].at);
    const over = first + (slots.length - 1) * SLOT_MS + LOOK.after + 200;
    while (now() < over && !signal.aborted) await pause(Math.min(100, over - now()));
    const heard = await ear?.stop();
    if (signal.aborted) return false;
    if (ear) await voice.learn(); // the microphone was allowed: the output's name may be told now
    if (heard) {
      const { x, rate, first: from } = heard;
      const sweep = sweepAt(rate);
      /** @type {(number | null)[]} how late each came by the microphone's frames (ms); the way through the microphone is in all of them alike */
      const came = [];
      for (const { at } of slots) {
        const want = voice.frameAt(at) - from;
        const hit = await seekSweep(x, sweep, rate, want - (LOOK.before * rate) / 1000, want + (LOOK.after * rate) / 1000, pause);
        if (signal.aborted) return false;
        came.push(hit && ((hit.at - want) / rate) * 1000);
      }
      const [mine] = came;
      this.found = slots.map(({ id, name }, i) => ({ id, name, late: own && mine !== null && came[i] !== null ? /** @type {number} */ (came[i]) - mine : null }));
      for (const { id, late: by } of this.found) if (id && by !== null) this.host.say(id, "offset", { add: Math.round(by * 10) / 10 });
      if (own && mine !== null) voice.refer();
    }
    return true;
  }
}

export class GuestSpeaker extends EventTarget {
  /** Whether the host lets devices take part now. */
  offered = false;
  /** Whether this device takes part, and why not though its person wanted it: "full", "gone" (the host closed it), "long", "large", "bytes" (what came is not what was sent), "engine" (its engine did not take it). */
  on = false;
  why = "";
  /** @type {Voice | null} */
  voice = null;
  /** @type {Offer | null} */
  sound = null;
  /** The change of this device's output offset the host's microphone found (ms), for its person to take. @type {number | null} */
  add = null;
  /** Until when this device's check tone is over (page time, ms). */
  tone = -Infinity;
  /** @type {Word | null} */
  #word = null;
  /** @type {Uint8Array | null} the pieces that came */
  #bytes = null;
  #next = 0;
  #piece = 0;
  #ready = false;
  /** @type {any} */
  #timer = 0;
  /** @type {any} ends its playing alone (ALONE_MS) */
  #alone = 0;
  #state = "";
  #off = new AbortController();

  /** @param {{ guest: import("../link/guest.js").Guest, row: import("../device.js").Settings }} o */
  constructor({ guest, row }) {
    super();
    this.guest = guest;
    this.row = row;
    this.#state = guest.state;
    const { signal } = this.#off;
    guest.addEventListener("speaker", (e) => this.#heard(/** @type {CustomEvent} */ (e).detail), { signal });
    guest.addEventListener("refused", (e) => /** @type {CustomEvent} */ (e).detail.type === "speak" && this.#stop(/** @type {CustomEvent} */ (e).detail.why), { signal });
    guest.addEventListener("change", () => this.#moved(), { signal });
    // what the host said before this part of the page was made
    for (const m of [guest.speakers, guest.play]) if (m) this.#heard(m);
  }

  #tell() {
    this.dispatchEvent(new CustomEvent("change"));
  }

  /** This device takes part from now on: its person's own tap made the voice. @param {Voice} voice */
  join(voice) {
    if (this.on) return;
    this.voice = voice;
    this.on = true;
    this.why = "";
    voice.addEventListener("change", () => this.#tell(), { signal: this.#off.signal });
    this.#timer = setInterval(() => this.#sync(), SYNC_MS);
    this.guest.say("speak", { on: true });
    this.#tell();
  }

  /** This device stops: at once, and the sound it held is gone. */
  leave() {
    if (this.on) this.guest.say("speak", { on: false });
    this.#stop("");
  }

  /** The event is over, or the page goes. */
  close() {
    this.leave();
    this.#off.abort();
  }

  /** @param {string} why */
  #stop(why) {
    clearInterval(this.#timer);
    clearTimeout(this.#alone);
    this.voice?.end();
    Object.assign(this, { on: false, why, voice: null, add: null });
    this.#forget();
    this.#tell();
  }
  #forget() {
    this.#word = null;
    this.#bytes = null;
    this.#next = 0;
    this.#ready = false;
    this.voice?.told(null);
  }

  /** The guest's link came back, or its event ended. */
  #moved() {
    const { state } = this.guest;
    if (state === this.#state) return;
    this.#state = state;
    if (state === "ended") return this.#stop("");
    clearTimeout(this.#alone);
    if (state !== "in" && this.on) this.#alone = setTimeout(() => this.voice?.told(null), ALONE_MS); // what it holds is kept; the host's word comes anew with its link
    if (state === "in" && this.on) this.guest.say("speak", { on: true }); // its new link says it again; what came before is kept
  }

  /** How much of the sound is here, 0 to 1. */
  get have() {
    return this.#ready ? 1 : this.sound && this.#bytes ? Math.min(0.99, (this.#next * this.#piece) / this.sound.bytes) : 0;
  }

  /** @param {any} m */
  #heard(m) {
    if (m.t === "piece") return this.#take(m);
    if (m.t === "speakers") {
      const same = m.sound?.sum === this.sound?.sum && m.sound?.id === this.sound?.id;
      Object.assign(this, { offered: m.open, sound: m.sound ?? null });
      if (!m.open && this.on) return this.#stop("gone");
      if (!same) this.#forget();
      if (this.on && this.sound && !this.#ready) this.#ask();
    }
    if (!this.on) return this.#tell();
    if (m.t === "play" && m.id === this.sound?.id) {
      this.#word = { on: m.on, at: m.at, from: m.from };
      if (this.#ready) this.voice?.told(this.#word);
    }
    if (m.t === "sweep" && this.voice?.sweep(m.at)) this.tone = this.guest.clock.near(m.at) + TONE_MS;
    if (m.t === "offset") this.add = m.add;
    this.#tell();
  }

  /** Asks for the pieces of the sound that are not here yet. */
  #ask() {
    const { sound, row } = this;
    if (!sound) return;
    if (tooLong(sound, row, this.voice)) return void (this.why = "long");
    if (sound.bytes > row.speakerMB * MIB) return void (this.why = "large");
    this.why = "";
    this.#bytes ??= new Uint8Array(sound.bytes);
    this.guest.say("load", { id: sound.id, from: this.#next });
  }

  /** @param {{ id: number, index: number, bytes: Uint8Array }} piece */
  #take({ id, index, bytes }) {
    const { sound } = this;
    if (!sound || id !== sound.id || !this.#bytes || index !== this.#next) return;
    if (index === 0) this.#piece = bytes.length;
    const at = index * this.#piece;
    if (at + bytes.length > sound.bytes) return;
    this.#bytes.set(bytes, at);
    this.#next += 1;
    if (at + bytes.length === sound.bytes) void this.#whole(sound, this.#bytes);
    else if (index % 64 === 0) this.#tell();
  }

  /** All of it came: it is played only when it is what the host sent, to the byte. @param {Offer} sound @param {Uint8Array} bytes */
  async #whole(sound, bytes) {
    const good = (await sumOf(bytes)) === sound.sum;
    if (this.sound !== sound || this.#bytes !== bytes) return;
    this.#bytes = null; // the engine has it from here on
    const { voice } = this;
    const taken = good && (await voice?.load({ ...sound, bytes }).catch(() => false));
    if (this.sound !== sound || this.voice !== voice || !voice) return; // another sound, or no speaker any more
    if (!taken) {
      this.why = good ? "engine" : "bytes";
      return this.#tell();
    }
    this.#ready = true;
    this.voice?.told(this.#word);
    this.#sync();
    this.#tell();
  }

  /** Tells the host how this device stands. */
  #sync() {
    const { voice, sound } = this;
    if (!voice || !sound) return;
    const { ms } = voice.own;
    const said = this.why || standsBy(voice);
    const late = Math.max(LATE.least, Math.min(LATE.most, Math.round(voice.late * 10) / 10));
    this.guest.say("sync", { id: sound.id, have: this.have, sounding: voice.state === "playing", late, ...(Number.isFinite(ms) && { error: Math.round(ms * 10) / 10 }), ...(said && { why: said }) });
    this.#tell();
  }

  /** Takes the offset the host's microphone found for this device (its person's own press). Whether it is in the range. */
  take() {
    const { add, row, voice } = this;
    this.add = null;
    const ok = add !== null && setOffset(row, Math.round((row.outputOffsetMs + add) * 10) / 10, { how: "mic", spread: 1, out: voice?.output });
    this.#sync();
    this.#tell();
    return ok;
  }
}
