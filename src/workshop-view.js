// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound workshop: a recording, a song or a file is opened, worked on one step at a time, heard as it was and as it is now, and
// saved as a new recording. The first one is never changed. What is in hand and what comes of it is in workshop-edit.js, the work is
// done in a thread of its own (workshop.worker.js).
//   new WorkshopSheet({ dialog, sources, ... })
//   open(what)     opens a recording in it: { kind: "take" | "deck" | "track", id, name }, or a File
//   act(name)      one of its keys
// Steps: what was found in it (and one key that does what helps), cut, clean, tone, even out, echo and room, another sound, save.
// It plays from the line on, and makes the sound a few seconds ahead: what is changed is heard at once. A finger on the picture puts
// the line there; one that slides along marks a piece.

import { announce, say } from "@chethandvg/design-system";
import "./workshop.css";
import { download } from "./download.js";
import { icon } from "./icons.js";
import { isFull } from "./room.js";
import { att, esc, html, t, words } from "./text.js";
import { sayShort } from "./units.js";
import { because, whyOf } from "./why.js";
import { MAIN, begin, cutOut, helped, keepOnly, lengthOf, other, shapeOf, withoutLong, workOf } from "./workshop-edit.js";

const STEPS = /** @type {const} */ (["look", "cut", "clean", "tone", "even", "room", "add", "save"]);
/** What was found in a recording, said. @type {Record<string, any>} */
const FOUND = words({ clipped: "work.found.clipped", hum: "work.found.hum", noise: "work.found.noise", uneven: "work.found.uneven", quiet: "work.found.quiet", over: "work.found.over", pauses: "work.found.pauses" });
/** What does not go, by the workshop's own codes. @type {Record<string, any>} */
const NOT = words({ "no-quiet": "work.not.quiet", "wav-kind": "work.not.kind", "too-large": "work.not.large", "too-long": "work.not.large" });
/** A finger that went further has slid along (px). */
const TAP = 8;
/** Seconds of sound that are made at once: the first ones soon. */
const AHEAD = { first: 2.5, then: 6, left: 3 };
/** How near the picture goes. */
const NEAR = [1, 5, 25];
/** The narrowest column of the picture (px). */
const COLUMN = 4;
/** The name of a file: what every system takes. @param {string} title */
const fileName = (title) => title.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "").slice(0, 60);

/** @typedef {{ zero: number, gains: GainNode[], nodes: AudioBufferSourceNode[], master: GainNode }} Sounding `zero`: when the sound's beginning would have been (s of the context). */

export class WorkshopSheet {
  /** @type {import("./workshop-edit.js").InHand | null} */
  work = null;
  /** What was heard in the recording. @type {any} */
  seen = null;
  name = "";
  /** @type {typeof STEPS[number]} */
  step = "look";
  /** Where the line stands (s), and the piece that is marked. */
  at = 0;
  /** @type {{ from: number, to: number } | null} */
  marked = null;
  playing = false;
  /** @type {import("./workshop-edit.js").InHand[]} */
  #was = [];
  #near = 0;
  #busy = "";
  /** @type {Worker | null} */
  #worker = null;
  /** @type {Map<number, { ok: (v: any) => void, fail: (e: any) => void, part?: (p: number) => void }>} */
  #asked = new Map();
  #count = 0;
  #turn = 0;
  /** What sounds now. @type {Sounding | null} */
  #on = null;
  #later = 0;
  /** @type {any} */
  #ctx = null;
  /** What was saved last. @type {{ name: string, file: () => Promise<File | Blob> } | null} */
  #saved = null;

