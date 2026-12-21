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
// Match, in every form and at every level, on a real track's deck, in the deck's last row beside Unload: it brings the
// deck's track to the one loudness every matched track gets (rig.js, matchMove), and its line says what it does to this
// track in decibels, and what holds a quiet track below that loudness (the most Match adds, or its peaks). Until the
// track's loudness is known it cannot be switched on (it is marked disabled, stays a tab stop, and its line and a press
// say why); once on, it stays on for the next tracks.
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
import { KEY_CONFIDENCE_MIN, MOST_READINGS } from "../analysis.js";
import { CUE_POINTS, LOOP_BEATS, MATCH_MAX_BOOST_DB, NUDGE_TAP_MS, beatOf, formOf, matchOf, matchSaid } from "../rig.js";
import { att, esc, html, list, num, says, t } from "../text.js";
import { bpmNumber, sayBpm, sayKey, sayLoopBeats as beats } from "../units.js";
import "./deck.css";

const NUDGES = /** @type {const} */ ({ slower: -1, faster: 1 });
const HOLD_KEYS = new Set([" ", "Enter"]);
/** A Tempo reading is taken once the choice rests this long: arrow keys pass readings on their way, and each would move a playing synced deck. */
const READING_REST_MS = 400;
const key = (name, label, more = "") => `<dj-button name="${name}" label="${esc(label)}" ${more}></dj-button>`;
const barOf = (beat) => Math.floor(beat / BEATS_PER_BAR) + 1;
const FRACTIONS = { 0.25: "¼", 0.5: "½" };
/** The Learn caption of a deck whose track has no beat grid. */
const NO_GRID = t("deck.caption.nogrid");
/** The Tempo reading row's room: a choice of MOST_READINGS keys in the shape of a reading's label, never seen or reached. */
const READING_ROOM = Array.from({ length: MOST_READINGS }, (_, i) => `${i}:000.0`).join("|");
/** What a deck's Keep key says beside it. @param {boolean} on */
export const keepSaid = (on) => t(on ? "deck.keep.on" : "deck.keep.off");
/** The Match line's room: every sentence it may say, never seen, in the line's own place, so the line has one height whatever it says. */
const MATCH_ROOM = /** @type {ReturnType<typeof matchOf>[]} */ ([
  { on: false, db: 0, held: "", why: "" },
  { on: true, db: -88.8, held: "", why: "" },
  { on: true, db: 5.8, held: "", why: "" },
  { on: true, db: 0, held: "", why: "" },
  { on: true, db: MATCH_MAX_BOOST_DB, held: "most", why: "" },
  { on: true, db: 5.8, held: "peaks", why: "" },
  { on: true, db: 0, held: "peaks", why: "" },
  { on: true, db: 0, held: "", why: "track" },
  ...["track", "analysis", "loudness"].map((why) => ({ on: false, db: 0, held: "", why })),
])
  .map((m) => `<span class="dk-room" aria-hidden="true">${esc(matchSaid(m))}</span>`)
  .join("");
/**
 * How much a deck's waveforms are lit by its music, moved on by `dt` seconds: it rises as the deck plays and falls
 * as it stops (in 0.4 s). The deck and the shared strip of waveforms (waves.js) draw with it.
 * @param {number} energy @param {{ on: boolean, deck: { playing: boolean } }} state @param {number} dt
 */
export const energyOf = (energy, state, dt) => follow(energy, state.deck.playing && state.on ? 1 : 0, dt, 0.4, 0.11);

