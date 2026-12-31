// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Where a placed sound is (the Space module: kinds.js, "space"; its picture: modules/space.js): the numbers of a place as the
// desk holds them, as the engine takes them and as the view from above shows them. No page in it: it runs in Node.
//   A place is six shares from 0 to 1, as every slider of the desk, so a file, a link, a guest and a hardware knob give them
//   as they give any other: its side (0.5 straight ahead, 0 and 1 behind), its height (0.5 level with the ears), its distance
//   (0.5 is 1 m), how it moves (none, a circle, a fly-past), how long that takes (a choice of beats) and how large it is.
//   The view from above has the listener in the middle, front at the top, and the farthest place at its edge; a distance is
//   as far from the middle there as it is along its slider, so 1 m, where a sound is at its own level, is halfway out.

import { clamp } from "@chethandvg/design-system/core.js";
import { CONTROLS } from "@chethandvg/web-audio-kit/table.js";
import { num, t } from "./text.js";
import { sayBeats } from "./units.js";

/** The farthest place, and the one up to which a sound keeps its own level, in metres (the engine's). */
export const FAR = CONTROLS.distance.max;
export const NEAR = CONTROLS.distance.default;
/** The lowest and the highest a sound may stand, in degrees over the ears. */
const [LOWEST, HIGHEST] = [CONTROLS.elevation.min, CONTROLS.elevation.max];
/** How a place moves, in the engine's order (its `move`: 0, 1, 2). */
export const MOVES = Object.freeze(["none", "circle", "fly"]);
/** The lengths a movement may have, in beats: each twice the one before, over the engine's whole range. */
export const MOVE_BEATS = Object.freeze(Array.from({ length: 1 + Math.log2(CONTROLS.move_beats.max / CONTROLS.move_beats.min) }, (_, i) => CONTROLS.move_beats.min * 2 ** i));
/** The parts of a place, in the order the desk holds them. */
export const PARTS = Object.freeze(["side", "height", "distance", "move", "beats", "size"]);
/** A new place: straight ahead at 1 m, not moving, so on speakers a sound is heard as it was until it is moved. */
export const PLACE = Object.freeze([0.5, 0.5, 0.5, 0, MOVE_BEATS.indexOf(CONTROLS.move_beats.default) / (MOVE_BEATS.length - 1), 1]);

/**
 * The name of the control that holds the place of the sound `id` leaves: by its letter for a deck or an outside input and
 * every part of its strip ("atA"), so the place stays as the strip changes; by its kind and number for a player ("atPads2").
 * @param {string} id
 */
export function placeName(id) {
  const [stem, which = ""] = id.split(":");
  return /^[A-Z]$/.test(which) ? `at${which}` : `at${stem[0].toUpperCase()}${stem.slice(1)}${which}`;
}

/** Powers of a distance's share: half of the way is NEAR, all of it FAR. */
const REACH = Math.log2(FAR / NEAR);
/** A share of the way out as metres. @param {number} v */
export const metresOf = (v) => (v > 0 ? FAR * v ** REACH : 0);
/** Metres as a share of the way out. @param {number} m */
export const shareOf = (m) => (m > 0 ? clamp((m / FAR) ** (1 / REACH)) : 0);
/** Degrees round the listener, 90 to the right, of a slider whose middle is straight ahead. @param {number} v */
export const degreesOf = (v) => (v - 0.5) * 360;
const RAD = Math.PI / 180;
const heightOf = (/** @type {number} */ v) => (v < 0.5 ? (1 - 2 * v) * LOWEST : (2 * v - 1) * HIGHEST);
const heightShare = (/** @type {number} */ degrees) => (degrees < 0 ? 0.5 - degrees / LOWEST / 2 : 0.5 + degrees / HIGHEST / 2);

/** One of a list, by a share of the way through it. @template T @param {readonly T[]} list @param {number} v @returns {T} */
const oneOf = (list, v) => list[Math.round(clamp(v) * (list.length - 1))];
/** The share that picks item `i` of a list. @param {readonly unknown[]} list @param {number} i */
export const pickOf = (list, i) => i / (list.length - 1);

/**
 * A place as the engine takes it: degrees, metres, the movement's number and its beats.
 * @param {readonly number[]} place
 */
