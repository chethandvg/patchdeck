// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page's one event (DJ build plan, section 10, M12): it belongs to the page, never to the Event module's element, so another
// level, another desk or the module switched off or removed drops no guest. The ground of events (src/link/) and the host's
// screen (screen.js) are fetched when it is started (by Start event, or by the visitor mode: visitor-mode.js), and no server is asked
// before that.
//   start({ event, name, relays })   begins it; relays false: guests join by QR codes alone, and no server at all is asked
//   end()             ends it and tells the guests; leaving the page does the same (with guests linked, the browser asks first)
//   on, state, why    whether one runs; "off", "starting", "on"; why it did not start, or that it has ended
//   host, counts      the host of src/link/ while one runs; how many are in, wait and are away
//   holders()         which guests have which module
//   takeAllBack(), remove(id)   the host's decisions that are told aloud here, wherever their key stands
//   offer(take, files), offered(take)   a take given to the guests who may record (the recorder's list)
//   rests             what the last load of a desk took from its guests for now, in words. A module a guest holds that is not on
//                     the new desk rests: nothing it sent is done, the time it was given runs on, and it is the guest's again
//                     once the module is back on the desk
//   spots             where the screen stands: in the module while it is on the desk and on, else in the header's panel (place)
// Event: "change". What is said aloud: who waits, a time that is over, who left; never a request, a vote or a delay.

import { peerConnection } from "../device.js";
import { moduleWords } from "../names.js";
import { list, t } from "../text.js";
import { whyOf } from "../why.js";

/** @typedef {ReturnType<import("../link/host.js").Host["guests"]["slice"]>[number]} GuestInfo A guest as the host lists it. */

/** What an event is made of, each fetched once one is started. */
const LOAD = Object.freeze({ link: () => import("../link/index.js"), screen: () => import("./screen.js") });

export class PageEvent extends EventTarget {
  /** @type {"off" | "starting" | "on"} */
  state = "off";
  why = "";
  /** @type {import("../link/host.js").Host | null} */
  host = null;
  /** Whether the relays are asked: false for an event by QR codes alone. */
  relays = true;
  rests = "";
  /** @type {any} the host's screen (screen.js), one for as long as the event runs */
  screen = null;
  /** @type {{ module: Element | null, panel: Element | null }} */
  spots = { module: null, panel: null };
  /** Other options of the Host than the app's (its relays and links), for the tests and a lesson. @type {Record<string, any>} */
  over = {};
  /** No server is ever asked, whichever key starts it, and the page may go at once: a lesson's practice desk, whose one guest is made in its own page (src/lessons/stand-in.js). */
  alone = false;
  /** @type {Map<string, GuestInfo>} the guests as they stood at the last change */
  #was = new Map();
  /** @type {Set<string>} guests this host sent away: their going is no news */
  #sent = new Set();
  /** @type {Set<string>} takes given to the guests */
  #given = new Set();
  /** @type {Set<string>} modules guests hold that are not on the desk */
  #resting = new Set();

  /**
   * @param {{ rig: import("../rig.js").Rig, row: import("../device.js").Settings, caps: Record<string, any>, base: string, say?: (text: string) => void, load?: { link: () => Promise<any>, screen: () => Promise<any> }, page?: any }} o
   *   `base`: the app's address, for the invite; `say`: the page's one live region; `load`, `page`: other ones than the app's, for the tests.
   */
  constructor({ rig, row, caps, base, say = () => {}, load = LOAD, page = globalThis }) {
    super();
    Object.assign(this, { rig, row, caps, base, say, load, page });
    /** @type {import("../rig.js").Rig} */
    this.rig = rig;
    rig.addEventListener("change", (e) => {
      if (/** @type {CustomEvent} */ (e).detail.what === "load") this.#loaded();
      this.place();
    });
  }

  get on() {
    return this.state === "on";
  }

