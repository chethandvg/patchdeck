// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The looper of level 7 (DESIGN.md section 8): it shows its kind (kinds.js) and calls it; the sound is the engine's.
//   <dj-looper module="looper">  the loop ring (one turn is the loop; each layer a ring of its own sound, the oldest
//                                outside, the play mark going round), Record, Overdub, Play, Undo, Clear (a second
//                                press clears), the length (1, 2, 4 or 8 bars; set while there is no loop, and only to
//                                a length that fits at the desk's tempo), Level, and a line that says what it does.

import { BAND_NAMES, DjModule, announce, clock, levelOf, peakOf, rim, say, surface } from "@chethandvg/design-system";
import { CLEAR_MS, LOOP_BARS, LOOP_LAYERS, barsSaid, deskBpmOf, roomSaid } from "../kinds.js";
import "./looper.css";

/** Slots round each ring. */
const SLOTS = 32;
/** Counts theme changes, so that the ring is drawn again in the new theme's colours. */
let themes = 0;
document.addEventListener("dj-themechange", () => (themes += 1));

/** What a layer's slot shows of its place round the loop, 0 to 1: its loudest column there. */
const bandsAt = (/** @type {any} */ l, /** @type {number} */ p) => {
  const per = l.columns / SLOTS;
  return BAND_NAMES.map((band) => peakOf(l, band, p * l.columns, p * l.columns + per));
};

class DjLooper extends DjModule {
  static label = "Looper";
  static caption = "Record a few bars of what you play: they repeat on the bar, one turn of the ring a loop. Overdub adds a layer on the next turn; Undo takes the newest away.";
  #sf = /** @type {any} */ (null);
  #said = "";
  #turn = "";

  build() {
    return `<div class="lp"><div class="lp-show"><div class="lp-ring"><canvas name="ring"></canvas><i class="lp-mark" name="mark"></i><b class="lp-hub" name="hub" aria-hidden="true"></b></div>
      <div class="lp-keys"><dj-button name="record" label="Record" lamp size="l"></dj-button><dj-button name="overdub" label="Overdub" lamp></dj-button>
      <dj-button name="play" label="Play" toggle lamp></dj-button><dj-button name="undo" label="Undo"></dj-button><dj-button name="clear" label="Clear" lamp></dj-button></div></div>
      <p class="lp-say" name="say"></p>${this.caption}
      <div class="lp-foot"><dj-choice name="bars" label="Length"></dj-choice><dj-knob name="level" label="Level" scale="level" default="0.8"></dj-knob></div></div>`;
  }

  wire(p) {
    this.#sf = surface(p.ring);
    this.bind(p.play, "playing");
    this.bind(p.level, "level", say.level);
    p.bars.options = LOOP_BARS.map((b) => [b, barsSaid(b)]);
    p.bars.value = this.state.controls.bars;
    // The length is set while there is no loop, and only to one that fits; else the choice goes back and says why.
    p.bars.addEventListener("input", () => {
      const s = this.state;
      const bars = Number(p.bars.value);
      const why = s.layers.length ? `the length stays ${barsSaid(s.bars)} while there is a loop; Clear it first` : !s.fits.includes(bars) ? `${barsSaid(bars)} do not fit at ${deskBpmOf(this.rig).toFixed(1)} BPM` : "";
      if (why) {
        p.bars.value = s.controls.bars;
        return announce(`${this.label}: ${why}`);
      }
      this.rig.set(s.id, "bars", bars);
      announce(`${this.label}: length ${barsSaid(bars)}`);
    });
    return [p.ring, [p.record, p.overdub, p.play, p.undo, p.clear], [p.bars, p.level]];
  }

  press(name) {
    const act = /** @type {Record<string, () => string>} */ ({ record: this.state.record, overdub: this.state.overdub, undo: this.state.undo, clear: this.state.clear })[name];
    const said = act?.();
    if (said) announce(`${this.label}: ${said}`);
  }

