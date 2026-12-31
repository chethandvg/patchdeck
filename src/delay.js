// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How late this device's output is, and what the person can do about it: <pd-delay>, a key that opens a dialog. It stands on the
// master where the headphones are chosen, in Settings, and with "every phone a speaker" (event/), with or without an event.
//   - by the browser's figures (device.js, outputDelay), and the person's own offset on top, set in steps
//   - a word when the output looks like Bluetooth, said as the guess it is: a browser may report Bluetooth as if it were a cable
//   - tap to calibrate (taps.js): a steady click, the person taps along; the middle of the taps and their spread are said, and
//     taps that are too few or too uneven give nothing. What a person taps early by habit is found on an output whose delay
//     the browser knows, kept, and taken off
// The offset is this device's, kept on it, and holds at once for everything that asks when a sound is heard: the lights on an output that is
// far behind, the recorder's markers, the time from a key to its sound, a guest's hits, the phones that play together.
//   mount({ row, start })   `start` gives, inside a press, what has the audio context (`ctx`): the page's sound; its `level`, how
//                           loud the person set that sound, holds for the click too. What it is given also says how the
//                           tool stands, for a lesson: `open`, and `found`, what the taps gave

import { announce, named } from "@chethandvg/design-system";
import { bluetoothSign, heardAt, keepHabit, keptOffset, outputDelay, outputName, outputNow, setOffset } from "./device.js";
import { OutClock } from "./event/follow.js";
import { playAt } from "./event/sweep.js";
import { CLICK_MS, TAPS, Taps, clickAt } from "./taps.js";
import { att, html, joined, t, words } from "./text.js";
import { whyOf } from "./why.js";
import "./delay.css";

/** The steps of the offset (ms). */
const STEPS = [-10, -1, 1, 10];
/** Clicks are put on their time this far ahead (s), and looked after this often (ms). */
const AHEAD = 1.5;
const ROUND_MS = 200;
/** A tapping habit moves by about this much from one session to the next (ms; the owner's two, DJ build plan, section 17), so an offset found by tapping is no better than that. */
const HABIT_MOVES_MS = 50;
/** An offset set in steps by ear (evenly spaced sweeps are in time) is no better than about this (ms). A guess: a person hears two clicks as two from 5 to 10 ms on (event/follow.js). */
const BY_EAR_MS = 5;
const SIGN = words({ late: "speaker.delay.sign.late", name: "speaker.delay.sign.name" });
const HOW = words({ hand: "speaker.delay.how.hand", tap: "speaker.delay.how.tap", mic: "speaker.delay.how.mic" });

const ms = (/** @type {number} */ v) => t("unit.ms", { v: Math.round(v) });

/** @typedef {{ row: import("./device.js").Settings, start: () => Promise<{ ctx: AudioContext, level?: number }>, open?: boolean, found?: { offset: number, late: number, sure: number } | null }} Deps */

class PdDelay extends HTMLElement {
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {Deps | null} */
  #deps = null;
  /** @type {{ ctx: AudioContext, level?: number } | null} what `start` gave */
  #source = null;
  /** @type {AudioContext | null} */
  #ctx = null;
  #most = 0;
  #name = "";
  /** @type {{ taps: Taps, out: OutClock, first: number, next: number, undo: (() => void)[], timer: any } | null} a run of clicks */
  #run = null;
  /** @type {{ offset: number, late: number, sure: number } | null} what the last run found */
  #found = null;

