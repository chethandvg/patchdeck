// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Play together, as far as the page always has it: the key at the top, always in sight, and the sheet behind it; and joining
// somebody else from here. One tap on the key begins (event/event.js) and shows the code: a friend's camera reads it, they
// pick a part on their own phone and play. Who can see the code is in the room, so they are let in at once; a link that was
// sent asks first. What stands in the sheet is event/screen.js, fetched with the first tap. Out here stand only
//   - the letters of those who are in, on the key, and on the keys of the parts they play, where they move with each hit
//   - one line when somebody comes, goes, wants in or asks for a song (frame.js, toast), with the key that answers it
//   - the end by itself: where nobody is in, and no link was sent, a while after the code went off the screen
// A page that is opened with an invite is the friend's (event/guest.js) and has none of this.

import { announce } from "@chethandvg/design-system";
import { keptEvent } from "./device.js";
import { Picks, badgesOf, doesWords, letterOf } from "./event/picks.js";
import { partOf } from "./parts.js";
import { CodeCamera } from "./qr-view.js";
import { isInvite } from "./share.js";
import { openSheet, shutAll } from "./sheet.js";
import { att, esc, html, t } from "./text.js";
import { waiting } from "./wait.js";
import { whyOf } from "./why.js";

/** With nobody in and no link sent, it ends this long after the code went off the screen (ms): as long as that code still lets in (link/host.js, NEAR_MS). */
const ALONE_MS = 180000;
/** A letter stays large this long after a hit (ms). */
const HIT_MS = 120;
/** The most letters the key at the top shows. */
const MOST_LETTERS = 3;

/** Loads the page as a friend's, with the invite `href`: only its part after the # counts, so an invite of another copy of the app opens here. @param {string} href */
function goTo(href) {
  history.replaceState(history.state, "", `${location.pathname}${location.search}${href.trim().slice(href.trim().indexOf("#"))}`);
  location.reload();
}

/** A letter, for a person. @param {{ id: string, name: string }} g */
export const faceOf = ({ id, name }) => `<em class="pd-who" data-who="${esc(id)}" aria-hidden="true">${esc(letterOf(name))}</em>`;

export class Together {
  /** @type {any} what stands in the sheet (event/screen.js) */
  screen = null;
  /** A link was sent or copied: somebody may come by it at any time. */
  sent = false;
  /** @type {any} */
  #alone = 0;
  /** Who stands at the door, and the line that says so. @type {{ id: string, line: any } | null} */
  #door = null;
  /** @type {Map<string, { name: string, state: string }>} those who were there at the last look */
  #was = new Map();
  /** @type {CodeCamera | null} */
  camera = null;
  /** @type {Record<string, any>} the join sheet's */
  fields = {};

