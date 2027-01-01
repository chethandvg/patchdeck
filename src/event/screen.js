// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// <pd-together>: what stands in the sheet Play together (together.js), fetched with the first tap on its key. It only shows and
// asks: the host of src/link/ decides and does. Three pages in one sheet:
//   home     who wants in (Let in, Not now), the code for a friend's camera, who plays what, the songs asked for
//   friend   one friend: Mute, Take it back, Send out; another part, or the whole desk; whether they may keep the recordings
//   more     joining without internet (their code, then this screen's answer), your own name, a new code and link, every phone a
//            speaker (parts.js), how the devices find each other, and Stop
// A list that moved by itself takes no pointer's press for SETTLE_MS: it was meant for what stood there before.

import { announce, named } from "@chethandvg/design-system";
import { copyText, keepEvent, keptEvent, shareLink } from "../device.js";
import { icon } from "../icons.js";
import { LEARNS, MOST_NAME } from "../link/words.js";
import { plain } from "../link/message.js";
import { partIcon, partWords, partsOf } from "../parts.js";
import { qrOf } from "../qr.js";
import { CodeView, QrCamera, paintCode } from "../qr-view.js";
import { tabRule } from "../tabs.js";
import { faceOf } from "../together.js";
import { esc, html, list, t, words } from "../text.js";
import { whyOf } from "../why.js";
import { HOST_PARTS } from "./parts.js";
import { doesWords, modulesOf, partsHeld } from "./picks.js";
import "./screen.css";

/** @typedef {import("./event.js").GuestInfo} GuestInfo */

const SETTLE_MS = 400;
/** A friend's way there and back of more than this (ms) is said: their hits come late. */
const LATE_MS = 120;
/** Why the camera read no code (qr-view.js, Ended). */
const SCAN_WORDS = words({ denied: "event.scan.denied", failed: "event.scan.failed", reader: "share.reader.failed" });

/** @param {string} act @param {string} face markup @param {string} [more] */
const keyOf = (act, face, more = "") => `<button type="button" class="pd-key" data-act="${act}" ${more}>${face}</button>`;
/** Writes markup only where it differs, so a list that stays the same keeps its keys and the focus. @param {any} el @param {string} markup */
const fill = (el, markup) => {
  if (el.was === markup) return;
  const act = el.contains(document.activeElement) ? [.../** @type {HTMLElement} */ (document.activeElement).attributes].filter((a) => a.name.startsWith("data-")).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join("") : "";
  el.innerHTML = el.was = markup;
  if (act) (el.querySelector(act) ?? el.closest("dialog")?.querySelector("h2"))?.focus({ preventScroll: true });
};

export class PdTogether extends HTMLElement {
  /** @type {any} what together.js gives */
  #o = null;
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {"home" | "friend" | "more"} */
  page = "home";
  /** The friend whose page stands. */
  #who = "";
  #moved = -Infinity;
  #code = "";
  /** @type {QrCamera | null} */
  camera = null;
  /** @type {CodeView | null} */
  codes = null;
  /** The friend the answer's codes are shown to. */
  #answering = "";
  /** The parts of other features, for as long as an event runs. @type {any[]} */
  added = [];
  /** @type {any} the event they belong to */
  #with = null;

