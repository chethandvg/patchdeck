// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Space module: 3D sound. It shows its kind (kinds.js, "space") and sets it; the sound is the engine's.
//   <dj-space module="space">  Place a sound (a key for each sound of the desk it may place: a deck's or an outside input's strip,
//                              a player, the looper; at the device's limit the key says why it stays up), the room from above, and
//                              for the sound picked: Direction, Distance, Height, Movement, its length in beats and its size; for
//                              the whole desk: Heard on (speakers or headphones) and Turn; and one plain line on what can be heard.
// The room: the listener in the middle, front at the top, 1 m halfway out (where a sound is at its own level) and the farthest
// place at the edge (space.js). A sound has a mark at its place, which a hand drags, and a light, its own three bands (low in
// the middle, high at the rim), where the engine says it is now. While it does not move the light stands in the mark; while it
// does, the light goes round and leaves a line behind it, and the mark stays where it is easy to reach. With less motion the
// light steps from beat to beat and the line is still.
// Every way to a place: a drag of the mark, a tap on the room (the sound picked goes there), the arrow keys on a mark (Shift for
// small steps), and the sliders, which say it in numbers. Delete or a double click brings a sound back straight ahead at 1 m.

import { BANDS, BAND_NAMES, DjModule, announce, boxOf, clock, lit, pointOf as pointerAt, say, surface, tone, turned } from "@chethandvg/design-system";
import { holdsWords, placeSound, placeable } from "../free.js";
import { moduleWords } from "../names.js";
import { sayLine } from "../line.js";
import { HEADS } from "../rig.js";
import { FAR, MOVES, MOVE_BEATS, NEAR, PARTS, PLACE, degreesOf, homeOf, movedTo, pickOf, placeName, pointOf, sayDistance, sayHeard, sayHeight, sayPlace, saySide, sayTurn, shareOf } from "../space.js";
import { moreKey, moreOf } from "../sheet.js";
import { att, choices, esc, html, num, says, t } from "../text.js";
import { sayBeats } from "../units.js";
import "./space.css";

/** How far an arrow key moves a mark, as a share of the way out: a step, and a small one with Shift. */
const STEP = 0.05;
const SMALL = 0.01;
/** How long after the last key a mark says where it stands (ms): a held key says one place. */
const SAY_MS = 500;
/** The line behind a light: a point each time it has gone this far (a share of the way out), and the most points, which hold the whole of the longest way. */
const LINE_STEP = 0.04;
const LINE_MOST = 170;
/** A light not drawn for this long (ms: the module was off the screen, the page slept) starts its line anew: it was not seen going there. */
const LINE_GAP_MS = 250;
/** The rings on the floor, in metres: where a sound is at its own level, 5 m, and the farthest place. */
const RINGS = [NEAR, 5, FAR];

let themes = 0;
document.addEventListener("dj-themechange", () => (themes += 1));

/** The bands of a light, from its middle out. */
const LIGHT = BAND_NAMES.map((band) => `<i class="dj-lit" style="--f: ${BANDS[band].f}"></i>`).reverse().join("");

class DjSpace extends DjModule {
  static label = t("space.name");
  static ports = "";
  #sf = /** @type {any} */ (null);
  /** @type {any} The setup the keys were made from. */
  #setup = null;
  /** @type {ReturnType<typeof placeable>} */
  #sounds = [];
  /** @type {Map<string, any>} The marks, by their sound's id. */
  #marks = new Map();
  /** The sound the sliders move. */
  #picked = "";
  /** @type {readonly number[] | null} The place the sliders show. */
  #shown = null;
  /** @type {any} */
  #drag = null;
  #saying = 0;
  #beat = -1;
  #floor = "";
  #drawn = 0;

