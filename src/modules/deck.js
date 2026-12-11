// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The deck (DESIGN.md section 8): <dj-deck module="deck:A">. It shows the rig's deck kind and calls
// it; it makes no sound logic of its own (rig.js lists what the kind offers: play, cue, mark,
// clearMark, loopIn, loopOut, loopScale, and Sync held in controls.sync). Its deck is a real track in
// the engine (sound.js, TrackDeck), or a made-up one on the demo desk (signal.js).
//
// Three forms, from state.spec.form:
//   1  title, time left, a plain whole-track bar (it is the slider for the place), Play, Cue, Unload
//   4  adds the close-up waveform, the Tempo fader with its two nudge keys, tempo and key, Sync, the
//      ring, the part that is playing and how far the next one is
//   5  adds four cue points with a Clear key, Loop (in, out, half, double) and Keep key
// The nudge keys (− and +) bend the speed while they are held (a pointer or Space/Enter held down) and
// let go to the Tempo fader's speed exactly; a click that comes without a press (a screen reader)
// bends it for NUDGE_TAP_MS from the last such click. Tempo and key come from the track's analysis: a
// tempo is "as analysed" until the person chooses one of its readings (Tempo reading: the analysis's
// own, and half, double, 2/3, 3/2, 3/4 and 4/3 of it; the choice goes to the page as "pd-tempo"); an
// uncertain key says so. A new track builds the deck again; its analysis, or another reading, only
// brings the parts that show it up to date, so a held key and the focus stay where they are.
// Three layouts, by the module's own width (deck.css): compact, middle, full. A deck has a side
// (data-side, from its letter: A and C left, B and D right): its Tempo fader stands on the outer
// edge and its sound leaves on the inner one. A desk may write: fill (a cell of a set height: the
// close-up takes what is spare), without="wave" (the desk shows the close-ups in a shared strip).

import { BEATS_PER_BAR, DjModule, announce, follow, say } from "@chethandvg/design-system";
import { AS_ANALYSED, KEY_CONFIDENCE_MIN, UNCERTAIN } from "../analysis.js";
import { NUDGE_TAP_MS } from "../rig.js";
import "./deck.css";

