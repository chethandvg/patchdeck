// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The effects unit: it shows its kind (kinds.js) and sets its controls; the sound is the engine's (sound.js, mixing-core's FxUnit).
//   <dj-fx module="fx:1">  three large keys, Echo, Reverb and Flanger: each works while it is held, and a short tap keeps it on
//                          until the next; under them how much. More: its time in beats of the desk's tempo (1/4, 1/2, 3/4, 1,
//                          2) with what that is in time.
// <pd-fxview> draws what the effect does, as the brief asks: an echo as its repeats on the beat, each
// fading by the feedback; a reverb as its tail falling over its time; a flanger as a comb of notches
// that moves through the ramp with the sweep. Its slots are lit by what reaches the module, with the
// calm light of a wide light (they span more than 80 px), times the repeat's or the tail's level; the
// flanger's comb is a line in ink over the ramp, so the moving notches never flash.

import { DjModule, BAND_NAMES, announce, bandOf, clamp, clock, decibels, hzAt, shade, slot, surface, tone } from "@chethandvg/design-system";
import { FX } from "@chethandvg/web-audio-kit/table.js";
import { FX_TIMES } from "../kinds.js";
import { moreKey, moreOf } from "../sheet.js";
import { att, choices, joined, says, t } from "../text.js";
import { fraction, sayBeats, sayBpm, sayShort } from "../units.js";
import { holdKey } from "./hold.js";

// The engine's own numbers (web-audio-kit's FX, from mixing-core): the feedback at full amount, the
// flanger's delay range in seconds, and the reverb's tail and the flanger's sweep in beats per beat of Time.
const { echoFeedback: ECHO_FEEDBACK, flangerFeedback: FLANGER_FEEDBACK, flangerSeconds: FLANGER_DELAY, reverbTailPerBeat: TAIL_PER_BEAT, flangerSweepPerBeat: SWEEP_PER_BEAT } = FX;
/** The repeats of an echo the view shows. */
const REPEATS = 8;
/** The view's floor: a repeat or a part of the tail 48 dB down has no height. */
const FLOOR_DB = -48;
const SLOTS = 40;
/** The effects, each a key. */
const EFFECTS = /** @type {const} */ (["echo", "reverb", "flanger"]);
/** A press shorter than this is a tap, which keeps the effect on (ms). */
const TAP_MS = 260;
const SILENT = Object.freeze({ low: 0, mid: 0, high: 0 });

/**
 * What the time is at the desk's tempo, in words: "Echo every 1/2 beat: 242 ms at 124.0 BPM".
 * @param {string} effect
 * @param {number} beats
 * @param {number} bpm
 */
export function sayTime(effect, beats, bpm) {
  const long = beats * (effect === "reverb" ? TAIL_PER_BEAT : effect === "flanger" ? SWEEP_PER_BEAT : 1);
  return t(effect === "reverb" ? "fx.reverb.time" : effect === "flanger" ? "fx.flanger.time" : "fx.echo.time", { beats: sayBeats(long), time: sayShort(long * (60 / bpm)), bpm: sayBpm(bpm) });
}

/** What reaches a module now, in the calm light of a wide light: its first input's `wide` reading. @param {DjModule} m */
const heard = (m) => m.rig?.get(m.state?.inputs[0])?.wide ?? SILENT;

const views = new Set();
document.addEventListener("dj-themechange", () => views.forEach((v) => v.repaint()));

/** What the effect does: its repeats, its tail, or its comb. */
class PdFxView extends HTMLElement {
  connectedCallback() {
    views.add(this);
    if (this.sf) return;
    this.innerHTML = "<canvas></canvas>";
    this.setAttribute("role", "img");
    this.sf = surface(/** @type {HTMLCanvasElement} */ (this.querySelector("canvas")));
    this.line = new Float32Array(SLOTS + 1);
  }

  disconnectedCallback() {
    views.delete(this);
  }

  repaint() {
    if (this.sf) this.sf.key = "";
  }

