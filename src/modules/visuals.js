// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The visuals of level 7 (DESIGN.md section 8): a picture drawn from the same three readings as the rest of the
// desk (picture.js), within the brief's flashing limits.
//   <dj-visuals module="visuals">  the picture, Picture (Rings, Field, Ribbons), Strength, Source (Master or a deck:
//                                  the deck's channel where it has a strip, so the picture follows the hands on
//                                  it), Full screen, and Second screen: a window of its own (screen.html) fed with
//                                  the source's readings, placed on the other screen where the browser can place a
//                                  window there, else a window to drag; each said in words where it cannot be.
// <pd-picture> draws a Picture once a frame while it is on screen, from what its `feed` gives; the second screen
// uses it too.
import { DjModule, announce, clock, ownSeeds, shade, slot, surface, tone, unwatch, watch } from "@chethandvg/design-system";
import { READING_STRIDE } from "@chethandvg/web-audio-kit/table.js";
import { capabilities } from "../device.js";
import { moduleWords } from "../names.js";
import { PRESETS, PRESET_NAMES, Picture } from "../picture.js";
import { HEADS } from "../rig.js";
import { att, esc, pageAddress, t } from "../text.js";
import { whyOf } from "../why.js";
import "./visuals.css";

/** The kit's drawing helpers, for the picture. */
const PAINT = { shade, tone, slot };
const SILENT = Object.freeze({ low: 0, mid: 0, high: 0 });
/** The channel of the second screen. */
export const SCREEN_CHANNEL = "patchdeck-screen";

/**
 * What the picture shows now, and from where (another preset or source cross-fades).
 * @typedef {{ light: { low: number, mid: number, high: number }, beat: number, preset: string, strength: number, reduced: boolean, source: string, on?: boolean }} Feed
 */

/** A picture on a canvas, drawn once a frame while it is on screen; only a frame that differs is drawn. */
export class PdPicture extends HTMLElement {
  picture = new Picture();
  /** @type {null | ((seconds: number) => Feed | null)} */
  feed = null;
  /** @type {any} */
  sf = null;

  connectedCallback() {
    if (!this.sf) {
      this.innerHTML = "<canvas></canvas>";
      this.setAttribute("role", "img");
      this.sf = surface(/** @type {HTMLCanvasElement} */ (this.querySelector("canvas")));
      document.addEventListener("dj-themechange", () => (this.sf.key = ""));
    }
    watch(this);
  }

  disconnectedCallback() {
    unwatch(this);
  }

  /** @param {number} seconds */
  frame(seconds) {
    const f = this.feed?.(seconds);
    if (!f) return;
    this.picture.step(seconds, f.light, f.beat, f);
    const { sf } = this;
    if (!sf.w) return;
    const key = this.picture.key(sf.w, sf.h);
    if (key === sf.key) return;
    sf.key = key;
    this.picture.draw(sf.ctx, sf.w, sf.h, PAINT);
  }
}
if (!customElements.get("pd-picture")) customElements.define("pd-picture", PdPicture);

/** The second screen, fed by one visuals module at a time: the one that opened it. */
const second = {
  /** @type {BroadcastChannel | null} */
  ch: null,
  /** @type {DjVisuals | null} */
  owner: null,
  /** Whether a second screen has said hello and not goodbye. */
  open: false,
  /** @type {(() => boolean) | null} stops listening to the engine */
  off: null,
  look: "",
};

/** The desk's look, for the second screen (its theme, a body colour of one's own and the ramp follow the desk's). */
const lookOf = (/** @type {DjVisuals} */ m) => {
  const root = document.documentElement.dataset;
  const c = m.state?.controls ?? {};
  return { type: "look", preset: c.preset ?? "rings", strength: c.strength ?? 1, source: m.sourceId, theme: root.djTheme ?? "", seeds: ownSeeds(), ramp: root.djRamp ?? "", reduced: clock.reduced, on: !!m.state?.on };
};

/** Sends the owner's look to the second screen when it changed: from the engine's readings, so also while the module is off screen and draws nothing. */
function sendLook() {
  const m = second.owner;
  if (!m || !second.open) return;
  const look = lookOf(m);
  const key = JSON.stringify(look);
  if (key === second.look) return;
  second.look = key;
  second.ch?.postMessage(look);
}

class DjVisuals extends DjModule {
  static label = t("visuals.name");
  static caption = t("visuals.caption");
  static ports = "in:top";

  /** The decks on the desk decide the sources, and the outside inputs in a deck's place. */
  get key() {
    return this.#decks().map((m) => m.id).join();
  }

