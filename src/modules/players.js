// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The players: each shows its kind (kinds.js) and calls it; the sound is
// the engine's (sound.js).
//   <dj-pads module="pads">    sixteen pads (two banks: the built-in sounds, and sounds of the person's own,
//                              each from a file or taken with the microphone: own-take.js),
//                              modes Samples, Cues and Loop roll, Snap, Level. A pad's light is its sound's own
//                              colour and level, fading as the sound fades.
//   <dj-drums module="drums">  sixteen steps by four rows (Kick, Snare, Hat, Clap), each row's name a key that
//                              mutes it, the play column, Play (it is added stopped), patterns 1 to 4, Swing,
//                              Fill, Level, and the desk's tempo the steps keep time with.
//   <dj-synth module="synth">  the wave (sine, saw, square, triangle) drawn, Cutoff and Edge, Attack, Decay,
//                              Sustain and Release with the envelope drawn, a two-octave keyboard that the
//                              computer's keys and a MIDI keyboard play too (played.js, with the instrument), the
//                              octave shift, Level, and the time from a key to its sound as the browser reports it.

import { DjModule, announce, axis, clamp, hzAt, say, shade, surface, tone } from "@chethandvg/design-system";
// The computer's keys for the keyboard's 24 keys, by their place: the engine's list, shared with its instruments.
import { KEY_CODES as COMPUTER_KEYS } from "@chethandvg/web-audio-kit/keys.js";
import { DRUM_PATTERNS, DRUM_ROWS, DRUM_STEPS, KEYS, LOWEST_NOTE, OCTAVES, PADS, PAD_SOUNDS, ROLL_BEATS, deckOfPad, envelopeAt, hzOfNote, plays, timeOf } from "../kinds.js";
import { sayLine } from "../line.js";
import { moreKey, moreOf, notesKey } from "../sheet.js";
import { tabRule } from "../tabs.js";
import { att, choices, esc, html, list, num, says, t } from "../text.js";
import { bpmNumber, fraction, sayBars, sayBeats, sayNote, sayShort } from "../units.js";
import { DjPlayed, keyName } from "./played.js";

/** The pads that set the sound of the person's own: the file picker the "Your sound" key opens. */
const ACCEPT = "audio/*,video/*,.m4a,.aiff,.aif,.flac,.ogg,.opus,.wav,.mp3";

