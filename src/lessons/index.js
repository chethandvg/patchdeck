// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lessons on the page (docs/playing.md, "Lessons"): the list of them in a dialog, and the panel of the one being learned. Each is
// learned on a practice desk: this same app in a frame of its own (?practice, practice.js) that keeps nothing, with its own
// sound and two tracks made here (music.js). So the person's own desk, tracks and settings are not put away and brought back:
// they are never touched, and stand there again, with their music paused where it was, once the lesson stops.
// - The frame and the panel share the window and never overlap: the panel stands beside the frame where that leaves a desk its
//   room, else under it (beside.js). The practice desk lays itself out for its frame as the app does for any window, and the
//   control a step speaks of is brought into its middle: so the panel cannot lie over it, in any form of the desk.
// - The panel keeps one height through a lesson (each text stands over a room of all of them), so the desk under a hand never
//   moves from step to step.
// - A step is done when its check says so (walk.js, looked at every LOOK_MS); the panel then says Done, and Skip becomes Next.
//   Nothing goes on by itself. Show me moves the control (hand.js). Escape on the practice desk leads back to the panel.
// - How far a person came is kept on the device, by lesson. No score, no count of days, no clock.
// - A lesson about events has its other device in the practice desk's own page (stand-in.js); to be a guest, that page is opened
//   with an invite, as a guest's.

