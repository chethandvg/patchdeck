// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guest's page (DESIGN.md section 9, "Several devices together"): <pd-guest>, which stands in place of the desk when the
// page is opened with an invite, or loaded again in a tab that has a place at an event (main.js asks; it loads no desk then,
// so the person's own is never read, changed or kept). What two devices do together is src/link/'s; this is its face.
//   before      whose invite it is, what others learn, the person's name (kept on the device), Ask to join; or, with no
//               internet, QR codes both ways: this device shows its own in turn and reads the host's by the camera
//   waiting     how it stands, and what is in the way, in the words of link/index.js
//   in          what the role gives, at once and through the calm cross-fade (calm.js): the modules handed over, each the
//               desk's own element on the guest's rig (link/far-rig.js); the whole desk for a co-host; for everybody what
//               plays, its level, Listen, the requests, and the host's recordings where the right is given. The way to the
//               host's speaker in milliseconds with a plain word, and why a move was not taken
//   back        its link went: everything stays in sight and out of reach until it is back in its place by itself
//   ended       why, and what can be done now
// Leaving loads the page again without the invite: the person's own desk, as they left it.
// Under all of it stand the parts other features add (parts.js, GUEST_PARTS), from the first time it is let in.

import { BAND_NAMES, announce, clock, drive, follow, named, say, watch } from "@chethandvg/design-system";
import { calmly } from "../calm.js";
import { holdAlone, keepGuest, keepMe, keptMe } from "../device.js";
import { KINDS } from "../free.js";
import { Guest, LEARNS, PLAYABLE, REFUSED_WORDS, WHY_WORDS, farRig, inviteOf, isInvite, mirror } from "../link/index.js";
import { MOST_NAME, MOST_TITLE, plain } from "../link/message.js";
import { moduleWords } from "../names.js";
import { PlayKeys } from "../play-keys.js";
import { qrOf } from "../qr.js";
import { MIB } from "../room.js";
import { CodeCamera, paintCode } from "../qr-view.js";
import { att, html, joined, list, num, says, t } from "../text.js";
import { sayBytes, sayLength, sayShort } from "../units.js";
import { Hear } from "./hear.js";
import { GUEST_PARTS } from "./parts.js";
import { Recordings } from "./recordings.js";
import "./guest.css";

/** The kinds of a host's desk that never stand on a guest's: what no guest may work. */
const HIDDEN = Object.freeze(Object.keys(KINDS).filter((type) => !Object.hasOwn(PLAYABLE, type)));
/** From the finger to the host's speaker (ms): up to `quick` a hand plays as at the desk itself; up to `snap` a hit is heard late, and Snap keeps it in time. */
const DELAYS = Object.freeze({ quick: 40, snap: 120 });
/** Each of this device's codes stands this long (ms): far slower than three changes a second, long enough for a camera's look or two. */
const CODE_MS = 900;
/** Leave's second press counts this long (ms). */
const LEAVE_MS = 4000;
/** Why a move was not taken stands this long, and is said again no sooner (ms). */
const REFUSED_MS = 5000;
/** The link's last word has this long to go before the page is loaded again (ms). */
const LAST_MS = 350;
/** Levels of the host older than this are none (ms). */
const LIGHT_MS = 1000;
/** Ends after which the same invite may still lead in. */
const AGAIN = new Set(["noroute", "noway", "full", "lost"]);
/** What a guest says as a speaker: why that is not taken its own part says (speaker-guest.js). */
const SPEAKS = new Set(["speak", "load", "sync"]);

/** Sets a text only where it changed: the guest's "change" comes many times a second while music plays. @param {HTMLElement} el @param {string} text */
const put = (el, text) => void (el.textContent !== text && (el.textContent = text));
const key = (/** @type {string} */ name, /** @type {import("../text.js").TextKey} */ label, more = "") => `<button type="button" class="pd-key" name="${name}" ${more}>${html(label)}</button>`;
const learnt = [LEARNS.relays, LEARNS.stun, LEARNS.host];

/**
 * @typedef {object} Page What main.js gives the guest's page.
 * @property {HTMLElement} main Where it stands.
 * @property {any} desk The page's own stage: a co-host's desk is laid on it.
 * @property {(rig: import("../rig.js").Rig) => void} dress Lays that rig's modules out on that stage (main.js).
 * @property {import("../device.js").Settings} row
 * @property {ReturnType<typeof import("../device.js").capabilities>} caps
 * @property {AudioContext | null} ctx The page's context, silent so far.
 * @property {() => void} changed This page's guest came to an event, or is at none any more (`busy`): the screen stays awake meanwhile, and Update waits.
 * @property {import("../rig.js").Rig} own The page's own rig, empty here: its list of the recorded instruments is used, and the MIDI glue reads its keys.
 * @property {any} control The page's MIDI (control.js).
 */

