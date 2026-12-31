// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// <pd-host>: the host's screen of an event, loaded when one is started (event.js) and one for as long as it runs. It stands in
// the Event module, or in the header's panel where the module is not on the desk or is off, and only shows and asks: the host
// of src/link/ decides and does.
//   - who waits (Let in, Turn away); the invite (its QR code, also as large as the window, its link, the device's share sheet, a
//     new one in its place) and, without internet, the camera for a guest's codes and then the codes of the answer
//   - each guest: what they do, the delay, Mute, and under Change their role, a module handed over (for some minutes, with the
//     time left, or until it is taken back), May record, Remove (pressed twice); who hears the mix, and for how many more there
//     is room
//   - the requests by votes (Played, Leave out)
//   - Take everything back, and End event (pressed twice)
//   - whatever other features add for a host (parts.js, HOST_PARTS)
// A row stays one element while its guest does (rows), so a choice that is open and a key with the focus stay as they are when
// another guest does something. A pointer's press is taken only where its key stood under it for SETTLE_MS: after a list has
// moved it was meant for what stood there before. What guests do moves no other key: a key that stayed where it was takes every
// press, and the requests change their order every few seconds at most. A key that goes with its row hands the focus to the
// next row and not to its key, so a second press of the keyboard, or one that is held, does nothing to anybody else. Times and
// delays are drawn anew once a second and never spoken.

import { announce, named, say } from "@chethandvg/design-system";
import { copyText, shareLink } from "../device.js";
import { RETURN_MS } from "../link/index.js";
import { qrOf } from "../qr.js";
import { CodeView, QrCamera, paintCode } from "../qr-view.js";
import { tabRule } from "../tabs.js";
import { esc, html, joined, list, t, words } from "../text.js";
import { showHands } from "./hands.js";
import { HOST_PARTS } from "./parts.js";
import { FIRST_MINUTES, HAND_MINUTES, delaySaid, handable, holdings, roleSaid } from "./said.js";
import "./screen.css";

/** @typedef {import("./event.js").GuestInfo} GuestInfo */
/** @typedef {import("../text.js").TextKey} TextKey */

/** A press this soon after a list moved by itself was meant for what stood there before (ms). */
const SETTLE_MS = 400;
/** Why such a press was not taken stands over its list this long (ms). */
const SETTLED_MS = 2500;
/** The requests are put in the order of their votes at most this often (ms), however often a guest votes; at once after the host's own press. */
const ORDER_MS = 3000;
/** How long a key waits for its second press (ms), as the recorder's Delete. */
const SURE_MS = 4000;
/** Narrower than this (CSS px) the screen is one column (screen.css). */
const NARROW = 700;
const ROLE_WORDS = /** @type {const} */ ([["listen", "event.role.listen"], ["play", "event.role.play"], ["cohost", "event.role.cohost"]]);
/** Why the camera read no guest's code (qr-view.js, Ended). */
const SCAN_WORDS = words({ denied: "event.scan.denied", failed: "event.scan.failed", reader: "share.reader.failed" });

/** A key. @param {string} act @param {string} face @param {string} [more] */
const keyOf = (act, face, more = "") => `<button type="button" class="pd-key" data-act="${act}" ${more}>${face}</button>`;
/** A key's two faces, the second for its second press, one over the other. @param {TextKey} face @param {TextKey} sure */
const faces = (face, sure) => `<span class="eh-face"><span>${html(face)}</span><span>${html(sure)}</span></span>`;
/** Sets a text or an attribute only where it differs. @param {Element} el @param {string} text */
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
/** @param {Element} el @param {string} name @param {string} value */
const set = (el, name, value) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};
/** @param {ParentNode} el @param {string} sel @returns {any} */
const part = (el, sel) => el.querySelector(sel);

