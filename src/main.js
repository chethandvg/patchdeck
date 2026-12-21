// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page: one rig (the single truth of the desk), its modules on one stage, the Library (the track list, with
// the music it keeps on the device), and the sound, which starts with one tap. The levels of setups.js this device holds, and Free: the person's own desk (free.js), edited
// in edit mode (edit.js) and kept on the device.
//   ?demo   the desk runs on the made-up signal, with no sound (pictures, a machine without sound)
//   ?all    what is off screen keeps drawing (pictures of the whole page)

import { both, joined, list as listed, t } from "./text.js"; // first: the words, before any element is made
import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "./app.css";
import "./desk.css";
import { announce, clock, drive, release, setControls, setMotion, setSeeds, setTheme, setTouch, viewOf } from "@chethandvg/design-system";
import { Engine, PROCESSOR_URL, compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { decodeFile, soundFormat } from "@chethandvg/web-audio-kit/decode.js";
import { mp4Header } from "@chethandvg/web-audio-kit/mp4.js";
import { ANALYSIS_RATE, Analyses, analysisDue, factsOf, fitsAnalysis } from "./analysis.js";
import { askLastingStorage, blockMs, canAnalyse, canPlay, capabilities, watchFinger, connectRoute, decoderAt, deckRoom, deckShare, deviceSettings, engineLimits, fitsMemory, headerSound, keepPhones, keptRoute, keptSink, keepLibrary, keptLibrary, lockScreen, playsType, routesHere, screenAwake, soundOf, startFromTap, tooBusy, watchSound } from "./device.js";
import { FREE_KEY, editDesk, keepLeftDesk, orderDesk, placeModules } from "./edit.js";
import { formOf, fourAcross, stacks, stripsAcross, wholeHands } from "./forms.js";
import { freeOf, fromSaved, levelsHeld, openingLevel, toSaved, unfollowedWords } from "./free.js";
import { moduleWords } from "./names.js";
import { rotateKey } from "./rotate.js";
import { fileWorker, pageReader } from "./reader.js";
import "./modules/deck.js";
import "./modules/fx.js";
import "./modules/mixer.js";
import "./modules/strip.js";
import "./modules/players.js";
import "./modules/waves.js";
import "./modules/recorder.js";
import "./modules/visuals.js";
import "./modules/looper.js";
import { Recorder } from "./recorder.js";
import "./modules/controller.js";
import "./share-panel.js";
import { Control } from "./control.js";
import { Rig, formOf as formOfDeck, tempoBpm } from "./rig.js";
import { MIB } from "./room.js";
import { LEVELS as LADDER, setupOf } from "./setups.js";
import { Sound, TrackDeck } from "./sound.js";
import { Store } from "./store.js";
import "./track-list.js";
import { Tracks } from "./tracks.js";
import { sayMB } from "./units.js";
import { outOfMemory, readerReason, tooLong, unreadable } from "./unreadable.js";

const ask = new URLSearchParams(location.search);
const demo = ask.has("demo");
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const app = $("app");
const desk = $("desk");
const list = $("tracks");
const status = $("status");
const store = new Store();
const row = deviceSettings();
const caps = capabilities();
/** The engine's limits on this device, as the sound will have them (at 48 kHz; the Add list counts blocks, not samples). */
const limits = engineLimits(row, 48000);
/**
 * The levels the level choice offers: those of setups.js this device holds, counted as the Add list counts (free.js,
 * levelsHeld), then 0, Free, the person's own desk; `leftOut` says in words why a level is not offered (level 7's four
 * decks on a small device), on the skill line of the highest level offered.
 */
const { held, words: leftOut } = levelsHeld(LADDER, limits);
const LEVELS = [...held, 0];
const top = Math.max(...held);
/** The skill line of a level: its setup's skill, and at the highest level offered why the next one is not. @param {string | undefined} skill @param {number} level */
const skillSaid = (skill, level) => joined([skill, level === top && leftOut], "kit.sentences.stopped");
// The header has its height before the page first waits for anything, so nothing in it moves after the frame in which
// Start sound first works: the level choice has its keys (set after the waits, they moved Start down by 176 px on a
// phone), and the skill line holds, unseen in one place, each sentence it may say, so it neither grows when the level's
// sentence comes (16 to 32 px) nor changes its height with the level.
const level = $("level");
level.options = LEVELS.map((n) => [n, n ? t("level.option", { number: n, name: setupOf(n).name }) : setupOf(n).name]);
/** The body colours of the Settings choice: the system's, the four of the design system (and Your own, once one is kept: themeChoices). */
const THEME_CHOICES = [["", t("settings.theme.system")], ["olive", t("settings.theme.olive")], ["putty", t("settings.theme.putty")], ["graphite", t("settings.theme.graphite")], ["clay", t("settings.theme.clay")]];
$("theme").options = THEME_CHOICES;
$("controls").options = [["sliders", t("settings.controls.sliders")], ["knobs", t("settings.controls.knobs")]];
const said = document.createElement("span");
$("skill").replaceChildren(said, ...LEVELS.map((n) => Object.assign(document.createElement("span"), { className: "pd-room", ariaHidden: "true", textContent: skillSaid(setupOf(n).skill, n) })));
// The Rotate key (rotate.js): offered or not, and the desk turned as the kept choice says, before the first wait too; it
// lays the desk out again (fit) once it has turned it, before the page's own resize listener runs
const turn = rotateKey({ key: $("turn"), caps, row, laid: () => fit() });
// a finger works the page: the players' grids keep 56 px cells in the laptop form too (players.css, data-pd-finger)
watchFinger((on) => document.documentElement.toggleAttribute("data-pd-finger", on));

// --- the rig: the single truth of the desk ------------------------------------------------------
const rig = new Rig(undefined, demo ? {} : { makeDeck: (module, r) => new TrackDeck(module, r) });
rig.keepKeyDecks = row.keepKeyDecks;
drive(rig);
rig.addEventListener("stop", () => release(rig));
desk.rig = rig;
// the recorder of level 7 (recorder.js): one for the page; it records once the sound is on
const recorder = (rig.recorder = new Recorder({ row, caps }));
// the hardware controller's glue: it works the desk's controls as a hand does, while a controller module is on the desk
const control = (desk.control = new Control({ rig, stage: desk, store, caps }));
/** Hooks for the browser tests (tests/browser): the rig, the list, once started the sound, and what read the last track. */
const hooks = ((/** @type {any} */ (window)).patchdeck = { rig, control, turn, ready: false, sound: /** @type {Sound | null} */ (null), problem: "", via: "", load: /** @type {number | null} the audio thread's latest mean share of a block */ (null), recorder });

/** @type {Sound | null} */
let sound = null;
/** @type {Promise<Sound> | null} */
let starting = null;
const awake = screenAwake();

/** @param {string} text */
const tell = (text) => {
  status.textContent = text;
  announce(text);
};

/** The decks of the level, for the track list. */
const decksOf = () => [...rig.modules.values()].filter((m) => m.type === "deck").map((m) => ({ id: m.id, letter: m.spec.deck ?? m.id.slice(-1) }));

/** The decks that hold a track. */
const loadedDecks = () => [...rig.modules.values()].filter((m) => m.type === "deck" && m.deck?.track.loaded);
/** The deck that leads the desk's clock, else one that plays, else the first that holds a track: "the music", for the lock screen's keys and for Fits. */
const leadDeck = () => {
  const decks = loadedDecks();
  const letter = sound?.leadName();
  return decks.find((m) => m.spec.deck === letter) ?? decks.find((m) => m.deck.playing) ?? decks[0] ?? null;
};
/**
 * Whether music is being made: a deck plays, the drum machine runs, the looper turns a loop, or a take is recorded.
 * While it is, the screen stays awake and a new version of the app waits (sw.js): it never lands in the middle of a set.
 */
const musicOn = () => recorder.state.recording || [...rig.modules.values()].some((m) => (m.type === "deck" ? !!m.deck?.playing : m.type === "drums" ? m.on && !!m.controls.play : m.type === "looper" && m.on && !!m.controls.playing && /** @type {any} */ (m).layers?.length > 0));
/** The lock screen's Play and Pause (and a headset's) work the deck that leads. */
const lock = lockScreen((on) => /** @type {any} */ (leadDeck())?.play?.(on));
/** What follows from whether music is made: the screen stays awake, Update waits, the lock screen says what plays. */
function musicChanged() {
  const on = musicOn();
  awake.set(on);
  $("update").button?.setAttribute("aria-disabled", String(on)); // it stays a tab stop, and says why when pressed
  const lead = leadDeck();
  lock.show(lead ? { title: lead.deck.track.title, artist: t("app.title"), playing: lead.deck.playing } : null);
}

/** Which decks hold which track. */
function decksChanged() {
  /** @type {Map<string, string[]>} */
  const on = new Map();
  for (const m of loadedDecks()) on.set(m.deck.track.id, [...(on.get(m.deck.track.id) ?? []), m.spec.deck]);
  list.onDeck = on;
  musicChanged();
}
rig.addEventListener("transport", decksChanged);
recorder.addEventListener("change", musicChanged);

/**
 * The free desk: the one kept on this device, whose modules take its power and controls (`take`: also those that stay
 * from the desk in use), else one made from the desk in use (free.js, freeOf: its modules, decks of the full form, the
 * headphones on). A kept desk that does not load here says why, and a new one is made.
 * @returns {Promise<{ setup: { skill?: string, modules: any[] }, take: boolean }>}
 */
async function freeDesk() {
  const kept = await store.get("settings", FREE_KEY).catch(() => null);
  if (kept) {
    const read = fromSaved(kept, limits);
    if ("setup" in read) {
      // what this device cannot run is left out (a desk kept on a larger device's row), and said
      if (read.dropped.length) tell(t("share.free.left", { names: listed(read.dropped.map((d) => moduleWords(d.id))) }));
      return { setup: read.setup, take: true };
    }
    tell(joined([read.error, t("app.free.new")]));
  }
  return { setup: freeOf(rig.setup ? rig.current() : setupOf(6)), take: false }; // on a first visit that opens at Free: level 6's desk
}

/** @param {number} level */
async function useLevel(level) {
  if (level !== 0) return useSetup(setupOf(level), level);
  const { setup, take } = await freeDesk();
  return useSetup(setup, 0, { take });
}

/** What a load did, in words (Rig.load): the decks it paused, and those that left their loop; "" for neither. @param {{ paused?: string[], left?: string[] }} done */
const loadSaid = ({ paused = [], left = [] }) => {
  const decks = (/** @type {string[]} */ ids) => both(ids.map((id) => rig.get(id)?.spec.deck ?? id));
  return joined([paused.length > 0 && t("app.paused", { n: paused.length, decks: decks(paused) }), left.length > 0 && t("app.left.loop", { n: left.length, decks: decks(left) })]);
};

/**
 * Puts a setup on the desk (a level's, the free desk, or another one: the tests use it). A deck that its strip had
 * silenced and that would now be heard is paused, and a deck that goes below form 5 leaves its loop (Rig.load);
 * returns that in words, or "".
 * @param {{ skill?: string, modules: any[] }} setup
 * @param {number} level The level whose layout the desk takes (0: Free).
 * @param {{ take?: boolean }} [options] `take`: the modules that stay take the setup's power and controls (Rig.load).
 */
function useSetup(setup, level, options) {
  desk.dataset.level = String(level);
  said.textContent = skillSaid(setup.skill, level);
  if (level !== 0) {
    editing?.flush(); // a change of the free desk still waiting is kept before another desk loads
    editing?.edit(false); // edit mode is the free desk's
  }
  return loadSaid(rig.load(setup, options));
}

/**
 * The desk follows the rig on every change (a level, an edit of the free desk, a power switch, a track): what it holds
 * (data-strips, data-players, data-fx, data-watch), every module's element in its place (edit.js), the track list's decks, and the
 * arrangement (fit). A load that paused a deck or left a loop says so.
 * @param {Event} [e]
 */
function deskChanged(e) {
  const types = new Set([...rig.modules.values()].map((m) => m.type));
  desk.toggleAttribute("data-strips", types.has("channel")); // the mixer holds the channel strips
  desk.toggleAttribute("data-players", types.has("pads") || types.has("drums") || types.has("synth") || types.has("looper"));
  desk.toggleAttribute("data-fx", types.has("fx")); // and the effects unit, between the crossfader and the master
  desk.toggleAttribute("data-watch", types.has("recorder") || types.has("visuals") || types.has("controller")); // the watchers' row
  placeModules(desk, rig);
  list.decks = decksOf();
  decksChanged();
  fit();
  const detail = /** @type {CustomEvent} */ (e)?.detail;
  const said = detail?.what === "load" ? loadSaid(detail) : "";
  if (said) status.textContent = said;
}
rig.addEventListener("change", deskChanged);

// --- the sound: one tap starts it ---------------------------------------------------------------
/** An error whose message is already plain words for the person. @param {string} text */
const plain = (text) => Object.assign(new Error(text), { plain: true });
/** What the person reads when the sound cannot start. @param {any} err */
const whyNot = (err) => (err?.plain ? err.message : t("app.start.failed"));

// The engine's two files (its WebAssembly and its audio-thread module) are fetched and compiled as
// the page loads, so that the tap needs nothing more from the network, and a new version of the app
// that arrives meanwhile cannot take them away. The context stays suspended, silent, until a tap.
const ctx = demo || !canPlay(caps) ? null : new AudioContext({ latencyHint: "interactive" });
/** @type {Promise<[{ module: WebAssembly.Module, bytes: ArrayBuffer }, void]> | null} */
let fetched = null;
/** @param {AudioContext} c */
const fetchEngine = (c) =>
  (fetched ??= Promise.all([compileEngine(), c.audioWorklet.addModule(PROCESSOR_URL)]).catch((err) => {
    fetched = null; // the tap tries again
    throw err;
  }));
if (ctx) fetchEngine(ctx).catch(() => {});

/**
 * Starts the sound: inside a tap's handler, before anything else is awaited, because every
 * browser lets sound start only from a tap.
 * @returns {Promise<Sound>}
 */
function startSound() {
  if (starting) return starting;
  if (demo) return Promise.reject(plain(t("app.demo.silent")));
  if (!ctx) return Promise.reject(plain(t("app.noengine")));
  const resumed = startFromTap(ctx); // first, while the tap still counts
  starting = (async () => {
    tell(t("app.starting"));
    await resumed;
    const [wasm] = await fetchEngine(ctx);
    // four channels: the main output on 1 and 2, the headphones on 3 and 4 (connectRoute routes them)
    const engine = await Engine.create(ctx, wasm, { limits: engineLimits(row, ctx.sampleRate), readingsPerSecond: row.readingsPerSecond, channels: 4 });
    await engine.ready;
    const s = new Sound({ ctx, engine, wasm, row });
    s.onsay = tell;
    // a change of the desk the engine could not follow (it had no room for it): said in words, the technical ones kept
    s.onproblem = (err) => {
      hooks.problem = String(err?.message ?? err);
      tell(unfollowedWords(desk.dataset.level === "0"));
    };
    sound = s;
    recorder.attach(s, rig);
    await route();
    await s.attach(rig);
    watchSound(ctx, ({ needsTap, context }) => {
      app.toggleAttribute("data-stopped", needsTap);
      $("start").hidden = !needsTap;
      if (needsTap) tell(t(context === "interrupted" ? "app.stopped.interrupted" : "app.stopped"));
    });
    $("start").hidden = true;
    tell(t("app.on.load"));
    hooks.sound = s;
    return s;
  })();
  starting.catch((err) => {
    starting = null;
    hooks.problem = String(err?.message ?? err); // the technical words, for the tests and the console
    console.warn("Patchdeck: the sound did not start:", err);
    tell(whyNot(err));
  });
  return starting;
}

$("start").addEventListener("click", () => {
  if (sound) startFromTap(sound.ctx).then((on) => on && tell(t("app.on.again")));
  else startSound().catch(() => {});
});

// --- the recorder: Record asks for the sound first (it may start only from a tap), then the take ------------------
desk.addEventListener("pd-record", async (/** @type {CustomEvent} */ e) => {
  const { on, format } = e.detail;
  if (!on) return recorder.stop();
  recorder.state.busy = true; // the key stays down while the sound and the take start
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  try {
    await begun;
    recorder.state.busy = false;
    await recorder.start(format);
  } catch (err) {
    tell(/** @type {any} */ (err)?.plain ? /** @type {any} */ (err).message : t("recorder.failed", { why: String(/** @type {any} */ (err)?.message ?? err) }));
  } finally {
    recorder.state.busy = false;
  }
});

// --- the headphones: where they are heard (device.js), chosen on the master, kept for this device -----
rig.routes = ctx ? routesHere(ctx) : ["master", "split"];
/** @type {{ stop: () => void } | null} what the route in use added besides the main path (a second device) */
let routed = null;
/** The calls of route(), one after the other. */
let routing = Promise.resolve();
let wished = 0;
/**
 * Connects the engine's outputs for the master's route; a second device only once its output is chosen.
 * Choices can come faster than a device opens (an arrow key moves a choice one key a step, each a
 * change), so the calls queue: each waits for the one before, only the newest wish connects, and what a
 * call that was overtaken made is stopped at once. So at most one second device plays at a time.
 */
function route() {
  const n = ++wished;
  routing = routing
    .then(async () => {
      const s = sound;
      const m = rig.get("master");
      if (n !== wished || !s || !m) return;
      routed?.stop();
      routed = null;
      const want = m.controls.route;
      const sinkId = m.controls.sink ?? "";
      try {
        const made = await connectRoute(s.ctx, s.engine.node, want === "device" && !sinkId ? "master" : want, { sinkId });
        if (n === wished) routed = made;
        else made.stop();
      } catch (err) {
        if (n === wished) tell(t("app.route.failed", { why: String(err?.message ?? err) }));
      }
    })
    .catch((err) => console.warn("Patchdeck: the headphone route:", err));
  return routing;
}
/** @type {ReturnType<typeof setTimeout> | undefined} */
let refit;
rig.addEventListener("set", (/** @type {CustomEvent} */ e) => {
  const { id, control, value } = e.detail;
  if (control === "play" || control === "playing") musicChanged(); // the drum machine's Play, the looper's
  if (control === "tempo") {
    // a deck's tempo moved: once it rests, the tracks that fit it are found again (the Library's Fits)
    clearTimeout(refit);
    refit = setTimeout(() => list.render(), 400);
  }
  if (id !== "master" || (control !== "route" && control !== "sink")) return;
  keepPhones(control, value);
  route();
});

// --- the Library (tracks.js), and each track's analysis (analysis.js) --------------------------------
/** A worker for the page's file work (reader.js). Two are made: one reads for the decks and the analyses, one keeps the Library's copies, so a load never waits behind a copy. */
const fileWork = () => fileWorker(() => new Worker(new URL("./read.worker.js", import.meta.url), { type: "module" }));
/** A file's bytes (and its hash when asked), read off the page where a worker can be used: loading and analysing both read through it. */
const readFile = caps.moduleWorker ? fileWork().read : pageReader;
const tracks = new Tracks({ store, keeper: caps.keepCopies ? fileWork() : null, limits: { most: row.maxFileMB * MIB, piece: row.libraryPieceMB * MIB, margin: row.libraryMarginMB * MIB } });
// no copy is written while a take is recorded: the recorder's file has the storage to itself
recorder.addEventListener("change", () => (tracks.held = recorder.state.recording));
const analyses = new Analyses(store, {
  able: canAnalyse(caps),
  maxSeconds: row.analysisSeconds,
  stallSeconds: row.analysisStallSeconds,
  decoder: () => decoderAt(ANALYSIS_RATE),
  worker: () => new Worker(new URL("./analyse.worker.js", import.meta.url), { type: "module" }),
  read: readFile,
});
list.analyses = analyses;
list.tracks = tracks;
/** @type {string[]} the tracks being loaded onto a deck now (one entry a load) */
const loading = [];
// A kept copy freed or removed is deleted only once the page reads it no more (tracks.js, release): while its track is
// being loaded, its analysis waits or runs, or a deck holds it with no waveform yet (sound.js measures one from the file
// once the analysis will not come). A deck that got its waveform or another track says so through the rig.
tracks.inUse = (id) => loading.includes(id) || /^(queued|running)$/.test(analyses.state(id) ?? "") || [...rig.modules.values()].some((m) => m.type === "deck" && m.deck?.track.id === id && !m.deck.track.analysis && !m.deck.track.columns);
rig.addEventListener("change", () => tracks.release());
// Fits: what a deck plays ("lead": the deck that leads), at the tempo its fader gives; null while it holds no analysed track of the list
list.playing = (/** @type {string} */ which) => {
  const m = which === "lead" ? leadDeck() : rig.get(which);
  const track = m?.deck?.track;
  const entry = track?.loaded && track.grid ? tracks.list.get(track.id) : undefined;
  return m && entry?.bpm ? { letter: m.spec.deck, id: entry.id, name: entry.name, bpm: tempoBpm(m), tempoSure: entry.tempoSure, key: entry.key, keySure: entry.keySure } : null;
};
// what the person chose for the Library on this device: its order, the list shown, the Keep switch (on where copies can be kept)
list.view = { keep: caps.keepCopies, ...keptLibrary() };
list.addEventListener("pd-library", (/** @type {CustomEvent} */ e) => keepLibrary(e.detail));

let analysing = false;
let analyseAgain = false;
/**
 * Every track of the list whose file is at hand (this visit's, or its kept copy) and that has no analysis yet is
 * analysed, one after the other, and then those whose kept analysis is of an older form (analysisDue), once its length is known (from its header, or once it is decoded) and its analysis
 * fits this device (fitsAnalysis: no longer than a deck holds, within the analysis memory of the settings table).
 * What fits is judged by the facts the list keeps (a track's bytes and length) before any file is asked for, and the
 * kept copies of those that fit are taken as one change of the list (tracks.copies), so 500 kept tracks draw the list
 * once, not 500 times. One walk of the list at a time: a change that comes meanwhile is walked after it.
 */
async function analyseNew() {
  if (analysing) return void (analyseAgain = true);
  analysing = true;
  try {
    do {
      analyseAgain = false;
      const { fresh, older } = analysisDue([...tracks.list.values()], analyses, (e) => fitsMemory(e, row) && fitsAnalysis(e.seconds, e.size, row));
      await tracks.copies([...fresh, ...older].map((e) => e.id));
      for (const e of fresh) {
        const file = tracks.files.get(e.id);
        if (file && analyses.state(e.id) === undefined) analyses.want(e.id, file);
      }
      // a kept analysis of an older form is made again behind the new tracks; one of this form is only noted as such
      for (const e of older) {
        const file = tracks.files.get(e.id);
        if (file) analyses.want(e.id, file).then((a) => a && tracks.note(e.id, factsOf(a)));
      }
    } while (analyseAgain);
  } finally {
    analysing = false;
  }
}
tracks.addEventListener("change", (/** @type {CustomEvent} */ e) => {
  if (e.detail.what === "keeping") return; // a copy's share: nothing of the list has changed
  if (e.detail.what === "remove") {
    analyses.forget([...analyses.known()].filter((id) => !tracks.list.has(id)));
    tracks.release(); // their analyses read the copies no more
  }
  analyseNew();
});
analyses.addEventListener("change", async (/** @type {CustomEvent} */ e) => {
  const { id, what } = e.detail;
  if ((what === "state" && analyses.state(id) === "done") || what === "tempo") {
    const a = await analyses.get(id);
    if (a) {
      sound?.analysed(id, a);
      await tracks.note(id, factsOf(a)); // the list says what the deck says, also on later visits
    }
  }
  list.later(); // once a frame: 500 tracks queued at once change their state 500 times
  tracks.release(); // an analysis that ended reads its copy no more
});
// A deck's cue points changed: they are kept with the track's analysis, by its fingerprint.
rig.addEventListener("cues", (/** @type {CustomEvent} */ e) => e.detail.track && analyses.keepCues(e.detail.track, e.detail.cues).catch((err) => console.warn("Patchdeck: the cue points were not kept:", err)));
// A deck's Tempo reading: the person chose one of the readings its analysis offers.
desk.addEventListener("pd-tempo", (/** @type {CustomEvent} */ e) => analyses.choose(e.detail.track, e.detail.index).catch((err) => console.warn("Patchdeck: the tempo was not kept:", err)));

/**
 * A file's bytes decoded at the engine's rate: the browser's decoder, then our own readers (AIFF, Apple
 * Lossless), which refuse a sound larger than a deck's room before they ask for its memory.
 * @param {Sound} s
 * @param {{ bytes: ArrayBuffer }} read What readFile gave; its bytes move to the reader.
 */
const decodeRead = (s, read) => decodeFile(s.ctx, read.bytes, { maxSamples: deckRoom(row, s.ctx.sampleRate), transfer: true });

list.addEventListener("pd-load", async (/** @type {CustomEvent} */ e) => {
  const { id, deck: deckId } = e.detail;
  const module = rig.get(deckId);
  const entry = tracks.list.get(id);
  if (!module || !entry) return;
  const letter = module.spec.deck;
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  loading.push(id);
  try {
    const file = await tracks.file(id, true);
    if (!file) return tracks.list.has(id) ? list.tell(t("load.nofile", { name: entry.name })) : undefined; // else another page removed it: its row went
    if (!fitsMemory(file, row)) return list.tell(t("load.large.most", { name: entry.name, size: sayMB(file.size), most: t("unit.mb", { v: row.maxFileMB }) }));
    const s = await begun.catch((err) => Promise.reject(plain(joined([t("load.not", { name: entry.name }), whyNot(err)]))));
    const rate = s.ctx.sampleRate;
    /** Refuses a track that does not fit a deck, counted one way everywhere (deckShare). @param {import("./device.js").Sound} sound */
    const fits = (sound) => deckShare(sound, row, rate) <= 1 || (list.tell(tooLong(entry.name, row.trackMinutes, sound, deckShare(sound, row, rate), rate)), false);
    // by its header, before it is read and decoded: an MP4's own (its rate and channels), else a media element's length
    const byHeader = headerSound((await mp4Header(file)) ?? { seconds: entry.seconds }, row, rate);
    if (byHeader && !fits(byHeader)) return;
    if (module.deck.playing) announce(t("load.paused", { deck: letter }));
    list.tell(t("load.reading", { name: entry.name, deck: letter }));
    let decoded;
    /** @type {{ name: string, type: string | null } | null} */
    let kind = null;
    // the whole file's hash only to compare with a kept analysis (a second copy of a large file otherwise)
    const kept = analyses.state(id) === "done";
    let hash = "";
    try {
      const read = await readFile(file, kept);
      hash = read.hash;
      kind = soundFormat(read.bytes); // named now: the bytes then move to the kit's reader, not copied
      decoded = await decodeRead(s, read);
    } catch (err) {
      if (err?.code === "worker") return list.tell(t("load.worker", { name: entry.name }));
      if (outOfMemory(err)) return list.tell(t("load.memory.not", { name: entry.name }));
      if (err?.name === "TooLongError") return fits({ frames: err.frames, rate: err.rate, channels: err.channels });
      return list.tell(unreadable(entry.name, kind?.name ?? null, { reason: readerReason(err), plays: kind && playsType(kind.type) }));
    }
    hooks.via = decoded.via;
    if (!fits(soundOf(decoded))) return;
    // Its analysis, if it has one and it was made from this very file; else, if it fits this device and
    // can come (the browser analyses, it did not fail this visit), it is asked for once the deck has the
    // track (so the two reads and decodes do not overlap), before the tracks waiting, and arrives later.
    // Only a track whose analysis cannot come has the engine measure its overview meanwhile.
    const analysis = (kept && (await analyses.check(id, hash))) || null;
    const coming = !analysis && analyses.can(id) && fitsAnalysis(decoded.channels[0].length / decoded.sampleRate, file.size, row);
    const { seconds } = await s.load(module, decoded, { id, title: entry.name.replace(/\.[^.]+$/, "") }, analysis, coming);
    // the cue points of the track: those of a deck that already holds it (one list per track), else those kept
    if (module.deck.track.id === id) module.setCues?.(module.twinCues?.() ?? (await analyses.cues(id)));
    // also when it came meanwhile; null: it will not come, and the engine measures the waveform from the file read again
    if (coming) analyses.want(id, file, true).then((a) => s.analysed(id, a, async () => decodeRead(s, await readFile(file, false)))).catch((err) => console.warn("Patchdeck: the waveform was not measured:", err));
    await tracks.setSeconds(id, seconds);
    list.tell(t("load.done", { name: entry.name, deck: letter }));
    status.textContent = t("app.on");
  } catch (err) {
    list.tell(err?.plain ? err.message : t("load.failed", { name: entry.name, why: String(err?.message ?? err) }));
  } finally {
    loading.splice(loading.indexOf(id), 1);
    tracks.release();
  }
});

// A sound of the person's own for a pad of the second bank: read and decoded as a track is, at the engine's rate.
desk.addEventListener("pd-pad-sound", async (/** @type {CustomEvent} */ e) => {
  const { id, n, file } = e.detail;
  const module = /** @type {any} */ (rig.get(id));
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  try {
    const s = await begun;
    if (!module) return;
    if (!fitsMemory(file, row)) return tell(t("load.large", { name: file.name, size: sayMB(file.size) }));
    const read = await readFile(file, false);
    const decoded = await decodeRead(s, read);
    const { ok, seconds, cut } = await s.loadSound(module, n, decoded);
    if (!ok) return tell(t("pads.own.busy", { name: file.name, number: n - 15 }));
    module.sounds[n] = { name: file.name.replace(/\.[^.]+$/, ""), f: module.sounds[n].f, mine: true };
    rig.changed("track", id); // the pads show its name
    tell(cut ? t("pads.own.cut", { name: file.name, number: n - 15, time: t("unit.seconds", { v: Math.round(seconds) }) }) : t("pads.own.done", { name: file.name, number: n - 15 }));
  } catch (err) {
    tell(err?.code === "worker" ? t("load.worker", { name: file.name }) : outOfMemory(err) ? t("load.memory", { name: file.name }) : unreadable(file.name, null, { reason: readerReason(err) }));
  }
});

// --- the four forms: phone, laptop, long, tall (forms.js), from the page's box and what the desk holds;
// a laptop desk too narrow for its decks beside the mixer stacks them (data-stack). With three or four decks (or
// their sockets in edit mode) the desk takes their arrangement (data-four: across, or two by two, desk.css), and
// shows their close-ups in the shared strip (data-waves, pd-waves) where three or more have one ------------------
function fit() {
  // the desk's box in its own directions: the window (its width without a scrollbar), or the body the Rotate key turned
  const { room: w, height } = viewOf();
  const strips = desk.hasAttribute("data-strips");
  const decks = decksOf().length + (editing?.sockets() ?? 0);
  const four = decks > 2;
  const full = four || desk.hasAttribute("data-fx") || desk.hasAttribute("data-players"); // level 5's modules or more
  const form = formOf(w, height, strips, full, decks);
  const stack = stacks(form, w, { decks, strips });
  const closeUps = [...rig.modules.values()].filter((m) => m.type === "deck" && m.deck && formOfDeck(m.spec) >= 4).length;
  const waves = form !== "phone" && closeUps >= 3;
  desk.toggleAttribute("data-four", four);
  desk.toggleAttribute("data-waves", waves);
  for (const el of desk.querySelectorAll("dj-deck")) {
    if (waves) el.setAttribute("without", "wave"); // the shared strip shows its close-up
    else el.removeAttribute("without");
  }
  const across = four && fourAcross(w);
  const stripRow = four && stripsAcross(w);
  orderDesk(desk, { form, four, across, stripRow }); // the keys reach the parts in the order they are seen
  if (app.dataset.form === form && app.hasAttribute("data-stack") === stack && app.hasAttribute("data-full") === full && app.hasAttribute("data-across") === across && app.hasAttribute("data-strip-row") === stripRow) return desk.lay();
  app.dataset.form = form;
  app.toggleAttribute("data-stack", stack);
  app.toggleAttribute("data-full", full); // the long row of a full desk (forms.js, FULL_LONG)
  app.toggleAttribute("data-across", across);
  app.toggleAttribute("data-strip-row", stripRow);
  setTouch(wholeHands(form));
  desk.lay();
}
addEventListener("resize", fit);

// --- edit mode and the free desk (edit.js) ------------------------------------------------------------------------
/** @type {ReturnType<typeof editDesk> | null} */
let editing = null;
editing = editDesk({ rig, desk, bar: $("editbar"), toggle: $("edit"), store, limits, laid: fit });

// --- the audio thread's load: every 2 s its mean share of a block (the engine's running totals); said once when it
// passes the device's warnShare (device.js, tooBusy), and again only after it fell under 0.8 of it ---------------
let busy = false;
setInterval(() => {
  const ms = sound?.blockMs();
  if (ms == null || !sound) return;
  const share = ms / blockMs(sound.ctx.sampleRate);
  hooks.load = share;
  const words = tooBusy(share, row);
  if (words && !busy) tell(words);
  busy = words ? true : busy && share >= 0.8 * row.warnShare;
}, 2000);

// --- settings, kept on the device ----------------------------------------------------------------
/** @type {{ level: number, theme: string, controls: string, motion: boolean, learn: boolean, seeds?: Record<string, string>, seedsName?: string }} */
const prefs = { level: 1, theme: "", controls: "sliders", motion: false, learn: false, ...((await store.get("settings", "prefs")) ?? {}) };
const keep = () => store.put("settings", "prefs", prefs);
/** The Body colour choice: Your own too, once a body colour of one's own is kept (it came by Save and share). */
const themeChoices = () => [...THEME_CHOICES, ...(prefs.seeds ? [["own", t("share.theme.own")]] : [])];
/** Wears a body colour: one of the four, the system's (""), or the person's own (its seeds kept with the settings). @param {string} name */
const wear = (name) => {
  const own = name === "own" ? (prefs.seeds ?? null) : null;
  setSeeds(own);
  setTheme(own || name === "own" ? "" : name);
};
if (prefs.seeds) $("theme").options = themeChoices();
for (const [id, set] of /** @type {const} */ ([["theme", wear], ["controls", setControls]])) {
  const choice = $(id);
  set(prefs[id]);
  choice.value = prefs[id];
  choice.addEventListener("input", () => {
    set((prefs[id] = choice.value));
    keep();
  });
}
// The settings panel closes with Escape, and the focus goes back to its summary.
$("settings").addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
  if (e.key !== "Escape" || !$("settings").open) return;
  $("settings").open = false;
  $("settings").querySelector("summary").focus();
});
const pause = $("pause");
setMotion(prefs.motion);
const calm = () => {
  pause.pressed = clock.reduced;
  $("system").hidden = !clock.system;
};
calm();
// The kit follows the system setting; the page shows it, also when it changes while the page is open.
matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => setTimeout(calm));
pause.addEventListener("click", () => {
  if (clock.system) return (pause.pressed = true); // the system asked for less motion: it keeps its say
  setMotion((prefs.motion = pause.pressed));
  keep();
  announce(t(clock.reduced ? "settings.motion.paused" : "settings.motion.on"));
});
const learn = $("learn");
learn.pressed = prefs.learn;
document.body.toggleAttribute("data-dj-learn", prefs.learn);
learn.addEventListener("click", () => {
  document.body.toggleAttribute("data-dj-learn", (prefs.learn = learn.pressed));
  keep();
});
// a change of the free desk the last page could not keep as it went (edit.js): kept now, before any desk is read
await keepLeftDesk(store);
/** A level asked for (?level= or the kept one) that this device does not hold gives the highest it holds below it. @param {number} n */
const heldOr = (n) => (LEVELS.includes(n) ? n : Math.max(1, ...held.filter((l) => l < n)));
const first = heldOr(ask.has("level") && !Number.isNaN(Number(ask.get("level"))) ? Number(ask.get("level")) : (prefs.level ?? 1));
level.value = String(first);
await useLevel(first);
// the headphone route and output this device keeps (the master stays the same module at every level)
rig.set("master", "route", keptRoute(rig.routes));
rig.set("master", "sink", keptSink());
level.addEventListener("input", async () => {
  const paused = await useLevel((prefs.level = Number(level.value)));
  keep();
  const name = rig.setup?.name ?? "";
  announce(`${prefs.level ? t("level.said", { number: prefs.level, name }) : name}${paused ? `. ${paused}` : ""}`);
});

