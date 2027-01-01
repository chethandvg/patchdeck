// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The slider between the songs and the master, each from its kind in rig.js; the sound is the engine's (sound.js).
//   <dj-crossfader module="cross">  from song A to song B, a flat fader that fills its place; under it two keys: Blend for me
//                                   (blend.js) and Echo, which works the desk's first effects unit for as long as it is down
//   <dj-master module="master">     in the sheet of the volume (frame.js): the Volume (a gain control in decibels), the left and
//                                   right meters of what everyone hears with their peak marks, the Limiter whose lamp is full while
//                                   it holds the sound down, and for a second after; a line that says the highest level where one
//                                   is locked (level-limit.js); how the slider blends (the crossfader's curve); the headphones
//                                   (spec.phones): the blend of what is listened to first with the mix, their level and where they
//                                   are heard (each in words, from the device module), with a word on Bluetooth's delay and the
//                                   delay tool (delay.js)

import { BAND_NAMES, DjModule, announce, clamp, follow, gainOf, levelOf, say } from "@chethandvg/design-system";
import { BLUETOOTH_WORDS, NO_SECOND_OUTPUT, ROUTE_WORDS, askOutputs, audioOutputs } from "../device.js";
import { sayLine } from "../line.js";
import { att, choices, esc, html, joined, t } from "../text.js";
import "../delay.js";
import "../limit-panel.css";

/** Seconds the Limiter's lamp stays full after the limiter last held the sound down; then it goes out slowly. */
const LIMIT_HOLD = 1;

/**
 * A fader's place between two ends, said in words: "A only", "Middle", "60 % toward B", "B only".
 * @param {number} v 0 only `a`, 1 only `b`
 * @param {string} [a]
 * @param {string} [b]
 */
export function sayBetween(v, a = "A", b = "B") {
  if (v <= 0.005) return t("cross.only", { end: a });
  if (v >= 0.995) return t("cross.only", { end: b });
  if (Math.abs(v - 0.5) < 0.005) return t("cross.middle");
  return t("cross.toward", { part: say.share(Math.abs(v - 0.5) * 2), end: v < 0.5 ? a : b });
}

/** The crossfader's place, said in words: where it stands between the two decks. @param {number} v */
export const sayCross = (v) => sayBetween(v);

/** The Cue to Master blend in words. @param {number} v */
export const sayBlend = (v) => sayBetween(v, t("master.blend.cue"), t("master.name"));

class DjCrossfader extends DjModule {
  static label = t("cross.name");
  static ports = "";

  build() {
    return `<div class="xf"><div class="xf-run"><p class="xf-ends" aria-hidden="true"><b>A</b><span>${html("cross.slide")}</span><b>B</b></p><dj-fader name="value" ${att("label", "cross.value")} flat step="0.01" fine="0.002" big="0.1" default="0.5"></dj-fader></div>
      <div class="xf-quick"><dj-button name="blend" ${att("label", "blend.name")} ${att("aria", "blend.how")} lamp></dj-button><dj-button name="echo" ${att("label", "fx.echo")} ${att("aria", "cross.echo.how")} toggle lamp></dj-button></div></div>`;
  }

  wire(p) {
    this.bind(p.value, "value", sayCross);
    return { fader: p.value, quick: [p.blend, p.echo] };
  }

  /** The desk's first effects unit, which the key Echo works. */
  get #unit() {
    return this.rig?.get("fx:1");
  }

  press(name, key) {
    const unit = this.#unit;
    if (name === "blend") /** @type {any} */ (this.rig).blend?.press();
    if (name !== "echo" || !unit) return;
    if (key.pressed && unit.controls.effect !== "echo") this.rig.set(unit.id, "effect", "echo");
    this.rig.set(unit.id, "engaged", key.pressed);
    announce(t(key.pressed ? "cross.echo.on" : "cross.echo.off"));
  }

  draw() {
    const { parts: p } = this;
    const unit = this.#unit;
    const on = !!unit?.on && !!unit.controls.engaged && unit.controls.effect === "echo";
    if (p.echo.pressed !== on) p.echo.pressed = on;
    p.echo.hidden = !unit;
    p.blend.lamp(/** @type {any} */ (this.rig).blend?.running ? 1 : 0);
  }
}

