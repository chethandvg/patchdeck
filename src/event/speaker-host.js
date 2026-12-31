// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every phone a speaker (0.9, experimental), the host's part of an event: <pd-speakers>. All it does is speakers.js's; this is its face:
// the switch that opens it, what is picked and sent ahead (rig.finished, main.js: a deck's track, a take, the Library's; the host is told
// that handing music on needs the right to do so), Play, Pause and the jumps for every device at one moment, each device's
// own word on how far off it may be, and the check with the host's microphone or by ear.
//   mount({ host, rig, sound, say }), unmount()   src/event/parts.js

import { gainOf, named, say as units } from "@chethandvg/design-system";
import { whyClosed } from "../inputs.js";
import { att, both, esc, html, joined, t } from "../text.js";
import { sayMB } from "../units.js";
import { whyOf } from "../why.js";
import "../delay.js";
import { openEar } from "../ear.js";
import { APART_MS, OWN_MS, STAY_MS } from "./follow.js";
import { PICKED, SPEAKER_WHY, sayOff } from "./speaker-words.js";
import { HostSpeakers, UNCHECKED } from "./speakers.js";
import { HERE, Voice } from "./voice.js";

/** The jumps (s). */
const JUMP = 10;
/** The most the microphone is heard in one check (s): one of the most devices of any row, and the way there. */
const MOST_HEARD = 60;
/** The list of devices is drawn at most this often (ms): each tells how it stands once a second. */
const DRAW_MS = 250;

const why = (/** @type {string} */ code) => (Object.hasOwn(SPEAKER_WHY, code) ? SPEAKER_WHY[/** @type {keyof typeof SPEAKER_WHY} */ (code)] : "");

/** How one device stands, in words. @param {import("./speakers.js").Speaker} s */
const standing = (s) => {
  const near = s.error === null ? "" : t("speaker.near", { time: sayOff(s.error) });
  if (s.have < 1) return s.why && Object.hasOwn(PICKED, s.why) ? why(s.why) : t("speaker.fetching", { share: units.share(s.have) });
  return joined([t(s.sounding ? "speaker.playing" : s.why && s.why !== UNCHECKED ? "speaker.silent" : "speaker.ready"), near, s.why && why(s.why)], "kit.sentences.stopped");
};

class PdSpeakers extends HTMLElement {
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {{ host: import("../link/host.js").Host, rig: any, sound: any, say: (text: string) => void } | null} */
  #x = null;
  /** @type {HostSpeakers | null} */
  speakers = null;
  /** @type {any} */
  #sound = null;
  #drawn = 0;
  /** @type {any} */
  #later = 0;
  #listed = "";
  #busy = false;

