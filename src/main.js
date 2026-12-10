// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page: one rig (the single truth of the desk), its modules on one stage, the track list, and
// the sound, which starts with one tap. Levels 1 and 2 of setups.js.
//   ?demo   the desk runs on the made-up signal, with no sound (pictures, a machine without sound)
//   ?all    what is off screen keeps drawing (pictures of the whole page)

import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "./app.css";
import { announce, clock, drive, release, setControls, setMotion, setTheme, setTouch } from "@chethandvg/design-system";
import { Engine, PROCESSOR_URL, compileEngine } from "@chethandvg/web-audio-kit/host.js";
import { decodeFile, soundFormat } from "@chethandvg/web-audio-kit/decode.js";
import { mp4Header } from "@chethandvg/web-audio-kit/mp4.js";
import { askLastingStorage, canPlay, capabilities, deckRoom, deckShare, deviceSettings, engineLimits, fitsMemory, headerSound, playsType, screenAwake, soundOf, startFromTap, watchSound } from "./device.js";
import { formOf, wholeHands } from "./forms.js";
import "./modules/deck.js";
import "./modules/mixer.js";
import { Rig } from "./rig.js";
import { setupOf } from "./setups.js";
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
const LEVELS = [1, 2];

// --- the rig: the single truth of the desk ------------------------------------------------------
const rig = new Rig(undefined, demo ? {} : { makeDeck: (module, r) => new TrackDeck(module, r) });
drive(rig);
rig.addEventListener("stop", () => release(rig));
desk.rig = rig;
/** Hooks for the browser tests (tests/browser): the rig, the list, once started the sound, and what read the last track. */
const hooks = ((/** @type {any} */ (window)).patchdeck = { rig, ready: false, sound: /** @type {Sound | null} */ (null), problem: "", via: "" });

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
rig.addEventListener("change", decksChanged);
rig.addEventListener("transport", decksChanged);

/** @param {number} level */
function useLevel(level) {
  const setup = setupOf(level);
  rig.load(setup);
  desk.dataset.level = String(level);
  $("skill").textContent = setup.skill;
  list.decks = decksOf();
  decksChanged();
}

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
    const engine = await Engine.create(ctx, wasm, { limits: engineLimits(row, ctx.sampleRate), readingsPerSecond: row.readingsPerSecond });
    engine.node.connect(ctx.destination);
    await engine.ready;
    const s = new Sound({ ctx, engine, wasm, row });
    await s.attach(rig);
    sound = s;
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

// --- the track list -----------------------------------------------------------------------------
const tracks = new Tracks(store);
list.tracks = tracks;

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
    try {
      const bytes = await file.arrayBuffer();
      kind = soundFormat(bytes); // named now: the bytes then move to the kit's reader, not copied
      // the browser's decoder, then our own readers (AIFF, Apple Lossless), which refuse a sound larger than a deck's room before they ask for its memory
      decoded = await decodeFile(s.ctx, bytes, { maxSamples: deckRoom(row, rate), transfer: true });
    } catch (err) {
      if (outOfMemory(err)) return list.tell(`“${entry.name}” is too large for this device's memory. It was not loaded.`);
      if (err?.name === "TooLongError") return fits({ frames: err.frames, rate: err.rate, channels: err.channels });
      return list.tell(unreadable(entry.name, kind?.name ?? null, { reason: err?.reader ? err.message : undefined, plays: kind && playsType(kind.type) }));
    }
    hooks.via = decoded.via;
    if (!fits(soundOf(decoded))) return;
    const { seconds } = await s.load(module, decoded, { id, title: entry.name.replace(/\.[^.]+$/, "") });
    await tracks.setSeconds(id, seconds);
    list.tell(`“${entry.name}” is on deck ${letter}.`);
    status.textContent = "Sound on.";
  } catch (err) {
    list.tell(err?.plain ? err.message : `“${entry.name}” was not loaded: ${err?.message ?? err}`);
  }
});

// --- the four forms: phone, laptop, long, tall (forms.js), from the page's box ---------------------
function fit() {
  const form = formOf(document.documentElement.clientWidth, window.innerHeight);
  if (app.dataset.form === form) return;
  app.dataset.form = form;
  setTouch(wholeHands(form));
  desk.lay();
}
addEventListener("resize", fit);
fit();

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
const level = $("level");
const first = LEVELS.includes(Number(ask.get("level"))) ? Number(ask.get("level")) : LEVELS.includes(prefs.level) ? prefs.level : 1;
level.value = String(first);
useLevel(first);
level.addEventListener("input", () => {
  useLevel((prefs.level = Number(level.value)));
  keep();
  announce(`Level ${prefs.level}: ${rig.setup?.name}`);
});

if (demo) {
  app.dataset.demo = "";
  $("start").hidden = true;
  status.textContent = "Demo desk: made-up music moves the lights. It makes no sound.";
} else if (!canPlay(caps)) {
  $("start").hidden = true;
  status.textContent = "This browser cannot run the sound engine (it has no audio worklet). The track list still works.";
}

// --- the list comes back; lasting storage ---------------------------------------------------------
await tracks.open();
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

Object.assign(hooks, { tracks, list, row, caps, awake, startSound, ready: true });
