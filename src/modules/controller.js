// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The hardware controller: <dj-controller module="controller">. It only
// watches: it has no sound and no ports. The page's one Control (control.js, the stage's `control`) does the
// work; this module shows it and offers its keys:
// - the outline of a generic controller (two jogs, six knobs, two faders, a crossfader, Play and Cue on each
//   side, sixteen pads, eight more keys), drawn in ink and line only: a part that is mapped is drawn solid,
//   and a part the hardware moves turns full ink and falls back in 0.4 s (at once, with less motion). Which
//   part stands for which bind follows the screen control it works (a deck's jog, Play and Cue on its side,
//   the crossfader, a channel's Level on a fader; the other sliders on the knobs, grid cells on the pads,
//   the other keys on the keys, in the order they were mapped);
// - what it is doing in words, and the last message heard;
// - Connect (while not connected), Input (with two or more controllers), Map (Map mode),
//   Export and Import (over a mapping it asks Replace or Keep mine);
// - the list of what is mapped: each row says the hardware control and the screen control, a control
//   change's Form (absolute, or an endless knob's relative form), and a Remove key that says what it removes.
// Every key works by keys, mouse and finger. In a browser without Web MIDI it offers none of them (no controller
// can work there, so a mapping has no use) and its words and caption say so.

import { DjModule, clock } from "@chethandvg/design-system";
import { MIDI_WORDS } from "../device.js";
import { download } from "../download.js";
import { FORM_WORDS, sourceWords } from "../mapping.js";
import { FORMS } from "../midi.js";
import { moduleWords } from "../names.js";
import { moreKey, moreOf } from "../sheet.js";
import { att, esc, html, num, says, t } from "../text.js";
import "./controller.css";

/** How long a moved part of the outline takes to fall back from full ink (s). */
const MOVED_S = 0.4;
/** The caption where the browser has no Web MIDI (the class's caption is the one with it). */
const NO_MIDI_CAPTION = t("control.caption.nomidi");

/** The outline's parts: [id, shape, numbers]. Keys and pads are rectangles; knobs, jogs' hubs, faders' caps fill when moved. */
const SLOTS = [
  ...Array.from({ length: 8 }, (_x, i) => [`key${i}`, "rect", 40 + i * 42, 8, 26, 12]),
  ["jogA", "jog", 72, 98, 46],
  ["jogB", "jog", 328, 98, 46],
  ...[36, 66].flatMap((y, row) => [160, 200, 240].map((x, k) => [`knob${row * 3 + k}`, "knob", x, y, 10])),
  ["faderA", "fader", 172, 88, 52],
  ["faderB", "fader", 228, 88, 52],
  ["cross", "cross", 172, 166, 56],
  ["playA", "rect", 30, 158, 30, 16],
  ["cueA", "rect", 78, 158, 30, 16],
  ["playB", "rect", 292, 158, 30, 16],
  ["cueB", "rect", 340, 158, 30, 16],
  ...Array.from({ length: 16 }, (_x, i) => [`pad${i}`, "rect", 40 + (i % 8) * 42, 190 + Math.floor(i / 8) * 24, 30, 18]),
];

/** One part of the outline as SVG: its outline, and its cap, which fills when the hardware moves it. @param {any[]} slot */
function partSVG([id, shape, a, b, c, d]) {
  const inner =
    shape === "rect"
      ? `<rect class="pdc-cap" x="${a}" y="${b}" width="${c}" height="${d}" rx="3"/>`
      : shape === "jog"
        ? `<circle cx="${a}" cy="${b}" r="${c}"/><circle class="pdc-cap" cx="${a}" cy="${b}" r="12"/>`
        : shape === "knob"
          ? `<circle class="pdc-cap" cx="${a}" cy="${b}" r="${c}"/>`
          : shape === "fader"
            ? `<line x1="${a}" y1="${b}" x2="${a}" y2="${b + c}"/><rect class="pdc-cap" x="${a - 8}" y="${b + c / 2 - 4}" width="16" height="8" rx="2"/>`
            : `<line x1="${a}" y1="${b}" x2="${a + c}" y2="${b}"/><rect class="pdc-cap" x="${a + c / 2 - 4}" y="${b - 8}" width="8" height="16" rx="2"/>`;
  return `<g class="pdc-part" data-slot="${id}">${inner}</g>`;
}

const OUTLINE = `<svg class="pdc-outline" name="outline" viewBox="0 0 400 236" role="img">${SLOTS.map(partSVG).join("")}</svg>`;

/** A message heard, in words. @param {import("../midi.js").Message} m */
const heardWords = (m) => says(sourceWords({ kind: m.type, channel: m.channel, number: m.number }), m.type !== "note" ? num(m.value) : m.value ? t("control.heard.on", { v: m.value }) : t("control.heard.off"));