  /**
   * Draws it, once a frame; only what changed is drawn again.
   * @param {{ effect: string, amount: number, time: number, engaged: boolean }} c The unit's controls.
   * @param {{ low: number, mid: number, high: number }} light What reaches the module (its calm light).
   * @param {number} gate How much light the stage holds (0 to 1).
   * @param {number} sweep Where the flanger's comb is (0 to 1).
   */
  show(c, light, gate, sweep) {
    const { sf } = this;
    const { ctx, w, h } = sf;
    if (!w) return;
    const on = c.engaged ? gate : 0; // an effect that is out adds nothing: its view is outline only
    const key = `${c.effect}|${c.amount.toFixed(3)}|${c.time}|${on.toFixed(2)}|${BAND_NAMES.map((b) => Math.round(light[b] * 16)).join(",")}|${c.effect === "flanger" ? sweep.toFixed(3) : ""}`;
    if (key === sf.key) return;
    sf.key = key;
    ctx.clearRect(0, 0, w, h);
    if (c.effect === "flanger") return this.#comb(c, light, on, sweep);
    // An echo's repeats on the beat (the axis runs to one time past the last), or a reverb's tail (the
    // axis runs to 1.25 times its time, so it falls by 60 dB at four fifths of the way); the beats under them.
    const echo = c.effect === "echo";
    const beats = (echo ? REPEATS + 1 : 1.25 * TAIL_PER_BEAT) * c.time;
    const n = echo ? REPEATS : SLOTS;
    const base = h - 10;
    const unit = base - 4;
    const g = ECHO_FEEDBACK * c.amount;
    for (let i = 0; i < n; i += 1) {
      // repeat i + 1 at (i + 1) times the time, or the tail at the middle of slot i
      const at = echo ? ((i + 1) * c.time) / beats : (i + 0.5) / n;
      const level = c.amount * (echo ? g ** i : 10 ** ((-60 * (at * beats)) / (TAIL_PER_BEAT * c.time) / 20));
      const r = clamp(1 - decibels(Math.max(level, 1e-9)) / FLOOR_DB);
      const sw = echo ? Math.max(3, (w / beats) * c.time * 0.36) : Math.max(2, w / n - 3);
      const x = at * w - sw / 2;
      slot(ctx, x, base, sw, unit, r, r, r, false, 0); // its shape, in outline
      if (on > 0) slot(ctx, x, base, sw, unit, light.low * r, light.mid * r, light.high * r, false, 1, on);
    }
    ctx.globalAlpha = 1;
    // The beats: a tick on every beat, a taller one on every bar.
    ctx.fillStyle = tone("--dj-ink-3");
    const every = beats > 16 ? 4 : 1;
    for (let b = 0; b <= beats; b += every) ctx.fillRect(Math.min(w - 1, Math.round((b / beats) * w)), b % 4 ? h - 5 : h - 9, 1, b % 4 ? 5 : 9);
  }

  /** The flanger's comb: the ramp lit by what reaches it, and a line of what passes, in dB, at the comb's place. */
  #comb(c, light, on, sweep) {
    const { ctx, w, h } = this.sf;
    const strip = Math.min(14, h * 0.3);
    const gap = 2;
    const cw = (w - gap * (SLOTS - 1)) / SLOTS;
    for (let i = 0; i < SLOTS; i += 1) {
      const f = (i + 0.5) / SLOTS;
      ctx.fillStyle = shade(f, light[bandOf(hzAt(f))] * on);
      ctx.beginPath();
      ctx.roundRect(i * (cw + gap), h - strip, cw, strip - 3, 2);
      ctx.fill();
    }
    // What the flanger passes at full mix: dry and delayed (with its feedback) together.
    const tau = FLANGER_DELAY[1] * (FLANGER_DELAY[0] / FLANGER_DELAY[1]) ** sweep;
    const m = 0.5 * c.amount;
    const fb = FLANGER_FEEDBACK * c.amount;
    const top = 4;
    const bottom = h - strip - 4;
    const y = (/** @type {number} */ db) => top + ((6 - db) / (6 - FLOOR_DB / 2)) * (bottom - top);
    ctx.fillStyle = tone("--dj-line");
    ctx.fillRect(0, Math.round(y(0)), w, 1);
    ctx.strokeStyle = tone(on > 0 ? "--dj-ink" : "--dj-ink-3");
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i <= SLOTS * 4; i += 1) {
      const hz = hzAt(i / (SLOTS * 4));
      const phase = 2 * Math.PI * hz * tau;
      // delayed = e^{-jφ} / (1 − fb·e^{-jφ}); out = (1 − m) + m·delayed
      const [dr, di] = [1 - fb * Math.cos(phase), fb * Math.sin(phase)];
      const den = dr * dr + di * di;
      const [er, ei] = [Math.cos(phase), -Math.sin(phase)];
      const [qr, qi] = [(er * dr + ei * di) / den, (ei * dr - er * di) / den];
      const gain = Math.hypot(1 - m + m * qr, m * qi);
      const yy = y(clamp(decibels(Math.max(gain, 1e-6)), FLOOR_DB / 2, 6));
      ctx[i ? "lineTo" : "moveTo"]((i / (SLOTS * 4)) * w, yy);
    }
    ctx.stroke();
  }
}
if (!customElements.get("pd-fxview")) customElements.define("pd-fxview", PdFxView);

