// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The live inputs of the free desk (DESIGN.md section 8, second batch): three modules on one frame, and the header's sign.
//   <dj-mic module="mic">      the microphone, between the music and the master: Open (only this press asks the browser for it),
//                              Talk (a switch) and Hold to talk (while it is held), Level, a meter of the voice, which
//                              microphone, what the browser really applied to it, one plain line on howling, and under More how
//                              far and how soon the music dips behind the voice
//   <dj-line module="line:C">  an outside input in a deck's place, feeding the strip of its letter: Open, Hear (off at first),
//                              Level, a meter, which input, and two plain lines: what it cannot do (it is no track), and whose
//                              responsibility the music is
//   <dj-tab module="tab:C">    experimental: the sound of another tab of this browser in a deck's place, picked in the browser's
//                              own dialog at every Open: Open, Hear, Level, a meter, and three plain lines: what it cannot do,
//                              that it is never recorded and never sent on, and whose responsibility it is. Where the browser
//                              cannot give a tab's sound, it says so and Open waits
//   <pd-inputs>                in the header, for each of them on the desk: open or closed, and while it is open a key that
//                              closes it. A row stands from when its module does, so opening an input moves nothing on the page
// The meter shows what comes in after Level, also while Talk or Hear is off, so a person sees the sound before anyone hears it.
// The page's inputs (inputs.js, rig.inputs) do the work; an element only asks them, and shows the module's `live` and `voice`.

import { DjModule, announce, say } from "@chethandvg/design-system";
import { CONTROLS } from "@chethandvg/web-audio-kit/table.js";
import { appliedWords, delayWords, isInput } from "../inputs.js";
import { DIP_FALLS, dipDb, talks } from "../kinds.js";
import { moduleWords } from "../names.js";
import { att, esc, html, joined, num, says, t } from "../text.js";
import { sayShort } from "../units.js";
import { holdKey } from "./hold.js";
import "./inputs.css";

/** How far the music dips, said: "−12.0 dB", or that it does not. @param {number} v */
const sayDip = (v) => (dipDb(v) ? say.db(dipDb(v)) : t("mic.depth.none"));

/** What the microphone and the outside input share: Open, the control that lets the sound out, Level, the meter, the device, the words. */
class LiveInput extends DjModule {
  /** The control that lets the sound out, and its words. @type {{ name: string, on: import("../text.js").TextKey, off: import("../text.js").TextKey }} */
  static out = { name: "", on: "mic.talk.on", off: "mic.talk.off" };
  #devices = /** @type {any} */ (null);
  #offered = "";
  #said = "";

  get inputs() {
    return this.rig?.inputs ?? null;
  }

  get opened() {
    return this.state.live.state === "open";
  }

  /** @param {{ keys: string, open: string, lines: string, more?: string, device?: boolean }} parts `device`: there are devices to choose from. */
  shell({ keys, open, lines, more = "", device = true }) {
    return `<div class="li"><div class="li-keys"><dj-button name="open" ${att("label", "input.open")} ${open} size="l" toggle lamp></dj-button>${keys}</div>
      <div class="li-run"><dj-knob name="level" ${att("label", "input.level")} scale="gain" bands="all" detent></dj-knob><dj-meter name="meter" ${att("label", "input.meter", { input: this.label })}></dj-meter></div>
      <div class="li-about">${device ? `<dj-choice name="device" ${att("label", "input.device")}></dj-choice>` : ""}<p class="li-say" name="say"></p>${lines}</div>${this.caption}${more}</div>`;
  }

  wire(p) {
    this.#devices = null;
    this.#offered = this.#said = "";
    this.bind(p.level, "level", say.gain);
    p.device?.addEventListener("input", () => {
      this.inputs?.choose(this.state.id, p.device.value);
      announce(t("kit.told", { module: this.label, control: p.device.text, choice: p.device.chosen }));
    });
    return [p.open.parentElement, p.level.parentElement, p.say.parentElement];
  }

  press(name, key) {
    const { state, inputs } = this;
    const { out } = /** @type {typeof LiveInput} */ (this.constructor);
    if (name === "open") {
      if (state.live.state === "closed") inputs?.open(state.id); // inside the press: the browser may ask only then
      else inputs?.close(state.id);
    } else if (name === out.name) {
      if (!this.opened) {
        key.pressed = false;
        return announce(says(this.label, t("input.open.first")));
      }
      this.rig.set(state.id, name, key.pressed);
      announce(says(this.label, t(key.pressed ? out.on : out.off)));
    }
  }

