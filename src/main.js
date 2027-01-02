// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page: one rig (the single truth of the desk), the frame that shows its parts one at a time (frame.js), the sheets that lie
// over it, the person's songs, with the music they keep on the device, and the sound, which starts with the first tap. The desk is
// the person's own: it opens as it was left (keep-desk.js), on a first visit as two songs, drums and keys (desks.js).
//   ?demo   the desk runs on the made-up signal, with no sound (pictures, a machine without sound)
//   ?all    what is off screen keeps drawing (pictures of the whole page)

import { both, html, joined, list as listed, t } from "./text.js"; // first: the words, before any element is made
import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "./app.css";
import "./frame.css";
import "./modules/parts.css";
import { announce, clock, drive, release, setMotion, setSeeds, setTheme, viewOf } from "@chethandvg/design-system";
import { Engine, PROCESSOR_URL, compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { decodeFile, soundFormat } from "@chethandvg/web-audio-kit/decode.js";
import { mp4Header } from "@chethandvg/web-audio-kit/mp4.js";
import { ANALYSIS_RATE, Analyses, analysisDue, factsOf, fitsAnalysis, keepMarks } from "./analysis.js";
import { askLastingStorage, blockMs, canAnalyse, canPlay, capabilities, connectRoute, decoderAt, deckRoom, deckShare, deviceSettings, engineLimits, fitsMemory, headerSound, keepGuest, keepPhones, keptEars, keptRoute, keptSink, keptVisitors, keepVisitors, keepLibrary, keptLibrary, keptMidiKeys, lockScreen, outputDelay, playsType, routesHere, screenAwake, soundOf, startFromTap, watchSound } from "./device.js";
import { Blend } from "./blend.js";
import { calmly } from "./calm.js";
import { DeskSheet } from "./desk-sheet.js";
import { withSongs } from "./demo-songs.js";
import { deskOf } from "./desks.js";
import { Frame } from "./frame.js";
import { fromSaved, sideOf, toSaved } from "./free.js";
import { icon } from "./icons.js";
import { DESK_KEY, keepDesk, keepLeftDesk } from "./keep-desk.js";
import { moduleWords } from "./names.js";
import { SONGS } from "./parts.js";
import { turnKey } from "./rotate.js";
import { listenSheets, openSheet, shutAll } from "./sheet.js";
import { goOn, isOurs, lend, starterId } from "./starters.js";
import { fileWorker, pageReader } from "./reader.js";
import "./modules/deck.js";
import "./modules/fx.js";
import "./modules/mixer.js";
import "./modules/strip.js";
import "./modules/players.js";
import "./modules/instrument.js";
import "./modules/recorder.js";
import "./modules/visuals.js";
import "./modules/looper.js";
import { Recorder } from "./recorder.js";
import "./modules/controller.js";
import { Inputs } from "./inputs.js";
import "./modules/inputs.js";
import { PageEvent } from "./event/event.js";
import { Together } from "./together.js";
import { ownMoves } from "./touch.js";
import "./modules/space.js";
import "./share-panel.js";
import "./credits.js";
import "./help.js";
import { Control } from "./control.js";
import { LevelLimit } from "./level-limit.js";
import "./limit-panel.js";
import { Packs } from "./instruments.js";
import "./lessons.js";
import { PlayKeys } from "./play-keys.js";
import { NoteBook } from "./notes.js";
import { NotePlayer } from "./notes-play.js";
import { LINK, NotesSheet } from "./notes-view.js";
import { WorkshopSheet } from "./workshop-view.js";
import { asked as recordings } from "./modules/recorder.js";
import { PracticeStore, practising } from "./practice.js";
import { LINES, Rig, leadDeck as leadOf, sidesOf, tempoBpm } from "./rig.js";
import { FOLDERS, MIB } from "./room.js";
import { OwnTake } from "./own-take.js";
import { isInvite } from "./share.js";
import "./settings-doors.js";
import { Sound, TrackDeck } from "./sound.js";
import { Store } from "./store.js";
import { THEMES } from "./theme-file.js";
import { MOST_THEMES, Themes } from "./themes.js";
import "./track-list.js";
import { Tracks } from "./tracks.js";
import { sayMB } from "./units.js";
import { outOfMemory, readerReason, tooLong, unreadable } from "./unreadable.js";
import { because, plain, whyOf } from "./why.js";

const ask = new URLSearchParams(location.search);
const demo = ask.has("demo");
/** This page was opened with an invite, or its tab has a place at somebody's desk: it is a guest's, and no desk loads (index.html says so before the first drawing). */
const asGuest = document.documentElement.hasAttribute("data-pd-guest");
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const app = $("app");
const desk = $("desk");
const list = $("tracks");
app.toggleAttribute("data-practice", practising);
const store = practising ? new PracticeStore() : new Store(); // a lesson's practice desk keeps nothing (practice.js)
const row = deviceSettings();
const caps = capabilities();
/** The engine's limits on this device, as the sound will have them (at 48 kHz; what can be added is counted in blocks, not samples). */
const limits = engineLimits(row, 48000);
listenSheets();
/** Where the slider stands on a new desk: the first song is heard, and a little of the second. */
const OPENS_AT = 0.12;
/** The body colours of the Settings choice: the system's, the four of the design system (and then the person's own: themeChoices). */
const THEME_CHOICES = [["", t("settings.theme.system")], ["olive", t("settings.theme.olive")], ["putty", t("settings.theme.putty")], ["graphite", t("settings.theme.graphite")], ["clay", t("settings.theme.clay")]];
$("theme").options = THEME_CHOICES;
for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("[data-icon]"))) el.insertAdjacentHTML("afterbegin", icon(String(el.dataset.icon)));

