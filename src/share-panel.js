// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Save and share's face (README, "Save and share"): <pd-share>, a panel under the header as Settings is. What (this desk, the
// body colour or the controller's mapping) and its Name; Save file, Copy link (Show link where the browser has no clipboard for
// a page) and QR code, with Save picture; Open a file or picture, and Camera where the browser offers one. Whatever comes in
// (a file, a picture of a code, the camera, or a link the page was opened with: main.js) is read by share.js and shown first in
// a modal dialog; nothing changes until the person's yes, and Keep mine (or Escape) leaves everything as it was, the focus
// back where it was. A desk this device cannot fully run says what it leaves out and offers the rest; one that takes the place
// of the person's own free desk offers to save that desk first (Save mine as a file first). Every control is a
// plain key or the kit's choice, so keys, a mouse and a finger work them alike. The page gives it what it works on: mount().
import { announce, luminance, named, rgb, themeContrast, themeLight, themeSeeds, tone, wearSeeds } from "@chethandvg/design-system";
import { askCamera, copyText } from "./device.js";
import { download } from "./download.js";
import { openingLevel, toSaved } from "./free.js";
import { mappingOf } from "./mapping.js";
import { moduleWords } from "./names.js";
import { drawQr, qrOf, readQr } from "./qr.js";
import { setupOf } from "./setups.js";
import { MOST_BYTES, MOST_FRAGMENT, SHARE, fileNameOf, isLink, open as openShared, toLink, toText } from "./share.js";
import { MOST_LIGHT_SPAN, SATURATED_RED, THEMES, themeFileOf } from "./theme-file.js";
import { att, choices, html, joined, list, num, t } from "./text.js";
import "./share.css";

/** A drawn QR code's pixels a module: a saved picture of a version 20 code is 840 px wide. */
const K = 8;
/** The longest side a picture is read at: a phone's photo is scaled down first. */
const READ_SIDE = 1600;
/** How often a camera frame is read, in ms. */
const LOOK_MS = 150;
/** An own theme is checked on every ramp a person may choose. */
const RAMPS = ["spectrum", "blue-yellow", "one-hue"];
/** Each token a contrast pair names (design-system's themeContrast), in words. @type {Readonly<Record<string, import("./text.js").TextKey>>} */
const TOKEN_WORDS = Object.freeze({
  "--dj-ink": "share.token.ink",
  "--dj-ink-2": "share.token.ink2",
  "--dj-ink-3": "share.token.ink3",
  "--dj-body": "share.token.body",
  "--dj-well": "share.token.well",
  "--dj-raise": "share.token.raise",
  "--dj-pipe": "share.token.pipe",
  "--dj-white": "share.token.white",
  "--dj-focus": "share.token.focus",
  "--dj-focus-2": "share.token.focus2",
  light: "share.token.light",
});
/** The built-in themes' names in the Body colour choice. @type {Readonly<Record<string, import("./text.js").TextKey>>} */
const THEME_WORDS = Object.freeze({ olive: "settings.theme.olive", putty: "settings.theme.putty", graphite: "settings.theme.graphite", clay: "settings.theme.clay" });
/** What a dialog asks, and its yes, by kind. */
const ASK = Object.freeze({ setup: "share.ask.setup", theme: "share.ask.theme", mapping: "share.ask.mapping" });
const YES = Object.freeze({ setup: "share.yes.setup", theme: "share.yes.theme", mapping: "share.yes.mapping" });

/**
 * A hidden page of the app's own address (an empty frame) that holds the page's style sheets, the root's data attributes (the
 * theme it wears under the seeds) and nothing else: a theme is measured there (#themeFails). The caller removes it.
 */