  /** The devices the choice offers: the browser's own choice, each it lists, and the one chosen before where it is away. */
  #offer() {
    const { inputs, parts: p } = this;
    if (!inputs || !p.device) return;
    const chosen = inputs.chosen(this.state.id);
    if (inputs.devices !== this.#devices) {
      this.#devices = inputs.devices;
      const away = chosen && !inputs.devices.some((/** @type {{ id: string }} */ d) => d.id === chosen);
      const options = [["", t("input.device.any")], ...inputs.devices.map((/** @type {{ id: string, name: string }} */ d, /** @type {number} */ i) => [d.id, d.name || t("input.device.named", { number: i + 1 })]), ...(away ? [[chosen, t("input.device.away")]] : [])];
      // the browser lists them anew each time an input opens: the same ones leave the keys, and the focus on one, as they are
      const offered = JSON.stringify(options);
      if (offered !== this.#offered) {
        this.#offered = offered;
        const held = p.device.contains(document.activeElement);
        p.device.options = options;
        p.device.value = chosen;
        if (held) p.device.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
      }
    }
    if (p.device.value !== chosen) p.device.value = chosen;
  }

  /** The words for closed, asking the browser, and open. */
  get closedWords() {
    return t("line.is.closed");
  }
  get askingWords() {
    return t("input.opening");
  }
  get openWords() {
    return t("input.open.from", { device: this.state.live.name || t("input.device.any") });
  }

  /** What the input does now, in words: closed (and why), asking, or open with what the browser applied and how late it is. */
  #words() {
    const { live, type, on } = this.state;
    if (live.state === "opening") return this.askingWords;
    if (live.state === "open") return joined([this.openWords, appliedWords(type, live.applied), delayWords(live.delay)], "kit.sentences.stopped");
    return live.why || (on ? this.closedWords : t("input.is.off"));
  }

  draw(dt) {
    const { state, parts: p } = this;
    const { live, voice, controls } = state;
    const { out } = /** @type {typeof LiveInput} */ (this.constructor);
    const wanted = live.state !== "closed";
    if (p.open.pressed !== wanted) p.open.pressed = wanted;
    p.open.lamp((this.opened ? 1 : wanted ? 0.5 : 0) * this.gate(0));
    if (p[out.name].pressed !== controls[out.name]) p[out.name].pressed = controls[out.name];
    p[out.name].lamp(controls[out.name] ? this.gate(0) : 0);
    // they stay tab stops while the input is closed, and say so when pressed
    for (const name of [out.name, "hold"]) if (p[name] && p[name].button.getAttribute("aria-disabled") !== String(!this.opened)) p[name].button.setAttribute("aria-disabled", String(!this.opened));
    // the slider's slot is a light longer than 80 px: the calm light, as the strip's sliders
    p.level.glow(voice.wide, this.gate(1));
    p.meter.show(voice.lit, dt, voice.clip && state.on, voice.rms);
    this.#offer();
    const words = this.#words();
    if (words !== this.#said) p.say.textContent = this.#said = words;
  }
}

class DjMic extends LiveInput {
  get closedWords() {
    return t("mic.is.closed");
  }

  static label = t("mic.name");
  static caption = t("mic.caption");
  static ports = "in:top out:bottom";
  static out = { name: "talk", on: /** @type {const} */ ("mic.talk.on"), off: /** @type {const} */ ("mic.talk.off") };
  #held = false; // the click that ends a press of Hold to talk is no click of its own
  #dips = "";

  build() {
    return this.shell({
      open: att("aria", "mic.open.how"),
      keys: `<dj-button name="talk" ${att("label", "mic.talk")} size="l" toggle lamp></dj-button><dj-button name="hold" ${att("label", "mic.hold")} size="l" lamp></dj-button>`,
      lines: `<p class="li-line">${html("mic.howl")}</p>`,
      more: `<details class="li-more"><summary class="dj-label">${html("mic.more")}</summary><div class="li-dip"><dj-knob name="depth" ${att("label", "mic.depth")} bands="all" default="0.5"></dj-knob><dj-choice name="fall" ${att("label", "mic.fall")}></dj-choice><p class="li-line" name="dips"></p></div></details>`,
    });
  }

  wire(p) {
    const stages = super.wire(p);
    this.#dips = "";
    this.bind(p.depth, "depth", sayDip);
    p.fall.options = DIP_FALLS.map((s, i) => [String(s), [t("mic.fall.once"), t("mic.fall.soft"), t("mic.fall.slow")][i]]);
    this.bind(p.fall, "fall");
    holdKey(
      p.hold,
      () => {
        this.#held = true;
        if (this.opened) this.state.hold(true);
      },
      () => this.state?.hold(false),
    );
    return [...stages, p.depth.parentElement];
  }

  /** The parts go: a voice held open by the key goes with them. */
  unwire() {
    this.state?.hold(false);
  }

  press(name, key) {
    if (name !== "hold") return super.press(name, key);
    const held = this.#held;
    this.#held = false;
    if (!this.opened) announce(says(this.label, t("input.open.first")));
    else if (!held) announce(says(this.label, t("mic.hold.how"))); // a click alone holds nothing
  }

