// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the type check knows of the design system's main entry. The kit is plain JavaScript; its
// helper modules (core, units, text, turn) are read as they are, and its elements are described here only
// as far as the app uses them (the comment at the top of the kit's src/index.js is its whole API).
export * from "../node_modules/@chethandvg/design-system/src/core.js";
export * from "../node_modules/@chethandvg/design-system/src/units.js";
export * from "../node_modules/@chethandvg/design-system/src/text.js";
export * from "../node_modules/@chethandvg/design-system/src/turn.js";

/** Every module element of the kit's frame; its state, parts and helpers are the kit's. */
export class DjModule extends HTMLElement {
  [name: string]: any;
  static label: string;
  static caption: string;
  static ports: string;
}
export const clock: { reduced: boolean; system: boolean; frozen: boolean; seconds: number };
export function drive<T>(source: T): T;
export function release(source: unknown): void;
export function onFrame(fn: (seconds: number, clock: unknown) => void): () => void;
export function announce(text: string): void;
export function setTheme(name: string): void;
export function setControls(name: string, scope?: Element): void;
export function setMotion(reduced: boolean): void;
export function setTouch(on: boolean, scope?: Element): void;
/** The rig an element belongs to: the nearest ancestor (or the element itself) that carries one in `rig`. */
export function rigOf(element: Element | null): any;
/** Calls el.frame(seconds) once a frame while the element is on screen. */
export function watch(element: Element & { frame(seconds: number): void }): void;
export function unwatch(element: Element): void;
export function setRamp(name: string): void;
/** The light formula for canvas, in sixteen steps of level (level 0: the unlit lamp). */
export function shade(f: number, level: number): string;
/** A role token as a colour for canvas. */
export function tone(name: string): string;
/** One slot of a waveform: three nested pipes from `base` (both ways when `mirror`); `k` 0 an outline, above 0 lit by its bands, `on` how much light is there; `pipe` false: never an outline. */
export function slot(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, unit: number, lo: number, mi: number, hi: number, mirror: boolean, k?: number, on?: number, pipe?: boolean): void;
/** A ring of `n` slots round (R, R), slot j at j / n of a turn from the top (anticlockwise), lit by bands(j) as `slot` draws it with k(j). */
export function rim(ctx: CanvasRenderingContext2D, ring: { R: number; r0: number; reach: number; n: number; bands: (j: number) => number[]; k: (j: number) => number; light: number }): void;
/** Keeps a canvas's pixels in step with its box and the screen; clear `key` to draw again. */
export function surface(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number; k: number; key: string };
/** The seeds the page wears now, as it computes them (CSS text by seed name). */
export function themeSeeds(): Record<string, string>;
/** A theme of the person's own: its seeds over the named theme's; null takes them away. */
export function setSeeds(seeds: Record<string, string> | null): void;
/** The seeds setSeeds set, or null while a named theme is worn. */
export function ownSeeds(): Record<string, string> | null;
/** Seeds put on an element (the page's root by default) over its named theme, as setSeeds does it, keeping none; null takes them away. */
export function wearSeeds(seeds: Record<string, string> | null, scope?: HTMLElement): void;
/** Every pair the brief promises, in the theme and ramp a document (the page by default) wears now. */
export function themeContrast(doc?: Document): { pair: string; a: string; b: string; f?: number; ratio: number; need: number }[];
/** How strong and how red the light is there: the most a full light's lightness lies from an unlit lamp's, and the largest red share (on linear values) on the screen. */
export function themeLight(doc?: Document): { span: number; red: number };
/** The WCAG contrast ratio of two CSS colours. */
export function contrast(a: string, b: string): number;
/** A CSS colour as the sRGB a screen shows: [r, g, b] from 0 to 255. */
export function rgb(color: string): number[];
/** The relative luminance (WCAG) of an sRGB colour [r, g, b] from 0 to 255. */
export function luminance(rgb: number[]): number;
/** Every part of `host` with a name attribute, by its name. */
export function named(host: ParentNode): Record<string, any>;
