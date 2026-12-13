// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page: one rig (the single truth of the desk), its modules on one stage, the track list, and
// the sound, which starts with one tap. The levels of setups.js this device holds, and Free: the person's own desk (free.js), edited
// in edit mode (edit.js) and kept on the device.
//   ?demo   the desk runs on the made-up signal, with no sound (pictures, a machine without sound)
//   ?all    what is off screen keeps drawing (pictures of the whole page)

import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "./app.css";
import "./desk.css";
import { announce, clock, drive, release, setControls, setMotion, setTheme, setTouch } from "@chethandvg/design-system";
import { Engine, PROCESSOR_URL, compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { decodeFile, soundFormat } from "@chethandvg/web-audio-kit/decode.js";
import { mp4Header } from "@chethandvg/web-audio-kit/mp4.js";
import { ANALYSIS_RATE, Analyses, factsOf, fitsAnalysis } from "./analysis.js";
import { askLastingStorage, blockMs, canAnalyse, canPlay, capabilities, connectRoute, decoderAt, deckRoom, deckShare, deviceSettings, engineLimits, fitsMemory, headerSound, keepPhones, keptRoute, keptSink, playsType, routesHere, screenAwake, soundOf, startFromTap, tooBusy, watchSound } from "./device.js";
import { FREE_KEY, editDesk, keepLeftDesk, orderDesk, placeModules } from "./edit.js";
import { formOf, fourAcross, stacks, stripsAcross, wholeHands } from "./forms.js";
import { freeOf, fromSaved, levelsHeld, unfollowedWords } from "./free.js";
import { pageReader, workerReader } from "./reader.js";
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
import { Control } from "./control.js";
import { Rig, formOf as formOfDeck } from "./rig.js";
import { LEVELS as LADDER, setupOf } from "./setups.js";
import { Sound, TrackDeck } from "./sound.js";
import { Store } from "./store.js";
import "./track-list.js";
import { Tracks } from "./tracks.js";
import { outOfMemory, tooLong, unreadable } from "./unreadable.js";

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
const skillSaid = (skill, level) => [skill ?? "", level === top ? leftOut : ""].filter(Boolean).join(" ");
// The header has its height before the page first waits for anything, so nothing in it moves after the frame in which
// Start sound first works: the level choice has its keys (set after the waits, they moved Start down by 176 px on a
// phone), and the skill line holds, unseen in one place, each sentence it may say, so it neither grows when the level's
// sentence comes (16 to 32 px) nor changes its height with the level.
const level = $("level");
level.options = LEVELS.map((n) => [n, n ? `${n} ${setupOf(n).name}` : setupOf(n).name]);
const said = document.createElement("span");
$("skill").replaceChildren(said, ...LEVELS.map((n) => Object.assign(document.createElement("span"), { className: "pd-room", ariaHidden: "true", textContent: skillSaid(setupOf(n).skill, n) })));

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
const hooks = ((/** @type {any} */ (window)).patchdeck = { rig, control, ready: false, sound: /** @type {Sound | null} */ (null), problem: "", via: "", load: /** @type {number | null} the audio thread's latest mean share of a block */ (null), recorder });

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

/** Which decks hold which track, and whether any plays (the screen stays awake while one does). */
function decksChanged() {
  /** @type {Map<string, string[]>} */
  const on = new Map();
  let playing = false;
  for (const m of rig.modules.values()) {
    if (m.type !== "deck" || !m.deck?.track.loaded) continue;
    on.set(m.deck.track.id, [...(on.get(m.deck.track.id) ?? []), m.spec.deck]);
    playing ||= m.deck.playing;
  }
  list.onDeck = on;
  awake.set(playing);
}
rig.addEventListener("transport", decksChanged);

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
    if ("setup" in read) return { setup: read.setup, take: true };
    tell(`${read.error} A new free desk was made from the desk in use.`);
  }
  return { setup: freeOf(rig.setup ? rig.current() : setupOf(6)), take: false }; // on a first visit that opens at Free: level 6's desk
}

/** @param {number} level */
async function useLevel(level) {
  if (level !== 0) return useSetup(setupOf(level), level);
  const { setup, take } = await freeDesk();
  return useSetup(setup, 0, { take });
}

/** "Deck A" or "Decks A and B", for deck module ids. @param {string[]} ids */
const decksSaid = (ids) => {
  const letters = ids.map((id) => rig.get(id)?.spec.deck ?? id);
  return letters.length === 1 ? `Deck ${letters[0]}` : `Decks ${letters.join(" and ")}`;
};

