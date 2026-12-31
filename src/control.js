// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The hardware controller's glue on the page (level 7; DJ build plan, sections 5.4 and 7): one Control for
// the page. A hardware control is one more hand on a screen control. Each message works the control's own
// element by its public path, as a hand does: a slider's set (on its own steps), a key's Enter and click, a
// choice's option key, a grid's holdCell, the frame's power switch. So the module sends the same rig.set and
// the engine the same messages as for a hand on the screen, with the same side effects and words, for every
// module, also those added later. A mapping names a module's id and a control's name (mapping.js).
// - connect(): asks the browser for MIDI (the device module) and listens to the input chosen last, or the
//   first one; follows controllers as they are plugged in and out. Each controller's mapping is kept on the
//   device under its name. Where the page may use MIDI already, it connects as the page loads.
// - map(on): Map mode (the design's Learn mode; Settings' "Learn" already names the teaching captions). A
//   tap, a click, or Enter or Space on a focused control picks it without working it; the next hardware
//   control moved is joined to it, its kind and form guessed from what it sent (midi.js guess). Escape ends
//   it, wherever the focus is. Edit mode wins: when data-dj-edit appears on the desk, Map mode ends.
// - A 14-bit pair works its control once a move, on the half that completes it (midi.js pairValue).
// - A mapping imported while no controller is connected is the next connected controller's.
// - It acts only while a controller module is in the rig and on. A control under [inert] or [hidden] (in a
//   module switched off, or hidden by a layout) is not worked, as a hand cannot reach it.
// - Lights: once a frame, and only what changed, for keys, grid cells and power switches (midi.js lightsOut).
// - A MIDI keyboard: what no mapping has goes to the module that has the keys (play-keys.js), once the person switched the
//   MIDI keyboard on there, with or without a controller module on the desk. A note, a control change or the pitch wheel
//   that is in the mapping is the mapping's alone, also while the controller module is off, so the two never fight. Another
//   input than the controller's own (a keyboard beside it) has no mapping: all of it plays.
// - A jog wheel holds a playing deck's Nudge key while it turns and moves a paused deck's place once a frame
//   (the call the ring's own Nudge keys make).

import { announce, boxOf, onFrame } from "@chethandvg/design-system";
import { MIDI_WORDS, askMidi, midiGranted } from "./device.js";
import { CONTROLLER_KEY, FORM_WORDS, fromFile, mappingKey, mappingOf, sourceWords, toFile } from "./mapping.js";
import { JOG_QUIET_MS, JOG_TURN, Jog, Pairs, Pickup, Ports, decode, guess, lightsOut, optionAt, pairValue, probeOf, route, sameSource } from "./midi.js";
import { controlWords, moduleWords, typeOf } from "./names.js";
import { fileNameOf } from "./share.js";
import { joined, says, t, words } from "./text.js";

/** @typedef {import("./midi.js").Bind} Bind */
/** @typedef {{ el: any, kind: (typeof import("./midi.js").TARGETS)[number], module: any, to: Bind["to"] }} Target */

/** How long Map mode listens to the hardware control that moved first before it joins it (ms): long enough to tell a fader from an endless knob. */
export const LEARN_MS = 300;
/** The kinds of screen control whose state the controller's lights show. */
const LIT = new Set(["key", "cell", "power"]);
/** What Map mode keeps from the desk's controls, so that a pick does not work them. */
const GRAB = /** @type {const} */ (["pointerdown", "pointerup", "click", "dblclick", "keydown", "keyup", "wheel"]);
/** The kind of a screen control, by its element. */
const KIND_OF = /** @type {Record<string, Target["kind"]>} */ ({ "dj-knob": "range", "dj-fader": "range", "dj-button": "key", "dj-choice": "choice", "dj-grid": "cell" });

/** What an endless knob's form is called where Map says what it joined. */
const MAPPED_FORM = words({ twos: "control.mapped.twos", sign: "control.mapped.sign", offset: "control.mapped.offset" });

/** A key pressed or let go as a hand on the keyboard does it: Enter down (with the key's click), Enter up. @param {any} key @param {boolean} on */
export function hold(key, on) {
  key.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { key: "Enter", code: "Enter" }));
  if (on) key.button.click();
}

