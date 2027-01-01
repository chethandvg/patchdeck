// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A song on the desk: <dj-deck module="deck:A">. It shows the rig's deck kind and calls it; it makes no sound logic of its own
// (rig.js lists what the kind offers: play, cue, mark, clearMark, loopIn, loopOut, loopScale, and Same beat held in
// controls.sync). Its deck is a real track in the engine (sound.js, TrackDeck), or a made-up one on the demo desk (signal.js).
// Its face, always in sight with the songs: the letter, the title and the time left, Play, the music as it comes (the close-up),
// and two keys, Bass (the strip's Low cut: the one key that matters most when two songs meet) and More. Without a song it says
// Pick a song. More is a sheet of four pages (sheet.js):
//   Sound    the deck's strip (strip.js), which the frame puts there
//   Speed    the speed, the two keys that bend it while they are held, Same beat, Keep the key, Same loudness, the tempo read
//   Repeat   lengths of 1/4 to 16 beats from the beat grid, a loop by hand (In, Out), halve, double, and on or off
//   Marks    the whole song (a slider for the place in it), eight marks with Clear, and the start mark (cue)
// On a page with room the whole song stands on the face instead (data-roomy, frame.css).
// Same loudness brings the deck's track to the one loudness every such track gets (rig.js, matchMove); its line says what it does
// in decibels, and what holds a quiet track below that loudness. Until the track's loudness is known it cannot be switched on (it
// is marked disabled, stays a tab stop, and its line and a press say why); once on, it stays on for the next tracks.
// The keys − and + bend the speed while they are held (a pointer or Space/Enter held down) and let go to the slider's speed
// exactly; a click that comes without a press (a screen reader) bends it for NUDGE_TAP_MS from the last such click. Tempo and key
// come from the track's analysis: a tempo is "as analysed" until the person chooses one of its readings; an uncertain key says so.
// The deck is built once. A new track, its analysis, or another reading only brings the parts that show it up to date (retrack),
// so an open sheet, a held key and the focus stay where they are.

import { BEATS_PER_BAR, DjModule, announce, follow, say } from "@chethandvg/design-system";
import { KEY_CONFIDENCE_MIN } from "../analysis.js";
import { icon } from "../icons.js";
import { sayLine } from "../line.js";
import { CUE_POINTS, LOOP_BEATS, MATCH_MAX_BOOST_DB, NUDGE_TAP_MS, beatOf, matchOf, matchSaid } from "../rig.js";
import { moreKey, pagesOf, sheetOf } from "../sheet.js";
import { att, esc, html, list, num, says, t } from "../text.js";
import { bpmNumber, sayBpm, sayKey, sayLoopBeats as beats } from "../units.js";
import { holdKey } from "./hold.js";

const NUDGES = /** @type {const} */ ({ slower: -1, faster: 1 });
/** A Tempo reading is taken once the choice rests this long: arrow keys pass readings on their way, and each would move a playing synced deck. */
const READING_REST_MS = 400;
const key = (name, label, more = "") => `<dj-button name="${name}" label="${esc(label)}" ${more}></dj-button>`;
const barOf = (beat) => Math.floor(beat / BEATS_PER_BAR) + 1;
const FRACTIONS = { 0.25: "¼", 0.5: "½" };
/** What a deck's Keep key says beside it. @param {boolean} on */
export const keepSaid = (on) => t(on ? "deck.keep.on" : "deck.keep.off");
/**
 * How much a deck's waveforms are lit by its music, moved on by `dt` seconds: it rises as the deck plays and falls
 * as it stops (in 0.4 s). Its waveforms draw with it.
 * @param {number} energy @param {{ on: boolean, deck: { playing: boolean } }} state @param {number} dt
 */
const energyOf = (energy, state, dt) => follow(energy, state.deck.playing && state.on ? 1 : 0, dt, 0.4, 0.11);