/** What a load did, in words (Rig.load): the decks it paused, and those that left their loop; "" for neither. @param {{ paused?: string[], left?: string[] }} done */
const loadSaid = ({ paused = [], left = [] }) =>
  [
    !paused.length ? "" : `${decksSaid(paused)} paused: ${paused.length === 1 ? "its channel was" : "their channels were"} silent`,
    !left.length ? "" : `${decksSaid(left)} left ${left.length === 1 ? "its loop" : "their loops"}: this level has no loop keys`,
  ]
    .filter(Boolean)
    .join(". ");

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
const whyNot = (err) => (err?.plain ? err.message : "The sound could not start. Reload the page, then tap Start sound again.");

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
  if (demo) return Promise.reject(plain("The demo desk makes no sound."));
  if (!ctx) return Promise.reject(plain("This browser cannot run the sound engine (it has no audio worklet)."));
  const resumed = startFromTap(ctx); // first, while the tap still counts
  starting = (async () => {
    tell("Starting the sound…");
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
      if (needsTap) tell(`The sound has stopped (${context}). Tap Start sound to start it again.`);
    });
    $("start").hidden = true;
    tell("Sound on. Load a track from the list onto a deck.");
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
  if (sound) startFromTap(sound.ctx).then((on) => on && tell("Sound on again."));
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
    tell(/** @type {any} */ (err)?.plain ? /** @type {any} */ (err).message : `The take did not start: ${/** @type {any} */ (err)?.message ?? err}`);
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
        if (n === wished) tell(`The headphones could not go to that output (${err?.message ?? err}). Choose another one, or another way out.`);
      }
    })
    .catch((err) => console.warn("Patchdeck: the headphone route:", err));
  return routing;
}
rig.addEventListener("set", (/** @type {CustomEvent} */ e) => {
  const { id, control, value } = e.detail;
  if (id !== "master" || (control !== "route" && control !== "sink")) return;
  keepPhones(control, value);
  route();
});

// --- the track list, and each track's analysis (analysis.js) ----------------------------------------
const tracks = new Tracks(store);
/** A file's bytes (and its hash when asked), read off the page where a worker can be used (reader.js): loading and analysing both read through it. */
const readFile = caps.moduleWorker ? workerReader(() => new Worker(new URL("./read.worker.js", import.meta.url), { type: "module" })) : pageReader;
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

/**
 * Every track of the list whose file is at hand and that has no analysis yet is analysed, one after the
 * other, once its length is known (from its header, or once it is decoded) and its analysis fits this
 * device (fitsAnalysis: no longer than a deck holds, within the analysis memory of the settings table).
 */
function analyseNew() {
  for (const [id, entry] of tracks.list) {
    const file = tracks.files.get(id);
    if (file && analyses.state(id) === undefined && fitsMemory(file, row) && fitsAnalysis(entry.seconds, file.size, row)) analyses.want(id, file);
  }
}
tracks.addEventListener("change", (/** @type {CustomEvent} */ e) => {
  if (e.detail.what === "remove") analyses.forget([...analyses.known()].filter((id) => !tracks.list.has(id)));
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
  list.render();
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
  try {
    const file = await tracks.file(id, true);
    if (!file) return list.tell(`The file of “${entry.name}” cannot be read now: pick it again.`);
    if (!fitsMemory(file, row)) return list.tell(`“${entry.name}” is ${Math.round(file.size / 1048576)} MB: more than this device reads at once (${row.maxFileMB} MB). It was not loaded.`);
    const s = await begun.catch((err) => Promise.reject(plain(`“${entry.name}” was not loaded. ${whyNot(err)}`)));
    const rate = s.ctx.sampleRate;
    /** Refuses a track that does not fit a deck, counted one way everywhere (deckShare). @param {import("./device.js").Sound} sound */
    const fits = (sound) => deckShare(sound, row, rate) <= 1 || (list.tell(tooLong(entry.name, row.trackMinutes, sound, deckShare(sound, row, rate), rate)), false);
    // by its header, before it is read and decoded: an MP4's own (its rate and channels), else a media element's length
    const byHeader = headerSound((await mp4Header(file)) ?? { seconds: entry.seconds }, row, rate);
    if (byHeader && !fits(byHeader)) return;
    if (module.deck.playing) announce(`Deck ${letter} paused to take the new track`);
    list.tell(`Reading “${entry.name}” for deck ${letter}…`);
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
      if (outOfMemory(err)) return list.tell(`“${entry.name}” is too large for this device's memory. It was not loaded.`);
      if (err?.name === "TooLongError") return fits({ frames: err.frames, rate: err.rate, channels: err.channels });
      return list.tell(unreadable(entry.name, kind?.name ?? null, { reason: err?.reader ? err.message : undefined, plays: kind && playsType(kind.type) }));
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
    list.tell(`“${entry.name}” is on deck ${letter}.`);
    status.textContent = "Sound on.";
  } catch (err) {
    list.tell(err?.plain ? err.message : `“${entry.name}” was not loaded: ${err?.message ?? err}`);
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
    if (!fitsMemory(file, row)) return tell(`“${file.name}” is ${Math.round(file.size / 1048576)} MB: more than this device reads at once. It was not loaded.`);
    const read = await readFile(file, false);
    const decoded = await decodeRead(s, read);
    const { ok, seconds, cut } = await s.loadSound(module, n, decoded);
    if (!ok) return tell(`“${file.name}” could not go onto pad ${n - 15}: the pad was busy. Try again.`);
    module.sounds[n] = { name: file.name.replace(/\.[^.]+$/, ""), f: module.sounds[n].f, mine: true };
    rig.changed("track", id); // the pads show its name
    tell(`“${file.name}” is on pad ${n - 15} of bank 2${cut ? `: its first ${Math.round(seconds)} s` : ""}.`);
  } catch (err) {
    tell(outOfMemory(err) ? `“${file.name}” is too large for this device's memory.` : unreadable(file.name, null, { reason: /** @type {any} */ (err)?.reader ? /** @type {any} */ (err).message : undefined }));
  }
});

