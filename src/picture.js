// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The picture of the visuals (level 7; DESIGN.md section 8): drawn from the same three readings as the rest of
// the desk, the calm light of a wide light (rig.tap: each band's level over every reading since the last frame,
// through two slow stages, levels.js widen), so the picture keeps the brief's flashing limits by construction:
// no part of it changes its brightness faster than a cable does, nothing pulses with the beat, and the low end
// of the ramp is amber-red, never pure red. Its motion is time: a place in the bar, and only while the source
// sounds; with less motion asked for, nothing travels or turns. In silence it is dark and completely still.
//   Rings    three rings, low innermost, each lit by its band (its width too, a little); an ink tick goes round
//            once a bar
//   Field    the colour code as bars that rise from the bottom, each as high and as bright as its band
//   Ribbons  the light as nested ribbons (low at the core), drawn as a waveform's slots PITCH px apart, passing
//            from right to left with the beat; music that starts from silence lights them all at once
// Every size keeps the limits the desk's picture keeps. A part of the picture is judged by the same 96 px at
// every size, so what the light moves is never drawn larger than on the desk (BEAT_PX, the desk's picture): the
// field's bars rise at most that far and are at most BAR_PX wide, and the ribbons are the desk's, as tall and as
// far apart, so a wider picture shows more of their past (as a waveform does) and a taller one shows them across
// its middle. Strength (0 to 1)
// is how much of the light the picture shows; it glides over 0.4 s. Another picture, or another source,
// cross-fades in FADE s from what was shown: a part of the picture differs between two looks by about a third of
// full brightness at most, so a change of a tenth there and back takes over half a second, and a hand held or
// tapping on an arrow key cannot make any part flash more than once a second. A part that goes dark fades out
// (its alpha), so it ends at the well behind it, not at the colour of an unlit lamp.
import { BANDS, BAND_NAMES, bandOf, clamp, follow, hzAt } from "@chethandvg/design-system/core.js";
import { words } from "./text.js";

/**
 * The kit's drawing helpers (design-system: shade, tone, slot), handed in by the element that draws, so this file
 * runs in Node too (the tests).
 * @typedef {{ shade: (f: number, level: number) => string, tone: (name: string) => string, slot: (...a: any[]) => void }} Paint
 */

export const PRESETS = Object.freeze(["rings", "field", "ribbons"]);
export const PRESET_NAMES = words({ rings: "visuals.rings", field: "visuals.field", ribbons: "visuals.ribbons" });
/** A source whose light is under this is silent: the picture does not move. */
export const STILL_BELOW = 0.02;
/** Columns of the ribbons a beat. */
export const PER_BEAT = 4;
/** CSS px from one column of the ribbons to the next, at every size (the desk's picture, 640 px wide, holds four bars). */
export const PITCH = 10;
/** The most columns kept: a picture 10 240 px wide. */
export const MOST = 1024;
/** The most CSS px the light moves an edge: the desk's picture (360 px high) less its margins. */
export const BEAT_PX = 352;
/** Steps in which what decides the drawing is kept (finer than the light's sixteen, for the fades). */
const STEPS = 256;
/** A value this close to where it glides to has arrived: a still picture is exactly still. */
const CAUGHT = 1 / (2 * STEPS);
/** Bars of the field, and the band of each. */
const FIELD = 32;
/** The widest a bar of the field is drawn (CSS px): on a wide picture the bars stand apart, so a part of 96 px holds no more of them than on the desk. */
export const BAR_PX = 48;
const FIELD_BANDS = Array.from({ length: FIELD }, (_, i) => bandOf(hzAt((i + 0.5) / FIELD)));
/** How fast Strength glides, in seconds. */
const GLIDE = 0.4;
/** How long another picture or source takes to cross-fade, in seconds. */
export const FADE = 1;
/** How long the ribbons' past takes to go dark once the source is silent (a fall of a second: they are wider than 80 px). */
const DARKEN = 1;
/** Seconds a calm light takes to rise once music starts (two stages of 0.12 s, to within a few per cent): the ribbons keep no past until then. */
const RISE = 1;
/** Where each ring lies, as a share of the largest. */
const RING = Object.freeze({ low: 0.32, mid: 0.6, high: 0.88 });

/** @param {number} v */
const q = (v) => Math.round(v * STEPS);
/** @param {number} v */
const qv = (v) => q(v) / STEPS;
/** `follow` that lands on its target once within CAUGHT. @param {number} now @param {number} to @param {number} seconds @param {number} time */
const glide = (now, to, seconds, time) => {
  const v = follow(now, to, seconds, time, time);
  return Math.abs(v - to) < CAUGHT ? to : v;
};
/** How much of a part lit at `lv` is drawn: all of it from a sixteenth of the light up, less below, none at 0. @param {number} lv */
const fadeOf = (lv) => Math.min(1, 16 * lv);
/** @param {string} b */
const bandKey = (b) => /** @type {"low" | "mid" | "high"} */ (b);
/** @param {string} p */
const presetKey = (p) => /** @type {"rings" | "field" | "ribbons"} */ (p);

