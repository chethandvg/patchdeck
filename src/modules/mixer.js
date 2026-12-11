// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The crossfader and the master (DESIGN.md section 8), the two mixer modules of levels 1 and 2.
// Each shows its kind from rig.js and sets its controls; the sound is the engine's (sound.js).
//   <dj-crossfader module="cross">  A to B, a flat fader; Curve: smooth or sharp
//   <dj-master module="master">     Level (a gain control in decibels, knob or slider as the person
//                                   chose), the left and right meters of what everyone hears with their
//                                   peak marks, the Limiter switch whose lamp is full while the limiter
//                                   holds the sound down, and for a second after; from level 5
//                                   (spec.phones) the headphones: the Cue to Master blend, the Phones
//                                   level and where the headphones are heard (the route, each in words,
//                                   from the device module), with a word on Bluetooth's delay

import { BAND_NAMES, DjModule, announce, clamp, follow, gainOf, levelOf, say } from "@chethandvg/design-system";
import { BLUETOOTH_WORDS, NO_SECOND_OUTPUT, ROUTE_WORDS, askOutputs, audioOutputs } from "../device.js";
import "./mixer.css";

/** Seconds the Limiter's lamp stays full after the limiter last held the sound down; then it goes out slowly. */
const LIMIT_HOLD = 1;

/**
 * A fader's place between two ends, said in words: "A only", "Middle", "60 % toward B", "B only".
 * @param {number} v 0 only `a`, 1 only `b`
 * @param {string} [a]
 * @param {string} [b]
 */
export function sayBetween(v, a = "A", b = "B") {
  if (v <= 0.005) return `${a} only`;
  if (v >= 0.995) return `${b} only`;
  if (Math.abs(v - 0.5) < 0.005) return "Middle";
  return `${Math.round(Math.abs(v - 0.5) * 200)} % toward ${v < 0.5 ? a : b}`;
}

/** The crossfader's place, said in words: where it stands between the two decks. @param {number} v */
export const sayCross = (v) => sayBetween(v);