  connectedCallback() {
    if (this.parts.open) return;
    this.innerHTML = `<dj-button name="open" ${att("label", "speaker.delay")} ${att("aria", "speaker.delay.how")}></dj-button>
<dialog class="pd-sh-dialog pd-dl" name="box" ${att("aria-label", "speaker.delay")}>
  <h2 class="pd-sh-title">${html("speaker.delay")}</h2>
  <p>${html("speaker.delay.about")}</p>
  <p name="figures"></p>
  <p name="sign" hidden></p>
  <div class="pd-sh-keys" role="group" ${att("aria-label", "speaker.delay.offset")}>
    ${STEPS.map((by) => `<button type="button" class="pd-key" data-by="${by}" ${att("aria-label", by < 0 ? "speaker.delay.earlier" : "speaker.delay.later", { time: ms(Math.abs(by)) })}>${html(by < 0 ? "speaker.delay.less" : "speaker.delay.more", { v: Math.abs(by) })}</button>`).join("")}
    <button type="button" class="pd-key" name="none">${html("speaker.delay.none")}</button>
  </div>
  <h3 class="pd-dl-sub">${html("speaker.tap")}</h3>
  <p>${html("speaker.tap.about")}</p>
  <div class="pd-sh-keys">
    <button type="button" class="pd-key" name="click">${html("speaker.tap.start")}</button>
    <button type="button" class="pd-key pd-dl-tap" name="tap" disabled>${html("speaker.tap.here")}</button>
  </div>
  <p name="said" role="status"></p>
  <div class="pd-sh-keys" name="result" hidden>
    <button type="button" class="pd-key" name="use"></button>
    <button type="button" class="pd-key" name="habit">${html("speaker.tap.habit")}</button>
  </div>
  <div class="pd-sh-keys"><button type="button" class="pd-key" name="close">${html("credits.close")}</button></div>
</dialog>`;
    const p = (this.parts = named(this));
    p.open.addEventListener("click", () => this.#open());
    p.close.addEventListener("click", () => p.box.close());
    p.box.addEventListener("close", () => {
      this.#stop();
      if (this.#deps) this.#deps.open = false;
    });
    // Escape closes this dialog alone, not the panel it stands in
    p.box.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => e.key === "Escape" && e.stopPropagation());
    for (const key of p.box.querySelectorAll("[data-by]")) key.addEventListener("click", () => this.#set((this.#deps?.row.outputOffsetMs ?? 0) + Number(key.dataset.by), "hand", BY_EAR_MS));
    p.none.addEventListener("click", () => this.#set(0, ""));
    p.click.addEventListener("click", () => (this.#run ? this.#stop(t("speaker.tap.stopped")) : this.#start()));
    // a tap is taken as the finger or the key comes down, at the moment the browser says it did
    p.tap.addEventListener("pointerdown", (/** @type {PointerEvent} */ e) => this.#tap(e.timeStamp));
    p.tap.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => (e.key === " " || e.key === "Enter") && !e.repeat && this.#tap(e.timeStamp));
    p.use.addEventListener("click", () => {
      const found = this.#found;
      if (!found) return;
      this.#result(null);
      if (this.#set(found.offset, "tap", found.sure + HABIT_MOVES_MS)) this.#say(t("speaker.tap.used", { time: ms(found.offset) }));
    });
    p.habit.addEventListener("click", () => {
      const found = this.#found;
      if (!found) return;
      keepHabit(Math.round(found.late));
      this.#result(null);
      this.#say(t("speaker.tap.habit.kept", { time: ms(found.late) }));
    });
  }

  disconnectedCallback() {
    this.#stop();
  }

  /** @param {Deps} deps */
  mount(deps) {
    this.#deps = deps;
  }

  #open() {
    if (!this.#deps) return;
    this.#deps.open = true;
    this.parts.box.showModal();
    this.#say("");
    this.#draw();
    void this.#sound();
  }

  /** The page's sound: this press may start it. Null where there is none, which is said. */
  async #sound() {
    try {
      const source = (this.#source = await /** @type {{ start: () => Promise<{ ctx: AudioContext, level?: number }> }} */ (this.#deps).start());
      const { ctx } = source;
      this.#ctx = ctx;
      this.#name = await outputName(ctx);
      this.#draw();
      return ctx;
    } catch (err) {
      this.#say(t("speaker.nosound", { why: whyOf(err) }));
      return null;
    }
  }

  /** @param {string} text */
  #say(text) {
    this.parts.said.textContent = text;
  }

  #draw() {
    const { parts: p } = this;
    const row = this.#deps?.row;
    if (!row) return;
    const ctx = this.#ctx;
    const { how } = keptOffset();
    const own = row.outputOffsetMs;
    if (ctx) this.#most = Math.max(this.#most, (ctx.outputLatency ?? 0) * 1000);
    const { totalMs = 0, outputLatency = null, baseLatency = null } = ctx ? outputDelay(ctx, row) : {};
    const figures = !ctx ? t("speaker.delay.unknown") : outputLatency === null && baseLatency === null ? t("speaker.delay.unsaid") : t("speaker.delay.browser", { time: ms(totalMs - own) });
    p.figures.textContent = joined([figures, t("speaker.delay.own", { time: ms(own) }), own !== 0 && how && HOW[how], own !== 0 && ctx && t("speaker.delay.total", { time: ms(totalMs) })], "kit.sentences.stopped");
    const sign = ctx ? bluetoothSign(ctx, row, { most: this.#most, name: this.#name }) : "";
    p.sign.hidden = !sign;
    p.sign.textContent = sign ? joined([SIGN[sign], t("speaker.delay.sign.do")], "kit.sentences.stopped") : "";
  }

  /** @param {number} to @param {"" | "hand" | "tap"} how @param {number} [spread] */
  #set(to, how, spread = 0) {
    const row = this.#deps?.row;
    if (!row) return false;
    const out = this.#ctx && outputNow(this.#ctx, row, { most: this.#most, name: this.#name });
    const ok = setOffset(row, Math.round(to), { how: Math.round(to) === 0 ? "" : how, spread, out });
    this.#draw();
    announce(ok ? t("speaker.delay.own", { time: ms(row.outputOffsetMs) }) : t("speaker.delay.range", { least: ms(row.offsetRangeMs[0]), most: ms(row.offsetRangeMs[1]) }));
    if (!ok) this.#say(t("speaker.delay.range", { least: ms(row.offsetRangeMs[0]), most: ms(row.offsetRangeMs[1]) }));
    return ok;
  }

  // --- tap to calibrate ----------------------------------------------------------------------------------------

  async #start() {
    const p = this.parts;
    this.#result(null);
    const ctx = await this.#sound();
    if (!ctx || this.#run || !p.box.open) return;
    const level = () => this.#source?.level ?? 1;
    if (!(level() > 0)) return this.#say(t("speaker.tap.down"));
    const bare = { .../** @type {import("./device.js").Settings} */ (this.#deps?.row), outputOffsetMs: 0 };
    const click = clickAt(ctx.sampleRate);
    const first = ctx.currentTime + 1;
    const run = (this.#run = { taps: new Taps(), out: new OutClock(), first, next: 0, undo: /** @type {(() => void)[]} */ ([]), timer: 0 });
    const round = () => {
      for (; first + (run.next * CLICK_MS) / 1000 < ctx.currentTime + AHEAD; run.next += 1) run.undo.push(playAt(ctx, click, first + (run.next * CLICK_MS) / 1000, level()));
      run.undo = run.undo.slice(-4); // those that sounded need no taking back
      run.out.take(ctx.currentTime * 1000, heardAt(ctx, ctx.currentTime, bare));
      if (run.taps.stopped(performance.now(), run.out.heard(first * 1000))) this.#stop(t("speaker.tap.few", { n: TAPS }));
    };
    run.timer = setInterval(round, ROUND_MS);
    round();
    p.click.textContent = t("speaker.tap.stop");
    p.tap.disabled = false;
    p.tap.focus();
    this.#say(t("speaker.tap.now", { n: TAPS }));
  }

  /** The clicks stop; a run that was not done says why. @param {string} [said] */
  #stop(said) {
    const run = this.#run;
    if (!run) return;
    this.#run = null;
    clearInterval(run.timer);
    for (const undo of run.undo) undo();
    const p = this.parts;
    if (document.activeElement === p.tap) p.click.focus(); // a key that goes out of use never drops the focus
    p.tap.disabled = true;
    p.click.textContent = t("speaker.tap.start");
    if (said !== undefined) this.#say(said);
  }

  /** @param {number} at The page's time of the tap (ms). */
  #tap(at) {
    const run = this.#run;
    if (!run?.out.ready || !run.taps.take(at, run.out.heard(run.first * 1000))) return;
    this.#say(t("speaker.tap.count", { n: run.taps.count, of: TAPS }));
    if (run.taps.count < TAPS) return;
    const r = run.taps.result();
    if ("why" in r) return this.#stop(r.why === "uneven" ? t("speaker.tap.uneven", { time: ms(r.spread) }) : t("speaker.tap.few", { n: TAPS }));
    const { habit } = keptOffset();
    const row = /** @type {import("./device.js").Settings} */ (this.#deps?.row);
    const [lo, hi] = row.offsetRangeMs;
    this.#stop(joined([t(r.late < 0 ? "speaker.tap.early" : "speaker.tap.late", { time: ms(Math.abs(r.late)), spread: ms(r.spread) }), habit === null ? t("speaker.tap.habit.unknown") : t("speaker.tap.habit.off", { time: ms(habit) })], "kit.sentences.stopped"));
    this.#result({ offset: Math.max(lo, Math.min(hi, Math.round(r.late - (habit ?? 0)))), late: r.late, sure: r.sure });
  }

  /** @param {{ offset: number, late: number, sure: number } | null} found */
  #result(found) {
    const p = this.parts;
    if (!found && p.result.contains(document.activeElement)) p.click.focus();
    this.#found = found;
    if (this.#deps) this.#deps.found = found;
    p.result.hidden = !found;
    if (!found) return;
    p.use.textContent = t("speaker.tap.use", { time: ms(found.offset) });
    p.use.focus();
  }
}

customElements.define("pd-delay", PdDelay);
