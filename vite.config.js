// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Vite only packs the app: its pages (the desk, the visuals' second screen and the guide), the modules, the engine's
// WebAssembly and its audio-thread file, the fonts. Two plugins here: one copies the recorded instruments' packs, where they
// are on this machine (instruments), one writes the service worker with the list of files it keeps (serviceWorker).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig } from "vite";

/** Every file under `dir`, as paths relative to it with forward slashes. */
const filesOf = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? filesOf(join(dir, name)).map((f) => `${name}/${f}`) : [name]));

/** The app's pages: the desk, the visuals' second screen, and the guide. */
const PAGES = Object.freeze({ main: "index.html", screen: "screen.html", guide: "guide.html" });

/** The recorded instruments' folder: beside web-audio-kit's code, and beside the app once it is packed (src/instruments.js, PACKS_HERE). */
const PACKS = { from: "node_modules/@chethandvg/web-audio-kit/instruments", to: "instruments" };
/** A pack's file: it is fetched when a person chooses its instrument, so the service worker does not take it up front. */
const isPack = (/** @type {string} */ name) => name.startsWith(`${PACKS.to}/`) && name.endsWith(".flac");

/**
 * The recorded instruments: their list (instruments.json), their credits and the packs it names. The packs are kept out of
 * git (web-audio-kit's README, "Instruments"), so a machine may have none: then nothing of them is in the build, and the app
 * offers the made instruments and says so. A set that is not whole, or not the one listed, stops the build: it never ships.
 */
export function instruments(from = PACKS.from) {
  return {
    name: "patchdeck-instruments",
    apply: "build",
    /** @this {any} */
    generateBundle() {
      const at = (/** @type {string} */ name) => join(from, name);
      const { packs } = JSON.parse(readFileSync(at("instruments.json"), "utf8"));
      const here = packs.filter((/** @type {{ file: string }} */ p) => existsSync(at(p.file)));
      if (!here.length) return this.warn("the recorded instruments' packs are not on this machine: this build has the made instruments only");
      const wrong = packs.filter((/** @type {{ file: string, bytes: number }} */ p) => !here.includes(p) || statSync(at(p.file)).size !== p.bytes);
      if (wrong.length) this.error(`the recorded instruments' packs are not the ones listed: ${wrong.map((/** @type {{ file: string }} */ p) => p.file).join(", ")}`);
      for (const name of ["instruments.json", "CREDITS.txt", ...packs.map((/** @type {{ file: string }} */ p) => p.file)]) this.emitFile({ type: "asset", fileName: `${PACKS.to}/${name}`, source: readFileSync(at(name)) });
    },
  };
}

function serviceWorker() {
  return {
    name: "patchdeck-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      // the pages besides the desk ("./") are written after this step, so they are named here from the input
      const pages = Object.values(PAGES).filter((p) => p !== PAGES.main && !(p in bundle));
      const files = [...Object.keys(bundle), ...filesOf("public"), ...pages].filter((f) => !f.endsWith(".map") && !isPack(f)).sort();
      const hash = createHash("sha256");
      for (const name of files) {
        const item = bundle[name];
        hash.update(name).update(item ? (item.type === "chunk" ? item.code : item.source) : readFileSync(pages.includes(name) ? name : join("public", name)));
      }
      const version = hash.digest("hex").slice(0, 12);
      const source = readFileSync("src/sw.js", "utf8")
        .replace('const VERSION = "dev";', `const VERSION = "${version}";`)
        .replace("const FILES = [];", `const FILES = ${JSON.stringify(["./", ...files.map((f) => `./${relative(".", f).replaceAll("\\", "/")}`)])};`);
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  base: "./",
  server: { port: 8891, strictPort: true, fs: { allow: [".."] } },
  preview: { port: 8892, strictPort: true },
  build: { target: "es2022", assetsInlineLimit: 0, sourcemap: false, rolldownOptions: { input: PAGES } },
  // The analysis worker (src/analyse.worker.js) is a module, as track-analysis's worker is.
  worker: { format: "es" },
  plugins: [instruments(), serviceWorker()],
});