class PdGuest extends HTMLElement {
  /** @type {Guest | null} */
  guest = null;
  /** Other options of the Guest than the app's (its invite, relays and links), for a lesson (src/lessons/stand-in.js). @type {Record<string, any>} */
  over = {};
  /** @type {import("../rig.js").Rig | null} */
  rig = null;
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {Page} */
  #page = /** @type {any} */ (null);
  /** @type {Hear} */
  #hear = /** @type {any} */ (null);
  /** @type {Recordings | null} */
  #takes = null;
  /** The role and the modules asked for last, as text; "" before it was in. */
  #asked = "";
  /** The role and the modules that stand on the page. */
  #shown = { role: "listen", modules: /** @type {string[]} */ ([]) };
  /** @type {Promise<unknown>} */
  #changing = Promise.resolve();
  #busy = 0; // changes on their way: nothing is worked meanwhile
  #was = ""; // the state it stood in last
  #had = false; // it was let in, on this page
  #coding = false; // the QR codes are open
  /** @type {{ texts: string[], at: number, held: boolean, timer: any }} */
  #codes = { texts: [], at: 0, held: false, timer: 0 };
  /** @type {CodeCamera} */
  #camera = /** @type {any} */ (null);
  #leaving = -Infinity;
  /** @type {{ at: number, text: string, timer: any }} */
  #no = { at: -Infinity, text: "", timer: 0 };
  #lit = { low: 0, mid: 0, high: 0 };
  #now = { low: 0, mid: 0, high: 0 };
  /** The host's master as it was told last. */
  #far = { bands: [0, 0, 0], at: -Infinity };
  /** @type {HTMLElement | null} what had the focus as the desk went out of reach */
  #held = null;
  /** @type {any[]} the parts of other features */
  #more = [];

