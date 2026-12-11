// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The crossfader and the master (DESIGN.md section 8), the two mixer modules of levels 1 and 2.
// Each shows its kind from rig.js and sets its controls; the sound is the engine's (sound.js).
//   <dj-crossfader module="cross">  A to B, a flat fader; Curve: smooth or sharp
//   <dj-master module="master">     Level (a gain control in decibels, knob or slider as the person
//                                   chose), the left and right meters of what everyone hears with their
//                                   peak marks, the Limiter switch whose lamp is full while the limiter
//                                   holds the sound down, and for a second after

import { DjModule, follow, levelOf, say } from "@chethandvg/design-system";
import "./mixer.css";

/** Seconds the Limiter's lamp stays full after the limiter last held the sound down; then it goes out slowly. */
const LIMIT_HOLD = 1;

/**
 * The crossfader's place, said in words: where it stands between the two decks.
 * @param {number} v 0 only A, 1 only B
 */
export function sayCross(v) {
  if (v <= 0.005) return "A only";
  if (v >= 0.995) return "B only";
  if (Math.abs(v - 0.5) < 0.005) return "Middle";
  return `${Math.round(Math.abs(v - 0.5) * 200)} % toward ${v < 0.5 ? "A" : "B"}`;
}

class DjCrossfader extends DjModule {
  static label = "Crossfader";
  static caption = "Slide toward a deck to hear more of it. Smooth keeps the loudness even across; sharp keeps both decks full until the very ends.";
  static ports = "in.left:left in.right:right out:bottom";

  /** A cable from deck A's side plugs in on the left, from B's side on the right. */
  inputPort(input) {
    return this.state?.spec.left?.includes(input) ? "in.left" : "in.right";
  }

  build() {
    return `<div class="xf"><div class="xf-run"><span class="xf-end" aria-hidden="true">A</span><dj-fader name="value" label="A to B" flat step="0.01" fine="0.002" big="0.1" default="0.5" detent></dj-fader><span class="xf-end" aria-hidden="true">B</span></div>${this.caption}
      <dj-choice name="curve" label="Curve" options="smooth:Smooth|sharp:Sharp"></dj-choice></div>`;
  }

  wire(p) {
    this.bind(p.value, "value", sayCross);
    this.bind(p.curve, "curve");
    return { fader: p.value, curve: p.curve };
  }
}

class DjMaster extends DjModule {
  static label = "Master";
  static caption = "What everyone hears. The limiter keeps every peak under full scale; its lamp is full while it holds the sound down, and for a second after.";
  static ports = "in:top";

  build() {
    return `<div class="ms"><dj-knob name="level" label="Level" scale="gain" bands="all" detent></dj-knob>
      <dj-meter name="meter" sides label="Master meters: left and right"></dj-meter>${this.caption}
      <dj-button name="limit" label="Limiter" toggle lamp></dj-button></div>`;
  }

  wire(p) {
    this.bind(p.level, "level", say.gain);
    this.bind(p.limit, "limit");
    return { level: p.level, meter: p.meter, limit: p.limit };
  }

  draw(dt) {
    const { state, parts: p } = this;
    p.level.glow(state.lit, this.gate("level"));
    // The number is the engine's measured level (RMS, decibels under full scale), the two columns its left and
    // right channel (lit as the bands are); on the demo desk, the made-up level in both.
    p.meter.show(state.lit, dt, false, state.rms ?? levelOf(state.lit), state.lr);
    // The lamp is held after the limiter last worked and then goes out slowly, as the meter's Clip sign
    // does: with a limiter that works on every kick it would otherwise blink with the beat.
    this.limitHeld = state.controls.limit && state.limiting ? LIMIT_HOLD : (this.limitHeld ?? 0) - dt;
    this.limitLight = this.limitHeld > 0 ? 1 : follow(this.limitLight ?? 0, 0, dt, 0.6);
    p.limit.lamp(state.controls.limit ? this.limitLight * this.gate("limit") : 0);
  }
}

customElements.define("dj-crossfader", DjCrossfader);
customElements.define("dj-master", DjMaster);