export class PdHost extends HTMLElement {
  /** @type {import("./event.js").PageEvent | null} */
  #event = null;
  /** @type {Record<string, any>} */
  parts = {};
  #listeners = new AbortController();
  /** @type {any} */
  #clock = 0;
  #hands = () => {};
  /** Where the keys of the lists stood before each move of the last SETTLE_MS (page time, ms). @type {{ at: number, stood: Map<Element, DOMRect> }[]} */
  #before = [];
  #noted = false;
  /** @type {any} */
  #settled = 0;
  /** The requests by their numbers, in the order they stand in, and when they were put in it. @type {{ at: number, ids: number[] }} */
  #order = { at: -Infinity, ids: [] };
  /** @type {{ key: HTMLElement, timer: any } | null} the key that waits for its second press */
  #sure = null;
  /** @type {Set<string>} guests whose Change stands open */
  #open = new Set();
  #link = "";
  /** Where the focus goes back to from the large code. @type {HTMLElement | null} */
  #back = null;
  /** The guest the answer's codes are shown to, by its place. */
  #answering = "";
  /** @type {QrCamera | null} */
  camera = null;
  /** @type {CodeView | null} */
  codes = null;
  /** @type {any[]} what other features added (parts.js) */
  added = [];

  /** @param {import("./event.js").PageEvent} event */
  mount(event) {
    this.#event = event;
    const { host, rig } = event;
    if (!host) return;
    const { caps } = /** @type {any} */ (event);
    this.innerHTML = `<div class="eh">
  <div class="eh-head"><p class="eh-title" name="title" tabindex="-1" translate="no"></p><div class="eh-keys">${keyOf("back", html("event.back"))}${keyOf("end", faces("event.end", "event.end.sure"), 'name="end"')}</div></div>
  <p class="eh-line" name="nosound"></p>
  <div class="eh-cols">
    <div class="eh-col">
      <section class="eh-part"><h3 name="waits" tabindex="-1">${html("event.waiting")}</h3><p class="eh-line" name="nobody"></p><ul class="eh-list" name="waiting"></ul></section>
      <details class="eh-part eh-invite" name="invite" open><summary>${html("event.invite")}</summary><div class="eh-part">
        <canvas name="code" role="img"></canvas>
        <div class="eh-keys">${keyOf("large", html("event.code.large"))}${keyOf("copy", html("share.link"))}${caps.shareSheet ? keyOf("sheet", html("event.sheet")) : ""}${keyOf("renew", faces("event.renew", "event.renew.sure"))}</div>
        <label class="pd-lib-field"><span>${html("share.link.field")}</span><input name="href" type="text" readonly translate="no"></label>
        <p class="eh-line" name="note"></p>
        <p class="eh-line" name="finding"></p>
        <p class="eh-line">${html(caps.camera ? "event.scan.how" : "event.scan.none")}</p>
        ${caps.camera ? `<div class="eh-keys">${keyOf("scan", html("event.scan"))}</div>` : ""}
      </div></details>
    </div>
    <div class="eh-col">
      <section class="eh-part"><h3 name="people" tabindex="-1">${html("event.guests")}</h3><p class="eh-line" name="none"></p><ul class="eh-list" name="guests"></ul><p class="eh-line" name="hearing"></p></section>
      <section class="eh-part"><h3 name="asks" tabindex="-1">${html("event.requests")}</h3><p class="eh-line" name="noasks"></p><ul class="eh-list" name="requests"></ul></section>
    </div>
  </div>
  <div class="eh-part" name="more"></div>
  <p class="eh-line eh-settle" name="settle" hidden>${html("event.settle")}</p>
</div>`;
    this.parts = named(this);
    const p = this.parts;
    put(p.title, host.event);
    const app = document.querySelector(".pd") ?? document.body; // the dialogs outlive a move of this screen
    this.camera = new QrCamera(app);
    this.codes = new CodeView(app);
    this.#hands = showHands({ event, desk: document.querySelector("dj-stage") ?? document });
    const { signal } = this.#listeners;
    this.addEventListener("click", (e) => this.#press(e), { signal });
    this.addEventListener("change", (e) => this.#choose(/** @type {HTMLSelectElement} */ (e.target)), { signal });
    event.addEventListener("change", () => this.show(), { signal });
    rig.addEventListener("change", () => this.show(), { signal });
    document.addEventListener("dj-themechange", () => this.#paint(), { signal });
    this.#clock = setInterval(() => this.show(), 1000);
    this.show();
    void this.#add();
  }

  /** The event has ended. */
  unmount() {
    this.#listeners.abort();
    clearInterval(this.#clock);
    clearTimeout(this.#sure?.timer);
    clearTimeout(this.#settled);
    this.#hands();
    for (const el of this.added) el.unmount?.();
    this.camera?.close();
    this.codes?.close();
    this.camera?.dialog.remove();
    this.codes?.dialog.remove();
    this.#event = null;
  }

  /** The hand begins here (the key that opened the screen has gone, or stands elsewhere). */
  start() {
    this.parts.title?.focus();
  }

  /** The other features' parts (parts.js); others for the tests. */
  static parts = HOST_PARTS;

  /** What other features add, in the order of their list, each loaded only now. */
  async #add() {
    const { rig, host } = /** @type {any} */ (this.#event);
    for (const { tag, load } of PdHost.parts) {
      try {
        await load();
      } catch (err) {
        console.warn("Patchdeck: a part of the event's screen did not load:", err);
        continue;
      }
      if (!this.#event) return; // the event ended meanwhile
      const el = /** @type {any} */ (document.createElement(tag));
      this.parts.more.append(el);
      this.added.push(el);
      el.mount({ host, rig, get sound() { return rig.sound; }, say: announce });
    }
  }

  // --- what it shows ------------------------------------------------------------------------------------------

  /**
   * Keeps a list's rows: one element for each thing, made once and shown anew, in the order given. Where the rows before had
   * others or another order, the list has moved. The focus stays with its key; where its row went it goes to the row in its place
   * (never to a key of it: the next press of the keyboard would be done to somebody else), else to the list's heading.
   * @template {{ id: string | number }} T
   * @param {HTMLElement} ul @param {T[]} things @param {string} made A new row's inside. @param {(row: HTMLElement, one: T) => void} show @param {HTMLElement} head
   */
  #rows(ul, things, made, show, head) {
    const before = /** @type {HTMLElement[]} */ ([...ul.children]);
    const had = new Map(before.map((row) => [row.dataset.id, row]));
    const focus = /** @type {HTMLElement | null} */ (ul.contains(document.activeElement) ? document.activeElement : null);
    const at = before.findIndex((row) => row.contains(focus));
    const rows = things.map((one) => had.get(String(one.id)) ?? Object.assign(document.createElement("li"), { innerHTML: made, tabIndex: -1 }));
    if (rows.length !== before.length || rows.some((row, i) => row !== before[i])) {
      this.#moves();
      ul.replaceChildren(...rows);
    }
    rows.forEach((row, i) => {
      row.dataset.id = String(things[i].id);
      show(row, things[i]);
    });
    if (!focus || ul.contains(document.activeElement)) return;
    const to = focus.isConnected && this.contains(focus) ? focus : (rows[Math.min(at, rows.length - 1)] ?? head);
    to.focus({ preventScroll: true });
  }

  /** The lists are about to move: where every key of them stands is kept for a moment, once for all that show() moves. */
  #moves() {
    if (this.#noted) return;
    this.#noted = true;
    const at = performance.now();
    const keys = [...this.querySelectorAll("li[data-id] button[data-act]")];
    this.#before = [...this.#before.filter((b) => at - b.at < SETTLE_MS), { at, stood: new Map(keys.map((key) => [key, key.getBoundingClientRect()])) }];
  }

  /** Whether a pointer's press was meant for the key it met: that key stood under it before every move of the last moment too. @param {MouseEvent} e @param {Element} key */
  #meant({ clientX: x, clientY: y }, key) {
    const now = performance.now();
    return this.#before.every(({ at, stood }) => {
      const box = stood.get(key);
      return now - at >= SETTLE_MS || (!!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);
    });
  }

  /** Why a press was not taken, said and shown over its list, where it moves nothing. @param {Element} key */
  #unmeant(key) {
    const { settle } = this.parts;
    key.closest("section")?.append(settle);
    settle.hidden = false;
    clearTimeout(this.#settled);
    this.#settled = setTimeout(() => (settle.hidden = true), SETTLED_MS);
    announce(t("event.settle"));
  }

  /** The requests in the order they stand in: by their votes as they were up to ORDER_MS ago, a new one last. @template {{ id: number }} R @param {readonly R[]} asked @returns {R[]} */
  #ordered(asked) {
    const now = performance.now();
    if (now - this.#order.at >= ORDER_MS) this.#order = { at: now, ids: [] };
    const { ids } = this.#order;
    for (const { id } of asked) if (!ids.includes(id)) ids.push(id);
    return ids.flatMap((id) => asked.find((r) => r.id === id) ?? []);
  }

  /** Everything as it stands now. */
  show() {
    const event = this.#event;
    const host = event?.host;
    if (!event || !host) return;
    this.#noted = false;
    const p = this.parts;
    const { row } = /** @type {any} */ (event);
    const guests = host.guests;
    const waiting = guests.filter((g) => g.state === "waiting");
    const inside = guests.filter((g) => g.state !== "waiting");

    put(p.nosound, event.rig.sound ? "" : t("event.nosound"));
    this.#rows(p.waiting, waiting, `<div class="eh-top"><span class="eh-name" translate="no"></span><span class="eh-keys">${keyOf("in", html("event.in"))}${keyOf("away", html("event.away"))}</span></div>`, (li, g) => {
      put(part(li, ".eh-name"), g.name);
      set(part(li, '[data-act="in"]'), "aria-label", t("event.in.of", { name: g.name }));
      set(part(li, '[data-act="away"]'), "aria-label", t("event.away.of", { name: g.name }));
    }, p.waits);
    put(p.nobody, waiting.length ? "" : guests.length >= row.guests ? t("event.full", { n: row.guests }) : t("event.nobody"));

    const options = (/** @type {string} */ role) => handable(event.rig, role).map(([ids, name]) => `<option value="${esc(ids)}">${esc(name)}</option>`).join("");
    const [some, cohost] = [options("play"), options("cohost")];
    this.#rows(p.guests, inside, GUEST(), (li, g) => this.#guest(li, g, g.role === "cohost" ? cohost : some), p.people);
    put(p.none, inside.length ? "" : t("event.none"));
    put(p.hearing, this.#hearing(inside, row.listeners));

    this.#rows(p.requests, this.#ordered(host.requests), `<div class="eh-top"><div class="eh-who"><span class="eh-name" translate="no"></span><span class="eh-facts"></span></div><span class="eh-keys">${keyOf("played", html("event.played"))}${keyOf("drop", html("event.drop"))}</span></div>`, (li, r) => {
      put(part(li, ".eh-name"), r.title);
      put(part(li, ".eh-facts"), joined([t("event.votes", { n: r.votes }), t("event.by", { name: r.by }), r.played && t("event.played.done")], "event.facts"));
      const played = part(li, '[data-act="played"]');
      played.hidden = r.played;
      set(played, "aria-label", t("event.played.of", { title: r.title }));
      set(part(li, '[data-act="drop"]'), "aria-label", t("event.drop.of", { title: r.title }));
    }, p.asks);
    put(p.noasks, host.requests.length ? "" : t("event.requests.none"));

    this.#invite(host, event.relays);
    // the guest the codes were shown to has read them: it stands in the line, or is back in its place
    if (this.#answering && guests.some((g) => g.id === this.#answering && g.state !== "away")) {
      this.#answering = "";
      this.codes?.close();
    }
  }