  /**
   * @param {object} o
   * @param {HTMLDialogElement} o.dialog
   * @param {() => { kind: string, id: string, name: string }[]} o.list What is at hand: the recordings, and the songs on the decks.
   * @param {(what: { kind: string, id: string }) => Promise<File | null>} o.file
   * @param {(file: File) => Promise<{ channels: Float32Array[], sampleRate: number }>} o.decode
   * @param {() => Promise<any>} o.start Starts the desk's sound; inside a press.
   * @param {(who: string, gain: number, on?: boolean) => number} o.beside How loud it may be (Rig.beside).
   * @param {any} o.recorder
   * @param {((file: File) => Promise<any>) | null} o.keep Puts a file among the songs.
   */
  constructor({ dialog, ...o }) {
    this.dialog = dialog;
    this.o = o;
    const box = /** @type {HTMLElement} */ (dialog.querySelector(".pd-box"));
    const key = (/** @type {string} */ act, /** @type {any} */ word) => `<button type="button" class="pd-key" data-work="${act}">${html(word)}</button>`;
    const slide = (/** @type {string} */ name, /** @type {any} */ word, /** @type {number} */ least, /** @type {number} */ most, step = 1) => `<label class="wk-slide"><span>${html(word)}</span><input type="range" name="${name}" min="${least}" max="${most}" step="${step}" value="0"><output></output></label>`;
    const choice = (/** @type {string} */ name, /** @type {any} */ word, /** @type {[string, any][]} */ options) => `<div class="wk-choice"><span aria-hidden="true">${html(word)}</span><dj-choice class="pd-tabs" name="${name}" ${att("label", word)} options="${esc(options.map(([v, w]) => `${v}:${t(w)}`).join("|"))}"></dj-choice></div>`;
    const pages = {
      look: key("help", "work.help"),
      cut: key("from", "work.from") + key("to", "work.to") + key("out", "work.out") + key("keep", "work.keep") + key("short", "work.short") + key("fade", "work.fade"),
      clean: choice("clean", "work.noise", [["0", "work.off"], ["0.3", "work.little"], ["0.5", "work.usual"], ["0.9", "work.much"]]) + choice("hum", "work.hum", [["0", "work.off"], ["50", "work.hum.50"], ["60", "work.hum.60"]]),
      tone: slide("low", "work.low", -12, 12) + slide("mid", "work.mid", -12, 12) + slide("high", "work.high", -12, 12),
      even: slide("even", "work.even", 0, 100, 5),
      room: slide("echo", "work.echo", 0, 100, 5) + slide("room", "work.room", 0, 100, 5),
      add: `<label class="nt-part"><span class="dj-sr">${html("work.add.which")}</span><select name="other"></select></label>${key("after", "work.after")}${key("under", "work.under")}<label class="wk-slide" data-under hidden><span>${html("work.under.level")}</span><input type="range" name="gain" min="-30" max="6" step="1"><output></output></label>${key("without", "work.without")}`,
      save: `${choice("loud", "work.loud", [["", "work.loud.same"], ["speech", "work.loud.speech"], ["music", "work.loud.music"]])}<label class="wk-title"><span class="dj-sr">${html("work.title")}</span><input type="text" name="title" maxlength="60" ${att("placeholder", "work.title")} autocomplete="off" spellcheck="false"></label>${key("save", "work.save")}${key("download", "work.download")}${key("song", "work.song")}`,
    };
    box.insertAdjacentHTML("beforeend", `
      <div class="pd-roll wk-pick"><p class="pd-say">${html("work.what")}</p><button type="button" class="pd-cap" data-work="file"><span><b>${html("work.file")}</b></span></button><input type="file" accept="audio/*,video/*" hidden><div class="wk-list"></div></div>
      <div class="wk-wave" tabindex="0" role="slider" ${att("aria-label", "work.place")} aria-valuemin="0" hidden><div class="wk-pic"></div><output class="wk-time"></output></div>
      <footer class="pd-sheet-foot wk-foot" hidden>
        <div class="wk-play"><button type="button" class="pd-cap" data-work="play" ${att("aria-label", "work.play")}><span>${icon("play")}</span></button>${choice("heard", "work.heard", [["before", "work.before"], ["after", "work.now"]])}${key("near", "work.near")}${key("undo", "change.undo")}</div>
        <div class="wk-turn"><button type="button" class="pd-key" data-work="back" ${att("aria-label", "work.step.back")}>‹</button><label class="nt-part"><span class="dj-sr">${html("work.step")}</span><select name="step">${STEPS.map((s, i) => `<option value="${s}">${esc(t("work.step.of", { number: i + 1, name: STEP_NAMES[s]() }))}</option>`).join("")}</select></label><button type="button" class="pd-key" data-work="next" ${att("aria-label", "work.step.next")}>›</button></div>
        ${Object.entries(pages).map(([name, body]) => `<div class="wk-page" data-step="${name}" hidden>${body}</div>`).join("")}
      </footer>`);
    // what is to be said stands under the title, or beside it where there is little room from top to bottom
    box.querySelector("[data-shuts]")?.insertAdjacentHTML("afterend", '<p class="wk-say" role="status" hidden></p>');
    const el = (/** @type {string} */ what) => /** @type {any} */ (box.querySelector(what));
    this.el = { pick: el(".wk-pick"), list: el(".wk-list"), input: el('input[type="file"]'), wave: el(".wk-wave"), pic: el(".wk-pic"), foot: el(".wk-foot"), say: el(".wk-say"), time: el(".wk-time"), play: el('[data-work="play"] > span'), heard: el('[name="heard"]'), step: el('[name="step"]'), other: el('[name="other"]'), gain: el('[name="gain"]'), title: el('[name="title"]'), another: el('[data-work="other"]') };
    this.el.heard.value = "after";
    box.addEventListener("click", (e) => {
      const at = /** @type {any} */ (e.target);
      const act = at.closest("[data-work]")?.dataset.work;
      const from = at.closest("[data-from]");
      if (act) this.act(act);
      else if (from) this.open(this.o.list()[Number(from.dataset.from)]);
    });
    this.el.input.addEventListener("change", () => {
      const [file] = this.el.input.files;
      this.el.input.value = "";
      if (file) (this.#adds ? this.#add(file) : this.open(file));
    });
    box.addEventListener("input", (e) => this.#turned(/** @type {any} */ (e.target)));
    this.el.step.addEventListener("change", () => this.go(this.el.step.value));
    dialog.addEventListener("pd-opens", () => this.show());
    dialog.addEventListener("close", () => this.stop());
    addEventListener("resize", () => dialog.open && this.draw());
    this.#hands();
  }

  // --- the thread ------------------------------------------------------------------------------------------------------------------------

  /** @param {string} type @param {any} what @param {Transferable[]} [moved] @param {(part: number) => void} [part] @returns {Promise<any>} */
  #ask(type, what, moved = [], part) {
    if (!this.#worker) {
      const worker = (this.#worker = new Worker(new URL("./workshop.worker.js", import.meta.url), { type: "module" }));
      worker.onmessage = ({ data: { id, result, error, part: p } }) => {
        const wait = this.#asked.get(id);
        if (p !== undefined) return wait?.part?.(p);
        this.#asked.delete(id);
        if (error) wait?.fail(Object.assign(new Error(error.message), { code: error.code, name: error.name }));
        else wait?.ok(result);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        for (const wait of this.#asked.values()) wait.fail(new Error(e.message));
        this.#asked.clear();
      };
    }
    const id = ++this.#count;
    return new Promise((ok, fail) => {
      this.#asked.set(id, { ok, fail, part });
      this.#worker?.postMessage({ id, type, ...what }, moved);
    });
  }

  /** A file for the thread: a WAV as it lies there, anything else as sound. @param {File} file */
  async #give(file) {
    const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 4).arrayBuffer()));
    if (head === "RIFF") return [{ file }, []];
    const { channels, sampleRate } = await this.o.decode(file);
    return [{ sound: { channels: channels.slice(0, 2), sampleRate } }, channels.slice(0, 2).map((c) => c.buffer)];
  }

  // --- opening ---------------------------------------------------------------------------------------------------------------------------

  /** @param {{ kind: string, id: string, name: string } | File} what */
  async open(what) {
    if (!what || this.#busy) return;
    this.close();
    try {
      this.#says(t("work.opens"));
      const file = what instanceof File ? what : await this.o.file(what);
      if (!file) throw because(t("speaker.nofile"));
      const [given, moved] = await this.#give(file);
      this.seen = await this.#ask("open", { name: MAIN, .../** @type {any} */ (given) }, /** @type {any} */ (moved), (p) => this.#says(t("work.listens", { share: Math.round(p * 100) })));
      this.name = what.name.replace(/\.\w{2,5}$/, "");
      this.work = begin(this.seen);
      this.#from = [];
      this.#owes(what);
      this.#was = [];
      [this.at, this.marked, this.#near, this.step] = [0, null, 0, "look"];
      this.el.title.value = t("work.title.new", { name: this.name });
      this.#busy = "";
      this.show();
    } catch (err) {
      this.close();
      this.show();
      this.#fails(err);
    }
  }

  /** The takes among what is in it: what they owe goes with what is made of them. @type {any[]} */
  #from = [];
  /** @param {any} what */
  #owes(what) {
    const take = what.kind === "take" && this.o.recorder.list.find((/** @type {any} */ x) => x.file === what.id);
    if (take) this.#from.push(take);
  }

  /** What was worked on is let go; what was saved stays. */
  close() {
    this.stop();
    this.#worker?.terminate();
    this.#worker = null;
    this.#asked.clear();
    [this.work, this.seen, this.#saved, this.#busy] = [null, null, null, ""];
  }

  // --- what is done ------------------------------------------------------------------------------------------------------------------------

  /** A change: what was there can come back. @param {import("./workshop-edit.js").InHand} to @param {{ again?: boolean }} [how] `again`: the same slider, moved on. */
  change(to, { again = false } = {}) {
    if (!this.work || to === this.work) return;
    if (!again) this.#was.push(this.work);
    if (this.#was.length > 100) this.#was.shift();
    const same = to.pieces === this.work.pieces && to.after === this.work.after;
    this.work = to;
    this.#saved = null;
    this.at = Math.min(this.at, lengthOf(to, true));
    if (this.playing) {
      if (same) this.#again();
      else this.stop();
    }
    this.show();
  }

  /** @param {string} act */
  act(act) {
    const { work, seen, marked } = this;
    if (act === "file") {
      this.#adds = false;
      return this.el.input.click();
    }
    if (!work) return;
    if (act === "other") {
      this.close();
      return this.show();
    }
    if (act === "play") return this.playing ? this.stop() : this.play();
    if (act === "back" || act === "next") return this.go(STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.indexOf(this.step) + (act === "next" ? 1 : -1)))]);
    if (act === "near") {
      this.#near = (this.#near + 1) % NEAR.length;
      return this.show();
    }
    if (act === "undo") {
      const was = this.#was.pop();
      if (!was) return;
      this.stop();
      this.work = was;
      this.#saved = null;
      this.marked = null;
      this.show();
      return announce(t("change.undone"));
    }
    if (act === "help") {
      this.change(helped(work, seen));
      return this.#says(t("work.helped"));
    }
    if (act === "from" || act === "to") {
      const long = lengthOf(work);
      const [from, to] = act === "from" ? [this.at, marked && marked.to > this.at ? marked.to : long] : [marked && marked.from < this.at ? marked.from : 0, this.at];
      this.marked = to - from > 0.02 ? { from, to } : null;
      return this.show();
    }
    if ((act === "out" || act === "keep") && marked) {
      const to = act === "out" ? cutOut(work, marked.from, marked.to) : keepOnly(work, marked.from, marked.to);
      if (to === work) return this.#says(t("work.nothing"));
      this.marked = null;
      this.at = act === "out" ? Math.max(0, marked.from - 2) : 0; // a little before the cut: Play lets it be heard
      return this.change(to);
    }
    if (act === "short") {
      const to = withoutLong(work, seen);
      if (to === work) return this.#says(t("work.short.none"));
      const gone = lengthOf(work) - lengthOf(to);
      this.change(to);
      return this.#says(t("work.short.done", { time: sayShort(gone) }));
    }
    if (act === "fade") {
      this.change({ ...work, fade: work.fade ? 0 : 4 });
      return this.#says(t(work.fade ? "work.fade.off" : "work.fade.on"));
    }
    if (act === "after" || act === "under") {
      this.#adds = act;
      const which = this.el.other.value;
      if (which === "file") return this.el.input.click();
      return this.#add(this.o.list()[Number(which)]);
    }
    if (act === "without") return this.change({ ...work, after: [], under: null });
    if (act === "save") return this.save();
    if (act === "download" && this.#saved) return this.#saved.file().then((file) => download(`${this.#saved?.name}.wav`, file));
    if (act === "song" && this.#saved && this.o.keep) {
      const { name, file } = this.#saved;
      return file().then((blob) => this.o.keep?.(new File([blob], `${name}.wav`, { type: "audio/wav" }))).then(() => this.#says(t("work.song.done", { name })), (err) => this.#fails(err));
    }
  }

  /** What the file that is picked is for: false, or where it goes. @type {false | "after" | "under"} */
  #adds = false;
  /** Another sound behind the recording, or under it. @param {{ kind: string, id: string, name: string } | File | undefined} what */
  async #add(what) {
    const where = this.#adds;
    if (!what || !where || this.#busy) return;
    this.stop();
    try {
      this.#says(t("work.opens"));
      const file = what instanceof File ? what : await this.o.file(what);
      if (!file) throw because(t("speaker.nofile"));
      const [given, moved] = await this.#give(file);
      const id = `other-${++this.#count}`;
      const { seconds } = await this.#ask("open", { name: id, .../** @type {any} */ (given) }, /** @type {any} */ (moved));
      this.#busy = "";
      this.#owes(what);
      const one = other(id, what.name.replace(/\.\w{2,5}$/, ""), seconds, where === "under");
      const work = /** @type {import("./workshop-edit.js").InHand} */ (this.work);
      this.change(where === "under" ? { ...work, under: one } : { ...work, after: [...work.after, one] });
      this.#says(t(where === "under" ? "work.under.done" : "work.after.done", { name: one.name }));
    } catch (err) {
      this.#fails(err);
    }
  }

  /** A slider or a choice was turned. @param {any} el */
  #turned(el) {
    const { work } = this;
    const name = el.getAttribute?.("name");
    if (!work || !name) return;
    if (name === "heard") return this.#mix();
    if (name === "title") return void (this.#saved && ((this.#saved = null), this.show()));
    const range = el.type === "range";
    /** @type {any} */
    let to = null;
    if (["low", "mid", "high"].includes(name)) to = { ...work, [name]: Number(el.value) };
    else if (["even", "echo", "room"].includes(name)) to = { ...work, [name]: Number(el.value) / 100 };
    else if (name === "gain" && work.under) to = { ...work, under: { ...work.under, gain: Number(el.value) } };
    else if (name === "clean" || name === "hum") to = { ...work, [name]: Number(el.value) };
    else if (name === "loud") to = { ...work, loud: el.value };
    if (!to) return;
    // one Undo takes back a whole move of a slider
    const again = range && this.#sliding === name;
    this.#sliding = range ? name : "";
    this.change(to, { again });
  }
  #sliding = "";

  /** @param {typeof STEPS[number]} step */
  go(step) {
    this.step = step;
    this.#sliding = "";
    this.show();
  }

  /** The whole work, as a new recording. */
  async save() {
    const { work, o } = this;
    if (!work || this.#busy) return;
    this.stop();
    const title = this.el.title.value.trim() || t("work.title.new", { name: this.name });
    const names = new Set(o.recorder.list.map((/** @type {any} */ x) => x.name));
    const plain = fileName(title) || "sound";
    let name = plain;
    for (let n = 2; names.has(name); n++) name = `${plain} ${n}`;
    try {
      const wasm = await this.#engine();
      if (wasm) this.#worker?.postMessage({ module: wasm });
      const said = await this.#ask("render", { work: workOf(work), to: `${name}.wav`, tags: { title, software: "Patchdeck" } }, [], (p) => this.#says(t("work.makes", { share: Math.round(p * 100) })));
      this.#busy = "";
      if (said.blob) {
        this.#saved = { name, file: async () => said.blob };
        download(`${name}.wav`, said.blob); // no storage of our own here: it goes to the person at once
      } else {
        await o.recorder.adopt(name, said, { credits: [...new Set(this.#from.flatMap((x) => x.credits ?? []))], phones: this.#from.some((x) => x.phones) });
        this.#saved = { name, file: async () => (await o.recorder.files(name))[0] };
      }
      this.show();
      const held = said.notes.find((/** @type {any} */ n) => n.code === "held" && n.db > 6);
      this.#says(said.notes.some((/** @type {any} */ n) => n.code === "silence") ? t("work.silent") : held ? t("work.saved.held", { name }) : t("work.saved", { name }));
      announce(t("work.saved", { name }));
    } catch (err) {
      this.#fails(err);
    }
  }

  /** The engine's module, for echo and room: it is there once the desk's sound was started. */
  async #engine() {
    const { work } = this;
    return work && (work.echo || work.room) ? (await this.o.start()).wasm.module : null;
  }

  // --- hearing -----------------------------------------------------------------------------------------------------------------------------

  async play() {
    const { work } = this;
    if (!work || this.#busy) return;
    const turn = ++this.#turn;
    this.playing = true;
    this.#signs();
    try {
      const sound = await this.o.start(); // inside the press
      this.#ctx = sound.ctx;
      this.#worker?.postMessage({ module: sound.wasm.module });
      if (this.marked) this.at = this.marked.from;
      if (this.at > lengthOf(work, true) - 0.1) this.at = 0;
      if (turn === this.#turn) await this.#pump(turn, this.at);
    } catch (err) {
      if (turn === this.#turn) {
        this.stop();
        this.#fails(err);
      }
    }
  }

  /** What sounds goes on until the changed sound is there. */
  #again() {
    clearTimeout(this.#later);
    this.#later = window.setTimeout(() => {
      if (!this.playing) return;
      const turn = ++this.#turn;
      this.#pump(turn, this.place + 0.35).catch((err) => {
        if (turn !== this.#turn) return;
        this.stop();
        this.#fails(err);
      });
    }, 150);
  }

  /** Makes stretch after stretch and puts each behind the one before. @param {number} turn @param {number} from */
  async #pump(turn, from) {
    const ctx = /** @type {AudioContext} */ (this.#ctx);
    const work = /** @type {import("./workshop-edit.js").InHand} */ (this.work);
    const [now, bare] = [workOf(work), workOf(work, { bare: true })];
    const end = this.marked ? this.marked.to : lengthOf(work, true);
    const old = this.#on;
    let next = from;
    /** @type {Sounding | null} */
    let on = null;
    for (let long = AHEAD.first; next < end - 0.02; long = AHEAD.then) {
      const to = Math.min(end, next + long);
      const { rate, after, before } = await this.#ask("stretch", { work: now, bare, only: [next, to] });
      if (turn !== this.#turn) return;
      if (!on) {
        const master = new GainNode(ctx, { gain: this.o.beside("workshop", 1) });
        master.connect(ctx.destination);
        const gains = [0, 1].map(() => new GainNode(ctx, { gain: 0 }));
        for (const g of gains) g.connect(master);
        // it goes on where the old one is by then, or begins
        const zero = old ? old.zero : ctx.currentTime + 0.04 - next;
        on = { zero, gains, nodes: [], master };
        if (old) this.#end(old, Math.max(ctx.currentTime, zero + next));
        this.#on = on;
        this.#mix(0);
        if (!old) this.#follow();
      }
      for (const [k, channels] of [before, after].entries()) {
        const buffer = ctx.createBuffer(channels.length, channels[0].length, rate);
        channels.forEach((/** @type {any} */ x, /** @type {number} */ c) => buffer.copyToChannel(x, c));
        const node = new AudioBufferSourceNode(ctx, { buffer });
        node.connect(on.gains[k]);
        const late = Math.max(0, ctx.currentTime + 0.005 - on.zero - next);
        if (late < to - next) node.start(on.zero + next + late, late);
        on.nodes.push(node);
      }
      next = to;
      while (turn === this.#turn && ctx.currentTime - on.zero < next - AHEAD.left && next < end - 0.02) await new Promise((r) => setTimeout(r, 200));
      if (turn !== this.#turn) return;
    }
    while (turn === this.#turn && on && ctx.currentTime - on.zero < next + 0.05) await new Promise((r) => setTimeout(r, 60));
    if (turn === this.#turn) {
      this.stop();
      this.at = this.marked ? this.marked.from : next > lengthOf(work, true) - 0.1 ? 0 : next;
      this.draw();
    }
  }

  /** @param {Sounding} on @param {number} [at] */
  #end(on, at = 0) {
    for (const node of on.nodes) {
      try {
        node.stop(at);
      } catch {
        // it never began
      }
    }
    const { master } = on;
    setTimeout(() => master.disconnect(), 1000 * Math.max(0, at - this.#ctx.currentTime) + 100);
  }

  stop() {
    clearTimeout(this.#later);
    this.#turn += 1;
    if (this.#on) {
      this.at = Math.max(0, Math.min(this.place, this.work ? lengthOf(this.work, true) : 0));
      this.#end(this.#on);
      this.#on = null;
      this.o.beside("workshop", 0, false);
    }
    if (!this.playing) return;
    this.playing = false;
    this.#signs();
    this.draw();
  }

  /** Where it sounds now (s). */
  get place() {
    return this.#on ? this.#ctx.currentTime - (this.#ctx.outputLatency || this.#ctx.baseLatency || 0) - this.#on.zero : this.at;
  }

  /** As it was, or as it is now. @param {number} [soon] */
  #mix(soon = 0.012) {
    if (!this.#on) return;
    const after = this.el.heard.value !== "before";
    this.#on.gains.forEach((g, k) => {
      const to = (k === 1) === after ? 1 : 0;
      if (soon) g.gain.setTargetAtTime(to, this.#ctx.currentTime, soon / 3);
      else g.gain.value = to;
    });
  }

  #follow() {
    if (!this.#on) return;
    this.#line();
    requestAnimationFrame(() => this.#follow());
  }

  // --- by hand on the picture ---------------------------------------------------------------------------------------------------------------

  #hands() {
    const { wave } = this.el;
    /** @type {{ x: number, at: number, went: boolean, id: number } | null} */
    let down = null;
    const at = (/** @type {PointerEvent} */ e) => {
      const r = wave.getBoundingClientRect();
      const { from, to } = this.sight;
      return Math.max(0, Math.min(lengthOf(/** @type {any} */ (this.work), true), from + ((e.clientX - r.left) / r.width) * (to - from)));
    };
    wave.addEventListener("pointerdown", (/** @type {PointerEvent} */ e) => {
      if (!this.work || e.button || down) return;
      down = { x: e.clientX, at: at(e), went: false, id: e.pointerId };
      wave.setPointerCapture(e.pointerId);
    });
    wave.addEventListener("pointermove", (/** @type {PointerEvent} */ e) => {
      if (!down || e.pointerId !== down.id || !this.work) return;
      if (Math.abs(e.clientX - down.x) > TAP) down.went = true;
      if (!down.went) return;
      const long = lengthOf(this.work);
      const [a, b] = [down.at, at(e)].sort((x, y) => x - y).map((v) => Math.min(long, v));
      this.marked = b - a > 0.02 ? { from: a, to: b } : null;
      this.#marks();
    });
    const up = (/** @type {PointerEvent} */ e) => {
      if (!down || e.pointerId !== down.id) return;
      const { went } = down;
      const place = down.at;
      down = null;
      if (went) {
        if (this.playing) this.stop();
        if (this.marked) this.at = this.marked.from;
        if (this.marked && this.step !== "cut") this.step = "cut"; // what can be done with a piece
        return this.show();
      }
      this.marked = null;
      this.goTo(place);
    };
    wave.addEventListener("pointerup", up);
    wave.addEventListener("pointercancel", () => (down = null));
    wave.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
      const by = /** @type {Record<string, number>} */ ({ ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 })[e.key];
      if (!this.work || (by === undefined && e.key !== "Home" && e.key !== "End" && e.key !== " ")) return;
      e.preventDefault();
      if (e.key === " ") return this.act("play");
      const { from, to } = this.sight;
      this.goTo(e.key === "Home" ? 0 : e.key === "End" ? lengthOf(this.work, true) : Math.max(0, Math.min(lengthOf(this.work, true), (this.playing ? this.place : this.at) + (by * (to - from)) / 100)));
    });
  }

  /** Puts the line at a place; what plays goes on from there. @param {number} at */
  goTo(at) {
    const on = this.playing;
    this.stop();
    this.at = at;
    this.show();
    if (on) this.play();
  }

  /** What the picture shows, from where to where (s). */
  get sight() {
    const long = this.work ? lengthOf(this.work, true) : 1;
    const wide = long / NEAR[this.#near];
    const at = this.#on ? this.place : this.at;
    // pages of it, so that it stands still under a hand
    const from = this.#near ? Math.max(0, Math.min(long - wide, Math.floor((at / wide) * 2) * (wide / 2) - wide / 4)) : 0;
    return { from, to: from + wide };
  }

  // --- what is seen ---------------------------------------------------------------------------------------------------------------------------

  /** @param {string} text */
  #says(text) {
    this.el.say.textContent = text;
    const first = this.el.pick.querySelector(".pd-say");
    if (!this.work) first.textContent = text || t("work.what");
  }
  /** @param {any} err */
  #fails(err) {
    this.#busy = "";
    const why = isFull(err) ? t("work.not.room") : NOT[err?.code];
    this.#says(why ?? t("work.failed", { why: whyOf(err) }));
  }

  show() {
    const { work, el, seen } = this;
    el.pick.hidden = !!work;
    el.wave.hidden = el.foot.hidden = el.another.hidden = el.say.hidden = !work;
    if (!work) {
      const list = this.o.list();
      el.list.innerHTML = list.map(({ kind, name }, i) => `<button type="button" class="pd-key" data-from="${i}">${esc(name)}<small>${esc(t(kind === "take" ? "work.kind.take" : "work.kind.deck"))}</small></button>`).join("");
      el.pick.querySelector(".pd-say").textContent = t("work.what");
      return;
    }
    el.step.value = this.step;
    for (const page of el.foot.querySelectorAll(".wk-page")) page.hidden = page.dataset.step !== this.step;
    const can = (/** @type {string} */ act, /** @type {boolean} */ is) => (el.foot.querySelector(`[data-work="${act}"]`).disabled = !is);
    const marked = !!this.marked;
    can("out", marked);
    can("keep", marked);
    can("undo", this.#was.length > 0);
    can("back", this.step !== STEPS[0]);
    can("next", this.step !== STEPS.at(-1));
    can("without", !!(work.after.length || work.under));
    const help = helped(work, seen);
    can("help", JSON.stringify(help) !== JSON.stringify(work));
    const key = (/** @type {string} */ act) => el.foot.querySelector(`[data-work="${act}"]`);
    key("help").hidden = !seen.advice.some((/** @type {string} */ a) => ["hum", "noise", "uneven", "quiet", "over"].includes(a));
    key("fade").setAttribute("aria-pressed", String(!!work.fade));
    key("near").textContent = t(this.#near === NEAR.length - 1 ? "work.near.whole" : "work.near");
    key("download").hidden = !this.#saved;
    key("song").hidden = !this.#saved || !this.o.keep;
    key("save").hidden = !!this.#saved;
    const shown = { low: work.low, mid: work.mid, high: work.high, even: work.even * 100, echo: work.echo * 100, room: work.room * 100, gain: work.under?.gain ?? 0 };
    for (const [name, v] of Object.entries(shown)) {
      const input = el.foot.querySelector(`[name="${name}"]`);
      if (Number(input.value) !== v) input.value = String(v);
      const db = ["low", "mid", "high", "gain"].includes(name);
      input.nextElementSibling.textContent = db ? say.db(v, 0) : say.share(v / 100);
    }
    // with music under it there is its level instead of the choice of another sound
    el.foot.querySelector("[data-under]").hidden = !work.under;
    for (const what of [el.other.parentElement, key("after"), key("under")]) what.hidden = !!work.under;
    for (const name of /** @type {const} */ (["clean", "hum", "loud"])) {
      const c = el.foot.querySelector(`[name="${name}"]`);
      if (c.value !== String(work[name])) c.value = String(work[name]);
    }
    if (this.step === "add") {
      const was = el.other.value;
      el.other.innerHTML = `<option value="file">${html("work.file")}</option>${this.o.list().map(({ name }, i) => `<option value="${i}">${esc(name)}</option>`).join("")}`;
      if (was) el.other.value = was;
    }
    this.#says(this.#words());
    this.#signs();
    this.draw();
  }

  /** What is to be said on this step. */
  #words() {
    const { seen, work, step, marked } = this;
    if (step === "look") {
      const found = seen.advice.map((/** @type {string} */ a) => FOUND[a]);
      return found.length ? t("work.found", { list: found.slice(1).reduce((/** @type {string} */ a, /** @type {string} */ b) => t("work.found.more", { a, b }), found[0]) }) : t("work.found.none");
    }
    if (step === "cut") return marked ? t("work.marked", { from: clock(marked.from), to: clock(marked.to) }) : t("work.cut.how");
    if (step === "clean") return t("work.clean.how");
    if (step === "tone") return t("work.tone.how");
    if (step === "even") return t("work.even.how");
    if (step === "room") return t("work.room.how");
    if (step === "add") {
      const names = [...(work?.after ?? []).map((o) => t("work.after.is", { name: o.name })), ...(work?.under ? [t("work.under.is", { name: work.under.name })] : [])];
      return names.length ? names.join(" ") : t("work.add.how");
    }
    return this.#saved ? t("work.saved", { name: this.#saved.name }) : t("work.save.how");
  }

  #signs() {
    this.el.play.innerHTML = icon(this.playing ? "pause" : "play");
    this.el.play.parentElement.setAttribute("aria-label", t(this.playing ? "notes.play.stop" : "work.play"));
  }

  draw() {
    const { work, seen, el } = this;
    if (!work || !el.wave.clientWidth) return;
    const columns = Math.max(40, Math.floor(el.wave.clientWidth / COLUMN));
    const { from, to } = this.sight;
    const own = lengthOf(work);
    const shape = shapeOf(work, seen.shape, columns, from, to);
    const top = Math.max(0.05, seen.peak);
    const bar = (/** @type {number} */ i, /** @type {number} */ v, /** @type {string} */ cls) => { const h = Math.max(1.5, (v / top) * 94); return `<rect class="${cls}" x="${i + 0.2}" y="${50 - h / 2}" width="0.6" height="${h}"/>`; };
    const behind = (/** @type {number} */ i) => from + ((i + 0.5) * (to - from)) / columns >= own;
    el.pic.innerHTML = `<svg viewBox="0 0 ${columns} 100" preserveAspectRatio="none" aria-hidden="true">${shape.map((v, i) => (behind(i) ? bar(i, top * 0.35, "wk-other") : bar(i, v, "wk-bar"))).join("")}${work.under ? `<rect class="wk-under" x="0" y="93" width="${columns}" height="5"/>` : ""}</svg><i class="wk-mark" hidden></i><i class="wk-line"></i>`;
    el.wave.setAttribute("aria-valuemax", String(Math.round(lengthOf(work, true))));
    this.#marks();
    this.#line(true);
  }

  #marks() {
    const { from, to } = this.sight;
    const mark = /** @type {HTMLElement} */ (this.el.wave.querySelector(".wk-mark"));
    if (!mark) return;
    mark.hidden = !this.marked;
    if (!this.marked) return;
    const [a, b] = [this.marked.from, this.marked.to].map((v) => Math.max(0, Math.min(1, (v - from) / (to - from))));
    Object.assign(mark.style, { left: `${a * 100}%`, width: `${(b - a) * 100}%` });
    if (this.step === "cut") this.#says(t("work.marked", { from: clock(this.marked.from), to: clock(this.marked.to) }));
  }

  /** @param {boolean} [still] */
  #line(still = false) {
    const at = this.#on ? Math.max(0, this.place) : this.at;
    const { from, to } = this.sight;
    const line = /** @type {HTMLElement} */ (this.el.wave.querySelector(".wk-line"));
    if (!line) return;
    if (!still && this.#near && from !== this.#sight) return this.draw();
    this.#sight = from;
    line.style.left = `${Math.max(0, Math.min(1, (at - from) / (to - from))) * 100}%`;
    const text = `${clock(at)} / ${clock(lengthOf(/** @type {any} */ (this.work), true))}`;
    if (this.el.time.textContent !== text) {
      this.el.time.textContent = text;
      this.el.wave.setAttribute("aria-valuenow", String(Math.round(at)));
      this.el.wave.setAttribute("aria-valuetext", clock(at));
    }
  }
  /** Where the picture that is drawn begins (s). */
  #sight = 0;
}

const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${(Math.floor(s * 10) % 600 / 10).toFixed(1).padStart(4, "0")}`;
/** @type {Record<typeof STEPS[number], () => string>} */
const STEP_NAMES = { look: () => t("work.step.look"), cut: () => t("work.step.cut"), clean: () => t("work.step.clean"), tone: () => t("work.step.tone"), even: () => t("work.step.even"), room: () => t("work.step.room"), add: () => t("work.step.add"), save: () => t("work.step.save") };