  /** The decks and the outside inputs on the desk: a source each, by its letter. */
  #decks() {
    return [...(this.rig?.modules.values() ?? [])].filter((m) => HEADS.has(m.type));
  }

  build() {
    return `<div class="vs"><pd-picture name="screen"></pd-picture>${this.caption}
      <dj-choice name="preset" ${att("label", "visuals.picture")} options="${esc(PRESETS.map((p) => `${p}:${PRESET_NAMES[/** @type {keyof typeof PRESET_NAMES} */ (p)]}`).join("|"))}"></dj-choice>
      <div class="vs-run"><dj-knob name="strength" ${att("label", "visuals.strength")} scale="plain" bands="all" default="1"></dj-knob><dj-choice name="source" ${att("label", "visuals.source")}></dj-choice></div>
      <div class="vs-keys"><dj-button name="full" ${att("label", "screen.full")} ${att("aria", "visuals.full.how")} size="l"></dj-button><dj-button name="second" ${att("label", "visuals.second")} ${att("aria", "visuals.second.how")} size="l"></dj-button></div>
      <p class="vs-say" name="say"></p></div>`;
  }

  wire(p) {
    const heads = this.#decks();
    p.source.options = [["master", t("master.name")], ...heads.map((m) => [m.spec.deck, moduleWords(m.id)])];
    // a deck that left the desk: the master again
    if (this.state.controls.source !== "master" && !heads.some((m) => m.spec.deck === this.state.controls.source)) this.rig.set(this.state.id, "source", "master");
    this.bind(p.preset, "preset");
    this.bind(p.strength, "strength");
    this.bind(p.source, "source");
    p.screen.feed = (/** @type {number} */ seconds) => this.#feed(seconds);
    p.screen.setAttribute("aria-label", t("visuals.view"));
    this.#said = "";
    return [p.screen, p.preset, [p.strength, p.source], [p.full, p.second, p.say]];
  }

  /** The module whose light the picture follows: the master, or a letter's channel (else its deck or outside input itself). */
  get sourceId() {
    const s = this.state?.controls.source ?? "master";
    if (s === "master") return "master";
    return ["ch", ...HEADS].map((stem) => `${stem}:${s}`).find((id) => this.rig?.get(id)) ?? `deck:${s}`;
  }

  /** @param {number} _seconds @returns {Feed} */
  #feed(_seconds) {
    const c = this.state?.controls ?? {};
    const wide = this.rig?.tap(this.sourceId) ?? SILENT;
    return { light: { low: wide.low, mid: wide.mid, high: wide.high }, beat: this.rig?.beat ?? 0, preset: c.preset ?? "rings", strength: c.strength ?? 1, reduced: clock.reduced, source: this.sourceId, on: !!this.state?.on };
  }

  #said = "";

  /** @param {string} text */
  #say(text) {
    this.parts.say.textContent = text;
    this.#said = text;
  }

  /** @param {string} name */
  press(name) {
    if (name === "full") this.#full();
    else if (name === "second") this.#second();
  }

  #full() {
    const pic = this.parts.screen;
    if (!capabilities().fullscreen) return this.#say(t("visuals.full.none"));
    pic.requestFullscreen().catch((/** @type {any} */ err) => this.#say(t("visuals.full.failed", { why: whyOf(err) })));
  }

  async #second() {
    const caps = capabilities();
    if (!caps.pagesTalk) return this.#say(t("visuals.second.none"));
    let features = "popup,width=960,height=540";
    let where = t(caps.screens ? "visuals.second.one" : "visuals.second.drag");
    if (caps.screens) {
      try {
        const d = await /** @type {any} */ (window).getScreenDetails(); // asks the person once; refused, the window opens here
        const other = d.screens.find((/** @type {any} */ s) => s !== d.currentScreen);
        if (other) {
          features = `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
          where = t("visuals.second.there");
        }
      } catch {
        where = t("visuals.second.refused");
      }
    }
    feedScreen(this);
    const win = window.open(pageAddress("screen.html"), "patchdeck-screen", features);
    this.#say(win ? where : t("visuals.second.blocked"));
    if (win) announce(t("visuals.second.opened"));
  }

  draw() {
    const { parts: p } = this;
    const light = this.rig?.tap(this.sourceId) ?? SILENT;
    p.strength.glow(light, this.gate(2));
    if (second.owner === this && second.open && !second.off) listen(); // the sound started after the second screen opened
    const caps = capabilities();
    const say = this.#said || (!caps.fullscreen ? t("visuals.full.none") : "");
    if (p.say.textContent !== say) p.say.textContent = say;
  }
}

if (!customElements.get("dj-visuals")) customElements.define("dj-visuals", DjVisuals);

/**
 * The second screen follows this module: its source's readings, as they come from the engine (also while this tab
 * is hidden, when the page draws nothing), and its look.
 * @param {DjVisuals} m
 */
function feedScreen(m) {
  second.owner = m;
  second.look = "";
  if (!second.ch) {
    const ch = (second.ch = new BroadcastChannel(SCREEN_CHANNEL));
    ch.onmessage = ({ data }) => {
      if (data?.type === "hello") {
        second.open = true;
        second.look = "";
        listen();
        sendLook();
      } else if (data?.type === "bye") second.open = false;
    };
  }
  listen();
}

/** Posts every reading of the owner's source to the second screen (the block's numbers, the desk's beat and tempo), after its look when that changed. */
function listen() {
  const sound = /** @type {any} */ (second.owner?.rig)?.sound;
  if (!sound || second.off) return;
  second.off = sound.engine.on("r", () => {
    const m = second.owner;
    if (!second.open || !m?.isConnected) return;
    sendLook();
    const block = sound.made.get(m.sourceId)?.blocks.at(-1);
    const v = sound.engine.last;
    if (block === undefined || !v) return;
    const o = 1 + READING_STRIDE * block;
    const out = sound.engine.reading(0);
    second.ch?.postMessage({ type: "r", v: Float64Array.of(v[0], ...v.subarray(o, o + READING_STRIDE)), beat: out?.position ?? 0, bpm: sound.deskBpm, on: !!m.state?.on });
  });
}