  build() {
    const part = (/** @type {string} */ name, /** @type {string} */ label, more = "") => `<dj-knob name="${name}" ${label} bands="all" detent ${more}></dj-knob>`;
    const more = `<div class="sp-one" name="one"><p class="sp-say" name="say"></p><dj-choice name="sound" ${att("label", "space.sound")}></dj-choice>
        <div class="sp-run">${part("side", att("label", "space.side"))}${part("distance", att("label", "space.distance"))}${part("height", att("label", "space.height"))}</div>
        <div class="sp-move"><dj-choice name="move" ${att("label", "space.move")} ${choices([["none", "space.move.none"], ["circle", "space.move.circle"], ["fly", "space.move.fly"]])}></dj-choice>
          ${part("size", att("label", "space.size"), 'default="1"')}<dj-choice name="beats" ${att("label", "space.beats")} options="${esc(MOVE_BEATS.map((n) => `${n}:${num(n)}`).join("|"))}"></dj-choice></div></div>
      <div class="sp-desk"><dj-choice name="ears" ${att("label", "space.ears")} ${choices([["speakers", "space.ears.speakers"], ["phones", "space.ears.phones"]])}></dj-choice>${part("turn", att("label", "space.turn"))}<p class="sp-say" name="heard"></p></div>`;
    return `<div class="pf sp"><div class="sp-view"><div class="sp-room" name="room" role="group" ${att("aria-label", "space.view")}><canvas name="floor"></canvas>${RINGS.map((m) => `<span class="sp-far" aria-hidden="true" style="inset-block-start: ${50 + 50 * shareOf(m)}%">${html("unit.metres", { v: num(m) })}</span>`).join("")}
        <svg class="sp-head" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5 12 2l2 3M4.5 12a2 2.5 0 0 1 0 4M19.5 12a2 2.5 0 0 0 0 4"/><circle cx="12" cy="13" r="8"/></svg>
        <span class="sp-front" aria-hidden="true">${html("space.front")}</span><div name="lights" class="sp-lights"></div><div name="marks"></div></div></div>
      <div class="sp-sounds"><dj-grid name="sounds" mode="steps" ${att("label", "space.sounds")}></dj-grid><p class="pd-say" name="full" hidden></p></div><div class="pf-foot">${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
  }

  wire(p) {
    this.#sf = surface(p.floor);
    this.#setup = null;
    this.#shown = null;
    this.#floor = "";
    this.bind(p.ears, "ears");
    this.bind(p.turn, "turn", sayTurn);
    for (const [name, how] of /** @type {const} */ ([["side", saySide], ["distance", sayDistance], ["height", sayHeight], ["size", say.share]])) {
      // (a slider stands on its own steps; what it says is the place itself, as the line above it does)
      p[name].format = (/** @type {number} */ v) => {
        const held = this.#shown?.[PARTS.indexOf(name)] ?? v;
        return how(Math.abs(held - v) < p[name].fine ? held : v);
      };
      p[name].sync();
      p[name].addEventListener("input", () => this.#set(name, p[name].value));
    }
    p.move.addEventListener("input", () => this.#set("move", pickOf(MOVES, MOVES.indexOf(p.move.value)), p.move));
    p.beats.addEventListener("input", () => this.#set("beats", pickOf(MOVE_BEATS, MOVE_BEATS.indexOf(Number(p.beats.value))), p.beats));
    p.sound.addEventListener("input", () => {
      this.#pick(p.sound.value);
      announce(this.#said(this.#picked));
    });
    p.sounds.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => this.#place(e.detail.index, e.detail.on));
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "click", "dblclick", "keydown"]) p.room.addEventListener(type, this);
    return [p.sounds, p.room, p.one, p.ears.parentElement];
  }

  unwire() {
    clearTimeout(this.#saying);
    this.#drag = null;
  }

  handleEvent(/** @type {any} */ e) {
    const act = { pointerdown: this.#down, pointermove: this.#moved, pointerup: this.#up, pointercancel: this.#up, click: this.#tap, dblclick: this.#home, keydown: this.#key }[/** @type {string} */ (e?.type)];
    if (act && e.currentTarget === this.parts?.room) act.call(this, e);
    else super.handleEvent(e);
  }

  // --- the desk's sounds, and which are placed ---

  /** A sound's name: the deck's or the outside input's at the head of its strip, else its module's. @param {string} id */
  #name(id) {
    const { deck } = this.rig.get(id)?.spec ?? {};
    const head = deck && [...this.rig.modules.values()].find((/** @type {any} */ m) => HEADS.has(m.type) && m.spec.deck === deck);
    return moduleWords(head ? head.id : id);
  }

  /** Where a sound is, said: "Deck A: 60° right, 2.0 m, level". @param {string} id */
  #said(id) {
    return id ? says(this.#name(id), sayPlace(this.#of(id))) : "";
  }

  /** The place of a sound. @param {string} id @returns {readonly number[]} */
  #of(id) {
    return this.state.controls[placeName(id)];
  }

  /** The desk changed: its sounds' keys, and a mark and a light for each that is placed. */
  #list() {
    const { rig, state, parts: p } = this;
    this.#setup = rig.setup;
    // on a guest's screen the host's desk is shown, and what it places is its own to choose
    const mine = !!rig.limits;
    p.sounds.parentElement.hidden = !mine;
    p.ears.hidden = !mine;
    // the key and the mark that have the focus are made anew: it stays with the same sound's
    const [had, held] = [this.#sounds[p.sounds.at(document.activeElement)]?.id, /** @type {any} */ (document.activeElement)?.closest?.(".sp-mark")];
    const mark = held && p.marks.contains(held) ? held.dataset.id : undefined;
    this.#sounds = placeable(rig.current(), rig.limits ?? {});
    p.sounds.cells = this.#sounds.map(({ id }) => ({ name: this.#name(id) }));
    p.sounds.show(this.#sounds.map((s) => s.placed));
    this.#sounds.forEach((s, i) => p.sounds.light(i, s.placed ? 1 : 0));
    const why = this.#sounds.find((s) => s.why)?.why;
    p.full.hidden = !why || !mine;
    p.full.textContent = why ? holdsWords(why) : "";
    p.marks.innerHTML = state.inputs.map((/** @type {string} */ id) => `<button type="button" class="sp-mark" data-id="${esc(id)}" aria-pressed="false"><span>${esc(this.#name(id))}</span></button>`).join("");
    p.lights.innerHTML = state.inputs.map(() => `<div><b>${LIGHT}</b></div>`).join("");
    this.#marks = new Map(state.inputs.map((/** @type {string} */ id, /** @type {number} */ i) => [id, { mark: p.marks.children[i], light: p.lights.children[i], bands: [...p.lights.children[i].querySelectorAll("i")].reverse(), place: null, turn: 0, at: "", line: this.#marks.get(id)?.line ?? [] }]));
    p.sound.options = state.inputs.map((/** @type {string} */ id) => [id, this.#name(id)]);
    this.#pick(state.inputs.includes(this.#picked) ? this.#picked : (state.inputs.at(-1) ?? ""));
    if (had !== undefined) p.sounds.list[Math.max(0, this.#sounds.findIndex((s) => s.id === had))]?.button.focus();
    if (mark !== undefined) this.#marks.get(mark)?.mark.focus();
  }

  /** A sound's key: it is placed, or taken back; one this device does not hold says why and stays up. @param {number} i @param {boolean} on */
  #place(i, on) {
    const { id, why } = this.#sounds[i];
    const name = this.#name(id);
    if (on && why) {
      this.parts.sounds.set(i, false);
      return sayLine(says(name, holdsWords(why)));
    }
    if (on) this.#picked = id;
    this.rig.load(placeSound(this.rig.current(), id, on));
    announce(t(on ? "space.placed" : "space.lifted", { name }));
  }

  /** The sliders move this sound from now on. @param {string} id */
  #pick(id) {
    this.#picked = id;
    this.#shown = null;
    this.parts.sound.value = id;
    for (const [one, { mark }] of this.#marks) mark.setAttribute("aria-pressed", String(one === id));
  }

  // --- a place, by every hand ---

  /** One part of the picked sound's place; `key`: a choice, which is said. @param {string} name @param {number} value @param {any} [key] */
  #set(name, value, key) {
    if (!this.#picked) return;
    const place = [...this.#of(this.#picked)];
    place[PARTS.indexOf(name)] = value;
    this.#put(this.#picked, place);
    if (key) announce(t("kit.told", { module: this.label, control: key.text, choice: key === this.parts.beats ? sayBeats(Number(key.value)) : key.chosen }));
  }

  /** @param {string} id @param {readonly number[]} place */
  #put(id, place) {
    this.rig.set(this.state.id, placeName(id), place);
  }

  /** How far every place is turned, in degrees. */
  get #turn() {
    return degreesOf(this.state.controls.turn);
  }

  /** A pointer's place in the room, -1 to 1 from edge to edge. @param {any} e @returns {[number, number]} */
  #where(e) {
    const { x, y } = pointerAt(e);
    const box = boxOf(this.parts.room);
    return [(2 * (x - box.left)) / box.width - 1, (2 * (y - box.top)) / box.height - 1];
  }

  /** The sound whose mark an event is on. @param {any} e */
  #at(e) {
    return e.target.closest?.(".sp-mark")?.dataset.id ?? "";
  }

  #down(/** @type {any} */ e) {
    const id = this.#at(e);
    if (!id || e.button || this.#drag) return;
    this.#pick(id);
    const [x, y] = this.#where(e);
    const place = this.#of(id);
    const [hx, hy] = pointOf(homeOf(place, this.#turn));
    // the mark keeps its distance from the hand, so it never jumps to it
    this.#drag = { id, pointer: e.pointerId, place, from: [x, y], by: [hx - x, hy - y], box: turned(), moved: false };
    e.target.closest(".sp-mark").setPointerCapture?.(e.pointerId); // the mark, so that the click that follows is the mark's too
  }

  #moved(/** @type {PointerEvent} */ e) {
    const d = this.#drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (d.box !== turned() || !this.#marks.has(d.id)) return void (this.#drag = null); // the desk turned under the hand, or the sound left
    const [x, y] = this.#where(e);
    if (!d.moved && Math.hypot(x - d.from[0], y - d.from[1]) * this.#sf.w < 6) return; // a tap that shakes picks, and moves nothing
    d.moved = true;
    this.#put(d.id, movedTo(d.place, x + d.by[0], y + d.by[1], this.#turn));
  }

  #up(/** @type {PointerEvent} */ e) {
    if (this.#drag?.pointer !== e.pointerId) return;
    this.#ended = this.#drag.moved ? e.timeStamp : -Infinity;
    this.#drag = null;
  }
  /** When a drag ended: the click that ends it is no tap. */
  #ended = -Infinity;

  /** A tap on a mark picks its sound (a key does too); one on the floor brings the picked sound there. */
  #tap(/** @type {MouseEvent} */ e) {
    const id = this.#at(e);
    if (id) {
      this.#pick(id);
      if (!e.detail) announce(this.#said(id));
    } else if (this.#picked && e.timeStamp - this.#ended > 50) {
      this.#put(this.#picked, movedTo(this.#of(this.#picked), .../** @type {[number, number]} */ (this.#where(e)), this.#turn));
      this.#tell();
    }
  }

  /** Straight ahead at 1 m, level; how it moves stays. */
  #home(/** @type {Event} */ e) {
    const id = this.#at(e);
    if (!id) return;
    this.#put(id, [...PLACE.slice(0, 3), ...this.#of(id).slice(3)]);
    this.#tell();
  }

  #key(/** @type {KeyboardEvent} */ e) {
    const id = this.#at(e);
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!id || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Delete") {
      this.#pick(id);
      return this.#home(e);
    }
    if (!way) return;
    e.preventDefault();
    this.#pick(id);
    const by = e.shiftKey ? SMALL : STEP;
    const place = this.#of(id);
    const [x, y] = pointOf(homeOf(place, this.#turn));
    this.#put(id, movedTo(place, x + way[0] * by, y + way[1] * by, this.#turn));
    this.#tell();
  }

  /** Says where the picked sound stands, once its keys rest. */
  #tell() {
    clearTimeout(this.#saying);
    this.#saying = /** @type {any} */ (setTimeout(() => announce(this.#said(this.#picked)), SAY_MS));
  }

  // --- once a frame ---

  draw() {
    const { rig, state, parts: p } = this;
    if (rig.setup !== this.#setup) this.#list();
    const picked = this.#picked;
    const place = picked ? this.#of(picked) : null;
    p.one.toggleAttribute("inert", !place);
    if (place !== this.#shown) this.#show(place);
    const wide = rig.get(picked)?.wide ?? state.wide;
    for (const name of ["side", "distance", "height", "size"]) p[name].glow(wide, place ? this.gate(2) : 0);
    p.turn.glow(state.wide, this.gate(3));
    const words = !state.on ? t("space.is.off") : place ? this.#said(picked) : t(this.#sounds.length ? "space.is.empty" : "space.is.none");
    if (p.say.textContent !== words) p.say.textContent = words;
    const phones = state.controls.ears === "phones";
    const split = [...rig.modules.values()].some((/** @type {any} */ m) => m.type === "master" && m.spec.phones && m.controls.route === "split");
    const heard = sayHeard(phones, split);
    if (p.heard.textContent !== heard) p.heard.textContent = heard;
    const beat = Math.floor(rig.beat);
    const steps = !clock.reduced || beat !== this.#beat;
    this.#beat = beat;
    const now = performance.now();
    if (now - this.#drawn > LINE_GAP_MS) for (const one of this.#marks.values()) one.line = [];
    this.#drawn = now;
    for (const [id, one] of this.#marks) this.#move(id, one, steps);
    this.#ground();
  }

  /** The sliders and choices show `place`. @param {readonly number[] | null} place */
  #show(place) {
    const p = this.parts;
    this.#shown = place;
    const at = place ?? PLACE;
    for (const name of ["side", "distance", "height", "size"]) if (Math.abs(p[name].value - at[PARTS.indexOf(name)]) > 1e-9) p[name].set(at[PARTS.indexOf(name)], { quiet: true });
    p.move.value = MOVES[Math.round(at[3] * (MOVES.length - 1))];
    p.beats.value = String(MOVE_BEATS[Math.round(at[4] * (MOVE_BEATS.length - 1))]);
  }

  /** A sound's mark at its place, its light where the engine says it is, and the line behind it. @param {string} id @param {any} one @param {boolean} steps The light may move in this frame. */
  #move(id, one, steps) {
    const place = this.#of(id);
    const turn = this.#turn;
    const home = homeOf(place, turn);
    if (place !== one.place || turn !== one.turn) {
      Object.assign(one, { place, turn, line: [] });
      const [x, y] = pointOf(home);
      one.mark.style.left = `${(50 + 50 * x).toFixed(2)}%`;
      one.mark.style.top = `${(50 + 50 * y).toFixed(2)}%`;
      one.mark.setAttribute("aria-label", this.#said(id));
      one.mark.toggleAttribute("data-moves", place[3] >= 0.25);
      steps = true;
    }
    const [x, y] = pointOf(this.state.now.get(placeName(id)) ?? home);
    if (steps) {
      const at = `translate(${(50 * x).toFixed(2)}cqi, ${(50 * y).toFixed(2)}cqi)`; // of the room's width, so it holds as the room changes its size
      if (at !== one.at) one.light.style.transform = one.at = at;
    }
    const last = one.line.at(-1);
    if (place[3] >= 0.25 && (!last || Math.hypot(x - last[0], y - last[1]) >= LINE_STEP)) {
      one.line.push([x, y]);
      if (one.line.length > LINE_MOST) one.line.shift();
    }
    const bands = this.rig.get(id)?.lit;
    if (bands) BAND_NAMES.forEach((band, i) => lit(one.bands[i], bands[band] * this.gate(1)));
  }

  /** The floor: the rings, and the line each moving light left. Drawn again when one of them grew, or the size or the theme changed. */
  #ground() {
    const { ctx, w, h } = this.#sf;
    if (!w) return;
    const ends = [...this.#marks.values()].map(({ line }) => `${line.length} ${line.at(-1) ?? ""}`).join();
    const key = `${ends}|${w}|${h}|${themes}|${clock.reduced}`;
    if (key === this.#floor) return;
    this.#floor = key;
    const r = w / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = tone("--dj-line");
    for (const m of RINGS) {
      ctx.beginPath();
      ctx.arc(r, r, shareOf(m) * r - 0.5, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.strokeStyle = tone("--dj-ink-3");
    ctx.lineWidth = 1.5;
    for (const { line } of this.#marks.values()) {
      for (let i = 1; i < line.length; i += 1) {
        ctx.globalAlpha = clock.reduced ? 0.6 : i / line.length;
        ctx.beginPath();
        ctx.moveTo(r + r * line[i - 1][0], r + r * line[i - 1][1]);
        ctx.lineTo(r + r * line[i][0], r + r * line[i][1]);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}

if (!customElements.get("dj-space")) customElements.define("dj-space", DjSpace);