  /** What the looper does now, in words. */
  #words() {
    const s = this.state;
    if (!s.on) return "Switched off: the loop keeps its place and is not heard.";
    if (!s.ready) return "Making room for the layers.";
    const take = s.layers.find((/** @type {any} */ l) => l.state !== "heard");
    const heard = s.layers.length - (take ? 1 : 0);
    const bpm = deskBpmOf(this.rig);
    const wait = `${s.wait.toFixed(1)} s`;
    if (take && !heard) return take.state === "waiting" ? `Waiting for the bar (${wait}), then recording ${barsSaid(s.bars)}.` : `Recording ${barsSaid(s.bars)}.`;
    if (take) return take.state === "waiting" ? `Layer ${s.layers.length} records the next turn (${wait}).` : `Recording layer ${s.layers.length}.`;
    if (!heard) {
      const fits = `${!s.fits.length ? "no length fits" : s.fits.length === LOOP_BARS.length ? "every length fits" : `up to ${barsSaid(Math.max(...s.fits))} fit`} at ${bpm.toFixed(1)} BPM`;
      return s.short ? `No loop: ${roomSaid(s, this.rig)} (${fits}).` : `No loop: pick a length and press Record (${fits}).`;
    }
    const tempo = Math.abs(s.loopBpm - bpm) >= 0.05 ? `The loop keeps ${s.loopBpm.toFixed(1)} BPM; the desk is at ${bpm.toFixed(1)}.` : `At ${s.loopBpm.toFixed(1)} BPM.`;
    return `${heard} layer${heard === 1 ? "" : "s"} of ${barsSaid(s.bars)}. ${tempo}${s.controls.playing ? "" : " Play is off."}`;
  }

  draw() {
    const { state: s, parts: p } = this;
    const words = this.#words();
    if (words !== this.#said) p.say.textContent = this.#said = words;
    if (Number(p.bars.value) !== Number(s.controls.bars)) p.bars.value = s.controls.bars;
    const take = s.layers.find((/** @type {any} */ l) => l.state !== "heard");
    const first = take && s.layers.length === 1;
    p.record.lamp(first ? (take.state === "recording" ? 1 : 0.5) : 0);
    p.overdub.lamp(take && !first ? (take.state === "recording" ? 1 : 0.5) : 0);
    p.clear.lamp(s.clearing && performance.now() - s.clearing < CLEAR_MS ? 1 : 0);
    // with less motion the play mark steps from beat to beat
    const beats = Math.max(1, s.bars * 4);
    const at = clock.reduced ? Math.floor(s.at * beats) / beats : s.at;
    const bar = s.bars ? Math.floor(s.at * s.bars) + 1 : 0;
    const hub = bar ? String(bar) : "";
    if (p.hub.textContent !== hub) p.hub.textContent = hub;
    // the play mark goes round clockwise, a turn a loop (only the mark moves: transform, on its own element)
    const turn = `rotate(${at.toFixed(4)}turn)`;
    if (turn !== this.#turn) p.mark.style.transform = this.#turn = turn;
    p.mark.hidden = !s.layers.length;
    this.#ring(at, levelOf(s.wide) * this.gate(0));
  }

  /**
   * The rings: one a layer, the oldest outside, each slot its sound at that place round the loop (clockwise from the
   * top), lit by the looper's calm light (a ring is longer than 80 px); a heard layer is brightest just behind the play
   * mark, a recording one lit where it has recorded, a waiting one an empty outline. Drawn again when the play mark
   * reaches another slot, the light changes, or the theme.
   * @param {number} at
   * @param {number} light
   */
  #ring(at, light) {
    const sf = this.#sf;
    const { ctx, w, h } = sf;
    const layers = this.state.layers;
    const key = `${layers.map((/** @type {any} */ l) => l.state[0]).join("")}|${Math.floor(at * SLOTS)}|${light.toFixed(2)}|${w}|${h}|${themes}`;
    if (!w || key === sf.key) return;
    sf.key = key;
    const R = Math.min(w, h) / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2 - R, h / 2 - R);
    const reach = R * 0.13;
    for (let k = 0; k < LOOP_LAYERS; k += 1) {
      const l = layers[k];
      const r0 = R * (0.8 - k * 0.19);
      // slot j of rim stands j / SLOTS of a turn anticlockwise: it shows the place (SLOTS - j) / SLOTS, so the loop runs clockwise
      const place = (/** @type {number} */ j) => ((SLOTS - j) % SLOTS) / SLOTS;
      const lit = (/** @type {number} */ j) => {
        const q = place(j);
        if (!l || l.state === "waiting") return 0;
        if (l.state === "recording") return q < at ? 1 - 0.5 * (at - q) : 0;
        return 1 - 0.5 * ((at - q + 1) % 1);
      };
      rim(ctx, { R, r0, reach, n: SLOTS, light, bands: (j) => (l ? bandsAt(l, place(j)) : [0, 0, 0]), k: lit });
    }
    ctx.restore();
  }
}

customElements.define("dj-looper", DjLooper);
