// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder: it works the page's Recorder (recorder.js) and shows it.
//   <dj-recorder module="recorder">  Record (a key with a lamp), Marker, the time and the size with the room left,
//                                    the strip of what was recorded (one column a second of the master's three
//                                    bands, newest on the right, the markers as ink lines), Format (Exact, 16-bit,
//                                    Small; it stands still while a take runs), and the list of takes, each with
//                                    Download, Played list, Save (where the browser can save into a folder) and
//                                    Delete (it asks for a second press). A take that plays a recorded instrument
//                                    which needs a credit says so, with the line to copy; one with sounds placed
//                                    for headphones (the Space module) says that it is made for them. While an event
//                                    runs (rig.event), Give to guests offers a take to those who may record.
// Record asks the page to start the sound and the take (the event "pd-record"): sound may start only from a tap.
// The idea: the recording prints out as a coloured strip, like a chart recorder.
import { DjModule, announce, say, slot, surface, tone } from "@chethandvg/design-system";
import { RECORD_FORMATS, copyText } from "../device.js";
import { FORMAT_WORDS, STOP_WORDS } from "../recorder.js";
import { moreKey, moreOf, sheetOf } from "../sheet.js";
import { att, esc, html, joined, says, t, words } from "../text.js";
import { sayBytes, sizeWords } from "../units.js";
import { whyOf } from "../why.js";

/** Width of one second of the strip, in CSS px. */
const COLUMN = 4;
/** How long a word of the module's own (a reason, a failure) stays in its line (ms). */
const NOTE_MS = 4000;
const NAMES = words({ f32: "recorder.format.exact", s16: "recorder.format.16bit", small: "recorder.format.small" });
/** How a take ended, said where it did not end by the person's hand. */
const STATE_WORDS = words({ recording: "recorder.is.recording", stopped: "recorder.is.stopped", recovered: "recorder.is.mended" });

/** Whether the page has the sound workshop (main.js): a practice desk and a guest have none. */
export const asked = { work: false };

/** The strip of what was recorded. */
class PdStrip extends HTMLElement {
  connectedCallback() {
    if (this.sf) return;
    this.innerHTML = "<canvas></canvas>";
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", t("recorder.strip"));
    this.sf = surface(/** @type {HTMLCanvasElement} */ (this.querySelector("canvas")));
    document.addEventListener("dj-themechange", () => this.sf && (this.sf.key = ""));
  }

  /**
   * Draws the columns (one a second, newest on the right) and the markers; only when something changed.
   * @param {{ low: number[], mid: number[], high: number[] } | null} strip
   * @param {{ at: number }[]} markers
   * @param {number} gate How much light the module holds.
   */
  show(strip, markers, gate) {
    const { sf } = this;
    if (!sf?.w) return;
    const n = strip?.low.length ?? 0;
    const key = `${n}|${markers.length}|${Math.round(gate * 16)}|${sf.w}x${sf.h}`;
    if (key === sf.key) return;
    sf.key = key;
    const { ctx, w, h } = sf;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = tone("--dj-line");
    ctx.fillRect(0, Math.round(h / 2), w, 1);
    if (!strip) return;
    const fit = Math.floor(w / COLUMN);
    const from = Math.max(0, n - fit);
    for (let i = from; i < n; i += 1) slot(ctx, w - (n - i) * COLUMN, h / 2, COLUMN - 1, h / 2 - 3, strip.low[i], strip.mid[i], strip.high[i], true, 1, gate);
    ctx.globalAlpha = 1;
    ctx.fillStyle = tone("--dj-ink");
    for (const m of markers) {
      const x = w - (n - m.at) * COLUMN;
      if (x >= 0 && x <= w) ctx.fillRect(Math.round(x), 0, 2, h);
    }
  }
}
if (!customElements.get("pd-strip")) customElements.define("pd-strip", PdStrip);

class DjRecorder extends DjModule {
  static label = t("recorder.name");
  static ports = "";

  build() {
    const more = `<dj-choice name="format" ${att("label", "recorder.format")} options="${esc(RECORD_FORMATS.map((f) => `${f}:${NAMES[/** @type {keyof typeof NAMES} */ (f)]}`).join("|"))}"></dj-choice><p class="pd-say" name="size"></p>`;
    return `<div class="pf rc"><div class="rc-main"><dj-button class="pd-big" name="record" ${att("label", "recorder.record")} ${att("aria", "recorder.record.how")} toggle lamp></dj-button><dj-readout name="time" ${att("label", "recorder.time")} big></dj-readout><p class="pd-say" name="say" aria-live="off"></p></div><pd-strip name="strip"></pd-strip>
      <div class="pf-foot"><dj-button name="marker" ${att("label", "recorder.marker")} ${att("aria", "recorder.marker.how")}></dj-button><button type="button" class="pd-cap" data-opens="taken"><span>${html("recorder.takes")}</span></button>${moreKey(this.label)}</div></div>
      ${sheetOf("taken", t("recorder.takes"), `<div class="pd-roll pd-list"><ul class="rc-takes" name="takes"></ul></div>`)}${moreOf(this.label, more)}`;
  }