  /** @param {any} o */
  mount(o) {
    this.#o = o;
    const { event, rig, sheet, caps } = o;
    this.innerHTML = `<div class="pd-roll">
  <div class="pt-home" name="home">
    <ul class="pt-list" name="waits" aria-label="${esc(t("event.waiting"))}"></ul>
    <div class="pt-code"><canvas name="code" role="img" aria-label="${esc(t("together.code"))}"></canvas><p name="how">${html("together.how")}</p></div>
    <p class="pd-say pt-wrong" name="wrong"></p>
    <p class="pd-say pt-wrong" name="note" role="status"></p>
    <div class="pt-who"><div class="pd-tiles" name="seats"></div><ul class="pt-list" name="asks" aria-label="${esc(t("event.requests"))}"></ul><p class="pd-say" name="hearing"></p></div>
  </div>
  <div class="pd-page" name="friend" hidden></div>
  <div class="pd-page" name="more" hidden>
    <div class="pd-field"><span class="dj-label">${html("together.offline")}</span><p class="pd-say">${html(caps.camera ? "event.scan.how" : "event.scan.none")}</p>${caps.camera ? keyOf("scan", html("event.scan")) : ""}</div>
    <label class="pd-field"><span class="dj-label">${html("together.me")}</span><input class="pd-input" name="me" type="text" maxlength="${MOST_NAME}" autocomplete="nickname" spellcheck="false"></label>
    <div class="pt-speakers" name="speakers"></div>
    <div class="pd-field"><span class="dj-label">${html("together.renew.name")}</span><p class="pd-say">${html("together.renew.how")}</p>${keyOf("renew", html("together.renew"))}</div>
    <details class="pt-learns"><summary>${html("together.learns")}</summary><p>${LEARNS.relays}</p><p>${LEARNS.stun}</p><p>${LEARNS.host}</p></details>
    ${keyOf("end", html("together.end"))}
  </div>
</div>
<footer class="pd-sheet-foot"><button type="button" class="pd-key" data-act="link" name="link">${html("together.link")}</button><button type="button" class="pd-key" data-act="turn" name="turn"></button></footer>`;
    const p = (this.parts = named(this));
    p.head = sheet.querySelector("h2");
    p.me.value = String(keptEvent().name ?? "");
    p.me.addEventListener("change", () => {
      const name = plain(p.me.value, MOST_NAME);
      keepEvent({ event: "", name });
      if (event.host) event.host.name = name;
    });
    const app = document.querySelector(".pd") ?? document.body;
    this.camera = new QrCamera(app);
    this.codes = new CodeView(app);
    this.addEventListener("click", (e) => this.#press(e));
    event.addEventListener("change", () => this.show());
    rig.addEventListener("change", () => sheet.open && this.show());
    document.addEventListener("dj-themechange", () => this.#paint());
    setInterval(() => sheet.open && this.show(), 1000); // how the relays stand and how far a friend is, drawn anew
  }

  /** Back to the first page, for the next time it opens. */
  home() {
    this.page = "home";
    if (this.parts.note) this.parts.note.textContent = "";
    if (this.#o) this.show();
  }

  /** @param {"home" | "friend" | "more"} page @param {string} [who] */
  turn(page, who = "") {
    Object.assign(this, { page });
    this.#who = who;
    this.show();
    this.parts.head.focus({ preventScroll: true });
    /** @type {HTMLElement} */ (this.querySelector(".pd-roll")).scrollTop = 0;
  }

  // --- what it shows ------------------------------------------------------------------------------------------

  /** Everything as it stands now. */
  show() {
    const { event, rig } = this.#o;
    const { host } = event;
    const p = this.parts;
    this.#features();
    /** @type {GuestInfo[]} */
    const guests = host?.guests ?? [];
    const friend = guests.find((g) => g.id === this.#who);
    if (this.page === "friend" && !friend) this.page = "home"; // they left
    const title = this.page === "friend" && friend ? friend.name : t(this.page === "more" ? "together.more" : "together.name");
    if (p.head.textContent !== title) p.head.textContent = title;
    for (const name of ["home", "friend", "more"]) p[name].hidden = this.page !== name;
    p.link.hidden = this.page !== "home";
    fill(p.turn, html(this.page === "home" ? "together.more" : "sheet.back"));
    if (this.page === "friend" && friend) return this.#friend(friend);

    const waiting = guests.filter((g) => g.state === "waiting");
    const inside = guests.filter((g) => g.state !== "waiting");
    const was = [p.waits, p.seats, p.asks].map((el) => el.childElementCount).join();
    fill(p.waits, waiting.map((g) => `<li>${faceOf(g)}<span translate="no">${esc(t("together.wants", { name: g.name }))}</span>${keyOf("in", html("event.in"), `data-id="${g.id}" data-main`)}${keyOf("away", html("together.notnow"), `data-id="${g.id}"`)}</li>`).join(""));
    const offers = host?.picks?.offers() ?? [];
    fill(p.seats, inside.map((g) => `<button type="button" class="pd-cap" data-act="friend" data-id="${g.id}"><span>${faceOf(g)}<b translate="no">${esc(g.name)}</b><small>${esc(g.state === "away" ? t("together.away") : g.muted ? t("together.muted") : doesWords(g))}</small></span></button>`).join("") + offers.filter((/** @type {any} */ o) => o.free).map((/** @type {any} */ o) => `<div class="pt-seat">${partIcon(o.part)}${esc(partWords(o.part))}<small>${html("together.free")}</small></div>`).join(""));
    const asked = (host?.requests ?? []).filter((/** @type {any} */ r) => !r.played);
    fill(p.asks, asked.map((/** @type {any} */ r) => `<li><span><b translate="no">${esc(r.title)}</b><small>${esc(t("together.asked.by", { name: r.by }))}${r.votes > 1 ? `, ${esc(t("event.votes", { n: r.votes }))}` : ""}</small></span>${keyOf("find", html("together.find"), `data-ask="${r.id}"`)}${keyOf("played", html("together.done"), `data-ask="${r.id}"`)}</li>`).join(""));
    if (was !== [p.waits, p.seats, p.asks].map((el) => el.childElementCount).join()) this.#moved = performance.now();
    this.toggleAttribute("data-met", guests.length > 0);
    p.hearing.textContent = this.#hearing(inside);
    p.wrong.textContent = this.#wrong();
    const code = host?.code ?? "";
    if (code !== this.#code) {
      this.#code = code;
      this.#paint();
    }
    // the friend the codes were shown to has read them
    if (this.#answering && guests.some((g) => g.id === this.#answering && g.state !== "away")) {
      this.#answering = "";
      this.codes?.close();
    }
  }

  /** The code, in the colours worn now. */
  #paint() {
    const { code } = this.parts;
    code.toggleAttribute("data-none", !this.#code);
    if (!this.#code) return;
    const qr = qrOf(this.#code);
    if (!("error" in qr)) paintCode(code, qr);
  }

  /** What keeps friends from coming, or from being heard; "" for nothing. */
  #wrong() {
    const { event, rig, caps } = this.#o;
    if (event.state === "off") return event.why;
    if (event.state === "starting") return t("together.starting");
    const f = event.host?.finding;
    if (f && !f.good) return t(!f.no.length ? "together.finding" : f.no.every((/** @type {string} */ w) => w === "invalid") ? "event.find.clock" : caps.camera ? "together.nonet" : "together.nonet.nocamera");
    return rig.sound ? "" : t("together.nosound");
  }

  /** Who hears the music on their own device, where one who wants it does not. @param {GuestInfo[]} guests */
  #hearing(guests) {
    const held = tabRule(this.#o.rig, "mix");
    const full = guests.filter((g) => g.sound === "full").map((g) => g.name);
    return held || (full.length ? t("event.hears.full", { n: full.length, names: list(full) }) : "");
  }

  /** One friend's page. @param {GuestInfo} g */
  #friend(g) {
    const { rig } = this.#o;
    const has = partsHeld(g);
    const whole = g.role === "cohost";
    const late = g.trip !== null && g.trip > LATE_MS;
    const parts = partsOf(/** @type {any} */ (rig.setup)).filter((part) => modulesOf(rig, part).length);
    const press = (/** @type {boolean} */ on) => `aria-pressed="${on}"`;
    fill(this.parts.friend, `<p class="pt-does">${faceOf(g)}<span>${has.length || whole ? esc(t("together.plays.now", { part: doesWords(g) })) : html("together.listens.now")}</span></p>
${late ? `<p class="pd-say">${html("together.late")}</p>` : ""}
<div class="pd-three">${keyOf("mute", html(g.muted ? "together.unmute" : "together.mute"), press(g.muted))}${keyOf("back", html("together.back.take"), has.length || whole ? "" : "disabled")}${keyOf("out", html("together.out"))}</div>
<h3>${html("together.give")}</h3>
<div class="pd-tiles">${parts.map((part) => `<button type="button" class="pd-cap" data-act="give" data-part="${esc(part)}" ${press(!whole && has.includes(part))}><span>${partIcon(part)}${esc(partWords(part))}</span></button>`).join("")}<button type="button" class="pd-cap" data-act="whole" ${press(whole)}><span>${icon("controller")}${html("together.whole")}</span></button></div>
<div class="pd-field">${keyOf("record", html("together.record"), press(g.record))}<p class="pd-say">${html("together.record.how")}</p></div>`);
  }

  // --- what a hand does ---------------------------------------------------------------------------------------

  /** @param {MouseEvent} e */
  #press(e) {
    const key = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("[data-act]"));
    const { event, find, sheet } = this.#o;
    if (!key || this.added.some((el) => el.contains(key))) return;
    const { act, id = "", ask, part } = key.dataset;
    if ((id || ask) && e.detail && performance.now() - this.#moved < SETTLE_MS) return; // meant for what stood there before
    const { host } = event;
    if (act === "turn") return this.turn(this.page === "home" ? "more" : "home");
    if (act === "friend") return this.turn("friend", id);
    if (!host) return;
    if (act === "link") return this.#send(host);
    if (act === "in") return void host.letIn(id);
    if (act === "away") return event.remove(id);
    if (ask) {
      const asked = host.requests.find((/** @type {any} */ r) => r.id === Number(ask));
      if (act === "find" && asked) find(asked.title);
      host.settle(Number(ask), act !== "find");
      return;
    }
    if (act === "scan") return void this.#scan(host);
    if (act === "renew") return void host.renew().then(() => announce(t("together.renewed")));
    if (act === "end") {
      event.end();
      return sheet.close();
    }
    const who = this.#who;
    const g = host.guests.find((/** @type {GuestInfo} */ x) => x.id === who);
    if (!g) return;
    if (act === "mute") host.mute(who, !g.muted);
    else if (act === "back") host.setRole(who, "listen", []);
    else if (act === "out") {
      event.remove(who);
      this.turn("home");
    } else if (act === "whole") host.setRole(who, g.role === "cohost" ? "listen" : "cohost", []);
    else if (act === "give") this.#give(host, g, /** @type {string} */ (part));
    else if (act === "record") host.setRecord(who, !g.record);
  }

  /** A part in a friend's hands, or out of them. @param {any} host @param {GuestInfo} g @param {string} part */
  #give(host, g, part) {
    const ids = modulesOf(this.#o.rig, part);
    const held = partsHeld(g);
    const rest = g.role === "play" ? g.modules.map((m) => m.id).filter((id) => !ids.includes(id)) : [];
    const all = held.includes(part) ? rest : [...rest, ...ids];
    host.setRole(g.id, all.length ? "play" : "listen", all);
  }

  /** The link, by the device's own way to send one, else copied. @param {any} host */
  #send(host) {
    const { caps, together } = this.#o;
    const sent = () => (together.sent = true);
    if (caps.shareSheet) return void shareLink({ title: t("together.invite"), url: host.link }).then(sent, (err) => err?.name !== "AbortError" && this.#copy(host, sent)); // closed by the person: nothing was sent
    void this.#copy(host, sent);
  }

  /** @param {any} host @param {() => void} sent */
  async #copy(host, sent) {
    const { note } = this.parts;
    sent();
    try {
      await copyText(host.link);
      note.textContent = t("together.copied");
    } catch {
      // no clipboard here: it stands to be copied by hand
      note.innerHTML = `${html("together.copy.self")}<input class="pd-input" type="text" readonly translate="no" value="${esc(host.link)}">`;
      note.querySelector("input").select();
    }
  }

  /** Without internet: a friend's codes read by the camera, then the answer's codes shown to them. @param {any} host */
  async #scan(host) {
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
    if (!this.#o.event.host) return;
    if (!answer) return ended && ended in SCAN_WORDS ? announce(SCAN_WORDS[/** @type {keyof typeof SCAN_WORDS} */ (ended)]) : undefined;
    const { codes, id } = /** @type {{ codes: string[], id: string }} */ (answer);
    this.#answering = id;
    this.codes?.show({ title: t("event.answer.title"), note: t("event.answer.note"), texts: codes, closed: () => (this.#answering = "") });
  }

  // --- what other features add (parts.js) ---------------------------------------------------------------------

  /** The other features' parts; others for the tests. */
  static parts = HOST_PARTS;

  /** They come with an event and go with it. */
  #features() {
    const { event, rig } = this.#o;
    const host = event.on ? event.host : null;
    if (host === this.#with) return;
    for (const el of this.added.splice(0)) (el.unmount?.(), el.remove());
    this.#with = host;
    if (!host) return;
    for (const { tag, load } of PdTogether.parts) {
      load().then(
        () => {
          if (this.#with !== host) return; // it ended meanwhile
          const el = /** @type {any} */ (document.createElement(tag));
          this.parts.speakers.append(el);
          this.added.push(el);
          el.mount({ host, rig, get sound() { return rig.sound; }, say: announce });
        },
        (err) => console.warn("Patchdeck: a part of Play together did not load:", whyOf(err)),
      );
    }
  }
}
if (!customElements.get("pd-together")) customElements.define("pd-together", PdTogether);