// --- the rig: the single truth of the desk ------------------------------------------------------
const rig = new Rig(undefined, demo ? {} : { makeDeck: (module, r) => new TrackDeck(module, r) });
rig.keepKeyDecks = row.keepKeyDecks;
rig.limits = limits;
rig.ears = keptEars();
// a highest level that a teacher or a parent has locked on this device: before any desk loads
const levelLimit = new LevelLimit({ rig });
if (!practising) /** @type {any} */ ($("limit")).mount(levelLimit);
drive(rig);
rig.addEventListener("stop", () => release(rig));
desk.rig = rig;
const frame = new Frame({ app, desk, rig, row: $("dock"), hint: $("hint"), where: $("where"), toasts: $("toasts"), volume: $("volume") });
// the key that turns the page for a phone whose own turning is locked (rotate.js); before the page first waits for anything, so it
// has its shape from the first frame
ownMoves(/** @type {HTMLElement} */ (document.querySelector(".pd")));
const turn = turnKey({ key: $("turn"), caps, laid: () => frame.fit() });
frame.fit();
// the recorder (recorder.js): one for the page; it records once the sound is on
const recorder = (rig.recorder = new Recorder({ row, caps, folder: practising ? FOLDERS.practice : FOLDERS.takes }));
// the page's one event (event/event.js): nothing of it is loaded and no server is asked before it is started. It listens
// to the rig before the desk does, so what a load took from its guests is known when the load is said (loadSaid)
const pageEvent = (/** @type {any} */ (rig).event = new PageEvent({ rig, row, caps, base: new URL("./", location.href).href, say: announce }));
pageEvent.alone = practising; // from the page's first line, whichever lesson it is
// the recorded instruments' packs, fetched only when one is chosen and kept on the device from then on (instruments.js)
rig.packs = new Packs({ store: caps.caches ? caches : null });
// the computer's keys and a MIDI keyboard, for the module of the desk that has them (play-keys.js)
rig.keys = new PlayKeys(rig, { midi: caps.midi && keptMidiKeys() });
rig.keys.listen();
// the hardware controller's glue: it works the desk's controls as a hand does, while a controller module is on the desk
const control = (desk.control = new Control({ rig, stage: desk, store, caps }));
/** Hooks for the browser tests (tests/browser) and for a lesson on its practice desk (src/lessons/): the rig, the list, once started the sound, and what read the last track. */
const hooks = ((/** @type {any} */ (window)).patchdeck = { rig, control, turn, frame, ready: false, sound: /** @type {Sound | null} */ (null), problem: "", via: "", load: /** @type {number | null} the audio thread's latest mean share of a block */ (null), recorder, /** The ground of events (src/link/), fetched only when it is asked for. */ link: () => import("./link/index.js"), /** What stands on the two screens of an event besides their own things. */ parts: () => import("./event/parts.js") });

/** The desk goes over to the other song by itself (blend.js). */
const blend = (/** @type {any} */ (rig).blend = new Blend(rig));

/** @type {Sound | null} */
let sound = null;
/** @type {Promise<Sound> | null} */
let starting = null;
const awake = screenAwake();

/** What a person has to see: a line over the part for a few seconds, which is said too. @param {string} text */
const tell = (text) => void (text && frame.toast(text));
document.addEventListener("pd-line", (e) => tell(/** @type {CustomEvent} */ (e).detail.text)); // line.js
/** The song sheet says its own news; with the sheet closed the page does. */
list.addEventListener("pd-said", (/** @type {CustomEvent} */ e) => $("sheet-songs").open || frame.toast(e.detail.text));

/** The decks that hold a track. */
const loadedDecks = () => [...rig.modules.values()].filter((m) => m.type === "deck" && m.deck?.track.loaded);
/** The deck that is "the music" (rig.js), for the lock screen's keys and for Fits. */
const leadDeck = () => /** @type {any} */ (leadOf(rig));
/**
 * Whether music is being made: a deck plays, the drum machine runs, the looper turns a loop, a live input is open, a take is recorded, or an event runs
 * (on a guest's page: it is at one).
 * While it is, the screen stays awake and a new version of the app waits (sw.js): it never lands in the middle of a set.
 */
