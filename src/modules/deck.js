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
//   5  adds eight cue points with a Clear key; Loop: lengths of 1/4 to 16 beats from the beat grid, a loop
//      by hand (In, Out), halve (÷2), double (×2) and Loop (leave it, or go back into it); and Keep key,
//      its state said in words beside it. Every key works by keys, a mouse and a finger (the kit's keys
//      and grid); a cue point is emptied with Clear then the point, or with Delete on it, never by a press.
// The nudge keys (− and +) bend the speed while they are held (a pointer or Space/Enter held down) and
// let go to the Tempo fader's speed exactly; a click that comes without a press (a screen reader)
// bends it for NUDGE_TAP_MS from the last such click. Tempo and key come from the track's analysis: a
// tempo is "as analysed" until the person chooses one of its readings (Tempo reading: the analysis's
// own, and half, double, 2/3, 3/2, 3/4 and 4/3 of it; the choice goes to the page as "pd-tempo"); an
// uncertain key says so. A new track builds the deck again; its analysis, or another reading, only
// brings the parts that show it up to date, so a held key and the focus stay where they are.
// A deck keeps one height whatever its track (none, one being read or analysed, one with four readings or seven), so
// that nothing under it or beside it moves: its title, read-outs and rows keep their layout whatever they say, and the
// Unload key and the Tempo reading row stand from the first layout, empty and out of reach (inert) until they apply.
// Three layouts, by the module's own width (deck.css): compact, middle, full. A deck has a side
// (data-side, from its letter: A and C left, B and D right): its Tempo fader stands on the outer
// edge and its sound leaves on the inner one. A desk may write: fill (a cell of a set height: the
// close-up takes what is spare), without="wave" (the desk shows the close-ups in a shared strip).

import { BEATS_PER_BAR, DjModule, announce, follow, say } from "@chethandvg/design-system";
import { AS_ANALYSED, KEY_CONFIDENCE_MIN, MOST_READINGS, UNCERTAIN } from "../analysis.js";
import { CUE_POINTS, LOOP_BEATS, NUDGE_TAP_MS, beatOf, formOf } from "../rig.js";
import "./deck.css";

