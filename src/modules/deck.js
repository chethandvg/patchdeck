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
//   4  adds the close-up waveform, the Tempo fader with its two keys, tempo and key, Sync, the ring,
//      the part that is playing and how far the next one is
//   5  adds four cue points with a Clear key, Loop (in, out, half, double) and Keep key
// Three layouts, by the module's own width (deck.css): compact, middle, full. A deck has a side
// (data-side, from its letter: A and C left, B and D right): its Tempo fader stands on the outer
// edge and its sound leaves on the inner one. A desk may write: fill (a cell of a set height: the
// close-up takes what is spare), without="wave" (the desk shows the close-ups in a shared strip).

import { BEATS_PER_BAR, DjModule, announce, follow, say } from "@chethandvg/design-system";
import { tempoOf } from "../rig.js";
import "./deck.css";

const STEP = tempoOf(1.001) - 0.5; // a Tempo key moves the fader by 0.1 %
const key = (name, label, more = "") => `<dj-button name="${name}" label="${label}" ${more}></dj-button>`;
const barOf = (beat) => Math.floor(beat / BEATS_PER_BAR) + 1;
const beats = (n) => (n === 1 ? "1 beat" : n < 1 ? `1/${1 / n} beat` : `${n} beats`);
const esc = (/** @type {string} */ text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

class DjDeck extends DjModule {
  static label = "Deck";
  static caption = "One mark is one beat. What has played is lit; what is to come is not.";

  /** The form, and the track: a new track builds the deck again. */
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

  // Without the close-up there are no beat marks to speak of.
  get caption() {
    return this.form >= 4 ? super.caption : '<p class="dj-m-caption">What has played is lit; what is to come is not. Tap the bar to go to a place.</p>';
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
      <div class="dk-tempo"><dj-fader name="tempo" label="Tempo" scale="tempo" step="0.0125" fine="0.00125" big="0.0625" default="0.5" detent></dj-fader>${key("slower", "−", 'glyph aria="Tempo down 0.1 %"')}${key("faster", "+", 'glyph aria="Tempo up 0.1 %"')}</div>`;
    const clock = !full ? "" : '<dj-ring class="dk-ring" name="place" label="Place"></dj-ring>';
    const marks = form < 5 ? "" : `
        <div class="dk-set dk-set-cues"><span class="dj-label" aria-hidden="true">Cue points</span><div class="dk-cuerow"><dj-grid class="dk-cues" name="cues" label="Cue points"></dj-grid>${key("clear", "Clear", 'toggle lamp aria="Clear a cue point"')}</div></div>
        <div class="dk-set dk-set-loop"><span class="dj-label" aria-hidden="true">Loop</span><div class="dk-keys" role="group" aria-label="Loop">
          ${key("in", "In", 'lamp aria="Loop in"')}${key("out", "Out", 'toggle lamp aria="Loop out"')}${key("half", "½", 'glyph aria="Halve the loop"')}${key("double", "×2", 'glyph aria="Double the loop"')}
        </div></div>`;
    const now = !full ? "" : '<div class="dk-now"><dj-readout name="bar" label="Bar"></dj-readout><dj-readout name="part" label="Part"></dj-readout><dj-readout name="next" label="Next part in"></dj-readout></div>';
    const more = this.state.deck.track.loaded && this.state.deck.unload ? `<div class="dk-more">${key("unload", "Unload", `aria="Unload ${this.label}"`)}</div>` : "";
    return `<div class="dk" data-form="${form}">${tempo}
      <div class="dk-main">
        ${full ? `<dj-wave class="dk-wave" name="wave" mode="close"></dj-wave>${this.caption}` : ""}
        <dj-wave class="dk-over" name="over" mode="whole"${full ? "" : " plain slider"}></dj-wave>
        ${full ? "" : this.caption}
        <div class="dk-low">
          <div class="dk-go">${key("play", "Play", 'size="xl" toggle lamp')}${key("cue", "Cue", 'size="l" lamp')}${full ? key("sync", "Sync", 'size="l" toggle lamp') : ""}${form >= 5 ? key("keep", "Keep key", "toggle lamp") : ""}</div>${clock}${marks}${now}${more}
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
    for (const part of [p.over, p.wave, p.place]) if (part) part.deck = deck;
    // A track with no beat grid yet (tempo 60: a "beat" is a second) is placed in minutes and seconds.
    const place = p.over?.place;
    if (place && deck.track.bpm === 60 && !deck.track.sections) {
      place.format = (v) => (deck.track.loaded ? `${say.time((v * 60) / deck.track.bpm)} of ${say.time(deck.track.seconds)}` : "No track");
      place.sync();
    }
    if (p.tempo) {
      this.bind(p.tempo, "tempo");
      p.tempo.addEventListener("input", () => {
        if (!state.controls.sync) return;
        rig.set(state.id, "sync", false); // a hand on the tempo ends Sync, and says so
        announce(`${this.label}: Sync off`);
      });
      this.bind(p.sync, "sync");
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
    } else if (name === "slower" || name === "faster") p.tempo.set(p.tempo.value + (name === "faster" ? STEP : -STEP));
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
    p.bpm.set(deck.bpm.toFixed(1), 300 + Math.round(controls.tempo * 25) * 20); // heavier as it rises
    const shift = 12 * Math.log2(deck.rate); // without Keep key the pitch moves with the tempo
    p.tone.note(controls.keep || Math.abs(shift) < 0.05 ? "" : `${shift > 0 ? "+" : "−"}${Math.abs(shift).toFixed(1)} semitones`);
    const { part } = deck;
    if (part) {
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