export const spotOf = ([side, height, distance, move, beats, size]) => ({ azimuth: degreesOf(side), elevation: heightOf(height), distance: metresOf(distance), move: MOVES.indexOf(oneOf(MOVES, move)), move_beats: oneOf(MOVE_BEATS, beats), size });

/**
 * Where a place stands with nothing moving, as the engine's reading says it: metres to the right and to the front, with every
 * place turned by `turn` degrees.
 * @param {readonly number[]} place @param {number} [turn] @returns {[number, number]}
 */
export function homeOf(place, turn = 0) {
  const { azimuth, elevation, distance } = spotOf(place);
  const flat = distance * Math.cos(elevation * RAD);
  return [flat * Math.sin((azimuth + turn) * RAD), flat * Math.cos((azimuth + turn) * RAD)];
}

/** Metres to the right and to the front as a point of the view from above: x to the right, y down, -1 to 1 from edge to edge. @param {readonly number[]} at @returns {[number, number]} */
export function pointOf([right, front]) {
  const m = Math.hypot(right, front);
  const k = m > 0 ? shareOf(m) / m : 0;
  return [right * k, -front * k || 0];
}

/**
 * `place` moved so that it stands at the point (x, y) of the view from above, every place turned by `turn` degrees. A sound
 * that is over the ears or under them keeps its height in metres, as a thing carried across a room does: its angle grows as it
 * comes near, and at the least the engine takes it stays there.
 * @param {readonly number[]} place @param {number} x @param {number} y @param {number} [turn] @returns {number[]}
 */
export function movedTo(place, x, y, turn = 0) {
  const out = Math.min(1, Math.hypot(x, y));
  const flat = metresOf(out);
  const { elevation, distance } = spotOf(place);
  const up = distance * Math.sin(elevation * RAD);
  const angle = up ? Math.max(Math.atan2(up, flat) / RAD, LOWEST) : 0;
  const far = up && angle > LOWEST ? Math.hypot(flat, up) : flat / Math.cos(angle * RAD);
  // straight in the middle no side is meant: it keeps the one it had
  const side = out ? (((Math.atan2(x, -y) / RAD - turn) / 360 + 0.5) % 1 + 1) % 1 : place[0];
  return [side, heightShare(angle), shareOf(Math.min(FAR, far)), ...place.slice(3)];
}

// --- in words, as the sliders and a screen reader say them ---------------------------------------------------------------

/** A turn to one side, in whole degrees: "60° right"; `none` where it is none. @param {number} v @param {string} none */
const sayDegrees = (v, none) => {
  const d = Math.round(degreesOf(v));
  return !d ? none : t(d > 0 ? "space.right" : "space.left", { v: Math.abs(d) });
};
/** Where a side points: "ahead", "60° right", "behind". @param {number} v */
export const saySide = (v) => (Math.abs(Math.round(degreesOf(v))) === 180 ? t("space.behind") : sayDegrees(v, t("space.ahead")));
/** How far the whole field is turned. @param {number} v */
export const sayTurn = (v) => sayDegrees(v, t("space.turn.none"));
/** How far off a sound is: "2.0 m"; in the middle of the head at 0. @param {number} v */
export const sayDistance = (v) => (v > 0 ? t("unit.metres", { v: num(metresOf(v), { digits: 1 }) }) : t("space.inside"));
/** How high a sound stands: "level", "45° up". @param {number} v */
export const sayHeight = (v) => {
  const d = Math.round(heightOf(v));
  return !d ? t("space.level") : t(d > 0 ? "space.up" : "space.down", { v: Math.abs(d) });
};
/** A place in one line: "60° right, 2.0 m, level; a circle in 8 beats". @param {readonly number[]} place */
export function sayPlace(place) {
  const { move, move_beats } = spotOf(place);
  const at = { side: saySide(place[0]), distance: sayDistance(place[2]), height: sayHeight(place[1]) };
  return move ? t(move === 1 ? "space.at.circle" : "space.at.fly", { ...at, beats: sayBeats(move_beats) }) : t("space.at", at);
}
/** What can be heard of a place on what this device is heard on. Split sends the mix out in mono whatever is chosen, so it is asked first. @param {boolean} phones Headphones are chosen. @param {boolean} split The master's route is Split. */
export const sayHeard = (phones, split) => t(split ? "space.on.split" : phones ? "space.on.phones" : "space.on.speakers");
