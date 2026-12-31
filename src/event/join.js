// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Joining an event from a page that is open already: <pd-join>, a key in the header. Its dialog takes a pasted invite link, or
// reads one's QR code by the camera (where the browser offers one). An invite that comes another way (a link followed while
// the page is open: main.js; one the camera of Save and share reads) is asked about here too: ask(href).
// On a yes the page is loaded again with the invite in its address, and opens the guest's page in place of the desk
// (event/guest.js). The person's own desk is kept as it is, as before any other reload (edit.js), and its music stops, which
// the question says. While a take is recorded nothing is joined.

import { named } from "@chethandvg/design-system";
import { CodeCamera } from "../qr-view.js";
import { isInvite } from "../share.js";
import { att, html, t } from "../text.js";

/** Loads the page as a guest's, with the invite `href`: only its part after the # counts, so an invite of another copy of the app opens here. @param {string} href */
function toEvent(href) {
  history.replaceState(history.state, "", `${location.pathname}${location.search}${href.trim().slice(href.trim().indexOf("#"))}`);
  location.reload();
}

class PdJoin extends HTMLElement {
  /** @type {() => boolean} whether a take is being recorded now */
  recording = () => false;
  /** @type {HTMLElement | null} */
  #back = null;

  connectedCallback() {
    if (this.dialog) return;
    this.innerHTML = `<dj-button name="open" ${att("label", "join.name")} ${att("aria", "join.how")}></dj-button>
<dialog class="pd-sh-dialog" name="dialog" aria-labelledby="pd-join-title">
  <h2 class="pd-sh-title" id="pd-join-title">${html("join.title")}</h2>
  <p name="about">${html("join.about")}</p>
  <form name="form" method="dialog">
    <label class="pd-lib-field pd-sh-wide" name="field"><span>${html("join.field")}</span><input name="href" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" translate="no"></label>
    <video class="pd-sh-video" name="video" muted playsinline hidden></video>
    <p name="say" role="status"></p>
    <div class="pd-sh-keys">
      <button type="submit" class="pd-key" name="go">${html("join.go")}</button>
      <button type="button" class="pd-key" name="scan" hidden>${html("join.scan")}</button>
      <button type="button" class="pd-key" name="stay">${html("join.stay")}</button>
    </div>
  </form>
</dialog>`;
    const p = named(this);
    this.parts = p;
    this.dialog = /** @type {HTMLDialogElement} */ (p.dialog);
    this.camera = new CodeCamera(p.video, {
      take: (text) => {
        if (!isInvite(text)) return void this.#say(t("join.scan.other"));
        this.#seeing(false);
        toEvent(text);
      },
      failed: () => {
        this.#seeing(false);
        this.#say(t("share.reader.failed"));
      },
    });
    p.open.addEventListener("click", () => this.#show(""));
    p.scan.addEventListener("click", () => this.#scan());
    p.stay.addEventListener("click", () => this.dialog.close());
    p.form.addEventListener("submit", (/** @type {Event} */ e) => {
      e.preventDefault();
      if (this.recording()) return this.#say(t("join.recording"));
      const href = p.href.value;
      if (isInvite(href)) return toEvent(href);
      this.#say(t(href.trim() ? "join.not" : "join.empty"));
      p.href.focus();
    });
    this.dialog.addEventListener("close", () => {
      this.#seeing(false);
      p.href.value = "";
      (this.#back?.isConnected ? this.#back : p.open.button).focus();
      this.#back = null;
    });
  }

  /** @param {{ camera: boolean, recording: () => boolean }} o `camera`: the browser gives a page the camera (device.js). */
  mount({ camera, recording }) {
    this.parts.scan.hidden = !camera;
    this.recording = recording;
  }

  /** Asks whether to join by an invite that came; the focus goes back to `back` after a no. @param {string} href @param {HTMLElement | null} [back] */
  ask(href, back = null) {
    this.#back = back;
    this.#show(href);
  }

  /** @param {string} href The invite asked about; "" lets the person give one. */
  #show(href) {
    const { parts: p } = this;
    p.href.value = href;
    p.field.hidden = !!href;
    p.about.textContent = t(href ? "join.ask" : "join.about");
    this.#say("");
    if (!this.dialog.open) this.dialog.showModal();
    (href ? p.stay : p.href).focus(); // the safe key first
  }

  /** A line in the dialog, which speaks itself: the page's own status region is out of reach behind an open dialog. @param {string} text */
  #say(text) {
    this.parts.say.textContent = text;
  }

  /** @param {boolean} on */
  #seeing(on) {
    if (!on) this.camera.close();
    this.parts.video.hidden = !on;
  }

  async #scan() {
    if (this.recording()) return this.#say(t("join.recording"));
    this.#seeing(true);
    this.#say(t("share.camera.looking"));
    try {
      await this.camera.open();
    } catch (err) {
      this.#seeing(false);
      this.#say(t(/** @type {any} */ (err)?.name === "NotAllowedError" ? "join.scan.denied" : "join.scan.failed"));
    }
  }
}

if (!customElements.get("pd-join")) customElements.define("pd-join", PdJoin);