  /** The invite's code and link, drawn again when it is a new one, and how the relays stand. @param {import("../link/host.js").Host} host @param {boolean} relays */
  #invite(host, relays) {
    const p = this.parts;
    if (host.link !== this.#link) {
      if (this.#link) put(p.note, t("event.invite.new"));
      this.#link = host.link;
      this.#paint();
      set(p.code, "aria-label", t("event.code.label", { event: host.event }));
      p.href.value = host.link;
      if (this.codes?.open && !this.#answering) this.#large(); // the large one was the old invite
    }
    const f = host.finding;
    put(p.finding, !relays || !f ? t("event.find.codes") : f.good ? t("event.find.open", { open: f.good, of: f.of }) : t(!f.no.length ? "event.find.none" : f.no.every((w) => w === "invalid") ? "event.find.clock" : "event.find.refused"));
  }

  /** The invite's code, in the theme's colours now. */
  #paint() {
    const code = qrOf(this.#link);
    if (!("error" in code)) paintCode(this.parts.code, code);
  }

  /** A word about the invite, shown under its keys and spoken. @param {string} text */
  #say(text) {
    put(this.parts.note, text);
    announce(text);
  }

  /** Who hears the mix, who waits for it, and how many more this device sends it to. @param {GuestInfo[]} guests @param {number} most */
  #hearing(guests, most) {
    const those = (/** @type {string} */ sound) => guests.filter((g) => g.sound === sound).map((g) => g.name);
    const [on, full, none] = ["on", "full", "none"].map(those);
    const held = tabRule(/** @type {import("./event.js").PageEvent} */ (this.#event).rig, "mix"); // another tab's sound is open: nobody gets it
    return joined([held, on.length > 0 && t("event.hears", { n: on.length, names: list(on) }), none.length > 0 && t("event.hears.nosound", { n: none.length, names: list(none) }), full.length > 0 && t("event.hears.full", { n: full.length, names: list(full) }), !held && t("event.hears.more", { n: Math.max(0, most - on.length) })], "kit.sentences.stopped");
  }

  /** @param {HTMLElement} li @param {GuestInfo} g @param {string} options What can be handed over. */
  #guest(li, g, options) {
    const { name } = g;
    const { rig } = /** @type {import("./event.js").PageEvent} */ (this.#event);
    const now = performance.now();
    put(part(li, ".eh-name"), name);
    put(part(li, ".eh-facts"), joined([roleSaid(g, rig), g.muted && t("event.muted"), g.state === "away" ? t("event.gone", { time: say.time(Math.max(0, (g.since + RETURN_MS - now) / 1000)) }) : delaySaid(g.trip)], "event.facts"));
    const mute = part(li, '[data-act="mute"]');
    set(mute, "aria-pressed", String(g.muted));
    set(mute, "aria-label", t("event.mute.of", { name }));
    const open = this.#open.has(g.id);
    const change = part(li, '[data-act="change"]');
    set(change, "aria-expanded", String(open));
    set(change, "aria-label", t("event.change.of", { name }));
    part(li, ".eh-more").hidden = !open;

    // the modules it has, each with its time left; a co-host has by name only what a co-host does not work anyway (the master)
    const held = part(li, ".eh-held");
    const has = g.role === "listen" ? [] : holdings(rig, g.modules);
    if ([...held.children].map((x) => /** @type {HTMLElement} */ (x).dataset.modules).join() !== has.map((m) => m.ids).join()) {
      const act = held.contains(document.activeElement);
      this.#moves();
      held.innerHTML = has.map((m) => `<li data-modules="${esc(m.ids)}"><span></span>${keyOf("take", html("event.take"))}</li>`).join("");
      if (act) li.focus({ preventScroll: true }); // the guest's row, not the key that would take back the next one
    }
    has.forEach((m, i) => {
      const { name: module } = m;
      const left = m.until === null ? t("event.has.on", { module }) : t("event.has.time", { module, time: say.time(Math.max(0, Math.ceil((m.until - now) / 1000))) });
      put(held.children[i].firstElementChild, m.ids.split(" ").some((id) => rig.get(id)) ? left : t("event.has.rests", { has: left }));
      set(held.children[i].lastElementChild, "aria-label", t("event.take.of", { module, name }));
    });

    const role = part(li, 'select[name="role"]');
    if (role.value !== g.role && document.activeElement !== role) role.value = g.role;
    for (const field of li.querySelectorAll("label")) set(part(field, "select"), "aria-label", t("event.field.of", { field: field.firstElementChild?.textContent ?? "", name }));
    const what = part(li, 'select[name="what"]');
    if (what.dataset.options !== options) {
      const was = what.value;
      what.innerHTML = options;
      what.dataset.options = options;
      if ([...what.options].some((o) => o.value === was)) what.value = was;
    }
    set(part(li, '[data-act="hand"]'), "aria-label", t("event.hand.of", { name }));
    const record = part(li, '[data-act="record"]');
    set(record, "aria-pressed", String(g.record));
    set(record, "aria-label", t("event.record.of", { name }));
    const remove = part(li, '[data-act="remove"]');
    if (!remove.hasAttribute("data-sure")) set(remove, "aria-label", t("event.remove.of", { name }));
  }

  // --- what a hand does ---------------------------------------------------------------------------------------

  /** A press that needs a second one: false for the first, which the key then says, true for the second within SURE_MS. @param {HTMLElement} key @param {string} again What the key is called meanwhile. */
  #twice(key, again) {
    const second = this.#sure?.key === key;
    this.#calm();
    if (second) return true;
    const said = key.getAttribute("aria-label");
    key.setAttribute("data-sure", "");
    key.setAttribute("aria-label", again);
    announce(again);
    this.#sure = { key, timer: setTimeout(() => this.#calm(), SURE_MS) };
    /** @type {any} */ (key).calm = () => (said === null ? key.removeAttribute("aria-label") : key.setAttribute("aria-label", said));
    return false;
  }
  #calm() {
    if (!this.#sure) return;
    const { key, timer } = this.#sure;
    clearTimeout(timer);
    this.#sure = null;
    key.removeAttribute("data-sure");
    /** @type {any} */ (key).calm();
  }