const NUDGES = /** @type {const} */ ({ slower: -1, faster: 1 });
const HOLD_KEYS = new Set([" ", "Enter"]);
/** A Tempo reading is taken once the choice rests this long: arrow keys pass readings on their way, and each would move a playing synced deck. */
const READING_REST_MS = 400;
const key = (name, label, more = "") => `<dj-button name="${name}" label="${label}" ${more}></dj-button>`;
const barOf = (beat) => Math.floor(beat / BEATS_PER_BAR) + 1;
const beats = (n) => (n === 1 ? "1 beat" : n < 1 && Number.isInteger(1 / n) ? `1/${1 / n} beat` : `${+n.toFixed(2)} beats`);
const FRACTIONS = { 0.25: "¼", 0.5: "½" };
/** The Learn caption of a deck whose track has no beat grid. */
const NO_GRID = "No beat grid: one mark is one second. What has played is lit; what is to come is not.";
/** The Tempo reading row's room: a choice of MOST_READINGS keys in the shape of a reading's label, never seen or reached. */
const READING_ROOM = Array.from({ length: MOST_READINGS }, (_, i) => `${i}:000.0`).join("|");
/** What a deck's Keep key says beside it. @param {boolean} on */
export const keepSaid = (on) => (on ? "Key kept: the pitch stays as recorded at any tempo" : "Key moves with the tempo, as a record does");
const esc = (/** @type {string} */ text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/**
 * How much a deck's waveforms are lit by its music, moved on by `dt` seconds: it rises as the deck plays and falls
 * as it stops (in 0.4 s). The deck and the shared strip of waveforms (waves.js) draw with it.
 * @param {number} energy @param {{ on: boolean, deck: { playing: boolean } }} state @param {number} dt
 */
export const energyOf = (energy, state, dt) => follow(energy, state.deck.playing && state.on ? 1 : 0, dt, 0.4, 0.11);

class DjDeck extends DjModule {
  static label = "Deck";
  static caption = "One mark is one beat. What has played is lit; what is to come is not.";

  /** The form, and the track: a new track builds the deck again (its analysis does not: retrack). */
  get key() {
    const track = this.state.deck.track;
    return `${formOf(this.state.spec)}|${track.id}|${track.loaded ? 1 : track.loading ? 2 : 0}`;
  }

  get form() {
    return formOf(this.state.spec);
  }

  // A deck's sound leaves on its inner side, towards the mixer.
  get ports() {
    return this.getAttribute("ports") ?? (this.dataset.side === "right" ? "out:left" : "out:right");
  }

  // Without the close-up there are no beat marks to speak of; without a beat grid a mark is a second. With the close-up
  // the caption also holds, unseen in the same place, each sentence it may say, so that a track without a grid adds no
  // line to it (a deck keeps one height whatever its track).
  get caption() {
    const room = this.form < 4 ? "" : [NO_GRID, DjDeck.caption].map((text) => `<span class="dk-room" aria-hidden="true">${text}</span>`).join("");
    return `<p class="dj-m-caption"><span class="dk-said">${this.#captionText()}</span>${room}</p>`;
  }

  // (a track still being analysed keeps the usual words: its grid comes with the analysis, and the caption stands above
  // Play, so a change of its lines would move Play while the track loads)
  #captionText() {
    const { loaded, grid, analysing } = this.state.deck.track;
    if (this.form < 4) return "What has played is lit; what is to come is not. Tap the bar to go to a place.";
    return loaded && !grid && !analysing ? NO_GRID : DjDeck.caption;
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
    const caption = this.querySelector(".dk-main > .dj-m-caption > .dk-said");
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
    set.inert = !readings.length; // its room stays: empty and out of reach until there are readings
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
        <div class="dk-set dk-set-cues"><span class="dj-label" aria-hidden="true">Cue points</span><div class="dk-cuerow"><dj-grid class="dk-cues" name="cues" label="Cue points"></dj-grid>${key("clear", "Clear", 'toggle lamp aria="Clear a cue point: press Clear, then the point"')}</div></div>
        <div class="dk-set dk-set-loop"><span class="dj-label" aria-hidden="true">Loop</span><div class="dk-keys dk-lens" role="group" aria-label="Loop length">${LOOP_BEATS.map((n, i) => key(`len${i}`, FRACTIONS[n] ?? String(n), `lamp aria="Loop ${beats(n)}"`)).join("")}</div>
          <div class="dk-keys dk-hand" role="group" aria-label="Loop by hand">${key("in", "In", 'lamp aria="Loop in: its start here"')}${key("out", "Out", 'aria="Loop out: its end here"')}${key("half", "÷2", 'glyph aria="Halve the loop"')}${key("double", "×2", 'glyph aria="Double the loop"')}${key("loop", "Loop", 'toggle lamp aria="Loop on"')}</div>
        </div>`;
    // the part playing and the next one only where the track has named parts (a real track has none)
    const parts = this.state.deck.track.sections ? '<dj-readout name="part" label="Part"></dj-readout><dj-readout name="next" label="Next part in"></dj-readout>' : "";
    const now = !full ? "" : `<div class="dk-now"><dj-readout name="bar" label="Bar"></dj-readout>${parts}</div>`;
    // A deck keeps one height whatever its track, so the rows that only apply to a track are laid out from the first
    // layout, empty and out of reach (inert) until they apply. The tempo's readings (retrack): over a room of as many
    // keys as the analysis can give (MOST_READINGS), so the row takes the same height for four readings as for seven.
    const label = "Tempo reading (BPM)";
    const reading = !full ? "" : `<div class="dk-set dk-set-reading" inert><dj-choice name="reading" label="${label}"></dj-choice><dj-choice class="dk-room" label="${label}" options="${READING_ROOM}" aria-hidden="true" inert></dj-choice></div>`;
    // Unload, where the deck can unload (a real track's deck): out of reach while the deck has no track
    const more = this.state.deck.unload ? `<div class="dk-more"${this.state.deck.track.loaded ? "" : " inert"}>${key("unload", "Unload", `aria="Unload ${this.label}"`)}</div>` : "";
    return `<div class="dk" data-form="${form}">${tempo}
      <div class="dk-main">
        ${full ? `<dj-wave class="dk-wave" name="wave" mode="close"></dj-wave>${this.caption}` : ""}
        <dj-wave class="dk-over" name="over" mode="whole"${full ? "" : " plain slider"}></dj-wave>
        ${full ? "" : this.caption}
        <div class="dk-low">
          <div class="dk-go">${key("play", "Play", 'size="xl" toggle lamp')}${key("cue", "Cue", 'size="l" lamp')}${full ? key("sync", "Sync", 'size="l" toggle lamp') : ""}${form >= 5 ? `${key("keep", "Keep key", "toggle lamp")}<p class="dk-keep-say" name="keepSay">${keepSaid(!!this.state.controls.keep)}</p>` : ""}</div>${clock}${marks}${now}${reading}${more}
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
      p.keep.pressed = !!state.controls.keep;
      p.cues.cells = Array.from({ length: CUE_POINTS }, (_, i) => ({ name: String(i + 1), label: `Cue point ${i + 1}` }));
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
      // the deck's own state decides, not the key's: a key that was off screen when the deck stopped by itself (its
      // track ended, a load) shows the older state until it is drawn again, and a press must not invert that
      state.play(!state.deck.playing);
      key.pressed = state.deck.playing;
      tell(state.deck.playing ? " playing" : " paused");
    } else if (name === "cue") {
      const did = state.cue();
      if (did) tell(did === "back" ? " paused at its cue point" : ": cue point set");
    } else if (name === "unload") {
      if (!state.deck.track.loaded) return; // (its key is out of reach then; a press that still comes does nothing)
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
    else if (name === "keep") {
      // Keep key: within the number of decks this device keeps the key of at once (its settings table)
      if (!state.keepKey(key.pressed)) {
        key.pressed = false;
        tell(`: Keep key stays off. This device keeps the key of ${this.rig.keepKeyDecks === 1 ? "one deck" : `${this.rig.keepKeyDecks} decks`} at once; switch it off on another deck first`);
      } else tell(key.pressed ? ": Keep key on. The key stays as recorded at any tempo" : ": Keep key off. The pitch moves with the tempo");
    } else if (name.startsWith("len")) {
      const n = LOOP_BEATS[Number(name.slice(3))];
      tell(state.loopBeats(n) ? `: loop of ${beats(n)} on` : ": loop lengths need a beat grid. Set a loop by hand with In and Out");
    } else if (name === "in") {
      tell(state.loopIn() ? `: loop starts ${this.#placeSaid(state.deck.beat)}. Press Out at its end` : " has no track. Load one from the track list.");
    } else if (name === "out") {
      const loop = state.loopOut();
      tell(loop ? `: loop on, ${this.#lengthSaid(loop)}` : ": press In first, at the loop's start, then Out after it");
    } else if (name === "half" || name === "double") {
      const loop = state.loopScale(name === "half" ? 0.5 : 2);
      tell(loop ? `: loop of ${this.#lengthSaid(loop)}` : ": no loop yet. Choose a length, or set one with In and Out");
    } else if (name === "loop") {
      const loop = state.loopOn(key.pressed);
      if (!loop) key.pressed = false;
      tell(!loop ? ": no loop yet. Choose a length, or set one with In and Out" : loop.on ? `: loop on, ${this.#lengthSaid(loop)}` : ": loop off, the music plays on");
    }
  }

  /** A place in the deck's beats, said: in a bar where the track has a beat grid, else as a time. @param {number} beat */
  #placeSaid(beat) {
    const { deck } = this.state;
    return deck.grid ? `in bar ${barOf(beat)}` : `at ${say.time(Math.max(0, beat))}`;
  }

  /** A loop's length, said: in beats where the track has a beat grid, else in seconds. @param {{ from: number, to: number }} loop */
  #lengthSaid(loop) {
    const { deck } = this.state;
    const seconds = loop.to - loop.from;
    return deck.grid ? beats((seconds * deck.track.bpm) / 60) : `${+seconds.toFixed(2)} seconds`;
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
      return;
    }
    const did = state.mark(i);
    if (!did) announce(`${this.label} has no track. Load one from the track list.`);
    else if (did === "set") announce(`${this.label}: cue point ${i + 1} set ${this.#placeSaid(beatOf(state.deck, state.cues[i]))}`);
    else announce(`${this.label}: at cue point ${i + 1}`);
  }

  clear(i) {
    if (this.state.clearMark(i)) announce(`${this.label}: cue point ${i + 1} cleared`);
  }

  draw(dt) {
    const { state, parts: p } = this;
    const { deck, cues, loop, controls } = state;
    const light = this.gate("displays");
    const loaded = deck.track.loaded;
    this.energy = energyOf(this.energy, state, dt);
    p.over.draw(light, this.energy, state);
    p.left.set(loaded ? `−${say.time(deck.left)}` : "–");
    const ending = loaded && deck.playing && deck.left < 30;
    p.left.notice(ending ? "Ending soon" : "");
    if (ending !== this.ending && (this.ending = ending)) announce(`${this.label}: 30 seconds left`);
    if (deck.ended !== this.ended && (this.ended = deck.ended)) announce(`${this.label}: the track has ended`);
    if (p.play.pressed !== deck.playing) p.play.pressed = deck.playing;
    p.cue.lamp(loaded && !deck.playing && Math.abs(deck.beat - deck.cue) < 0.01 ? 1 : 0);
    if (!p.wave) return;

    if (!this.matches('[without~="wave"]')) p.wave.draw(light, this.energy, state); // else the shared strip draws it (waves.js)
    p.place.turn(dt, this.gate("ring"), this.energy);
    if (p.sync.pressed !== !!controls.sync) p.sync.pressed = !!controls.sync;
    // Tempo with one decimal, from the beat grid; without one there is no tempo to show, and it says why.
    // Until the person chooses a reading, it is the analysis's, which can be a related tempo.
    const { track } = deck;
    p.bpm.set(deck.grid ? deck.bpm.toFixed(1) : "–", 300 + Math.round(controls.tempo * 25) * 20); // heavier as it rises
    p.bpm.note(!loaded ? "BPM" : !track.analysed ? (track.analysing ? "BPM: being analysed" : "BPM: not analysed") : !deck.grid ? "no beat grid" : track.tempo.chosen >= 0 ? "BPM" : `BPM, ${AS_ANALYSED}`);
    const shift = 12 * Math.log2(deck.rate); // without Keep key the pitch moves with the tempo
    const tone = track.keyInfo;
    p.tone.set(tone?.name ?? "–"); // a dash until there is a key, as the tempo has: the read-out keeps its line
    p.tone.note([tone && tone.confidence < KEY_CONFIDENCE_MIN ? UNCERTAIN : "", controls.keep ? "kept" : Math.abs(shift) < 0.05 ? "" : `${shift > 0 ? "+" : "−"}${Math.abs(shift).toFixed(1)} semitones`].filter(Boolean).join(", "));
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

    cues.forEach((at, i) => {
      p.cues.light(i, at == null ? 0 : 1);
      p.cues.note(i, at == null ? "empty" : deck.grid ? `bar ${barOf(beatOf(deck, at))}` : say.time(at));
    });
    // the length keys light the loop's length (one chosen from the grid); In is lit while a start waits for Out
    const chosen = loop?.on ? loop.beats : null;
    LOOP_BEATS.forEach((n, i) => p[`len${i}`].lamp(chosen === n ? 1 : 0));
    p.in.lamp(loop && !loop.on && loop.to === loop.from ? 1 : 0);
    if (p.loop.pressed !== !!loop?.on) p.loop.pressed = !!loop?.on;
    const keep = !!controls.keep;
    if (p.keep.pressed !== keep) p.keep.pressed = keep;
    if (p.keepSay.said !== keep) p.keepSay.textContent = keepSaid((p.keepSay.said = keep));
  }
}

customElements.define("dj-deck", DjDeck);
