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
import { DRUM_ROWS, DRUM_STEPS, KEYS, LOWEST_NOTE, OCTAVES, PADS, PAD_SOUNDS, ROLL_BEATS, deckOfPad, envelopeAt, hzOfNote, plays, timeOf } from "../kinds.js";
import "./players.css";

const esc = (/** @type {string} */ text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const beatsSaid = (/** @type {number} */ b) => (b >= 1 ? `${b} beat` : `1/${1 / b} beat`);

/** The pads that set the sound of the person's own: the file picker the "Your sound" key opens. */
const ACCEPT = "audio/*,video/*,.m4a,.aiff,.aif,.flac,.ogg,.opus,.wav,.mp3";

class DjPads extends DjModule {
  static label = "Pads";
  static caption = "A pad's light is its sound's own colour, fading as the sound fades. Snap holds a hit until the next beat or part of one, so it lands on the beat.";
  /** The pad of the second bank that "Your sound" fills: the one touched last there. */
  #own = 0;

  get key() {
    const c = this.state.controls;
    return `${c.mode}|${c.bank}|${c.mode === "samples" && +c.bank === 1 ? this.state.sounds.slice(PADS).map((/** @type {any} */ s) => s.name).join("|") : ""}`;
  }

  build() {
    return `<div class="pp"><div class="pp-top"><dj-choice name="mode" label="Mode" options="samples:Samples|cues:Cues|roll:Loop roll"></dj-choice>
      <dj-choice name="snap" label="Snap" options="0:Off|0.25:1/4 beat|1:1 beat|4:1 bar"></dj-choice></div>
      <dj-grid name="pads" label="Pads" mode="pads"></dj-grid>${this.caption}
      <div class="pp-foot"><dj-choice name="bank" label="Bank" options="0:Built-in|1:Your sounds"></dj-choice>
      <dj-knob name="level" label="Level" scale="level" default="0.8"></dj-knob>
      <dj-button name="own" label="Your sound" aria="Load a sound of your own into pad ${this.#own + 1} of bank 2"></dj-button>
      <p class="pp-own" name="into">Into pad ${this.#own + 1}, the pad touched last. Files are read on this device and kept for this visit.</p>
      <input name="file" type="file" accept="${ACCEPT}" hidden></div></div>`;
  }

  /** What each pad shows, by mode: its sound, or its deck's cue point, or its deck's roll length. */
  #cells() {
    const { mode, bank } = this.state.controls;
    const decks = new Set([...this.rig.modules.values()].filter((m) => m.type === "deck").map((m) => m.spec.deck));
    return Array.from({ length: PADS }, (_x, i) => {
      if (mode === "samples") {
        const s = this.state.sounds[+bank * PADS + i];
        return s.mine ? { name: s.name ? s.name.slice(0, 10) : "Empty", label: s.name ? `Pad ${i + 1}: ${s.name}` : `Pad ${i + 1}: empty`, f: s.f } : { name: s.name, f: s.f };
      }
      const deck = deckOfPad(i);
      if (!decks.has(deck)) return { name: "", label: `Pad ${i + 1}: no deck ${deck} on this desk`, f: 0.5 };
      const what = mode === "cues" ? `Cue ${(i % 4) + 1}` : beatsSaid(ROLL_BEATS[i % 4]);
      return { name: `${deck} ${mode === "cues" ? (i % 4) + 1 : what.replace(" beat", "")}`, label: `Deck ${deck}, ${mode === "cues" ? what : `loop roll ${what}`}`, f: 0.5 };
    });
  }

  wire(p) {
    for (const name of ["mode", "snap", "bank"]) this.bind(p[name], name);
    this.bind(p.level, "level", say.level);
    p.pads.cells = this.#cells();
    p.own.hidden = p.into.hidden = this.state.controls.mode !== "samples" || +this.state.controls.bank !== 1;
    p.pads.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => {
      const { index, on, bare } = e.detail;
      // A bare click (a screen reader, a switch or the voice) cannot hold a pad: in Loop roll it starts the roll,
      // and the next one stops it.
      const latch = bare && this.state.controls.mode === "roll";
      if (!on) return latch ? undefined : this.state.lift(index);
      if (latch && this.state.rolling(index)) {
        this.state.lift(index);
        return announce(`${this.label}: loop roll of deck ${deckOfPad(index)} stopped`);
      }
      if (this.state.controls.mode === "samples" && +this.state.controls.bank === 1) this.#own = index;
      const said = this.state.press(index);
      if (said) announce(`${this.label}: ${said}`);
      else if (latch && this.state.rolling(index)) announce(`${this.label}: loop roll of deck ${deckOfPad(index)} on until you press the pad again`);
      p.own.text = `Load a sound of your own into pad ${this.#own + 1} of bank 2`;
      p.into.textContent = `Into pad ${this.#own + 1}, the pad touched last. Files are read on this device and kept for this visit.`;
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
    const gate = this.gate(1);
    const base = state.controls.mode === "samples" ? +state.controls.bank * PADS : -1;
    for (let i = 0; i < PADS; i += 1) p.pads.light(i, base < 0 ? 0 : state.lights[base + i] * gate);
  }
}

class DjDrums extends DjModule {
  /** The play column shown. */
  #now = -2;
  static label = "Drum machine";
  static caption = "The play column crosses with the beat; each hit lights in its row's colour. Swing makes every second step late; Fill plays the snare on every step.";

  build() {
    const rows = DRUM_ROWS.map((r, i) => `<dj-button name="mute-${i}" label="${r.name}" aria="Mute ${r.name}" toggle lamp f="${axis(r.hz).toFixed(3)}"></dj-button>`).join("");
    return `<div class="dm"><div class="dm-rows"><div class="dm-names">${rows}</div><dj-grid name="steps" label="Steps: ${DRUM_ROWS.map((r) => r.name).join(", ")}" mode="steps"></dj-grid></div>${this.caption}
      <div class="dm-foot"><dj-button name="play" label="Play" toggle lamp size="l"></dj-button><dj-choice name="pattern" label="Pattern" options="0:1|1:2|2:3|3:4"></dj-choice>
      <dj-knob name="swing" label="Swing"></dj-knob><dj-button name="fill" label="Fill" toggle lamp></dj-button>
      <dj-knob name="level" label="Level" scale="level" default="0.8"></dj-knob>
      <dj-readout name="tempo" label="Tempo" unit="BPM"></dj-readout></div></div>`;
  }

  wire(p) {
    this.bind(p.swing, "swing", (/** @type {number} */ v) => (v ? `${Math.round(v * 100)} % (every second step ${Math.round((v / 3) * 100)} % of a step late)` : "Straight"));
    this.bind(p.level, "level", say.level);
    this.bind(p.fill, "fill");
    this.bind(p.play, "play");
    p.pattern.value = this.state.controls.pattern;
    p.pattern.addEventListener("input", () => {
      this.state.load(+p.pattern.value);
      announce(`${this.label}: pattern ${+p.pattern.value + 1}`);
    });
    p.steps.cells = DRUM_ROWS.flatMap((r) => Array.from({ length: DRUM_STEPS }, (_x, k) => ({ name: "", label: `${r.name}, step ${k + 1}`, f: axis(r.hz) })));
    p.steps.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => this.state.toggle(Math.floor(e.detail.index / DRUM_STEPS), e.detail.index % DRUM_STEPS));
    DRUM_ROWS.forEach((r, i) =>
      p[`mute-${i}`].addEventListener("click", () => {
        const mutes = [...this.state.controls.mutes];
        mutes[i] = p[`mute-${i}`].pressed;
        this.rig.set(this.state.id, "mutes", mutes);
        announce(`${this.label}: ${r.name} ${mutes[i] ? "muted" : "on"}`);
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
    p.tempo.set(rig ? rig.bpm.toFixed(1) : "");
    p.tempo.note(follows ? `from deck ${follows}` : "the desk's own");
  }
}

/** The keys' names, an octave from C. */
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK = new Set([1, 3, 6, 8, 10]);
/**
 * The computer's keys for the keyboard's 24 keys, by their place (KeyboardEvent.code, the same on every layout): the
 * lower octave on the bottom row of letters (Z to M on an English keyboard, S to J between), the upper on the row of
 * Q to U (2 to 7 between). On a German keyboard the key in Z's place types "y" and still plays the lowest key.
 */
export const COMPUTER_KEYS = ["KeyZ", "KeyS", "KeyX", "KeyD", "KeyC", "KeyV", "KeyG", "KeyB", "KeyH", "KeyN", "KeyJ", "KeyM", "KeyQ", "Digit2", "KeyW", "Digit3", "KeyE", "KeyR", "Digit5", "KeyT", "Digit6", "KeyY", "Digit7", "KeyU"];
/** A computer key's name on an English keyboard ("KeyZ" is Z). @param {string} code */
const keyName = (code) => code.replace(/^(Key|Digit)/, "");
/** How long a bare click on a key (a screen reader, a switch) holds its note, in ms. */
const BARE_NOTE_MS = 500;

class DjSynth extends DjModule {
  static label = "Synth";
  static caption = "Every key lights in the colour of its pitch. The computer's keys play it too, by their place on an English keyboard: Z to M with S to J for the lower octave, Q to U with 2 to 7 for the upper.";
  /** @type {Map<string, number>} computer keys held -> keyboard key */
  #held = new Map();

  get key() {
    return `${this.state.controls.octave}`;
  }

  build() {
    return `<div class="sy"><div class="sy-top"><dj-choice name="wave" label="Wave" options="sine:Sine|saw:Saw|square:Square|triangle:Triangle"></dj-choice>
      <canvas class="sy-wave" name="shape" role="img" aria-label="The wave"></canvas></div>
      <div class="sy-knobs"><dj-knob name="cutoff" label="Cutoff" bands="all"></dj-knob><dj-knob name="edge" label="Edge"></dj-knob></div>
      <div class="sy-env"><dj-knob name="attack" label="Attack"></dj-knob><dj-knob name="decay" label="Decay"></dj-knob><dj-knob name="sustain" label="Sustain"></dj-knob><dj-knob name="release" label="Release"></dj-knob>
      <canvas class="sy-adsr" name="adsr" role="img" aria-label="The envelope: attack, decay, sustain and release"></canvas></div>
      <dj-grid name="keys" label="Keyboard, two octaves" mode="pads"></dj-grid>${this.caption}
      <div class="sy-foot"><dj-button name="down" label="Octave down" aria="Octave down"></dj-button><dj-readout name="octave" label="Octave"></dj-readout><dj-button name="up" label="Octave up" aria="Octave up"></dj-button>
      <dj-knob name="level" label="Level" scale="level" default="0.8"></dj-knob><p class="sy-delay" name="delay"></p></div></div>`;
  }

  wire(p) {
    const ms = (/** @type {number} */ v) => {
      const t = timeOf(v);
      return t < 1 ? `${Math.round(t * 1000)} ms` : `${t.toFixed(2)} s`;
    };
    this.bind(p.wave, "wave");
    this.bind(p.cutoff, "cutoff", (/** @type {number} */ v) => (v >= 0.999 ? "Open" : `Low pass ${say.hz(hzAt(v))}`));
    this.bind(p.edge, "edge");
    for (const name of ["attack", "decay", "release"]) this.bind(p[name], name, ms);
    this.bind(p.sustain, "sustain", (/** @type {number} */ v) => `${Math.round(v * 100)} %`);
    this.bind(p.level, "level", say.level);
    const octave = this.state.controls.octave;
    p.keys.cells = Array.from({ length: KEYS }, (_x, i) => {
      const note = LOWEST_NOTE + i + 12 * octave;
      return { name: `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`, note: keyName(COMPUTER_KEYS[i]), f: axis(hzOfNote(note)) };
    });
    p.keys.list.forEach((/** @type {any} */ c, /** @type {number} */ i) => c.button.toggleAttribute("data-black", BLACK.has(i % 12)));
    p.keys.addEventListener("dj-cell", (/** @type {CustomEvent} */ e) => {
      const { index, on, bare } = e.detail;
      if (on) return this.state.press(index, e.timeStamp);
      if (!bare) return this.state.lift(index);
      // a bare click (a screen reader, a switch or the voice) cannot hold a key: its note is held for half a second
      const n = this.state.notes.get(index);
      setTimeout(() => this.state?.notes.get(index) === n && this.state.lift(index), BARE_NOTE_MS);
    });
    p.octave.set(octave > 0 ? `+${octave}` : `${octave}`);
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
    this.#letGo();
    // the keyboard is built again (the octave) or goes: a key held by a pointer is gone with it, so its note is let go
    for (const [key, n] of this.state?.notes ?? []) if (n.held) this.state.lift(key);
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
    this.#letGo();
    this.rig.set(this.state.id, "octave", o);
    announce(`${this.label}: octave ${o > 0 ? `+${o}` : o}`);
  }

  draw() {
    const { state, parts: p } = this;
    const c = state.controls;
    const gate = this.gate(3);
    for (let i = 0; i < KEYS; i += 1) p.keys.light(i, (state.notes.get(i)?.level ?? 0) * (state.on ? 1 : 0) * gate);
    p.cutoff.glow(state.wide, this.gate(1));
    // the wave and the envelope are lights longer than 80 px: they read the calm light (DESIGN.md section 2, Flashing)
    const level = Math.max(state.wide.low, state.wide.mid, state.wide.high) * this.gate(0);
    this.#drawWave(c.wave, level);
    this.#drawEnvelope(c, Math.max(state.wide.low, state.wide.mid, state.wide.high) * this.gate(2));
    // the middle value of the last presses: a browser's clocks give each single one a few milliseconds either way
    const d = state.delays?.length ? [...state.delays].sort((a, b) => a - b)[(state.delays.length - 1) >> 1] : null;
    const text = d == null ? "Key to sound: press a key to measure it" : `Key to sound: ${Math.max(0, Math.round(d))} ms, the middle of the last ${state.delays.length} keys, as this browser reports its output`;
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
