// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Made-up songs for a desk that only shows itself: the guide's pictures (guide/pictures.js) and the page opened with ?demo, which
// loads no sound engine. Each has a shape to look at and makes no sound.

import { t } from "./text.js";

/** By the letter of the deck they are on. @type {Readonly<Record<string, { seed: number, bpm: number, title: string, start: number }>>} */
const SONGS = Object.freeze({
  A: { seed: 7, bpm: 124, title: t("starter.one"), start: 130 },
  B: { seed: 21, bpm: 126, title: t("starter.two"), start: 40 },
  C: { seed: 34, bpm: 122, title: t("demo.track.c"), start: 72 },
  D: { seed: 55, bpm: 128, title: t("demo.track.d"), start: 200 },
});

/** A desk with a made-up song on each of its decks. @template {{ modules: any[] }} T @param {T} setup @returns {T} */
export const withSongs = (setup) => ({ ...setup, modules: setup.modules.map((m) => (m.type === "deck" ? { ...m, ...SONGS[m.deck] } : m)) });