function themePage() {
  const frame = Object.assign(document.createElement("iframe"), { tabIndex: -1, title: "" });
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;inset:0 auto auto 0;inline-size:1px;block-size:1px;border:0;opacity:0;pointer-events:none";
  document.body.append(frame);
  const doc = /** @type {Document} */ (frame.contentDocument);
  const css = [...document.styleSheets].map((sheet) => {
    try {
      return [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
    } catch {
      return ""; // a sheet of another address: the app has none
    }
  });
  doc.head.append(Object.assign(doc.createElement("style"), { textContent: css.join("\n") }));
  for (const { name, value } of document.documentElement.attributes) if (name.startsWith("data-")) doc.documentElement.setAttribute(name, value);
  return frame;
}

/** A picture or a video frame as pixels, its longest side at most READ_SIDE. @param {CanvasImageSource} source @param {number} w @param {number} h */
function pixelsOf(source, w, h) {
  const s = Math.min(1, READ_SIDE / Math.max(w, h));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) });
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { willReadFrequently: true }));
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * @typedef {object} Deps What the page gives the panel (main.js).
 * @property {import("./rig.js").Rig} rig
 * @property {any} control The controller's glue (control.js).
 * @property {any} recorder The page's recorder: a take being recorded blocks a desk from loading.
 * @property {ReturnType<typeof import("./device.js").capabilities>} caps
 * @property {Record<string, number>} limits The engine's limits on this device (a desk is read against them).
 * @property {{ theme: string, seedsName?: string }} prefs The person's settings: the body colour worn.
 * @property {() => number} level The level of the desk in use (0: Free).
 * @property {number[]} held The levels this device holds (free.js, levelsHeld): a desk of one of them opens at it.
 * @property {() => Promise<any>} ownFree The person's own free desk as a file (null: none is kept), which a desk that opens at
 *   Free takes the place of: Save mine as a file first saves it, under its own name.
 * @property {(read: any) => string | Promise<string>} useShared Puts a shared desk on the desk; what it did, in words.
 * @property {(read: any) => string} useTheme Wears a shared body colour; in words.
 * @property {(text: string) => void} tell The page's status line.
 */

class PdShare extends HTMLElement {
  /** @type {Deps | null} */
  deps = null;
  /** @type {any} What the last open gave: the value and what the page would put to use, or why not (the tests read it). */
  last = null;
  /** @type {MediaStreamTrack[]} The last camera's tracks (the tests read that each has ended). */
  tracks = [];
  /** @type {Record<string, any>} */
  parts = {};
  /** @type {any} What the dialog asks about. */
  #pending = null;
  /** @type {Element | null} Where the focus goes back to when a dialog closes. */
  #back = null;
  /** @type {{ size: number, dark: (x: number, y: number) => boolean, file: string } | null} The code drawn now, and the name its picture is saved under (of the kind and name it was made from). */
  #code = null;
  /** @type {MediaStream | null} */
  #stream = null;
  #timer = 0;
  /** A camera that found a link closes: the dialog that follows takes over the way back for the focus. */
  #found = false;

