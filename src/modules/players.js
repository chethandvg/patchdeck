// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The players of level 6 (DESIGN.md section 8): each shows its kind (kinds.js) and calls it; the sound is
// the engine's (sound.js).
//   <dj-pads module="pads">    sixteen pads (two banks: the built-in sounds, and sounds of the person's own),
//                              modes Samples, Cues and Loop roll, Snap, Level. A pad's light is its sound's own
//                              colour and level, fading as the sound fades.
//   <dj-drums module="drums">  sixteen steps by four rows (Kick, Snare, Hat, Clap), each row's name a key that
//                              mutes it, the play column, Play (it is added stopped), patterns 1 to 4, Swing,
//                              Fill, Level, and the desk's tempo the steps keep time with.
//   <dj-synth module="synth">  the wave (sine, saw, square, triangle) drawn, Cutoff and Edge, Attack, Decay,
//                              Sustain and Release with the envelope drawn, a two-octave keyboard that the
//                              computer's keys play too, the octave shift, Level, and the time from a key to
//                              its sound as the browser reports it.

import { DjModule, announce, axis, clamp, hzAt, say, shade, surface, tone } from "@chethandvg/design-system";
// The computer's keys for the keyboard's 24 keys, by their place: the engine's list, shared with its instruments.
import { KEY_CODES as COMPUTER_KEYS } from "@chethandvg/web-audio-kit/keys.js";
import { DRUM_PATTERNS, DRUM_ROWS, DRUM_STEPS, KEYS, LOWEST_NOTE, OCTAVES, PADS, PAD_SOUNDS, ROLL_BEATS, deckOfPad, envelopeAt, hzOfNote, plays, timeOf } from "../kinds.js";
import { att, choices, esc, list, num, says, t } from "../text.js";
import { bpmNumber, fraction, sayBars, sayBeats, sayShort } from "../units.js";
import "./players.css";

/** The pads that set the sound of the person's own: the file picker the "Your sound" key opens. */
const ACCEPT = "audio/*,video/*,.m4a,.aiff,.aif,.flac,.ogg,.opus,.wav,.mp3";

class DjPads extends DjModule {
  static label = t("pads.name");
  static caption = t("pads.caption");
  /** The pad of the second bank that "Your sound" fills: the one touched last there. */
  #own = 0;
  /** What the faces stand for now (#face), and the mode and the bank of it. */
  #faced = "";
  #mode = "";
  #bank = "";

  /** After the frame's own work: a change of the desk (a deck, a sound of one's own) may have changed what the faces stand for. */
  bindRig(later = false) {
    super.bindRig(later);
    if (this.state) this.#face();
  }

  build() {
    return `<div class="pp"><div class="pp-top"><dj-choice name="mode" ${att("label", "pads.mode")} ${choices([["samples", "pads.mode.samples"], ["cues", "pads.mode.cues"], ["roll", "pads.mode.roll"]])}></dj-choice>
      <dj-choice name="snap" ${att("label", "pads.snap")}></dj-choice></div>
      <dj-grid name="pads" ${att("label", "pads.name")} mode="pads"></dj-grid>${this.caption}
      <div class="pp-foot"><dj-choice name="bank" ${att("label", "pads.bank")} ${choices([["0", "pads.bank.builtin"], ["1", "pads.bank.own"]])}></dj-choice>
      <dj-knob name="level" ${att("label", "pads.level")} scale="level" default="0.8"></dj-knob>
      <dj-button name="own" ${att("label", "pads.own")} ${att("aria", "pads.own.load", { number: this.#own + 1 })}></dj-button>
      <p class="pp-own" name="into">${esc(this.#into)}</p>
      <input name="file" type="file" accept="${ACCEPT}" hidden></div></div>`;
  }

