// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The one service worker: it keeps the app's own files on the device, so that Patchdeck opens
// without a network after the first visit. It never stores music: tracks are read from the
// device's own files. The build (vite.config.js) writes the version and the list of files in.
//
// A new version waits: it takes over only when every Patchdeck page has closed, or when the person
// taps Update (main.js sends "update"). Until then an open page keeps the old version and its files,
// so nothing it still needs disappears under it.

const VERSION = "fd0072705847";
/** @type {string[]} */
const FILES = ["./","./assets/alac-worker-BOjdqFoZ.js","./assets/analyse.worker-BlFRa0-X.js","./assets/main-C6D33RXV.css","./assets/main-KbqX8nfq.js","./assets/martian-mono-latin-ext-wdth-normal-DeTdBbNh.woff2","./assets/martian-mono-latin-wdth-normal-1TqSgyfh.woff2","./assets/processor-D0pamLHT.js","./assets/read.worker-861O428A.js","./assets/record.worker-Byb_rBNF.js","./assets/screen-XtUAFkia.js","./assets/track_analysis_wasm_bg-BkWRMwIj.wasm","./assets/unbounded-latin-ext-wght-normal-D6H-S6MW.woff2","./assets/unbounded-latin-wght-normal-D5afBTBx.woff2","./assets/visuals-C2KUKiO7.js","./assets/visuals-DTdvlRkp.css","./assets/web-audio-kit-D7wHXkf-.wasm","./fonts/OFL-Martian-Mono.txt","./fonts/OFL-Unbounded.txt","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./licenses/Apache-2.0.txt","./licenses/NOTICE-web-audio-kit.txt","./licenses/analysis.txt","./licenses/engine.txt","./manifest.webmanifest","./screen.html"];
const CACHE = `patchdeck-${VERSION}`;
const sw = /** @type {any} */ (self);

// Every file is fetched past the browser's own HTTP cache ("reload"): a host such as GitHub Pages lets
// the browser keep a file for ten minutes, and the new version's copy must not be the old page.
sw.addEventListener("install", (/** @type {any} */ e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});

sw.addEventListener("message", (/** @type {any} */ e) => {
  if (e.data === "update") sw.skipWaiting();
});

sw.addEventListener("activate", (/** @type {any} */ e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("patchdeck-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

// The app's own files from the device first; anything else from the network as usual.
sw.addEventListener("fetch", (/** @type {any} */ e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true, cacheName: CACHE }).then((hit) => hit ?? fetch(req)));
});
