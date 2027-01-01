// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The friend's page: <pd-guest>, in place of the desk when the page is opened with an invite, or loaded again in a tab that has
// its place with somebody (main.js asks; it loads no desk then, so the person's own is never read, changed or kept). It stands on
// the page's own frame (frame.js) with the host's desk on a far rig (link/far-rig.js), of which only the friend's part is shown.
//   way    it looks for the host by itself, with a name it gives itself; who read the code on the screen is in at once, who has a
//          link waits for the host's yes. What is in the way is said, and what can be done; without internet, by codes both ways
//   pick   "What do you want to play?": the parts nobody has, Just listen, Ask for a song
//   play   the part as large as the page; Swap at the top, Ask for a song and Leave at the foot. With the whole desk handed
//          over, the row of parts as the host has it
//   hear   only listening
// The sheet behind the menu key has the rest: the name, the sound on this device, what plays, the recordings, and whatever other
// features add (parts.js, GUEST_PARTS). While the link is away all stays in sight and out of reach until it is back by itself.
// Leaving loads the page again without the invite: the person's own desk, as they left it.

import { BAND_NAMES, announce, drive, follow, named, say, watch } from "@chethandvg/design-system";
import { holdAlone, keepGuest, keepMe, keptMe } from "../device.js";
import { KINDS } from "../free.js";
import { icon } from "../icons.js";
import { Guest, LEARNS, PLAYABLE, REFUSED_WORDS, WHY_WORDS, farRig, inviteOf, isInvite, mirror } from "../link/index.js";
import { MOST_NAME, MOST_TITLE, plain } from "../link/message.js";
import { moduleWords } from "../names.js";
import { partIcon, partOf, partWords, partsOf } from "../parts.js";
import { PlayKeys } from "../play-keys.js";
import { CodeView, QrCamera } from "../qr-view.js";
import { MIB } from "../room.js";
import { sheetOf, shutAll } from "../sheet.js";
import { att, esc, html, num, says, t, words } from "../text.js";
import { sayBytes } from "../units.js";
import { Hear } from "./hear.js";
import { GUEST_PARTS } from "./parts.js";
import { letterOf } from "./picks.js";
import { Recordings } from "./recordings.js";
import "./screen.css";

/** The kinds of a host's desk that never stand on a friend's: what nobody else may work. */
const HIDDEN = Object.freeze(Object.keys(KINDS).filter((type) => !Object.hasOwn(PLAYABLE, type)));
/** From the finger to the host's speaker (ms): past this a hit is heard late, which is said once. */
const LATE_MS = 120;
/** Why a move was not taken is said again no sooner (ms). */
const REFUSED_MS = 5000;
/** The link's last word has this long to go before the page is loaded again (ms). */
const LAST_MS = 350;
/** Levels of the host older than this are none (ms). */
const LIGHT_MS = 1000;
/** Ends after which the same invite may still lead in. */
const AGAIN = new Set(["noroute", "noway", "full", "lost"]);
/** What a friend says as a speaker: why that is not taken its own part says (speaker-guest.js). */
const SPEAKS = new Set(["speak", "load", "sync"]);
const SCAN_WORDS = words({ denied: "guest.code.denied", failed: "guest.code.failed", reader: "share.reader.failed" });

/** Sets a text only where it changed: "change" comes many times a second while music plays. @param {any} el @param {string} text */
const put = (el, text) => void (el.textContent !== text && (el.textContent = text));
/** Writes markup only where it changed. @param {any} el @param {string} markup */
const fill = (el, markup) => void (el.was !== markup && (el.innerHTML = el.was = markup));
const cap = (/** @type {string} */ name, /** @type {string} */ face, more = "") => `<button type="button" class="pd-cap" name="${name}" ${more}><span>${face}</span></button>`;
const TICKS = [0, 1, 2].map((band) => `<g>${Array.from({ length: 8 }, (_, i) => `<line style="--f:${((band * 8 + i) / 23).toFixed(3)};--k:${band * 8 + i}" x1="126" y1="6" x2="126" y2="19" transform="rotate(${(band * 8 + i) * 15} 126 126)"/>`).join("")}</g>`).join("");
const ring = (/** @type {string} */ inside) => `<div class="gu-ring"><svg viewBox="0 0 252 252" aria-hidden="true">${TICKS}</svg>${inside}</div>`;