  /** @param {Event} e */
  #press(e) {
    const key = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[data-act]"));
    const event = this.#event;
    const host = event?.host;
    if (!key || !host || this.added.some((el) => el.contains(key))) return;
    const act = /** @type {string} */ (key.dataset.act);
    const li = /** @type {HTMLElement | null} */ (key.closest("li[data-id]"));
    // a pointer's press (detail counts its clicks); the keyboard's is meant for the key that has the focus
    if (li && /** @type {MouseEvent} */ (e).detail && !this.#meant(/** @type {MouseEvent} */ (e), key)) return this.#unmeant(key);
    if (this.#sure && this.#sure.key !== key) this.#calm();
    if (!li) return this.#act(act, key);
    const id = /** @type {string} */ (li.dataset.id);
    if (act === "played" || act === "drop") {
      this.#order.at = -Infinity;
      return host.settle(Number(id), act === "drop");
    }
    const g = host.guests.find((x) => x.id === id);
    if (!g) return;
    if (act === "in") {
      this.#open.add(id); // what they may do is said next
      host.letIn(id);
      if (this.clientWidth < NARROW) this.parts.invite.open = false; // in one column it would stand between the hand and the guests
      part(this, `li[data-id="${id}"] select[name="role"]`)?.focus();
      announce(t("event.in.done", { name: g.name }));
    } else if (act === "away") event.remove(id);
    else if (act === "mute") host.mute(id, !g.muted);
    else if (act === "change") {
      if (!this.#open.delete(id)) this.#open.add(id);
      this.show();
    } else if (act === "take") for (const module of (/** @type {HTMLElement} */ (key.closest("[data-modules]")).dataset.modules ?? "").split(" ")) host.takeBack(id, module);
    else if (act === "hand") {
      const what = part(li, 'select[name="what"]');
      const minutes = Number(part(li, 'select[name="minutes"]').value);
      if (!what.value) return;
      for (const module of what.value.split(" ")) host.hand(id, module, minutes || null);
      announce(t("event.hand.done", { name: g.name, module: what.selectedOptions[0].textContent }));
    } else if (act === "record") host.setRecord(id, !g.record);
    else if (act === "remove" && this.#twice(key, t("event.remove.again", { name: g.name }))) event.remove(id);
  }

  /** The keys that are no guest's and no request's. @param {string} act @param {HTMLElement} key */
  #act(act, key) {
    const event = /** @type {import("./event.js").PageEvent} */ (this.#event);
    const host = /** @type {import("../link/host.js").Host} */ (event.host);
    if (act === "back") return event.takeAllBack();
    if (act === "end") return this.#twice(key, t("event.end.again")) ? event.end() : undefined;
    if (act === "renew") return this.#twice(key, t("event.renew.again")) ? void host.renew().then(() => announce(t("event.invite.new"))) : undefined;
    if (act === "large") {
      this.#back = key;
      return this.#large();
    }
    if (act === "scan") return void this.#scan(key);
    if (act === "sheet") return void shareLink({ title: host.event, url: host.link }).catch(() => {}); // the person closed it
    if (act === "copy") {
      const byHand = () => {
        this.parts.href.focus();
        this.parts.href.select();
        this.#say(t("event.copy.self"));
      };
      if (!(/** @type {any} */ (event).caps.clipboard)) return byHand();
      return void copyText(host.link).then(() => this.#say(t("event.copied")), byHand);
    }
  }

  /** A choice: a role takes effect at once; what and how long are read when Hand over is pressed. @param {HTMLSelectElement} select */
  #choose(select) {
    const id = /** @type {HTMLElement | null} */ (select.closest("li[data-id]"))?.dataset.id;
    if (select.name !== "role" || !id) return;
    this.#event?.host?.setRole(id, select.value, select.value === "listen" ? [] : undefined); // one who only listens has no module
  }

  /** The invite's code as large as the window holds it. */
  #large() {
    const host = this.#event?.host;
    if (host) this.codes?.show({ title: host.event, note: t("event.code.note"), texts: [host.link], closed: () => this.#back?.focus() });
  }

  /** Without internet: a guest's codes read by the camera, then the answer's codes shown to the guest. @param {HTMLElement} key */
  async #scan(key) {
    const host = /** @type {import("../link/host.js").Host} */ (this.#event?.host);
    /** @type {{ codes: string[], id: string } | null} */
    let answer = null;
    const ended = await this.camera?.read({
      title: t("event.scan.title"),
      looking: t("event.scan.looking"),
      take: async (text) => {
        const got = await host.takeCode(text);
        if ("codes" in got) answer = got;
        return "codes" in got ? true : "have" in got ? t("event.scan.have", { have: got.have, of: got.of }) : t("event.scan.other");
      },
    });
    if (!this.#event) return;
    if (!answer) {
      key.focus();
      if (ended && ended in SCAN_WORDS) this.#say(SCAN_WORDS[/** @type {keyof typeof SCAN_WORDS} */ (ended)]);
      return;
    }
    const { codes, id } = /** @type {{ codes: string[], id: string }} */ (answer);
    this.#answering = id;
    this.codes?.show({ title: t("event.answer.title"), note: t("event.answer.note"), texts: codes, closed: () => ((this.#answering = ""), key.focus()) });
  }
}

/** A guest's row. */
const GUEST = () => `<div class="eh-top"><div class="eh-who"><span class="eh-name" translate="no"></span><span class="eh-facts"></span></div><span class="eh-keys">${keyOf("mute", html("event.mute"))}${keyOf("change", html("event.change"))}</span></div>
<ul class="eh-held"></ul>
<div class="eh-more">
  <label class="pd-lib-field"><span>${html("event.role")}</span><select name="role">${ROLE_WORDS.map(([value, key]) => `<option value="${value}">${html(key)}</option>`).join("")}</select></label>
  <label class="pd-lib-field"><span>${html("event.hand.what")}</span><select name="what"></select></label>
  <label class="pd-lib-field"><span>${html("event.hand.time")}</span><select name="minutes">${HAND_MINUTES.map((n) => `<option value="${n}"${n === FIRST_MINUTES ? " selected" : ""}>${n ? html("event.hand.minutes", { n }) : html("event.hand.on")}</option>`).join("")}</select></label>
  ${keyOf("hand", html("event.hand"))}${keyOf("record", html("event.record"))}${keyOf("remove", faces("event.remove", "event.remove.sure"))}
</div>`;

if (!customElements.get("pd-host")) customElements.define("pd-host", PdHost);