  /** The page's recorder (main.js gives the rig one). */
  get recorder() {
    return /** @type {any} */ (this.rig)?.recorder ?? null;
  }

  wire(p) {
    const r = this.recorder;
    this.#sure = "";
    p.format.value = r?.format ?? RECORD_FORMATS[0];
    p.format.addEventListener("input", () => this.recorder?.setFormat(p.format.value));
    p.takes.addEventListener("click", (/** @type {MouseEvent} */ e) => this.#take(/** @type {HTMLElement} */ (e.target).closest("button")));
    this.#listen(r);
    this.#list();
    return [[p.record, p.time], [p.marker, p.size], p.strip, [p.format, p.takes]];
  }

  unwire() {
    this.#listen(null);
    clearTimeout(this.#sureTimer);
  }

  /** @type {any} */
  #heard = null;
  #sure = "";
  #sureTimer = 0;
  #shown = "";
  /** A word of its own (a reason, a failure) and until when it is said (performance.now()). */
  #note = { text: "", until: 0 };

  /** Follows the recorder's changes (its list, a take that stopped by itself). @param {any} r */
  #listen(r) {
    this.#heard?.removeEventListener("change", this);
    this.#heard = r;
    r?.addEventListener("change", this);
    const event = /** @type {any} */ (this.rig)?.event;
    event?.removeEventListener("change", this.#given);
    if (r) event?.addEventListener("change", this.#given);
  }

  /** An event began, ended or was given a take: the keys of the list. */
  #given = () => this.#list();

  /** The recorder changed: the list again, when it is another list. */
  handleEvent(/** @type {Event} */ e) {
    if (e?.type === "change" && e.target === this.#heard) this.#list();
    else super.handleEvent();
  }

  /** @param {string} name */
  press(name) {
    const r = this.recorder;
    if (name === "record") {
      const on = this.parts.record.pressed;
      this.dispatchEvent(new CustomEvent("pd-record", { bubbles: true, detail: { on, format: this.parts.format.value } }));
    } else if (name === "marker") {
      if (!r?.mark()) this.#tell(t("recorder.marker.none"));
    }
  }

  /** A key of the list of takes. @param {HTMLButtonElement | null} b */
  async #take(b) {
    const r = this.recorder;
    if (!b || !r) return;
    const { act, take } = b.dataset;
    if (!take) return;
    try {
      if (act === "download") await r.download(take);
      else if (act === "work") this.dispatchEvent(new CustomEvent("pd-work", { bubbles: true, detail: { take } }));
      else if (act === "list") await r.download(take, true);
      else if (act === "save") await r.save(take);
      else if (act === "give") {
        const said = /** @type {any} */ (this.rig).event.offer(take, await r.files(take));
        announce(said);
        this.#tell(said);
      }
      else if (act === "credit") {
        await copyText(joined(r.list.find((/** @type {any} */ one) => one.name === take)?.credits ?? [], "kit.problems"));
        announce(t("recorder.credit.copied"));
        this.#tell(t("recorder.credit.copied"));
      }
      else if (act === "delete") {
        if (this.#sure !== take) {
          this.#sure = take;
          clearTimeout(this.#sureTimer);
          this.#sureTimer = setTimeout(() => ((this.#sure = ""), this.#list(true)), 4000);
          this.#list(true);
          /** @type {HTMLElement | null} */ (this.querySelector(`button[data-act="delete"][data-take="${take}"]`))?.focus();
          return;
        }
        this.#sure = "";
        clearTimeout(this.#sureTimer); // the ask is answered: its time-out would draw the list again under the hand
        const at = r.list.findIndex((/** @type {any} */ one) => one.name === take);
        await r.remove(take);
        // the hand goes on from where it was: the next take's Delete key (the one before, at the end), else the heading
        const keys = /** @type {HTMLElement[]} */ ([...this.querySelectorAll('button[data-act="delete"]')]);
        (keys[Math.min(at, keys.length - 1)] ?? /** @type {HTMLElement | null} */ (this.querySelector("dialog[name=\"taken\"] h2")))?.focus();
      }
    } catch (err) {
      if (/** @type {any} */ (err)?.name !== "AbortError") this.#tell(t("recorder.notdone", { why: whyOf(err) }));
    }
  }

  /** A word of the module's own (a reason, a failure), said in the line for NOTE_MS beside what draw says. @param {string} text */
  #tell(text) {
    this.#note = { text, until: performance.now() + NOTE_MS };
    this.draw();
  }

  /** The list of takes, drawn again only when it changed. @param {boolean} [force] */
  #list(force = false) {
    const r = this.recorder;
    const ul = this.parts?.takes;
    if (!ul) return;
    const list = r?.list ?? [];
    const event = /** @type {any} */ (this.rig)?.event;
    /** Whether a take can be given to an event's guests: "" (no event runs), "give", or "given". @param {string} name */
    const gives = (name) => (event?.on ? (event.offered(name) ? "given" : "give") : "");
    const key = JSON.stringify([list.map((/** @type {any} */ one) => [one.name, one.state, Math.round(one.seconds), one.bytes, one.credits, one.phones]), this.#sure, r?.take?.name, list.map((/** @type {any} */ one) => gives(one.name))]);
    if (key === this.#shown && !force) return;
    this.#shown = key;
    const save = !!r?.caps.folderSave;
    // the key that has the focus is found again, by what it does and to which take, once the list is drawn again
    const had = /** @type {HTMLElement | null} */ (ul.contains(document.activeElement) ? document.activeElement : null);
    ul.innerHTML = list.length
      ? list
          .map((/** @type {any} */ take) => {
            const live = take.name === r?.take?.name;
            const of = { take: take.name };
            const sure = this.#sure === take.name;
            const key = (/** @type {string} */ act, /** @type {string} */ face, /** @type {string} */ spoken) => `<button class="pd-key" data-act="${act}" data-take="${esc(take.name)}" ${spoken}>${face}</button>`;
            const keys = live
              ? ""
              : [
                  key("download", html("recorder.download"), att("aria-label", "recorder.download.of", of)),
                  asked.work ? key("work", html("recorder.work"), att("aria-label", "recorder.work.how", of)) : "",
                  key("list", html("recorder.played"), att("aria-label", "recorder.played.of", of)),
                  save ? key("save", html("recorder.save"), att("aria-label", "recorder.save.of", of)) : "",
                  gives(take.name) && key("give", html(gives(take.name) === "given" ? "event.give.done" : "event.give"), att("aria-label", gives(take.name) === "given" ? "event.give.done.of" : "event.give.of", of)),
                  key("delete", html(sure ? "recorder.delete.sure" : "recorder.delete"), att("aria-label", sure ? "recorder.delete.again" : "recorder.delete.of", of)),
                ].join("");
            const facts = [say.time(take.seconds), NAMES[/** @type {keyof typeof NAMES} */ (take.format)] ?? take.format, sayBytes(take.bytes), STATE_WORDS[/** @type {keyof typeof STATE_WORDS} */ (live ? "recording" : take.state)]].filter(Boolean);
            // the line itself is no word of the app: its authors wrote it, so a translator leaves it alone
            const owes = live || !take.credits?.length ? "" : `<span class="rc-owes">${html("recorder.credit")} <q translate="no">${esc(joined(take.credits, "kit.problems"))}</q> ${r?.caps.clipboard ? key("credit", html("recorder.credit.copy"), att("aria-label", "recorder.credit.copy.of", of)) : ""}</span>`;
            const ears = take.phones ? `<span class="rc-owes">${html("recorder.phones")}</span>` : "";
            return `<li><span class="rc-name" translate="no">${esc(take.name)}</span><span class="rc-len">${esc(joined(facts, "recorder.facts"))}</span><span class="rc-acts">${keys}</span>${ears}${owes}</li>`;
          })
          .join("")
      : `<li class="rc-none">${html("recorder.takes.none")}</li>`;
    if (had?.dataset.act) /** @type {HTMLElement | null} */ (ul.querySelector(`button[data-act="${had.dataset.act}"][data-take="${CSS.escape(had.dataset.take ?? "")}"]`))?.focus();
  }

  draw() {
    const { parts: p } = this;
    const r = this.recorder;
    const recording = !!r?.take;
    if (p.record.pressed !== recording && !r?.state.busy) p.record.pressed = recording;
    p.record.lamp(recording ? this.gate(0) : 0);
    p.marker.button.setAttribute("aria-disabled", String(!recording)); // it stays a tab stop, and says why when pressed
    p.format.toggleAttribute("inert", recording || !!r?.state.busy);
    const seconds = recording ? r.seconds : (r?.state.seconds ?? 0);
    const time = say.time(seconds);
    if (p.time.dataset.v !== time) {
      p.time.dataset.v = time;
      p.time.set(time);
    }
    const format = recording ? r.take.format : p.format.value;
    const rate = r?.sound?.ctx.sampleRate ?? 48000;
    const size = recording ? r.sizeSaid : says(NAMES[/** @type {keyof typeof NAMES} */ (format)] ?? "", sizeWords(format, rate, r?.row.smallBitsPerSecond));
    if (p.size.textContent !== size) p.size.textContent = size;
    const why = r?.can(format) ?? "";
    const stopped = !recording && r?.state.reason ? t("recorder.last.stopped", { why: STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (r.state.reason)] ?? r.state.reason }) : "";
    // a problem in plain words (recorder.js plainly), unless it is the stop just said
    const problem = r?.state.problem && !(stopped && r.state.problem === STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (r.state.reason)]) ? t("recorder.problem", { why: r.state.problem }) : "";
    const note = performance.now() < this.#note.until ? this.#note.text : "";
    const said = joined([note, stopped, why || FORMAT_WORDS[/** @type {keyof typeof FORMAT_WORDS} */ (format)], problem], "kit.sentences.stopped");
    if (p.say.textContent !== said) p.say.textContent = said;
    p.strip.show(r?.strip ?? null, r?.markers ?? [], this.gate(2));
    if (recording) this.#list();
  }
}

if (!customElements.get("dj-recorder")) customElements.define("dj-recorder", DjRecorder);