// --- the four forms: phone, laptop, long, tall (forms.js), from the page's box and what the desk holds;
// a laptop desk too narrow for its decks beside the mixer stacks them (data-stack). With three or four decks (or
// their sockets in edit mode) the desk takes their arrangement (data-four: across, or two by two, desk.css), and
// shows their close-ups in the shared strip (data-waves, pd-waves) where three or more have one ------------------
function fit() {
  const w = document.documentElement.clientWidth;
  const strips = desk.hasAttribute("data-strips");
  const decks = decksOf().length + (editing?.sockets() ?? 0);
  const four = decks > 2;
  const full = four || desk.hasAttribute("data-fx") || desk.hasAttribute("data-players"); // level 5's modules or more
  const form = formOf(w, window.innerHeight, strips, full, decks);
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
const prefs = { level: 1, theme: "", controls: "sliders", motion: false, learn: false, ...((await store.get("settings", "prefs")) ?? {}) };
const keep = () => store.put("settings", "prefs", prefs);
for (const [id, set] of /** @type {const} */ ([["theme", setTheme], ["controls", setControls]])) {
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
  announce(clock.reduced ? "Motion paused" : "Motion on");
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
  announce(`${prefs.level ? `Level ${prefs.level}: ` : ""}${rig.setup?.name}${paused ? `. ${paused}` : ""}`);
});

if (demo) {
  app.dataset.demo = "";
  $("start").hidden = true;
  status.textContent = "Demo desk: made-up music moves the lights. It makes no sound.";
} else if (!canPlay(caps)) {
  $("start").hidden = true;
  status.textContent = "This browser cannot run the sound engine (it has no audio worklet). The track list still works.";
}

// --- the list comes back, with the analyses kept; lasting storage ---------------------------------
await analyses.open();
await tracks.open();
analyseNew();
// the takes on this device; one whose page closed while it recorded is mended
recorder.refresh({ mend: true }).catch((err) => console.warn("Patchdeck: the takes were not read:", err));
if (tracks.list.size) askLastingStorage();
tracks.addEventListener("change", (/** @type {CustomEvent} */ e) => e.detail.what === "add" && askLastingStorage());

// --- offline, and a new version (sw.js): it waits for the person's tap on Update, or until every page
// of the app has closed, so the page that is open keeps working with the files it was loaded with ----
if (caps.serviceWorker && import.meta.env.PROD) {
  const sw = navigator.serviceWorker;
  const update = $("update");
  const older = !!sw.controller; // this page was opened under a version that was already kept
  let asked = false;
  /** @param {ServiceWorkerRegistration} reg */
  const offer = (reg) => {
    if (!reg.waiting || !sw.controller || !update.hidden) return;
    update.hidden = false;
    tell("A new version of Patchdeck is ready. Tap Update to use it now (the page reloads), or it starts the next time you open the app.");
  };
  sw.register("./sw.js")
    .then((reg) => {
      offer(reg);
      reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", () => offer(reg)));
    })
    .catch(() => {});
  update.addEventListener("click", async () => {
    const reg = await sw.getRegistration();
    if (!reg?.waiting) return;
    asked = true;
    reg.waiting.postMessage("update");
  });
  sw.addEventListener("controllerchange", () => {
    if (asked) location.reload();
    else if (older) {
      update.hidden = true;
      tell("Patchdeck was updated in another tab. This page keeps working; reload it when you are ready.");
    }
  });
}

Object.assign(hooks, { tracks, analyses, list, row, caps, awake, startSound, useSetup, useLevel, editing, ready: true });