  connectedCallback() {
    if (this.parts.what) return;
    this.innerHTML = `<details class="pd-settings pd-share">
  <summary class="dj-label">${html("share.name")}</summary>
  <div class="pd-set pd-sh">
    <dj-choice name="what" ${att("label", "share.what")} ${choices([["setup", "share.what.setup"], ["theme", "share.what.theme"], ["mapping", "share.what.mapping"]])} value="setup"></dj-choice>
    <label class="pd-lib-field"><span>${html("share.name.field")}</span><input name="name" type="text" maxlength="80" autocomplete="off" spellcheck="false"></label>
    <div class="pd-sh-keys">
      <button type="button" class="pd-key" name="save">${html("share.save")}</button>
      <button type="button" class="pd-key" name="link">${html("share.link")}</button>
      <button type="button" class="pd-key" name="qr">${html("share.qr")}</button>
    </div>
    <label class="pd-lib-field pd-sh-wide" name="linked" hidden><span>${html("share.link.field")}</span><input name="href" type="text" readonly translate="no"></label>
    <figure class="pd-sh-code" name="coded" hidden><canvas name="code" role="img"></canvas><figcaption name="about"></figcaption><button type="button" class="pd-key" name="picture">${html("share.picture")}</button></figure>
    <div class="pd-sh-keys">
      <button type="button" class="pd-key" name="open">${html("share.open")}</button>
      <button type="button" class="pd-key" name="camera" hidden>${html("share.camera")}</button>
      <input type="file" name="file" accept=".json,application/json,image/*" hidden>
    </div>
    <p class="pd-sh-note" name="pictures" hidden>${html("share.pictures.none")}</p>
    <p class="pd-sh-msg" name="msg"></p>
    <p class="pd-sh-note">${html("share.note")}</p>
  </div>
</details>
<dialog class="pd-sh-dialog" name="ask" aria-labelledby="pd-sh-title">
  <h2 class="pd-sh-title" id="pd-sh-title" name="title"></h2>
  <p name="said"></p>
  <p name="left" hidden></p>
  <p name="note"></p>
  <div class="pd-sh-keys">
    <button type="button" class="pd-key" name="yes"></button>
    <button type="button" class="pd-key" name="first" hidden>${html("share.first")}</button>
    <button type="button" class="pd-key" name="no">${html("share.keep")}</button>
  </div>
</dialog>
<dialog class="pd-sh-dialog" name="cam" aria-labelledby="pd-sh-cam">
  <h2 class="pd-sh-title" id="pd-sh-cam">${html("share.camera.title")}</h2>
  <video class="pd-sh-video" name="video" muted playsinline></video>
  <p name="looking"></p>
  <div class="pd-sh-keys"><button type="button" class="pd-key" name="stop">${html("share.camera.close")}</button></div>
</dialog>`;
    const p = (this.parts = named(this));
    const panel = /** @type {HTMLDetailsElement} */ (this.querySelector("details"));
    this.addEventListener("click", (e) => {
      const key = /** @type {HTMLElement} */ (e.target).closest("button[name]");
      if (key) this.#press(/** @type {string} */ (key.getAttribute("name")));
    });
    p.what.addEventListener("input", () => {
      this.#fill();
      this.#stale();
    });
    p.name.addEventListener("input", () => this.#stale());
    p.file.addEventListener("change", () => {
      const file = p.file.files?.[0];
      p.file.value = "";
      if (file) this.openFile(file);
    });
    // one panel under the header at a time: opening this one closes Settings, and the other way round
    panel.addEventListener("toggle", () => {
      if (!panel.open) return;
      this.#fill();
      for (const d of document.querySelectorAll("details.pd-settings[open]")) if (d !== panel) /** @type {HTMLDetailsElement} */ (d).open = false;
    });
    document.querySelector("#settings")?.addEventListener("toggle", (e) => /** @type {HTMLDetailsElement} */ (e.target).open && (panel.open = false));
    panel.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !panel.open) return;
      panel.open = false;
      /** @type {HTMLElement} */ (panel.querySelector("summary")).focus();
    });
    // Escape is Keep mine (or Close), handled here at once, so nothing waits for the dialog's own close event (it comes a
    // task later, after which another question may already be open); one the browser closes anyway is kept the same way
    p.ask.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.#keep();
    });
    p.ask.addEventListener("close", () => this.#pending && !p.ask.open && this.#keep());
    p.cam.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.#closeCamera();
    });
    p.cam.addEventListener("close", () => this.#stream && this.#closeCamera());
    addEventListener("pagehide", () => this.#stopCamera());
    document.addEventListener("dj-themechange", () => this.#code && !p.coded.hidden && this.#draw(this.#code)); // the code in the new colours
  }

  /** @param {Deps} deps */
  mount(deps) {
    this.deps = deps;
    this.parts.camera.hidden = !deps.caps.camera;
    // where no worker runs a module, no picture of a code can be read: Open takes files only, and says so
    if (!deps.caps.moduleWorker) {
      this.parts.file.accept = ".json,application/json";
      this.parts.open.textContent = t("share.open.file");
      this.parts.pictures.hidden = false;
    }
    if (!deps.caps.clipboard) this.parts.link.textContent = t("share.link.show");
    this.#fill();
  }

  /** @returns {import("./share.js").Kind} */
  #kind() {
    return this.parts.what.value ?? "setup";
  }

  /** The built-in theme the page wears (the system's choice is olive in the dark, putty in the light); undefined for one's own. */
  #worn() {
    const theme = /** @type {Deps} */ (this.deps).prefs.theme;
    if (THEMES.includes(theme)) return theme;
    return theme === "own" ? undefined : matchMedia("(prefers-color-scheme: light)").matches ? "putty" : "olive";
  }

  /** The name a thing of `kind` has now: the desk's, the body colour's, the mapping's. @param {import("./share.js").Kind} kind */
  #nameOf(kind) {
    const { rig, control, prefs } = /** @type {Deps} */ (this.deps);
    if (kind === "setup") return rig.name || t("level.free");
    if (kind === "mapping") return control.name || control.port || t("control.mapping.mine");
    const worn = this.#worn();
    return worn ? t(THEME_WORDS[worn]) : prefs.seedsName || t("share.theme.own");
  }

  /** What or Name changed: the code and the link shown were made from what was chosen before, so they go. */
  #stale() {
    const p = this.parts;
    this.#code = null;
    p.coded.hidden = true;
    p.linked.hidden = true;
    p.href.value = "";
  }

  /** The Name field takes the name of what is chosen. */
  #fill() {
    if (this.deps) this.parts.name.value = this.#nameOf(this.#kind());
  }

  /**
   * Draws a code in the darker of the theme's ink and body colour on the lighter one: their contrast is at least 4.5 : 1 in
   * every body colour a person may wear, so a reader tells them apart.
   * @param {{ size: number, dark: (x: number, y: number) => boolean }} code
   */
  #draw(code) {
    const [ink, ground] = [rgb(tone("--dj-ink")), rgb(tone("--dj-body"))].sort((a, b) => luminance(a) - luminance(b));
    drawQr(this.parts.code, code, K, ink, ground);
  }

  /** What is shared now, as its file's value. @param {import("./share.js").Kind} [kind] */
  #value(kind = this.#kind()) {
    const { rig, control } = /** @type {Deps} */ (this.deps);
    const name = this.parts.name.value.trim() || this.#nameOf(kind);
    if (kind === "setup") return toSaved(rig, { name, level: this.deps?.level() || undefined });
    if (kind === "mapping") return mappingOf(control.binds, { name, port: control.port ?? "" });
    return themeFileOf(themeSeeds(), name, this.#worn());
  }

  /** Says a thing in the panel's line and the page's spoken status. @param {string} text */
  #say(text) {
    this.parts.msg.textContent = text;
    announce(text);
  }

  /** Keep mine: nothing is used, the question closes and says so, and the focus goes back. */
  #keep() {
    this.#pending = null;
    if (this.parts.ask.open) this.parts.ask.close();
    this.#say(t("share.kept"));
    this.#return();
  }

  /** The camera's view closes: the camera stops, and the focus goes back (unless a link it found opens a question). */
  #closeCamera() {
    this.#stopCamera();
    if (this.parts.cam.open) this.parts.cam.close();
    if (!this.#found) this.#return();
    this.#found = false;
  }

  /** The focus goes back to where it was before a dialog opened (else to the panel's summary). */
  #return() {
    const back = /** @type {HTMLElement | null} */ (this.#back);
    this.#back = null;
    (back?.isConnected && back.closest("[inert], [hidden]") === null ? back : /** @type {HTMLElement} */ (this.querySelector("summary"))).focus();
  }

  /** @param {string} name */
  async #press(name) {
    const p = this.parts;
    const kind = this.#kind();
    if (name === "save") return this.#write(kind, this.#value(kind));
    if (name === "first") return this.deps?.ownFree().then((mine) => mine && this.#write("setup", mine));
    if (name === "link") {
      const href = await this.#link(kind);
      if (!href) return;
      Object.assign(p.linked, { hidden: false });
      p.href.value = href;
      const n = href.length;
      const self = () => {
        p.href.focus();
        p.href.select();
        this.#say(t("share.copy.self", { n }));
      };
      if (!this.deps?.caps.clipboard) return self();
      return copyText(href).then(
        () => this.#say(t("share.copied", { n })),
        () => self(),
      );
    }
    if (name === "qr") {
      const href = await this.#link(kind);
      if (!href) return;
      const code = qrOf(href);
      if ("error" in code) {
        this.#code = null;
        p.coded.hidden = true;
        return this.#say(t("share.qr.large", { n: href.length }));
      }
      this.#code = { ...code, file: fileNameOf(kind, SHARE[kind].nameOf(this.#value(kind))).replace(/\.json$/, ".png") };
      this.#draw(code);
      const about = t("share.qr.about", { version: code.version, ecc: code.ecc, n: href.length });
      p.about.textContent = about;
      p.code.setAttribute("aria-label", t("share.qr.label", { name: SHARE[kind].nameOf(this.#value(kind)) }));
      p.coded.hidden = false;
      return this.#say(about);
    }
    if (name === "picture") {
      const file = this.#code?.file;
      if (!file) return;
      return p.code.toBlob((/** @type {Blob | null} */ blob) => {
        if (!blob) return;
        download(file, blob);
        this.#say(t("share.picture.saved", { file }));
      }, "image/png");
    }
    if (name === "open") return p.file.click();
    if (name === "camera") return this.#camera();
    if (name === "stop") return this.#closeCamera();
    if (name === "no") return this.#keep();
    if (name === "yes") return this.#yes();
  }

  /** A value of `kind` saved as its file, under the name it carries. @param {import("./share.js").Kind} kind @param {any} value */
  #write(kind, value) {
    if (!value) return this.#say(t("share.theme.unreadable"));
    const file = fileNameOf(kind, SHARE[kind].nameOf(value));
    download(file, new Blob([toText(value)], { type: "application/json" }));
    this.#say(t("share.saved", { file }));
  }

  /** What is shared, as a link from this page's own address (packed where the browser can). @param {import("./share.js").Kind} kind */
  async #link(kind) {
    const value = this.#value(kind);
    if (!value) {
      this.#say(t("share.theme.unreadable"));
      return null;
    }
    const href = await toLink(kind, value, new URL("./", location.href).href, { packing: this.deps?.caps.compress ? "z" : "b" });
    if (!href) this.#say(t("share.link.toolong", { most: MOST_FRAGMENT }));
    return href;
  }

  /**
   * What a theme of one's own fails, in words, on every ramp, as the screen would show it: its contrast (design-system's
   * themeContrast), a light stronger than the strongest built-in one's (themeLight's span past MOST_LIGHT_SPAN), and a light or
   * an unlit lamp in a saturated red (SATURATED_RED). Measured in a small hidden page of its own (themePage) that holds the
   * app's style sheets and nothing else, so the page itself is never restyled for it and no frame of it is painted in the
   * colour: on the full rig, restyling the page itself for each ramp held it for about half a second.
   * @param {Record<string, string>} seeds
   */
  #themeFails(seeds) {
    const frame = themePage();
    const doc = /** @type {Document} */ (frame.contentDocument);
    const root = doc.documentElement;
    const fails = new Set();
    try {
      wearSeeds(seeds, root);
      for (const r of RAMPS) {
        root.dataset.djRamp = r;
        for (const row of themeContrast(doc)) {
          if (row.ratio >= row.need) continue;
          fails.add(t("share.theme.contrast", { a: t(TOKEN_WORDS[row.a] ?? "share.token.light"), b: t(TOKEN_WORDS[row.b] ?? "share.token.well"), ratio: num(row.ratio, { digits: 2 }), need: num(row.need, { digits: 1 }) }));
        }
        const { span, red } = themeLight(doc);
        if (span > MOST_LIGHT_SPAN + 1e-3) fails.add(t("share.theme.span", { span: num(span, { digits: 3 }), most: num(MOST_LIGHT_SPAN, { digits: 2 }) }));
        if (red >= SATURATED_RED) fails.add(t("share.theme.red", { share: num(red, { digits: 2 }), most: num(SATURATED_RED, { digits: 2 }) }));
      }
    } finally {
      frame.remove();
    }
    return [...fails];
  }

  /**
   * Reads a file's text or a link and asks the person, in a dialog, whether to use it; what cannot be used is said in words and
   * changes nothing. Gives what share.js read.
   * @param {string} text
   */
  async open(text) {
    const deps = /** @type {Deps} */ (this.deps);
    const got = await openShared(text, { limits: deps.limits, midi: !!deps.caps.midi, unpack: !!deps.caps.decompress, contrast: (seeds) => this.#themeFails(seeds) });
    this.last = got;
    if ("error" in got) {
      this.#say(got.error);
      deps.tell(got.error);
      return got;
    }
    // Save mine as a file first: only where the desk takes the place of the person's own free desk, and there is one
    this.#ask(got, got.kind === "setup" && !openingLevel(got, deps.held) && !!(await deps.ownFree()));
    return got;
  }

  /** A picked file: a picture (its QR code is read) or a shared file. @param {File} file */
  async openFile(file) {
    if (/^image\//.test(file.type) || /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name)) {
      if (!this.deps?.caps.moduleWorker) return this.#say(t("share.pictures.none"));
      this.#say(t("share.reading", { name: file.name }));
      let text = null;
      try {
        const bitmap = await createImageBitmap(file);
        text = await readQr(pixelsOf(bitmap, bitmap.width, bitmap.height));
        bitmap.close();
      } catch (err) {
        return this.#say(/** @type {any} */ (err)?.code === "worker" ? t("share.reader.failed") : t("share.picture.cannot", { name: file.name }));
      }
      if (!text || !isLink(text)) return this.#say(t(text ? "share.picture.other" : "share.picture.none", { name: file.name }));
      return this.open(text);
    }
    if (file.size > MOST_BYTES) return this.#say(t("share.file.cannot", { why: t("share.too.large", { most: MOST_BYTES / 1024 }) }));
    return this.open(await file.text());
  }

  /** The dialog for what came in; `mine`: Save mine as a file first is offered. @param {any} got @param {boolean} mine */
  #ask(got, mine) {
    const p = this.parts;
    const deps = /** @type {Deps} */ (this.deps);
    const { kind, name } = got;
    p.title.textContent = t(ASK[/** @type {keyof typeof ASK} */ (kind)]);
    const dropped = got.dropped ?? [];
    p.yes.textContent = t(dropped.length ? "share.yes.rest" : YES[/** @type {keyof typeof YES} */ (kind)]);
    p.first.hidden = !mine;
    p.left.hidden = !dropped.length;
    if (kind === "setup") {
      p.said.textContent = t("share.about.setup", { name, n: got.use.modules.length, modules: list(got.use.modules.map((/** @type {any} */ m) => moduleWords(m.id))) });
      /** @type {Map<string, string[]>} */
      const groups = new Map();
      for (const d of dropped) groups.set(d.why, [...(groups.get(d.why) ?? []), moduleWords(d.id)]);
      p.left.textContent = t("share.about.left", { groups: joined([...groups].map(([why, names]) => t("share.left.group", { names: list(names), why })), "kit.problems") });
      const level = openingLevel(got, deps.held);
      p.note.textContent = level ? t("share.about.level", { level, name: setupOf(level).name }) : t("share.about.free");
    } else if (kind === "theme") {
      p.said.textContent = got.named ? t("share.about.named", { name, named: t(THEME_WORDS[got.named]) }) : t("share.about.own", { name });
      p.note.textContent = "";
    } else {
      p.said.textContent = t("share.about.mapping", { name, n: got.value.binds.length });
      const n = deps.control.binds.length;
      p.note.textContent = n ? t("share.about.replaces", { n }) : "";
    }
    this.#back ??= document.activeElement;
    this.#pending = got;
    if (!p.ask.open) p.ask.showModal();
    p.no.focus(); // the safe key first: Enter keeps what is there
  }

  /** The person's yes: what came in is put to use (a desk never while a take records). */
  async #yes() {
    const got = this.#pending;
    const deps = /** @type {Deps} */ (this.deps);
    if (!got) return;
    if (got.kind === "setup" && deps.recorder?.state?.recording) {
      this.parts.note.textContent = t("share.recording");
      return announce(t("share.recording"));
    }
    this.#pending = null;
    this.parts.ask.close();
    this.#return();
    const said = got.kind === "setup" ? await deps.useShared(got) : got.kind === "theme" ? deps.useTheme(got) : (deps.control.importFile(toText(got.value), true), "");
    this.#fill(); // the Name field takes the name of what is in use now
    if (said) {
      this.#say(said);
      deps.tell(said);
    }
  }

  /** Reads a QR code by the camera: frames read in the worker until one holds a link, which is then opened. */
  async #camera() {
    const p = this.parts;
    this.#back = document.activeElement;
    p.looking.textContent = t("share.camera.looking");
    p.cam.showModal();
    try {
      this.#stream = await askCamera();
    } catch (err) {
      this.#closeCamera();
      return this.#say(t(/** @type {any} */ (err)?.name === "NotAllowedError" ? "share.camera.denied" : "share.camera.failed"));
    }
    this.tracks = this.#stream.getTracks();
    if (!p.cam.open) return this.#stopCamera(); // closed while the browser asked
    p.video.srcObject = this.#stream;
    await p.video.play().catch(() => {});
    const look = async () => {
      const video = /** @type {HTMLVideoElement} */ (p.video);
      if (!this.#stream) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const text = await readQr(pixelsOf(video, video.videoWidth, video.videoHeight)).catch(() => {
          this.#closeCamera();
          this.#say(t("share.reader.failed"));
          return null;
        });
        if (!this.#stream) return;
        if (text && isLink(text)) {
          this.#found = true; // the question that follows takes over the focus's way back
          this.#closeCamera();
          return this.open(text);
        }
        if (text) p.looking.textContent = t("share.camera.other");
      }
      this.#timer = /** @type {any} */ (setTimeout(look, LOOK_MS));
    };
    look();
  }

  /** The camera off: its tracks stopped, its frames no longer read. */
  #stopCamera() {
    clearTimeout(this.#timer);
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    this.#stream = null;
    if (this.parts.video) this.parts.video.srcObject = null;
  }
}

if (!customElements.get("pd-share")) customElements.define("pd-share", PdShare);