class DjDeck extends DjModule {
  static label = t("deck.name");
  static caption = t("deck.caption");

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
    const room = this.form < 4 ? "" : [NO_GRID, DjDeck.caption].map((text) => `<span class="dk-room" aria-hidden="true">${esc(text)}</span>`).join("");
    return `<p class="dj-m-caption"><span class="dk-said">${esc(this.#captionText())}</span>${room}</p>`;
  }

  // (a track still being analysed keeps the usual words: its grid comes with the analysis, and the caption stands above
  // Play, so a change of its lines would move Play while the track loads)
  #captionText() {
    const { loaded, grid, analysing } = this.state.deck.track;
    if (this.form < 4) return t("deck.caption.simple");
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
      place.format = !deck.grid && !deck.track.sections ? (/** @type {number} */ v) => (deck.track.loaded ? t("deck.place.time", { time: say.time(v), all: say.time(deck.track.seconds) }) : t("deck.notrack")) : place.own;
      place.sync();
    }
    const set = /** @type {HTMLElement | null} */ (this.querySelector(".dk-set-reading"));
    if (!p.reading || !set) return;
    const tempo = deck.track.tempo;
    const readings = tempo?.readings ?? [];
    set.inert = !readings.length; // its room stays: empty and out of reach until there are readings
    const list = readings.map((/** @type {{ bpm: number }} */ r) => bpmNumber(r.bpm)).join(" ");
    if (p.reading.list !== list) {
      // slowest first, so the row reads as a scale; only a new set of readings writes the keys again
      p.reading.list = list;
      p.reading.options = readings.map((/** @type {{ bpm: number }} */ r, /** @type {number} */ i) => [i, bpmNumber(r.bpm)]).sort((/** @type {any} */ a, /** @type {any} */ b) => readings[a[0]].bpm - readings[b[0]].bpm);
    }
    p.reading.value = tempo?.chosen ?? -1;
  }

  // The track's details stand at the top of the deck, in the header of the frame.
  head() {
    const { title, loaded, loading } = this.state.deck.track;
    const name = loading ? t("deck.reading", { title }) : loaded ? title : t("deck.notrack");
    const more = this.form >= 4 ? `<dj-readout name="bpm" ${att("label", "deck.tempo")} ${att("unit", "deck.bpm")} big></dj-readout><dj-readout name="tone" ${att("label", "deck.key")}></dj-readout>` : "";
    return `<div class="dk-info"><p class="dj-m-title dk-title"${loaded ? ' translate="no"' : ' data-quiet=""'}>${esc(name)}</p><dj-readout name="left" ${att("label", "deck.left")} big></dj-readout>${more}</div>`;
  }

  // Written in the order it is read and walked with the Tab key, in every layout: the Tempo fader and
  // its keys, the waveforms, Play and its keys, the ring, the marks.
  build() {
    const form = this.form;
    const full = form >= 4;
    const tempo = !full ? "" : `
      <div class="dk-tempo"><dj-fader name="tempo" ${att("label", "deck.tempo")} scale="tempo" step="0.0125" fine="0.00125" big="0.0625" default="0.5" detent></dj-fader>${key("slower", "−", `glyph ${att("aria", "deck.nudge.slower")}`)}${key("faster", "+", `glyph ${att("aria", "deck.nudge.faster")}`)}</div>`;
    const clock = !full ? "" : `<dj-ring class="dk-ring" name="place" ${att("label", "deck.place")}></dj-ring>`;
    const marks = form < 5 ? "" : `
        <div class="dk-set dk-set-cues"><span class="dj-label" aria-hidden="true">${html("deck.cues")}</span><div class="dk-cuerow"><dj-grid class="dk-cues" name="cues" ${att("label", "deck.cues")}></dj-grid>${key("clear", t("deck.cues.clear"), `toggle lamp ${att("aria", "deck.cues.clear.how")}`)}</div></div>
        <div class="dk-set dk-set-loop"><span class="dj-label" aria-hidden="true">${html("deck.loop")}</span><div class="dk-keys dk-lens" role="group" ${att("aria-label", "deck.loop.length")}>${LOOP_BEATS.map((n, i) => key(`len${i}`, FRACTIONS[n] ?? num(n), `lamp ${att("aria", "deck.loop.beats", { length: beats(n) })}`)).join("")}</div>
          <div class="dk-keys dk-hand" role="group" ${att("aria-label", "deck.loop.hand")}>${key("in", t("deck.loop.in"), `lamp ${att("aria", "deck.loop.in.how")}`)}${key("out", t("deck.loop.out"), att("aria", "deck.loop.out.how"))}${key("half", "÷2", `glyph ${att("aria", "deck.loop.half")}`)}${key("double", "×2", `glyph ${att("aria", "deck.loop.double")}`)}${key("loop", t("deck.loop"), `toggle lamp ${att("aria", "deck.loop.on")}`)}</div>
        </div>`;
    // the part playing and the next one only where the track has named parts (a real track has none)
    const parts = this.state.deck.track.sections ? `<dj-readout name="part" ${att("label", "deck.part")}></dj-readout><dj-readout name="next" ${att("label", "deck.part.next")}></dj-readout>` : "";
    const now = !full ? "" : `<div class="dk-now"><dj-readout name="bar" ${att("label", "deck.bar")}></dj-readout>${parts}</div>`;
    // A deck keeps one height whatever its track, so the rows that only apply to a track are laid out from the first
    // layout, empty and out of reach (inert) until they apply. The tempo's readings (retrack): over a room of as many
    // keys as the analysis can give (MOST_READINGS), so the row takes the same height for four readings as for seven.
    const label = att("label", "deck.reading.choice");
    const reading = !full ? "" : `<div class="dk-set dk-set-reading" inert><dj-choice name="reading" ${label}></dj-choice><dj-choice class="dk-room" ${label} options="${READING_ROOM}" aria-hidden="true" inert></dj-choice></div>`;
    // The deck's last row, where the deck can unload (a real track's deck): Match with its line, and Unload, out of
    // reach while the deck has no track
    const said = `dk-match-${this.state.id.replace(":", "-")}`;
    const match = `${key("match", t("match.name"), `toggle lamp ${att("aria", "match.how")}`)}<p class="dk-match-say" name="matchSay" id="${said}"><span class="dk-said"></span>${MATCH_ROOM}</p>`;
    const more = this.state.deck.unload ? `<div class="dk-more">${match}${key("unload", t("deck.unload"), `${att("aria", "deck.unload.of", { deck: this.label })}${this.state.deck.track.loaded ? "" : " inert"}`)}</div>` : "";
    return `<div class="dk" data-form="${form}">${tempo}
      <div class="dk-main">
        ${full ? `<dj-wave class="dk-wave" name="wave" mode="close"></dj-wave>${this.caption}` : ""}
        <dj-wave class="dk-over" name="over" mode="whole"${full ? "" : " plain slider"}></dj-wave>
        ${full ? "" : this.caption}
        <div class="dk-low">
          <div class="dk-go">${key("play", t("deck.play"), 'size="xl" toggle lamp')}${key("cue", t("deck.cue"), 'size="l" lamp')}${full ? key("sync", t("deck.sync"), 'size="l" toggle lamp') : ""}${form >= 5 ? `${key("keep", t("deck.keep"), "toggle lamp")}<p class="dk-keep-say" name="keepSay">${esc(keepSaid(!!this.state.controls.keep))}</p>` : ""}</div>${clock}${marks}${now}${reading}${more}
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
    this.matched = null; // and draw gives Match its state and its line
    p.match?.button.setAttribute("aria-describedby", p.matchSay.id);
    if (p.reading)
      p.reading.addEventListener("input", () => {
        clearTimeout(this.choosing);
        this.choosing = setTimeout(() => {
          const i = Number(p.reading.value);
          const r = deck.track.tempo?.readings[i];
          if (!r || i === deck.track.tempo.chosen) return;
          this.dispatchEvent(new CustomEvent("pd-tempo", { bubbles: true, detail: { deck: state.id, track: deck.track.id, index: i } }));
          announce(says(this.label, t("deck.reading.chosen", { bpm: sayBpm(r.bpm) })));
        }, READING_REST_MS);
      });
    if (p.tempo) {
      this.bind(p.tempo, "tempo");
      p.tempo.addEventListener("input", () => {
        if (!state.controls.sync) return;
        rig.set(state.id, "sync", false); // a hand on the tempo ends Sync, and says so
        announce(says(this.label, t("deck.sync.off")));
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
      p.cues.cells = Array.from({ length: CUE_POINTS }, (_, i) => ({ name: num(i + 1), label: t("deck.cues.point", { number: i + 1 }) }));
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
    const of = { deck: this.label };
    const tell = (what) => announce(says(this.label, what));
    if (name === "play") {
      if (!state.deck.track.loaded) {
        key.pressed = false;
        return announce(t(state.deck.track.loading ? "deck.still.reading" : "deck.has.notrack", of));
      }
      // the deck's own state decides, not the key's: a key that was off screen when the deck stopped by itself (its
      // track ended, a load) shows the older state until it is drawn again, and a press must not invert that
      state.play(!state.deck.playing);
      key.pressed = state.deck.playing;
      announce(t(state.deck.playing ? "deck.playing" : "deck.paused", of));
    } else if (name === "cue") {
      const did = state.cue();
      if (did) announce(t(did === "back" ? "deck.cue.back" : "deck.cue.set", of));
    } else if (name === "unload") {
      if (!state.deck.track.loaded) return; // (its key is out of reach then; a press that still comes does nothing)
      const title = state.deck.track.title;
      state.deck.unload();
      tell(t("deck.unloaded", { title }));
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
    } else if (name === "sync") state.sync(key.pressed).then((what) => announce(says(this.label, what)));
    else if (name === "keep") {
      // Keep key: within the number of decks this device keeps the key of at once (its settings table)
      if (!state.keepKey(key.pressed)) {
        key.pressed = false;
        tell(t("deck.keep.most", { decks: t("limit.decks", { n: this.rig.keepKeyDecks }) }));
      } else tell(t(key.pressed ? "deck.keep.on.said" : "deck.keep.off.said"));
    } else if (name === "match") {
      // Match: switched on only once the track's loudness is known; the line beside it says what it does, or why not
      if (!state.matching(key.pressed)) key.pressed = false;
      tell(matchSaid(matchOf(state)));
    } else if (name.startsWith("len")) {
      const n = LOOP_BEATS[Number(name.slice(3))];
      tell(state.loopBeats(n) ? t("deck.loop.did.beats", { length: beats(n) }) : t("deck.loop.nogrid"));
    } else if (name === "in") {
      if (state.loopIn()) tell(state.deck.grid ? t("deck.loop.did.in.bar", { number: barOf(state.deck.beat) }) : t("deck.loop.did.in.time", { time: say.time(state.deck.beat) }));
      else announce(t("deck.has.notrack", of));
    } else if (name === "out") {
      const loop = state.loopOut();
      tell(loop ? t("deck.loop.did.on", { length: this.#lengthSaid(loop) }) : t("deck.loop.noin"));
    } else if (name === "half" || name === "double") {
      const loop = state.loopScale(name === "half" ? 0.5 : 2);
      tell(loop ? t("deck.loop.did.scale", { length: this.#lengthSaid(loop) }) : t("deck.loop.none"));
    } else if (name === "loop") {
      const loop = state.loopOn(key.pressed);
      if (!loop) key.pressed = false;
      tell(!loop ? t("deck.loop.none") : loop.on ? t("deck.loop.did.on", { length: this.#lengthSaid(loop) }) : t("deck.loop.did.off"));
    }
  }

  /** A loop's length, said: in beats where the track has a beat grid, else in seconds. @param {{ from: number, to: number }} loop */
  #lengthSaid(loop) {
    const { deck } = this.state;
    const seconds = loop.to - loop.from;
    return deck.grid ? beats((seconds * deck.track.bpm) / 60) : t("deck.loop.seconds", { n: +seconds.toFixed(2) });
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
    const n = i + 1;
    if (!did) return announce(t("deck.has.notrack", { deck: this.label }));
    if (did !== "set") return announce(says(this.label, t("deck.cues.at", { number: n })));
    const beat = beatOf(state.deck, state.cues[i]);
    announce(says(this.label, state.deck.grid ? t("deck.cues.set.bar", { number: n, bar: barOf(beat) }) : t("deck.cues.set.time", { number: n, time: say.time(beat) })));
  }

  clear(i) {
    if (this.state.clearMark(i)) announce(says(this.label, t("deck.cues.cleared", { number: i + 1 })));
  }

  /**
   * Match as it stands, when it changed: its key (marked disabled while it is off and the track's loudness is not
   * known), and its line. A loudness that arrives while Match is on moves the track's level at once, so it is said.
   */
  #match() {
    const { state, parts: p } = this;
    if (!p.match) return;
    const now = matchOf(state);
    const was = this.matched;
    if (was && was.on === now.on && was.db === now.db && was.held === now.held && was.why === now.why) return;
    this.matched = now;
    const line = matchSaid(now);
    p.match.pressed = now.on;
    p.match.button.setAttribute("aria-disabled", String(!now.on && !!now.why));
    p.matchSay.firstElementChild.textContent = line;
    if (was?.on && was.why && now.on && !now.why) announce(says(this.label, line));
  }

  draw(dt) {
    const { state, parts: p } = this;
    const { deck, cues, loop, controls } = state;
    const light = this.gate("displays");
    const loaded = deck.track.loaded;
    this.energy = energyOf(this.energy, state, dt);
    p.over.draw(light, this.energy, state);
    p.left.set(loaded ? t("deck.time.left", { time: say.time(deck.left) }) : "–");
    const ending = loaded && deck.playing && deck.left < 30;
    p.left.notice(ending ? t("deck.ending") : "");
    if (ending !== this.ending && (this.ending = ending)) announce(says(this.label, t("deck.ending.said", { n: 30 })));
    if (deck.ended !== this.ended && (this.ended = deck.ended)) announce(says(this.label, t("deck.ended")));
    if (p.play.pressed !== deck.playing) p.play.pressed = deck.playing;
    p.cue.lamp(loaded && !deck.playing && Math.abs(deck.beat - deck.cue) < 0.01 ? 1 : 0);
    this.#match();
    if (!p.wave) return;

    if (!this.matches('[without~="wave"]')) p.wave.draw(light, this.energy, state); // else the shared strip draws it (waves.js)
    p.place.turn(dt, this.gate("ring"), this.energy);
    if (p.sync.pressed !== !!controls.sync) p.sync.pressed = !!controls.sync;
    // Tempo with one decimal, from the beat grid; without one there is no tempo to show, and it says why.
    // Until the person chooses a reading, it is the analysis's, which can be a related tempo.
    const { track } = deck;
    p.bpm.set(deck.grid ? bpmNumber(deck.bpm) : "–", 300 + Math.round(controls.tempo * 25) * 20); // heavier as it rises
    p.bpm.note(t(!loaded ? "deck.bpm" : !track.analysed ? (track.analysing ? "deck.bpm.analysing" : "deck.bpm.none") : !deck.grid ? "deck.nogrid" : track.tempo.chosen >= 0 ? "deck.bpm" : "deck.bpm.unsure"));
    const shift = 12 * Math.log2(deck.rate); // without Keep key the pitch moves with the tempo
    const tone = track.keyInfo;
    p.tone.set(tone ? sayKey(tone.name) : "–"); // a dash until there is a key, as the tempo has: the read-out keeps its line
    p.tone.note(list([tone && tone.confidence < KEY_CONFIDENCE_MIN ? t("deck.key.unsure") : "", controls.keep ? t("deck.key.kept") : Math.abs(shift) < 0.05 ? "" : t("deck.key.shift", { v: num(shift, { digits: 1, sign: true }) })].filter(Boolean)));
    const { part } = deck;
    if (part && p.part) {
      const left = Math.ceil((part.to - deck.beat) / BEATS_PER_BAR);
      p.over.now(part.name);
      p.part.set(part.name);
      p.next.set(num(left));
      p.next.note(t("deck.part.bars", { n: left }));
    }
    p.bar.set(num(deck.bar));
    p.bar.note(t("deck.bar.of", { n: deck.track.bars }));
    if (!p.cues) return;

    cues.forEach((at, i) => {
      p.cues.light(i, at == null ? 0 : 1);
      p.cues.note(i, at == null ? t("deck.cues.empty") : deck.grid ? t("deck.cues.bar", { number: barOf(beatOf(deck, at)) }) : say.time(at));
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