/** A name for somebody who gave none: a small animal, which they may change. */
const anyName = () => {
  const names = t("guest.names").split(", ");
  return names[crypto.getRandomValues(new Uint32Array(1))[0] % names.length];
};

/**
 * @typedef {object} Page What main.js gives the friend's page.
 * @property {HTMLElement} main The page.
 * @property {any} desk The page's own stage.
 * @property {import("../frame.js").Frame} frame
 * @property {import("../device.js").Settings} row
 * @property {ReturnType<typeof import("../device.js").capabilities>} caps
 * @property {AudioContext | null} ctx The page's context, silent so far.
 * @property {() => void} changed This page's friend came to somebody, or is with nobody any more (`busy`): the screen stays awake meanwhile, and Update waits.
 * @property {import("../rig.js").Rig} own The page's own rig, empty here: its list of the recorded instruments is used, and the MIDI glue reads its keys.
 * @property {any} control The page's MIDI (control.js).
 * @property {boolean} [waits] It begins only when it is told to (begin): a lesson's page, whose host is made in the page itself.
 */

class PdGuest extends HTMLElement {
  /** @type {Guest | null} */
  guest = null;
  /** Other options of the Guest than the app's (its invite, relays and links), for a lesson (src/lessons/stand-in.js) and the tests. @type {Record<string, any>} */
  over = {};
  /** @type {import("../rig.js").Rig | null} */
  rig = null;
  /** @type {Record<string, any>} */
  parts = {};
  /** What stands: "way", "pick", "play" or "hear". */
  page = "";
  /** @type {Page} */
  #o = /** @type {any} */ (null);
  /** @type {Hear} */
  #hear = /** @type {any} */ (null);
  /** @type {Recordings | null} */
  #takes = null;
  #had = false; // it was let in, on this page
  #chose = false; // it picked a part, or to listen
  #swaps = false; // it looks for another part
  #was = ""; // the state it stood in last
  #does = ""; // its role and parts at the last look
  #away = false; // the line that says so stands
  #late = false; // it was told that its hits come late
  /** @type {CodeView} */
  codes = /** @type {any} */ (null);
  /** @type {QrCamera} */
  camera = /** @type {any} */ (null);
  #no = { at: -Infinity, text: "" };
  #lit = { low: 0, mid: 0, high: 0 };
  #now = { low: 0, mid: 0, high: 0 };
  /** The host's master as it was told last. */
  #far = { bands: [0, 0, 0], at: -Infinity };
  /** @type {any[]} the parts of other features */
  #more = [];