  #tell() {
    this.dispatchEvent(new Event("change"));
  }

  /** @param {PageEvent["state"]} state @param {string} [why] */
  #to(state, why = "") {
    Object.assign(this, { state, why });
    this.#tell();
  }

  /** Begins the event. @param {{ event: string, name: string, relays?: boolean }} o */
  async start({ event, name, relays = true }) {
    if (this.state !== "off") return;
    const { rig, row, caps, base } = /** @type {any} */ (this);
    if (!caps.peers) return this.#to("off", t("link.why.noway"));
    this.#to("starting");
    if (this.alone) relays = false;
    try {
      const [{ Host }, { PdHost }] = await Promise.all([/** @type {any} */ (this).load.link(), /** @type {any} */ (this).load.screen()]);
      const host = new Host({ rig, row, base, event, name, packs: caps.compress, ...(!relays && { connect: () => peerConnection([]) }), ...this.over });
      Object.assign(this, { host, relays });
      for (const kept of [this.#was, this.#sent, this.#given, this.#resting]) kept.clear();
      host.addEventListener("change", () => this.#changed());
      await host.start({ relays });
      this.screen = new PdHost();
      this.screen.mount(this);
      this.place();
      this.#watch(true);
      this.#to("on");
    } catch (err) {
      this.#close();
      this.#to("off", t("event.failed", { why: whyOf(err) }));
    }
  }

  /** Ends it: every guest is told. */
  end() {
    if (!this.host) return;
    this.#close();
    this.#to("off", t("event.over"));
    /** @type {any} */ (this).say(this.why);
  }

  #close() {
    this.#watch(false);
    const { host } = this;
    this.host = null; // first: of the guests that end with it nobody is said to have left
    host?.end();
    this.rests = "";
    this.screen?.unmount();
    this.screen?.remove();
    this.screen = null;
  }

  /** The page goes: the guests are told as it does, and while any is linked the browser asks the person first. @param {Event} e */
  #leaves = (e) => {
    if (e.type === "pagehide") return this.end();
    const { inside, waiting } = this.counts;
    if (inside + waiting && !this.alone) e.preventDefault();
  };
  /** @param {boolean} on */
  #watch(on) {
    const { page } = /** @type {any} */ (this);
    for (const type of ["pagehide", "beforeunload"]) page[on ? "addEventListener" : "removeEventListener"]?.(type, this.#leaves);
  }

  /** How many guests are in, wait to be let in, and are away with their place kept. */
  get counts() {
    const n = (/** @type {string} */ state) => this.host?.guests.filter((/** @type {GuestInfo} */ g) => g.state === state).length ?? 0;
    return { inside: n("in"), waiting: n("waiting"), away: n("away") };
  }

  /** The guests who have each module, by its id: those it was handed to by name (a co-host works every other module without having it). @returns {Map<string, GuestInfo[]>} */
  holders() {
    /** @type {Map<string, GuestInfo[]>} */
    const out = new Map();
    for (const g of this.host?.guests ?? []) if (g.role !== "listen") for (const m of g.modules) out.set(m.id, [...(out.get(m.id) ?? []), g]);
    return out;
  }

  /** Another desk is loaded: what guests hold that is not on it, said once. */
  #loaded() {
    const off = [...this.holders().keys()].filter((id) => !this.rig.get(id));
    const news = new Set(off.filter((id) => !this.#resting.has(id)));
    this.#resting = new Set(off);
    const whose = (this.host?.guests ?? []).flatMap((/** @type {GuestInfo} */ g) => {
      const modules = g.role === "listen" ? [] : g.modules.filter((m) => news.has(m.id)).map((m) => moduleWords(m.id));
      return modules.length ? [t("event.rests.of", { modules: list(modules), name: g.name })] : [];
    });
    this.rests = whose.length ? t("event.rests", { modules: list(whose) }) : "";
  }

  /** Puts the screen where it belongs now, and says so where it moved. */
  place() {
    const { screen, spots } = this;
    const to = this.rig.get("event")?.on && spots.module?.isConnected ? spots.module : spots.panel;
    if (!screen || !to || screen.parentElement === to) return;
    to.append(screen);
    this.#tell();
  }

  /** The guests changed: what is worth saying is said, once. */
  #changed() {
    const { host } = this;
    if (!host) return;
    const guests = host.guests;
    const now = performance.now();
    const say = /** @type {(text: string) => void} */ (/** @type {any} */ (this).say);
    for (const g of guests) {
      const was = this.#was.get(g.id);
      if (g.state === "waiting" && was?.state !== "waiting") say(t("event.waits", { name: g.name }));
      const over = (was?.modules ?? []).filter((m) => m.until !== null && now >= m.until && !g.modules.some((x) => x.id === m.id));
      if (over.length) say(t("event.time.over", { name: g.name, modules: list(over.map((m) => moduleWords(m.id))) }));
    }
    for (const [id, was] of this.#was) if (was.state !== "waiting" && !this.#sent.has(id) && !guests.some((g) => g.id === id)) say(t("event.left", { name: was.name }));
    this.#was = new Map(guests.map((g) => [g.id, g]));
    this.#tell();
  }

  // --- the host's decisions whose keys stand in more than one place, or are told aloud ------------------------

  /** Takes everything back at once: every guest only listens. */
  takeAllBack() {
    if (!this.host) return;
    this.host.takeAllBack();
    /** @type {any} */ (this).say(t("event.back.done"));
  }

  /** Turns a guest away or takes one out; the invite is a new one from then on. @param {string} id */
  remove(id) {
    const g = this.host?.guests.find((/** @type {GuestInfo} */ x) => x.id === id);
    if (!g) return;
    this.#sent.add(id);
    this.host?.remove(id);
    /** @type {any} */ (this).say(t(g.state === "waiting" ? "event.turned" : "event.removed", { name: g.name }));
  }

  /** Whether a take was given to the guests. @param {string} take */
  offered(take) {
    return this.#given.has(take);
  }

  /**
   * Gives a take to the guests who may record (one allowed later gets it then): its sound, and its sidecar with what was
   * played and the credits it owes. Returns what was done, in words.
   * @param {string} take @param {File[]} files
   */
  offer(take, files) {
    const { host } = this;
    if (!host || !files.length) return t("event.give.none");
    if (!this.#given.has(take)) {
      this.#given.add(take);
      for (const file of files) host.share({ name: file.name, type: file.type || "application/octet-stream", bytes: file.size, read: async (from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer()) });
    }
    this.#tell();
    const n = host.guests.filter((/** @type {GuestInfo} */ g) => g.record).length;
    return n ? t("event.give.said", { n, take }) : t("event.give.nobody", { take });
  }
}