/** @typedef {{ low: number, mid: number, high: number }} Bands */

export class Picture {
  /** The place in the bar the picture shows (beats): it moves with the desk's beat while the source sounds. */
  phase = 0;
  strength = 1;
  /** How much of the ribbons' past is shown: 1 while the source sounds, falling to 0 in silence. */
  held = 0;
  /** @type {Bands} the light shown: the source's, cross-faded from what was shown after a change */
  light = { low: 0, mid: 0, high: 0 };
  /** How much of each picture is shown: the one asked for 1, the others 0, cross-faded after a change. */
  mix = { rings: 0, field: 0, ribbons: 0 };
  /** The picture and the source of the last frame ("" before the first). */
  preset = "";
  source = "";
  /** After a change of picture or source: the pictures and the light shown then, and how far the cross-fade from them has come (1: done). */
  was = { mix: { rings: 0, field: 0, ribbons: 0 }, light: { low: 0, mid: 0, high: 0 } };
  blend = 1;
  /** The ribbons' columns, a ring of MOST: each band's light; `head` is the newest. */
  hist = { low: new Float32Array(MOST), mid: new Float32Array(MOST), high: new Float32Array(MOST) };
  head = 0;
  /** The quarter beat of the newest column (-1 before the first). */
  col = -1;
  /** Whether the module is switched on (off: the picture goes dark, cross-faded as another look). */
  on = true;
  /** Whether the picture moves (the source sounds and motion is not paused). */
  moving = false;
  /**
   * How many of the ribbons' columns were heard since the source last began to sound from dark: the older ones
   * (on the left) show the light now, so music that starts lights the whole picture at once, as it lights a
   * cable, and no front of light travels across it.
   */
  heard = 0;
  /** Seconds since the source last began to sound from dark. */
  lit = Infinity;

  /**
   * Once a frame.
   * @param {number} seconds Since the last frame.
   * @param {Bands} light The source's calm light (rig.tap).
   * @param {number} beat The desk's place in beats.
   * @param {{ strength: number, reduced: boolean, preset?: string, source?: string, on?: boolean }} look `on` false: the
   *   module is switched off, and the picture goes dark.
   */
  step(seconds, light, beat, { strength, reduced, preset = "rings", source = "", on = true }) {
    const first = !this.preset;
    this.strength = glide(this.strength, clamp(strength), seconds, GLIDE);
    // another picture or source, or the power switched: a cross-fade from what is shown now, its pictures and its
    // light, in FADE s (a key held on the power switch can then not flash the picture)
    if (!first && (preset !== this.preset || source !== this.source || on !== this.on)) {
      Object.assign(this.was.mix, this.mix);
      Object.assign(this.was.light, this.light);
      this.blend = 0;
    }
    this.preset = preset;
    this.source = source;
    this.on = on;
    this.blend = Math.min(1, this.blend + seconds / FADE);
    const t = this.blend;
    for (const p of PRESETS) {
      const k = presetKey(p);
      const to = p === preset ? 1 : 0;
      this.mix[k] = t < 1 ? this.was.mix[k] + (to - this.was.mix[k]) * t : to;
    }
    for (const b of BAND_NAMES) {
      const k = bandKey(b);
      const to = on ? clamp(light[k]) : 0;
      this.light[k] = t < 1 ? this.was.light[k] + (to - this.was.light[k]) * t : to;
    }
    const loud = Math.max(this.light.low, this.light.mid, this.light.high) > STILL_BELOW;
    // from dark: the past it shows is the light now, until the light has risen (RISE), so the rise does not travel
    if (loud && this.held * 16 < 0.5) this.lit = 0;
    this.lit += seconds;
    this.held = loud ? 1 : glide(this.held, 0, seconds, DARKEN);
    this.moving = loud && !reduced;
    if (!this.moving) {
      // less motion: nothing passes, the newest column shows the light now
      if (loud) this.#keep(this.head);
      return;
    }
    this.phase = beat;
    const c = Math.floor(beat * PER_BEAT);
    // a jump of the desk's place (a seek, the clock lining up) starts the columns from here
    if (this.col < 0 || c < this.col || c - this.col > MOST) this.col = c - 1;
    for (; this.col < c; this.col += 1) {
      this.head = (this.head + 1) % MOST;
      this.#keep(this.head);
      this.heard = this.lit < RISE ? 0 : Math.min(MOST, this.heard + 1);
    }
  }