/**
 * Which part of the outline stands for each bind (null: none; the outline has fewer parts than a mapping may have binds).
 * @param {import("../control.js").Control} c
 */
function slotsOf(c) {
  const free = { knob: 0, pad: 0, key: 0 };
  const take = (/** @type {"knob" | "pad" | "key"} */ kind, /** @type {number} */ most) => (free[kind] < most ? `${kind}${free[kind]++}` : null);
  return c.binds.map((bind) => {
    const target = c.targetFor(bind);
    if (!target) return null;
    const { type, spec } = target.module.state;
    const side = spec.deck && "BD".includes(spec.deck) ? "B" : "A";
    if (target.kind === "jog") return `jog${side}`;
    if (type === "deck" && (bind.to.part === "play" || bind.to.part === "cue")) return `${bind.to.part}${side}`;
    if (type === "crossfader" && target.kind === "range") return "cross";
    if (type === "channel" && bind.to.part === "level") return `fader${side}`;
    if (target.kind === "range") return take("knob", 6);
    if (target.kind === "cell") return take("pad", 16);
    return take("key", 8);
  });
}

class DjController extends DjModule {
  static label = t("control.name");
  static ports = "";

  /** @type {import("../control.js").Control | null} */
  #c = null;
  /** @type {(string | null)[]} the outline's part of each bind */
  #slots = [];
  /** @type {Map<string, { el: Element, at: number, shown: string }>} parts the hardware moved, and when */
  #moved = new Map();
  #heardAt = -1;
  #rows = "";
  /** The text of a file waiting for the person's answer: Replace or Keep mine. */
  #pending = "";