/** The Cue to Master blend in words. @param {number} v */
export const sayBlend = (v) => sayBetween(v, "Cue", "Master");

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
  static caption = "What everyone hears. The limiter keeps every peak under full scale; its lamp is full while it holds the sound down, and for a second after. From level 5, the headphones: Cue to Master sets how much of the mix they hear besides the decks you cue.";
  static ports = "in:top";
  /** @type {string} what the late note says now */
  #late = "";
  #lateAt = -1;

  /** The headphone section comes and goes with the level (spec.phones); the routes this device offers build it too. */
  get key() {
    return this.state?.spec.phones ? `phones|${this.rig?.routes?.join() ?? ""}` : "";
  }

  build() {
    const routes = (this.rig?.routes ?? ["master", "split"]).map((r) => `${r}:${ROUTE_WORDS[/** @type {keyof typeof ROUTE_WORDS} */ (r)]?.name ?? r}`).join("|");
    const phones = this.state?.spec.phones
      ? `<div class="ms-phones" role="group" aria-label="Headphones">
      <div class="ms-blend"><dj-fader name="cueMix" label="Cue to Master" flat step="0.01" fine="0.002" big="0.1" default="0.5" detent></dj-fader></div>
      <dj-knob name="phones" label="Phones" scale="gain" bands="all" detent></dj-knob>
      <dj-choice name="route" label="Headphones out" options="${routes}"></dj-choice>
      <p class="ms-say"><span name="routeText"></span> <span name="late">${BLUETOOTH_WORDS}</span></p>
      <div class="ms-sink" name="sinkRow" hidden><dj-choice name="sink" label="Headphones on"></dj-choice><dj-button name="find" label="Find outputs" aria="Find outputs: the browser asks once for the microphone, to list them"></dj-button></div></div>`
      : "";
    return `<div class="ms"><dj-knob name="level" label="Level" scale="gain" bands="all" detent></dj-knob>
      <dj-meter name="meter" sides label="Master meters: left and right"></dj-meter>${this.caption}
      <dj-button name="limit" label="Limiter" toggle lamp></dj-button>${phones}</div>`;
  }

  wire(p) {
    this.bind(p.level, "level", say.gain);
    this.bind(p.limit, "limit");
    if (!p.route) return { level: p.level, meter: p.meter, limit: p.limit };
    this.bind(p.cueMix, "cueMix", sayBlend);
    this.bind(p.phones, "phones", say.gain);
    this.bind(p.route, "route");
    p.sink.addEventListener("input", () => this.rig.set(this.state.id, "sink", p.sink.value));
    p.find.addEventListener("click", () => this.#outputs(true));
    this.#routeSaid();
    return { level: p.level, meter: p.meter, limit: p.limit, phones: [p.cueMix.closest(".ms-blend"), p.phones, p.route] };
  }

  /** The words under the route choice, and the outputs for a second device. */
  #routeSaid() {
    const p = this.parts;
    const route = this.state.controls.route;
    p.routeText.dataset.route = route;
    // where the browser cannot send sound to a second output (found by what it can do), the words say so
    const noDevice = this.rig?.routes && !this.rig.routes.includes("device") ? ` ${NO_SECOND_OUTPUT}` : "";
    p.routeText.textContent = (ROUTE_WORDS[/** @type {keyof typeof ROUTE_WORDS} */ (route)]?.words ?? "") + noDevice;
    p.sinkRow.hidden = route !== "device";
    if (route === "device") this.#outputs(false);
  }

  /**
   * Lists the outputs for a second device in the Headphones on choice; `ask` (a tap on Find outputs) lets
   * the browser ask for the microphone first, since it lists every output only to such a page.
   * @param {boolean} ask
   */
  async #outputs(ask) {
    const list = await (ask ? askOutputs() : audioOutputs());
    const p = this.parts;
    if (!p.sink) return;
    p.sink.options = list.map((o) => [o.id, o.name]);
    p.sink.value = this.state.controls.sink ?? "";
    p.sink.hidden = !list.length;
    if (ask) announce(list.length ? `${list.length} outputs found: choose the one for your headphones` : "The browser lists no other output");
  }

  draw(dt) {
    const { state, parts: p } = this;
    if (p.route) {
      if (p.routeText.dataset.route !== state.controls.route) this.#routeSaid(); // whoever changed it
      this.#lit(dt);
    }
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

  /**
   * The Phones control's light: roughly what the headphones hear, the light of each cued channel's sound
   * (after Gain, its `pre`) and of the master, each by its side of the blend (the smooth law), times the
   * Phones level. Its slot is a light longer than 80 px, so both are calm lights (the master's `wide`, the
   * channel's `pre`), as the strip's sliders read. And, once a second, whether the output is too late to
   * cue by ear (the device module).
   * @param {number} dt
   */
  #lit(dt) {
    const { state, parts: p, rig } = this;
    const x = clamp(state.controls.cueMix);
    const [cue, mix] = [Math.cos((x * Math.PI) / 2), Math.sin((x * Math.PI) / 2)];
    const level = Math.min(1, gainOf(state.controls.phones));
    const cued = [...rig.modules.values()].filter((m) => m.type === "channel" && m.spec.phones && m.on && m.controls.cue);
    const lit = (this.phonesLit ??= { low: 0, mid: 0, high: 0 });
    for (const band of BAND_NAMES) lit[band] = Math.max(state.wide[band] * mix, ...cued.map((m) => (m.pre?.[band] ?? 0) * cue)) * level;
    p.phones.glow(lit, this.gate("phones"));
    this.#lateAt -= dt;
    if (this.#lateAt > 0) return;
    this.#lateAt = 1;
    const ms = rig.sound?.lateMs ?? null;
    const late = ms == null ? BLUETOOTH_WORDS : `This output is about ${ms} ms late: too late to cue by ear. ${BLUETOOTH_WORDS}`;
    if (late !== this.#late) p.late.textContent = this.#late = late;
  }
}

customElements.define("dj-crossfader", DjCrossfader);
customElements.define("dj-master", DjMaster);
