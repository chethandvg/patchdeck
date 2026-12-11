// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The channel strip of level 3 (DESIGN.md section 8): each module shows its kind from rig.js and sets
// its controls; the sound is the engine's (sound.js).
//   <dj-eq module="eq:A">        High, Mid and Low (gain controls in decibels, each with a halo of its
//                                band after it) with a Cut key each; under them the curve of what passes
//   <dj-filter module="filter:A"> Filter, one large control that is neutral in the middle (low-pass
//                                below, high-pass above); the strip of the ramp, dark where it cuts; Edge
//   <dj-channel module="ch:A">   Gain (up to +3 dB; its light is the sound after Gain), from level 5 the
//                                Cue (phones) key (hear this deck in the headphones: the sound after Gain, before
//                                the Level fader; its lamp is that sound's light while it is cued), the
//                                Level fader, the meter of what leaves the channel with its peak marks,
//                                its number and its Clip sign (lit while the sound after Gain goes over
//                                full scale)
// <pd-pass> draws what a module lets through over the colour ramp: each slot is lit by what reaches
// the module in its band times what passes there, and a line says what passes in decibels.

import { DjModule, announce, bandOf, clamp, clock, decibels, hzAt, levelOf, say, shade, surface, tone } from "@chethandvg/design-system";
import { CUTS, eqPass, filterPass } from "../response.js";
import "./strip.css";

const SILENT = Object.freeze({ low: 0, mid: 0, high: 0 });
const LABEL = Object.freeze({ high: "High", mid: "Mid", low: "Low" });
const ORDER = ["high", "mid", "low"]; // top to bottom, as on a mixer
/** Seconds between two spoken "clips" warnings of one channel. */
const CLIP_SAY = 6;

/** What reaches a module now: the `lit` reading of its first input (silence when it has none). @param {DjModule} m */
const heard = (m) => m.rig?.get(m.state?.inputs[0])?.lit ?? SILENT;

const SLOTS = 40;
const TOP_DB = 6; // the top of the line's scale
const FLOOR_DB = -30; // its bottom
const passes = new Set();
document.addEventListener("dj-themechange", () => passes.forEach((p) => p.repaint()));

/** What a module lets through, over the ramp from 20 Hz to 20 kHz. */
class PdPass extends HTMLElement {
  connectedCallback() {
    passes.add(this);
    if (this.sf) return;
    this.innerHTML = "<canvas></canvas>";
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", this.getAttribute("label") ?? "What passes, from low to high");
    this.sf = surface(this.querySelector("canvas"));
    this.levels = new Float32Array(SLOTS);
    this.line = new Float32Array(SLOTS + 1);
  }

  disconnectedCallback() {
    passes.delete(this);
  }

  repaint() {
    if (this.sf) this.sf.key = "";
  }

  /**
   * Draws it, once a frame; only what changed is drawn again.
   * @param {(hz: number) => number} pass The gain at each frequency.
   * @param {{ low: number, mid: number, high: number }} light What reaches the module (a `lit` reading).
   * @param {number} gate How much light the stage holds (0 to 1).
   */
  show(pass, light, gate) {
    const { sf, levels, line } = this;
    const { ctx, w, h } = sf;
    if (!w) return;
    let key = "";
    for (let i = 0; i <= SLOTS; i += 1) {
      const hz = hzAt(i / SLOTS);
      line[i] = clamp(decibels(pass(hz)), FLOOR_DB, TOP_DB);
      key += `${Math.round(line[i] * 2)},`;
      if (i === SLOTS) break;
      const mid = hzAt((i + 0.5) / SLOTS);
      levels[i] = clamp(light[bandOf(mid)] * Math.min(1, pass(mid)) * gate);
      key += `${Math.round(levels[i] * 16)};`;
    }
    if (key === sf.key) return;
    sf.key = key;
    const [gap, strip] = [2, Math.min(14, h * 0.3)];
    const cw = (w - gap * (SLOTS - 1)) / SLOTS;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < SLOTS; i += 1) {
      ctx.fillStyle = shade((i + 0.5) / SLOTS, levels[i]);
      ctx.beginPath();
      ctx.roundRect(i * (cw + gap), h - strip, cw, strip - 3, 2);
      ctx.fill();
    }
    // The line: what passes, in decibels, from +6 dB at the top to -30 dB above the strip; 0 dB marked.
    const top = 4;
    const bottom = h - strip - 4;
    const y = (/** @type {number} */ db) => top + ((TOP_DB - db) / (TOP_DB - FLOOR_DB)) * (bottom - top);
    ctx.fillStyle = tone("--dj-line");
    ctx.fillRect(0, Math.round(y(0)), w, 1);
    ctx.strokeStyle = tone("--dj-ink");
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i <= SLOTS; i += 1) ctx[i ? "lineTo" : "moveTo"]((i / SLOTS) * w, y(line[i]));
    ctx.stroke();
  }
}
if (!customElements.get("pd-pass")) customElements.define("pd-pass", PdPass);

