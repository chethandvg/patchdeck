// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// <pd-waves>: the shared strip of waveforms (DESIGN.md section 9): with three or four decks of form 4 or more
// on the desk, their close-up waveforms stand one above the other, in the channels' order (C, A, B, D), so
// beats are lined up by eye. Each row has the deck's letter and pips and is named "Deck C waveform". It draws
// each deck's music as the deck itself would (energyOf, and the light of the deck's displays), and finds its
// rig as a module does (the stage's); the desk shows it and takes the close-ups out of those decks
// (without="wave", main.js).

import { rigOf, unwatch, watch } from "@chethandvg/design-system";
import { CHANNEL_ORDER } from "../free.js";
import { formOf } from "../rig.js";
import { att, t } from "../text.js";
import { energyOf } from "./deck.js";
import "./waves.css";

/** The deck form that has the close-up waveform. */
const WAVE_FORM = 4;

class PdWaves extends HTMLElement {
  /** @type {any} */
  rig = null;
  /** @type {{ letter: string, wave: any, energy: number, deck: any }[]} */
  rows = [];
  shown = "";

  connectedCallback() {
    this.classList.add("dj-shell");
    this.setAttribute("role", "group");
    this.setAttribute("aria-label", t("waves.name"));
    watch(this);
  }

  disconnectedCallback() {
    unwatch(this);
    this.rig?.removeEventListener("change", this);
    this.rig = null;
  }

  /** The rig changed: the rows follow the decks it holds. */
  handleEvent() {
    this.#build();
  }

  /** The letters of the decks that have a close-up, in the channels' order. */
  get letters() {
    return CHANNEL_ORDER.filter((l) => {
      const m = this.rig?.get(`deck:${l}`);
      return m && formOf(m.spec) >= WAVE_FORM;
    });
  }

  #build() {
    const letters = this.letters;
    if (letters.join() === this.shown) return;
    this.shown = letters.join();
    this.innerHTML = letters.map((l) => `<div class="pw-row" role="group" ${att("aria-label", "waves.deck", { deck: l })}><span class="pw-name" aria-hidden="true">${l}<span class="dj-pips">${"<i></i>".repeat("ABCD".indexOf(l) + 1)}</span></span><dj-wave mode="close"></dj-wave></div>`).join("");
    const waves = [...this.querySelectorAll("dj-wave")];
    this.rows = letters.map((letter, i) => ({ letter, wave: waves[i], energy: 0, deck: null }));
  }

  /** @param {number} dt */
  frame(dt) {
    const rig = rigOf(this);
    if (rig !== this.rig) {
      this.rig?.removeEventListener("change", this);
      rig?.addEventListener("change", this);
      this.rig = rig;
      this.#build();
    }
    const stage = this.closest("dj-stage");
    for (const row of this.rows) {
      const state = this.rig?.get(`deck:${row.letter}`);
      if (!state?.deck) continue;
      if (row.deck !== state.deck.track) {
        row.deck = state.deck.track; // a new track, or its analysis: the wave takes the deck again
        row.wave.deck = state.deck;
      }
      row.energy = energyOf(row.energy, state, dt);
      const element = /** @type {any} */ (stage?.querySelector(`dj-deck[module="deck:${row.letter}"]`));
      row.wave.draw(element?.gate?.("displays") ?? 1, row.energy, state);
    }
  }
}

if (!customElements.get("pd-waves")) customElements.define("pd-waves", PdWaves);
