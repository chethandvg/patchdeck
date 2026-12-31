// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The highest level, locked behind a code (level-limit.js): <pd-limit>, a key in Settings that opens a dialog. It shows the level
// that is set, or the one that is locked, takes a code, and says plainly what the lock is worth: a help, not a safe.
//   mount(limit)   the page's LevelLimit

import { announce, named, say } from "@chethandvg/design-system";
import { CODE_LEAST } from "./level-limit.js";
import { att, html, t, words } from "./text.js";
import "./limit-panel.css";

/** Where the choice stands at first: 12 dB under what a track brings. */
const FIRST = 0.125;
const NOT_LOCKED = words({ locked: "loudest.already", unkept: "loudest.unkept" });

class PdLimit extends HTMLElement {
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {import("./level-limit.js").LevelLimit | null} */
  #limit = null;
  #busy = false;

  connectedCallback() {
    if (this.parts.open) return;
    this.innerHTML = `<dj-button name="open" ${att("label", "loudest.name")} ${att("aria", "loudest.how")} lamp></dj-button>
<dialog class="pd-sh-dialog pd-ll" name="box" ${att("aria-label", "loudest.name")}>
  <h2 class="pd-sh-title">${html("loudest.name")}</h2>
  <p>${html("loudest.about")}</p>
  <p name="now"></p>
  <dj-fader name="most" flat scale="gain" value="${FIRST}" default="${FIRST}" ${att("label", "loudest.name")}></dj-fader>
  <form name="form">
    <label class="pd-ll-code"><span>${html("loudest.code")}</span><input name="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" data-hidden></label>
    <div class="pd-sh-keys">
      <button type="button" class="pd-key" name="show" aria-pressed="false">${html("loudest.show")}</button>
      <button type="submit" class="pd-key" name="go"></button>
    </div>
  </form>
  <p name="said" role="status"></p>
  <p>${html("loudest.help")}</p>
  <div class="pd-sh-keys"><button type="button" class="pd-key" name="close">${html("credits.close")}</button></div>
</dialog>`;
    const p = (this.parts = named(this));
    p.open.addEventListener("click", () => this.#open());
    p.close.addEventListener("click", () => p.box.close());
    // Escape closes this dialog alone, not the panel it stands in
    p.box.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => e.key === "Escape" && e.stopPropagation());
    // the code never stays in the page
    p.box.addEventListener("close", () => this.#hide(true));
    p.show.addEventListener("click", () => this.#hide(!p.code.hasAttribute("data-hidden")));
    p.form.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      void this.#go();
    });
  }

  /** @param {import("./level-limit.js").LevelLimit} limit */
  mount(limit) {
    this.#limit = limit;
    limit.addEventListener("change", () => this.#draw());
    this.#draw();
  }

  /** The code as dots, or readable; the box empty once the dialog closes. @param {boolean} hidden */
  #hide(hidden) {
    const { code, show, box } = this.parts;
    code.toggleAttribute("data-hidden", hidden);
    show.setAttribute("aria-pressed", String(!hidden));
    if (!box.open) code.value = "";
  }

  #open() {
    const { box, said, code } = this.parts;
    said.textContent = "";
    box.showModal();
    this.#draw();
    code.focus();
  }

  /** @param {string} text */
  #say(text) {
    this.parts.said.textContent = text;
  }

  #draw() {
    const limit = this.#limit;
    const { parts: p } = this;
    if (!limit) return;
    p.open.lamp(limit.locked ? 1 : 0);
    p.most.hidden = limit.locked;
    p.now.textContent = limit.locked ? t("loudest.on", { level: say.gain(limit.most) }) : t(limit.able ? "loudest.off" : "loudest.cannot");
    p.form.hidden = !limit.able;
    p.go.textContent = t(limit.locked ? "loudest.open" : "loudest.set");
  }

  async #go() {
    const limit = this.#limit;
    const { most, code, go } = this.parts;
    if (!limit || this.#busy) return;
    this.#busy = go.disabled = true;
    try {
      if (limit.locked) {
        const right = await limit.unlock(code.value);
        this.#say(t(right ? "loudest.gone" : "loudest.wrong"));
        if (right) announce(t("loudest.gone"));
      } else {
        const why = await limit.lock(most.value, code.value);
        this.#say(why === "short" ? t("loudest.short", { n: CODE_LEAST }) : why ? NOT_LOCKED[why] : t("loudest.done"));
      }
      code.value = "";
      code.focus();
    } finally {
      this.#busy = go.disabled = false;
    }
  }
}
customElements.define("pd-limit", PdLimit);
