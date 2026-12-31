// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// QR codes on the page, once for every part that shows or reads one: Save and share (share-panel.js) and an event's screens
// (event/: the host's, the guest's, Join an event). Making a code and reading one in a worker is qr.js.
//   paintCode(canvas, code)     a code in the darker of the theme's ink and body colour on the lighter one
//   pictureOf(source, w, h)     a picture or a camera frame as pixels to read
//   new CodeCamera(video, o)    the camera as a reader, its picture in a page's own <video>: open(), close()
//   new QrCamera(home)          the same in a dialog in `home`: read({ title, looking, take })
//   new CodeView(home)          a dialog in `home` that shows one code, or several in turn, as large as the window holds it:
//                               show({ title, note, texts, closed })

import { clock, luminance, rgb, tone } from "@chethandvg/design-system";
import { askCamera } from "./device.js";
import { drawQr, qrOf, readQr } from "./qr.js";
import { html, t } from "./text.js";
import "./share.css";

/** A drawn code's pixels a module: a saved picture of a version 20 code is 840 px wide. */
const K = 8;
/** The longest side a picture is read at: a phone's photo is scaled down first. */
const READ_SIDE = 1600;
/** How often a camera frame is read, in ms. */
const LOOK_MS = 150;
/** How long each of several codes is shown (ms): a camera reads every LOOK_MS, and one change in this time is far under the three flashes a second. */
export const TURN_MS = 1500;

/** The number of the dialogs made: each names itself by a heading of its own. */
let made = 0;

/**
 * Draws a code in the darker of the theme's ink and body colour on the lighter one: their contrast is at least 4.5 : 1 in
 * every body colour a person may wear, so a reader tells them apart.
 * @param {HTMLCanvasElement} canvas @param {{ size: number, dark: (x: number, y: number) => boolean }} code
 */
export function paintCode(canvas, code) {
  const [ink, ground] = [rgb(tone("--dj-ink")), rgb(tone("--dj-body"))].sort((a, b) => luminance(a) - luminance(b));
  drawQr(canvas, code, K, ink, ground);
}

/** A picture or a video frame as pixels, its longest side at most READ_SIDE. @param {CanvasImageSource} source @param {number} w @param {number} h */
export function pictureOf(source, w, h) {
  const s = Math.min(1, READ_SIDE / Math.max(w, h));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) });
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { willReadFrequently: true }));
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** A dialog put into `home`, its heading its name. @param {Element} home @param {string} cls @param {string} name @param {(id: string) => string} inner */
function dialogIn(home, cls, name, inner) {
  home.insertAdjacentHTML("beforeend", `<dialog class="pd-sh-dialog ${cls}" name="${name}" aria-labelledby="pd-qr-${(made += 1)}">${inner(`pd-qr-${made}`)}</dialog>`);
  return /** @type {HTMLDialogElement} */ (home.lastElementChild);
}

/** Closes a dialog with `close` by its keys, by Escape (at once: the dialog's own close event comes a task later) and where the browser closes it itself. @param {HTMLDialogElement} dialog @param {() => void} close */
function closes(dialog, close) {
  dialog.querySelector('button[name="stop"]')?.addEventListener("click", close);
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener("close", close);
}

/**
 * How a reading ended: "taken" (take said true), "closed" (by the person), "denied" or "failed" (no camera), "reader" (the
 * reader's worker did not load).
 * @typedef {"taken" | "closed" | "denied" | "failed" | "reader"} Ended
 */

/** The camera, read until it is closed: each code a frame holds goes to `take`, one after the other. */
export class CodeCamera {
  /** @type {MediaStreamTrack[]} the last camera's tracks (the tests read that each has ended) */
  tracks = [];
  /** Each open and each close is a turn: what an earlier one still waited for does nothing. */
  #turn = 0;

  /** @param {HTMLVideoElement} video Where its picture shows. @param {{ take: (text: string) => unknown, failed: () => void }} o `take` may take its time; `failed`: the reader's worker did not load (the camera is closed then). */
  constructor(video, { take, failed }) {
    this.video = video;
    this.take = take;
    this.failed = failed;
    addEventListener("pagehide", () => this.close());
  }

  /** Opens it (from a tap: the browser may ask). Fails as askCamera does; false when it was closed while the browser asked. */
  async open() {
    this.close();
    const turn = this.#turn;
    const stream = await askCamera();
    this.tracks = stream.getTracks();
    if (turn !== this.#turn) {
      this.#stop();
      return false;
    }
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    void this.#look(turn);
    return true;
  }

  /** Reads frame after frame while this turn lasts. @param {number} turn */
  async #look(turn) {
    const { video } = this;
    while (turn === this.#turn) {
      if (video.readyState >= 2 && video.videoWidth) {
        const text = await readQr(pictureOf(video, video.videoWidth, video.videoHeight)).catch(() => undefined);
        if (turn !== this.#turn) return;
        if (text === undefined) {
          this.close();
          return this.failed();
        }
        if (text) await this.take(text);
      }
      await new Promise((go) => setTimeout(go, LOOK_MS));
    }
  }

  #stop() {
    for (const track of this.tracks) track.stop();
  }

  /** The camera off: its tracks stopped, its frames no longer read. */
  close() {
    this.#turn += 1;
    this.#stop();
    this.video.srcObject = null;
  }
}

/** The camera in a dialog of its own. */
export class QrCamera {
  /** @type {object | null} The reading that runs. */
  #run = null;
  /** @type {(how: Ended) => void} */
  #end = () => {};
  /** @type {(text: string) => true | string | Promise<true | string>} */
  #wanted = () => "";