class DjEq extends DjModule {
  static label = "EQ";
  static caption = "Each band's light is what passes. Turn Low down, or cut it, before the next track's bass comes in.";
  static ports = "in:top out:bottom";

  build() {
    const row = (/** @type {string} */ band) =>
      `<div class="eq-row"><dj-knob name="${band}" label="${LABEL[band]}" scale="gain" bands="${band}" detent></dj-knob><dj-button name="cut-${band}" label="Cut" aria="Cut ${LABEL[band]}" toggle lamp></dj-button></div>`;
    return `<div class="eq">${ORDER.map(row).join("")}<pd-pass name="pass" label="What the EQ lets through, from low to high"></pd-pass>${this.caption}</div>`;
  }

  wire(p) {
    for (const band of ORDER) {
      this.bind(p[band], band, say.gain);
      this.bind(p[`cut-${band}`], CUTS[band]);
    }
    return [...ORDER.map((band) => p[band].closest(".eq-row")), p.pass];
  }

  draw() {
    const { state, parts: p } = this;
    // a slider's slot is a light longer than 80 px: it reads the calm light, as a cable does (the flashing limits)
    ORDER.forEach((band, i) => p[band].glow(state.wide, this.gate(i)));
    p.pass.show(eqPass(state.controls), heard(this), this.gate(3));
  }
}

class DjFilter extends DjModule {
  static label = "Filter";
  static caption = "In the middle the sound passes unchanged. Turn it down and the high colours go dark first; turn it up and the low ones do. Edge adds a peak where it cuts.";
  static ports = "in:top out:bottom";

  build() {
    return `<div class="fl"><dj-knob class="fl-main" name="filter" label="Filter" scale="filter" bands="all" detent></dj-knob><pd-pass name="pass" label="What the filter lets through, from low to high"></pd-pass>${this.caption}<dj-knob class="fl-edge" name="edge" label="Edge" default="0.2"></dj-knob></div>`;
  }

  wire(p) {
    this.bind(p.filter, "filter", say.filter);
    this.bind(p.edge, "edge");
    return [p.filter, p.pass, p.edge];
  }

  draw() {
    const { state, parts: p } = this;
    p.filter.glow(state.wide, this.gate(0)); // the calm light, as the EQ's
    p.edge.glow(state.wide, this.gate(2));
    p.pass.show(state.on ? filterPass(state.controls) : () => 1, heard(this), this.gate(1));
  }
}

class DjChannel extends DjModule {
  static label = "Channel";
  static caption = "Gain sets how hot the track comes in: its light is the sound after Gain, and Clip lights while that goes over full scale. Level is how much goes on to the crossfader. From level 5, Cue (phones) lets you hear this deck in the headphones before everyone does, whatever its Level.";
  static ports = "in:top out:bottom";
  #said = -Infinity;

  /** The Cue key comes with the headphones (spec.phones, level 5). */
  get key() {
    return this.state?.spec.phones ? "cue" : "";
  }

  build() {
    const deck = this.state?.spec.deck ?? "";
    // "Cue (phones)": the deck's own Cue key sets its cue point; this one sends the deck to the headphones
    const cue = this.state?.spec.phones ? `<dj-button class="ch-cue" name="cue" label="Cue (phones)" aria="Cue (phones): deck ${deck}, hear it in the headphones" toggle lamp></dj-button>` : "";
    return `<div class="ch"><dj-knob name="gain" label="Gain" scale="gain" bands="all" detent></dj-knob>${cue}
      <div class="ch-out"><dj-fader name="level" label="Level" scale="level" default="1"></dj-fader><dj-meter name="meter" label="${this.label} meter: low, mid and high band"></dj-meter></div>${this.caption}</div>`;
  }

  wire(p) {
    this.bind(p.gain, "gain", say.gain);
    this.bind(p.level, "level", say.level);
    if (p.cue) this.bind(p.cue, "cue");
    return [p.gain, ...(p.cue ? [p.cue] : []), [p.level, p.meter]];
  }

  draw(dt) {
    const { state, parts: p } = this;
    p.gain.glow(state.pre ?? state.lit, this.gate(0));
    // the Cue lamp: the light of what the headphones get from this channel (its sound after Gain), while cued
    if (p.cue) p.cue.lamp(state.controls.cue && state.on ? levelOf(state.pre ?? state.lit) * this.gate(1) : 0);
    // The number is the engine's measured level of what leaves the channel; on the demo desk, the made-up one.
    const clips = !!state.clip && state.on;
    p.meter.show(state.lit, dt, clips, state.rms ?? levelOf(state.lit));
    if (clips && clock.seconds - this.#said > CLIP_SAY) {
      this.#said = clock.seconds;
      announce(`${this.label} clips: turn its Gain down`);
    }
  }
}

for (const [name, element] of /** @type {const} */ ([["dj-eq", DjEq], ["dj-filter", DjFilter], ["dj-channel", DjChannel]])) {
  if (!customElements.get(name)) customElements.define(name, element);
}