const musicOn = () => recorder.state.recording || book.writing || player.playing || inputs.active || pageEvent.on || !!(/** @type {any} */ (hooks).guest?.busy) || [...rig.modules.values()].some((m) => (m.type === "deck" ? !!m.deck?.playing : m.type === "drums" ? m.on && !!m.controls.play : m.type === "looper" && m.on && !!m.controls.playing && /** @type {any} */ (m).layers?.length > 0));
/** The lock screen's Play and Pause (and a headset's) work the deck that leads. */
const lock = lockScreen((on) => /** @type {any} */ (leadDeck())?.play?.(on));
/** What follows from whether music is made: the screen stays awake, Update waits, the lock screen says what plays. */
function musicChanged() {
  const on = musicOn();
  awake.set(on || !!rig.visitors); // in the visitor mode the screen stays awake whether music plays or not
  $("update").setAttribute("aria-disabled", String(on)); // it stays a tab stop, and says why when pressed
  app.toggleAttribute("data-plays", on);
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
pageEvent.addEventListener("change", musicChanged);

/**
 * The desk this page opens with: the one kept on this device, or the first visit's. A kept desk that does not load here says why, and
 * a new one is made.
 * @returns {Promise<{ setup: { name?: string, modules: any[] }, take: boolean }>}
 */
async function openingDesk() {
  if (demo) return { setup: withSongs(deskOf("band")), take: true };
  const kept = await store.get("settings", DESK_KEY).catch(() => null);
  if (kept) {
    const read = fromSaved(kept, limits);
    if ("setup" in read) {
      // what this device cannot run is left out (a desk kept on a larger device's row), and said
      if (read.dropped.length) tell(t("desk.kept.left", { names: listed(read.dropped.map((d) => d.what ?? moduleWords(d.id))) }));
      return { setup: read.setup, take: true };
    }
    tell(joined([read.error, t("desk.kept.new")]));
  }
  return { setup: deskOf("band", deskSheet.fits), take: false };
}

/** What a load did, in words (Rig.load): the songs it paused and the outside inputs it took out; "" for none. @param {{ paused?: string[] }} done */
const loadSaid = ({ paused = [] }) => {
  const lines = paused.filter((id) => LINES.has(rig.get(id)?.type ?? ""));
  const stopped = paused.filter((id) => !lines.includes(id));
  return joined([stopped.length > 0 && t("app.paused", { n: stopped.length, decks: both(stopped.map((id) => rig.get(id)?.spec.deck ?? id)) }), lines.length > 0 && t("app.unheard", { n: lines.length, names: both(lines.map(moduleWords)) }), pageEvent.rests]);
};

/**
 * Puts a desk in the place of this one: a ready desk, a kept or a shared one. A song that its strip had silenced and that would now
 * be heard is paused (Rig.load); gives that in words, or "". Every live input closes first: another desk never comes with one open.
 * @param {{ name?: string, modules: any[] }} setup
 * @param {{ take?: boolean }} [options] `take`: the modules that stay take the setup's power and controls (Rig.load).
 */
function useSetup(setup, options) {
  inputs.closeAll();
  return loadSaid(rig.load(setup, options));
}

/** The desk follows the rig on every change (a part added, a power switch, a song): its elements in their places, and what it says. @param {Event} [e] */
function deskChanged(e) {
  list.decks = [...rig.modules.values()].filter((m) => m.type === "deck" && rig.may(m.id)).map((m) => ({ id: m.id, letter: m.spec.deck ?? m.id.slice(-1) }));
  decksChanged();
  frame.place();
  const detail = /** @type {CustomEvent} */ (e)?.detail;
  const said = detail?.what === "load" ? loadSaid(detail) : "";
  if (said) tell(said);
}
rig.addEventListener("change", deskChanged);

// --- the sound: one tap starts it ---------------------------------------------------------------
/** What the person reads when the sound cannot start. @param {any} err */
const whyNot = (err) => (err?.plain ? err.message : t("app.start.failed"));

// The engine's two files (its WebAssembly and its audio-thread module) are fetched and compiled as
// the page loads, so that the tap needs nothing more from the network, and a new version of the app
// that arrives meanwhile cannot take them away. The context stays suspended, silent, until a tap.
// One that a tap made before this file was there (index.html) is taken: it was started inside that tap.
const early = /** @type {any} */ (window).pdEarly;
removeEventListener("error", early.fails, true); // this file came
/** @type {AudioContext | null} */
const ctx = demo || !canPlay(caps) ? null : (early.ctx ??= new AudioContext({ latencyHint: "interactive" }));
/** @type {Promise<[{ module: WebAssembly.Module, bytes: ArrayBuffer }, void]> | null} */
let fetched = null;
/** @param {AudioContext} c */
const fetchEngine = (c) =>
  (fetched ??= Promise.all([compileEngine(), c.audioWorklet.addModule(PROCESSOR_URL)]).catch((err) => {
    fetched = null; // the tap tries again
    throw err;
  }));
if (ctx && !asGuest) fetchEngine(ctx).catch(() => {}); // a guest makes no sound of its own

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
    await resumed;
    const [wasm] = await fetchEngine(ctx);
    // four channels: the main output on 1 and 2, the headphones on 3 and 4 (connectRoute routes them)
    const engine = await Engine.create(ctx, wasm, { limits: engineLimits(row, ctx.sampleRate), readingsPerSecond: row.readingsPerSecond, channels: 4 });
    await engine.ready;
    const s = new Sound({ ctx, engine, wasm, row, packs: rig.packs });
    s.onsay = announce;
    // a change of the desk the engine could not follow (it had no room for it): said in words, the technical ones kept
    s.onproblem = (err) => {
      hooks.problem = String(err?.message ?? err);
      tell(t("app.unfollowed"));
    };
    sound = s;
    recorder.attach(s, rig);
    await route();
    await s.attach(rig);
    watchSound(ctx, ({ needsTap, context }) => {
      $("start").hidden = !needsTap; // the sound was interrupted (a call, another app): one tap brings it back
      if (needsTap) tell(t(context === "interrupted" ? "app.stopped.interrupted" : "app.stopped"));
    });
    hooks.sound = s;
    app.toggleAttribute("data-sounds", true);
    pageEvent.host?.soundOn(); // guests may have asked for the mix before there was a sound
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
  if (sound) startFromTap(sound.ctx).then((on) => on && ($("start").hidden = true));
  else startSound().catch(() => {});
});