  /** @param {Element} home */
  constructor(home) {
    this.dialog = dialogIn(home, "", "cam", (id) => `<h2 class="pd-sh-title" id="${id}"></h2><video class="pd-sh-video" name="video" muted playsinline></video><p role="status"></p><div class="pd-sh-keys"><button type="button" class="pd-key" name="stop">${html("share.camera.close")}</button></div>`);
    const [title, video, looking] = this.dialog.children;
    this.title = title;
    this.looking = looking;
    this.camera = new CodeCamera(/** @type {HTMLVideoElement} */ (video), { take: (text) => this.#take(text), failed: () => this.close("reader") });
    closes(this.dialog, () => this.close());
    addEventListener("pagehide", () => this.close());
  }

  /** The last camera's tracks (the tests read that each has ended). */
  get tracks() {
    return this.camera.tracks;
  }

  /**
   * Opens the camera's view and gives `take` the text of each code a frame holds, one after the other, until it returns true;
   * a text it returns is what the view says meanwhile. The camera is off once this resolves.
   * @param {{ title?: string, looking?: string, take: (text: string) => true | string | Promise<true | string> }} o
   * @returns {Promise<Ended>}
   */
  read({ title = t("share.camera.title"), looking = t("share.camera.looking"), take }) {
    this.close();
    this.title.textContent = title;
    this.looking.textContent = looking;
    this.#wanted = take;
    this.dialog.showModal();
    const run = (this.#run = {});
    /** @type {Promise<Ended>} */
    const ended = new Promise((end) => (this.#end = end));
    this.camera.open().catch((err) => this.#run === run && this.close(err?.name === "NotAllowedError" ? "denied" : "failed"));
    return ended;
  }

  /** @param {string} text */
  async #take(text) {
    const run = this.#run;
    const said = await this.#wanted(text);
    if (!run || this.#run !== run) return;
    if (said === true) this.close("taken");
    else if (said && said !== this.looking.textContent) this.looking.textContent = said;
  }

  /** The camera off, its view closed. @param {Ended} [how] */
  close(how = "closed") {
    if (!this.#run) return;
    this.#run = null;
    this.camera.close();
    if (this.dialog.open) this.dialog.close();
    this.#end(how);
  }
}

export class CodeView {
  /** @type {string[]} */
  #texts = [];
  #at = 0;
  /** @type {any} */
  #timer = 0;
  #note = "";
  /** @type {(() => void) | null} */
  #closed = null;

  /** @param {Element} home */
  constructor(home) {
    this.dialog = dialogIn(home, "pd-code-view", "codes", (id) => `<h2 class="pd-sh-title" id="${id}"></h2><canvas role="img"></canvas><p></p><div class="pd-sh-keys"><button type="button" class="pd-key" name="before">${html("code.before")}</button><button type="button" class="pd-key" name="after">${html("code.after")}</button><button type="button" class="pd-key" name="stop">${html("share.camera.close")}</button></div>`);
    const [title, canvas, about] = this.dialog.children;
    this.title = title;
    this.canvas = /** @type {HTMLCanvasElement} */ (canvas);
    this.about = about;
    closes(this.dialog, () => this.close());
    for (const [name, by] of /** @type {const} */ ([["before", -1], ["after", 1]])) {
      const key = /** @type {HTMLElement} */ (this.dialog.querySelector(`button[name="${name}"]`));
      key.addEventListener("click", () => {
        clearInterval(this.#timer); // a hand turns them now
        this.#turn(by);
      });
    }
    document.addEventListener("dj-themechange", () => this.open && this.#draw());
  }

  get open() {
    return this.dialog.open;
  }

  /** The texts of the codes shown now. */
  get texts() {
    return this.open ? this.#texts : [];
  }

  /**
   * Shows the codes of `texts`, each for TURN_MS in turn (by hand alone with less motion, and once a hand turned one).
   * Shown again while it is open, it takes the new codes in place.
   * @param {{ title: string, note: string, texts: string[], closed?: () => void }} o `closed`: the view was closed, by the person or by close().
   */
  show({ title, note, texts, closed }) {
    clearInterval(this.#timer);
    this.title.textContent = title;
    this.#note = note;
    this.#texts = texts;
    this.#at = 0;
    this.#closed = closed ?? null;
    for (const key of this.dialog.querySelectorAll('button:not([name="stop"])')) /** @type {HTMLElement} */ (key).hidden = texts.length < 2;
    if (!this.open) this.dialog.showModal();
    this.#draw();
    if (texts.length > 1 && !clock.reduced) this.#timer = setInterval(() => this.#turn(1), TURN_MS);
  }

  /** @param {number} by */
  #turn(by) {
    this.#at = (this.#at + by + this.#texts.length) % this.#texts.length;
    this.#draw();
  }

  #draw() {
    const code = qrOf(this.#texts[this.#at]);
    if ("error" in code) return; // no text shown here is ever that long (link/invite.js, CODE_CHARS)
    paintCode(this.canvas, code);
    const several = this.#texts.length > 1;
    const which = several ? t("code.which", { number: this.#at + 1, of: this.#texts.length }) : "";
    this.canvas.setAttribute("aria-label", several ? which : t("code.label"));
    this.about.textContent = several ? t("code.turn", { which, note: this.#note }) : this.#note;
  }

  close() {
    if (!this.#closed && !this.open) return;
    clearInterval(this.#timer);
    if (this.open) this.dialog.close();
    const closed = this.#closed;
    this.#closed = null;
    closed?.();
  }
}
