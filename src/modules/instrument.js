// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instrument (0.7; DESIGN.md section 8): it shows its kind (instrument.js) and calls it.
//   <dj-instrument module="instrument">  the sound, chosen from a list by family, with how far a chosen one is and why it
//                              does not play; the surface that fits it, one grid of real keys in four looks: a keyboard, a
//                              grid of notes, strings to strum, drum heads; several fingers at once, sliding from note to
//                              note; Stay in key with the key and the scale, and the chord a guitar's strings hold; Snap;
//                              the octave; Level; who has the computer's keys and the MIDI keyboard (played.js).
// The page brings the sound in (instruments.js); choosing one asks it to start the sound ("pd-start"), since that is a tap.
// The idea: the surface is the instrument's own, and every key of it lights in the colour of its pitch.

import { announce, axis, say } from "@chethandvg/design-system";
import { FAMILY_NAMES, SOUNDS, SOUND_NAMES, isMade, wantAgain } from "../instruments.js";
import { STAYS } from "../instrument.js";
import { SNAPS, hzOfNote } from "../kinds.js";
import { SCALE_NAMES, chordsOf, sayChord, sayRoot, sayScale } from "../scales.js";
import { KEY_CONFIDENCE_MIN } from "../analysis.js";
import { moreKey, moreOf } from "../sheet.js";
import { att, esc, html, joined, num, says, t } from "../text.js";
import { NOTE_NAMES, sayBars, sayBeats } from "../units.js";
import { DjPlayed, keyName } from "./played.js";

/** How long a choice in the list stands before it is loaded (ms): the arrow keys pass over others on their way. */
const CHOOSE_MS = 300;
const options = (/** @type {readonly (readonly [string, string])[]} */ list) => list.map(([value, name]) => `<option value="${esc(value)}">${esc(name)}</option>`).join("");
/** Where a native list joins the module: its label over it, as the Library's fields. */
const field = (/** @type {string} */ name, /** @type {import("../text.js").TextKey} */ label, /** @type {string} */ inner) => `<label class="pd-lib-field in-${name}"><span>${html(label)}</span><select name="${name}">${inner}</select></label>`;

class DjInstrument extends DjPlayed {
  static label = t("instrument.name");
  static ports = "";
  /** The surface shown (instrument.js, surface), and what the lists and lines were last filled for. */
  #surface = /** @type {any} */ (null);
  #listed = "";
  #chords = "";
  /** Of a choice in the list that still stands to be loaded; 0 for none. */
  #timer = 0;

  build() {
    const c = this.state.controls;
    const more = `<dj-choice name="stay" ${att("label", "instrument.stay")}></dj-choice><p class="pd-say" name="fit"></p>
      <div class="pd-two">${field("root", "instrument.root", options(NOTE_NAMES.map((n, i) => [String(i), n])))}${field("scale", "instrument.scale", options(Object.entries(SCALE_NAMES)))}</div>
      <dj-choice name="snap" ${att("label", "instrument.snap")}></dj-choice>
      <dj-knob name="level" ${att("label", "instrument.level")} scale="level" default="0.8"></dj-knob>${this.hands}`;
    return `<div class="pf in"><div class="in-top" name="top"><p class="pd-say" name="say"></p><dj-button name="again" ${att("label", "instrument.again")} hidden></dj-button><progress class="in-bar" name="bar" max="1" ${att("aria-label", "instrument.loading.bar")} hidden></progress></div>
      <dj-choice name="chord" ${att("label", "instrument.chord")} hidden></dj-choice>
      <dj-grid name="keys" ${att("label", "instrument.keys")} mode="pads" slide></dj-grid>
      <div class="pf-foot" name="shift"><dj-button name="down" label="−" ${att("aria", "instrument.octave.down")}></dj-button><label class="in-sound"><span class="dj-sr">${html("instrument.sound")}</span><select name="sound"></select></label><dj-button name="up" label="+" ${att("aria", "instrument.octave.up")}></dj-button>${moreKey(this.label)}</div></div>
      ${moreOf(this.label, `<dj-readout name="octave" ${att("label", "instrument.octave")} value="${esc(num(c.octave, { sign: true }))}"></dj-readout>${more}`)}`;
  }