// --- the live inputs (inputs.js): a module's Open asks for the sound and for the input; the header says which are open ----
const inputs = /** @type {any} */ (rig).inputs = new Inputs({ rig, ctx, row, start: startSound, say: announce, tabs: caps.tabSound });
inputs.addEventListener("change", musicChanged);
$("inputs").mount({ rig, inputs, desk });
// an instrument was chosen: its sound is brought in once the sound is on, which this tap may start (instruments.js, want)
desk.addEventListener("pd-start", () => asGuest || startSound().catch(() => {})); // on a co-host's desk the host has the sound

// --- written notes: what is played is written down, shown, played again and saved ------------------
/** How late what the engine plays is heard (ms): a hand plays to what it hears. */
const heardLate = () => (sound && ctx ? outputDelay(ctx, row).totalMs : 0);
const book = (rig.book = new NoteBook(rig, heardLate));
const player = new NotePlayer(rig, heardLate);
rig.addEventListener("stop", () => player.stop());
const notes = new NotesSheet({ dialog: $("sheet-notes"), saves: $("sheet-notes-save"), lamp: $("notes-on"), book, player, start: startSound, tell, store: practising || demo ? null : store, plays: !asGuest });
for (const of of [book, player]) of.addEventListener("change", musicChanged);
// notes that came with the page's address (Patchdeck's own links, made by other programs too); a reload does not bring them again
if (location.hash.startsWith(LINK)) {
  const { hash } = location;
  history.replaceState(null, "", location.pathname + location.search);
  notes.brought(hash);
}

// how late this output is: the delay tool stands where the outputs are chosen, with the volume (delay.js)
const delay = /** @type {any} */ (rig).delay = { row, start: startSound };
/** Finished sound that may be handed to the phones of an event (event/speakers.js): files alone, so a live input can never be picked. */
const finished = /** @type {any} */ (rig).finished = {
  start: startSound,
  list: () => [
    ...loadedDecks().filter((m) => tracks.list.has(m.deck.track.id)).map((m) => ({ kind: "deck", id: m.deck.track.id, name: m.deck.track.title, letter: m.spec.deck })),
    ...recorder.list.filter((x) => x.state !== "recording" && x.bytes > 0).map((x) => ({ kind: "take", id: x.file, name: x.name })),
    ...[...tracks.list.values()].map((e) => ({ kind: "track", id: e.id, name: e.name })),
  ],
  /** The file of one of them; inside a press, since the browser may ask for it. @param {{ kind: string, id: string }} what */
  file: async ({ kind, id }) => (kind === "take" ? (await (await recorder.folder()).getFileHandle(id)).getFile() : tracks.file(id, true)),
  /** Reads and decodes one of them. @param {{ kind: string, id: string }} what */
  async read(what) {
    const file = await finished.file(what);
    if (!file) throw because(t("speaker.nofile"));
    return finished.decode(file);
  },
  /** @param {File} file */
  async decode(file) {
    if (!fitsMemory(file, row)) throw because(t("speaker.large"));
    const s = await startSound();
    const read = await readFile(file, false);
    const kindOf = soundFormat(read.bytes);
    return decodeRead(s, read).catch((err) => Promise.reject(outOfMemory(err) ? because(t("speaker.large")) : plain(unreadable(file.name, kindOf?.name ?? null, { reason: readerReason(err), plays: kindOf && playsType(kindOf.type) }))));
  },
};