  /** The light now into column `i`. @param {number} i */
  #keep(i) {
    for (const b of BAND_NAMES) this.hist[bandKey(b)][i] = this.light[bandKey(b)];
  }

  /** A band's light as drawn: times Strength, in STEPS steps. @param {string} b */
  #lv(b) {
    return qv(this.light[bandKey(b)] * this.strength);
  }

  /** Eighths of a column the ribbons have passed since the newest began, 0 to 7 (they stand while the picture is still). */
  get #slid() {
    return Math.floor(((this.phase * PER_BEAT) % 1) * 8);
  }

  /**
   * What decides the drawing, so that a frame that would draw the same is not drawn again (a still picture in
   * silence changes no pixel).
   * @param {number} w
   * @param {number} h
   */
  key(w, h) {
    const k = [w, h, q(this.strength), q(this.held)];
    for (const b of BAND_NAMES) k.push(q(this.light[bandKey(b)]), q(this.#lv(b)));
    for (const p of PRESETS) k.push(q(this.mix[presetKey(p)]));
    if (q(this.mix.rings)) k.push(Math.round((this.phase % 4) * 90));
    if (q(this.mix.ribbons)) k.push(this.col, this.heard, this.#slid);
    return k.join(",");
  }

  /**
   * Draws the picture on a canvas of w by h CSS px (its well shows behind): each picture as much as it is shown.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w
   * @param {number} h
   * @param {Paint} paint
   */
  draw(ctx, w, h, paint) {
    ctx.clearRect(0, 0, w, h);
    for (const p of PRESETS) {
      const a = qv(this.mix[presetKey(p)]);
      if (!a) continue;
      if (p === "field") this.#field(ctx, w, h, a, paint);
      else if (p === "ribbons") this.#ribbons(ctx, w, h, a, paint);
      else this.#rings(ctx, w, h, a, paint);
    }
    ctx.globalAlpha = 1;
  }

  /** @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h @param {number} a @param {Paint} paint */
  #rings(ctx, w, h, a, { shade, tone }) {
    const r = Math.min(w, h) * 0.45;
    const [cx, cy] = [w / 2, h / 2];
    const ring = (/** @type {string} */ b) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r * RING[bandKey(b)], 0, 2 * Math.PI);
      ctx.stroke();
    };
    ctx.lineCap = "round";
    // the rings at rest: hairlines in the line colour (what a lamp with no light is on the desk)
    ctx.globalAlpha = a;
    ctx.strokeStyle = tone("--dj-line");
    ctx.lineWidth = 1;
    for (const b of BAND_NAMES) ring(b);
    for (const b of BAND_NAMES) {
      const lv = this.#lv(b);
      const fade = a * fadeOf(lv);
      if (fade < 0.01) continue;
      ctx.globalAlpha = fade;
      ctx.strokeStyle = shade(BANDS[bandKey(b)].f, lv);
      ctx.lineWidth = r * (0.05 + 0.1 * lv);
      ring(b);
    }
    // the bar's clock: a thin ink tick outside the rings, round once a bar (beats at 12, 3, 6 and 9 o'clock)
    const t = ((this.phase % 4) / 4) * 2 * Math.PI - Math.PI / 2;
    ctx.globalAlpha = a;
    ctx.strokeStyle = tone("--dj-ink-3");
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(t) * r * 0.95, cy + Math.sin(t) * r * 0.95);
    ctx.lineTo(cx + Math.cos(t) * r * 1.05, cy + Math.sin(t) * r * 1.05);
    ctx.stroke();
  }

  /** @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h @param {number} a @param {Paint} paint */
  #field(ctx, w, h, a, { shade, tone }) {
    const gap = Math.max(2, w / FIELD / 6);
    const room = (w - gap * (FIELD - 1)) / FIELD; // each bar's place
    const bw = Math.min(room, BAR_PX);
    const base = h - 2;
    const reach = Math.min(h - 8, BEAT_PX); // as high as on the desk at most
    ctx.globalAlpha = a;
    ctx.fillStyle = tone("--dj-line");
    ctx.fillRect(0, base, w, 1);
    for (let i = 0; i < FIELD; i += 1) {
      const lv = this.#lv(FIELD_BANDS[i]);
      const fade = a * fadeOf(lv);
      if (fade < 0.01) continue;
      const tall = Math.max(bw / 2, reach * lv);
      ctx.globalAlpha = fade;
      ctx.fillStyle = shade((i + 0.5) / FIELD, lv);
      ctx.beginPath();
      ctx.roundRect(i * (room + gap) + (room - bw) / 2, base - tall, bw, tall, Math.min(bw / 2, 4));
      ctx.fill();
    }
  }

  /** @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h @param {number} a @param {Paint} paint */
  #ribbons(ctx, w, h, a, { slot }) {
    const k = qv(this.strength);
    const on = qv(a * this.held) * fadeOf(k);
    if (on <= 0.01) return;
    const sw = PITCH * 0.7;
    // the columns pass with the beat: between two quarter beats they slide by the part of one that has passed
    const slide = (this.#slid / 8) * PITCH;
    const unit = Math.min(h / 2 - 4, BEAT_PX / 2); // all three bands at full reach the edges of the desk's picture
    const { hist, light } = this;
    const n = Math.min(MOST, Math.ceil((w + sw) / PITCH) + 1);
    for (let i = 0; i < n; i += 1) {
      const x = w - i * PITCH - slide - sw / 2;
      const j = (this.head - i + MOST) % MOST;
      // a column heard since the light began; before it, the light now
      if (i < this.heard) slot(ctx, x, h / 2, sw, unit, hist.low[j], hist.mid[j], hist.high[j], true, k, on, false);
      else slot(ctx, x, h / 2, sw, unit, light.low, light.mid, light.high, true, k, on, false);
    }
  }
}