// --- save and share (share-panel.js, share.js): this desk, the body colour or the controller's mapping as a file, a link or a
// QR code; what comes in is shown first and used only on the person's yes ---------------------------------------------------
const share = /** @type {any} */ ($("share"));
/**
 * A shared desk on the desk: at the level it names where this device holds that level and the desk has exactly its modules
 * (free.js, openingLevel), else at Free, where it becomes the person's own desk (kept as every free desk is). It keeps the
 * file's name, and its modules take the file's power and controls (Rig.load with `take`), so it loads the same over any desk
 * and is saved back the same; nothing clicks (a level change).
 * @param {{ use: { modules: any[] }, name: string, level?: number }} read
 */
function useShared(read) {
  const at = openingLevel(read, held);
  const byId = new Map(read.use.modules.map((m) => [m.id, m]));
  const setup = at ? { ...setupOf(at), name: read.name, modules: setupOf(at).modules.map((m) => ({ ...m, on: byId.get(m.id).on, controls: byId.get(m.id).controls })) } : read.use;
  level.value = String(at);
  prefs.level = at;
  keep();
  return joined([t("share.loaded.setup", { name: read.name }), useSetup(setup, at, { take: true })]);
}
/** A shared body colour worn: a built-in one is chosen; one's own is kept on the device as Your own. @param {{ use: Record<string, string>, name: string, named?: string }} read */
function useTheme(read) {
  if (read.named) prefs.theme = read.named;
  else Object.assign(prefs, { theme: "own", seeds: read.use, seedsName: read.name });
  $("theme").options = themeChoices();
  $("theme").value = prefs.theme;
  wear(prefs.theme);
  keep();
  return t("share.loaded.theme", { name: read.name });
}
/**
 * The person's own free desk as a file, which a shared desk that opens at Free takes the place of (Save mine as a file first):
 * the desk in use at Free, else the one kept on this device as it was kept; null where none is kept (there is none of theirs).
 */
