// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page's live inputs (0.7): the one place that opens and closes them. A microphone, an outside input and the sound of
// another tab (modules/inputs.js shows them, kinds.js holds their state) come the same way: web-audio-kit's openInput asks the browser and brings the sound
// into the audio context, and Engine.input feeds it to the port of the module's input block (sound.js, portOf).
//   - open(id)      inside a press's handler only: the sound is started and the browser is asked, both while the press still
//                   counts. No setup, level or shared desk ever calls it, so a desk that is loaded opens nothing
//   - close(id)     Talk and Hear go off, the port fades out, then the capture ends (the browser's own sign goes out)
//   - it is never left open: a module that leaves the desk or is switched off, another desk (closeAll, main.js), a device that
//     is unplugged or taken away, and a page that goes for good (pagehide) all close it
//   - choose(id, device)   which device: each input's own choice, kept on this device (device.js), never in a setup
// A tab input is picked in the browser's own dialog at every opening, so it has no device to choose; it opens only where nothing
// records or sends the desk's sound, and while it is open nothing does (tabs.js, tabRule), nor after it until the echo and the
// reverb of the desk's effects have given back the last of it: `rings`, counted in the desk's beats while the sound runs.
// Every change goes to whoever listens as "change" (the page's header, the music that keeps the screen awake), and on the rig as
// "live" (an event's host serves its listeners by it). Each open input in a deck's place that is heard, or no longer is, is told
// on the rig as "transport", as a deck's start and stop are, so the recorder's list of what was played has it.
// No page in it: `say` speaks, and a test gives stand-ins for the browser's part.

import { captureSession, inputDelay, inputDevices, keepInputs, keptInputs, openInput } from "./device.js";
import { tailBeats } from "./kinds.js";
import { moduleWords, typeOf } from "./names.js";
import { LINES, sounding } from "./rig.js";
import { tabRule } from "./tabs.js";
import { joined, list, t, words } from "./text.js";
import { sayShort } from "./units.js";

/** @typedef {import("./rig.js").Rig} Rig */
/** @typedef {Awaited<ReturnType<typeof openInput>>} Opened */
/** @typedef {{ id: string, module: any, ended: boolean, input: Opened | null, engine: any, port: number }} Entry */

/** What each kind of live input is to the browser (web-audio-kit's INPUT_KINDS): a voice, which it may clean up, a line, which comes in as it is, or another tab. */
const ASKS = Object.freeze({ mic: /** @type {const} */ ("voice"), line: /** @type {const} */ ("line"), tab: /** @type {const} */ ("tab") });
/** Whether a module is a live input. @param {{ type: string } | null | undefined} m */
export const isInput = (m) => !!m && Object.hasOwn(ASKS, m.type);

/** A live input's state (kinds.js): closed, with nothing to say. @typedef {{ state: "closed" | "opening" | "open", why: string, applied: Record<string, any> | null, name: string, delay: ReturnType<typeof inputDelay> | null }} Live */
/** @type {Readonly<Live>} */
const CLOSED = Object.freeze({ state: "closed", why: "", applied: null, name: "", delay: null });

/** The browser's voice processing, as its track says it is applied: on, off, or not said. */
const ON = words({ echoCancellation: "input.echo.on", noiseSuppression: "input.noise.on", autoGainControl: "input.auto.on" });
const OFF = words({ echoCancellation: "input.echo.off", noiseSuppression: "input.noise.off", autoGainControl: "input.auto.off" });
const UNSAID = words({ echoCancellation: "input.echo.unsaid", noiseSuppression: "input.noise.unsaid", autoGainControl: "input.auto.unsaid" });
/** A port that is closed fades out within this long (ms: a glide and a reading or two); a sound that stands still gives no word, and the capture ends all the same. */
const FADE_MS = 250;
const PROCESSING = /** @type {(keyof typeof ON)[]} */ (Object.keys(ON));

/**
 * What the browser really applied to an input (openInput's `applied`: what its track says, not what was asked), in words, with
 * what that means for the person: a microphone from which nothing takes the speakers' sound, a line that is treated as a voice, a tab
 * that goes on playing by itself.
 * @param {string} type The module's kind.
 * @param {Record<string, any>} applied
 */