/** Each effect's name. */
const FX_WORDS = /** @type {const} */ ({ echo: "fx.echo", reverb: "fx.reverb", flanger: "fx.flanger" });

class DjFx extends DjModule {
  static label = t("fx.name");
  static ports = "";

  build() {
    const more = `<dj-choice name="effect" ${att("label", "fx.effect")} ${choices([["echo", "fx.echo"], ["reverb", "fx.reverb"], ["flanger", "fx.flanger"]])}></dj-choice>
      <dj-choice name="time" ${att("label", "fx.time")}></dj-choice><p class="pd-say" name="say"></p><dj-button name="engaged" ${att("label", "fx.on")} ${att("aria", "fx.on.how")} toggle lamp></dj-button>`;
    const key = (/** @type {typeof EFFECTS[number]} */ name) => `<dj-button class="fx-key" name="${name}" ${att("label", FX_WORDS[name])} lamp></dj-button>`;
    return `<div class="pf fx"><div class="fx-keys">${EFFECTS.map(key).join("")}</div><pd-fxview name="view"></pd-fxview>
      <div class="pf-foot"><dj-knob name="amount" ${att("label", "fx.amount")} scale="plain" bands="all" default="0.5"></dj-knob>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
  }

  /** Puts an effect on, or takes the unit off. @param {string} effect "" for off */
  #use(effect) {
    const { state, rig } = this;
    if (effect) rig.set(state.id, "effect", effect);
    rig.set(state.id, "engaged", !!effect);
  }

  wire(p) {
    p.time.options = FX_TIMES.map((beats) => [beats, fraction(beats)]);
    this.bind(p.effect, "effect");
    this.bind(p.time, "time");
    this.bind(p.amount, "amount");
    this.bind(p.engaged, "engaged");
    // a key works while it is held; a tap keeps it on, and the next tap on it takes it off
    for (const name of EFFECTS) {
      let begun = 0;
      let was = false;
      const on = () => !!this.state?.controls.engaged && this.state.controls.effect === name;
      holdKey(
        p[name],
        () => {
          [begun, was] = [performance.now(), on()];
          this.#use(name);
        },
        () => {
          if (!begun || !this.state) return;
          const tap = performance.now() - begun < TAP_MS;
          begun = 0;
          if (tap ? was : true) this.#use("");
          this.#clicked = true;
        },
      );
      p[name].addEventListener("click", () => {
        // a click alone (a screen reader, the voice) holds nothing: it turns the effect on or off
        const held = this.#clicked;
        this.#clicked = false;
        if (!held) this.#use(on() ? "" : name);
        announce(says(t(FX_WORDS[name]), t(on() ? "kit.on" : "kit.off")));
      });
    }
    return [p.view, p.amount, [p.time, p.say]];
  }
  #clicked = false; // the click that ends a press is no click of its own

  draw() {
    const { state, parts: p } = this;
    const c = state.controls;
    // the slider's slot is a light longer than 80 px: the calm light, as the strip's sliders
    p.amount.glow(state.wide, this.gate(1));
    p.engaged.lamp(c.engaged && state.on ? 1 : 0);
    for (const name of EFFECTS) {
      const on = c.engaged && state.on && c.effect === name;
      if (p[name].on === on) continue;
      p[name].on = on;
      p[name].lamp(on ? 1 : 0);
      p[name].button.setAttribute("aria-pressed", String(on));
    }
    // With less motion the comb stands still between eight places of its sweep.
    const sweep = clock.reduced ? Math.round((state.sweep ?? 0) * 8) / 8 : (state.sweep ?? 0);
    p.view.show(c, heard(this), this.gate(0), sweep);
    const text = sayTime(c.effect, Number(c.time), this.rig?.bpm ?? 120);
    if (p.say.textContent !== text) {
      p.say.textContent = text;
      p.view.setAttribute("aria-label", joined([t(c.effect === "reverb" ? "fx.reverb.view" : c.effect === "flanger" ? "fx.flanger.view" : "fx.echo.view"), text]));
    }
  }
}

if (!customElements.get("dj-fx")) customElements.define("dj-fx", DjFx);