class DjDeck extends DjModule {
  static label = t("deck.name");
  static ports = "";

  /** The EQ of this deck's strip, whose Low cut the key Bass works. */
  get #eq() {
    return this.rig?.get(`eq:${this.state.spec.deck}`);
  }

  /** After the frame's own work (a rebuild when the key changed), the parts that show the track take it as it is now. */
  bindRig(later = false) {
    super.bindRig(later);
    if (this.state && this.built !== undefined) this.#retrack();
  }

  /**
   * The parts that show the track, brought up to date without a rebuild (an analysis arrived, or another
   * reading of its tempo was chosen): the waveforms and the place slider (their length in beats), the
   * title, how the place is said, and the tempo's readings.
   */
  #retrack() {
    const { state, parts: p } = this;
    const { deck } = state;
    if (this.shown === deck.track) return;
    this.shown = deck.track;
    for (const part of [p.over, p.wave]) part.deck = deck;
    const { title, loaded, loading } = deck.track;
    const name = loading ? t("deck.reading", { title }) : loaded ? title : t("deck.notrack");
    p.title.textContent = name;
    if (loaded) p.title.setAttribute("translate", "no");
    else p.title.removeAttribute("translate");
    p.title.title = loaded ? title : "";
    const head = /** @type {HTMLElement} */ (p.more.querySelector("h2"));
    head.textContent = says(this.label, name);
    head.setAttribute("translate", "no"); // it may be as long as a song's name is
    this.toggleAttribute("data-nosong", !loaded && !loading);
    // A track with no beat grid (tempo 60: a "beat" is a second) is placed in minutes and seconds.
    const place = p.over?.place;
    if (place) {
      place.own ??= place.format;
      place.format = !deck.grid && !deck.track.sections ? (/** @type {number} */ v) => (deck.track.loaded ? t("deck.place.time", { time: say.time(v), all: say.time(deck.track.seconds) }) : t("deck.notrack")) : place.own;
      place.sync();
    }
    const tempo = deck.track.tempo;
    const readings = tempo?.readings ?? [];
    p.reading.hidden = !readings.length;
    const list = readings.map((/** @type {{ bpm: number }} */ r) => bpmNumber(r.bpm)).join(" ");
    if (p.reading.list !== list) {
      // slowest first, so the row reads as a scale; only a new set of readings writes the keys again
      p.reading.list = list;
      p.reading.options = readings.map((/** @type {{ bpm: number }} */ r, /** @type {number} */ i) => [i, bpmNumber(r.bpm)]).sort((/** @type {any} */ a, /** @type {any} */ b) => readings[a[0]].bpm - readings[b[0]].bpm);
    }
    p.reading.value = tempo?.chosen ?? -1;
  }

  build() {
    const two = (/** @type {string} */ body) => `<div class="pd-two">${body}</div>`;
    const sound = `<div class="pd-strip"></div>`;
    const speed = `<div class="dk-tempo"><dj-fader name="tempo" ${att("label", "deck.tempo")} scale="tempo" flat step="0.0125" fine="0.00125" big="0.0625" default="0.5" detent></dj-fader>${key("slower", "−", `glyph ${att("aria", "deck.nudge.slower")}`)}${key("faster", "+", `glyph ${att("aria", "deck.nudge.faster")}`)}</div>
      ${two(key("sync", t("deck.sync"), "toggle lamp") + key("keep", t("deck.keep"), "toggle lamp"))}<p class="pd-say" name="keepSay"></p>
      ${two(key("match", t("match.name"), `toggle lamp ${att("aria", "match.how")}`) + `<p class="pd-say" name="matchSay" id="dk-match-${this.state.id.replace(":", "-")}"></p>`)}
      <div class="dk-read"><dj-readout name="bpm" ${att("label", "deck.tempo")} ${att("unit", "deck.bpm")}></dj-readout><dj-readout name="tone" ${att("label", "deck.key")}></dj-readout><dj-readout name="bar" ${att("label", "deck.bar")}></dj-readout></div>
      <dj-choice name="reading" ${att("label", "deck.reading.choice")} hidden></dj-choice>`;
    const repeat = `<div class="dk-lens" role="group" ${att("aria-label", "deck.loop.length")}>${LOOP_BEATS.map((n, i) => key(`len${i}`, FRACTIONS[n] ?? num(n), `lamp ${att("aria", "deck.loop.beats", { length: beats(n) })}`)).join("")}${key("loop", t("deck.loop"), `toggle lamp ${att("aria", "deck.loop.on")}`)}</div>
      <div class="dk-hand" role="group" ${att("aria-label", "deck.loop.hand")}>${key("in", t("deck.loop.in"), `lamp ${att("aria", "deck.loop.in.how")}`)}${key("out", t("deck.loop.out"), att("aria", "deck.loop.out.how"))}${key("half", "÷2", `glyph ${att("aria", "deck.loop.half")}`)}${key("double", "×2", `glyph ${att("aria", "deck.loop.double")}`)}</div>`;
    const marks = `<dj-grid class="dk-cues" name="cues" ${att("label", "deck.cues")}></dj-grid>${two(key("clear", t("deck.cues.clear"), `toggle lamp ${att("aria", "deck.cues.clear.how")}`) + key("cue", t("deck.cue"), `lamp ${att("aria", "deck.cue.how")}`))}<div name="marksPlace"></div>`;
    const foot = `<button type="button" class="pd-cap" name="another"><span>${html("deck.another")}</span></button>${this.state.deck.unload ? key("unload", t("deck.unload"), att("aria", "deck.unload.of", { deck: this.label })) : ""}`;
    return `<div class="dk"><header class="dk-head"><b class="dk-letter" aria-hidden="true">${esc(this.state.spec.deck)}</b><p class="dk-title" name="title"></p><small class="dk-left" name="left"></small>
        <dj-button class="pd-round" name="play" ${att("label", "deck.play")} ${att("aria", "deck.play.of", { deck: this.label })} toggle></dj-button></header>
      <dj-wave class="dk-wave" name="wave" mode="close"></dj-wave>
      <div name="facePlace"><dj-wave class="dk-over" name="over" mode="whole" plain slider></dj-wave></div>
      <div class="dk-keys">${key("bass", t("eq.low"), `toggle lamp ${att("aria", "deck.bass.how", { deck: this.label })}`)}${moreKey(this.label)}</div>
      <button type="button" class="pd-cap dk-pick" name="pick"><span>${html("deck.pick")}</span></button></div>
      ${sheetOf("more", this.label, pagesOf(t("sheet.pages"), [["sound", t("deck.page.sound"), sound], ["speed", t("deck.page.speed"), speed], ["repeat", t("deck.page.repeat"), repeat], ["marks", t("deck.page.marks"), marks]]), foot)}`;
  }

  /** Where the whole song stands: on the face of a page with room, else with its marks (frame.js, fit). @param {boolean} on */
  roomy(on) {
    const { parts: p } = this;
    const to = on ? p.facePlace : p.marksPlace;
    if (p.over && to && p.over.parentElement !== to) to.append(p.over);
  }

  wire(p) {
    const { state, rig } = this;
    const { deck } = state;
    this.energy = deck.playing && state.on ? 1 : 0;
    this.ending = false;
    this.ended = deck.ended;
    this.shown = null; // new parts: retrack gives them the track
    this.matched = null; // and draw gives Match its state and its line
    p.match.button.setAttribute("aria-describedby", p.matchSay.id);
    p.play.button.querySelector(".dj-cap").innerHTML = icon("play") + icon("pause");
    this.roomy(!!this.closest("[data-roomy]"));
    for (const name of ["pick", "another"]) p[name].addEventListener("click", () => this.dispatchEvent(new CustomEvent("pd-songs", { bubbles: true, detail: { deck: state.id } })));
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
      holdKey(k, start, stop);
    }
    p.cues.cells = Array.from({ length: CUE_POINTS }, (_, i) => ({ name: num(i + 1), label: t("deck.cues.point", { number: i + 1 }) }));
    p.cues.addEventListener("dj-cell", (e) => e.detail.on && this.mark(e.detail.index));
    p.cues.addEventListener("keydown", (e) => (e.key === "Delete" || e.key === "Backspace") && this.clear(p.cues.at(e.target)));
    return { displays: [p.wave, p.over], keys: [...this.querySelectorAll(".dk-keys, .pd-page")] };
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
    const line = (what) => sayLine(says(this.label, what));
    if (name === "play") {
      if (!state.deck.track.loaded) {
        key.pressed = false;
        return sayLine(t(state.deck.track.loading ? "deck.still.reading" : "deck.has.notrack", of));
      }
      // the deck's own state decides, not the key's: a key that was off screen when the deck stopped by itself (its
      // track ended, a load) shows the older state until it is drawn again, and a press must not invert that
      state.play(!state.deck.playing);
      key.pressed = state.deck.playing;
      announce(t(state.deck.playing ? "deck.playing" : "deck.paused", of));
    } else if (name === "bass") {
      const eq = this.#eq;
      if (!eq) return;
      this.rig.set(eq.id, "cutLow", !key.pressed);
      tell(t(key.pressed ? "deck.bass.on" : "deck.bass.off"));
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
    } else if (name === "sync") {
      const asked = key.pressed;
      state.sync(asked).then((what) => (asked && !state.controls.sync ? sayLine : announce)(says(this.label, what)));
    }
    else if (name === "keep") {
      // Keep key: within the number of decks this device keeps the key of at once (its settings table)
      if (!state.keepKey(key.pressed)) {
        key.pressed = false;
        line(t("deck.keep.most", { decks: t("limit.decks", { n: this.rig.keepKeyDecks }) }));
      } else tell(t(key.pressed ? "deck.keep.on.said" : "deck.keep.off.said"));
    } else if (name === "match") {
      // Match: switched on only once the track's loudness is known; the line beside it says what it does, or why not
      const asked = key.pressed;
      if (!state.matching(asked)) key.pressed = false;
      (asked && !key.pressed ? line : tell)(matchSaid(matchOf(state)));
    } else if (name.startsWith("len")) {
      const n = LOOP_BEATS[Number(name.slice(3))];
      if (state.loopBeats(n)) tell(t("deck.loop.did.beats", { length: beats(n) }));
      else line(t("deck.loop.nogrid"));
    } else if (name === "in") {
      if (state.loopIn()) line(state.deck.grid ? t("deck.loop.did.in.bar", { number: barOf(state.deck.beat) }) : t("deck.loop.did.in.time", { time: say.time(state.deck.beat) }));
      else sayLine(t("deck.has.notrack", of));
    } else if (name === "out") {
      const loop = state.loopOut();
      if (loop) tell(t("deck.loop.did.on", { length: this.#lengthSaid(loop) }));
      else line(t("deck.loop.noin"));
    } else if (name === "half" || name === "double") {
      const loop = state.loopScale(name === "half" ? 0.5 : 2);
      if (loop) tell(t("deck.loop.did.scale", { length: this.#lengthSaid(loop) }));
      else line(t("deck.loop.none"));
    } else if (name === "loop") {
      const loop = state.loopOn(key.pressed);
      if (!loop) {
        key.pressed = false;
        return line(t("deck.loop.none"));
      }
      tell(loop.on ? t("deck.loop.did.on", { length: this.#lengthSaid(loop) }) : t("deck.loop.did.off"));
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
    if (!did) return sayLine(t("deck.has.notrack", { deck: this.label }));
    if (did !== "set") return announce(says(this.label, t("deck.cues.at", { number: n })));
    const beat = beatOf(state.deck, state.cues[i]);
    announce(says(this.label, state.deck.grid ? t("deck.cues.set.bar", { number: n, bar: barOf(beat) }) : t("deck.cues.set.time", { number: n, time: say.time(beat) })));
  }

  clear(i) {
    if (this.state.clearMark(i)) announce(says(this.label, t("deck.cues.cleared", { number: i + 1 })));
  }

  /**
   * Same loudness as it stands, when it changed: its key (marked disabled while it is off and the track's loudness is not
   * known), and its line. A loudness that arrives while it is on moves the track's level at once, so it is said.
   */
  #match() {
    const { state, parts: p } = this;
    const now = matchOf(state);
    const was = this.matched;
    if (p.match.pressed !== now.on) p.match.pressed = now.on; // the control decides: a press may not have turned it
    if (was && was.on === now.on && was.db === now.db && was.held === now.held && was.why === now.why) return;
    this.matched = now;
    const line = matchSaid(now);
    p.match.button.setAttribute("aria-disabled", String(!now.on && !!now.why));
    p.matchSay.textContent = line;
    if (was?.on && was.why && now.on && !now.why) announce(says(this.label, line));
  }

  draw(dt) {
    const { state, parts: p } = this;
    const { deck, cues, loop, controls } = state;
    const light = this.gate("displays");
    const loaded = deck.track.loaded;
    this.energy = energyOf(this.energy, state, dt);
    p.over.draw(light, this.energy, state);
    p.wave.draw(light, this.energy, state);
    const left = loaded ? t("deck.time.left", { time: say.time(deck.left) }) : "";
    if (p.left.textContent !== left) p.left.textContent = left;
    const ending = loaded && deck.playing && deck.left < 30;
    if (ending !== this.ending) {
      this.ending = ending;
      this.toggleAttribute("data-ending", ending);
      if (ending) announce(says(this.label, t("deck.ending.said", { n: 30 })));
    }
    if (deck.ended !== this.ended && (this.ended = deck.ended)) announce(says(this.label, t("deck.ended")));
    if (p.play.pressed !== deck.playing) p.play.pressed = deck.playing;
    const bass = !(this.#eq?.controls.cutLow ?? false);
    if (p.bass.pressed !== bass) p.bass.pressed = bass;
    p.cue.lamp(loaded && !deck.playing && Math.abs(deck.beat - deck.cue) < 0.01 ? 1 : 0);
    this.#match();
    if (p.sync.pressed !== !!controls.sync) p.sync.pressed = !!controls.sync;
    // Tempo with one decimal, from the beat grid; without one there is no tempo to show, and it says why.
    // Until the person chooses a reading, it is the analysis's, which can be a related tempo.
    const { track } = deck;
    p.bpm.set(deck.grid ? bpmNumber(deck.bpm) : "–");
    p.bpm.note(t(!loaded ? "deck.bpm" : !track.analysed ? (track.analysing ? "deck.bpm.analysing" : "deck.bpm.none") : !deck.grid ? "deck.nogrid" : track.tempo.chosen >= 0 ? "deck.bpm" : "deck.bpm.unsure"));
    const shift = 12 * Math.log2(deck.rate); // without Keep the key the pitch moves with the tempo
    const tone = track.keyInfo;
    p.tone.set(tone ? sayKey(tone.name) : "–"); // a dash until there is a key, as the tempo has: the read-out keeps its line
    p.tone.note(list([tone && tone.confidence < KEY_CONFIDENCE_MIN ? t("deck.key.unsure") : "", controls.keep ? t("deck.key.kept") : Math.abs(shift) < 0.05 ? "" : t("deck.key.shift", { v: num(shift, { digits: 1, sign: true }) })].filter(Boolean)));
    p.bar.set(loaded ? num(deck.bar) : "–");
    p.bar.note(t("deck.bar.of", { n: deck.track.bars }));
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