export function appliedWords(type, applied) {
  const what = PROCESSING.map((name) => (applied[name] === undefined ? UNSAID : applied[name] ? ON : OFF)[name]);
  if (applied.channelCount) what.push(t("input.channels", { n: applied.channelCount }));
  const bare = type === "mic" && !applied.echoCancellation;
  return joined([t("input.applied", { what: list(what) }), bare && t("mic.noecho"), LINES.has(type) && PROCESSING.some((name) => applied[name]) && t("line.processed"), type === "tab" && !applied.suppressLocalAudioPlayback && t("tab.twice")], "kit.sentences.stopped");
}

/** How late an input is by the browser's figures (device.js, inputDelay), in words. @param {{ captureMs: number | null, totalMs: number }} delay */
export const delayWords = ({ captureMs, totalMs }) => t(captureMs === null ? "input.delay.out" : "input.delay", { time: sayShort(totalMs / 1000) });

/** How often a tab's last sound is looked at while it rings out (ms). */
const RING_MS = 200;

/** What went wrong when the browser found no input to give (openInput's `reason`): the chosen one is away, or another program holds it. */
const MISSING = words({ OverconstrainedError: "input.no.chosen", NotReadableError: "input.no.busy", AbortError: "input.no.busy" });
const REFUSED = words({ "input-absent": "input.no.absent", "input-refused": "input.no.allowed", "input-missing": "input.no.device", "input-unusable": "input.no.usable" });

/** The same for a tab: the dialog was closed, or it gave what is no tab's sound. */
const NO_TAB = words({ "input-absent": "tab.cannot", "input-refused": "tab.no.shared", "input-silent": "tab.no.sound", "input-not-tab": "tab.no.tab", "input-unusable": "tab.no.usable", "input-missing": "input.no.open" });

/** Why an input did not open, in plain words: web-audio-kit's refusals (refusal.js), or the page's own (the sound did not start). @param {any} err @param {string} [type] The module's kind. */
export function whyClosed(err, type) {
  if (err?.plain) return err.message;
  if (type === "tab" && err?.values?.reason === "InvalidStateError") return t("tab.no.press"); // a hardware controller's key is no press to the browser
  if (type === "tab" && Object.hasOwn(NO_TAB, err?.code ?? "")) return NO_TAB[/** @type {keyof typeof NO_TAB} */ (err.code)];
  const reason = err?.values?.reason;
  if (err?.code === "input-missing" && Object.hasOwn(MISSING, reason)) return MISSING[/** @type {keyof typeof MISSING} */ (reason)];
  if (Object.hasOwn(REFUSED, err?.code ?? "")) return REFUSED[/** @type {keyof typeof REFUSED} */ (err.code)];
  console.warn("Patchdeck: the live input:", err);
  return t("input.no.open");
}

export class Inputs extends EventTarget {
  /** The inputs a person can choose from, as the browser last named them (none before it may be used). @type {{ id: string, name: string }[]} */
  devices = [];
  /** @type {Map<string, Entry>} the inputs open or opening now, by module */
  #entries = new Map();
  /** @type {Map<string, string>} each device's name while the browser gave one: some take the names back once an input is closed */
  #names = new Map();
  /** @type {Map<string, boolean>} which outside inputs are heard, as last told */
  #heard = new Map();
  /** @type {Record<string, any>} the device chosen for each input, { id, name }, by its module; by a kind, the one chosen last for it */
  #chosen;
  #listed = false;
  #warned = false;
  /** How often every input was closed at once (closeAll). */
  #closings = 0;
  /** How many tab inputs are fading out now. */
  #fading = 0;
  /** For how many of the desk's beats its effects may still give back a tab's sound, as counted last, at the context's time `#counted` (s). */
  #tail = 0;
  #counted = 0;
  /** @type {any} */
  #ringing = 0;