  /**
   * @param {{ key: HTMLElement, sheet: any, join: any, rig: import("./rig.js").Rig, frame: import("./frame.js").Frame, event: import("./event/event.js").PageEvent, desk: any, caps: any, recorder: any, tell: (text: string) => void, deskSheet: import("./desk-sheet.js").DeskSheet, find: (title: string) => void }} o
   *   `find`: opens the songs at the one a friend asked for (main.js).
   */
  constructor(o) {
    this.o = o;
    const { key, sheet, join, event, rig, deskSheet, frame } = o;
    event.picks = new Picks({ rig, event, can: (type) => deskSheet.can(type), add: (type) => deskSheet.add(type) });
    key.addEventListener("click", () => this.open());
    const on = (/** @type {string} */ type, /** @type {(d: any) => void} */ fn) => event.addEventListener(type, (/** @type {any} */ e) => fn(e.detail));
    on("change", () => this.#changed());
    on("played", (d) => this.#hit(d));
    on("picked", ({ id }) => this.#picked(id));
    on("named", (d) => this.#line(t("together.named", d), { letter: letterOf(d.name) }));
    on("request", ({ name, title }) => this.#line(t("together.asks", { name, title }), { letter: letterOf(name), key: t("together.find"), act: () => o.find(title) }));
    sheet.addEventListener("close", () => this.#shut());
    this.#joins(join);
  }

  /** The key at the top: begins, or shows who is there. */
  async open() {
    const { event, frame, sheet, tell } = this.o;
    frame.did("together");
    openSheet(sheet);
    this.#stays();
    const box = sheet.querySelector(".pd-box");
    const wait = (!this.screen || event.state === "off") && !box.querySelector(".pd-wait") ? waiting(t("together.starting")) : null;
    if (wait) box.append(wait);
    try {
      if (!this.screen) {
        const { PdTogether } = await import("./event/screen.js");
        if (!this.screen) {
          this.screen = new PdTogether();
          this.screen.hidden = true; // until there is a code to show
          box.append(this.screen);
          this.screen.mount({ ...this.o, together: this });
        }
      }
      if (event.state === "off") await event.start({ event: "", name: String(keptEvent().name ?? "") });
    } catch (err) {
      console.warn("Patchdeck: Play together did not load:", err);
      sheet.close();
      return tell(t("together.failed", { why: whyOf(err) }));
    } finally {
      wait?.remove();
      if (wait && this.screen) this.screen.hidden = false;
    }
    if (sheet.open) await event.host?.showCode();
    this.screen.show();
  }

  /** The sheet closed: the code is off the screen. */
  #shut() {
    this.o.event.host?.hideCode();
    this.screen?.home();
    this.#ends();
  }

  /** With nobody in, no link sent and the code off the screen it ends by itself after a while. */
  #ends() {
    const { event, sheet } = this.o;
    const alone = () => event.on && !this.sent && !event.host?.guests.length && !sheet.open;
    if (alone()) this.#alone ||= setTimeout(() => alone() && event.end(), ALONE_MS); // what changes meanwhile does not put it off
    else this.#stays();
  }
  #stays() {
    clearTimeout(this.#alone);
    this.#alone = 0;
  }

  /** What changed among those who are there: one line for what is worth one, and their letters. */
  #changed() {
    const { event, frame, key, sheet } = this.o;
    const guests = event.host?.guests ?? [];
    if (event.host && !event.host.picks) return; // the visitor mode hands the parts out, and its page is nobody's own
    const waits = (/** @type {string} */ id) => guests.some((g) => g.id === id && g.state === "waiting");
    if (this.#door && !waits(this.#door.id)) {
      // let in from the sheet, or gone again: the line goes, and whoever waited behind them is next
      this.#door.line?.remove();
      this.#door = null;
      const next = guests.find((g) => waits(g.id) && this.#was.get(g.id)?.state === "waiting");
      if (next && !sheet.open) this.#wants(next);
    }
    for (const g of guests) {
      const was = this.#was.get(g.id)?.state;
      if (g.state === "waiting" && was !== "waiting") this.#wants(g);
      else if (g.state === "in" && (was === "away" || (!was && g.near))) this.#line(t(was ? "together.back" : "together.came", { name: g.name }), { letter: letterOf(g.name) });
    }
    if (event.on) for (const [id, was] of this.#was) if (was.state !== "waiting" && !event.sent.has(id) && !guests.some((g) => g.id === id)) this.#line(t("together.left", { name: was.name }), { letter: letterOf(was.name) });
    this.#was = new Map(guests.map((g) => [g.id, { name: g.name, state: g.state }]));
    if (!event.on) this.sent = false;
    this.#ends();
    frame.badges = badgesOf(event);
    frame.fit();

    const inside = guests.filter((g) => g.state !== "waiting");
    const wait = guests.length - inside.length;
    const more = inside.length > MOST_LETTERS ? `<small>+${inside.length - MOST_LETTERS}</small>` : "";
    const face = guests.length ? `${inside.slice(0, MOST_LETTERS).map(faceOf).join("")}${more}${wait ? `<b>${esc(t("together.wait", { n: wait }))}</b>` : ""}` : html("together.name");
    if (key.dataset.face === face) return;
    key.dataset.face = face;
    /** @type {HTMLElement} */ (key.firstElementChild).innerHTML = face;
    key.setAttribute("aria-label", guests.length ? t("together.key", { n: inside.length }) : t("together.name"));
  }

  /** One line about a friend; while the sheet is open it shows them itself, so it is only announced. @param {string} text @param {any} [more] */
  #line(text, more) {
    if (this.o.sheet.open) announce(text);
    else return this.o.frame.toast(text, more);
  }

  /** Somebody with a sent link stands at the door. @param {import("./event/event.js").GuestInfo} g */
  #wants(g) {
    const { event } = this.o;
    const line = this.#line(t("together.wants", { name: g.name }), { letter: letterOf(g.name), key: t("event.in"), stays: true, act: () => event.host?.letIn(g.id) });
    this.#door = { id: g.id, line };
  }

  /** @param {string} id */
  #picked(id) {
    const { event, frame } = this.o;
    const g = event.host?.guests.find((x) => x.id === id);
    if (g) this.#line(g.role === "listen" ? t("together.listens", { name: g.name }) : t("together.plays", { name: g.name, part: doesWords(g) }), { letter: letterOf(g.name) });
  }

  /** A friend's hand did something: their letter jumps, on the key at the top and on the part it was. @param {{ id: string, module: string }} d */
  #hit({ id, module }) {
    const who = `.pd-who[data-who="${CSS.escape(id)}"]`;
    for (const el of document.querySelectorAll(`#together ${who}, #dock [data-part="${CSS.escape(partOf(module))}"] ${who}`)) {
      el.toggleAttribute("data-hit", true);
      setTimeout(() => el.removeAttribute("data-hit"), HIT_MS);
    }
  }

  // --- joining somebody from here ----------------------------------------------------------------------------------

  /** An invite came while the page is open: asked about. "" lets the person give one. @param {string} href */
  ask(href) {
    shutAll();
    this.fields.href.value = href;
    this.fields.about.textContent = t(href ? "join.ask" : "join.about");
    openSheet(this.o.join);
  }

  /** @param {any} sheet */
  #joins(sheet) {
    const { caps, recorder } = this.o;
    const roll = sheet.querySelector(".pd-roll");
    roll.innerHTML = `<p class="pd-say" name="about">${html("join.about")}</p>
<video class="pd-sh-video" name="video" muted playsinline hidden></video>
${caps.camera ? `<button type="button" class="pd-cap" name="scan" data-main><span>${html("join.scan")}</span></button>` : ""}
<form class="pd-field" name="form"><label class="pd-field"><span class="dj-label">${html("join.field")}</span><input class="pd-input" name="href" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" translate="no" ${att("placeholder", "join.field.how")}></label><button type="submit" class="pd-cap"><span>${html("join.go")}</span></button></form>
<p class="pd-say" name="say" role="status"></p>`;
    const p = (this.fields = Object.fromEntries([...roll.querySelectorAll("[name]")].map((el) => [el.getAttribute("name"), el])));
    const say = (/** @type {string} */ text) => void (p.say.textContent = text);
    const seen = (/** @type {boolean} */ on) => {
      if (!on) this.camera?.close();
      p.video.hidden = !on;
    };
    /** @param {string} href */
    const go = (href) => {
      if (recorder?.state?.recording) return say(t("join.recording"));
      if (isInvite(href)) return goTo(href);
      say(t(href.trim() ? "join.not" : "join.empty"));
    };
    p.form.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      go(p.href.value);
    });
    p.scan?.addEventListener("click", async () => {
      this.camera ??= new CodeCamera(p.video, {
        take: (text) => {
          if (!isInvite(text)) return say(t("join.scan.other"));
          seen(false);
          go(text);
        },
        failed: () => {
          seen(false);
          say(t("share.reader.failed"));
        },
      });
      seen(true);
      say(t("share.camera.looking"));
      try {
        await this.camera.open();
      } catch (err) {
        seen(false);
        say(t(/** @type {any} */ (err)?.name === "NotAllowedError" ? "join.scan.denied" : "join.scan.failed"));
      }
    });
    sheet.addEventListener("close", () => {
      seen(false);
      p.href.value = "";
      say("");
    });
  }
}
