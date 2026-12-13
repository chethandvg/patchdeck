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
import { DjModule, announce, clock, shade, slot, surface, tone, unwatch, watch } from "@chethandvg/design-system";
import { READING_STRIDE } from "@chethandvg/web-audio-kit/table.js";
import { capabilities } from "../device.js";
import { PRESETS, PRESET_NAMES, Picture } from "../picture.js";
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

/** The desk's look, for the second screen (its theme and ramp follow the desk's). */
const lookOf = (/** @type {DjVisuals} */ m) => {
  const root = document.documentElement.dataset;
  const c = m.state?.controls ?? {};
  return { type: "look", preset: c.preset ?? "rings", strength: c.strength ?? 1, source: m.sourceId, theme: root.djTheme ?? "", ramp: root.djRamp ?? "", reduced: clock.reduced, on: !!m.state?.on };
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
  static label = "Visuals";
  static caption = "A picture drawn from the same three bands as the lights of the desk, from the master or one deck. It stays dark and still in silence, and never flashes: it changes as slowly as a cable's light.";
  static ports = "in:top";

  /** The decks on the desk decide the sources. */
  get key() {
    return this.#decks().join("");
  }

  /** The letters of the decks on the desk. */
  #decks() {
    return [...(this.rig?.modules.values() ?? [])].filter((m) => m.type === "deck").map((m) => m.spec.deck ?? m.id.slice(-1));
  }

  build() {
    return `<div class="vs"><pd-picture name="screen"></pd-picture>${this.caption}
      <dj-choice name="preset" label="Picture" options="${PRESETS.map((p) => `${p}:${PRESET_NAMES[/** @type {keyof typeof PRESET_NAMES} */ (p)]}`).join("|")}"></dj-choice>
      <div class="vs-run"><dj-knob name="strength" label="Strength" scale="plain" bands="all" default="1"></dj-knob><dj-choice name="source" label="Source"></dj-choice></div>
      <div class="vs-keys"><dj-button name="full" label="Full screen" aria="Show the picture over the whole screen" size="l"></dj-button><dj-button name="second" label="Second screen" aria="Show the picture in a window of its own, on another screen" size="l"></dj-button></div>
      <p class="vs-say" name="say"></p></div>`;
  }

  wire(p) {
    p.source.options = [["master", "Master"], ...this.#decks().map((d) => [d, `Deck ${d}`])];
    // a deck that left the desk: the master again
    if (this.state.controls.source !== "master" && !this.#decks().includes(this.state.controls.source)) this.rig.set(this.state.id, "source", "master");
    this.bind(p.preset, "preset");
    this.bind(p.strength, "strength");
    this.bind(p.source, "source");
    p.screen.feed = (/** @type {number} */ seconds) => this.#feed(seconds);
    p.screen.setAttribute("aria-label", "The picture of the visuals");
    this.#said = "";
    return [p.screen, p.preset, [p.strength, p.source], [p.full, p.second, p.say]];
  }

  /** The module whose light the picture follows: the master, or a deck's channel (else the deck itself). */
  get sourceId() {
    const s = this.state?.controls.source ?? "master";
    if (s === "master") return "master";
    return this.rig?.get(`ch:${s}`) ? `ch:${s}` : `deck:${s}`;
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
    if (!capabilities().fullscreen) return this.#say("This browser cannot show a picture over the whole screen.");
    pic.requestFullscreen().catch((/** @type {any} */ err) => this.#say(`The picture could not go full screen (${err?.message ?? err}).`));
  }

  async #second() {
    const caps = capabilities();
    if (!caps.pagesTalk) return this.#say("This browser cannot feed a second window: the picture stays here.");
    let features = "popup,width=960,height=540";
    let where = caps.screens ? "Only one screen is connected: the picture opened in a window." : "This browser cannot place a window on another screen: drag the window there, then tap Full screen in it.";
    if (caps.screens) {
      try {
        const d = await /** @type {any} */ (window).getScreenDetails(); // asks the person once; refused, the window opens here
        const other = d.screens.find((/** @type {any} */ s) => s !== d.currentScreen);
        if (other) {
          features = `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
          where = "The picture is on the other screen: tap Full screen there.";
        }
      } catch {
        where = "The browser did not let the page place a window on another screen: drag the window there, then tap Full screen in it.";
      }
    }
    feedScreen(this);
    const win = window.open(new URL("./screen.html", location.href).href, "patchdeck-screen", features);
    this.#say(win ? where : "The browser blocked the window: allow pop-ups for this page and try again.");
    if (win) announce("The picture opened in a window of its own");
  }

  draw() {
    const { parts: p } = this;
    const light = this.rig?.tap(this.sourceId) ?? SILENT;
    p.strength.glow(light, this.gate(2));
    if (second.owner === this && second.open && !second.off) listen(); // the sound started after the second screen opened
    const caps = capabilities();
    const say = this.#said || (!caps.fullscreen ? "This browser cannot show a picture over the whole screen." : "");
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