  wire(p) {
    const { state, rig } = this;
    const words = { off: "instrument.stay.off", deck: "instrument.stay.deck", own: "instrument.stay.own" };
    p.stay.options = STAYS.map((v) => [v, t(/** @type {import("../text.js").TextKey} */ (words[/** @type {keyof typeof words} */ (v)]))]);
    p.snap.options = SNAPS.map((v) => [String(v), v ? (v >= 4 ? sayBars(v / 4) : sayBeats(v)) : t("pads.snap.off")]);
    for (const name of ["stay", "snap", "chord"]) this.bind(p[name], name);
    this.bind(p.level, "level", say.level);
    this.#surface = null;
    this.#listed = this.#chords = "";
    // the native lists: a choice by the pointer gives the keys back to the page, so that the computer's keys play at once
    for (const name of ["sound", "root", "scale"]) {
      const list = p[name];
      let pointed = false;
      list.addEventListener("pointerdown", () => (pointed = true));
      list.addEventListener("keydown", () => (pointed = false));
      list.addEventListener("change", () => {
        const set = () => rig.set(state.id, name, list.value);
        if (name === "sound") {
          clearTimeout(this.#timer);
          this.dispatchEvent(new CustomEvent("pd-start", { bubbles: true })); // the sound may start only from this tap
          rig.keys?.touched(state.id);
          this.#timer = /** @type {any} */ (setTimeout(() => ((this.#timer = 0), set()), pointed ? 0 : CHOOSE_MS));
        } else set();
        if (pointed) list.blur();
      });
    }
    state.told = (/** @type {string} */ text) => announce(says(this.label, text));
    // the recorded ones are listed once the site's list of them is read: the first time an instrument is on the desk
    rig.packs?.read().catch(() => {}).then(() => this.isConnected && this.state && this.#list());
    this.#list();
    this.#face();
    this.wireKeys(p);
    return [[p.sound, p.say], p.keys, [p.stay, p.root, p.scale, p.chord], [p.snap, p.down, p.octave, p.up, p.level]];
  }

  unwire() {
    clearTimeout(this.#timer);
    this.#timer = 0;
    super.unwire();
  }

  keyAt(/** @type {number} */ index) {
    return this.#surface?.cells[index]?.note ?? null;
  }

  cellsOf(/** @type {number} */ key) {
    return (this.#surface?.cells ?? []).flatMap((/** @type {any} */ c, /** @type {number} */ i) => (c.note === key ? [i] : []));
  }

  /** The sounds, by family: the made ones, and the recorded ones this site has (or the one a desk names, wherever it is). */
  #list() {
    const { parts: p, state, rig } = this;
    const recorded = new Set(rig.packs?.list?.packs.map((/** @type {{ id: string }} */ one) => one.id) ?? []);
    const chosen = state.controls.sound;
    const ids = Object.keys(SOUNDS).filter((id) => isMade(id) || recorded.has(id) || id === chosen);
    const listed = ids.join();
    if (listed !== this.#listed) {
      this.#listed = listed;
      const families = Object.entries(FAMILY_NAMES).map(([family, name]) => [name, ids.filter((id) => SOUNDS[id].family === family)]);
      p.sound.innerHTML = `${options([["", t("instrument.sound.none")]])}${families.map(([name, own]) => (own.length ? `<optgroup label="${esc(/** @type {string} */ (name))}">${options(/** @type {string[]} */ (own).map((id) => [id, SOUND_NAMES[id]]))}</optgroup>` : "")).join("")}`;
    }
    if (!this.#timer && p.sound.value !== chosen) p.sound.value = chosen; // not over a choice that is still to be loaded
  }

  /**
   * The surface, made again once it is another one (another sound, octave, key or chord): what is held is let go, and a
   * key that had the focus keeps it. The chords are the key's.
   */
  #face() {
    const { parts: p, state } = this;
    const surface = state.surface();
    const { own, key } = state.tuning();
    const chords = surface.tuned === "chord" ? chordsOf(key ?? own) : [];
    const named = chords.map(sayChord).join("|");
    if (named !== this.#chords) {
      this.#chords = named;
      p.chord.options = chords.map((one, i) => [String(i), sayChord(one)]);
      p.chord.value = String(state.chord());
    }
    p.chord.hidden = !chords.length;
    if (surface === this.#surface) return;
    this.#surface = surface;
    state.silence();
    const had = p.keys.at(document.activeElement);
    Object.assign(p.keys.dataset, { look: surface.look, tuned: surface.tuned ?? "" });
    p.keys.toggleAttribute("data-up", surface.up);
    p.keys.style.setProperty("--n", String(surface.cols || surface.cells.length));
    p.keys.classList.toggle("pd-piano", surface.look === "keys");
    p.keys.cells = surface.cells.map((/** @type {any} */ c, /** @type {number} */ i) => ({ name: c.name, label: c.label, note: c.by && !c.off ? keyName(c.by) : "", f: surface.look === "bars" ? i / Math.max(1, surface.cells.length - 1) : axis(hzOfNote(c.note ?? 60)), off: c.off }));
    surface.cells.forEach((/** @type {any} */ c, /** @type {number} */ i) => p.keys.list[i].button.toggleAttribute("data-black", c.black));
    if (had >= 0) p.keys.list[Math.min(had, p.keys.list.length - 1)].button.focus();
  }

  press(name) {
    const { state, rig } = this;
    if (this.pressKeys(name)) return;
    if (name === "again") {
      this.dispatchEvent(new CustomEvent("pd-start", { bubbles: true }));
      if (rig.sound) wantAgain(state, rig.sound);
      return;
    }
    if (name !== "down" && name !== "up") return;
    const all = state.octaves();
    const to = all[all.indexOf(state.octave()) + (name === "up" ? 1 : -1)];
    if (to === undefined) return announce(says(this.label, t("instrument.octave.end")));
    rig.set(state.id, "octave", to);
    this.#face();
    announce(says(this.label, t("synth.octave.said", { v: num(to, { sign: true }) })));
  }

  /** What the line under the list says: how far the chosen sound is, why it does not play, what is still to do. */
  #said() {
    const { state, rig } = this;
    const { sound } = state.controls;
    const without = rig.packs?.state === "none" ? t("instrument.norecorded") : rig.packs?.state === "away" ? t("instrument.away") : "";
    if (!sound) return joined([t("instrument.choose"), without], "kit.sentences.stopped");
    const name = SOUND_NAMES[sound];
    const { loading, refused, info } = state;
    if (refused) return joined([refused, info && info.id !== sound && t("instrument.still", { name: SOUND_NAMES[info.id] })], "kit.sentences.stopped");
    if (loading) {
      const share = say.share(loading.done ?? 0);
      return loading.step === "make" ? t("instrument.making", { name }) : loading.step === "load" ? t("instrument.handing", { name, share }) : loading.done === null ? t("instrument.asking", { name }) : t("instrument.loading", { name, share });
    }
    if (rig.hosted && info?.id !== sound) return t("instrument.waits.host", { name });
    if (!info) return t("instrument.waits", { name });
    return joined([t(info.credit ? "instrument.on.credit" : "instrument.on", { name }), without], "kit.sentences.stopped");
  }

  /** What the line of Stay in key says. */
  #fit() {
    const { state } = this;
    const surface = this.#surface;
    if (surface?.tuned === "kit") return t("instrument.fit.drums");
    const touch = SOUNDS[state.info?.id]?.touch && t("instrument.touch");
    const { key, from, deck, sure, own } = state.tuning();
    if (from === "own") return joined([t(surface?.tuned === "chord" ? "instrument.fit.tuned" : "instrument.fit.own", { key: sayScale(own) }), touch], "kit.sentences.stopped"); // (a chord sounds whole, also the note a pentatonic leaves out)
    if (from === "deck") return joined([t("instrument.fit.deck", { key: sayScale(key), deck }), sure < KEY_CONFIDENCE_MIN && t("instrument.fit.unsure"), touch], "kit.sentences.stopped");
    const strings = surface?.tuned ? t("instrument.fit.tuned", { key: sayScale(own) }) : "";
    if (state.controls.stay === "deck") return joined([deck ? t("instrument.fit.nokey", { deck }) : t("instrument.fit.nodeck"), strings, touch], "kit.sentences.stopped");
    return joined([strings || t("instrument.fit.all"), touch], "kit.sentences.stopped");
  }

  draw() {
    const { state, parts: p, rig } = this;
    this.#list(); // a desk loaded again, or a list read, may have another sound
    this.#face();
    const gate = this.gate(1);
    this.#surface.cells.forEach((/** @type {any} */ c, /** @type {number} */ i) => p.keys.light(i, (state.notes.get(c.note)?.level ?? 0) * gate));
    const c = state.controls;
    for (const name of ["root", "scale"]) if (p[name].value !== c[name]) p[name].value = c[name];
    if (p.root.scale !== c.scale) {
      p.root.scale = c.scale; // each root is named as its key is, by the decks too: Bb, not A#
      [...p.root.options].forEach((/** @type {HTMLOptionElement} */ option, /** @type {number} */ root) => (option.textContent = sayRoot({ root, scale: c.scale })));
    }
    // the key and the scale are the person's to pick where they are kept to, and where strings are tuned to them
    const picks = c.stay === "own" || (!state.tuning().key && !!this.#surface.tuned && this.#surface.tuned !== "kit");
    for (const name of ["root", "scale"]) p[name].disabled = !picks;
    const one = !!state.info && state.octaves().length < 2; // a drum kit has the drums it has
    if (p.down.hidden !== one) p.down.hidden = p.up.hidden = one;
    p.octave.set(num(state.info ? state.octave() : c.octave, { sign: true }));
    const said = this.#said();
    if (p.say.textContent !== said) p.say.textContent = said;
    p.top.toggleAttribute("data-quiet", !!state.info && !state.loading && !state.refused); // while it plays, its line gives its room to the keys
    const fit = this.#fit();
    if (p.fit.textContent !== fit) p.fit.textContent = fit;
    const again = !!state.refused && !!rig.sound;
    if (!again && p.again.querySelector(":focus-visible")) p.sound.focus(); // the key that was pressed by the keyboard goes: the list it stands for has the focus
    p.again.hidden = !again;
    p.bar.hidden = !state.loading;
    if (state.loading) {
      if (state.loading.done === null) p.bar.removeAttribute("value");
      else p.bar.value = state.loading.done;
    }
  }
}

if (!customElements.get("dj-instrument")) customElements.define("dj-instrument", DjInstrument);
