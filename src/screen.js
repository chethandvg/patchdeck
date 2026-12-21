// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The second screen of the visuals (screen.html): one picture over the whole window, fed by the desk over a
// channel between pages of this site (modules/visuals.js). The desk sends its source's readings as they come
// from the engine, also while its own tab is hidden; this page takes each band's level over every reading since
// its last frame and gives it the calm light of a wide light, as the desk's lights do (web-audio-kit's Peaks,
// levels.js lightOfLevel and widen), so the picture keeps the same flashing limits. Its look (theme, own body colour, ramp,
// less motion) follows the desk's. Full screen needs a tap here: a page may go full screen only from a tap.
import { t } from "./text.js"; // first: the words, before any element is made
import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "./app.css";
import { BAND_NAMES, setMotion, setRamp, setSeeds, setTheme } from "@chethandvg/design-system";
import { Peaks } from "@chethandvg/web-audio-kit/host.js";
import { capabilities } from "./device.js";
import { lightOfLevel, widen } from "./levels.js";
import { SCREEN_CHANNEL } from "./modules/visuals.js";

/** A desk that sent nothing for this long has gone quiet (closed, or its sound stopped). */
const QUIET_MS = 500;
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const picture = $("picture");
const say = $("say");
const full = $("full");
const peaks = new Peaks();
const source = { wide: { low: 0, mid: 0, high: 0 }, wideIn: { low: 0, mid: 0, high: 0 } };
const out = { low: 0, mid: 0, high: 0 };
let look = { preset: "rings", strength: 1, reduced: false, on: true, source: "" };
let clockOf = { beat: 0, bpm: 120, at: 0 };
let heard = -Infinity;
/** Hooks for the browser tests. */
const hooks = (/** @type {any} */ (window).patchdeckScreen = { readings: 0, picture });

const ch = new BroadcastChannel(SCREEN_CHANNEL);
ch.onmessage = ({ data }) => {
  if (data?.type === "r") {
    peaks.add(data.v);
    clockOf = { beat: data.beat, bpm: data.bpm, at: performance.now() };
    look.on = data.on;
    heard = performance.now();
    hooks.readings += 1;
    if (say.dataset.state !== "on") {
      say.dataset.state = "on";
      say.textContent = t("screen.on");
    }
  } else if (data?.type === "look") {
    look = { ...look, ...data };
    setTheme(data.theme);
    setSeeds(data.seeds ?? null); // a body colour of the person's own (Save and share), over the theme
    setRamp(data.ramp || "spectrum");
    setMotion(!!data.reduced);
  }
};
ch.postMessage({ type: "hello" });
addEventListener("pagehide", () => ch.postMessage({ type: "bye" }));

picture.feed = (/** @type {number} */ seconds) => {
  const live = performance.now() - heard < QUIET_MS && look.on;
  const m = peaks.mean(0);
  for (const b of BAND_NAMES) out[/** @type {keyof typeof out} */ (b)] = live ? lightOfLevel(m[/** @type {keyof typeof m} */ (b)]) : 0;
  widen(source, out, seconds);
  if (!live && say.dataset.state === "on" && performance.now() - heard > 2000) {
    say.dataset.state = "";
    say.textContent = t("screen.waiting");
  }
  return { light: source.wide, beat: clockOf.beat + ((performance.now() - clockOf.at) / 1000) * (clockOf.bpm / 60), preset: look.preset, strength: look.strength, reduced: look.reduced, source: look.source };
};

if (!capabilities().fullscreen) full.hidden = true;
full.addEventListener("click", () => document.documentElement.requestFullscreen().catch(() => {}));
document.addEventListener("fullscreenchange", () => document.body.toggleAttribute("data-full", !!document.fullscreenElement));
