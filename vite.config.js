// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Vite only packs the app: its two pages (the desk and the visuals' second screen), the modules, the engine's
// WebAssembly and its audio-thread file, the fonts. The one plugin here writes the service worker with the list of files it keeps.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig } from "vite";

/** Every file under `dir`, as paths relative to it with forward slashes. */
const filesOf = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? filesOf(join(dir, name)).map((f) => `${name}/${f}`) : [name]));

/** The app's pages: the desk, and the visuals' second screen. */
const PAGES = Object.freeze({ main: "index.html", screen: "screen.html" });

function serviceWorker() {
  return {
    name: "patchdeck-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      // the pages besides the desk ("./") are written after this step, so they are named here from the input
      const pages = Object.values(PAGES).filter((p) => p !== PAGES.main && !(p in bundle));
      const files = [...Object.keys(bundle), ...filesOf("public"), ...pages].filter((f) => !f.endsWith(".map")).sort();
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
  plugins: [serviceWorker()],
});