class DjPads extends DjModule {
  static label = t("pads.name");
  static ports = "";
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
    const more = `<dj-choice name="mode" ${att("label", "pads.mode")} ${choices([["samples", "pads.mode.samples"], ["cues", "pads.mode.cues"], ["roll", "pads.mode.roll"]])}></dj-choice>
      <dj-choice name="snap" ${att("label", "pads.snap")}></dj-choice>
      <dj-choice name="bank" ${att("label", "pads.bank")} ${choices([["0", "pads.bank.builtin"], ["1", "pads.bank.own"]])}></dj-choice>
      <div class="pd-two"><dj-button name="own" ${att("label", "pads.own")} ${att("aria", "pads.own.load", { number: this.#own + 1 })}></dj-button><dj-button name="take" ${att("label", "pads.take")} ${att("aria", "pads.take.how")} toggle lamp></dj-button></div>
      <p class="pd-say" name="into">${esc(this.#into)}</p><p class="pd-say" name="takeSay" hidden></p>
      <div class="pd-three" name="made" hidden><dj-button name="hear" ${att("label", "pads.take.hear")}></dj-button><dj-button name="keep" ${att("label", "pads.take.keep")}></dj-button><dj-button name="drop" ${att("label", "pads.take.drop")}></dj-button></div>
      <dj-knob name="level" ${att("label", "pads.level")} scale="level" default="0.8"></dj-knob>${notesKey()}
      <input name="file" type="file" accept="${ACCEPT}" hidden>`;
    return `<div class="pf pp"><dj-grid name="pads" ${att("label", "pads.name")} mode="pads" data-half="0"></dj-grid>
      <div class="pf-foot"><dj-button name="beat" ${att("label", "pads.beat")} ${att("aria", "pads.beat.how")} toggle lamp></dj-button><dj-button name="half" ${att("label", "pads.half")} ${att("aria", "pads.half.how")}></dj-button>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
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
    const faced = `${mode}|${bank}|${own ? state.sounds.slice(PADS).map((/** @type {any} */ s) => s.name).join("|") : this.#decks().join("")}`;
    [this.#mode, this.#bank] = [mode, bank];
    if (faced === this.#faced) return;
    this.#faced = faced;
    p.pads.cells = this.#cells();
    p.own.hidden = p.into.hidden = !own;
  }

  /** The letters of the decks the pads may work: those of the desk, in the visitor mode only the allowed ones. @returns {string[]} */
  #decks() {
    return [...this.rig.modules.values()].filter((m) => m.type === "deck" && this.rig.may(m.id)).map((m) => m.spec.deck);
  }

  /** What each pad shows, by mode: its sound, or its deck's cue point, or its deck's roll length. */
  #cells() {
    const { mode, bank } = this.state.controls;
    const decks = new Set(this.#decks());
    return Array.from({ length: PADS }, (_x, i) => {
      if (mode === "samples") {
        const s = this.state.sounds[+bank * PADS + i];
        // on a guest's desk only the host knows what is on its own pads: never said to be empty (link/mirror.js)
        if (s.mine && this.rig.hosted) return { name: t("pads.pad", { number: i + 1 }), f: s.f };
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
      if (said) sayLine(says(this.label, said));
      else if (latch && this.state.rolling(index)) announce(says(this.label, t("pads.roll.on", { deck: deckOfPad(index) })));
      p.own.button.setAttribute("aria-label", (p.own.text = t("pads.own.load", { number: this.#own + 1 })));
      p.into.textContent = this.#into;
    });
    p.file.addEventListener("change", () => {
      const file = p.file.files?.[0];
      if (file) this.dispatchEvent(new CustomEvent("pd-pad-sound", { bubbles: true, detail: { id: this.state.id, n: PADS + this.#own, file } }));
      p.file.value = "";
    });
    this.#taken = "";
    return [[p.mode, p.snap], p.pads, [p.bank, p.level, p.own, p.take, p.into, p.takeSay, p.made]];
  }

  /** The drum machine that Beat for me plays: the desk's first, wherever it stands. */
  get #beat() {
    return [...(this.rig?.modules.values() ?? [])].find((m) => m.type === "drums");
  }

  press(name, key) {
    const own = this.rig?.own;
    if (name === "beat") {
      if (!this.#beat) this.dispatchEvent(new CustomEvent("pd-add", { bubbles: true, detail: { type: "drums", tucked: true } }));
      const beat = this.#beat;
      if (!beat) return void (key.pressed = false);
      this.dispatchEvent(new CustomEvent("pd-start", { bubbles: true }));
      this.rig.set(beat.id, "play", key.pressed);
      announce(t(key.pressed ? "pads.beat.on" : "pads.beat.off"));
    } else if (name === "half") {
      const { dataset } = this.parts.pads;
      dataset.half = dataset.half === "1" ? "0" : "1";
      announce(t(dataset.half === "1" ? "pads.half.second" : "pads.half.first"));
    } else if (name === "own") this.parts.file.click();
    else if (name === "take") own?.taking && own.id === this.state.id ? own.stop() : own?.record(this.state.id); // inside the press: the browser may ask only then
    else if (name === "hear") own?.hear();
    else if (name === "drop") own?.drop(t("pads.take.dropped"));
    else if (name === "keep") own?.keep(PADS + this.#own, t("pads.take.name", { number: this.#own + 1 }));
  }

  /** What the take says and offers, as last drawn. */
  #taken = "";
  /** The take of a sound of one's own by the microphone (own-take.js): its key with the other one, what it is doing, and once it is made what to do with it. */
  #take() {
    const { state, parts: p } = this;
    const own = this.rig?.own;
    const mine = own?.id === state.id ? own : null;
    const taking = !!mine?.taking;
    const made = mine?.state === "made";
    p.take.hidden = !own || (p.own.hidden && !taking);
    if (p.take.pressed !== taking) p.take.pressed = taking;
    p.take.lamp(taking ? this.gate(2) : 0);
    const seconds = mine?.seconds ?? 0;
    const held = p.take.hidden || taking ? "" : tabRule(this.rig, "own"); // another tab's sound is open
    const said = held || !mine ? held : mine.state === "opening" ? t("input.opening") : mine.state === "recording" ? (seconds ? t("pads.take.long", { time: sayShort(seconds) }) : t("pads.take.waits")) : mine.said;
    const taken = `${made}|${said}`;
    if (taken === this.#taken) return;
    this.#taken = taken;
    if (!made && p.made.contains(document.activeElement)) p.take.button.focus({ preventScroll: true }); // the keys go: the hand stays beside them
    p.made.hidden = !made;
    p.takeSay.hidden = !said;
    p.takeSay.textContent = said;
  }

  draw() {
    const { state, parts: p } = this;
    if (state.controls.mode !== this.#mode || state.controls.bank !== this.#bank) this.#face();
    this.#take();
    const beat = this.#beat;
    const beats = !!beat?.on && !!beat.controls.play;
    if (p.beat.pressed !== beats) p.beat.pressed = beats;
    const gate = this.gate(1);
    const base = state.controls.mode === "samples" ? +state.controls.bank * PADS : -1;
    for (let i = 0; i < PADS; i += 1) p.pads.light(i, base < 0 ? 0 : state.lights[base + i] * gate);
  }
}

class DjDrums extends DjModule {
  /** The play column shown. */
  #now = -2;
  static label = t("drums.name");
  static ports = "";

  build() {
    const mutes = DRUM_ROWS.map((r, i) => `<dj-button name="mute-${i}" label="${esc(r.name)}" ${att("aria", "drums.mute", { sound: r.name })} toggle lamp f="${axis(r.hz).toFixed(3)}"></dj-button>`).join("");
    const more = `<dj-choice name="pattern" ${att("label", "drums.pattern")}></dj-choice>
      <div class="pd-field" role="group" ${att("aria-label", "drums.mutes")}><span class="dj-label" aria-hidden="true">${html("drums.mutes")}</span><div class="pd-four">${mutes}</div></div>
      <dj-knob name="swing" ${att("label", "drums.swing")}></dj-knob><dj-knob name="level" ${att("label", "drums.level")} scale="level" default="0.8"></dj-knob>
      <div class="pd-two"><dj-button name="fill" ${att("label", "drums.fill")} toggle lamp></dj-button><dj-readout name="tempo" ${att("label", "drums.tempo")} ${att("unit", "deck.bpm")}></dj-readout></div>${notesKey()}`;
    return `<div class="pf dm"><dj-choice class="dm-row" name="row" ${att("label", "drums.row")} value="0" options="${esc(DRUM_ROWS.map((r, i) => `${i}:${r.name}`).join("|"))}"></dj-choice>
      <div class="dm-rows"><div class="dm-names" aria-hidden="true">${DRUM_ROWS.map((r) => `<span>${esc(r.name)}</span>`).join("")}</div><dj-grid name="steps" ${att("label", "drums.steps", { sounds: list(DRUM_ROWS.map((r) => r.name)) })} mode="steps" data-row="0"></dj-grid></div>
      <div class="pf-foot"><dj-button name="play" ${att("label", "drums.play")} toggle lamp></dj-button>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
  }

  wire(p) {
    this.bind(p.swing, "swing", (/** @type {number} */ v) => (v ? t("drums.swing.late", { swing: say.share(v), late: say.share(v / 3) }) : t("drums.swing.none")));
    this.bind(p.level, "level", say.level);
    this.bind(p.fill, "fill");
    this.bind(p.play, "play");
    p.play.addEventListener("click", () => this.dispatchEvent(new CustomEvent("pd-start", { bubbles: true })));
    p.row.addEventListener("input", () => (p.steps.dataset.row = p.row.value)); // upright, one drum at a time (frame.css)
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

const BLACK = new Set([1, 3, 6, 8, 10]);

class DjSynth extends DjPlayed {
  static label = t("synth.name");
  static ports = "";
  /** The octave the keyboard shows (#keyboard). */
  #shown = NaN;

  build() {
    const more = `<dj-choice name="wave" ${att("label", "synth.wave")} ${choices([["sine", "synth.wave.sine"], ["saw", "synth.wave.saw"], ["square", "synth.wave.square"], ["triangle", "synth.wave.triangle"]])}></dj-choice>
      <canvas class="sy-wave" name="shape" role="img" ${att("aria-label", "synth.wave.view")}></canvas>
      <dj-knob name="cutoff" ${att("label", "synth.cutoff")} bands="all"></dj-knob><dj-knob name="edge" ${att("label", "synth.edge")}></dj-knob>
      <dj-knob name="attack" ${att("label", "synth.attack")}></dj-knob><dj-knob name="decay" ${att("label", "synth.decay")}></dj-knob><dj-knob name="sustain" ${att("label", "synth.sustain")}></dj-knob><dj-knob name="release" ${att("label", "synth.release")}></dj-knob>
      <canvas class="sy-adsr" name="adsr" role="img" ${att("aria-label", "synth.envelope.view")}></canvas>
      <dj-knob name="level" ${att("label", "synth.level")} scale="level" default="0.8"></dj-knob>${this.hands}<p class="pd-say" name="delay"></p>`;
    return `<div class="pf sy"><dj-grid class="pd-piano" name="keys" ${att("label", "synth.keys")} mode="pads" slide></dj-grid>
      <div class="pf-foot"><dj-button name="down" label="−" ${att("aria", "synth.octave.down")}></dj-button><dj-readout name="octave" ${att("label", "synth.octave")}></dj-readout><dj-button name="up" label="+" ${att("aria", "synth.octave.up")}></dj-button>${moreKey(this.label)}</div></div>${moreOf(this.label, more)}`;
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
    this.wireKeys(p);
    this.waveSf = surface(p.shape);
    this.adsrSf = surface(p.adsr);
    return [p.wave, [p.cutoff, p.edge], [p.attack, p.decay, p.sustain, p.release], p.keys, [p.down, p.octave, p.up, p.level]];
  }

  /** The keys of the octave chosen, each with its note's name, the computer's key that plays it and the colour of its pitch, made again once it is another one; the rest of the module stays, and so does the focus. */
  #keyboard() {
    const { parts: p } = this;
    const { octave } = this.state.controls;
    if (octave === this.#shown) return;
    this.#shown = octave;
    this.state.silence(); // the keyboard is made again: the keys held are gone with it
    p.keys.cells = Array.from({ length: KEYS }, (_x, i) => {
      const note = LOWEST_NOTE + i + 12 * octave;
      return { name: sayNote(note), note: keyName(COMPUTER_KEYS[i]), f: axis(hzOfNote(note)) };
    });
    p.keys.list.forEach((/** @type {any} */ c, /** @type {number} */ i) => c.button.toggleAttribute("data-black", BLACK.has(i % 12)));
    p.octave.set(num(octave, { sign: true }));
  }

  press(name) {
    if (this.pressKeys(name) || (name !== "down" && name !== "up")) return;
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