/** A deck's Nudge key, held or let go: way 1 faster, -1 slower. A deck without them (form 1) has no nudge. @param {any} module @param {number} way @param {boolean} on */
function nudge(module, way, on) {
  const key = module.parts?.[way > 0 ? "faster" : "slower"];
  if (key) hold(key, on);
}

/** A choice's option, picked as a click on its key does it. @param {any} el @param {{ act: string, n?: number, by?: number }} r */
function choose(el, r) {
  const keys = [...el.group.children];
  const n = keys.length;
  const at = keys.findIndex((k) => k.getAttribute("aria-checked") === "true");
  const to = r.act === "pick" ? optionAt(r.n ?? 0, n) : r.act === "next" ? (at + 1) % n : (((Math.max(0, at) + (r.by ?? 0)) % n) + n) % n;
  if (to !== at) keys[to]?.click();
}

/** The control a mapping names, on this stage, with its kind; null when it is not there (or not a control). @param {Element} stage @param {Bind["to"]} to @returns {Target | null} */
export function targetAt(stage, to) {
  const module = /** @type {any} */ (stage.querySelector(`[module="${CSS.escape(to.module)}"]`));
  if (!module?.state || module.localName === "dj-controller") return null;
  if (to.part === "power") return module.switch ? { el: module.switch, kind: "power", module, to } : null;
  if (to.part === "jog") {
    const el = module.state.deck && (module.parts.place ?? module.parts.over);
    return el ? { el, kind: "jog", module, to } : null;
  }
  const el = module.parts?.[to.part];
  const kind = el && KIND_OF[el.localName];
  if (!kind || (kind === "cell") !== (to.cell !== undefined) || (kind === "cell" && !el.list[/** @type {number} */ (to.cell)])) return null;
  return { el, kind, module, to };
}

/** The control a node of the desk belongs to, as a mapping names it; null for anything else. @param {any} node @param {Element} stage */
export function targetOf(node, stage) {
  const module = node?.closest?.(".dj-module[module]");
  if (!module || !stage.contains(module) || !module.state) return null;
  const id = module.getAttribute("module");
  if (node.closest(".dj-power")) return targetAt(stage, { module: id, part: "power" });
  if (module.state.deck && node.closest("dj-ring, dj-wave[mode='whole']")) return targetAt(stage, { module: id, part: "jog" });
  const grid = node.closest(".dj-cell")?.closest("dj-grid");
  const el = grid ?? node.closest("dj-knob, dj-fader, dj-button, dj-choice");
  const part = el?.getAttribute("name");
  if (!part || module.parts?.[part] !== el) return null;
  return targetAt(stage, { module: id, part, ...(grid && { cell: grid.at(node) }) });
}

/** A screen control in words: its module's name and its own ("Deck A: Tempo", "Pads: Kick"). @param {Target} t */
export function wordsOf({ el, kind, module, to }) {
  const what = kind === "power" || kind === "jog" ? controlWords("", kind) : kind === "cell" ? el.list[/** @type {number} */ (to.cell)].name : kind === "range" ? el.getAttribute("label") : el.text;
  return says(module.label, what || to.part);
}

/** Whether a screen control's light is on: a power switch on, a key or cell pressed, its lamp lit, or held by the controller. @param {Target} t @param {boolean} held */
function litOf({ el, kind, module, to }, held) {
  if (kind === "power") return !!module.state?.on;
  const one = kind === "cell" ? el.list[/** @type {number} */ (to.cell)] : el;
  return held || one.button?.getAttribute("aria-pressed") === "true" || (one.pipe?.lv ?? 0) >= 0.5;
}

/** Whether a message comes from a bind's hardware control (either half, for a 14-bit pair). @param {Bind["from"]} from @param {import("./midi.js").Message} m */
function fromBind(from, m) {
  if (from.channel !== m.channel) return false;
  if (m.type === "note") return from.kind === "note" && from.number === m.number;
  if (m.type === "bend") return from.kind === "bend";
  if (from.kind === "cc") return from.number === m.number;
  return from.kind === "cc14" && m.number < 64 && (m.number & 31) === from.number;
}