  /**
   * @param {{ rig: Rig, ctx: AudioContext | null, row: import("./device.js").Settings, start: () => Promise<any>, say: (text: string) => void,
   *   tabs?: boolean, open?: typeof openInput, find?: typeof inputDevices, session?: typeof captureSession, store?: Storage | null, g?: any }} parts
   *   `start` starts the sound (the page's; its error's words are for the person where it is `plain`), `say` speaks one event;
   *   `tabs`: this browser can give the sound of another tab (device.js, tabSound); the rest is the browser's own, or a test's.
   */
  constructor({ rig, ctx, row, start, say, tabs = true, open = openInput, find = inputDevices, session = captureSession, store, g = globalThis }) {
    super();
    this.rig = rig;
    this.ctx = ctx;
    this.row = row;
    this.start = start;
    this.say = say;
    this.tabs = tabs;
    this.ask = open;
    this.find = find;
    this.session = session;
    this.store = store;
    this.#chosen = keptInputs(store);
    rig.addEventListener("change", (e) => {
      this.#follow();
      // an effects unit that is switched, or takes another desk's controls: what it holds may ring for longer
      if (/** @type {CustomEvent} */ (e).detail.what !== "track") for (const m of rig.modules.values()) this.#holds(m);
    });
    rig.addEventListener("set", (e) => {
      const { id, control } = /** @type {CustomEvent} */ (e).detail;
      if (control === "hear") this.#tell();
      this.#holds(rig.get(id));
    });
    g.navigator?.mediaDevices?.addEventListener?.("devicechange", () => this.refresh());
    // the page goes for good (closed, another address, put away): the captures end at once, not after a fade no one renders
    g.addEventListener?.("pagehide", () => {
      for (const entry of this.#entries.values()) entry.input?.stop();
      this.closeAll();
    });
  }

  /** Whether an input is open or opening. */
  get active() {
    return this.#entries.size > 0;
  }

  /** Whether the last of a tab's sound is still on the desk: its input fades out, or the effects give it back. */
  get rings() {
    return this.#fading > 0 || this.#left() > 0;
  }

  /** The beats of it that are left. (While the sound is stopped nothing rings out.) */
  #left() {
    const now = this.ctx?.currentTime ?? 0;
    this.#tail = Math.max(0, this.#tail - ((now - this.#counted) * this.rig.bpm) / 60);
    this.#counted = now;
    return this.#tail;
  }

  /** An effects unit was moved, or a tab input that it may have heard closes: from now it gives back a tab's sound for as long as it is set to. @param {any} m */
  #holds(m) {
    const tab = [...this.#entries.values()].some(({ module }) => module.type === "tab" && module.live.state === "open");
    if (m?.type === "fx" && (tab || this.rings)) this.#tail = Math.max(this.#left(), tailBeats(m.controls));
  }