  draw(dt) {
    super.draw(dt);
    const { state, parts: p } = this;
    p.hold.lamp(state.holding && talks(state) ? this.gate(0) : 0);
    p.depth.glow(state.wide, this.gate(3)); // the music it lowers
    const { depth, fall } = state.controls;
    const dips = dipDb(depth) ? t("mic.dips", { db: num(-dipDb(depth), { digits: 1 }), time: sayShort(Number(fall)), hold: sayShort(CONTROLS.hold.default), rise: sayShort(CONTROLS.rise.default) }) : t("mic.dips.none");
    if (dips !== this.#dips) p.dips.textContent = this.#dips = dips;
  }
}

class DjLine extends LiveInput {
  static label = t("line.name");
  static caption = t("line.caption");
  static ports = "out:bottom";
  static out = { name: "hear", on: /** @type {const} */ ("line.hear.on"), off: /** @type {const} */ ("line.hear.off") };

  build() {
    return this.shell({
      open: att("aria", "line.open.how"),
      keys: `<dj-button name="hear" ${att("label", "line.hear")} size="l" toggle lamp></dj-button>`,
      lines: `<p class="li-line">${html("line.plain")}</p><p class="li-line">${html("line.own")}</p>`,
    });
  }
}

class DjTab extends LiveInput {
  static label = t("tab.name");
  static caption = t("tab.caption");
  static ports = "out:bottom";
  static out = { name: "hear", on: /** @type {const} */ ("line.hear.on"), off: /** @type {const} */ ("line.hear.off") };

  build() {
    return this.shell({
      device: false,
      open: att("aria", "tab.open.how"),
      keys: `<dj-button name="hear" ${att("label", "line.hear")} size="l" toggle lamp></dj-button>`,
      lines: `<p class="li-line"><b>${html("tab.experimental")}</b> ${html("line.plain")}</p><p class="li-line">${html("tab.never")}</p><p class="li-line">${html("line.own")}</p>`,
    });
  }

  /** Whether this browser can give a tab's sound (device.js, tabSound). */
  get #can() {
    return this.inputs?.tabs !== false;
  }

  get closedWords() {
    return t(this.#can ? "tab.is.closed" : "tab.cannot");
  }
  get askingWords() {
    return t("tab.opening");
  }
  get openWords() {
    return t("tab.is.open");
  }

  press(name, key) {
    if (name !== "open" || this.#can) return super.press(name, key);
    key.pressed = false;
    announce(says(this.label, t("tab.cannot")));
  }

  draw(dt) {
    super.draw(dt);
    const { button } = this.parts.open;
    if (button.getAttribute("aria-disabled") !== String(!this.#can)) button.setAttribute("aria-disabled", String(!this.#can));
  }
}

/** The header's sign of the live inputs: a row for each on the desk, and while one is open the key that closes it. */
class PdInputs extends HTMLElement {
  #rows = "";

  /** @param {{ rig: import("../rig.js").Rig, inputs: import("../inputs.js").Inputs, desk: HTMLElement }} parts */
  mount({ rig, inputs, desk }) {
    this.setAttribute("role", "group");
    this.setAttribute("aria-label", t("input.head"));
    const show = () => this.#show([...rig.modules.values()].filter(isInput));
    rig.addEventListener("change", show);
    inputs.addEventListener("change", show);
    this.addEventListener("click", (e) => {
      const id = /** @type {HTMLElement} */ (e.target).closest("button")?.dataset.close;
      if (!id) return;
      inputs.close(id);
      // the key goes with the open input: the focus goes on to the module's own Open
      /** @type {HTMLElement | null} */ (desk.querySelector(`[module="${CSS.escape(id)}"] dj-button[name="open"] button`))?.focus({ preventScroll: true });
    });
    show();
  }

  /** @param {any[]} modules The live inputs on the desk. */
  #show(modules) {
    const rows = modules.map((m) => m.id).join();
    if (rows !== this.#rows) {
      this.#rows = rows;
      this.innerHTML = modules.map(({ id }) => `<p class="pd-in"><span></span><button type="button" class="pd-key" data-close="${esc(id)}" ${att("aria-label", "input.close.of", { name: moduleWords(id) })} hidden>${html("input.close")}</button></p>`).join("");
    }
    this.hidden = !modules.length;
    modules.forEach(({ id, live }, i) => {
      const row = this.children[i];
      const [words, key] = /** @type {HTMLElement[]} */ ([...row.children]);
      row.toggleAttribute("data-open", live.state === "open");
      const said = t(live.state === "open" ? "input.head.open" : live.state === "opening" ? "input.head.opening" : "input.head.closed", { name: moduleWords(id) });
      if (words.textContent !== said) words.textContent = said;
      key.hidden = live.state === "closed";
    });
  }
}

for (const [name, element] of /** @type {const} */ ([["dj-mic", DjMic], ["dj-line", DjLine], ["dj-tab", DjTab], ["pd-inputs", PdInputs]])) {
  if (!customElements.get(name)) customElements.define(name, element);
}