import { announce, clock, named, viewOf } from "@chethandvg/design-system";
import { compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { calmly } from "../calm.js";
import { overLimit } from "../free.js";
import { moduleWords } from "../names.js";
import { setupOf } from "../setups.js";
import { blocksNeeded } from "../sound.js";
import { beside } from "./beside.js";
import { bring, find, focusOn, makeNow, outline, show } from "./hand.js";
import { practiceFiles, trackNames } from "./music.js";
import { NOWHERE, practiceGuest, practiceHost } from "./stand-in.js";
import { LESSONS, NEEDS, deskOf } from "./table.js";
import { list } from "../text.js";
import { att, esc, html, joined, t } from "./text.js";
import { Walk } from "./walk.js";
import "./lessons.css";

/**
 * @typedef {object} Deps What the page gives (main.js).
 * @property {import("../rig.js").Rig} rig The person's own desk.
 * @property {any} recorder
 * @property {any} inputs
 * @property {import("../store.js").Store} store
 * @property {Record<string, number>} limits The engine's limits on this device.
 * @property {boolean} sound This page can play (not the demo desk, not a browser without sound).
 * @property {() => number} level The level of the desk in use.
 * @property {() => void} clear What stands over the desk (the colour editor) goes.
 * @property {(text: string) => void} tell The page's status line.
 * @property {{ state: string }} event The page's event (event/event.js): while one runs its guests play this desk, and its keys stand on it.
 * @typedef {import("./table.js").Lesson} Lesson
 */

/** Where the store keeps how far a person came: { [a lesson's id]: how many of its steps were done }. */
export const PROGRESS_KEY = "lessons";
/** How often the step is looked at, in ms. */
const LOOK_MS = 100;
/** What the practice host hands the person in the lesson of a guest. */
const PLAYED = Object.freeze(["pads"]);
/** For how many looks a control stays in sight before it is left alone. */
const SEEK_LOOKS = 10;
/** For how many looks a step's control may be missing before the panel says what to do: longer than a practice guest takes to the door. */
const AWAY_LOOKS = 40;
/** The least the practice desk's Level and Phones begin at: a person who has theirs all the way down would hear nothing of a lesson. */
const LEAST_LEVEL = 0.1;
/** How long the practice desk may take to open, and a track to be read and analysed, in ms. */
const OPEN_MS = 30000;
/** Resolves once `ok` holds; rejects after `ms`, or as the lesson stops. @param {() => unknown} ok @param {AbortSignal} signal @param {number} [ms] */
const until = (ok, signal, ms = OPEN_MS) => new Promise((resolve, reject) => {
  const end = performance.now() + ms;
  const timer = setInterval(() => {
    const out = signal.aborted ? signal.reason : performance.now() > end ? new Error("a wait of a lesson ran out") : null;
    if (!out && !ok()) return;
    clearInterval(timer);
    if (out) reject(out);
    else resolve(undefined);
  }, 50);
});

/** The person's music pauses, with the engine's own fades: every deck, the drum machine, a loop; held notes and live inputs end, and so does a pad's take with the microphone (what it has waits on the pads). Whether any played, and the inputs that were open, by name. @param {Deps} deps */
function quiet({ rig, inputs }) {
  let paused = false;
  const closed = [...rig.modules.values()].filter((m) => /** @type {any} */ (m).live?.state === "open").map((m) => moduleWords(m.id));
  inputs.closeAll();
  void (/** @type {any} */ (rig).own?.stop());
  for (const m of /** @type {any[]} */ ([...rig.modules.values()])) {
    m.silence?.();
    if (m.deck?.playing) m.play(false);
    else if (m.type === "drums" && m.controls.play) rig.set(m.id, "play", false);
    else if (m.type === "looper" && m.controls.playing && m.layers.length) rig.set(m.id, "playing", false);
    else continue;
    paused = true;
  }
  return { paused, closed };
}

/** @type {Promise<File[]> | null} the practice tracks, kept while lessons follow each other */
let music = null;
const tracksMade = () => (music ??= compileEngine().then(({ module }) => practiceFiles(new WebAssembly.Instance(module, {}).exports)).catch((err) => {
  music = null; // the next lesson tries again
  throw err;
}));

export class Lessons {
  /** @type {Lesson | null} the lesson being learned */
  lesson = null;
  /** @type {Walk | null} */
  walk = null;
  /** @type {any} the practice desk's window */
  page = null;

  /** @type {Record<string, number>} */
  #progress = {};
  /** @type {HTMLElement | null} the key that opened the lessons: it has the focus again at the end */
  #from = null;
  /** @type {any} the parts of the panel, while a lesson runs */
  #parts = null;
  /** @type {AbortController | null} ends everything the lesson waits for */
  #run = null;
  /** Starts the practice desk's sound, and says so where that failed (#sound). @type {() => unknown} */
  #starts = () => {};
  /** @type {AbortController | null} calls the hand at work back (#work) */
  #hand = null;
  /** @type {Promise<unknown>} */
  #moves = Promise.resolve();
  /** What the lesson ended on the person's own desk: its music, and the live inputs that were open. */
  #ended = { paused: false, closed: /** @type {string[]} */ ([]) };
  #timer = 0;
  /** The looks for which the control is still kept in sight (#keepInSight), and where it stood at the last. */
  #seek = 0;
  #top = 0;
  /** For how many looks the step's control has not been on the desk (0: it is): one that comes later (a guest at the door) is brought into sight then, and one that stays away is said. */
  #away = 0;
  #scroll = 0;

  /** @param {Deps} deps */
  constructor(deps) {
    this.deps = deps;
    this.dialog = document.createElement("dialog");
    this.dialog.className = "pd-sh-dialog pd-ls-list";
    this.dialog.setAttribute("aria-labelledby", "pd-ls-title");
    this.dialog.addEventListener("click", (e) => {
      const key = /** @type {HTMLElement} */ (e.target).closest("button");
      if (!key) return;
      if (key.name === "close") return this.dialog.close();
      const lesson = LESSONS.find((l) => l.id === key.dataset.lesson);
      if (lesson && !this.lesson && key.getAttribute("aria-disabled") !== "true") this.start(lesson); // of a double click the first press counts
    });
    this.dialog.addEventListener("close", () => !this.lesson && this.#from?.focus());
    document.body.append(this.dialog);
  }

  // --- the list ------------------------------------------------------------------------------------

  /** Opens the list of lessons, or with `id` that lesson at once, where one can start. @param {HTMLElement} from @param {string} [id] */
  async open(from, id = "") {
    if (this.lesson) return;
    this.#from = from;
    this.#progress = (await this.deps.store.get("settings", PROGRESS_KEY)) ?? {};
    const lesson = LESSONS.find((l) => l.id === id);
    if (lesson && !this.#why() && this.#fits(lesson)) return void this.start(lesson);
    this.#list();
    this.dialog.showModal();
  }

  /** Why no lesson can start now, in words; "" when one can. */
  #why() {
    if (!this.deps.sound) return t("lessons.nosound");
    if (this.deps.event.state !== "off") return t("lessons.event");
    return this.deps.recorder.take ? t("lessons.recording") : "";
  }

  #list() {
    const why = this.#why();
    const level = this.deps.level();
    const row = (/** @type {Lesson} */ l) => {
      const n = l.steps.length;
      const far = this.#progress[l.id] ?? 0;
      const small = !this.#fits(l);
      const said = small ? html("lessons.small") : far >= n ? html("lessons.done") : far ? html("lessons.far", { number: far, of: n }) : html("lessons.steps", { n });
      return `<li><button type="button" class="pd-key" data-lesson="${l.id}"${why || small ? ' aria-disabled="true"' : ""}><span>${html(l.name)}</span> <small>${said}</small></button></li>`;
    };
    const paths = [1, 2, 3, 4, 5, 6, 7, 0].map((path) => {
      const name = setupOf(path).name;
      return `<details${path === level ? " open" : ""}><summary>${path ? html("level.option", { number: path, name }) : html("lessons.free")}</summary><ul>${LESSONS.filter((l) => l.path === path).map(row).join("")}</ul></details>`;
    });
    this.dialog.innerHTML = `<h2 class="pd-sh-title" id="pd-ls-title">${html("lessons.title")}</h2><p>${html("lessons.about")}</p>${why ? `<p>${esc(why)}</p>` : ""}${paths.join("")}
  <div class="pd-sh-keys"><button type="button" class="pd-key" name="close">${html("lessons.close")}</button></div>`;
  }

  /** Whether this device holds the lesson's desk. @param {Lesson} lesson */
  #fits(lesson) {
    return !overLimit(blocksNeeded(deskOf(lesson)), this.deps.limits);
  }

  // --- one lesson ----------------------------------------------------------------------------------

  /** Starts a lesson: the person's desk goes out of sight, its music paused, and the practice desk opens beside the panel. @param {Lesson} lesson */
  async start(lesson) {
    const first = !this.#parts;
    if (first && this.#why()) return this.#list(); // an event or a take has begun since the list was drawn: it says so now
    this.dialog.close();
    this.lesson = lesson;
    const run = (this.#run = new AbortController());
    if (first) {
      this.#ended = quiet(this.deps);
      this.deps.rig.away = true;
      this.#scroll = scroller().scrollTop;
    }
    const app = /** @type {HTMLElement} */ (document.getElementById("app"));
    await calmly(document.body, () => {
      this.deps.clear();
      this.#parts?.root.remove();
      app.toggleAttribute("data-away", true);
      this.#panel(lesson);
      this.#parts.title.focus();
    });
    try {
      await this.#openDesk(lesson, run.signal);
    } catch (err) {
      if (run.signal.aborted) return;
      console.warn("Patchdeck: the practice desk did not open:", err);
      this.#say(t("lessons.notopen"));
    }
  }

  /** The panel and the frame of the practice desk. @param {Lesson} lesson */
  #panel(lesson) {
    const root = document.createElement("section");
    root.className = "pd-lesson";
    root.setAttribute("aria-label", t("lessons.lesson", { name: t(lesson.name) }));
    const address = new URL("./", location.href);
    for (const [name, value] of new URLSearchParams(location.search)) if (name === "lang" || name === "text") address.searchParams.set(name, value);
    address.searchParams.set("practice", "");
    address.searchParams.set("level", "1"); // the lesson's own desk follows (#openDesk)
    if (lesson.with === "host") address.hash = NOWHERE;
    const names = trackNames();
    const room = (/** @type {string[]} */ texts) => texts.map((text) => `<span class="pd-room" aria-hidden="true">${text}</span>`).join("");
    const values = { one: names[0], two: names[1] };
    root.innerHTML = `<iframe class="pd-ls-desk" inert ${att("title", "lessons.desk")} allow="autoplay; microphone; midi; fullscreen; clipboard-write; camera"></iframe>
<div class="pd-ls-panel dj-shell"><div class="pd-ls-in">
  <div class="pd-ls-head"><h2 name="title" tabindex="-1">${html(lesson.name)}</h2><p name="at"></p></div>
  <p class="pd-ls-say"><span name="say"></span>${room(lesson.steps.map((s) => html(s.say, values)))}</p>
  <div class="pd-ls-now"><p class="pd-ls-where"><button type="button" class="pd-key" name="where" ${att("aria-description", "lessons.where.how")} hidden><span></span></button></p>
  <p class="pd-ls-note"><span name="note"></span>${room([...lesson.steps.flatMap((s) => (s.needs ? [html(NEEDS[s.needs])] : [])), html("lessons.done"), html("lessons.away")])}</p></div>
  <div class="pd-ls-keys"><button type="button" class="pd-key" name="show">${html("lessons.show")}</button><button type="button" class="pd-key" name="next">${html("lessons.skip")}</button><button type="button" class="pd-key" name="back">${html("lessons.back")}</button><button type="button" class="pd-key" name="stop">${html("lessons.stop")}</button></div>
</div></div>`;
    root.addEventListener("click", (e) => {
      const key = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[name]"));
      if (key && key.getAttribute("aria-disabled") !== "true") this.#press(key.name);
    });
    const frame = /** @type {HTMLIFrameElement} */ (root.querySelector("iframe"));
    this.#parts = { ...named(root), root, frame, values };
    this.#lay();
    addEventListener("resize", this.#lay);
    this.#keys();
    this.#say(t("lessons.opening"), t("lessons.opening"));
    frame.src = address.href;
    /** @type {HTMLElement} */ (document.getElementById("app")).after(root);
  }

  /** Beside the desk or under it, for the window as it is; the control is kept in sight as the practice desk lays itself out for its new frame. */
  #lay = () => {
    this.#parts?.root.toggleAttribute("data-beside", beside(viewOf()));
    this.#seek = SEEK_LOOKS;
  };

  /** Brings the step's control into the middle of what is seen of the desk, and keeps it there for a moment (#keepInSight). @param {import("./hand.js").Found} found */
  #bring(found) {
    bring(found, clock.reduced);
    this.#seek = SEEK_LOOKS;
  }

  /**
   * For a moment after the control was brought into sight or the window changed, until it has stood in sight for SEEK_LOOKS
   * looks: a desk that lays itself out again meanwhile ends a glide elsewhere (320 px, Chromium: the control stood 314 px
   * over the frame, measured). A hand that works or scrolls the desk ends it at once.
   * @param {import("./hand.js").Found | null} found
   */
  #keepInSight(found) {
    if (!this.#seek || !found) return;
    const { top, bottom } = found.box.getBoundingClientRect();
    const glides = Math.abs(top - this.#top) >= 1;
    this.#top = top;
    if (glides) return;
    this.#seek -= 1;
    if (top < 0 || bottom > this.page.innerHeight) bring(found, true);
  }

  /** The practice desk opens, takes the lesson's desk and tracks, and the walk begins. @param {Lesson} lesson @param {AbortSignal} signal */
  async #openDesk(lesson, signal) {
    const { frame } = this.#parts;
    const made = tracksMade();
    made.catch(() => {});
    await until(() => frame.contentWindow?.patchdeck?.ready, signal);
    const page = (this.page = frame.contentWindow);
    const p = page.patchdeck;
    // of the practice page's header only what the lesson works on shows (app.css)
    page.document.getElementById("app").dataset.practice = lesson.steps.map((s) => ("on" in s.at ? s.at.on : "")).join(" ").trim();
    p.useSetup(deskOf(lesson), typeof lesson.desk === "number" ? lesson.desk : 0);
    this.#softly(p.rig);
    page.document.addEventListener("keydown", this.#escape);
    for (const type of ["wheel", "touchmove", "pointerdown", "keydown"]) page.addEventListener(type, () => (this.#seek = 0), { capture: true, passive: true });

    await p.tracks.add(await made);
    if (signal.aborted) return;
    // the other device first: from the first press on, an event here finds it and asks no server
    if (lesson.with === "host") await practiceHost(p, signal, PLAYED);
    else if (lesson.with) await practiceGuest(p, signal, { inside: lesson.with === "inside", doc: page.document });
    signal.throwIfAborted();
    frame.inert = false;
    frame.toggleAttribute("data-ready", true); // it comes into sight by its cross-fade
    await this.#sound(p, signal);
    await this.#load(p, lesson, signal);
    if (lesson.with === "inside") await until(() => p.event.counts.inside > 0, signal);
    this.walk = new Walk(lesson, p);
    this.walk.addEventListener("step", () => this.#step());
    this.walk.addEventListener("done", () => this.#done());
    this.#timer = /** @type {any} */ (setInterval(() => this.#look(), LOOK_MS));
    this.#step();
  }

  /** The practice desk is no louder than the person set their own: its Level and Phones begin at theirs where those are lower. @param {import("../rig.js").Rig} rig */
  #softly(rig) {
    const [own, here] = [this.deps.rig, rig].map((r) => r.get("master")?.controls ?? {});
    for (const name of ["level", "phones"]) if (own[name] < here[name]) rig.set("master", name, Math.max(LEAST_LEVEL, own[name]));
  }

  /** The practice desk's sound: on at once where the browser lets this page play already, else its Start sound key is the first thing to press. @param {any} p @param {AbortSignal} signal */
  async #sound(p, signal) {
    const { ctx } = p.rig.inputs;
    await until(() => ctx.state === "running", signal, 400).catch(() => {});
    signal.throwIfAborted();
    /** Start sound is the key to press, by a hand there or by Show me; `words` say why. @param {string} words */
    const press = (words) => {
      if (signal.aborted || p.sound) return;
      const start = find(this.page, { on: "start" });
      outline(this.page, start);
      if (start) bring(start, clock.reduced);
      this.#say(words, words);
      this.#parts.show.setAttribute("aria-disabled", "false");
    };
    this.#starts = () => p.startSound().catch(() => press(t("lessons.sound.failed")));
    if (ctx.state === "running") this.#starts();
    else press(t("lessons.sound"));
    await until(() => p.sound, signal, Infinity);
    outline(this.page, null);
    this.#say(t("lessons.opening"));
  }

  /** The practice tracks onto the lesson's decks, as the Library's Load does it; the decks that play at the start play. @param {any} p @param {Lesson} lesson @param {AbortSignal} signal */
  async #load(p, { tracks = {}, plays = [], soon }, signal) {
    const ids = [...p.tracks.list.keys()];
    const decks = Object.entries(tracks);
    for (const [deck, n] of decks) p.list.dispatchEvent(new CustomEvent("pd-load", { detail: { id: ids[n], deck } }));
    // the analysis brings the beat grid; where this device cannot analyse, a track plays without one. A lesson that asks for no beat does not wait for it
    await until(() => decks.every(([deck]) => { const { track } = p.rig.get(deck).deck; return track.loaded && (soon || !track.analysing); }), signal);
    for (const deck of plays) p.rig.get(deck).play(true);
  }

  /** A few times a second: the outline follows a module that was built again, and the step is looked at. */
  #look() {
    const { walk, page } = this;
    if (!walk || !page?.patchdeck) return;
    if (!this.#hand) {
      const found = this.#mark();
      const was = this.#away;
      this.#away = found ? 0 : was + 1;
      if (found && was && !walk.done) this.#bring(found);
      if (this.#away === AWAY_LOOKS || (found && was >= AWAY_LOOKS)) this.#keys();
      this.#keepInSight(found);
    }
    walk.look();
  }

  /** The step's control is outlined and named; the panel's key leads to it. */
  #mark() {
    const { walk, page } = this;
    const { where } = this.#parts;
    const found = walk?.step ? find(page, walk.step.at) : null;
    outline(page, found);
    where.hidden = !found;
    if (found && where.textContent !== found.words) where.firstElementChild.textContent = found.words;
    return found;
  }

  /** Another step: its words, its control outlined and brought into sight. */
  #step() {
    this.#hand?.abort();
    const { walk } = this;
    if (!walk) return;
    const { step, lesson, at } = walk;
    this.#parts.at.textContent = step ? t("lessons.step", { number: at + 1, of: lesson.steps.length }) : "";
    const said = step ? t(step.say, this.#parts.values) : joined([t("lessons.end"), this.#after() && t("lessons.end.next", { name: t(/** @type {Lesson} */ (this.#after()).name) })], "kit.sentences.stopped");
    this.#say(said, said);
    const found = this.#mark();
    this.#away = found ? 0 : 1;
    if (found) this.#bring(found);
    this.#keys();
  }

  /** The step is done: said in a word, once; nothing flashes, sounds or goes on by itself. */
  #done() {
    this.#keys();
    announce(t("lessons.done"));
    this.#keep();
  }

  /** How far the person came in this lesson, kept on the device: the steps done, the most so far. */
  #keep() {
    const { walk, lesson } = this;
    if (!walk || !lesson) return;
    this.#progress[lesson.id] = Math.max(this.#progress[lesson.id] ?? 0, walk.passed.size);
    this.deps.store.put("settings", PROGRESS_KEY, { ...this.#progress });
  }

  /** The lesson after this one in its path, if this device holds it. @returns {Lesson | null} */
  #after() {
    const path = LESSONS.filter((l) => l.path === this.lesson?.path && this.#fits(l));
    return path[path.findIndex((l) => l === this.lesson) + 1] ?? null;
  }

  /** What the panel says; with `aloud`, the screen reader too. @param {string} text @param {string} [aloud] */
  #say(text, aloud) {
    this.#parts.say.textContent = text;
    if (aloud) announce(aloud);
  }

  /** The keys and the line over them, for the step as it stands. */
  #keys() {
    const p = this.#parts;
    const { walk } = this;
    const step = walk?.step;
    const able = (/** @type {HTMLElement} */ key, /** @type {boolean} */ on) => key.setAttribute("aria-disabled", String(!on));
    p.next.textContent = !walk || step ? t(walk?.done ? "lessons.next" : "lessons.skip") : t("lessons.another");
    p.note.textContent = walk?.done ? t("lessons.done") : step && this.#away >= AWAY_LOOKS ? t("lessons.away") : step?.needs ? t(NEEDS[step.needs]) : "";
    p.note.toggleAttribute("data-done", !!walk?.done);
    able(p.show, !!step?.show && !walk?.done);
    able(p.back, !!walk && walk.at > 0);
    able(p.next, !!walk && (!!step || !!this.#after()));
  }

  /** @param {string} name */
  #press(name) {
    const { walk, page } = this;
    if (name === "stop") return this.stop();
    if (name === "show" && !walk) return void this.#starts(); // the sound's own first step
    if (!walk) return;
    if (name === "next") {
      if (walk.step) return this.#skip(walk);
      const after = this.#after();
      return after && this.#close().then(() => this.start(after));
    }
    if (name === "back") return walk.go(walk.at - 1);
    if (name === "where") {
      const found = this.#mark();
      if (!found) return;
      this.#bring(found);
      return focusOn(page, found);
    }
    if (name === "show" && !this.#hand) this.#work((signal) => show(this.page, walk, { calm: clock.reduced, signal }));
  }

  /** Next, or Skip: a step passed over leaves the desk as if it had been done (walk.js, missed), for the steps after it build on that; it does not count as done. @param {Walk} walk */
  async #skip(walk) {
    const { at } = walk;
    const here = () => this.walk === walk && walk.at === at;
    if (walk.missed.length) {
      await this.#moves; // Show me, where it is at work on this step: its moves are not made twice
      if (!here()) return;
      walk.passing = !walk.done;
      await this.#work((signal) => makeNow(this.page, walk, signal));
    }
    if (here()) walk.go(at + 1);
  }

  /** The hand works on the practice desk: Show me, or the moves of a step passed over. Another step, or Stop, calls it back. @param {(signal: AbortSignal) => Promise<void>} work */
  #work(work) {
    const hand = (this.#hand = new AbortController());
    this.#moves = work(hand.signal)
      .catch((err) => hand.signal.aborted || console.warn("Patchdeck: a step's moves did not finish:", err))
      .finally(() => {
        if (this.#hand === hand) this.#hand = null;
      });
    return this.#moves;
  }

  /** Escape on the practice desk leads back to the panel, unless something there takes it (an open panel or dialog, Map). */
  #escape = (/** @type {KeyboardEvent} */ e) => {
    const { document: doc, patchdeck: p } = this.page;
    if (e.key !== "Escape" || e.defaultPrevented || doc.querySelector("dialog[open]") || /** @type {HTMLElement} */ (e.target).closest("details[open]") || p.control.mapping) return;
    /** @type {HTMLElement} */ (this.#parts.next).focus();
  };

  /** The practice desk goes: its recording ends and its takes are deleted, its inputs close, its sound ends. */
  async #close() {
    this.#hand?.abort();
    this.#hand = null;
    this.#run?.abort();
    clearInterval(this.#timer);
    this.walk?.end();
    this.walk = null;
    const p = this.page?.patchdeck;
    this.page = null;
    if (!p) return;
    p.inputs?.closeAll();
    p.event?.end();
    try {
      if (p.recorder.take) await p.recorder.stop();
      await p.recorder.stopping;
      await p.recorder.clear();
    } catch (err) {
      console.warn("Patchdeck: a practice take was not deleted:", err);
    }
    await p.sound?.ctx.close();
  }

  /** Stop: the person's own desk is there again as it was, its music paused where it stood, the focus on the key that opened the lessons. */
  async stop() {
    if (!this.lesson) return;
    this.lesson = null;
    const { root } = this.#parts;
    const closed = this.#close();
    removeEventListener("resize", this.#lay);
    await calmly(document.body, () => {
      root.inert = true;
      root.style.display = "none"; // the frame stays until its last take is deleted
      document.getElementById("app")?.removeAttribute("data-away");
      dispatchEvent(new Event("resize")); // the desk lays itself out for its window again
      scroller().scrollTop = this.#scroll;
    });
    this.#parts = null;
    this.deps.rig.away = false;
    this.#from?.focus({ preventScroll: true });
    const { paused, closed: inputs } = this.#ended;
    this.deps.tell(joined([t(paused ? "lessons.stopped.paused" : "lessons.stopped"), inputs.length > 0 && t("lessons.stopped.inputs", { n: inputs.length, names: list(inputs) })], "kit.sentences.stopped"));
    await closed;
    root.remove();
    if (!this.lesson) music = null; // made again for the next one: some thirty megabytes are not held for a visit
  }
}

/** What scrolls the page: the body where the Rotate key turned it (rotate.js), else the window. */
const scroller = () => /** @type {HTMLElement} */ (document.documentElement.hasAttribute("data-pd-turn") ? document.body : document.scrollingElement);
