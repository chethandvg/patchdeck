// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Help, beside Settings: the guide for the person who plays. In the page it is a plain link to guide.html, so it works before
// this script does, a search engine can follow it, and it opens in a tab of its own as any link does (Ctrl, Shift or the middle
// button). A plain press shows the guide over the desk instead, in a frame, so the music and the desk stay as they are. Nothing
// of the guide, its words neither, is fetched before that; the frame goes when Help closes, and the next time it opens at the part that was read.

import { att, html, pageAddress } from "./text.js";
import "./help.css";

class PdHelp extends HTMLElement {
  /** @type {HTMLDialogElement | null} */
  #dialog = null;
  /** The part of the guide the person was at when Help closed: its id. */
  #at = "";

  connectedCallback() {
    const link = /** @type {HTMLAnchorElement} */ (this.querySelector("a"));
    link.href = pageAddress("guide.html");
    link.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      this.open();
    });
  }

  open() {
    const dialog = (this.#dialog ??= this.#make());
    const frame = document.createElement("iframe");
    frame.title = /** @type {HTMLElement} */ (this.querySelector("a")).textContent ?? "";
    frame.src = `${pageAddress("guide.html")}#${this.#at}`;
    dialog.prepend(frame);
    dialog.showModal();
  }

  #make() {
    const dialog = document.createElement("dialog");
    dialog.className = "pd-sh-dialog pd-help";
    dialog.setAttribute("aria-label", /** @type {HTMLElement} */ (this.querySelector("a")).textContent ?? "");
    dialog.innerHTML = `<div class="pd-sh-keys"><button type="button" class="pd-key" name="close">${html("help.close")}</button><a class="pd-key" href="${pageAddress("guide.html")}" target="_blank" ${att("aria-label", "help.alone.how")}>${html("help.alone")}</a></div>`;
    const frame = () => /** @type {HTMLIFrameElement} */ (dialog.querySelector("iframe"));
    // read while the guide is still laid out: before the dialog closes (a press of Close, or Escape, here or in the guide: page.js)
    const keepPlace = () => {
      const parts = [...(frame().contentDocument?.querySelectorAll("section[id]") ?? [])];
      this.#at = parts.filter((part) => part.getBoundingClientRect().top < 60).at(-1)?.id ?? "";
    };
    dialog.querySelector("button")?.addEventListener("click", () => {
      keepPlace();
      dialog.close();
    });
    dialog.addEventListener("cancel", keepPlace);
    dialog.addEventListener("close", () => frame().remove());
    this.append(dialog);
    return dialog;
  }
}
if (!customElements.get("pd-help")) customElements.define("pd-help", PdHelp);