export class Control extends EventTarget {
  /** @type {Bind[]} the mapping in use */
  binds = [];
  /** The mapping's name. */
  name = "";
  /** The controller the mapping belongs to (its input's name as the browser gives it); "" before any. */
  port = "";
  /** What the controller is doing, in words. */
  status = "";
  /** Map mode is on. */
  mapping = false;
  /** @type {(Target & { words: string }) | null} the control picked in Map mode, waiting for the hardware */
  picked = null;
  /** @type {Ports | null} */
  ports = null;
  /** @type {{ message: import("./midi.js").Message, bind: number, t: number, plays: string } | null} the last message, the bind it worked (-1: none) and the id of the module it played ("" none) */
  last = null;
  /** @type {import("./midi.js").Message[]} */
  #heard = [];
  #learning = 0;
  /** @type {Promise<boolean> | null} */
  #connecting = null;
  /** @type {Map<string, Target>} */
  #cache = new Map();
  /** @type {Map<number, Pickup>} */
  #pickups = new Map();
  /** @type {Map<number, boolean>} what the controller holds down, by bind */
  #down = new Map();
  /** @type {Map<number, Jog & { module?: any, timer?: any }>} */
  #jogs = new Map();
  /** @type {Map<string, import("./midi.js").Light>} the lights as last sent */
  #lit = new Map();
  #pairs = new Pairs();
  /** @type {SVGSVGElement | null} the dotted line of a pick */
  #line = null;
  /** The input listened to, as last said ("" none). */
  #heardFrom = "";

