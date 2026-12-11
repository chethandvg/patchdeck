// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The effects unit of level 5 (DESIGN.md section 8): it shows its kind (kinds.js) and sets its
// controls; the sound is the engine's (sound.js, mixing-core's FxUnit).
//   <dj-fx module="fx:1">  Effect (Echo, Reverb, Flanger), what it does drawn over the beats or the
//                          colour ramp, Time in beats of the desk's tempo (1/4, 1/2, 3/4, 1, 2) with
//                          what that is in time, Amount (a short slider, a knob where the person chose
//                          knobs), and On.
// <pd-fxview> draws what the effect does, as the brief asks: an echo as its repeats on the beat, each
// fading by the feedback; a reverb as its tail falling over its time; a flanger as a comb of notches
// that moves through the ramp with the sweep. Its slots are lit by what reaches the module, with the
// calm light of a wide light (they span more than 80 px), times the repeat's or the tail's level; the
// flanger's comb is a line in ink over the ramp, so the moving notches never flash.

import { DjModule, BAND_NAMES, bandOf, clamp, clock, decibels, hzAt, shade, slot, surface, tone } from "@chethandvg/design-system";
import { FX } from "@chethandvg/web-audio-kit/table.js";
import { FX_TIMES } from "../kinds.js";
import "./fx.css";

// The engine's own numbers (web-audio-kit's FX, from mixing-core): the feedback at full amount, the
// flanger's delay range in seconds, and the reverb's tail and the flanger's sweep in beats per beat of Time.
const { echoFeedback: ECHO_FEEDBACK, flangerFeedback: FLANGER_FEEDBACK, flangerSeconds: FLANGER_DELAY, reverbTailPerBeat: TAIL_PER_BEAT, flangerSweepPerBeat: SWEEP_PER_BEAT } = FX;
/** The repeats of an echo the view shows. */
const REPEATS = 8;
/** The view's floor: a repeat or a part of the tail 48 dB down has no height. */
const FLOOR_DB = -48;
const SLOTS = 40;
const SILENT = Object.freeze({ low: 0, mid: 0, high: 0 });
const NAME = Object.freeze({ echo: "Echo", reverb: "Reverb", flanger: "Flanger" });

/** A number of beats as a fraction: "1/4", "3/4", "2" (a sixteenth at the finest). @param {number} beats */
const fraction = (beats) => {
  const d = [1, 2, 4, 8, 16].find((n) => Number.isInteger(beats * n)) ?? 1;
  return d === 1 ? String(beats) : `${beats * d}/${d}`;
};

/** A time in beats, said: "1/2 beat", "2 beats". @param {number} beats */
export const sayBeats = (beats) => `${fraction(beats)} beat${beats > 1 ? "s" : ""}`;

/** Seconds, said briefly: "242 ms", "1.94 s". @param {number} s */
const sayShort = (s) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(2)} s`);

/**
 * What the time is at the desk's tempo, in words: "Echo every 1/2 beat: 242 ms at 124.0 BPM".
 * @param {string} effect
 * @param {number} beats
 * @param {number} bpm
 */
export function sayTime(effect, beats, bpm) {
  const beat = 60 / bpm;
  const at = ` at ${bpm.toFixed(1)} BPM`;
  if (effect === "reverb") return `Tail of ${sayBeats(TAIL_PER_BEAT * beats)}: ${sayShort(TAIL_PER_BEAT * beats * beat)}${at}`;
  if (effect === "flanger") return `One sweep in ${sayBeats(SWEEP_PER_BEAT * beats)}: ${sayShort(SWEEP_PER_BEAT * beats * beat)}${at}`;
  return `Echo every ${sayBeats(beats)}: ${sayShort(beats * beat)}${at}`;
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

class DjFx extends DjModule {
  static label = "Effects";
  static caption = "Pick an effect and its time in beats; it keeps time with the desk's tempo, which the leading deck sets: of the playing decks with a beat grid, the first not on Sync (deck A before B). On brings it in; taken out, an echo's repeats and a reverb's tail ring out.";
  static ports = "in:left out:bottom";

  build() {
    return `<div class="fx"><dj-choice name="effect" label="Effect" options="echo:Echo|reverb:Reverb|flanger:Flanger"></dj-choice>
      <pd-fxview name="view"></pd-fxview><p class="fx-say" name="say"></p>
      <dj-choice name="time" label="Time (beats)"></dj-choice>
      <div class="fx-run"><dj-knob name="amount" label="Amount" scale="plain" bands="all" default="0.5"></dj-knob><dj-button name="engaged" label="On" aria="Effect on" size="l" toggle lamp></dj-button></div>${this.caption}</div>`;
  }

  wire(p) {
    p.time.options = FX_TIMES.map((t) => [t, fraction(t)]);
    this.bind(p.effect, "effect");
    this.bind(p.time, "time");
    this.bind(p.amount, "amount");
    this.bind(p.engaged, "engaged");
    return [p.effect, [p.view, p.say], p.time, p.amount.closest(".fx-run")];
  }

  draw() {
    const { state, parts: p } = this;
    const c = state.controls;
    // the slider's slot is a light longer than 80 px: the calm light, as the strip's sliders
    p.amount.glow(state.wide, this.gate(3));
    p.engaged.lamp(c.engaged && state.on ? this.gate(3) : 0);
    // With less motion the comb stands still between eight places of its sweep.
    const sweep = clock.reduced ? Math.round((state.sweep ?? 0) * 8) / 8 : (state.sweep ?? 0);
    p.view.show(c, heard(this), this.gate(1), sweep);
    const text = sayTime(c.effect, Number(c.time), this.rig?.bpm ?? 120);
    if (p.say.textContent !== text) {
      p.say.textContent = text;
      p.view.setAttribute("aria-label", `What the ${NAME[/** @type {keyof typeof NAME} */ (c.effect)] ?? "Echo"} does. ${text}`);
    }
  }
}

if (!customElements.get("dj-fx")) customElements.define("dj-fx", DjFx);
