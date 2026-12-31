// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What plays on the host's desk, as its guests are told it (the message "now"), so that a deck or a looper on a guest's screen
// shows what the host's does: a deck's track (its length, beats, key and a small picture of its sound, never the sound) and
// its place, a looper's layers. A place is told once and counted on from then on by both sides (placeAt), so it is told again
// only when it went elsewhere: a jump, a loop, another speed. Beside them: the deck that leads and the key it sounds in (Stay in
// key keeps to it on a guest's screen too), and the sound each instrument has, with what its surface needs.
//   playsNow(rig, at)   the message's fields at the host's time `at` (ms)
//   moved(was, is)      whether the guests' picture of `was` is no longer what `is` says

import { BAND_NAMES, clamp, peakOf } from "@chethandvg/design-system/core.js";
import { wrapLoop } from "../rig.js";
import { leadKey } from "../scales.js";
import { plain } from "./message.js";

/** The slots a track's small picture has a band: a deck's whole-track bar on a tablet draws about as many. */
export const WAVE_SLOTS = 160;
/** A place further off than this is told again (ms): under what an eye sees on the whole-track bar or the ring. */
const PLACE_OFF_MS = 80;
/** The picture's levels, one character each (base64url's own). */
const LEVELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** @type {WeakMap<object, string>} each track's picture, made once */
const waves = new WeakMap();
/** A track's picture: WAVE_SLOTS characters a band, low, mid, high; "" while it has none. @param {any} track */
function waveOf(track) {
  if (!track.columns) return "";
  let wave = waves.get(track);
  if (wave === undefined) {
    const per = track.columns / WAVE_SLOTS;
    wave = BAND_NAMES.map((band) => Array.from({ length: WAVE_SLOTS }, (_, i) => LEVELS[Math.round(clamp(peakOf(track, band, i * per, (i + 1) * per)) * (LEVELS.length - 1))]).join("")).join("");
    waves.set(track, wave);
  }
  return wave;
}
/** The picture read back: each band's levels, 0 to 1. @param {string} wave @returns {{ columns: number, low: Float32Array, mid: Float32Array, high: Float32Array }} */
export function waveFrom(wave) {
  const columns = Math.floor(wave.length / BAND_NAMES.length);
  return /** @type {any} */ ({ columns, ...Object.fromEntries(BAND_NAMES.map((band, b) => [band, Float32Array.from({ length: columns }, (_, i) => Math.max(0, LEVELS.indexOf(wave[b * columns + i])) / (LEVELS.length - 1))])) });
}

/** @param {any} m A deck with a track. @param {number} at */
function deckSaid(m, at) {
  const { deck, loop } = m;
  const { track } = deck;
  const key = track.keyInfo;
  return {
    module: m.id,
    title: plain(String(track.title ?? ""), 200),
    playing: !!deck.playing,
    track: { seconds: track.seconds, bpm: track.bpm, t0: track.t0 ?? 0, from: track.from ?? 0, beats: track.beats, grid: !!deck.grid, chosen: track.tempo?.chosen >= 0, wave: waveOf(track), ...(key && { key: { name: key.name, tonic: key.tonic, minor: key.minor, sure: key.confidence } }) },
    place: { at, beat: deck.beat, rate: deck.rate, runs: !!deck.playing && m.on, cue: deck.cue, cues: m.cues.map((/** @type {number | null} */ c) => c ?? -1), ...(loop && { loop: { from: loop.from, to: loop.to, on: loop.on, beats: loop.beats ?? 0 } }) },
  };
}

/** How long a loop of `bars` lasts, in ms. @param {{ bars: number, bpm: number }} loop */
export const loopMs = ({ bars, bpm }) => (bars * 4 * 60000) / bpm;

/** @param {any} m A looper. @param {number} at */
function loopSaid(m, at) {
  const [bars, bpm] = [m.bars, m.loopBpm ?? 0];
  const first = m.layers.length === 1 && m.layers[0].state === "waiting";
  return {
    module: m.id,
    bars,
    bpm,
    // when the turn it is in began, or, for a first take that waits, when it will begin
    turn: !bars || !bpm ? 0 : first ? at + m.wait * 1000 : at - m.at * loopMs({ bars, bpm }),
    layers: m.layers.map((/** @type {{ state: string }} */ l) => l.state[0]).join(""),
  };
}

/** @param {any} m An instrument with a sound. */
function soundSaid({ id, info }) {
  const [low, high] = info.keys;
  const lasts = info.lasts(Math.round((low + high) / 2)) || info.lasts(low); // one key for all: the middle one, or where a drum kit has none there its lowest
  return { module: id, sound: info.id, keys: info.keys, ring: !!info.ring, release: info.release, ...(lasts < Infinity && { lasts }) };
}

/** @param {import("../rig.js").Rig} rig @param {number} at The host's time, ms. */
export function playsNow(rig, at) {
  const all = /** @type {any[]} */ ([...rig.modules.values()]);
  const { key, deck } = leadKey(rig);
  return {
    decks: all.filter((m) => m.type === "deck" && m.deck?.track && m.deck.track.loaded !== false).map((m) => deckSaid(m, at)),
    loops: all.filter((m) => m.type === "looper").map((m) => loopSaid(m, at)),
    ...(deck && { lead: { deck, ...(key && { key: { ...key, sure: key.sure ?? 0 } }) } }),
    instruments: all.filter((m) => m.type === "instrument" && m.info).map(soundSaid),
  };
}
/** @typedef {ReturnType<typeof deckSaid>} DeckSaid @typedef {ReturnType<typeof loopSaid>} LoopSaid */

/** The beat a deck said to be at `place` is at at the host's time `at`: counted on, round its loop, and no further than its track. @param {DeckSaid} said @param {number} at */
export function placeAt({ track, place }, at) {
  if (!place.runs) return place.beat;
  const beat = place.beat + ((at - place.at) / 60000) * track.bpm * place.rate;
  return Math.min(track.beats, place.loop?.on ? wrapLoop({ track }, place.loop, beat) : beat);
}

/** What a deck or a looper says besides its place, as text. @param {any} said */
const stands = ({ place, turn, ...rest }) => JSON.stringify([rest, place && { ...place, at: 0, beat: 0 }]);

/** @param {ReturnType<typeof playsNow> | null} was @param {ReturnType<typeof playsNow>} is */
export function moved(was, is) {
  if (!was || was.decks.length !== is.decks.length || was.loops.length !== is.loops.length) return true;
  if (JSON.stringify([was.lead, was.instruments]) !== JSON.stringify([is.lead, is.instruments])) return true;
  return (
    is.decks.some((d, i) => stands(was.decks[i]) !== stands(d) || Math.abs(placeAt(was.decks[i], d.place.at) - d.place.beat) * 60000 > PLACE_OFF_MS * d.track.bpm) ||
    is.loops.some((l, i) => {
      if (stands(was.loops[i]) !== stands(l)) return true;
      const off = l.bars && l.bpm ? Math.abs(l.turn - was.loops[i].turn) % loopMs(l) : 0;
      return Math.min(off, loopMs(l) - off) > PLACE_OFF_MS;
    })
  );
}