const NUDGES = /** @type {const} */ ({ slower: -1, faster: 1 });
const HOLD_KEYS = new Set([" ", "Enter"]);
/** A Tempo reading is taken once the choice rests this long: arrow keys pass readings on their way, and each would move a playing synced deck. */
const READING_REST_MS = 400;
const key = (name, label, more = "") => `<dj-button name="${name}" label="${label}" ${more}></dj-button>`;
const barOf = (beat) => Math.floor(beat / BEATS_PER_BAR) + 1;
const beats = (n) => (n === 1 ? "1 beat" : n < 1 ? `1/${1 / n} beat` : `${n} beats`);
const esc = (/** @type {string} */ text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

class DjDeck extends DjModule {
  static label = "Deck";
  static caption = "One mark is one beat. What has played is lit; what is to come is not.";

  /** The form, and the track: a new track builds the deck again (its analysis does not: retrack). */
  get key() {
    const track = this.state.deck.track;
    return `${this.state.spec.form ?? 5}|${track.id}|${track.loaded ? 1 : track.loading ? 2 : 0}`;
  }

  get form() {
    return +(this.state.spec.form ?? 5);
  }

  // A deck's sound leaves on its inner side, towards the mixer.
  get ports() {
    return this.getAttribute("ports") ?? (this.dataset.side === "right" ? "out:left" : "out:right");
  }

  // Without the close-up there are no beat marks to speak of; without a beat grid a mark is a second.
  get caption() {
    return `<p class="dj-m-caption">${this.#captionText()}</p>`;
  }

  #captionText() {
    const { loaded, grid } = this.state.deck.track;
    if (this.form < 4) return "What has played is lit; what is to come is not. Tap the bar to go to a place.";
    return loaded && !grid ? "No beat grid: one mark is one second. What has played is lit; what is to come is not." : /** @type {any} */ (this.constructor).caption;
  }

  /** A rebuild keeps the focus on the control of the same name (a new track, say, while a key of the deck has it). */
  render() {
    const at = this.contains(document.activeElement) ? document.activeElement?.closest("[name]")?.getAttribute("name") : null;
    super.render();
    if (at) /** @type {HTMLElement | null} */ (this.querySelector(`[name="${at}"] :is(button, input, [tabindex="0"])`))?.focus();
  }

  /** After the frame's own work (a rebuild when the key changed), the parts that show the track take it as it is now. */
  bindRig(later = false) {
    super.bindRig(later);
    if (this.state && this.built !== undefined) this.#retrack();
  }

  /**
   * The parts that show the track, brought up to date without a rebuild (an analysis arrived, or another
   * reading of its tempo was chosen): the waveforms and the place slider (their length in beats), the
   * caption, how the place is said, and the tempo's readings.
   */
  #retrack() {
    const { state, parts: p } = this;
    const { deck } = state;
    if (this.shown === deck.track) return;
    this.shown = deck.track;
    for (const part of [p.over, p.wave, p.place]) if (part) part.deck = deck;
    const caption = this.querySelector(".dk-main > .dj-m-caption");
    if (caption) caption.textContent = this.#captionText();
    // A track with no beat grid (tempo 60: a "beat" is a second) is placed in minutes and seconds.
    const place = p.over?.place;
    if (place) {
      place.own ??= place.format;
      place.format = !deck.grid && !deck.track.sections ? (/** @type {number} */ v) => (deck.track.loaded ? `${say.time(v)} of ${say.time(deck.track.seconds)}` : "No track") : place.own;
      place.sync();
    }
    const set = /** @type {HTMLElement | null} */ (this.querySelector(".dk-set-reading"));
    if (!p.reading || !set) return;
    const tempo = deck.track.tempo;
    const readings = tempo?.readings ?? [];
    set.hidden = !readings.length;
    const list = readings.map((/** @type {{ bpm: number }} */ r) => r.bpm.toFixed(1)).join(" ");
    if (p.reading.list !== list) {
      // slowest first, so the row reads as a scale; only a new set of readings writes the keys again
      p.reading.list = list;
      p.reading.options = readings.map((/** @type {{ bpm: number }} */ r, /** @type {number} */ i) => [i, r.bpm.toFixed(1)]).sort((/** @type {any} */ a, /** @type {any} */ b) => readings[a[0]].bpm - readings[b[0]].bpm);
    }
    p.reading.value = tempo?.chosen ?? -1;
  }

  // The track's details stand at the top of the deck, in the header of the frame.
  head() {
    const { title, key: tone, loaded, loading } = this.state.deck.track;
    const name = loading ? `Reading ${title}…` : loaded ? title : "No track";
    const more = this.form >= 4 ? `<dj-readout name="bpm" label="Tempo" unit="BPM" big></dj-readout><dj-readout name="tone" label="Key" value="${esc(tone ?? "")}"></dj-readout>` : "";
    return `<div class="dk-info"><p class="dj-m-title dk-title"${loaded ? "" : ' data-quiet=""'}>${esc(name)}</p><dj-readout name="left" label="Time left" big></dj-readout>${more}</div>`;
  }

  // Written in the order it is read and walked with the Tab key, in every layout: the Tempo fader and
  // its keys, the waveforms, Play and its keys, the ring, the marks.
  build() {
    const form = this.form;
    const full = form >= 4;
    const tempo = !full ? "" : `
      <div class="dk-tempo"><dj-fader name="tempo" label="Tempo" scale="tempo" step="0.0125" fine="0.00125" big="0.0625" default="0.5" detent></dj-fader>${key("slower", "−", 'glyph aria="Nudge slower (hold)"')}${key("faster", "+", 'glyph aria="Nudge faster (hold)"')}</div>`;
    const clock = !full ? "" : '<dj-ring class="dk-ring" name="place" label="Place"></dj-ring>';
    const marks = form < 5 ? "" : `
        <div class="dk-set dk-set-cues"><span class="dj-label" aria-hidden="true">Cue points</span><div class="dk-cuerow"><dj-grid class="dk-cues" name="cues" label="Cue points"></dj-grid>${key("clear", "Clear", 'toggle lamp aria="Clear a cue point"')}</div></div>
        <div class="dk-set dk-set-loop"><span class="dj-label" aria-hidden="true">Loop</span><div class="dk-keys" role="group" aria-label="Loop">
          ${key("in", "In", 'lamp aria="Loop in"')}${key("out", "Out", 'toggle lamp aria="Loop out"')}${key("half", "½", 'glyph aria="Halve the loop"')}${key("double", "×2", 'glyph aria="Double the loop"')}
        </div></div>`;
    // the part playing and the next one only where the track has named parts (a real track has none)
    const parts = this.state.deck.track.sections ? '<dj-readout name="part" label="Part"></dj-readout><dj-readout name="next" label="Next part in"></dj-readout>' : "";
    const now = !full ? "" : `<div class="dk-now"><dj-readout name="bar" label="Bar"></dj-readout>${parts}</div>`;
    // the readings of the tempo the analysis offers, shown once there are some (retrack)
    const reading = !full ? "" : '<div class="dk-set dk-set-reading" hidden><dj-choice name="reading" label="Tempo reading (BPM)"></dj-choice></div>';
    const more = this.state.deck.track.loaded && this.state.deck.unload ? `<div class="dk-more">${key("unload", "Unload", `aria="Unload ${this.label}"`)}</div>` : "";
    return `<div class="dk" data-form="${form}">${tempo}
      <div class="dk-main">
        ${full ? `<dj-wave class="dk-wave" name="wave" mode="close"></dj-wave>${this.caption}` : ""}
        <dj-wave class="dk-over" name="over" mode="whole"${full ? "" : " plain slider"}></dj-wave>
        ${full ? "" : this.caption}
        <div class="dk-low">
          <div class="dk-go">${key("play", "Play", 'size="xl" toggle lamp')}${key("cue", "Cue", 'size="l" lamp')}${full ? key("sync", "Sync", 'size="l" toggle lamp') : ""}${form >= 5 ? key("keep", "Keep key", "toggle lamp") : ""}</div>${clock}${marks}${now}${reading}${more}
        </div>
      </div>
    </div>`;
  }

  wire(p) {
    const { state, rig } = this;
    const { deck } = state;
    this.energy = deck.playing && state.on ? 1 : 0;
    this.ending = false;
    this.ended = deck.ended;
    this.shown = null; // new parts: retrack gives them the track
    if (p.reading)
      p.reading.addEventListener("input", () => {
        clearTimeout(this.choosing);
        this.choosing = setTimeout(() => {
          const i = Number(p.reading.value);
          const r = deck.track.tempo?.readings[i];
          if (!r || i === deck.track.tempo.chosen) return;
          this.dispatchEvent(new CustomEvent("pd-tempo", { bubbles: true, detail: { deck: state.id, track: deck.track.id, index: i } }));
          announce(`${this.label}: tempo ${r.bpm.toFixed(1)} BPM, chosen`);
        }, READING_REST_MS);
      });
    if (p.tempo) {
      this.bind(p.tempo, "tempo");
      p.tempo.addEventListener("input", () => {
        if (!state.controls.sync) return;
        rig.set(state.id, "sync", false); // a hand on the tempo ends Sync, and says so
        announce(`${this.label}: Sync off`);
      });
      // A nudge lasts while its key is held: by a pointer, or by Space or Enter held down.
      this.nudging = "";
      for (const [name, way] of Object.entries(NUDGES)) {
        const k = p[name];
        const start = () => {
          if (this.nudging) return;
          clearTimeout(this.tapping);
          this.tapping = 0;
          this.nudging = name;
          this.held = true; // the click that ends this press is no tap
          state.nudge(way);
        };
        const stop = () => {
          if (this.nudging !== name) return;
          this.nudging = "";
          state.nudge(0);
        };
        k.addEventListener("pointerdown", (e) => {
          k.button.setPointerCapture?.(e.pointerId);
          start();
        });
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) k.addEventListener(type, stop);
        k.addEventListener("keydown", (e) => HOLD_KEYS.has(e.key) && !e.repeat && start());
        k.addEventListener("keyup", (e) => HOLD_KEYS.has(e.key) && stop());
        k.addEventListener("focusout", stop);
      }
    }
    if (p.cues) {
      this.bind(p.keep, "keep");
      p.cues.cells = state.cues.map((_, i) => ({ name: String(i + 1), label: `Cue point ${i + 1}` }));
      p.cues.addEventListener("dj-cell", (e) => e.detail.on && this.mark(e.detail.index));
      p.cues.addEventListener("keydown", (e) => (e.key === "Delete" || e.key === "Backspace") && this.clear(p.cues.at(e.target)));
    }
    // The light wakes in the order the deck is read: its displays and the tempo, the keys, the ring.
    const q = (selector) => [...this.querySelectorAll(selector)];
    return { displays: q(".dk-tempo, .dk-over, .dk-wave"), keys: q(".dk-go, .dk-set, .dk-more"), ring: q(".dk-ring") };
  }

  /** The parts go: a nudge still held (or tapped) ends, so the deck never keeps a bent speed. */
  unwire() {
    clearTimeout(this.tapping);
    clearTimeout(this.choosing);
    if (this.nudging || this.tapping) this.state?.nudge?.(0);
    this.nudging = "";
    this.tapping = 0;
  }

  press(name, key) {
    const { state, parts: p } = this;
    const tell = (text) => announce(`${this.label}${text}`);
    if (name === "play") {
      if (!state.deck.track.loaded) {
        key.pressed = false;
        return tell(state.deck.track.loading ? ": the track is still being read" : " has no track. Load one from the track list.");
      }
      tell(state.play(key.pressed) ? " playing" : " paused");
    } else if (name === "cue") {
      const did = state.cue();
      if (did) tell(did === "back" ? " paused at its cue point" : ": cue point set");
    } else if (name === "unload") {
      const title = state.deck.track.title;
      state.deck.unload();
      tell(`: “${title}” unloaded`);
    } else if (name === "slower" || name === "faster") {
      // a click after a press is the end of that press; a click alone (a screen reader) is a short nudge
      if (this.held) this.held = false;
      else if (!this.nudging) {
        state.nudge(NUDGES[name]);
        clearTimeout(this.tapping); // a second tap bends from then on: one timer, started again
        this.tapping = setTimeout(() => {
          this.tapping = 0;
          if (!this.nudging) state.nudge(0);
        }, NUDGE_TAP_MS);
      }
    } else if (name === "sync") state.sync(key.pressed).then((text) => tell(text));
    else if (name === "in") tell(`: loop starts in bar ${barOf(state.loopIn().from)}`);
    else if (name === "out") {
      const loop = state.loopOut();
      tell(`: loop ${loop ? `on, ${beats(loop.to - loop.from)}` : "off"}`);
    } else if (name === "half" || name === "double") {
      const loop = state.loopScale(name === "half" ? 0.5 : 2);
      tell(`: loop of ${beats(loop.to - loop.from)}`);
    }
  }

  /**
   * A cue pad is pressed: an empty one takes the place the music is at; a set one takes the music
   * there. No press of any length deletes one: a cue point is emptied with the Clear key (press
   * Clear, then the point) or with Delete.
   */
  mark(i) {
    const { state, parts: p } = this;
    if (p.clear.pressed && state.cues[i] != null) {
      p.clear.pressed = false;
      this.clear(i);
    } else if (state.mark(i) === "set") announce(`${this.label}: cue point ${i + 1} set in bar ${barOf(state.cues[i])}`);
  }

  clear(i) {
    if (this.state.clearMark(i)) announce(`${this.label}: cue point ${i + 1} cleared`);
  }

  draw(dt) {
    const { state, parts: p } = this;
    const { deck, cues, loop, controls } = state;
    const light = this.gate("displays");
    const loaded = deck.track.loaded;
    this.energy = follow(this.energy, deck.playing && state.on ? 1 : 0, dt, 0.4, 0.11);
    p.over.draw(light, this.energy, state);
    p.left.set(loaded ? `−${say.time(deck.left)}` : "–");
    const ending = loaded && deck.playing && deck.left < 30;
    p.left.notice(ending ? "Ending soon" : "");
    if (ending !== this.ending && (this.ending = ending)) announce(`${this.label}: 30 seconds left`);
    if (deck.ended !== this.ended && (this.ended = deck.ended)) announce(`${this.label}: the track has ended`);
    if (p.play.pressed !== deck.playing) p.play.pressed = deck.playing;
    p.cue.lamp(loaded && !deck.playing && Math.abs(deck.beat - deck.cue) < 0.01 ? 1 : 0);
    if (!p.wave) return;

    p.wave.draw(light, this.energy, state);
    p.place.turn(dt, this.gate("ring"), this.energy);
    if (p.sync.pressed !== !!controls.sync) p.sync.pressed = !!controls.sync;
    // Tempo with one decimal, from the beat grid; without one there is no tempo to show, and it says why.
    // Until the person chooses a reading, it is the analysis's, which can be a related tempo.
    const { track } = deck;
    p.bpm.set(deck.grid ? deck.bpm.toFixed(1) : "–", 300 + Math.round(controls.tempo * 25) * 20); // heavier as it rises
    p.bpm.note(!loaded ? "BPM" : !track.analysed ? (track.analysing ? "BPM: being analysed" : "BPM: not analysed") : !deck.grid ? "no beat grid" : track.tempo.chosen >= 0 ? "BPM" : `BPM, ${AS_ANALYSED}`);
    const shift = 12 * Math.log2(deck.rate); // without Keep key the pitch moves with the tempo
    const tone = track.keyInfo;
    p.tone.set(tone?.name ?? (loaded && track.analysed ? "–" : ""));
    p.tone.note([tone && tone.confidence < KEY_CONFIDENCE_MIN ? UNCERTAIN : "", controls.keep || Math.abs(shift) < 0.05 ? "" : `${shift > 0 ? "+" : "−"}${Math.abs(shift).toFixed(1)} semitones`].filter(Boolean).join(", "));
    const { part } = deck;
    if (part && p.part) {
      const left = Math.ceil((part.to - deck.beat) / BEATS_PER_BAR);
      p.over.now(part.name);
      p.part.set(part.name);
      p.next.set(String(left));
      p.next.note(left === 1 ? "bar" : "bars");
    }
    p.bar.set(String(deck.bar));
    p.bar.note(`of ${deck.track.bars}`);
    if (!p.cues) return;

    cues.forEach((beat, i) => {
      p.cues.light(i, beat == null ? 0 : 1);
      p.cues.note(i, beat == null ? "empty" : `bar ${barOf(beat)}`);
    });
    p.in.lamp(loop ? 1 : 0);
    if (p.out.pressed !== !!loop?.on) p.out.pressed = !!loop?.on;
  }
}

customElements.define("dj-deck", DjDeck);