  /** @param {Page} page */
  open(page) {
    this.#page = page;
    const me = keptMe();
    this.innerHTML = `<section class="gu-head dj-shell">
  <p class="gu-of" name="of"></p>
  <h1 class="gu-event" name="event" tabindex="-1"></h1>
  <p class="gu-may" name="may" hidden></p>
  <p class="gu-say" name="say"></p>
  <p class="gu-no" name="no" hidden></p>
  <div class="gu-delay" name="delayed" hidden><dj-readout name="delay" ${att("label", "guest.delay")}></dj-readout><p class="gu-note" name="delaySay"></p></div>
  <div class="pd-sh-keys">${key("again", "guest.again", "hidden")}${key("here", "guest.here", "hidden")}${key("online", "guest.online", "hidden")}${key("codes", "guest.codes", "hidden")}${key("leave", "guest.leave", "hidden")}${key("home", "guest.home")}</div>
</section>
<form class="gu-ask dj-shell" name="ask" hidden>
  <label class="pd-lib-field"><span>${html("guest.name")}</span><input name="who" type="text" maxlength="${MOST_NAME}" autocomplete="nickname" spellcheck="false" aria-describedby="gu-name-why"></label>
  <p class="gu-note" id="gu-name-why">${html("guest.name.why")}</p>
  <div class="pd-sh-keys"><button type="submit" class="pd-key" name="go">${html("guest.ask")}</button>${key("alone", "guest.codes")}</div>
  <h2 class="gu-title">${html("guest.learns")}</h2>
  ${learnt.map(() => `<p class="gu-note gu-learnt"></p>`).join("")}
</form>
<section class="gu-codes dj-shell" name="coded" aria-labelledby="gu-codes" hidden>
  <h2 class="gu-title" id="gu-codes">${html("guest.codes")}</h2>
  <p>${html("guest.code.show")}</p>
  <canvas name="code" role="img"></canvas>
  <p class="gu-note" name="codeSay"></p>
  <div class="pd-sh-keys">${key("next", "guest.code.next")}${key("hold", "guest.code.hold", 'aria-pressed="false"')}</div>
  <p>${html("guest.code.then")}</p>
  <video class="pd-sh-video" name="video" muted playsinline hidden></video>
  <p class="gu-say" name="readSay"></p>
  <div class="pd-sh-keys">${key("read", "guest.code.read")}${key("shut", "guest.code.shut")}</div>
</section>
<div class="gu-stage" name="stage" hidden>
  <dj-stage class="gu-mine" name="mine" role="region" ${att("aria-label", "guest.mine")}></dj-stage>
  <div name="whole" hidden></div>
</div>
<div class="gu-panels" name="panels" hidden>
  <section class="gu-panel dj-shell" aria-labelledby="gu-now">
    <h2 class="gu-title" id="gu-now">${html("guest.now")}</h2>
    <ul class="gu-list" name="decks"></ul>
    <p class="gu-note" name="silent">${html("guest.now.none")}</p>
    <div class="gu-hear"><dj-meter name="meter" ${att("label", "guest.level.host")}></dj-meter>
    <div class="gu-hear-keys"><dj-button name="listen" ${att("label", "guest.listen")} toggle lamp size="l"></dj-button>
    <dj-knob name="level" ${att("label", "guest.level")} scale="level" default="0.8" value="${me.level}"></dj-knob></div></div>
    <p class="gu-say" name="hearSay"></p>
    <p class="gu-note">${html("guest.listen.late")}</p>
  </section>
  <section class="gu-panel dj-shell" name="wishing" aria-labelledby="gu-wish">
    <h2 class="gu-title" id="gu-wish">${html("guest.wish")}</h2>
    <form class="gu-wish" name="wish"><label class="pd-lib-field"><span>${html("guest.wish.field")}</span><input name="title" type="text" maxlength="${MOST_TITLE}" autocomplete="off"></label><button type="submit" class="pd-key" name="send">${html("guest.wish.send")}</button></form>
    <p class="gu-say" name="wishSay"></p>
    <ol class="gu-list" name="wishes"></ol>
    <p class="gu-note" name="unasked">${html("guest.wish.none")}</p>
  </section>
  <section class="gu-panel dj-shell" name="taking" aria-labelledby="gu-takes" hidden>
    <h2 class="gu-title" id="gu-takes">${html("guest.takes")}</h2>
    <ul class="gu-list" name="takes"></ul>
    <p class="gu-note" name="untaken">${html("guest.takes.none")}</p>
  </section>
</div>
<div class="gu-parts" name="more"></div>`;
    const p = (this.parts = named(this));
    learnt.forEach((text, i) => put(/** @type {HTMLElement} */ (this.querySelectorAll(".gu-learnt")[i]), text));
    p.who.value = me.name;
    p.whole.append(page.desk); // a co-host's desk stands where a player's modules do
    this.#hear = new Hear({ ctx: page.ctx, level: me.level, changed: () => this.#listening() });
    this.#camera = new CodeCamera(p.video, { take: (text) => this.#read(text), failed: () => this.#shut(t("share.reader.failed")) });
    document.addEventListener("dj-themechange", () => this.#coding && this.#code(this.#codes.at)); // the code in the new colours
    this.addEventListener("click", (e) => {
      const key = /** @type {HTMLElement} */ (e.target).closest("button.pd-key[name]");
      const name = key?.getAttribute("name") ?? "";
      if (p[name] === key && Object.hasOwn(this.#does, name)) this.#does[name](); // the page's own key: a part of another feature may have one of the same name
    });
    p.ask.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      if (this.#begin()) void this.guest?.join();
    });
    p.wish.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      this.#request();
    });
    p.listen.addEventListener("click", () => this.#listen());
    p.level.addEventListener("input", () => {
      this.#hear.level = p.level.value;
      keepMe({ level: p.level.value });
    });
    // another invite in the address of a page that is at no event (yet, or any more): it opens
    addEventListener("hashchange", () => isInvite(location.href) && (!this.guest || this.guest.state === "ended") && location.reload());
    this.#stand();
    watch(this);
    setInterval(() => this.#tick(), 1000);
    // the place this tab still has, unless another invite was opened in it
    const kept = Guest.kept();
    const here = isInvite(location.href) ? location.hash : "";
    if (kept && (!here || JSON.parse(kept).link.endsWith(here))) {
      this.#begin({ back: kept });
      this.#stand();
      void this.#own();
    } else if (this.#can()) (me.name ? p.go : p.who).focus();
  }

  /** The invite this page was opened with. */
  get link() {
    return this.guest?.link || location.href;
  }

  /** Whether this page's guest is at an event, or on its way there. */
  get busy() {
    return !!this.guest?.state && this.guest.state !== "ended";
  }

  /**
   * Back into the place this tab kept, if no other tab has it (the copy of a tab has its way back too: two of one place would
   * throw each other out without end). `take`: from the tab that has it, whose guest rests then.
   * @param {boolean} [take]
   */
  async #own(take = false) {
    const guest = /** @type {Guest} */ (this.guest);
    if (await this.#hold(take)) void guest.join();
    else guest.rest();
  }
  /** @param {boolean} [take] */
  #hold(take) {
    const guest = /** @type {Guest} */ (this.guest);
    return holdAlone(`patchdeck.guest ${guest.pub}`, () => guest.rest(), { take });
  }

  /** Whether this page can join at all: a whole invite, and a browser that links two devices. */
  #can() {
    return !!inviteOf(this.link) && this.#page.caps.peers;
  }

  /** Makes the guest, once, with the name in the field, or with the place this tab kept; false where there is no name. @param {{ back: string }} [how] */
  #begin(how) {
    if (this.guest) return true;
    const { parts: p } = this;
    const { row, caps, own, control, desk } = this.#page;
    const name = plain(p.who.value, MOST_NAME);
    if (!how && !name) {
      this.#say(t("guest.name.none"));
      p.who.focus();
      return false;
    }
    if (!how) keepMe({ name });
    const guest = (this.guest = new Guest({ ...(how ?? { link: location.href, name }), row, packs: caps.compress && caps.decompress, ...this.over }));
    if (!how) void this.#hold(); // a new key is nobody else's: a copy of this tab finds it held
    this.#takes = new Recordings(guest, { changed: () => this.#recordings(), saved: (take) => announce(t("guest.take.saved", { name: take.name })) });
    const rig = (this.rig = farRig(guest));
    rig.keys = new PlayKeys(rig, { midi: own.keys?.midi, may: (id) => this.#plays(id) });
    rig.keys.listen();
    own.keys = rig.keys; // the MIDI keyboard's notes go to the guest's module (control.js)
    mirror(guest, rig, { without: HIDDEN });
    drive(rig);
    p.mine.control = control;
    p.mine.rig = rig;
    rig.addEventListener("change", (e) => {
      if (/** @type {CustomEvent} */ (e).detail.what === "load") this.#build();
      if (desk.rig === rig) this.#lay();
    });
    /** @param {string} type @param {(d: any) => void} fn */
    const on = (type, fn) => guest.addEventListener(type, (e) => fn(/** @type {CustomEvent} */ (e).detail));
    on("change", () => this.#stand());
    on("sound", () => this.#hear.take(guest.stream));
    on("light", ({ bands }) => (this.#far = { bands: bands.master ?? [0, 0, 0], at: performance.now() }));
    on("refused", (d) => SPEAKS.has(d.type) || this.#refused(d));
    return true;
  }

  // --- how it stands --------------------------------------------------------------------------------------

  /** A line for the person, shown and said. @param {string} text */
  #say(text) {
    if (this.parts.say.textContent === text) return;
    this.parts.say.textContent = text;
    if (text) announce(text);
  }

  /** In words, how it stands: what is in the way, or what happens next. */
  #standing() {
    const { guest } = this;
    if (!this.#can()) return WHY_WORDS[this.#page.caps.peers ? "invite" : "noway"];
    const why = guest?.why ? WHY_WORDS[/** @type {keyof typeof WHY_WORDS} */ (guest.why)] : "";
    if (!guest?.state) return why || t(guest ? "guest.is.back" : "guest.is.first");
    if (guest.state === "ended") return why;
    if (guest.state === "finding") return why || t(guest.relays ? "guest.is.finding" : "guest.is.codes");
    if (guest.state === "linking") return t("guest.is.linking");
    if (guest.state === "waiting") return t("guest.is.waiting");
    if (guest.state === "back") return joined([t("guest.is.back"), why], "kit.sentences.stopped");
    return guest.you.muted ? t("guest.is.muted") : "";
  }

  /** What the guest may do now, in words, with the time each module is left for. */
  #may() {
    const { you, name, clock: far } = /** @type {Guest} */ (this.guest);
    if (you.role === "listen") return t("guest.may.listen", { name });
    if (you.role === "cohost") return t("guest.may.cohost", { name });
    const left = (/** @type {number} */ until) => Math.max(0, Math.ceil((far.near(until) - performance.now()) / 1000));
    const here = (/** @type {string} */ id) => !this.rig?.modules.size || !!this.rig.get(id); // one the host has taken off its desk meanwhile is nobody's to play
    const said = you.modules.filter((m) => here(m.id)).map(({ id, until }) => (until === undefined ? moduleWords(id) : t("guest.may.until", { module: moduleWords(id), time: sayLength(left(until)) })));
    return said.length ? t("guest.may.play", { name, modules: list(said) }) : t("guest.may.nothing", { name });
  }

  /** Whether this guest may work module `id` now, as far as this page knows (the host decides itself: link/roles.js). @param {string} id */
  #plays(id) {
    const { you, state } = /** @type {Guest} */ (this.guest);
    return state === "in" && !you.muted && (you.role === "cohost" || (you.role === "play" && you.modules.some((m) => m.id === id)));
  }

  /** Everything that follows from how the guest stands. */
  #stand() {
    const { guest, parts: p } = this;
    const { caps } = this.#page;
    const state = guest?.state ?? "";
    const ended = state === "ended";
    if (state === "in") this.#had = true;
    const inside = this.#had && (state === "in" || state === "back");
    const finding = state === "finding" || state === "back";
    if (this.#coding && !finding) return this.#shut(""); // which stands it again
    const focused = this.contains(document.activeElement);
    put(p.of, guest?.host ? t("guest.of", { host: guest.host }) : t("guest.of.none"));
    put(p.event, guest?.event || t("guest.event.none"));
    p.event.translate = !guest?.event; // what the host called it is no word of the app
    p.ask.hidden = !!guest || !this.#can();
    p.alone.hidden = !caps.camera;
    p.again.hidden = !ended || !AGAIN.has(guest?.why ?? "");
    p.here.hidden = guest?.why !== "elsewhere";
    p.online.hidden = state !== "finding" || !!guest?.relays || this.#coding;
    p.codes.hidden = !finding || this.#coding || !caps.camera;
    p.coded.hidden = !this.#coding;
    p.leave.hidden = !state || ended;
    p.home.hidden = !p.leave.hidden;
    for (const part of [p.stage, p.panels, p.may, p.more]) part.hidden = !inside;
    p.delayed.hidden = !inside || guest?.you.role === "listen"; // the way of a hand's move: a listener makes none
    p.taking.hidden = !guest?.you.record && !this.#takes?.list.some((x) => x.state === "here");
    if (inside) {
      put(p.may, this.#may());
      this.#turn();
      this.#playing();
      this.#wishes();
      this.#recordings();
    }
    this.#listening();
    this.#say(this.#standing());
    this.#reach();
    if (state !== this.#was) this.#changed(state);
    if (focused && (document.activeElement === document.body || /** @type {any} */ (document.activeElement)?.checkVisibility?.() === false)) p.event.focus(); // what had the focus has gone: it goes to where this page begins
  }

  /** The guest stands another way than before. @param {string} state */
  #changed(state) {
    this.#was = state;
    this.#page.changed();
    if (state === "in") {
      if (!this.#more.length) void this.#mount();
      announce(joined([t("guest.is.in", { event: this.guest?.event || t("guest.event.none") }), this.#may()], "kit.sentences.stopped"));
    }
    if (this.busy) return;
    this.rig?.keys?.letGo();
    this.#hear.stop();
    for (const part of this.#more.splice(0)) (part.unmount(), part.remove());
    if (state === "ended" && !AGAIN.has(this.guest?.why ?? "")) this.#address(""); // the invite leads nowhere any more: a reload brings the person's own desk
  }

  /** The parts other features add to this page (parts.js). */
  async #mount() {
    for (const { tag, load } of GUEST_PARTS) {
      try {
        await load();
        if (this.guest?.state === "ended") return;
        const part = /** @type {any} */ (document.createElement(tag));
        this.#more.push(part);
        this.parts.more.append(part);
        part.mount({ guest: this.guest, rig: this.rig, say: announce });
      } catch (err) {
        console.warn("Patchdeck: a part of the guest's page did not load:", err);
      }
    }
  }

  // --- what its role gives --------------------------------------------------------------------------------

  /** Another role, or other modules: out of reach at once, and changed behind the calm cross-fade. */
  #turn() {
    const { role, modules } = /** @type {Guest} */ (this.guest).you;
    const next = { role, modules: modules.map((m) => m.id) };
    const asked = role === "cohost" ? role : `${role} ${next.modules.join(" ")}`; // a co-host has them all
    if (asked === this.#asked) return;
    const first = !this.#asked;
    this.#asked = asked;
    this.parts.no.hidden = true; // what was refused before is no matter now
    if (!first) announce(this.#may());
    const change = () => {
      this.#shown = next;
      this.#build();
    };
    this.#busy += 1;
    this.#changing = this.#changing
      .then(() => (first ? change() : calmly(this.parts.stage, change)))
      .finally(() => {
        this.#busy -= 1;
        this.rig?.changed("role"); // who may have the computer's keys (play-keys.js)
        this.#reach();
      });
  }

  /** The modules of the role that stands, each by the element the desk has for it. */
  #build() {
    const { parts: p, rig } = this;
    const { desk } = this.#page;
    const { role, modules } = this.#shown;
    if (!rig) return;
    const whole = role === "cohost";
    if (whole && desk.rig !== rig) {
      desk.rig = rig;
      this.#lay();
    }
    p.whole.hidden = !whole;
    const want = role === "play" ? [...rig.modules.values()].filter((m) => modules.includes(m.id) && Object.hasOwn(PLAYABLE, m.type)) : [];
    const stands = new Map([...p.mine.children].map((el) => [el.getAttribute("module"), el]));
    for (const [id, el] of stands) if (!want.some((m) => m.id === id)) el.remove();
    want.forEach((m, i) => {
      let el = stands.get(m.id);
      if (!el) {
        el = document.createElement(KINDS[m.type].tag);
        el.setAttribute("module", m.id);
        if (m.type === "deck") el.setAttribute("without", "wave"); // the small picture of its track has too few slots for a close-up
      }
      if (p.mine.children[i] !== el) p.mine.insertBefore(el, p.mine.children[i] ?? null);
    });
    p.mine.hidden = !want.length;
  }

  /** The host's whole desk on the page's stage, arranged as the page arranges its own. */
  #lay() {
    const rig = /** @type {import("../rig.js").Rig} */ (this.rig);
    this.#page.desk.dataset.level = String(/** @type {{ level?: number } | undefined} */ (rig.setup)?.level ?? 0);
    this.#page.dress(rig);
    this.#reach();
  }

  /** What a hand may reach: nothing of the desk while the link is away, while muted, or while it changes. The focus comes back with it. */
  #reach() {
    const { guest, parts: p } = this;
    // a co-host sees the host's master and does not work it, unless it was handed over by name
    if (guest?.you.role === "cohost") for (const el of p.whole.querySelectorAll("dj-master")) el.inert = !guest.you.modules.some((m) => m.id === "master");
    const on = guest?.state === "in" && !guest.you.muted && guest.you.role !== "listen" && !this.#busy;
    if (p.stage.inert === !on) return;
    if (!on && p.stage.contains(document.activeElement)) this.#held = /** @type {HTMLElement} */ (document.activeElement);
    p.stage.inert = !on;
    if (!on) return void this.rig?.keys?.letGo();
    const held = this.#held;
    this.#held = null;
    if (held && p.stage.contains(held) && (document.activeElement === document.body || document.activeElement === p.event)) held.focus();
  }

  /** Why a move was not taken, in words; said once for a hand that goes on trying. @param {{ why: string, module?: string }} d */
  #refused({ why, module }) {
    const { parts: p } = this;
    const words = REFUSED_WORDS[/** @type {keyof typeof REFUSED_WORDS} */ (why)] ?? REFUSED_WORDS.form;
    const text = module ? says(moduleWords(module), words) : words;
    const now = performance.now();
    const again = text === this.#no.text && now - this.#no.at < REFUSED_MS;
    if (!again) announce(text);
    clearTimeout(this.#no.timer);
    this.#no = { at: now, text, timer: setTimeout(() => (p.no.hidden = true), REFUSED_MS) };
    put(p.no, text);
    p.no.hidden = false;
  }

  /** Once a second: the way to the host's speaker, with a plain word, and the time a module is left for. */
  #tick() {
    const { guest, parts: p } = this;
    if (guest?.state !== "in") return;
    put(p.may, this.#may());
    const { delay } = guest;
    if (!delay) return;
    const ms = delay.trip / 2 + (guest.line.said?.late ?? 0);
    p.delay.set(sayShort(Math.round(ms) / 1000));
    put(p.delaySay, t(ms <= DELAYS.quick ? "guest.delay.quick" : ms <= DELAYS.snap ? "guest.delay.snap" : "guest.delay.late"));
  }

  // --- what plays, and listening ----------------------------------------------------------------------------

  #playing() {
    const { parts: p } = this;
    const on = /** @type {Guest} */ (this.guest).decks.filter((d) => d.playing);
    const said = JSON.stringify(on.map((d) => [d.module, d.title]));
    if (p.decks.said === said) return;
    p.decks.said = said;
    p.decks.replaceChildren(
      ...on.map((d) => {
        const li = document.createElement("li");
        li.append(Object.assign(document.createElement("span"), { className: "dj-label", textContent: moduleWords(d.module) }), Object.assign(document.createElement("b"), { textContent: d.title, translate: false }));
        return li;
      }),
    );
    p.silent.hidden = on.length > 0;
  }

  /** Listen: from the tap, which starts sound on this device; pressed again, no more. */
  async #listen() {
    const { guest, parts: p } = this;
    if (!guest) return;
    if (guest.wants && !this.#hear.stopped) {
      guest.listen(false);
      this.#hear.stop();
    } else if (await this.#hear.tap()) {
      guest.listen(true);
      this.#hear.take(guest.stream);
    } else {
      p.listen.pressed = false;
      put(p.hearSay, t("guest.listen.no"));
      return announce(t("guest.listen.no"));
    }
    this.#listening();
    announce(p.hearSay.textContent || t("guest.listen.off"));
  }

  /** The Listen key and its line, as the host and this device have it. */
  #listening() {
    const { guest, parts: p } = this;
    const { stopped } = this.#hear;
    const sound = guest?.state === "in" ? guest.you.sound : "off"; // while the link is away none comes, whatever the host said last
    const wants = !!guest?.wants && !stopped;
    if (p.listen.pressed !== wants) p.listen.pressed = wants;
    p.listen.lamp(wants && sound === "on" ? 1 : 0);
    if (!guest?.wants) return put(p.hearSay, "");
    put(p.hearSay, t(stopped ? "guest.listen.stopped" : sound === "on" ? "guest.listen.on" : sound === "full" ? "guest.listen.full" : sound === "none" ? "guest.listen.none" : sound === "held" ? "guest.listen.held" : "guest.listen.waits"));
  }

  /** Once a frame: the three bands of what is heard here, or, while nothing is, of the host's master as it tells them. @param {number} dt */
  frame(dt) {
    const { parts: p } = this;
    if (p.panels.hidden) return;
    const { hears } = this.#hear;
    if (hears) this.#hear.lights(this.#now);
    else BAND_NAMES.forEach((band, i) => (this.#now[band] = performance.now() - this.#far.at < LIGHT_MS ? this.#far.bands[i] : 0));
    for (const band of BAND_NAMES) this.#lit[band] = follow(this.#lit[band], this.#now[band], dt);
    p.meter.show(this.#lit, dt);
    if (p.meter.heard !== hears) p.meter.setAttribute("aria-label", t((p.meter.heard = hears) ? "guest.level.here" : "guest.level.host"));
  }

  // --- requests ---------------------------------------------------------------------------------------------

  #request() {
    const { parts: p, guest } = this;
    const title = plain(p.title.value, MOST_TITLE);
    const sent = !!title && !!guest?.request(title);
    if (sent) p.title.value = "";
    else p.title.focus();
    put(p.wishSay, sent ? t("guest.wish.sent", { title }) : t(title ? "guest.wish.not" : "guest.wish.empty"));
    announce(p.wishSay.textContent);
  }

  /** The requests as the host orders them; a row keeps its element, so the focus stays on the key that was pressed. */
  #wishes() {
    const { parts: p } = this;
    const { requests, takesRequests } = /** @type {Guest} */ (this.guest);
    p.wishing.hidden = !takesRequests;
    const said = JSON.stringify(requests);
    if (p.wishes.said === said) return;
    p.wishes.said = said;
    const focus = /** @type {HTMLElement | null} */ (document.activeElement);
    const rows = new Map([...p.wishes.children].map((li) => [Number(li.dataset.id), li]));
    p.wishes.replaceChildren(...requests.map((r) => this.#wished(r, rows.get(r.id))));
    if (focus?.isConnected && focus !== document.activeElement && p.wishes.contains(focus)) focus.focus();
    p.unasked.hidden = requests.length > 0;
  }

  /** @param {Guest["requests"][number]} r @param {HTMLElement} [had] */
  #wished(r, had) {
    const li = had ?? document.createElement("li");
    if (!had) {
      li.dataset.id = String(r.id);
      li.innerHTML = `<span class="gu-wished"><b translate="no"></b><small></small></span><span class="gu-votes"><button type="button" class="pd-key" data-way="1">+</button><span class="gu-count"></span><button type="button" class="pd-key" data-way="-1">−</button></span>`;
    }
    const [title, by, count] = ["b", "small", ".gu-count"].map((q) => /** @type {HTMLElement} */ (li.querySelector(q)));
    put(title, r.title);
    put(by, r.played ? t("guest.wish.played") : t("guest.wish.by", { name: r.by }));
    put(count, t("guest.wish.votes", { n: r.votes }));
    li.toggleAttribute("data-played", r.played);
    for (const b of li.querySelectorAll("button")) {
      const way = /** @type {-1 | 1} */ (Number(b.dataset.way));
      if (!had) b.addEventListener("click", () => this.guest?.vote(r.id, this.guest.requests.find((x) => x.id === r.id)?.mine === way ? 0 : way)); // pressed again, the vote is taken back
      b.hidden = r.played;
      b.setAttribute("aria-pressed", String(r.mine === way));
      b.setAttribute("aria-label", t(way > 0 ? "guest.wish.for" : "guest.wish.against", { title: r.title }));
    }
    return li;
  }

  // --- the host's recordings -----------------------------------------------------------------------------------

  #recordings() {
    const { parts: p } = this;
    const all = this.#takes?.list ?? [];
    p.untaken.hidden = all.length > 0;
    const rows = new Map([...p.takes.children].map((li) => [Number(li.dataset.id), li]));
    for (const [id, li] of rows) if (!all.some((x) => x.id === id)) li.remove();
    for (const take of all) {
      let li = rows.get(take.id);
      if (!li) {
        li = document.createElement("li");
        li.dataset.id = String(take.id);
        li.innerHTML = `<b translate="no"></b><progress max="1" value="0" ${att("aria-label", "guest.take.progress")}></progress><small></small><button type="button" class="pd-key"></button>`;
        li.querySelector("b").textContent = take.name;
        li.querySelector("button").addEventListener("click", () => {
          const now = this.#takes?.list.find((x) => x.id === take.id);
          if (now?.state === "coming" || now?.state === "waits") this.#takes?.stop(take.id);
          else this.#takes?.get(take.id);
        });
        p.takes.append(li);
      }
      const coming = take.state === "coming" || take.state === "waits";
      const share = take.bytes ? take.got / take.bytes : 1;
      const [bar, line, act] = [li.querySelector("progress"), li.querySelector("small"), li.querySelector("button")];
      bar.hidden = take.state === "here" || !take.got;
      if (Math.abs(bar.value - share) >= 0.005) bar.value = share;
      const size = take.bytes < 10 * MIB ? t("unit.mib", { v: num(take.bytes / MIB, { digits: 1 }) }) : sayBytes(take.bytes);
      put(line, take.state === "here" ? t("guest.take.here", { size }) : take.got || coming ? t(take.state === "waits" ? "guest.take.waits" : "guest.take.share", { share: say.share(share), size }) : size);
      put(act, t(take.state === "here" ? "guest.take.again" : coming ? "guest.take.stop" : take.got ? "guest.take.on" : "guest.take.get"));
      act.setAttribute("aria-label", says(take.name, act.textContent));
    }
  }

  // --- with no internet: QR codes both ways -------------------------------------------------------------------

  /** Opens the codes: this device's own, shown in turn. Asks no relay; where one is asked already, that goes on. */
  async #codesOpen() {
    if (!this.#begin()) return;
    const texts = await /** @type {Guest} */ (this.guest).showCodes().catch(() => []);
    if (!texts.length) return this.#say(WHY_WORDS.noway);
    this.#coding = true;
    Object.assign(this.#codes, { texts, held: clock.reduced || texts.length < 2 });
    put(this.parts.readSay, "");
    this.#stand();
    this.#code(0);
    this.parts.read.focus();
  }

  /** Shows code number `at`, and the next one a moment later, unless a hand holds them. @param {number} at */
  #code(at) {
    const { parts: p } = this;
    const { texts, held, timer } = this.#codes;
    clearTimeout(timer);
    this.#codes.at = at % texts.length;
    const code = qrOf(texts[this.#codes.at]);
    if ("error" in code) return;
    paintCode(p.code, code);
    const about = t("guest.code.about", { number: this.#codes.at + 1, of: texts.length });
    p.code.setAttribute("aria-label", about);
    put(p.codeSay, about);
    p.next.hidden = p.hold.hidden = texts.length < 2;
    p.hold.setAttribute("aria-pressed", String(held));
    if (!held) this.#codes.timer = setTimeout(() => this.#code(this.#codes.at + 1), CODE_MS);
  }

  /** The host's codes, read by the camera. */
  async #look() {
    const { parts: p } = this;
    p.video.hidden = false;
    put(p.readSay, t("share.camera.looking"));
    try {
      await this.#camera.open();
    } catch (err) {
      p.video.hidden = true;
      put(p.readSay, t(/** @type {any} */ (err)?.name === "NotAllowedError" ? "guest.code.denied" : "guest.code.failed"));
      announce(p.readSay.textContent);
    }
  }

  /** @param {string} text */
  async #read(text) {
    const got = await /** @type {Guest} */ (this.guest).takeCode(text);
    if (!this.#coding) return;
    if ("done" in got) return this.#shut(t("guest.code.done"));
    put(this.parts.readSay, "why" in got ? t("guest.code.other") : t("guest.code.have", { have: Number(got.have), of: Number(got.of) }));
  }

  /** The codes and the camera close. @param {string} said */
  #shut(said) {
    clearTimeout(this.#codes.timer);
    this.#camera.close();
    this.parts.video.hidden = true;
    this.#coding = false;
    if (said) announce(said);
    this.#stand();
  }

  // --- leaving ------------------------------------------------------------------------------------------------

  /** The page's address with `hash` after it, for the next reload: an invite, or nothing. @param {string} hash */
  #address(hash) {
    history.replaceState(history.state, "", `${location.pathname}${location.search}${hash}`);
  }

  /** To the person's own desk. */
  #home() {
    this.#address("");
    this.guest?.leave();
    keepGuest(""); // also a place this page never went back to, or could not read
    setTimeout(() => location.reload(), LAST_MS);
  }

  /** Leave gives the place up for good, so it takes a second press. */
  #leave() {
    const { leave } = this.parts;
    if (performance.now() - this.#leaving < LEAVE_MS) return this.#home();
    this.#leaving = performance.now();
    put(leave, t("guest.leave.sure"));
    announce(t("guest.leave.how"));
    setTimeout(() => put(leave, t("guest.leave")), LEAVE_MS);
  }

  /** The plain keys, by name. @type {Record<string, () => unknown>} */
  #does = {
    again: () => {
      this.#address(this.link.slice(this.link.indexOf("#")));
      location.reload();
    },
    here: () => this.#own(true),
    online: () => this.guest?.join(),
    codes: () => this.#codesOpen(),
    alone: () => this.#codesOpen(),
    leave: () => this.#leave(),
    home: () => this.#home(),
    next: () => {
      this.#codes.held = true;
      this.#code(this.#codes.at + 1);
    },
    hold: () => {
      this.#codes.held = !this.#codes.held;
      this.#code(this.#codes.at);
    },
    read: () => this.#look(),
    shut: () => this.#shut(""),
  };
}

if (!customElements.get("pd-guest")) customElements.define("pd-guest", PdGuest);

/**
 * Puts the guest's page on the page and starts it. The app's own header (Settings, Rotate, Update, the colour code) goes to its
 * foot, in the page itself, so the keys reach it where it is seen: on a phone it would push what a guest plays off the screen.
 * @param {Page} page @returns {PdGuest}
 */
export function openGuest(page) {
  const el = /** @type {PdGuest} */ (document.createElement("pd-guest"));
  page.main.prepend(el);
  const header = /** @type {Element} */ (document.querySelector(".pd-top"));
  page.main.after(header);
  header.querySelector("h1")?.setAttribute("aria-level", "2"); // the page's first heading is the event's
  el.open(page);
  return el;
}