class DjMaster extends DjModule {
  static label = t("master.name");
  static ports = "";
  /** @type {string} what the late note says now */
  #late = "";
  #lateAt = -1;
  /** The highest level as its line says it now (rig.js, most). */
  #most = 1;

  /** The headphone section comes and goes with the desk (spec.phones); the routes this device offers build it too. */
  get key() {
    return this.state?.spec.phones ? `phones|${this.rig?.routes?.join() ?? ""}` : "";
  }

  build() {
    const routes = (this.rig?.routes ?? ["master", "split"]).map((r) => `${r}:${ROUTE_WORDS[/** @type {keyof typeof ROUTE_WORDS} */ (r)]?.name ?? r}`).join("|");
    const phones = this.state?.spec.phones
      ? `<div class="ms-phones" role="group" ${att("aria-label", "master.phones.group")}>
      <div class="ms-blend"><dj-fader name="cueMix" ${att("label", "master.blend")} flat step="0.01" fine="0.002" big="0.1" default="0.5" detent></dj-fader></div>
      <dj-knob name="phones" ${att("label", "master.phones")} scale="gain" bands="all" detent></dj-knob>
      <dj-choice name="route" ${att("label", "master.route")} options="${esc(routes)}"></dj-choice>
      <p class="ms-say"><span name="routeText"></span> <span name="late">${esc(BLUETOOTH_WORDS)}</span></p>
      <pd-delay name="delay"></pd-delay>
      <div class="ms-sink" name="sinkRow" hidden><dj-choice name="sink" ${att("label", "master.sink")}></dj-choice><dj-button name="find" ${att("label", "master.find")} ${att("aria", "master.find.how")}></dj-button></div></div>`
      : "";
    return `<div class="ms"><dj-knob name="level" ${att("label", "master.level")} scale="gain" bands="all" detent></dj-knob>
      <dj-meter name="meter" sides ${att("label", "master.meters")}></dj-meter>
      <p class="ms-most" name="most" hidden></p>
      <dj-button name="limit" ${att("label", "master.limiter")} toggle lamp></dj-button>
      <dj-choice name="curve" ${att("label", "cross.curve")} ${choices([["smooth", "cross.curve.smooth"], ["sharp", "cross.curve.sharp"]])}></dj-choice>${phones}</div>`;
  }

  wire(p) {
    this.bind(p.level, "level", say.gain);
    this.bind(p.limit, "limit");
    p.curve.addEventListener("input", () => this.rig.set("cross", "curve", p.curve.value));
    this.#most = 1;
    if (!p.route) return { level: p.level, meter: p.meter, limit: p.limit };
    this.bind(p.cueMix, "cueMix", sayBlend);
    this.bind(p.phones, "phones", say.gain);
    this.bind(p.route, "route");
    p.sink.addEventListener("input", () => this.rig.set(this.state.id, "sink", p.sink.value));
    p.find.addEventListener("click", () => this.#outputs(true));
    this.#routeSaid();
    if (/** @type {any} */ (this.rig).delay) p.delay.mount(/** @type {any} */ (this.rig).delay);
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
    p.sink.options = list.map((o, i) => [o.id, o.name || t("master.sink.named", { number: i + 1 })]);
    p.sink.value = this.state.controls.sink ?? "";
    p.sink.hidden = !list.length;
    if (ask) (list.length ? announce : sayLine)(list.length ? t("master.find.found", { n: list.length }) : t("master.find.none"));
  }

  draw(dt) {
    const { state, parts: p } = this;
    const curve = this.rig.get("cross")?.controls.curve;
    p.curve.hidden = !curve;
    if (curve && p.curve.value !== curve) p.curve.value = curve;
    const { most = 1 } = state;
    if (most !== this.#most) {
      this.#most = most;
      p.most.hidden = most >= 1;
      p.most.textContent = most >= 1 ? "" : t("loudest.on", { level: say.gain(most) });
    }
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
    const late = ms == null ? BLUETOOTH_WORDS : joined([t("master.late", { time: t("unit.ms", { v: ms }) }), BLUETOOTH_WORDS]);
    if (late !== this.#late) p.late.textContent = this.#late = late;
  }
}

customElements.define("dj-crossfader", DjCrossfader);
customElements.define("dj-master", DjMaster);