  build() {
    const more = `<div class="pd-two"><dj-button name="export" ${att("label", "control.export")} ${att("aria", "control.export.how")}></dj-button><dj-button name="import" ${att("label", "control.import")} ${att("aria", "control.import.how")}></dj-button></div><input name="file" type="file" accept=".json,application/json" hidden>
      <dj-choice name="input" ${att("label", "control.input")} hidden></dj-choice>
      <div class="pdc-ask" name="ask" hidden><p>${html("control.import.ask")}</p><div class="pd-two"><dj-button name="replace" ${att("label", "control.import.replace")} ${att("aria", "control.import.replace.how")}></dj-button><dj-button name="keep" ${att("label", "control.import.keep")} ${att("aria", "control.import.keep.how")}></dj-button></div></div>
      <p class="pd-say" name="count"></p><ul class="pdc-list" name="list" ${att("aria-label", "control.list")}></ul>`;
    return `<div class="pf pdc"><div class="pdc-main">${OUTLINE}<p class="pdc-status" name="status"></p><p class="pdc-heard" name="heard"></p></div>
      <div class="pf-foot"><dj-button name="connect" ${att("label", "control.connect")} ${att("aria", "control.connect.how")}></dj-button><dj-button name="map" ${att("label", "control.map")} toggle lamp ${att("aria", "control.map.how")}></dj-button>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
  }

  wire(p) {
    const c = /** @type {any} */ (this.closest("dj-stage"))?.control ?? null;
    this.#c = c;
    this.#rows = "";
    c?.addEventListener("change", this.#show);
    this.rig?.addEventListener("change", this.#show);
    p.input.addEventListener("input", () => c?.choose(p.input.value));
    p.file.addEventListener("change", async () => {
      const file = p.file.files?.[0];
      p.file.value = "";
      if (!file || !c) return;
      const text = await file.text();
      if (c.importFile(text) !== "ask") return;
      this.#pending = text;
      p.ask.hidden = false;
      p.replace.button.focus();
    });
    p.list.addEventListener("click", (/** @type {any} */ e) => {
      const key = e.target.closest("button[data-remove]");
      if (key) c?.remove(Number(key.dataset.remove));
    });
    p.list.addEventListener("change", (/** @type {any} */ e) => {
      const form = e.target.closest("select[data-form]");
      if (form) c?.setForm(Number(form.dataset.form), form.value);
    });
    this.#show();
    return [p.outline, [p.status, p.heard], [...this.querySelectorAll(".pdc-keys, .pdc-list")]];
  }

  unwire() {
    this.#c?.removeEventListener("change", this.#show);
    this.rig?.removeEventListener("change", this.#show);
  }

  press(name) {
    const c = this.#c;
    const p = this.parts;
    if (!c) return;
    if (name === "connect") c.connect();
    else if (name === "map") p.map.pressed = c.map(p.map.pressed);
    else if (name === "import") p.file.click();
    else if (name === "export") {
      const { name: file, text } = c.exportFile();
      download(file, new Blob([text], { type: "application/json" }));
      c.say(t("control.exported", { file }));
    } else if (name === "replace" || name === "keep") {
      p.ask.hidden = true;
      if (name === "replace") c.importFile(this.#pending, true);
      else c.say(t("control.import.kept"));
      this.#pending = "";
      p.import.button.focus();
    }
  }

  /** What the Control says now: its words, the keys it offers, the list, the outline's mapped parts. */
  #show = () => {
    const c = this.#c;
    const p = this.parts;
    if (!p?.status || !this.state) return;
    const midi = !!c?.caps.midi;
    p.status.textContent = c?.status ?? MIDI_WORDS.none;
    p.connect.hidden = !midi || !!c?.ports;
    for (const part of [p.map, p.export, p.import, p.count, p.list]) part.hidden = !midi;
    const caption = this.querySelector(".dj-m-caption");
    const teach = midi ? DjController.caption : NO_MIDI_CAPTION;
    if (caption && caption.textContent !== teach) caption.textContent = teach;
    if (c && p.map.pressed !== c.mapping) p.map.pressed = c.mapping;
    const inputs = c?.ports?.inputs ?? [];
    p.input.hidden = inputs.length < 2;
    const names = inputs.map((/** @type {any} */ i) => i.name);
    if (inputs.length >= 2 && p.input.names !== names.join("\n")) {
      p.input.names = names.join("\n");
      p.input.options = names.map((/** @type {string} */ n) => [n, n]);
    }
    if (inputs.length >= 2) p.input.value = c?.ports?.input?.name ?? "";
    if (!c) return;
    const binds = c.binds;
    const said = binds.map((b) => c.wordsFor(b));
    const n = binds.length;
    p.count.textContent = !n ? t("control.count.none") : c.port ? t("control.count.of", { n, name: c.port }) : t("control.count", { n });
    const rows = binds.map((b, i) => `${JSON.stringify(b)}${said[i].target}`).join("\n");
    if (rows !== this.#rows) {
      this.#rows = rows;
      p.list.innerHTML = binds
        .map((b, i) => {
          const { source, target, here } = said[i];
          const form = b.from.kind !== "cc" ? "" : `<label class="pdc-form"><span>${html("control.form")}</span><select data-form="${i}" ${att("aria-label", "control.form.of", { source })}>${FORMS.map((f) => `<option value="${f}"${(b.form ?? "absolute") === f ? " selected" : ""}>${esc(FORM_WORDS[f])}</option>`).join("")}</select></label>`;
          return `<li class="pdc-row"${here ? "" : " data-away"}><p class="pdc-pair"><span class="pdc-from">${esc(source)}</span> <span aria-hidden="true">→</span><span class="dj-sr">${html("control.to")}</span> <span class="pdc-to">${esc(target)}</span></p>${form}<button type="button" class="pd-key" data-remove="${i}" ${att("aria-label", "control.remove.of", { source, target })}>${html("control.remove")}</button></li>`;
        })
        .join("");
    }
    this.#slots = slotsOf(c);
    const mapped = new Set(this.#slots);
    for (const part of p.outline.querySelectorAll(".pdc-part")) part.toggleAttribute("data-mapped", mapped.has(part.getAttribute("data-slot")));
    p.outline.setAttribute("aria-label", t("control.outline", { n: mapped.size - (mapped.has(null) ? 1 : 0) }));
  };

  draw() {
    const c = this.#c;
    const p = this.parts;
    if (!c) return;
    const now = performance.now();
    const last = c.last;
    if (last && last.t !== this.#heardAt) {
      this.#heardAt = last.t;
      const what = heardWords(last.message);
      p.heard.textContent = last.plays ? t("control.heard.plays", { what, module: moduleWords(last.plays) }) : t(last.bind < 0 ? "control.heard.unmapped" : "control.heard", { what });
      const slot = last.bind >= 0 ? this.#slots[last.bind] : null;
      const el = slot && p.outline.querySelector(`[data-slot="${slot}"]`);
      if (el) this.#moved.set(slot, { el, at: now, shown: "" });
    }
    // a moved part: full ink, then back over MOVED_S (with less motion: full ink for that time, then at once back)
    for (const [slot, m] of this.#moved) {
      const age = (now - m.at) / 1000;
      const k = clock.reduced ? (age < MOVED_S ? 1 : 0) : Math.max(0, 1 - age / MOVED_S);
      const shown = k.toFixed(2);
      if (shown !== m.shown) /** @type {HTMLElement} */ (m.el).style.setProperty("--hit", (m.shown = shown));
      if (!k) this.#moved.delete(slot);
    }
  }
}

if (!customElements.get("dj-controller")) customElements.define("dj-controller", DjController);
