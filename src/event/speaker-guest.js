// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every phone a speaker (0.9, experimental), a guest's part of an event: <pd-speaker>. This device takes part by its person's own tap alone
// ("Use this phone as a speaker"), at its own level, and stops at any time; the host plays, pauses and picks. It says how far off
// it may be, why it is silent, and what the host's microphone found, which its person takes or leaves.
//   mount({ guest, rig, say }), unmount()   src/event/parts.js

import { gainOf, named, say as units } from "@chethandvg/design-system";
import { compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { makeSound, screenAwake, startFromTap } from "../device.js";
import { att, html, joined, t } from "../text.js";
import { because, whyOf } from "../why.js";
import "../delay.js";
import { SPEAKER_WHY, sayOff } from "./speaker-words.js";
import { GuestSpeaker } from "./speakers.js";
import { Voice } from "./voice.js";

class PdSpeaker extends HTMLElement {
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {{ guest: import("../link/guest.js").Guest, say: (text: string) => void } | null} */
  #x = null;
  /** @type {GuestSpeaker | null} */
  speaker = null;
  /** @type {AudioContext | null} */
  #ctx = null;
  #busy = false;
  #awake = screenAwake();
  #told = "";
  /** Its check tone was told. */
  #toned = false;

  /** @param {{ guest: import("../link/guest.js").Guest, rig: any, say: (text: string) => void }} x */
  mount(x) {
    this.#x = x;
    this.innerHTML = `<section class="pd-sp" ${att("aria-label", "speaker.name")} hidden name="room">
  <h3 class="pd-sp-title">${html("speaker.name")}</h3>
  <p class="pd-sp-note">${html("speaker.guest.about")}</p>
  <div class="pd-sp-keys"><button type="button" class="pd-key" name="toggle" aria-pressed="false">${html("speaker.guest.use")}</button><pd-delay name="lateness"></pd-delay></div>
  <p name="stands"></p>
  <div class="pd-sp" name="body" hidden>
    <dj-fader name="gain" flat scale="gain" value="0.5" default="0.5" detent ${att("label", "speaker.level")}></dj-fader>
    <button type="button" class="pd-key" name="again" hidden>${html("speaker.again")}</button>
  </div>
  <div class="pd-sp-keys" name="found" hidden><p name="offer"></p><button type="button" class="pd-key" name="take">${html("speaker.guest.take")}</button><button type="button" class="pd-key" name="leave">${html("speaker.guest.leave")}</button></div>
</section>`;
    const p = (this.parts = named(this));
    this.speaker = new GuestSpeaker({ guest: x.guest, row: x.guest.row });
    this.speaker.addEventListener("change", () => this.#show());
    p.lateness.mount({ row: x.guest.row, start: () => this.#sound() });
    p.toggle.addEventListener("click", () => this.#toggle());
    p.gain.addEventListener("input", () => this.speaker?.voice && (this.speaker.voice.level = gainOf(p.gain.value)));
    p.again.addEventListener("click", () => this.#ctx && startFromTap(this.#ctx));
    p.take.addEventListener("click", () => {
      const ok = this.speaker?.take();
      p.toggle.focus();
      this.#x?.say(t(ok ? "speaker.guest.taken" : "speaker.guest.out"));
    });
    p.leave.addEventListener("click", () => {
      if (this.speaker) this.speaker.add = null;
      p.toggle.focus();
      this.#show();
    });
    this.#show();
  }

  unmount() {
    this.speaker?.close();
    this.speaker = null;
    this.#awake.set(false);
    this.#ctx?.close();
    this.#ctx = null;
    this.#x = null;
    this.replaceChildren();
    this.parts = {};
  }

  /** This page's sound: made and started by the press. */
  async #sound() {
    const ctx = (this.#ctx ??= makeSound());
    if (!(await startFromTap(ctx))) throw because(SPEAKER_WHY.stopped);
    return { ctx, level: gainOf(this.parts.gain?.value ?? 0.5) };
  }

  async #toggle() {
    const { speaker, parts: p } = this;
    if (!speaker || this.#busy) return;
    if (speaker.on) {
      speaker.leave();
      return this.#x?.say(t("speaker.guest.stopped"));
    }
    this.#busy = true;
    try {
      const sound = this.#sound(); // first, while the tap still counts
      const [{ ctx }, wasm] = await Promise.all([sound, compileEngine()]);
      const voice = await Voice.open({ ctx, wasm, row: speaker.row, clock: speaker.guest.clock });
      if (this.speaker !== speaker || !speaker.offered) return voice.end();
      voice.level = gainOf(p.gain.value);
      speaker.join(voice);
      this.#x?.say(t("speaker.guest.on"));
    } catch (err) {
      const said = t("speaker.nosound", { why: whyOf(err) });
      if (p.stands) p.stands.textContent = said;
      this.#x?.say(said);
    } finally {
      this.#busy = false;
    }
  }

  #show() {
    const { speaker, parts: p } = this;
    if (!speaker || !p.toggle) return;
    const { on, offered, voice, sound, add, why } = speaker;
    p.room.hidden = !offered && !on && !why;
    p.toggle.disabled = !offered && !on;
    p.toggle.setAttribute("aria-pressed", String(on));
    p.toggle.textContent = t(on ? "speaker.guest.stop" : "speaker.guest.use");
    p.body.hidden = !on;
    p.again.hidden = voice?.state !== "stopped";
    this.#awake.set(on && voice?.state === "playing");
    p.found.hidden = add === null;
    if (add !== null) p.offer.textContent = t(add < 0 ? "speaker.guest.early" : "speaker.guest.late", { time: sayOff(Math.abs(add)) });
    const said = this.#standing(speaker);
    if (p.stands.textContent !== said) p.stands.textContent = said;
    // the reader hears what changed, not each step of a count
    const tone = on && performance.now() < speaker.tone;
    if (tone && !this.#toned) this.#x?.say(said);
    this.#toned = tone;
    if (tone) return;
    const state = !on ? why : why || (speaker.have < 1 ? "fetching" : (voice?.state ?? ""));
    if (state !== this.#told && (on || why) && sound) this.#x?.say(said);
    this.#told = state;
  }

  /** @param {GuestSpeaker} speaker */
  #standing({ on, why, voice, sound, have, tone }) {
    const said = Object.hasOwn(SPEAKER_WHY, why) ? SPEAKER_WHY[/** @type {keyof typeof SPEAKER_WHY} */ (why)] : "";
    if (!on) return said;
    if (performance.now() < tone) return t("speaker.guest.tone");
    if (!sound) return t("speaker.waits");
    if (said) return said;
    if (have < 1) return t("speaker.fetching", { share: units.share(have) });
    if (!voice || voice.state === "stopped") return SPEAKER_WHY.stopped;
    const { ms, checked, why: most } = voice.own;
    return joined([t(voice.state === "playing" ? "speaker.playing" : voice.state === "unsure" ? "speaker.silent" : "speaker.ready"), Number.isFinite(ms) && t("speaker.near", { time: sayOff(ms) }), most !== "" ? SPEAKER_WHY[most] : voice.gain > 0 ? !checked && SPEAKER_WHY.unchecked : SPEAKER_WHY.down], "kit.sentences.stopped");
  }
}

customElements.define("pd-speaker", PdSpeaker);