  /** Looks now and again until it has rung out; then whoever waits for that is told (an event's host: a guest who listens gets the mix). */
  #ringOut() {
    clearTimeout(this.#ringing);
    if (this.rings) return void (this.#ringing = setTimeout(() => this.#ringOut(), RING_MS));
    this.rig.dispatchEvent(new CustomEvent("live", { detail: { id: "" } }));
    this.#changed();
  }

  /**
   * The device chosen for the input of module `id`, by its id now ("": the browser's own choice). An input for which nothing
   * was chosen yet starts from the last choice for its kind, and keeps that one when another input gets a new choice. A browser
   * may give its devices new ids on a later visit, so one whose id is not listed is found again by its name.
   * @param {string} id
   */
  chosen(id) {
    const { id: device = "", name = "" } = (this.#chosen[id] ??= this.#chosen[typeOf(id)] ?? { id: "", name: "" });
    if (!device || this.devices.some((d) => d.id === device)) return String(device);
    return (name && this.devices.find((d) => d.name === name)?.id) || String(device);
  }

  /**
   * The input for a module, from the device chosen for it, never quietly from another one, and that device. Where the browser
   * does not know the kept id and has not named its devices yet (it does so once a page may use one), it is asked for its own
   * choice first, which ends at once, and the chosen one is then found by its name.
   * @param {string} id
   * @returns {Promise<{ input: Opened, device: string }>}
   */
  async #from(id) {
    const kind = ASKS[/** @type {keyof typeof ASKS} */ (typeOf(id))];
    const ask = async (/** @type {string} */ device) => ({ input: await this.ask(/** @type {AudioContext} */ (this.ctx), kind, device ? { deviceId: device } : {}), device });
    const wanted = this.chosen(id);
    try {
      return await ask(wanted);
    } catch (/** @type {any} */ err) {
      if (!wanted || err?.values?.reason !== "OverconstrainedError" || this.devices.some((d) => d.name)) throw err;
      const any = await ask("");
      await this.refresh().finally(() => any.input.stop());
      if (this.chosen(id) === wanted) throw err;
      return ask(this.chosen(id));
    }
  }

  /** Keeps the device chosen for the input of module `id` on this device. @param {string} id @param {string} device @param {string} name */
  #keep(id, device, name) {
    this.#chosen = { ...this.#chosen, [id]: { id: device, name }, [typeOf(id)]: { id: device, name } };
    keepInputs(this.#chosen, this.store);
  }

  /**
   * Opens the input of module `id`: call it inside a press's handler. The module says what it is doing (its `live`) and, if it
   * did not open, why. Talk and Hear are off when it opens: nobody hears it until the person says so.
   * @param {string} id
   */
  async open(id) {
    const module = /** @type {any} */ (this.rig.get(id));
    if (!isInput(module) || !module.on || this.#entries.has(id) || this.rig.visitors) return; // visitors never get a live input
    const waits = module.type === "tab" ? tabRule(this.rig) : ""; // something records or sends the desk's sound now
    if (waits) {
      this.#put(module, { why: waits });
      return this.say(waits);
    }
    /** @type {Entry} */
    const entry = { id, module, ended: false, input: null, engine: null, port: -1 };
    this.#entries.set(id, entry);
    // whatever the desk holds of them: the meter comes first, and nobody hears it until Talk or Hear is pressed
    this.#silent(module);
    this.#put(module, { state: "opening" });
    const begun = this.start(); // first, while the press still counts
    begun.catch(() => {});
    this.session(true);
    let device = "";
    try {
      if (!this.ctx) await begun; // no sound here at all: it says why
      ({ input: entry.input, device } = await this.#from(id));
      const sound = await begun;
      await sound.follow(); // the module's blocks are made
      if (entry.ended) return this.#end(entry); // closed while the browser asked
      Object.assign(entry, { engine: sound.engine, port: sound.portOf(module) });
      await sound.engine.input(entry.port, entry.input.source);
      if (entry.ended) return;
    } catch (err) {
      if (entry.ended) return this.#end(entry);
      return this.close(id, whyClosed(err, module.type));
    }
    const { applied, stream } = entry.input;
    const [track] = stream.getAudioTracks();
    if (device) this.#keep(id, device, track?.label ?? ""); // the one it came from, by its id of this visit and the name it goes by
    // the device was unplugged, or the browser or the system took it away (the page's own stop does not say so)
    track?.addEventListener("ended", () => !entry.ended && this.close(id, t(module.type === "tab" ? "tab.gone" : "input.gone")));
    this.#put(module, { state: "open", applied, name: track?.label ?? "", delay: inputDelay(/** @type {AudioContext} */ (this.ctx), applied, this.row) });
    const warn = module.type === "mic" && !this.#warned; // once a visit: the module's own line says it always
    if (warn) this.#warned = true;
    this.say(joined([t("input.opened", { name: moduleWords(id) }), warn && t("mic.howl")], "kit.sentences.stopped"));
    this.refresh(); // the browser names its inputs now
  }

  /**
   * Closes the input of module `id`, also one that is still opening: at once for the person (its Talk or Hear goes off), then the
   * port fades out and the capture ends. Resolves once it has.
   * @param {string} id
   * @param {string} [why] Why it closed by itself, or did not open, in words.
   */
  async close(id, why = "") {
    const entry = this.#entries.get(id);
    if (!entry) return;
    const { module } = entry;
    const heard = module.type === "tab" && module.live.state === "open"; // its sound was on the desk
    if (heard) {
      for (const m of this.rig.modules.values()) if (m.on && m.controls.engaged) this.#holds(m);
      this.#fading += 1;
    }
    this.#entries.delete(id);
    entry.ended = true;
    const refused = module.live.state === "opening" && why; // it never opened: only why is said
    module.hold?.(false);
    // (a module that has left the desk takes its controls with it)
    if (this.rig.get(id) === module) this.#silent(module);
    this.#put(module, { why });
    this.say(joined([!refused && t("input.closed", { name: moduleWords(id) }), why], "kit.sentences.stopped"));
    try {
      await this.#end(entry);
    } finally {
      if (heard) {
        this.#fading -= 1;
        this.#ringOut();
      }
    }
    if (!this.#entries.size) this.session(false);
  }

  /** Talk and Hear go off. @param {any} module */
  #silent(module) {
    for (const control of ["talk", "hear"]) if (control in module.controls) this.rig.set(module.id, control, false);
  }

  /** Closes every input: another desk is loaded, or the page goes. */
  closeAll() {
    this.#closings += 1;
    return Promise.all([...this.#entries.keys()].map((id) => this.close(id)));
  }

  /**
   * The person chose a device for this module's input: kept on this device, and an input that is open opens again from it (the
   * old one first closes: a browser may hold one microphone at a time). Another input keeps its own.
   * @param {string} id @param {string} device
   */
  async choose(id, device) {
    if (!this.rig.get(id) || device === this.chosen(id)) return;
    this.#keep(id, device, this.devices.find((d) => d.id === device)?.name ?? "");
    if (!this.#entries.has(id)) return this.#changed();
    const [module, closings] = [this.rig.get(id), this.#closings];
    await this.close(id);
    if (this.rig.get(id) === module && this.#closings === closings) await this.open(id); // another desk came meanwhile: that opens nothing
  }

  /** Asks the browser for its inputs again: it names them once one was opened, and says when one is plugged in or out. */
  async refresh() {
    const were = this.devices;
    const now = await this.find();
    for (const { id, name } of now) if (name) this.#names.set(id, name);
    this.devices = now.map(({ id, name }) => ({ id, name: name || (this.#names.get(id) ?? "") }));
    // an open input whose device has left the list: a browser that does not end its track closes it here
    for (const { id, module } of [...this.#entries.values()]) {
      const from = module.live.applied?.deviceId;
      if (now.length && were.some((d) => d.id === from) && !now.some((d) => d.id === from)) this.close(id, t("input.gone"));
    }
    this.#changed();
  }

  /** The desk changed: an input whose module left it or was switched off closes. */
  #follow() {
    for (const { id, module } of [...this.#entries.values()]) if (this.rig.get(id) !== module || !module.on) this.close(id);
    if (!this.#listed && [...this.rig.modules.values()].some(isInput)) {
      this.#listed = true;
      this.refresh();
    }
    this.#tell();
  }

  /** An input in a deck's place that is heard now, or no longer is, is told as a deck's start and stop. */
  #tell() {
    for (const m of this.rig.modules.values()) {
      if (!LINES.has(m.type)) continue;
      const now = sounding(m);
      if (now === (this.#heard.get(m.id) ?? false)) continue;
      this.#heard.set(m.id, now);
      this.rig.dispatchEvent(new CustomEvent("transport", { detail: { id: m.id, playing: now } }));
    }
    for (const id of this.#heard.keys()) if (!this.rig.get(id)) this.#heard.delete(id);
  }

  /** The end of an input: its port fades out, then the capture ends. Safe to call twice. @param {Entry} entry */
  async #end({ engine, port, input }) {
    if (engine && port >= 0) await Promise.race([engine.input(port, null).catch((/** @type {any} */ err) => console.warn("Patchdeck: the live input:", err)), new Promise((go) => setTimeout(go, FADE_MS))]);
    input?.stop();
  }

  /** @param {any} module @param {Partial<Live>} live */
  #put(module, live) {
    module.live = { ...CLOSED, ...live };
    this.rig.dispatchEvent(new CustomEvent("live", { detail: { id: module.id } }));
    this.#tell();
    this.#changed();
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }
}
