// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder of level 7 (DESIGN.md section 8): it works the page's Recorder (recorder.js) and shows it.
//   <dj-recorder module="recorder">  Record (a key with a lamp), Marker, the time and the size with the room left,
//                                    the strip of what was recorded (one column a second of the master's three
//                                    bands, newest on the right, the markers as ink lines), Format (Exact, 16-bit,
//                                    Small; it stands still while a take runs), and the list of takes, each with
//                                    Download, Played list, Save (where the browser can save into a folder) and
//                                    Delete (it asks for a second press).
// Record asks the page to start the sound and the take (the event "pd-record"): sound may start only from a tap.
// The idea: the recording prints out as a coloured strip, like a chart recorder.
import { DjModule, say, slot, surface, tone } from "@chethandvg/design-system";
import { RECORD_FORMATS } from "../device.js";
import { FORMAT_WORDS, STOP_WORDS } from "../recorder.js";
import { sayBytes, sayLength, sizeWords } from "../take.js";
import "./recorder.css";

/** Width of one second of the strip, in CSS px. */
const COLUMN = 4;
/** How long a word of the module's own (a reason, a failure) stays in its line (ms). */
const NOTE_MS = 4000;
const NAMES = Object.freeze({ f32: "Exact", s16: "16-bit", small: "Small" });
const STATE_WORDS = Object.freeze({ recording: "recording", done: "", stopped: "stopped by itself", recovered: "mended after the page closed" });
const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The strip of what was recorded. */
class PdStrip extends HTMLElement {
  connectedCallback() {
    if (this.sf) return;
    this.innerHTML = "<canvas></canvas>";
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", "The strip of what was recorded");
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
  static label = "Recorder";
  static caption = "Record keeps the master exactly as it is heard, written to this device as it plays, with the list of what was played and your markers beside it. Exact is the master sample for sample; 16-bit is half the size; Small is the browser's own compressed file, not exact.";
  static ports = "in:top";

  build() {
    return `<div class="rc">
      <div class="rc-run"><dj-button name="record" label="Record" aria="Record the master" size="l" toggle lamp></dj-button><dj-button name="marker" label="Marker" aria="Place a marker in the take" size="l"></dj-button><dj-readout name="time" label="Time" big></dj-readout></div>
      <p class="rc-size" name="size"></p>
      <pd-strip name="strip"></pd-strip>${this.caption}
      <dj-choice name="format" label="Format" options="${RECORD_FORMATS.map((f) => `${f}:${NAMES[/** @type {keyof typeof NAMES} */ (f)]}`).join("|")}"></dj-choice>
      <p class="rc-say" name="say" aria-live="off"></p>
      <h3 class="rc-head" tabindex="-1">Takes</h3>
      <ul class="rc-takes" name="takes"></ul>
    </div>`;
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
    return [[p.record, p.marker], [p.time, p.size], p.strip, [p.format, p.takes.parentElement]];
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
  }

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
      if (!r?.mark()) this.#tell("A marker goes into a take: press Record first.");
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
      else if (act === "list") await r.download(take, true);
      else if (act === "save") await r.save(take);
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
        const at = r.list.findIndex((t) => t.name === take);
        await r.remove(take);
        // the hand goes on from where it was: the next take's Delete key (the one before, at the end), else the heading
        const keys = /** @type {HTMLElement[]} */ ([...this.querySelectorAll('button[data-act="delete"]')]);
        (keys[Math.min(at, keys.length - 1)] ?? /** @type {HTMLElement | null} */ (this.querySelector(".rc-head")))?.focus();
      }
    } catch (err) {
      if (/** @type {any} */ (err)?.name !== "AbortError") this.#tell(`That did not work: ${/** @type {any} */ (err)?.message ?? err}.`);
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
    const key = JSON.stringify([list.map((t) => [t.name, t.state, Math.round(t.seconds), t.bytes]), this.#sure, r?.take?.name]);
    if (key === this.#shown && !force) return;
    this.#shown = key;
    const save = !!r?.caps.folderSave;
    // the key that has the focus is found again, by what it does and to which take, once the list is drawn again
    const had = /** @type {HTMLElement | null} */ (ul.contains(document.activeElement) ? document.activeElement : null);
    ul.innerHTML = list.length
      ? list
          .map((t) => {
            const live = t.name === r?.take?.name;
            const state = live ? "recording" : STATE_WORDS[/** @type {keyof typeof STATE_WORDS} */ (t.state)] ?? "";
            const n = esc(t.name);
            const keys = live
              ? ""
              : `<button class="pd-key" data-act="download" data-take="${n}" aria-label="Download ${n}">Download</button><button class="pd-key" data-act="list" data-take="${n}" aria-label="Download the played list of ${n}">Played list</button>${save ? `<button class="pd-key" data-act="save" data-take="${n}" aria-label="Save ${n} into a folder">Save</button>` : ""}<button class="pd-key" data-act="delete" data-take="${n}" aria-label="${this.#sure === t.name ? `Delete ${n}: press again to delete it` : `Delete ${n}`}">${this.#sure === t.name ? "Sure? Delete" : "Delete"}</button>`;
            return `<li><span class="rc-name">${n}</span><span class="rc-len">${say.time(t.seconds)} · ${NAMES[/** @type {keyof typeof NAMES} */ (t.format)] ?? t.format} · ${sayBytes(t.bytes)}${state ? ` · ${state}` : ""}</span><span class="rc-acts">${keys}</span></li>`;
          })
          .join("")
      : '<li class="rc-none">No takes yet. Takes stay in this browser\'s storage on this device until you delete them.</li>';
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
    const size = recording ? r.sizeSaid : `${NAMES[/** @type {keyof typeof NAMES} */ (format)] ?? ""}: ${sizeWords(format, rate, r?.row.smallBitsPerSecond)}`;
    if (p.size.textContent !== size) p.size.textContent = size;
    const why = r?.can(format) ?? "";
    const stopped = !recording && r?.state.reason ? `The last take stopped by itself: ${STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (r.state.reason)] ?? r.state.reason}. What was written is kept.` : "";
    // a problem in plain words (recorder.js plainly), unless it is the stop just said
    const problem = r?.state.problem && !(stopped && r.state.problem === STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (r.state.reason)]) ? `A problem: ${r.state.problem}.` : "";
    const note = performance.now() < this.#note.until ? this.#note.text : "";
    const said = [note, stopped, why || FORMAT_WORDS[/** @type {keyof typeof FORMAT_WORDS} */ (format)] || "", problem].filter(Boolean).join(" ");
    if (p.say.textContent !== said) p.say.textContent = said;
    p.strip.show(r?.strip ?? null, r?.markers ?? [], this.gate(2));
    if (recording) this.#list();
  }
}

if (!customElements.get("dj-recorder")) customElements.define("dj-recorder", DjRecorder);