  /** Which pad the next sound of one's own goes into, said beside its key. */
  get #into() {
    return t("pads.own.into", { number: this.#own + 1 });
  }

  /**
   * The pads' faces, and the key for a sound of one's own, made again once what they stand for is another: the mode, the bank
   * (whoever set it), the names of one's own sounds, the decks there are. The rest of the module stays, and so does the focus.
   */
  #face() {
    const { parts: p, state } = this;
    const { mode, bank } = state.controls;
    const own = mode === "samples" && +bank === 1;
    const faced = `${mode}|${bank}|${own ? state.sounds.slice(PADS).map((/** @type {any} */ s) => s.name).join("|") : [...this.rig.modules.values()].map((m) => (m.type === "deck" ? m.spec.deck : "")).join("")}`;
    [this.#mode, this.#bank] = [mode, bank];
    if (faced === this.#faced) return;
    this.#faced = faced;
    p.pads.cells = this.#cells();
    p.own.hidden = p.into.hidden = !own;
  }

  /** What each pad shows, by mode: its sound, or its deck's cue point, or its deck's roll length. */
  #cells() {
    const { mode, bank } = this.state.controls;
    const decks = new Set([...this.rig.modules.values()].filter((m) => m.type === "deck").map((m) => m.spec.deck));
    return Array.from({ length: PADS }, (_x, i) => {
      if (mode === "samples") {
        const s = this.state.sounds[+bank * PADS + i];
        return s.mine ? { name: s.name ? s.name.slice(0, 10) : t("pads.empty"), label: s.name ? t("pads.pad.sound", { number: i + 1, name: s.name }) : t("pads.pad.empty", { number: i + 1 }), f: s.f } : { name: s.name, f: s.f };
      }
      const deck = deckOfPad(i);
      if (!decks.has(deck)) return { name: "", label: t("pads.pad.nodeck", { number: i + 1, deck }), f: 0.5 };
      const k = i % 4;
      if (mode === "cues") return { name: t("pads.face.cue", { deck, number: k + 1 }), label: t("pads.pad.cue", { deck, number: k + 1 }), f: 0.5 };
      return { name: t("pads.face.roll", { deck, length: fraction(ROLL_BEATS[k]) }), label: t("pads.pad.roll", { deck, length: sayBeats(ROLL_BEATS[k]) }), f: 0.5 };
    });
  }

  wire(p) {
    p.snap.options = [["0", t("pads.snap.off")], ["0.25", sayBeats(0.25)], ["1", sayBeats(1)], ["4", sayBars(1)]];
    for (const name of ["mode", "snap", "bank"]) this.bind(p[name], name);
    // the faces follow Mode and Bank as they are chosen, not a frame later: a pad pressed right after has its new face, and is
    // not let go when the faces are made again (draw() catches a change made elsewhere, such as a kept desk)
    for (const name of ["mode", "bank"]) p[name].addEventListener("input", () => this.#face());
    this.bind(p.level, "level", say.level);
    this.#faced = "";
    this.#face();
    p.pads.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => {
      const { index, on, bare } = e.detail;
      // A bare click (a screen reader, a switch or the voice) cannot hold a pad: in Loop roll it starts the roll,
      // and the next one stops it.
      const latch = bare && this.state.controls.mode === "roll";
      if (!on) return latch ? undefined : this.state.lift(index);
      if (latch && this.state.rolling(index)) {
        this.state.lift(index);
        return announce(says(this.label, t("pads.roll.off", { deck: deckOfPad(index) })));
      }
      if (this.state.controls.mode === "samples" && +this.state.controls.bank === 1) this.#own = index;
      const said = this.state.press(index);
      if (said) announce(says(this.label, said));
      else if (latch && this.state.rolling(index)) announce(says(this.label, t("pads.roll.on", { deck: deckOfPad(index) })));
      p.own.button.setAttribute("aria-label", (p.own.text = t("pads.own.load", { number: this.#own + 1 })));
      p.into.textContent = this.#into;
    });
    p.file.addEventListener("change", () => {
      const file = p.file.files?.[0];
      if (file) this.dispatchEvent(new CustomEvent("pd-pad-sound", { bubbles: true, detail: { id: this.state.id, n: PADS + this.#own, file } }));
      p.file.value = "";
    });
    return [[p.mode, p.snap], p.pads, [p.bank, p.level, p.own, p.into]];
  }

  press(name) {
    if (name === "own") this.parts.file.click();
  }

  draw() {
    const { state, parts: p } = this;
    if (state.controls.mode !== this.#mode || state.controls.bank !== this.#bank) this.#face();
    const gate = this.gate(1);
    const base = state.controls.mode === "samples" ? +state.controls.bank * PADS : -1;
    for (let i = 0; i < PADS; i += 1) p.pads.light(i, base < 0 ? 0 : state.lights[base + i] * gate);
  }
}

class DjDrums extends DjModule {
  /** The play column shown. */
  #now = -2;
  static label = t("drums.name");
  static caption = t("drums.caption");

  build() {
    const rows = DRUM_ROWS.map((r, i) => `<dj-button name="mute-${i}" label="${esc(r.name)}" ${att("aria", "drums.mute", { sound: r.name })} toggle lamp f="${axis(r.hz).toFixed(3)}"></dj-button>`).join("");
    return `<div class="dm"><div class="dm-rows"><div class="dm-names">${rows}</div><dj-grid name="steps" ${att("label", "drums.steps", { sounds: list(DRUM_ROWS.map((r) => r.name)) })} mode="steps"></dj-grid></div>${this.caption}
      <div class="dm-foot"><dj-button name="play" ${att("label", "drums.play")} toggle lamp size="l"></dj-button><dj-choice name="pattern" ${att("label", "drums.pattern")}></dj-choice>
      <dj-knob name="swing" ${att("label", "drums.swing")}></dj-knob><dj-button name="fill" ${att("label", "drums.fill")} toggle lamp></dj-button>
      <dj-knob name="level" ${att("label", "drums.level")} scale="level" default="0.8"></dj-knob>
      <dj-readout name="tempo" ${att("label", "drums.tempo")} ${att("unit", "deck.bpm")}></dj-readout></div></div>`;
  }

  wire(p) {
    this.bind(p.swing, "swing", (/** @type {number} */ v) => (v ? t("drums.swing.late", { swing: say.share(v), late: say.share(v / 3) }) : t("drums.swing.none")));
    this.bind(p.level, "level", say.level);
    this.bind(p.fill, "fill");
    this.bind(p.play, "play");
    p.pattern.options = DRUM_PATTERNS.map((_rows, i) => [String(i), num(i + 1)]);
    p.pattern.value = this.state.controls.pattern;
    p.pattern.addEventListener("input", () => {
      this.state.load(+p.pattern.value);
      announce(says(this.label, t("drums.pattern.said", { number: +p.pattern.value + 1 })));
    });
    p.steps.cells = DRUM_ROWS.flatMap((r) => Array.from({ length: DRUM_STEPS }, (_x, k) => ({ name: "", label: t("drums.step", { sound: r.name, number: k + 1 }), f: axis(r.hz) })));
    p.steps.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => this.state.toggle(Math.floor(e.detail.index / DRUM_STEPS), e.detail.index % DRUM_STEPS));
    DRUM_ROWS.forEach((r, i) =>
      p[`mute-${i}`].addEventListener("click", () => {
        const mutes = [...this.state.controls.mutes];
        mutes[i] = p[`mute-${i}`].pressed;
        this.rig.set(this.state.id, "mutes", mutes);
        announce(says(this.label, t(mutes[i] ? "drums.muted" : "drums.unmuted", { sound: r.name })));
      }),
    );
    this.#now = -2;
    return [p.steps, [p.play, p.pattern, p.swing, p.fill, p.level, p.tempo]];
  }

  draw() {
    const { state, parts: p, rig } = this;
    const { steps, mutes } = state.controls;
    const states = [];
    for (let r = 0; r < DRUM_ROWS.length; r += 1) for (let k = 0; k < DRUM_STEPS; k += 1) states.push(plays(steps[r], k));
    p.steps.show(states);
    const gate = this.gate(0);
    // the play column, by the step the engine played last (cells keep their order however the grid wraps)
    if (state.step !== this.#now) {
      this.#now = state.step;
      p.steps.list.forEach((/** @type {any} */ c, /** @type {number} */ i) => c.button.toggleAttribute("data-now", i % DRUM_STEPS === state.step));
    }
    p.play.lamp(state.controls.play && state.on ? 1 : 0);
    for (let r = 0; r < DRUM_ROWS.length; r += 1) {
      const light = state.rowLights[r] * gate;
      p[`mute-${r}`].pressed = !!mutes[r];
      p[`mute-${r}`].lamp(light);
      for (let k = 0; k < DRUM_STEPS; k += 1) p.steps.light(r * DRUM_STEPS + k, k === state.step && states[r * DRUM_STEPS + k] ? light : 0);
    }
    const follows = rig?.sound?.leadName?.() ?? "";
    p.tempo.set(rig ? bpmNumber(rig.bpm) : "");
    p.tempo.note(follows ? t("drums.tempo.deck", { deck: follows }) : t("drums.tempo.own"));
  }
}

/** The keys' names, an octave from C. */
const NOTE_NAMES = [t("note.c"), t("note.cs"), t("note.d"), t("note.ds"), t("note.e"), t("note.f"), t("note.fs"), t("note.g"), t("note.gs"), t("note.a"), t("note.as"), t("note.b")];
const BLACK = new Set([1, 3, 6, 8, 10]);
/** A computer key's name on an English keyboard ("KeyZ" is Z). @param {string} code */
const keyName = (code) => code.replace(/^(Key|Digit)/, "");
/** How long a bare click on a key (a screen reader, a switch) holds its note, in ms. */
const BARE_NOTE_MS = 500;

class DjSynth extends DjModule {
  static label = t("synth.name");
  static caption = t("synth.caption");
  /** @type {Map<string, number>} computer keys held -> keyboard key */
  #held = new Map();

  /** The octave the keyboard shows (#keyboard). */
  #shown = NaN;

  build() {
    return `<div class="sy"><div class="sy-top"><dj-choice name="wave" ${att("label", "synth.wave")} ${choices([["sine", "synth.wave.sine"], ["saw", "synth.wave.saw"], ["square", "synth.wave.square"], ["triangle", "synth.wave.triangle"]])}></dj-choice>
      <canvas class="sy-wave" name="shape" role="img" ${att("aria-label", "synth.wave.view")}></canvas></div>
      <div class="sy-knobs"><dj-knob name="cutoff" ${att("label", "synth.cutoff")} bands="all"></dj-knob><dj-knob name="edge" ${att("label", "synth.edge")}></dj-knob></div>
      <div class="sy-env"><dj-knob name="attack" ${att("label", "synth.attack")}></dj-knob><dj-knob name="decay" ${att("label", "synth.decay")}></dj-knob><dj-knob name="sustain" ${att("label", "synth.sustain")}></dj-knob><dj-knob name="release" ${att("label", "synth.release")}></dj-knob>
      <canvas class="sy-adsr" name="adsr" role="img" ${att("aria-label", "synth.envelope.view")}></canvas></div>
      <dj-grid name="keys" ${att("label", "synth.keys")} mode="pads"></dj-grid>${this.caption}
      <div class="sy-foot"><dj-button name="down" ${att("label", "synth.octave.down")}></dj-button><dj-readout name="octave" ${att("label", "synth.octave")}></dj-readout><dj-button name="up" ${att("label", "synth.octave.up")}></dj-button>
      <dj-knob name="level" ${att("label", "synth.level")} scale="level" default="0.8"></dj-knob><p class="sy-delay" name="delay"></p></div></div>`;
  }

  wire(p) {
    this.bind(p.wave, "wave");
    this.bind(p.cutoff, "cutoff", (/** @type {number} */ v) => (v >= 0.999 ? t("kit.unit.filter.open") : say.lowPass(hzAt(v))));
    this.bind(p.edge, "edge");
    for (const name of ["attack", "decay", "release"]) this.bind(p[name], name, (/** @type {number} */ v) => sayShort(timeOf(v)));
    this.bind(p.sustain, "sustain", (/** @type {number} */ v) => say.share(v));
    this.bind(p.level, "level", say.level);
    this.#shown = NaN;
    this.#keyboard();
    p.keys.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => {
      const { index, on, bare } = e.detail;
      if (on) return this.state.press(index, e.timeStamp);
      if (!bare) return this.state.lift(index);
      // a bare click (a screen reader, a switch or the voice) cannot hold a key: its note is held for half a second
      const n = this.state.notes.get(index);
      setTimeout(() => this.state?.notes.get(index) === n && this.state.lift(index), BARE_NOTE_MS);
    });
    this.waveSf = surface(p.shape);
    this.adsrSf = surface(p.adsr);
    document.addEventListener("keydown", this.#keys);
    document.addEventListener("keyup", this.#keys);
    addEventListener("blur", this.#letGo);
    return [p.wave, [p.cutoff, p.edge], [p.attack, p.decay, p.sustain, p.release], p.keys, [p.down, p.octave, p.up, p.level]];
  }

  unwire() {
    document.removeEventListener("keydown", this.#keys);
    document.removeEventListener("keyup", this.#keys);
    removeEventListener("blur", this.#letGo);
    this.#silence();
  }

  /** The keyboard is made again (the octave) or goes: the keys held, by the computer's keys or by a pointer, are gone with it, so their notes are let go. */
  #silence() {
    this.#letGo();
    for (const [key, n] of this.state?.notes ?? []) if (n.held) this.state.lift(key);
  }

  /** The keys of the octave chosen, each with its note's name, the computer's key that plays it and the colour of its pitch, made again once it is another one; the rest of the module stays, and so does the focus. */
  #keyboard() {
    const { parts: p } = this;
    const { octave } = this.state.controls;
    if (octave === this.#shown) return;
    this.#shown = octave;
    this.#silence();
    p.keys.cells = Array.from({ length: KEYS }, (_x, i) => {
      const note = LOWEST_NOTE + i + 12 * octave;
      return { name: `${NOTE_NAMES[note % 12]}${num(Math.floor(note / 12) - 1)}`, note: keyName(COMPUTER_KEYS[i]), f: axis(hzOfNote(note)) };
    });
    p.keys.list.forEach((/** @type {any} */ c, /** @type {number} */ i) => c.button.toggleAttribute("data-black", BLACK.has(i % 12)));
    p.octave.set(num(octave, { sign: true }));
  }

  /** The page loses the keys (another window): every note held by a computer key is let go. */
  #letGo = () => {
    for (const [k, index] of this.#held) {
      this.state?.lift(index);
      this.parts.keys?.list[index]?.button.toggleAttribute("data-down", false);
      this.#held.delete(k);
    }
  };

  /** The computer's keys play the keyboard while the synth is on the desk and on, by their place. @param {KeyboardEvent} e */
  #keys = (e) => {
    const k = e.code;
    // A key let go always lets its note go, whatever is held with it or has the focus now, and whether the
    // synth is on: a note never sticks.
    if (e.type !== "keydown") {
      const held = this.#held.get(k);
      if (held === undefined) return;
      this.#held.delete(k);
      this.state?.lift(held);
      this.parts.keys.list[held]?.button?.toggleAttribute("data-down", false);
      return;
    }
    const index = COMPUTER_KEYS.indexOf(k);
    const typing = e.target instanceof HTMLElement && e.target.matches("input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]");
    if (index < 0 || typing || e.ctrlKey || e.metaKey || e.altKey || !this.state?.on || !this.isConnected) return;
    e.preventDefault();
    if (e.repeat || this.#held.has(k)) return;
    this.#held.set(k, index);
    this.state.press(index, e.timeStamp);
    this.parts.keys.list[index]?.button?.toggleAttribute("data-down", true);
  };

  press(name) {
    if (name !== "down" && name !== "up") return;
    const o = clamp(this.state.controls.octave + (name === "up" ? 1 : -1), -OCTAVES, OCTAVES);
    if (o === this.state.controls.octave) return;
    this.rig.set(this.state.id, "octave", o);
    this.#keyboard();
    announce(says(this.label, t("synth.octave.said", { v: num(o, { sign: true }) })));
  }

  draw() {
    const { state, parts: p } = this;
    const c = state.controls;
    this.#keyboard(); // the octave may have been set elsewhere (a desk kept, a controller)
    const gate = this.gate(3);
    for (let i = 0; i < KEYS; i += 1) p.keys.light(i, (state.notes.get(i)?.level ?? 0) * (state.on ? 1 : 0) * gate);
    p.cutoff.glow(state.wide, this.gate(1));
    // the wave and the envelope are lights longer than 80 px: they read the calm light (DESIGN.md section 2, Flashing)
    const level = Math.max(state.wide.low, state.wide.mid, state.wide.high) * this.gate(0);
    this.#drawWave(c.wave, level);
    this.#drawEnvelope(c, Math.max(state.wide.low, state.wide.mid, state.wide.high) * this.gate(2));
    // the middle value of the last presses: a browser's clocks give each single one a few milliseconds either way
    const d = state.delays?.length ? [...state.delays].sort((a, b) => a - b)[(state.delays.length - 1) >> 1] : null;
    const text = d == null ? t("synth.delay.none") : t("synth.delay", { time: t("unit.ms", { v: Math.max(0, Math.round(d)) }), n: state.delays.length });
    if (p.delay.textContent !== text) p.delay.textContent = text;
  }

  /** The wave's shape over two periods, its line lit by the synth's sound. @param {string} wave @param {number} level */
  #drawWave(wave, level) {
    const sf = this.waveSf;
    const { ctx, w, h } = sf;
    const key = `${wave}|${Math.round(level * 16)}|${w}|${h}`;
    if (!w || sf.key === key) return;
    sf.key = key;
    ctx.clearRect(0, 0, w, h);
    const shape = (/** @type {number} */ x) => {
      const t = x % 1;
      return wave === "sine" ? Math.sin(2 * Math.PI * t) : wave === "saw" ? 2 * t - 1 : wave === "square" ? (t < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(t - 0.5);
    };
    ctx.strokeStyle = tone("--dj-line");
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.strokeStyle = level > 0.02 ? shade(0.5, level) : tone("--dj-ink-2");
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 200; i += 1) {
      const x = (i / 200) * w;
      ctx[i ? "lineTo" : "moveTo"](x, h / 2 - shape((i / 200) * 2) * (h / 2 - 4));
    }
    ctx.stroke();
  }

  /** The envelope's shape: a note held for a while, then let go. @param {any} c @param {number} level */
  #drawEnvelope(c, level) {
    const sf = this.adsrSf;
    const { ctx, w, h } = sf;
    const key = `${c.attack}|${c.decay}|${c.sustain}|${c.release}|${Math.round(level * 16)}|${w}|${h}`;
    if (!w || sf.key === key) return;
    sf.key = key;
    ctx.clearRect(0, 0, w, h);
    const [a, d, r] = [timeOf(c.attack), timeOf(c.decay), timeOf(c.release)];
    const hold = Math.max(0.3, (a + d) * 0.5);
    const total = a + d + hold + r;
    ctx.strokeStyle = level > 0.02 ? shade(0.5, level) : tone("--dj-ink-2");
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 160; i += 1) {
      const t = (i / 160) * total;
      const held = t < a + d + hold;
      const v = envelopeAt(held ? { age: t, held: true, level: 0 } : { age: t, held: false, level: 0, off: a + d + hold }, c);
      ctx[i ? "lineTo" : "moveTo"]((i / 160) * w, h - 3 - v * (h - 6));
    }
    ctx.stroke();
  }
}

for (const [name, element] of /** @type {const} */ ([["dj-pads", DjPads], ["dj-drums", DjDrums], ["dj-synth", DjSynth]])) {
  if (!customElements.get(name)) customElements.define(name, element);
}

export { PAD_SOUNDS };