const ownFree = async () => (desk.dataset.level === "0" ? toSaved(rig) : ((await store.get("settings", FREE_KEY).catch(() => null)) ?? null));
share.mount({ rig, control, recorder, caps, limits, prefs, held, level: () => Number(desk.dataset.level) || 0, ownFree, useShared, useTheme, tell });
/** A link the page was opened with, or followed while it was open: asked about, and taken off the address at once, so a reload does not ask again. */
const fromHash = () => {
  if (!/^#[a-z]+\.[a-z]\./.test(location.hash)) return;
  const href = location.href;
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  share.open(href);
};
addEventListener("hashchange", fromHash);
fromHash();

if (demo) {
  app.dataset.demo = "";
  $("start").hidden = true;
  status.textContent = t("app.demo");
} else if (!canPlay(caps)) {
  $("start").hidden = true;
  status.textContent = t("app.noengine.list");
}

// --- the list comes back, with the analyses kept; lasting storage ---------------------------------
await analyses.open();
await tracks.open();
analyseNew();
// the takes on this device; one whose page closed while it recorded is mended
recorder.refresh({ mend: true }).catch((err) => console.warn("Patchdeck: the takes were not read:", err));
// lasting storage is asked for once there is something to keep; the Library's room line then says what the browser answered
const lasting = () => askLastingStorage().then(() => list.room());
if (tracks.list.size) lasting();
tracks.addEventListener("change", (/** @type {CustomEvent} */ e) => e.detail.what === "add" && lasting());

// --- offline, and a new version (sw.js): it waits for the person's tap on Update, or until every page
// of the app has closed, so the page that is open keeps working with the files it was loaded with. While
// music is made (musicOn) the tap only says to stop it first: the page never reloads under a set, and never
// by itself. Music may start between the tap and the moment the new version takes over: the page then stays
// as it is (the version it runs is kept, sw.js), Update stays, and the next tap with no music reloads it ----
if (caps.serviceWorker && import.meta.env.PROD) {
  const sw = navigator.serviceWorker;
  const update = $("update");
  const older = !!sw.controller; // this page was opened under a version that was already kept
  let asked = false;
  let arrived = false; // the new version took over after this page's tap, while music was made: the next quiet tap reloads
  /**
   * A new version is one that waits beside the version in use (reg.active). A first visit's worker also waits for a
   * moment, with none in use yet: that is never a new version (WebKit, under load, offered it on a first visit while
   * only the page's controller was checked here).
   * @param {ServiceWorkerRegistration} reg
   */
  const offer = (reg) => {
    // a new version waits beside one that is in use (active, and controlling this page); on a first visit there is none,
    // though WebKit then often names the first version as waiting on a page it controls already
    if (!reg.waiting || !reg.active || !sw.controller || !update.hidden) return;
    update.hidden = false;
    musicChanged(); // the key says whether it waits for the music
    tell(t(musicOn() ? "app.update.ready.busy" : "app.update.ready"));
  };
  sw.register("./sw.js")
    .then((reg) => {
      offer(reg);
      reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", () => offer(reg)));
    })
    .catch(() => {});
  update.addEventListener("click", async () => {
    if (musicOn()) return tell(t("app.update.busy"));
    if (arrived) return location.reload();
    const reg = await sw.getRegistration();
    if (!reg?.waiting) return;
    asked = true;
    reg.waiting.postMessage("update");
  });
  sw.addEventListener("controllerchange", () => {
    if (asked && !musicOn()) location.reload();
    else if (asked) {
      arrived = true;
      tell(t("app.update.busy"));
    } else if (older) {
      update.hidden = true;
      tell(t("app.update.elsewhere"));
    }
  });
}

Object.assign(hooks, { tracks, analyses, list, row, caps, awake, lock, musicOn, startSound, useSetup, useLevel, editing, share, ready: true });