// --- the sound workshop: a recording or a song is worked on, heard as it was and as it is now, and saved as a new recording ----
const workshop = new WorkshopSheet({
  dialog: /** @type {HTMLDialogElement} */ ($("sheet-work")),
  list: () => finished.list().filter((/** @type {any} */ x) => x.kind !== "track"),
  file: (what) => finished.file(what),
  decode: (file) => finished.decode(file),
  start: startSound,
  beside: (who, gain, on) => rig.beside(who, gain, on),
  recorder,
  keep: practising || demo ? null : (file) => tracks.add([file]),
});
recordings.work = !asGuest && !demo && !practising; // a lesson's practice desk keeps its takes apart
if (!recordings.work) for (const key of document.querySelectorAll('[data-opens="sheet-work"]')) /** @type {HTMLElement} */ (key).hidden = true; // a guest makes no sound of its own
desk.addEventListener("pd-work", (/** @type {CustomEvent} */ e) => {
  const take = recorder.list.find((x) => x.name === e.detail.take);
  if (!take) return;
  shutAll();
  openSheet($("sheet-work"));
  workshop.open({ kind: "take", id: take.file, name: take.name });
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
    tell(/** @type {any} */ (err)?.plain ? /** @type {any} */ (err).message : t("recorder.failed", { why: whyOf(err) }));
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
        if (n === wished) tell(t("app.route.failed", { why: whyOf(err) }));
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
  if (id === "cross" && control === "value" && Math.abs(value - OPENS_AT) > 0.25) frame.did("slide");
  if (control === "tempo") {
    // a deck's tempo moved: once it rests, the tracks that fit it are found again (the Library's Fits)
    clearTimeout(refit);
    refit = setTimeout(() => list.render(), 400);
  }
  if (id === "space" && control === "ears") keepPhones("ears", (rig.ears = value));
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
list.addEventListener("pd-library", (/** @type {CustomEvent} */ e) => rig.visitors || keepLibrary(e.detail)); // what visitors choose is not the owner's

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
keepMarks({ rig, desk, analyses }); // a deck's cue points and its Tempo reading

/**
 * A file's bytes decoded at the engine's rate: the browser's decoder, then our own readers (AIFF, Apple
 * Lossless), which refuse a sound larger than a deck's room before they ask for its memory.
 * @param {Sound} s
 * @param {{ bytes: ArrayBuffer }} read What readFile gave; its bytes move to the reader.
 */
const decodeRead = (s, read) => decodeFile(s.ctx, read.bytes, { maxSamples: deckRoom(row, s.ctx.sampleRate), transfer: true });

list.addEventListener("pd-load", (/** @type {CustomEvent} */ e) => {
  if (!rig.may(e.detail.deck)) return;
  shutAll();
  playOn(e.detail.id, e.detail.deck);
});
/** Opens the songs for a deck: a tap on one puts it there. */
desk.addEventListener("pd-songs", (/** @type {CustomEvent} */ e) => songsFor(e.detail.deck));
/** @param {string} deck @param {string} [title] Shown at once: what a friend asked for. */
function songsFor(deck, title = "") {
  const sheet = $("sheet-songs");
  sheet.querySelector("h2").textContent = t("songs.for", { deck: String(rig.get(deck)?.spec.deck ?? "") });
  list.deck = deck;
  list.find(title);
  shutAll();
  openSheet(sheet);
}
/** The deck that is heard least: for the song that comes next. */
function quietDeck() {
  const heard = (/** @type {any} */ m) => (m.deck.playing ? 1 + shareOf(m.spec.deck) : 0);
  return [...rig.modules.values()].filter((m) => m.type === "deck").sort((a, b) => heard(a) - heard(b))[0]?.id ?? "deck:A";
}
/** A song onto a deck, where it starts by itself: on the beat of the one that plays. @param {string} id @param {string} deckId */
async function playOn(id, deckId) {
  if (!(await loadOnto(id, deckId))) return false;
  const m = /** @type {any} */ (rig.get(deckId));
  const beside = () => loadedDecks().some((x) => x.id !== deckId && x.deck.playing);
  const together = () => m.sync(true).catch(() => {});
  if (beside() && m.deck.grid) await together();
  else if (beside()) {
    // its beat is not known yet: once it is, the song goes onto the beat of the other, as long as it is not heard yet
    const known = () => {
      if (m.deck.track.id !== id) return rig.removeEventListener("change", known);
      if (!m.deck.grid) return;
      rig.removeEventListener("change", known);
      if (beside() && shareOf(m.spec.deck) < UNHEARD) together();
    };
    rig.addEventListener("change", known);
  }
  m.play(true);
  return true;
}
/** Below this share of the slider a song counts as not heard yet. */
const UNHEARD = 0.3;
/** How much of a song the slider lets through. @param {string} letter */
const shareOf = (letter) => sidesOf(/** @type {any} */ (rig.get("cross") ?? { on: false }))[sideOf(letter)];
/** A track of the Library onto a deck; inside a press, which may start the sound. True once the deck has it. @param {string} id @param {string} deckId */
async function loadOnto(id, deckId) {
  const module = rig.get(deckId);
  const entry = tracks.list.get(id);
  if (!module || !entry) return;
  const letter = module.spec.deck;
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  loading.push(id);
  try {
    if (entry.lent) {
      const s = await begun;
      await s.load(module, entry.lent.sound(s.ctx.sampleRate), { id, title: entry.name }, (await analyses.get(id)) ?? null);
      const now = await analyses.get(id); // its picture may have been drawn while it loaded
      if (now) s.analysed(id, now);
      module.setCues?.(module.twinCues?.() ?? []);
      announce(t("load.done", { name: entry.name, deck: letter }));
      return true;
    }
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
    announce(t("load.reading", { name: entry.name, deck: letter }));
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
    announce(t("load.done", { name: entry.name, deck: letter }));
    return true;
  } catch (err) {
    list.tell(err?.plain ? err.message : t("load.failed", { name: entry.name, why: whyOf(err) }));
  } finally {
    loading.splice(loading.indexOf(id), 1);
    tracks.release();
  }
}

/**
 * Puts a sound of the person's own on sound `n` of the pads `id` (the second bank), and says so. Whether the pad took it.
 * @param {string} id @param {number} n @param {string} name @param {{ sampleRate: number, channels: Float32Array[] }} decoded
 */
async function padSound(id, n, name, decoded) {
  const module = /** @type {any} */ (rig.get(id));
  if (!module || !sound) return false;
  const { ok, seconds, cut } = await sound.loadSound(module, n, decoded);
  if (!ok) return tell(t("pads.own.busy", { name, number: n - 15 })), false;
  module.sounds[n] = { name: name.replace(/\.[^.]+$/, ""), f: module.sounds[n].f, mine: true };
  rig.changed("track", id); // the pads show its name
  tell(cut ? t("pads.own.cut", { name, number: n - 15, time: t("unit.seconds", { v: Math.round(seconds) }) }) : t("pads.own.done", { name, number: n - 15 }));
  return true;
}
/** The one that takes such a sound with the microphone (own-take.js), for the pads' Record key. */
const own = /** @type {any} */ (rig).own = new OwnTake({ rig, ctx, row, start: startSound, say: announce, put: padSound });
// A sound of one's own from a file: read and decoded as a track is, at the engine's rate.
desk.addEventListener("pd-pad-sound", async (/** @type {CustomEvent} */ e) => {
  const { id, n, file } = e.detail;
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  try {
    const s = await begun;
    if (!rig.get(id)) return;
    if (!fitsMemory(file, row)) return tell(t("load.large", { name: file.name, size: sayMB(file.size) }));
    await padSound(id, n, file.name, await decodeRead(s, await readFile(file, false)));
  } catch (err) {
    tell(err?.code === "worker" ? t("load.worker", { name: file.name }) : outOfMemory(err) ? t("load.memory", { name: file.name }) : unreadable(file.name, null, { reason: readerReason(err) }));
  }
});

// --- your desk: what it has and what can be added (desk-sheet.js); it is kept on this device (keep-desk.js) -------------------------
const deskSheet = new DeskSheet({ sheet: $("sheet-desk"), rig, frame, desk, limits, caps, use: (setup) => useSetup(setup) });
const kept = practising ? null : keepDesk({ rig, store });

// --- the audio thread's load: every 2 s its mean share of a block (the engine's running totals); said once when it
// passes the device's warnShare and stays there ---------------
/** So many looks in a row (one every 2 s) have to find the device busy. */
const BUSY_LOOKS = 5;
let busy = 0;
setInterval(() => {
  const ms = sound?.blockMs();
  if (ms == null || !sound) return;
  const share = ms / blockMs(sound.ctx.sampleRate);
  hooks.load = share;
  // said once, when it stays so: while a song loads, or as the page begins, a moment of it is no matter
  busy = share > row.warnShare ? busy + 1 : share < 0.8 * row.warnShare ? Math.min(0, busy) : busy;
  if (busy !== BUSY_LOOKS) return;
  busy = -Infinity;
  tell(t("device.busy"));
}, 2000);

// --- settings, kept on the device ----------------------------------------------------------------
/** @type {{ theme: string, motion: boolean, hints: string[] }} `theme`: a built-in body colour, "" for the system's, or the id of one of the person's own (themes.js). */
const prefs = { theme: "", motion: false, hints: [], ...((await store.get("settings", "prefs")) ?? {}) };
const keep = () => store.put("settings", "prefs", prefs);
/** The body colours of the person's own. */
const themes = new Themes(store, THEME_CHOICES.map(([, name]) => name), caps.pagesTalk && !practising ? new BroadcastChannel("patchdeck.themes") : null);
if (await themes.open(prefs)) keep(); // one the settings themselves held is in the list now
const themeChoices = () => [...THEME_CHOICES, ...themes.list.map((x) => [x.id, x.name])];
/** Wears a body colour (Themes.look). @param {string} name */
const wear = (name) => {
  const { seeds, theme } = themes.look(name);
  setSeeds(seeds);
  setTheme(theme);
};
/** Settings shows the colours there are, and which is worn. */
const showThemes = () => {
  $("theme").options = themeChoices();
  $("theme").value = prefs.theme;
};
/** A body colour is chosen: kept, shown, and worn (with `here` whoever calls wears it: the editor). @param {string} id */
const chooseTheme = (id, here = false) => {
  prefs.theme = id;
  showThemes();
  keep();
  if (here) return;
  wear(id);
  themes.dispatchEvent(new Event("worn"));
};
themes.addEventListener("change", showThemes);
// another page of the app deleted the colour worn here: the system's takes its place
themes.addEventListener("beside", () => prefs.theme && !THEMES.includes(prefs.theme) && !themes.get(prefs.theme) && void calmly(document.body, () => chooseTheme("")));
showThemes();
wear(prefs.theme);
$("theme").addEventListener("input", () => chooseTheme($("theme").value));
/** The built-in colour worn where none of the person's own is: the one chosen, else the system's (olive in the dark, putty in the light). */
const builtIn = () => (THEMES.includes(prefs.theme) ? prefs.theme : matchMedia("(prefers-color-scheme: light)").matches ? "putty" : "olive");
/** @type {any} */ ($("theme-edit")).mount({ themes, worn: () => (themes.get(prefs.theme) ? prefs.theme : builtIn()), choose: chooseTheme, tell });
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
// the hints a newcomer is given, each until it is done once (frame.js)
frame.done = new Set(prefs.hints);
frame.addEventListener("did", (/** @type {any} */ e) => {
  prefs.hints = e.detail.done;
  keep();
});
// a guest's page: it stands in place of the desk for as long as it is open (leaving it loads the page again), so nothing below
// runs, and the person's own desk, tracks and takes are neither read nor changed
if (asGuest) {
  keepVersions();
  if (practising && ctx) lendSongs(ctx); // the friend's desk is made in this page too, for a lesson (src/lessons/stand-in.js)
  try {
    const { openGuest } = await import("./event/guest.js");
    Object.assign(hooks, { guest: openGuest({ main: /** @type {HTMLElement} */ (document.querySelector(".pd-frame")), desk, frame, row, caps, ctx, changed: musicChanged, own: rig, control, waits: practising }), row, caps, awake, tracks, analyses, list, startSound, useSetup, inputs, event: pageEvent, ready: true }); // the rest of it for a lesson, whose practice host plays on this page's own desk (src/lessons/stand-in.js)
  } catch (err) {
    console.warn("Patchdeck: the guest's page did not load:", err);
    guestAway();
  }
  await new Promise(() => {});
}
/** The two songs come into the Library (starters.js). @param {AudioContext} ctx */
function lendSongs(ctx) {
  return fetchEngine(ctx).then(([{ module }]) => lend({ tracks, analyses, module })).catch((err) => console.warn("Patchdeck: the two songs were not made:", err));
}
/** The guest's part of the app did not come (a weak link, on a first visit): the first screen says so, with a way on. The invite, or the place this tab has, is kept. */
function guestAway() {
  removeEventListener("click", early.tap, true); // there are two keys here
  const first = $("first");
  $("first-fails").textContent = t("guest.away");
  const again = first.querySelector('button[data-say="fails"]');
  const home = Object.assign(document.createElement("button"), { type: "button", className: "pd-key", textContent: t("guest.home") });
  again.after(home);
  first.dataset.fails = "";
  again.addEventListener("click", () => location.reload());
  home.addEventListener("click", () => {
    keepGuest("");
    history.replaceState(history.state, "", `${location.pathname}${location.search}`);
    location.reload();
  });
}
// a change of the desk the last page could not keep as it went (keep-desk.js): kept now, before any desk is read
await keepLeftDesk(store);
{
  const { setup, take } = await openingDesk();
  useSetup(setup, { take });
}
// the headphone route and output this device keeps
rig.set("master", "route", keptRoute(rig.routes));
rig.set("master", "sink", keptSink());

// --- save and share (share-panel.js, share.js): this desk, the body colour or the controller's mapping as a file, a link or a
// QR code; what comes in is shown first and used only on the person's yes ---------------------------------------------------
const share = /** @type {any} */ ($("share"));
/** A shared desk in the place of this one; it becomes the person's own, under the name it has. @param {{ use: { modules: any[] }, name: string }} read */
function useShared(read) {
  const said = useSetup({ ...read.use, name: read.name }, { take: true });
  shutAll();
  frame.show(SONGS);
  return joined([t("share.loaded.setup", { name: read.name }), said]);
}
/** A shared body colour worn: a built-in one is chosen; one of another's making joins the person's own. @param {{ use: Record<string, string>, name: string, named?: string }} read */
function useTheme(read) {
  const own = read.named ? null : themes.add(read.name, read.use);
  if (!read.named && !own) return t("theme.full", { n: MOST_THEMES });
  chooseTheme(read.named ?? /** @type {import("./themes.js").Own} */ (own).id);
  return t("share.loaded.theme", { name: own?.name ?? read.name });
}
share.mount({ rig, control, recorder, caps, limits, themes, theme: () => prefs.theme, builtIn, own: () => toSaved(rig), useShared, useTheme, tell });
/** Another part of the app takes the whole page: the colour editor's panel would lie over it. */
const clearPage = () => {
  themes.dispatchEvent(new Event("away"));
  shutAll();
};
// --- the lessons (lessons.js; src/lessons/): each on a practice desk of its own, while this one waits untouched ------------
/** @type {any} */ ($("lessons")).mount({ rig, recorder, inputs, store, limits, sound: canPlay(caps) && !demo, clear: clearPage, tell, event: pageEvent });
// --- the visitor mode (visitor-mode.js): this desk for a museum, a class or a shop window. A page loaded again while it was on goes
// on in it, whatever hand loaded it -------------------------------------------------------------------------------------------
/** @type {any} */ ($("visitors")).mount({
  rig,
  control,
  list,
  event: pageEvent,
  recorder,
  caps,
  sound: !!ctx,
  wake: () => (sound ? startFromTap(sound.ctx) : ctx && startSound().catch(() => {})),
  sounds: () => sound?.ctx.state === "running",
  stands: () => {
    clearPage();
    musicChanged();
    frame.fit();
  },
  put: (/** @type {any} */ setup) => useSetup(setup, { take: true }),
  load: (/** @type {string} */ deck, /** @type {string} */ id) => loadOnto(id, deck), // the start's own track, also onto a deck that visitors may not work
  frame,
  motion: pause,
  tell,
});
const visited = keptVisitors();
if (visited) {
  try {
    await (await /** @type {any} */ ($("visitors")).made()).resume(visited);
  } catch (err) {
    // what was kept cannot be read: the page is its owner's again
    console.warn("Patchdeck: the visitor mode did not go on:", err);
    keepVisitors(null);
    document.documentElement.removeAttribute("data-pd-visitors");
  }
}
// --- play together (together.js): the key at the top, the code, who plays what; and joining somebody else's desk from here
const together = new Together({ key: $("together"), sheet: $("sheet-together"), join: $("sheet-join"), rig, frame, event: pageEvent, desk, caps, recorder, tell, deskSheet, find: (title) => songsFor(quietDeck(), title) });
share.addEventListener("pd-invite", (/** @type {CustomEvent} */ e) => together.ask(e.detail.href));
/** A link the page was opened with, or followed while it was open: asked about, and taken off the address at once, so a reload does not ask again. An invite the page is opened with never comes here (asGuest); one followed later is asked about by together.js. */
const fromHash = () => {
  if (!/^#[a-z]+\.[a-z]\./.test(location.hash)) return;
  const href = location.href;
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  if (isInvite(href)) together.ask(href);
  else {
    openSheet($("sheet-share")); // what it asks stands in it
    share.open(href);
  }
};
addEventListener("hashchange", fromHash);
fromHash();

// --- the first screen: one tap is music. Two songs are made as the page loads (starters.js) and wait on it ---------------------
const first = $("first");
/** @type {(songs?: unknown) => void} */
let songsIn = () => {};
/** The two songs are in the Library, or could not be made: a tap may come before the page has begun to make them. @type {Promise<unknown>} */
const lent = new Promise((ok) => (songsIn = ok));
/** The desk begins: the first screen goes, and with `songs` they start, the second on the beat of the first. @param {boolean} songs */
async function begin(songs) {
  const begun = startSound(); // first, while the tap still counts
  begun.catch(() => {});
  first.dataset.waits = "";
  announce(t("first.waits"));
  try {
    await begun;
    if (songs && !loadedDecks().length) {
      await Promise.race([lent, new Promise((go) => (tracks.list.has(starterId(1)) ? go(0) : tracks.addEventListener("change", () => tracks.list.has(starterId(1)) && go(0))))]); // there before their waveforms are
      rig.set("cross", "value", OPENS_AT);
      await playOn(starterId(0), "deck:A");
      open();
      await playOn(starterId(1), "deck:B");
    } else if (songs) for (const m of /** @type {any[]} */ (loadedDecks())) m.play(true);
  } catch {
    // startSound has said why
  }
  delete first.dataset.waits;
  open();
}
/** The first screen goes. */
function open() {
  if (first.hidden) return;
  first.hidden = true;
  $("frame").inert = false;
  frame.show(frame.part);
}
$("first-play").addEventListener("click", () => begin(true));
$("first-own").addEventListener("click", async () => {
  await begin(false);
  songsFor("deck:A");
});
$("first-invite").addEventListener("click", () => together.ask(""));
// a tap that came before these lines is done now (index.html kept which key it was)
removeEventListener("click", early.tap, true);
delete first.dataset.waits;
if (demo || practising) open();
else if (!canPlay(caps)) $("first-say").textContent = t("app.noengine");
if (early.key && !first.hidden) $(early.key).click();

// --- the list comes back, with the analyses kept; lasting storage ---------------------------------
await analyses.open();
await tracks.open();
if (ctx) {
  lendSongs(ctx).then(songsIn);
  if (!practising) goOn(rig); // a lesson looks after its songs itself
}
analyseNew();
// the takes on this device; one whose page closed while it recorded is mended. A practice desk begins with none
(practising ? recorder.clear() : recorder.refresh({ mend: true })).catch((err) => console.warn("Patchdeck: the takes were not read:", err));
// lasting storage is asked for once there is something to keep; the Library's room line then says what the browser answered
const lasting = () => practising || askLastingStorage().then(() => list.room());
/** Whether the person has songs of their own in the Library. */
const ownSongs = () => [...tracks.list.keys()].some((id) => !isOurs(id));
if (ownSongs()) lasting();
tracks.addEventListener("change", (/** @type {CustomEvent} */ e) => e.detail.what === "add" && ownSongs() && lasting());

// --- offline, and a new version (sw.js): it waits for the person's tap on Update, or until every page
// of the app has closed, so the page that is open keeps working with the files it was loaded with. While
// music is made (musicOn) the tap only says to stop it first: the page never reloads under a set, and never
// by itself. Music may start between the tap and the moment the new version takes over: the page then stays
// as it is (the version it runs is kept, sw.js), Update stays, and the next tap with no music reloads it ----
keepVersions();
function keepVersions() {
  if (!caps.serviceWorker || !import.meta.env.PROD) return;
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

Object.assign(hooks, { book, player, notes, workshop, tracks, analyses, list, row, caps, awake, lock, musicOn, startSound, useSetup, loadOnto, deskSheet, kept, share, inputs, event: pageEvent, together, blend, own, levelLimit, themes, themeEditor: $("theme-edit"), visitors: $("visitors"), begin, ready: true });
