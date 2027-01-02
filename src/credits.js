// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The credits: whose work the app is made with, and each licence in full. A key in Settings opens them in a dialog.
//   CREDITS   the list, one row each: its name, what it is for (keys of the text table), and the files its licence is in.
// The texts are the app's own files, read when a row is opened, so they open with no network too (the service worker keeps
// them). They are what their authors wrote: no words of the app, so a translator leaves them alone.

import { PACKS_HERE, SOUND_NAMES } from "./instruments.js";
import { att, html, joined, list, t } from "./text.js";
import "./credits.css";

/**
 * @typedef {{ id: string, name: import("./text.js").TextKey, what: import("./text.js").TextKey, files: readonly string[] }} Credit
 * @type {readonly Credit[]}
 */
export const CREDITS = Object.freeze([
  { id: "instruments", name: "credits.instruments", what: "credits.instruments.what", files: [String(new URL("CREDITS.txt", PACKS_HERE))] },
  { id: "engine", name: "credits.engine", what: "credits.engine.what", files: ["licenses/NOTICE-web-audio-kit.txt", "licenses/engine.txt"] },
  { id: "head", name: "credits.head", what: "credits.head.what", files: ["licenses/NOTICE-web-audio-kit.txt"] },
  { id: "analysis", name: "credits.analysis", what: "credits.analysis.what", files: ["licenses/analysis.txt"] },
  { id: "qr", name: "credits.qr", what: "credits.qr.what", files: ["licenses/qr.txt"] },
  { id: "notes", name: "credits.notes", what: "credits.notes.what", files: ["licenses/notes.txt"] },
  { id: "link", name: "credits.link", what: "credits.link.what", files: ["licenses/link.txt"] },
  { id: "fonts", name: "credits.fonts", what: "credits.fonts.what", files: ["fonts/OFL-Unbounded.txt", "fonts/OFL-Martian-Mono.txt"] },
  { id: "apache", name: "credits.apache", what: "credits.apache.what", files: ["licenses/Apache-2.0.txt"] },
]);

class PdCredits extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    this.innerHTML = `<dj-button name="open" ${att("label", "credits.name")} ${att("aria", "credits.how")}></dj-button>
<dialog class="pd-sh-dialog pd-cr" aria-labelledby="pd-cr-title">
  <h2 class="pd-sh-title" id="pd-cr-title">${html("credits.title")}</h2>
  <p>${html("credits.about")}</p>
  ${CREDITS.map((c) => `<details data-credit="${c.id}"><summary>${html(c.name)}</summary><p>${html(c.what)}</p><p class="pd-cr-more" hidden></p><pre translate="no" tabindex="0" ${att("aria-label", c.name)}></pre></details>`).join("")}
  <div class="pd-sh-keys"><button type="button" class="pd-key" name="close">${html("credits.close")}</button></div>
</dialog>`;
    this.dialog = /** @type {HTMLDialogElement} */ (this.querySelector("dialog"));
    const { dialog } = this;
    this.querySelector("dj-button")?.addEventListener("click", () => dialog.showModal());
    dialog.querySelector('[name="close"]')?.addEventListener("click", () => dialog.close());
    // Escape closes this dialog alone, not the Settings panel it stands in
    dialog.addEventListener("keydown", (e) => e.key === "Escape" && e.stopPropagation());
    // "toggle" does not bubble: it is caught on its way down
    dialog.addEventListener("toggle", (e) => /** @type {HTMLDetailsElement} */ (e.target).open && this.#read(/** @type {HTMLDetailsElement} */ (e.target)), true);
  }

  /** Reads a row's texts, once. @param {HTMLDetailsElement} row */
  async #read(row) {
    const credit = CREDITS.find((c) => c.id === row.dataset.credit);
    const pre = /** @type {HTMLElement} */ (row.querySelector("pre"));
    if (!credit || pre.textContent) return;
    const texts = await Promise.all(credit.files.map((file) => fetch(new URL(file, document.baseURI)).then((r) => (r.ok && !/html/.test(r.headers.get("content-type") ?? "") ? r.text() : "")).catch(() => "")));
    const text = texts.filter(Boolean).join("\n\n\n");
    pre.textContent = text;
    pre.hidden = !text;
    const more = /** @type {HTMLElement} */ (row.querySelector(".pd-cr-more"));
    more.textContent = !text ? t(credit.id === "instruments" ? "credits.instruments.none" : "credits.unread") : credit.id === "instruments" ? this.#owed() : "";
    more.hidden = !more.textContent;
  }

  /** The line a recording owes for each set of instruments that needs one, and which instruments those are. */
  #owed() {
    const packs = /** @type {any} */ (document.querySelector("#desk"))?.rig?.packs;
    /** @type {Map<string, string[]>} */
    const owed = new Map();
    for (const p of packs?.list?.packs ?? []) if (p.credit) owed.set(p.credit, [...(owed.get(p.credit) ?? []), SOUND_NAMES[p.id] ?? p.name]);
    return joined([...owed].map(([line, names]) => t("credits.instruments.line", { names: list(names), line })), "kit.sentences.stopped");
  }
}
if (!customElements.get("pd-credits")) customElements.define("pd-credits", PdCredits);

