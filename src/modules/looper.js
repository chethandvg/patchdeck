// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The looper: it shows its kind (kinds.js) and calls it; the sound is the engine's.
//   <dj-looper module="looper">  the loop ring (one turn is the loop; each layer a ring of its own sound, the oldest
//                                outside, the play mark going round), Record, Overdub, Play, Undo, Clear (a second
//                                press clears), the length (1, 2, 4 or 8 bars; set while there is no loop, and only to
//                                a length that fits at the desk's tempo), Level, and a line that says what it does.

import { BAND_NAMES, DjModule, announce, clock, levelOf, peakOf, rim, say, surface } from "@chethandvg/design-system";
import { CLEAR_MS, LOOP_BARS, LOOP_LAYERS, deskBpmOf, roomSaid } from "../kinds.js";
import { sayLine } from "../line.js";
import { moreKey, moreOf } from "../sheet.js";
import { tabRule } from "../tabs.js";
import { att, joined, num, says, t } from "../text.js";
import { bpmNumber, sayBars, sayBpm } from "../units.js";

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
  static label = t("looper.name");
  static ports = "";
  #sf = /** @type {any} */ (null);
  #said = "";
  #turn = "";

  build() {
    const more = `<dj-choice name="bars" ${att("label", "looper.length")}></dj-choice><dj-knob name="level" ${att("label", "looper.level")} scale="level" default="0.8"></dj-knob>`;
    return `<div class="pf lp"><div class="lp-show"><div class="lp-ring"><canvas name="ring"></canvas><i class="lp-mark" name="mark"></i><b class="lp-hub" name="hub" aria-hidden="true"></b></div><p class="pd-say" name="say"></p></div>
      <div class="pf-foot" data-keys="6"><dj-button name="record" ${att("label", "looper.record")} lamp></dj-button><dj-button name="overdub" ${att("label", "looper.overdub")} lamp></dj-button><dj-button name="play" ${att("label", "looper.play")} toggle lamp></dj-button>
      <dj-button name="undo" ${att("label", "looper.undo")}></dj-button><dj-button name="clear" ${att("label", "looper.clear")} lamp></dj-button>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
  }

  wire(p) {
    this.#sf = surface(p.ring);
    this.bind(p.play, "playing");
    this.bind(p.level, "level", say.level);
    p.bars.options = LOOP_BARS.map((b) => [b, sayBars(b)]);
    p.bars.value = this.state.controls.bars;
    // The length is set while there is no loop, and only to one that fits; else the choice goes back and says why.
    p.bars.addEventListener("input", () => {
      const s = this.state;
      const bars = Number(p.bars.value);
      const why = s.layers.length ? t("looper.length.stays", { bars: sayBars(s.bars) }) : !s.fits.includes(bars) ? t("looper.no.fit", { bars: sayBars(bars), bpm: sayBpm(deskBpmOf(this.rig)) }) : "";
      if (why) {
        p.bars.value = s.controls.bars;
        return sayLine(says(this.label, why));
      }
      this.rig.set(s.id, "bars", bars);
      announce(says(this.label, t("looper.length.said", { bars: sayBars(bars) })));
    });
    return [p.ring, [p.record, p.overdub, p.play, p.undo, p.clear], [p.bars, p.level]];
  }

  press(name) {
    const act = /** @type {Record<string, () => string>} */ ({ record: this.state.record, overdub: this.state.overdub, undo: this.state.undo, clear: this.state.clear })[name];
    const said = act?.();
    if (said) announce(says(this.label, said));
  }

  /** What the looper does now, in words. */
  #words() {
    const s = this.state;
    if (!s.on) return t("looper.is.off");
    if (!s.ready) return t("looper.is.making");
    const take = s.layers.find((/** @type {any} */ l) => l.state !== "heard");
    const heard = s.layers.length - (take ? 1 : 0);
    const bpm = deskBpmOf(this.rig);
    const [bars, n] = [sayBars(s.bars), s.layers.length];
    if (take?.state === "waiting") {
      const wait = t("unit.seconds", { v: num(s.wait, { digits: 1 }) });
      return heard ? t("looper.is.waiting.layer", { number: n, wait }) : t("looper.is.waiting", { wait, bars });
    }
    if (take) return heard ? t("looper.is.recording.layer", { number: n }) : t("looper.is.recording", { bars });
    if (!heard) {
      const at = sayBpm(bpm);
      const fits = !s.fits.length ? t("looper.fits.none", { bpm: at }) : s.fits.length === LOOP_BARS.length ? t("looper.fits.all", { bpm: at }) : t("looper.fits.most", { bars: sayBars(Math.max(...s.fits)), bpm: at });
      if (s.short) return t("looper.is.empty.short", { room: roomSaid(s, this.rig), fits });
      return s.fits.length === LOOP_BARS.length ? t("looper.is.empty") : t("looper.is.empty.some", { fits });
    }
    const tempo = Math.abs(s.loopBpm - bpm) >= 0.05 ? t("looper.is.tempo.own", { bpm: sayBpm(s.loopBpm), desk: bpmNumber(bpm) }) : t("looper.is.tempo", { bpm: sayBpm(s.loopBpm) });
    return joined([t("looper.is.heard", { n: heard, bars }), tempo, !s.controls.playing && t("looper.is.silent")], "kit.sentences.stopped");
  }

  draw() {
    const { state: s, parts: p } = this;
    const words = joined([this.#words(), tabRule(this.rig, "loop")], "kit.sentences.stopped");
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
    const hub = bar ? num(bar) : "";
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