  /** @param {{ host: import("../link/host.js").Host, rig: any, sound: any, say: (text: string) => void }} x */
  mount(x) {
    this.#x = x;
    const { host, rig } = x;
    this.innerHTML = `<section class="pd-sp" ${att("aria-label", "speaker.name")}>
  <h3 class="pd-sp-title">${html("speaker.name")}</h3>
  <p class="pd-sp-note">${html("speaker.about", { apart: sayOff(APART_MS) })}</p>
  <div class="pd-sp-keys"><button type="button" class="pd-key" name="toggle" aria-pressed="false">${html("speaker.open")}</button><pd-delay name="lateness"></pd-delay></div>
  <div class="pd-sp" name="body" hidden>
    <label class="pd-sp">${html("speaker.pick")}<select name="pick"></select></label>
    <p class="pd-sp-note">${html("speaker.rights")}</p>
    <div class="pd-sp-keys"><button type="button" class="pd-key" name="send">${html("speaker.send")}</button></div>
    <p name="sent"></p>
    <div class="pd-sp-keys" role="group" ${att("aria-label", "speaker.all")}>
      <button type="button" class="pd-key" name="play" disabled>${html("speaker.play")}</button>
      <button type="button" class="pd-key" name="start" disabled>${html("speaker.start")}</button>
      <button type="button" class="pd-key" name="back" disabled>${html("speaker.back", { v: JUMP })}</button>
      <button type="button" class="pd-key" name="on" disabled>${html("speaker.on", { v: JUMP })}</button>
      <span class="pd-sp-place" name="place"></span>
    </div>
    <dj-fader name="gain" flat scale="gain" value="0.5" default="0.5" detent ${att("label", "speaker.level")}></dj-fader>
    <ul class="pd-sp-list" name="devices" ${att("aria-label", "speaker.devices")}></ul>
    <div class="pd-sp-keys" role="group" ${att("aria-label", "speaker.check")}>
      <button type="button" class="pd-key" name="mic">${html("speaker.check.mic")}</button>
      <button type="button" class="pd-key" name="ear">${html("speaker.check.ear")}</button>
    </div>
    <p class="pd-sp-note">${html("speaker.check.about", { limit: sayOff(OWN_MS), stay: sayOff(STAY_MS) })}</p>
    <p name="heard"></p>
  </div>
</section>`;
    const p = (this.parts = named(this));
    this.speakers = new HostSpeakers({ host, row: host.row, name: t("speaker.own") });
    this.speakers.addEventListener("change", () => this.#draw());
    p.lateness.mount({ row: host.row, start: () => this.#start() });
    p.toggle.addEventListener("click", () => this.#toggle());
    p.pick.addEventListener("pointerdown", () => this.#choices());
    p.pick.addEventListener("focus", () => this.#choices());
    p.send.addEventListener("click", () => this.#send());
    p.play.addEventListener("click", () => this.speakers?.play(!this.speakers.word.on));
    p.start.addEventListener("click", () => this.speakers?.jump(0));
    p.back.addEventListener("click", () => this.speakers?.jump(this.speakers.place - JUMP));
    p.on.addEventListener("click", () => this.speakers?.jump(this.speakers.place + JUMP));
    p.gain.addEventListener("input", () => this.speakers?.voice && (this.speakers.voice.level = gainOf(p.gain.value)));
    p.mic.addEventListener("click", () => this.#check(true));
    p.ear.addEventListener("click", () => this.#check(false));
    rig.addEventListener("change", this.#choices);
    this.#choices();
    this.#show();
  }

  unmount() {
    clearTimeout(this.#later);
    this.#later = 0;
    this.#x?.rig.removeEventListener("change", this.#choices);
    this.speakers?.close();
    this.speakers = null;
    this.#x = null;
    this.replaceChildren();
    this.parts = {};
  }

  /** The page's sound; a press may start it. */
  #start() {
    const { rig, sound } = /** @type {any} */ (this.#x);
    return Promise.resolve(rig.sound ?? sound ?? rig.finished.start());
  }

  /** @param {string} text */
  #tell(text) {
    if (this.parts.sent) this.parts.sent.textContent = text;
    this.#x?.say(text);
  }

  async #toggle() {
    const { speakers } = this;
    if (!speakers || this.#busy) return;
    if (speakers.open) {
      const { astray } = speakers;
      speakers.end();
      return this.#tell(astray.length ? t("speaker.closed.away", { n: astray.length, names: both(astray) }) : t("speaker.closed"));
    }
    if (speakers.held) return this.#tell(speakers.held);
    this.#busy = true;
    try {
      const { ctx, wasm } = (this.#sound = await this.#start()); // while the press still counts
      const voice = await Voice.open({ ctx, wasm, row: speakers.row, clock: HERE });
      if (this.speakers !== speakers || speakers.held) return voice.end(); // the event ended, or a tab input opened meanwhile
      voice.level = gainOf(this.parts.gain.value);
      speakers.start(voice);
      this.#tell(t("speaker.opened"));
    } catch (err) {
      this.#tell(t("speaker.nosound", { why: whyOf(err) }));
    } finally {
      this.#busy = false;
    }
  }

  /** What can be picked now: files alone. The choice stays where it can. */
  #choices = () => {
    const { pick } = this.parts;
    const list = this.#x?.rig.finished?.list() ?? [];
    const now = JSON.stringify(list);
    if (!pick || now === this.#listed) return;
    this.#listed = now;
    const was = pick.value;
    const group = (/** @type {string} */ kind, /** @type {string} */ label) => {
      const some = list.map((/** @type {any} */ x, /** @type {number} */ i) => [x, i]).filter((/** @type {any[]} */ [x]) => x.kind === kind);
      return some.length ? `<optgroup label="${esc(label)}">${some.map((/** @type {any[]} */ [x, i]) => `<option translate="no" value="${esc(`${x.kind} ${x.id}`)}" data-at="${i}">${x.letter ? html("speaker.deck", { deck: x.letter, name: x.name }) : esc(x.name)}</option>`).join("")}</optgroup>` : "";
    };
    pick.innerHTML = group("deck", t("speaker.decks")) + group("take", t("speaker.takes")) + group("track", t("speaker.tracks")) || `<option value="">${html("speaker.nothing")}</option>`;
    if ([...pick.options].some((o) => o.value === was)) pick.value = was;
  };

  async #send() {
    const { speakers, parts: p } = this;
    const what = this.#x?.rig.finished?.list()[Number(p.pick.selectedOptions[0]?.dataset.at ?? -1)];
    if (!speakers || !what || this.#busy) return void (what || this.#tell(t("speaker.nothing")));
    this.#busy = true;
    p.send.disabled = true;
    try {
      this.#tell(t("speaker.reading", { name: what.name }));
      const decoded = await this.#x?.rig.finished.read(what);
      if (this.speakers !== speakers || !speakers.open) return;
      const no = await speakers.pick(what.name, decoded);
      if (no === "late") return;
      this.#tell(no ? PICKED[/** @type {keyof typeof PICKED} */ (no)] : t("speaker.sent", { name: what.name, size: sayMB(speakers.sound?.bytes ?? 0) }));
    } catch (err) {
      const said = whyOf(err); // a whole sentence for the person stands by itself
      this.#tell(/** @type {any} */ (err)?.plain ? said : t("speaker.unread", { name: what.name, why: said }));
    } finally {
      this.#busy = false;
      p.send.disabled = false;
    }
  }

  /** @param {boolean} listen With the microphone, asked for by this press alone; else by ear. A press while a check is under way ends it. */
  async #check(listen) {
    const { speakers, parts: p } = this;
    if (!speakers?.voice) return;
    if (speakers.checking) return speakers.stopCheck();
    const { ctx, wasm } = this.#sound;
    this.#hear(t(listen ? "speaker.check.now" : "speaker.check.listen"));
    try {
      const whole = await speakers.check(listen ? (signal) => openEar({ ctx, wasm, row: speakers.row, most: MOST_HEARD, signal }) : null);
      if (!whole) return this.#hear(t("speaker.check.stopped"));
    } catch (err) {
      return this.#hear(whyClosed(err));
    }
    const { found } = speakers;
    if (!listen || !found || !p.heard) return;
    const [own, ...others] = found;
    if (own.late === null) return this.#hear(t("speaker.check.deaf"));
    const missing = others.filter((f) => f.late === null).map((f) => f.name);
    const lines = others.filter((f) => f.late !== null).map((f) => t(/** @type {number} */ (f.late) < 0 ? "speaker.check.early" : "speaker.check.late", { name: f.name, time: sayOff(Math.abs(/** @type {number} */ (f.late))) }));
    this.#hear(joined([...lines, missing.length > 0 && t("speaker.check.missing", { n: missing.length, names: both(missing) }), lines.length > 0 && t("speaker.check.offered"), !others.length && t("speaker.check.alone")], "kit.sentences.stopped"));
  }
  /** @param {string} text */
  #hear(text) {
    if (this.parts.heard) this.parts.heard.textContent = text;
    this.#x?.say(text);
  }

  /** Draws soon: many changes at once are one drawing. */
  #draw() {
    if (this.#later) return;
    this.#later = setTimeout(() => {
      this.#later = 0;
      this.#show();
    }, Math.max(0, DRAW_MS - (performance.now() - this.#drawn)));
  }

  #show() {
    const { speakers, parts: p } = this;
    if (!speakers || !p.toggle) return;
    this.#drawn = performance.now();
    const { sound, word, open, packing, checking } = speakers;
    p.toggle.setAttribute("aria-pressed", String(open));
    p.toggle.textContent = t(open ? "speaker.close" : "speaker.open");
    p.body.hidden = !open;
    p.play.textContent = t(word.on ? "speaker.pause" : "speaker.play");
    for (const key of ["play", "start", "back", "on"]) p[key].disabled = !sound || checking;
    p.mic.textContent = t(checking ? "speaker.check.stop" : "speaker.check.mic"); // the key that began it ends it
    p.ear.disabled = checking;
    p.place.textContent = packing !== null ? t("speaker.packing", { share: units.share(packing) }) : sound ? t("speaker.place", { at: units.time(speakers.place), of: units.time(speakers.seconds) }) : "";
    const rows = speakers.list.map((s) => `<li><b translate="no">${esc(s.name)}</b><span>${esc(sound ? standing(s) : t("speaker.waits"))}</span></li>`).join("");
    if (p.devices.innerHTML !== rows) p.devices.innerHTML = rows;
  }
}

customElements.define("pd-speakers", PdSpeakers);