  /**
   * @param {{ rig: any, stage: HTMLElement, store: import("./store.js").Store, caps: { midi?: boolean }, nav?: any }} options
   */
  constructor({ rig, stage, store, caps, nav = globalThis.navigator }) {
    super();
    this.rig = rig;
    this.stage = stage;
    this.store = store;
    this.caps = caps;
    this.nav = nav;
    this.status = caps.midi ? MIDI_WORDS.ask : MIDI_WORDS.none;
    rig.addEventListener("change", () => {
      this.#cache.clear();
      if (this.on) return;
      this.#letGo(); // the controller module was switched off or left the desk
      if (this.mapping) this.map(false);
    });
    // Edit mode wins over Map mode: wherever the desk's edit mode is marked, on the desk or around it
    new MutationObserver(() => this.mapping && this.#editing() && (this.map(false), this.say(t("control.map.edit")))).observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["data-dj-edit"] });
    onFrame(() => this.#frame());
    if (caps.midi) midiGranted(nav).then((yes) => yes && this.connect());
  }

  /** Whether a controller module is in the rig and switched on: only then does the controller act. */
  get on() {
    for (const m of this.rig.modules.values()) if (m.type === "controller" && m.on) return true;
    return false;
  }

  /** Asks for MIDI (from a tap, or at load where it is allowed already) and listens. @returns {Promise<boolean>} */
  connect() {
    if (!this.caps.midi) {
      this.say(MIDI_WORDS.none);
      return Promise.resolve(false);
    }
    if (this.ports) return Promise.resolve(true);
    return (this.#connecting ??= (async () => {
      this.say(MIDI_WORDS.asking);
      try {
        const access = await askMidi(this.nav);
        const kept = (await this.store.get("settings", CONTROLLER_KEY)) ?? {};
        this.ports = new Ports(access, { want: kept.input ?? "", listen: (data, t, own, from) => this.#message(data, t, own, from) });
        this.ports.addEventListener("change", () => this.#plugged());
        await this.#plugged();
        return true;
      } catch {
        this.say(MIDI_WORDS.denied);
        return false;
      } finally {
        this.#connecting = null;
      }
    })());
  }

  /** Listens to the input of this name from now on, and remembers it. @param {string} name */
  choose(name) {
    if (!this.ports || name === this.ports.input?.name) return;
    this.ports.choose(name);
    this.store.put("settings", CONTROLLER_KEY, { input: name });
  }

  /** The ports changed: a controller plugged in, out, or another one chosen. A controller coming or going is said once. */
  async #plugged() {
    const input = this.ports?.input;
    const name = input?.name ?? "";
    this.rig.keys?.inputs((this.ports?.inputs ?? []).map((p) => p.id)); // also one beside the controller may have gone
    if (name !== this.#heardFrom) {
      if (name || this.#heardFrom) announce(name ? MIDI_WORDS.connected(name) : MIDI_WORDS.unplugged(this.#heardFrom));
      this.#heardFrom = name;
    }
    if (!input) {
      this.#letGo();
      this.#lit = new Map();
      this.say(this.port ? MIDI_WORDS.unplugged(this.port) : MIDI_WORDS.noInput);
      return;
    }
    const adopted = input.name !== this.port && (await this.#open(input.name));
    this.#lit = new Map(); // a controller plugged in (again) gets every light afresh
    this.say(`${MIDI_WORDS.connected(input.name)}${this.ports?.output ? "" : ` ${MIDI_WORDS.noLights}`}${adopted ? ` ${t("control.mapping.adopted", { name: this.name })}` : ""}`);
  }

  /**
   * The mapping kept for the controller of this name; a mapping imported while no controller was connected goes
   * over to it instead (it is the person's last word; the file's own controller name may differ from this
   * browser's). Whether it went over.
   * @param {string} port
   */
  async #open(port) {
    this.#letGo();
    const adopt = !this.port && this.binds.length > 0;
    const file = adopt ? undefined : /** @type {import("./mapping.js").Mapping | undefined} */ (await this.store.get("settings", mappingKey(port)));
    this.port = port;
    if (!adopt) {
      this.binds = file?.binds ?? [];
      this.name = file?.name ?? port;
    }
    this.#reset();
    if (adopt) this.#save();
    this.#changed();
    return adopt;
  }

  /** Says what the controller is doing (the module shows it). @param {string} text */
  say(text) {
    if (text === this.status) return;
    this.status = text;
    this.#changed();
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }

  #editing() {
    return !!(this.stage.closest("[data-dj-edit]") ?? this.stage.querySelector("[data-dj-edit]"));
  }

  // --- the messages ------------------------------------------------------------------------------

  /** @param {Uint8Array} data @param {number} t @param {boolean} own From the controller's own input (else a keyboard beside it). @param {string} from The input's id. */
  #message(data, t, own, from) {
    if (this.rig.away) return;
    const m = decode(data);
    if (!m) return;
    if (!own) return void this.rig.keys?.message(m, t, from);
    const pair = m.type === "cc" && m.number < 64 ? this.#pairs.take(m.channel, m.number, m.value) : null;
    if (this.picked) return this.#learn(m);
    let hit = -1;
    if (this.on)
      this.binds.forEach((bind, i) => {
        if (!fromBind(bind.from, m)) return;
        hit = i;
        // a note's velocity, a control change's value, pitch bend's 14-bit value; a pair's once its move is complete
        const raw = bind.from.kind === "cc14" && pair ? pairValue(pair, m.number >= 32, bind.first === "fine") : m.value;
        if (raw !== null) this.#act(i, bind, raw, t);
      });
    // (a key let go is always told: it may have been struck before this input's mapping was in use)
    const mapped = this.binds.some((bind) => fromBind(bind.from, m)) && !(m.type === "note" && !m.value);
    const plays = mapped ? null : this.rig.keys?.message(m, t, from);
    this.last = { message: m, bind: hit, t, plays: plays?.id ?? "" };
  }

  /** @param {number} i @param {Bind} bind @param {number} raw @param {number} t */
  #act(i, bind, raw, t) {
    const target = this.#target(bind.to);
    if (!target) return;
    const r = route(bind, raw, target.kind);
    if (!r || "refuse" in r) return;
    // (a slider tells the rig itself once it moves: a worn one at rest, which sends all the time, is no hand)
    if (r.act !== "set") this.dispatchEvent(new Event("hand"));
    const { el } = target;
    if (r.act === "set") this.#absolute(i, target, r.n);
    else if (r.act === "step") el.set(el.value + r.ticks * el.step); // one tick is one arrow key
    else if (r.act === "press") this.#press(i, target, r.on);
    else if (r.act === "jog") this.#jog(i, bind, target, r.ticks, t);
    else choose(el, r);
  }