  /** @param {Page} page */
  open(page) {
    this.#o = page;
    const { frame, main } = page;
    const me = keptMe();
    this.name = me.name || anyName();
    this.innerHTML = `<section class="pd-first gu-screen" name="way" aria-labelledby="gu-way">
  <h1 id="gu-way" name="title" tabindex="-1">${html("together.name")}</h1>
  <div class="pd-first-go">${ring('<em class="pd-who" name="letter" aria-hidden="true"></em>')}<p><span class="gu-say" name="say" role="status"></span></p></div>
  <div class="pd-two" name="ways">${cap("again", html("guest.again"), "data-main hidden")}${cap("here", html("guest.here"), "data-main hidden")}${cap("offline", html("together.offline"), "hidden")}${cap("home", html("guest.leave"))}</div>
</section>
<section class="pd-first gu-screen" name="pick" aria-labelledby="gu-pick" hidden>
  <h1 id="gu-pick" tabindex="-1">${html("guest.pick")}</h1>
  <div class="gu-picks" name="picks"></div>
  <button type="button" class="gu-me" data-opens="sheet-me" name="named"></button>
</section>
<section class="pd-first gu-screen" name="hear" aria-labelledby="gu-hear" hidden>
  <h1 id="gu-hear" tabindex="-1" name="hearTitle"></h1>
  <div class="pd-first-go">${ring(icon("ear"))}<p><span name="hearSay"></span><small name="plays" translate="no"></small></p></div>
  <div class="pd-two">${cap("listen", html("guest.listen"), 'aria-pressed="false"')}${cap("play", html("guest.play"))}${cap("wish", html("guest.wish.ask"), 'data-opens="sheet-wish"')}${cap("go", html("guest.leave"))}</div>
</section>`;
    main.append(this);
    const app = /** @type {HTMLElement} */ (main.parentElement);
    app.insertAdjacentHTML("beforeend", `${sheetOf("me", t("guest.me"), `<div class="pd-roll">
  <label class="pd-field"><span class="dj-label">${html("guest.name")}</span><input class="pd-input" name="who" type="text" maxlength="${MOST_NAME}" autocomplete="nickname" spellcheck="false"></label>
  <div class="pd-field"><button type="button" class="pd-key" name="listen2" aria-pressed="false">${html("guest.listen")}</button><p class="pd-say" name="listenSay"></p><dj-knob name="level" flat data-flat ${att("label", "guest.level")} scale="level" default="0.8" value="${me.level}"></dj-knob></div>
  <div class="pd-field"><span class="dj-label">${html("guest.now")}</span><ul class="gu-list" name="decks"></ul></div>
  <p class="pd-say" name="delaySay"></p>
  <div class="pd-field" name="taking" hidden><span class="dj-label">${html("guest.takes")}</span><ul class="gu-list" name="takes"></ul><p class="pd-say" name="untaken">${html("guest.takes.none")}</p></div>
  <div class="pd-field" name="more"></div>
  <details class="pt-learns"><summary>${html("together.learns")}</summary><p>${LEARNS.relays}</p><p>${LEARNS.stun}</p><p>${LEARNS.host}</p></details>
</div>`, `<button type="button" class="pd-key" name="leave">${html("guest.leave")}</button>`)}${sheetOf("wish", t("guest.wish"), `<div class="pd-roll">
  <form class="pd-field" name="wishes"><label class="pd-field"><span class="dj-label">${html("guest.wish.field")}</span><input class="pd-input" name="song" type="text" maxlength="${MOST_TITLE}" autocomplete="off"></label><button type="submit" class="pd-cap" name="ask" data-main><span>${html("guest.wish.send")}</span></button></form>
  <p class="pd-say" name="wishSay" role="status"></p><ol class="gu-list" name="wished"></ol>
</div>`)}`);
    const [meSheet, wishSheet] = /** @type {HTMLElement[]} */ ([...app.querySelectorAll(':scope > dialog[name="me"], :scope > dialog[name="wish"]')]);
    meSheet.id = "sheet-me";
    wishSheet.id = "sheet-wish";
    const p = (this.parts = { ...named(this), ...named(meSheet), ...named(wishSheet) });
    p.meSheet = meSheet;
    p.wishSheet = wishSheet;
    p.who.value = this.name;
    this.#hear = new Hear({ ctx: page.ctx, level: me.level, changed: () => this.#listening() });
    this.codes = new CodeView(app);
    this.camera = new QrCamera(app);

    // the frame is this friend's: the menu key has their sheet, the key at the top changes the part
    const menu = /** @type {HTMLElement} */ (main.querySelector(".pd-menu"));
    menu.dataset.opens = "sheet-me";
    menu.setAttribute("aria-label", t("guest.me"));
    menu.querySelector("span")?.insertAdjacentHTML("afterbegin", '<em class="pd-who" aria-hidden="true"></em>');
    menu.querySelector(".pd-icon")?.remove();
    const swap = /** @type {HTMLElement} */ (main.querySelector("#together"));
    put(swap.firstElementChild, t("guest.swap"));
    p.swap = swap;
    swap.addEventListener("click", () => this.#swap());
    frame.only = [];
    frame.fixed = true;
    for (const id of ["slide", "part", "hit", "together"]) frame.done.add(id); // the host's own hints are not for them
    p.letters = [p.letter, menu.querySelector(".pd-who")];

    for (const [name, does] of Object.entries(this.#keys)) p[name]?.addEventListener("click", does);
    main.addEventListener("click", (e) => /** @type {HTMLElement} */ (e.target).closest("#gu-leave") && this.#leave());
    p.picks.addEventListener("click", (/** @type {Event} */ e) => {
      const key = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-pick]"));
      if (key && key.getAttribute("aria-disabled") !== "true") void this.#pick(String(key.dataset.pick));
    });
    p.who.addEventListener("change", () => this.#rename(p.who.value));
    p.wishes.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      this.#request();
    });
    p.level.addEventListener("input", () => {
      this.#hear.level = p.level.value;
      keepMe({ level: p.level.value });
    });
    wishSheet.addEventListener("pd-opens", () => put(p.wishSay, ""));
    document.getElementById("sheet-desk")?.addEventListener("pd-opens", () => this.#allParts());
    document.getElementById("sheet-desk")?.addEventListener("click", (e) => {
      const part = /** @type {HTMLElement} */ (e.target).closest("[data-go]");
      if (!part) return;
      shutAll();
      frame.show(String(/** @type {HTMLElement} */ (part).dataset.go));
    });
    // another invite in the address of a page that is with nobody (yet, or any more): it opens
    addEventListener("hashchange", () => isInvite(location.href) && (!this.guest || this.guest.state === "ended") && location.reload());
    watch(this);
    setInterval(() => this.#tick(), 1000);
    if (!page.waits) this.begin();
  }

  /** It looks for the host at once: nothing is asked first. A place this tab still has is taken up again, unless another invite was opened in it. */
  begin() {
    const kept = Guest.kept();
    const here = isInvite(location.href) ? location.hash : "";
    const back = kept && (!here || JSON.parse(kept).link.endsWith(here)) ? kept : "";
    if (!this.#can() && !back) return this.#stand();
    this.#make(back ? { back } : undefined);
    this.#stand();
    if (back) void this.#own();
    else {
      void this.#hold(); // a new key is nobody else's: a copy of this tab finds it held
      void this.guest?.join();
    }
  }

  /** The invite this page was opened with. */
  get link() {
    return this.guest?.link || location.href;
  }

  /** Whether this page is with somebody, or on its way there. */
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
    return !!inviteOf(String(this.over.link ?? this.link)) && this.#o.caps.peers;
  }

  /** Makes the guest, with the name it has, or with the place this tab kept. @param {{ back: string }} [how] */
  #make(how) {
    const { row, caps, own, control, desk, frame } = this.#o;
    keepMe({ name: this.name });
    const guest = (this.guest = new Guest({ ...(how ?? { link: location.href, name: this.name }), row, packs: caps.compress && caps.decompress, ...this.over }));
    if (how) this.name = guest.name || this.name;
    this.#takes = new Recordings(guest, { changed: () => this.#recordings(), saved: (take) => announce(t("guest.take.saved", { name: take.name })) });
    const rig = (this.rig = farRig(guest));
    rig.keys = new PlayKeys(rig, { midi: own.keys?.midi, may: (id) => this.#plays(id) });
    rig.keys.listen();
    own.keys = rig.keys; // the MIDI keyboard's notes go to the friend's part (control.js)
    mirror(guest, rig, { without: HIDDEN });
    drive(rig);
    desk.control = control;
    desk.rig = frame.rig = rig;
    rig.addEventListener("change", (e) => /** @type {CustomEvent} */ (e).detail.what === "load" && this.#lay());
    /** @param {string} type @param {(d: any) => void} fn */
    const on = (type, fn) => guest.addEventListener(type, (e) => fn(/** @type {CustomEvent} */ (e).detail));
    on("change", () => this.#stand());
    on("sound", () => this.#hear.take(guest.stream));
    on("light", ({ bands }) => (this.#far = { bands: bands.master ?? [0, 0, 0], at: performance.now() }));
    on("refused", (d) => SPEAKS.has(d.type) || this.#refused(d));
  }

  // --- how it stands --------------------------------------------------------------------------------------

  /** In words, how it stands: what is in the way, or what happens next. */
  #standing() {
    const { guest } = this;
    if (!guest) return WHY_WORDS[this.#o.caps.peers ? "invite" : "noway"];
    const why = guest.why ? WHY_WORDS[/** @type {keyof typeof WHY_WORDS} */ (guest.why)] : "";
    if (guest.state === "ended" || (!guest.state && why)) return why;
    if (guest.state === "waiting") return t("guest.is.waiting");
    return why || t(guest.state === "linking" ? "guest.is.linking" : "guest.is.finding");
  }

  /** Whether this friend may work module `id` now, as far as this page knows (the host decides itself: link/roles.js). @param {string} id */
  #plays(id) {
    const { you, state } = /** @type {Guest} */ (this.guest);
    return state === "in" && !you.muted && (you.role === "cohost" || (you.role === "play" && you.modules.some((m) => m.id === id)));
  }

  /** What stands now. */
  #which() {
    const { guest } = this;
    if (!guest || !this.#had || !["in", "back"].includes(guest.state)) return "way";
    const { role, modules } = guest.you;
    if (role === "cohost") return "play";
    if (this.#swaps) return "pick";
    if (role === "play" && modules.length) return "play";
    return guest.parts.length && !this.#chose ? "pick" : "hear";
  }

  /** Everything that follows from how it stands. */
  #stand() {
    const { guest, parts: p } = this;
    const { frame, desk, main, caps } = this.#o;
    const state = guest?.state ?? "";
    if (state === "in") this.#had = true;
    const you = guest?.you ?? { role: "listen", modules: [] };
    const does = `${you.role} ${you.modules.map((/** @type {any} */ m) => m.id).join()}`;
    const played = this.#does.startsWith("play ") && this.#does.length > 5;
    if (this.#had && does !== this.#does) {
      this.#swaps = false; // it has what it picked, or the host gave it something
      if (played && !you.modules.length && you.role === "listen" && !this.#chose) frame.toast(t("guest.taken"), { stays: false });
      if (you.modules.length) this.#chose = false; // for the day the host takes it back
      this.#does = does;
      this.#lay();
      this.rig?.changed("role"); // who may have the computer's keys (play-keys.js)
    }

    for (const el of p.letters) put(el, letterOf(this.name));
    put(p.title, guest?.host ? t("guest.with", { host: guest.host }) : t("together.name"));
    put(p.say, this.#standing());
    const ended = !guest || state === "ended";
    p.way.toggleAttribute("data-looks", !ended && !!state);
    p.again.hidden = !ended || !guest || !AGAIN.has(guest.why);
    p.here.hidden = guest?.why !== "elsewhere";
    p.play.hidden = !guest?.parts.length; // where the host hands the parts out, there is nothing to pick
    p.wish.hidden = !guest?.takesRequests;
    p.offline.hidden = ended || state !== "finding" || !caps.camera;
    put(p.home.firstElementChild, t(ended ? "guest.home" : "guest.leave"));

    const page = this.#which();
    if (page === "pick") this.#offers();
    this.#listening();
    if (this.#had) {
      this.#playing();
      this.#wished();
      this.#recordings();
    }
    const on = state === "in" && !guest?.you.muted;
    desk.inert = !on;
    if (!on) this.rig?.keys?.letGo();
    frame.help = state === "in" && guest?.you.muted ? t("guest.is.muted") : page === "play" && you.role !== "cohost" ? t("guest.tap") : "";
    // the link is away: said over what stands, until it is back
    const away = this.#had && state === "back";
    if (away !== this.#away) {
      this.#away = away;
      if (away) frame.toast(t("guest.is.back"), { stays: true });
      else frame.toasts.replaceChildren();
    }
    if (page !== this.page) {
      this.page = page;
      for (const name of ["way", "pick", "hear"]) p[name].hidden = name !== page;
      for (const el of main.querySelectorAll(":scope > .pd-bar, :scope > .pd-stage, :scope > .pd-foot")) /** @type {HTMLElement} */ (el).inert = page !== "play";
      desk.inert = page !== "play" || !on;
      if (page === "play") frame.fit();
      else {
        shutAll();
        p[page].querySelector("h1").focus({ preventScroll: true });
      }
    } else frame.fit();
    if (state !== this.#was) this.#changed(state);
  }

  /** It stands another way than before. @param {string} state */
  #changed(state) {
    this.#was = state;
    this.#o.changed();
    if (state === "in") {
      if (!this.#more.length) void this.#mount();
      return announce(t("guest.is.in"));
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
        console.warn("Patchdeck: a part of the friend's page did not load:", err);
      }
    }
  }

  // --- the part it plays --------------------------------------------------------------------------------

  /** The host's desk on the frame: its own part alone, or the whole of it. */
  #lay() {
    const { frame, desk } = this.#o;
    const { guest, rig } = this;
    if (!guest || !rig) return;
    const { role, modules } = guest.you;
    const whole = role === "cohost";
    document.documentElement.toggleAttribute("data-pd-whole", whole);
    const all = partsOf(/** @type {any} */ (rig.setup ?? { modules: [] }));
    const mine = [...new Set(modules.map((m) => partOf(m.id)))];
    frame.only = whole ? all.filter((part) => part !== "songs" || rig.modules.size) : mine;
    frame.instead = whole || mine.length > 1 ? "" : `<button type="button" class="pd-cap" data-opens="sheet-wish"><span>${icon("note")}${html("guest.wish.ask")}</span></button><button type="button" class="pd-cap" id="gu-leave"><span>${icon("leave")}${html("guest.leave")}</span></button>`;
    frame.place();
    if (frame.only.length && !frame.only.includes(frame.part)) frame.show(frame.only[0]);
    for (const el of desk.querySelectorAll("dj-master")) el.inert = true; // the loudness of the host's room is the host's
  }

  /** What can be picked. */
  #offers() {
    const { guest, parts: p } = this;
    const parts = /** @type {Guest} */ (guest).parts;
    const held = new Set(/** @type {Guest} */ (guest).you.modules.map((m) => m.id.split(":")[0]));
    fill(p.picks, parts.map(({ part, free, by }) => {
      const mine = held.has(part);
      return `<button type="button" class="pd-cap" data-pick="${esc(part)}"${free || mine ? "" : ' aria-disabled="true"'} aria-pressed="${mine}"><span>${partIcon(part)}${esc(partWords(part))}${by && !mine ? `<small translate="no">${esc(t("guest.played.by", { name: by }))}</small>` : ""}</span></button>`;
    }).join("") + `<button type="button" class="pd-cap" data-small data-pick=""><span>${icon("ear")}${html("guest.justlisten")}</span></button>${/** @type {Guest} */ (guest).takesRequests ? `<button type="button" class="pd-cap" data-small data-opens="sheet-wish"><span>${icon("note")}${html("guest.wish.ask")}</span></button>` : ""}`);
    fill(p.named, t("guest.you", { name: `<b translate="no">${esc(this.name)}</b>` }));
  }

  /** @param {string} part "" to listen. */
  async #pick(part) {
    const guest = /** @type {Guest} */ (this.guest);
    // a friend elsewhere hears the music here; one in the room hears the host's speaker
    if (!guest.near && !this.#hear.on) void this.#listen(true);
    if (part && guest.you.modules.some((m) => m.id.split(":")[0] === part)) this.#swaps = false;
    else if (!part) {
      this.#chose = true;
      this.#swaps = false;
      guest.take("");
    } else guest.take(part);
    this.#stand();
  }

  #swap() {
    this.#swaps = true;
    this.#chose = false;
    this.#stand();
  }

  /** The parts of the whole desk, where the row does not hold them all. */
  #allParts() {
    const { frame } = this.#o;
    fill(document.querySelector("#sheet-desk .pd-roll"), `<div class="pd-tiles">${frame.parts.map((part) => `<button type="button" class="pd-cap" data-go="${esc(part)}"><span>${partIcon(part)}${esc(partWords(part))}</span></button>`).join("")}</div>`);
  }

  /** @param {string} said */
  #rename(said) {
    const name = plain(said, MOST_NAME);
    this.parts.who.value = name || this.name;
    if (!name || name === this.name) return;
    this.name = name;
    keepMe({ name });
    this.guest?.rename(name);
    this.#stand();
  }

  /** Why a move was not taken; said once for a hand that goes on trying. @param {{ type: string, why: string, module?: string }} d */
  #refused({ type, why, module }) {
    const said = REFUSED_WORDS[/** @type {keyof typeof REFUSED_WORDS} */ (why)] ?? REFUSED_WORDS.form;
    const text = module ? says(moduleWords(module), said) : said;
    const now = performance.now();
    if (type === "request") return put(this.parts.wishSay, text);
    if (text === this.#no.text && now - this.#no.at < REFUSED_MS) return;
    this.#no = { at: now, text };
    this.#o.frame.toast(text);
  }

  /** Once a second: the way to the host's speaker, in a plain word. */
  #tick() {
    const { guest, parts: p } = this;
    const delay = guest?.state === "in" ? guest.delay : null;
    if (!delay) return;
    const late = delay.trip / 2 + (guest?.line.said?.late ?? 0) > LATE_MS;
    put(p.delaySay, t(late ? "guest.delay.late" : "guest.delay.quick"));
    if (!late || this.#late || this.page !== "play") return;
    this.#late = true;
    this.#o.frame.toast(t("guest.delay.late"));
  }

  // --- what plays, and listening ----------------------------------------------------------------------------

  #playing() {
    const { parts: p } = this;
    const on = /** @type {Guest} */ (this.guest).decks.filter((d) => d.playing && d.title);
    fill(p.decks, on.map((d) => `<li><b translate="no">${esc(d.title)}</b></li>`).join("") || `<li class="pd-say">${html("guest.now.none")}</li>`);
    put(p.plays, on.map((d) => d.title).join(", "));
  }

  /** The sound on this device, on or off: from a tap. @param {boolean} [want] */
  async #listen(want = !(this.guest?.wants && !this.#hear.stopped)) {
    const guest = /** @type {Guest} */ (this.guest);
    if (!want) {
      guest.listen(false);
      this.#hear.stop();
    } else if (await this.#hear.tap()) {
      guest.listen(true);
      this.#hear.take(guest.stream);
    } else return this.#o.frame.toast(t("guest.listen.no"));
    this.#listening();
  }

  /** The keys for it and their line, as the host and this device have it. */
  #listening() {
    const { guest, parts: p } = this;
    const { stopped } = this.#hear;
    const sound = guest?.state === "in" ? guest.you.sound : "off";
    const wants = !!guest?.wants && !stopped;
    for (const key of [p.listen, p.listen2]) key.setAttribute("aria-pressed", String(wants));
    const said = !guest?.wants ? (guest?.near ? t("guest.hear.near") : t("guest.hear.off")) : t(stopped ? "guest.listen.stopped" : sound === "on" ? "guest.listen.on" : sound === "full" ? "guest.listen.full" : sound === "none" ? "guest.listen.none" : sound === "held" ? "guest.listen.held" : "guest.listen.waits");
    put(p.hearTitle, t("guest.hear"));
    put(p.hearSay, said);
    put(p.listenSay, wants ? said : t("guest.listen.late"));
  }

  /** Once a frame: the three bands of what is heard here, or, while nothing is, of the host's master as it tells them. @param {number} dt */
  frame(dt) {
    if (this.page !== "hear") return;
    if (this.#hear.hears) this.#hear.lights(this.#now);
    else BAND_NAMES.forEach((band, i) => (this.#now[band] = performance.now() - this.#far.at < LIGHT_MS ? this.#far.bands[i] : 0));
    const groups = (this.parts.groups ??= this.parts.hear.querySelectorAll("g"));
    BAND_NAMES.forEach((band, i) => {
      this.#lit[band] = follow(this.#lit[band], this.#now[band], dt);
      groups[i].style.opacity = (0.22 + 0.78 * this.#lit[band]).toFixed(2);
    });
  }

  // --- the songs asked for ---------------------------------------------------------------------------------------

  #request() {
    const { parts: p, guest } = this;
    const title = plain(p.song.value, MOST_TITLE);
    const sent = !!title && !!guest?.request(title);
    if (sent) p.song.value = "";
    else p.song.focus();
    put(p.wishSay, sent ? t("guest.wish.sent", { title }) : t(title ? "guest.wish.not" : "guest.wish.empty"));
  }

  /** The list as the host orders it; a row keeps its element, so the focus stays on the key that was pressed. */
  #wished() {
    const { parts: p } = this;
    const { requests } = /** @type {Guest} */ (this.guest);
    const said = JSON.stringify(requests);
    if (p.wished.said === said) return;
    p.wished.said = said;
    const focus = /** @type {HTMLElement | null} */ (document.activeElement);
    const rows = new Map([...p.wished.children].map((li) => [Number(li.dataset.id), li]));
    p.wished.replaceChildren(...requests.map((r) => this.#wish(r, rows.get(r.id))));
    if (focus?.isConnected && focus !== document.activeElement && p.wished.contains(focus)) focus.focus();
  }

  /** @param {Guest["requests"][number]} r @param {HTMLElement} [had] */
  #wish(r, had) {
    const li = had ?? document.createElement("li");
    if (!had) {
      li.dataset.id = String(r.id);
      li.innerHTML = `<span class="gu-wished"><b translate="no"></b><small></small></span><button type="button" class="pd-key"></button>`;
      li.querySelector("button")?.addEventListener("click", () => this.guest?.vote(r.id, this.guest.requests.find((x) => x.id === r.id)?.mine === 1 ? 0 : 1)); // pressed again, the vote is taken back
    }
    const [title, by, vote] = ["b", "small", "button"].map((q) => /** @type {HTMLElement} */ (li.querySelector(q)));
    put(title, r.title);
    put(by, r.played ? t("guest.wish.played") : t("guest.wish.by", { name: r.by }));
    li.toggleAttribute("data-played", r.played);
    vote.hidden = r.played;
    put(vote, t("guest.wish.metoo", { number: r.votes }));
    vote.setAttribute("aria-pressed", String(r.mine === 1));
    vote.setAttribute("aria-label", t("guest.wish.for", { title: r.title }));
    return li;
  }

  // --- the host's recordings -----------------------------------------------------------------------------------

  #recordings() {
    const { parts: p } = this;
    const all = this.#takes?.list ?? [];
    p.taking.hidden = !this.guest?.you.record && !all.some((x) => x.state === "here");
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

  // --- with no internet: codes both ways --------------------------------------------------------------------------

  /** This device's codes, for the friend's camera; once they are closed, the camera for the friend's answer. */
  async #offline() {
    const guest = /** @type {Guest} */ (this.guest);
    const texts = await guest.showCodes().catch(() => []);
    if (!texts.length) return put(this.parts.say, WHY_WORDS.noway);
    this.codes.show({ title: t("guest.codes"), note: t("guest.code.show"), texts, closed: () => void this.#answer() });
  }

  async #answer() {
    const guest = /** @type {Guest} */ (this.guest);
    if (guest.state !== "finding") return;
    const ended = await this.camera.read({
      title: t("guest.code.read"),
      looking: t("guest.code.then"),
      take: async (text) => {
        const got = await guest.takeCode(text);
        return "done" in got ? true : "why" in got ? t("guest.code.other") : t("guest.code.have", { have: Number(got.have), of: Number(got.of) });
      },
    });
    if (ended in SCAN_WORDS) put(this.parts.say, SCAN_WORDS[/** @type {keyof typeof SCAN_WORDS} */ (ended)]);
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

  /** Leave gives the place up for good, so it is asked once. */
  #leave() {
    shutAll();
    this.#o.frame.toast(t("guest.leave.sure"), { key: t("guest.leave"), act: () => this.#home() });
  }

  /** The plain keys, by name. @type {Record<string, () => unknown>} */
  #keys = {
    again: () => {
      this.#address(this.link.slice(this.link.indexOf("#")));
      location.reload();
    },
    here: () => this.#own(true),
    offline: () => this.#offline(),
    home: () => this.#home(),
    go: () => this.#leave(),
    leave: () => this.#leave(),
    listen: () => this.#listen(),
    listen2: () => this.#listen(),
    play: () => this.#swap(),
  };
}

if (!customElements.get("pd-guest")) customElements.define("pd-guest", PdGuest);

/** Puts the friend's page on the page and starts it. @param {Page} page @returns {PdGuest} */
export function openGuest(page) {
  const el = /** @type {PdGuest} */ (document.createElement("pd-guest"));
  const first = document.getElementById("first");
  if (first) first.hidden = true;
  page.main.inert = false;
  el.open(page);
  return el;
}