  /** An absolute control on a slider, with pickup. @param {number} i @param {Target} target @param {number} n */
  #absolute(i, target, n) {
    const { el } = target;
    const pick = this.#pickups.get(i) ?? this.#pickups.set(i, new Pickup()).get(i);
    const waits = t("control.map.pickup", { control: wordsOf(target), now: el.text });
    if (!pick?.take(n, el.norm(el.value))) return this.say(waits);
    if (this.status === waits && this.ports?.input) this.say(MIDI_WORDS.connected(this.ports.input.name)); // taken over: the wait is no longer said
    this.apply(el, el.min + n * (el.max - el.min));
    pick.left(el.norm(el.value));
  }

  /**
   * A slider or knob goes to `v` by its own path, as a hand's: its value is set on its own steps and told
   * ("input"), and its module sends it on. (A test replaces it with a wrong path to see the check fail.)
   * @param {any} el @param {number} v
   */
  apply(el, v) {
    el.set(v);
  }

  /** A key, a cell or a power switch pressed or let go: each change once. @param {number} i @param {Target} target @param {boolean} on */
  #press(i, { el, kind, to }, on) {
    if (!!this.#down.get(i) === on) return;
    this.#down.set(i, on);
    if (kind === "cell") el.holdCell(to.cell, on);
    else if (kind === "power") on && el.click();
    else hold(el, on);
  }

  /** @param {number} i @param {Bind} bind @param {Target} target @param {number} ticks @param {number} t */
  #jog(i, bind, { module }, ticks, t) {
    const jog = this.#jogs.get(i) ?? this.#jogs.set(i, new Jog(bind.turn ?? JOG_TURN)).get(i);
    if (!jog) return;
    jog.module = module;
    const change = jog.tick(ticks, !!module.state.deck.playing, t);
    if (change?.release) nudge(module, change.release, false);
    if (change) nudge(module, change.hold, true);
    if (jog.held) {
      clearTimeout(jog.timer);
      jog.timer = setTimeout(() => this.#still(jog), JOG_QUIET_MS);
    }
  }

  /** The jog has been still: its nudge is let go (or the wait goes on, if a tick came meanwhile). @param {Jog & { module?: any, timer?: any }} jog */
  #still(jog) {
    const way = jog.quiet(performance.now());
    if (way) nudge(jog.module, way, false);
    else if (jog.held) jog.timer = setTimeout(() => this.#still(jog), Math.max(1, JOG_QUIET_MS - (performance.now() - jog.last)));
  }

  /** Everything the controller holds is let go: keys, cells and a jog's nudge (a controller unplugged, a mapping changed). */
  #letGo() {
    for (const [i, on] of this.#down) {
      const bind = this.binds[i];
      const target = on && bind && this.#target(bind.to);
      if (target) this.#press(i, target, false);
    }
    this.#down.clear();
    for (const jog of this.#jogs.values()) {
      clearTimeout(jog.timer);
      if (jog.held && jog.module) nudge(jog.module, jog.held, false);
      jog.held = 0;
    }
  }

  /** The binds changed: what was learnt about each (pickup, held keys, jogs) starts again. */
  #reset() {
    this.#pickups.clear();
    this.#down.clear();
    this.#jogs.clear();
    this.#cache.clear();
  }

  /** The control a mapping names, if a hand could reach it now. @param {Bind["to"]} to */
  #target(to) {
    const hit = this.#find(to);
    // (the visitor mode takes keys away by its style sheet alone)
    return hit && !hit.el.closest("[inert], [hidden]") && (!this.rig.visitors || hit.el.checkVisibility()) ? hit : null;
  }

  /** The control a mapping names, as it stands on the desk (found again once its module is built again). @param {Bind["to"]} to */
  #find(to) {
    const key = `${to.module} ${to.part} ${to.cell ?? ""}`;
    let hit = this.#cache.get(key);
    if (!hit?.el.isConnected) {
      hit = targetAt(this.stage, to) ?? undefined;
      if (hit) this.#cache.set(key, hit);
      else this.#cache.delete(key);
    }
    return hit ?? null;
  }

  /** Once a frame: a paused deck's jog moves its place, and the lights follow the screen. */
  #frame() {
    for (const jog of this.#jogs.values()) {
      const beats = jog.beats();
      const deck = jog.module?.state?.deck;
      if (beats && deck && !deck.playing) deck.seek(deck.beat + beats);
    }
    if (this.picked) this.#drawLine();
    const ports = this.ports;
    if (!ports?.output) return;
    /** @type {Map<string, import("./midi.js").Light>} */
    const now = new Map();
    if (this.on)
      this.binds.forEach((bind, i) => {
        const { kind, channel, number = 0 } = bind.from;
        if (bind.lights === false || (kind !== "note" && kind !== "cc")) return;
        const t = this.#target(bind.to);
        if (t && LIT.has(t.kind)) now.set(`${kind} ${channel} ${number}`, { kind, channel, number, on: litOf(t, !!this.#down.get(i)) });
      });
    for (const bytes of lightsOut(this.#lit, now)) ports.send(bytes);
    this.#lit = now;
  }

  // --- Map mode ----------------------------------------------------------------------------------

  /** Map mode on or off; false when it cannot start (edit mode is on). @param {boolean} on */
  map(on) {
    if (on && this.#editing()) {
      this.say(t("control.map.edit"));
      return false;
    }
    if (on === this.mapping) return on;
    if (on) this.#letGo(); // before the desk's keys are grabbed: a voice held open by a pad would not hear that the pad was let go
    this.mapping = on;
    for (const type of GRAB) this.stage[on ? "addEventListener" : "removeEventListener"](type, this.#grab, { capture: true });
    this.stage.ownerDocument[on ? "addEventListener" : "removeEventListener"]("keydown", this.#escape, { capture: true });
    this.stage.toggleAttribute("data-pd-map", on);
    this.#unpick();
    announce(t(on ? "control.map.on" : "control.map.off"));
    if (on) this.say(t(this.ports?.input ? "control.map.pick" : "control.map.noinput"));
    else this.say(this.ports?.input ? MIDI_WORDS.connected(this.ports.input.name) : this.caps.midi ? MIDI_WORDS.ask : MIDI_WORDS.none);
    this.#changed();
    return on;
  }

  /** In Map mode the desk's controls are picked, not worked: Tab (and the arrows inside a grid) still walk. @param {any} e */
  #grab = (e) => {
    if (e.target.closest?.("dj-controller")) return; // the controller's own keys work as usual
    if (e.type === "keydown" || e.type === "keyup") {
      if (e.key === "Tab" || e.key === "Shift" || (e.target.closest?.("dj-grid") && /^(Arrow|Home$|End$)/.test(e.key))) return;
      if (e.type === "keydown" && (e.key === "Enter" || e.key === " ") && !e.repeat) this.pick(e.target);
    } else if (e.type === "click") this.pick(e.target);
    e.stopPropagation();
    if (e.type !== "wheel") e.preventDefault(); // the page still scrolls under the wheel
  };

  /**
   * Escape ends Map mode wherever the focus is: on the desk, on the Map key, or nowhere. The key goes on its way, so an
   * open panel (Settings) closes with the same press.
   * @param {KeyboardEvent} e
   */
  #escape = (e) => {
    if (e.key === "Escape") this.map(false);
  };

  /** Picks the screen control a node of the desk belongs to; the next hardware control moved is joined to it. @param {any} node */
  pick(node) {
    if (!this.mapping) return null;
    const target = targetOf(node, this.stage);
    if (!target) {
      this.say(t("control.map.notcontrol"));
      return null;
    }
    this.#unpick();
    // the messages go to the pick from now on, so what they hold on the desk is let go: pads, and notes of a MIDI keyboard
    this.#letGo();
    this.rig.keys?.letGo("midi");
    this.picked = { ...target, words: wordsOf(target) };
    this.#mark(true);
    this.say(t("control.map.move", { control: this.picked.words }));
    this.#drawLine();
    return this.picked;
  }

  /** Shows or clears the picked control's mark. @param {boolean} on */
  #mark(on) {
    const p = this.picked;
    if (p) (p.kind === "cell" ? p.el.list[/** @type {number} */ (p.to.cell)].button : p.kind === "power" ? p.el : p.el).toggleAttribute("data-pd-picked", on);
  }

  #unpick() {
    clearTimeout(this.#learning);
    this.#learning = 0;
    this.#heard = [];
    this.#mark(false);
    this.picked = null;
    if (this.#line) this.#line.style.display = "none";
  }

  /**
   * A message while a pick waits: a note or pitch bend joins at once, a control change after LEARN_MS of what it sent
   * (and, where that could not tell a knob from an endless knob, after LEARN_MS of what it sends next).
   * @param {import("./midi.js").Message} m
   */
  #learn(m) {
    if (!this.#heard.length) {
      if (m.type === "note" && !m.value) return; // a key let go from before the pick
      if (m.type !== "cc") return this.#join([m]);
    }
    this.#heard.push(m);
    this.#learning ||= /** @type {any} */ (setTimeout(() => this.#join(this.#heard), LEARN_MS));
  }

  /** Joins the picked control to the hardware control that sent `heard`. @param {import("./midi.js").Message[]} heard */
  #join(heard) {
    const p = this.picked;
    const g = guess(heard);
    clearTimeout(this.#learning);
    this.#learning = 0;
    // a short turn one way cannot tell a knob from an endless knob: Map keeps what it heard and asks for one more turn
    if (p && g?.unsure) return this.say(t("control.map.more", { source: sourceWords(g.from) }));
    this.#heard = [];
    if (!p || !g) return;
    /** @type {Bind} */
    const bind = { from: g.from, ...(g.form && { form: g.form }), ...(g.first && { first: g.first }), to: p.to };
    const r = route(bind, probeOf(bind.from), p.kind);
    if (r && "refuse" in r) return this.say(r.refuse); // the pick waits on: another control on the controller may fit
    this.#letGo();
    this.binds = [...this.binds.filter((b) => !sameSource(b.from, bind.from)), bind];
    this.#reset();
    this.#save();
    const how = bind.form ? MAPPED_FORM[/** @type {keyof typeof MAPPED_FORM} */ (bind.form)] : bind.first ? t("control.mapped.fine") : "";
    const said = t("control.mapped", { source: how ? t("control.source.how", { source: sourceWords(bind.from), how }) : sourceWords(bind.from), target: p.words });
    announce(said);
    this.#unpick();
    this.say(joined([said, t("control.map.next")]));
  }

  /** The dotted line from the picked control to the controller module, in the stage's own box. */
  #drawLine() {
    const p = this.picked;
    const to = this.stage.querySelector("dj-controller .pdc-outline");
    if (!p || !to) return;
    if (!this.#line) {
      this.stage.insertAdjacentHTML("beforeend", '<svg class="pd-map-line" aria-hidden="true"><line></line></svg>');
      this.#line = /** @type {SVGSVGElement} */ (this.stage.lastElementChild);
    }
    // in the desk's directions (the design system's turn.js), where the line is drawn, also on a desk the page turned
    const box = boxOf(this.stage);
    const [a, b] = [p.kind === "cell" ? p.el.list[/** @type {number} */ (p.to.cell)].button : p.el, to].map((n) => boxOf(n));
    const line = /** @type {SVGLineElement} */ (this.#line.firstElementChild);
    const at = (/** @type {DOMRect} */ r) => [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top].map((v) => v.toFixed(1));
    const [[x1, y1], [x2, y2]] = [at(a), at(b)];
    if (line.getAttribute("x1") !== x1 || line.getAttribute("y1") !== y1 || line.getAttribute("x2") !== x2 || line.getAttribute("y2") !== y2) Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => line.setAttribute(k, v));
    this.#line.style.display = "";
  }

  // --- the mapping ---------------------------------------------------------------------------------

  /** Removes a bind (a key that says so; nothing is removed by a press of any length). @param {number} i */
  remove(i) {
    const bind = this.binds[i];
    if (!bind) return;
    this.#letGo();
    const said = t("control.removed", { source: sourceWords(bind.from), target: this.wordsFor(bind).target });
    this.binds = this.binds.filter((_b, k) => k !== i);
    this.#reset();
    this.#save();
    announce(said);
    this.say(said);
  }

  /** Sets a control change's form (absolute or a relative one). @param {number} i @param {string} form */
  setForm(i, form) {
    const bind = this.binds[i];
    if (!bind || bind.from.kind !== "cc" || !(form in FORM_WORDS)) return;
    this.#letGo(); // a key the controller holds lets go first (a deck held nudged would stay so)
    this.binds = this.binds.map((b, k) => (k !== i ? b : form === "absolute" ? { from: b.from, to: b.to, ...(b.lights === false && { lights: false }), ...(b.turn && { turn: b.turn }) } : { ...b, form: /** @type {Bind["form"]} */ (form) }));
    this.#reset();
    this.#save();
    this.#changed();
  }

  /** The screen control a bind names, as it stands on the desk (null: not on this desk). @param {Bind} bind */
  targetFor(bind) {
    return this.#find(bind.to);
  }

  /** A bind in words: its hardware control, the screen control (or where it was, when it is not on this desk). @param {Bind} bind */
  wordsFor(bind) {
    const here = this.#find(bind.to);
    const { module, part, cell } = bind.to;
    return { source: sourceWords(bind.from), target: here ? wordsOf(here) : t("control.away", { control: says(moduleWords(module), controlWords(typeOf(module), part, cell)) }), here: !!here };
  }

  /** The mapping as a file: its name and text. */
  exportFile() {
    const file = mappingOf(this.binds, { name: this.name, port: this.port });
    return { name: fileNameOf("mapping", file.name), text: toFile(this.binds, file) };
  }

  /**
   * Reads a mapping file: refused with its problems in words ("refused"), or it takes the place of the mapping
   * in use ("done"). Over a mapping that has binds it asks first ("ask"): the page asks the person, then calls
   * again with `replace` true, or keeps the mapping as it is. It keeps one bind per hardware control, as Map
   * does (the file's last), and says which binds cannot work on this desk (a key on a slider, and such: route).
   * The file's controller name is not taken: the mapping is the connected controller's, or the next one's.
   * @param {string} text
   * @param {boolean} [replace]
   * @returns {"refused" | "ask" | "done"}
   */
  importFile(text, replace = this.binds.length === 0) {
    const { file, problems } = fromFile(text);
    if (!file) {
      const first = joined(problems.slice(0, 3), "kit.problems");
      this.say(t("control.import.refused", { why: problems.length > 3 ? t("control.import.more.problems", { first, n: problems.length - 3 }) : first }));
      return "refused";
    }
    if (!replace) return "ask";
    this.#letGo();
    this.binds = file.binds.filter((b, i, all) => !all.some((later, k) => k > i && sameSource(later.from, b.from)));
    this.name = file.name;
    this.#reset();
    this.#save();
    const n = this.binds.length;
    const again = file.binds.length - n;
    const dead = this.binds.flatMap((b) => {
      const at = this.#find(b.to);
      const r = at && route(b, probeOf(b.from), at.kind);
      return at && r && "refuse" in r ? [t("control.pair", { source: sourceWords(b.from), target: wordsOf(at) })] : [];
    });
    const first = joined(dead.slice(0, 3), "kit.problems");
    const said = joined(
      [
        t("control.import.done", { name: file.name, n }),
        again && t("control.import.again", { n: again }),
        dead.length && t("control.import.dead", { n: dead.length, which: dead.length > 3 ? t("control.import.more.dead", { first, n: dead.length - 3 }) : first }),
        !this.port && t("control.import.waits"),
      ],
      "kit.sentences.stopped",
    );
    announce(said);
    this.say(said);
    return "done";
  }

  /** Keeps the mapping in use on the device, under its controller's name (once there is one), and tells the module. */
  #save() {
    if (this.port) this.store.put("settings", mappingKey(this.port), mappingOf(this.binds, { name: this.name, port: this.port }));
    this.#changed();
  }
}
