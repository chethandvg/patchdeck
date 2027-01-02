// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The one service worker: it keeps the app's own files on the device (the pages, the modules, the sound engine and the
// analysis with their WebAssembly, the fonts), so that Patchdeck opens and plays without a network after the first
// visit. Music is never in this cache: the Library keeps its copies as files in the origin's private storage
// (room.js, library/), and a track without a copy is read from the device's own file. The recorded instruments' packs are
// not in it either: the page keeps each one a person chose (instruments.js, PACK_CACHE, a cache no version deletes). The
// build (vite.config.js) writes the version and the list of files in.
//
// A new version waits: it takes over only when every Patchdeck page has closed, or when the person taps Update
// (main.js sends "update", and never while music plays). The files of the version that was in use before it are kept
// as well: a page that was left open on that version, while another page took the update, still finds what it has not
// loaded yet (a worker's file, a module asked for late), also with no network. Which version that is, is written down
// as each version takes over (RECORD): every other version is deleted, also one that waited and was replaced by a
// newer one before it ever ran, and one whose files never all came.

const VERSION = "ec7a999bfecc";
/** @type {string[]} */
const FILES = ["./","./assets/alac-worker-Jf6UzMiV.js","./assets/analyse.worker-CLVlJ5tX.js","./assets/app-B_U1c3XW.js","./assets/app-ChitXtkd.css","./assets/calm-DsAG4C_t.js","./assets/control-CG8dwgLb.js","./assets/delay-DGffHhax.css","./assets/delay-uUrAmNiI.js","./assets/desks-BdkAIsmZ.js","./assets/ear-DqNfzvR6.js","./assets/engrave-Bqjtj9Pu.js","./assets/free-iRtBQx6f.js","./assets/guest-Dge2xSYA.js","./assets/guide-DAjdS6mi.js","./assets/guide-DxbZWwiH.css","./assets/hold-DQ41mPHN.js","./assets/inputs-BUTPCu7p.js","./assets/instrument-D_AA9dqt.css","./assets/instrument-DjEsSexP.js","./assets/kinds-dUNic2Uy.js","./assets/lessons-97eQ-swk.js","./assets/lessons-DRg4jZjj.css","./assets/level-limit-DWQM8lMR.js","./assets/link-B5pmtbM1.js","./assets/link-DlAtaJaZ.js","./assets/made-worker-t1Tkqr-0.js","./assets/main-BoeSzdlu.js","./assets/main-DGQdf4a1.css","./assets/martian-mono-latin-ext-wdth-normal-DeTdBbNh.woff2","./assets/martian-mono-latin-wdth-normal-1TqSgyfh.woff2","./assets/message-CDi5L05K.js","./assets/names-BGyfdzFh.js","./assets/parts-6DZQuDOf.js","./assets/parts-BSStaJhF.js","./assets/parts-DhcObauz.js","./assets/picks-enPrFGaa.js","./assets/picture-C8AAl34B.js","./assets/pictures-DdCe3qyf.js","./assets/play-keys-CLIlaOwA.js","./assets/preload-helper-DUTjbZNf.js","./assets/processor-CwT5v4H5.js","./assets/qr-view-2YpvlTcQ.css","./assets/qr-view-CieMVU3p.js","./assets/qr.worker-DoOc_3Xt.js","./assets/read.worker-BEwXC5hO.js","./assets/record.worker-DqRJTKLM.js","./assets/roles-Bjpq-qdb.js","./assets/schema-BoTBb9O4.js","./assets/screen-BejX7wxN.js","./assets/screen-Cxl8GR55.js","./assets/screen-DKiST10W.css","./assets/share-YC81S8cV.js","./assets/sheet-Ds-pVXrn.js","./assets/speaker-guest-PsgWJKyK.js","./assets/speaker-host-D3tR9GYP.js","./assets/src-DGMGyowW.js","./assets/table-QL_MHNKq.js","./assets/theme-editor-BW66WBl8.css","./assets/theme-editor-C4yG8Cps.js","./assets/theme-file-BddgX_Wu.js","./assets/themes-BgI8VMUF.js","./assets/tick-worker-Cr_ocxMO.js","./assets/together-BIrWk2NC.js","./assets/track_analysis_wasm_bg-C2Y6U8Wg.wasm","./assets/twice-CsB6E-WT.js","./assets/unbounded-latin-ext-wght-normal-D6H-S6MW.woff2","./assets/unbounded-latin-wght-normal-D5afBTBx.woff2","./assets/units-DrleDSOh.js","./assets/visitor-mode-B_Xaiw2A.js","./assets/visitor-mode-CG7JWuc6.css","./assets/visuals-sDJ7EzF3.js","./assets/voice-Dos8WrKF.js","./assets/web-audio-kit-CqIxtMoH.wasm","./assets/words-Ccnm-k5q.js","./assets/workshop.worker-Bi6hfg-d.js","./fonts/OFL-Martian-Mono.txt","./fonts/OFL-Unbounded.txt","./guide.html","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./instruments/CREDITS.txt","./instruments/instruments.json","./licenses/Apache-2.0.txt","./licenses/NOTICE-web-audio-kit.txt","./licenses/analysis.txt","./licenses/engine.txt","./licenses/link.txt","./licenses/notes.txt","./licenses/qr.txt","./manifest.webmanifest","./screen.html"];
const PREFIX = "patchdeck-";
const CACHE = `${PREFIX}${VERSION}`;
/** Where the version in use is written down; its name is not a version's (it does not start with PREFIX). */
const RECORD = "patchdeck.in-use";
const IN_USE = "./in-use";
const sw = /** @type {any} */ (self);

/** The versions kept on the device, oldest first (the browser lists caches in the order they were made), without this one. */
const others = async () => (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);

// Every file is fetched past the browser's own HTTP cache ("reload"): a host such as GitHub Pages lets
// the browser keep a file for ten minutes, and the new version's copy must not be the old page.
sw.addEventListener("install", (/** @type {any} */ e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});

sw.addEventListener("message", (/** @type {any} */ e) => {
  if (e.data === "update") sw.skipWaiting();
});

// This version takes over: the version in use until now stays for the pages still open on it, every other one goes,
// and this one is written down as the version in use. Where none was written down (none could be read), the newest
// of the others stays.
sw.addEventListener("activate", (/** @type {any} */ e) => {
  e.waitUntil(
    (async () => {
      const record = await caches.open(RECORD);
      const keys = await others();
      const before = (await (await record.match(IN_USE))?.text()) ?? keys.at(-1);
      await Promise.all(keys.filter((k) => k !== before).map((k) => caches.delete(k)));
      await record.put(IN_USE, new Response(CACHE));
      await sw.clients.claim();
    })(),
  );
});

/**
 * A kept file: this version's first, then the version before it (a file whose name only that one has).
 * @param {Request} req
 */
async function kept(req) {
  const from = (/** @type {string} */ name) => caches.match(req, { ignoreSearch: true, cacheName: name });
  const hit = await from(CACHE);
  if (hit) return hit;
  for (const name of (await others()).reverse()) {
    const older = await from(name);
    if (older) return older;
  }
  return undefined;
}

// The app's own files from the device first; anything else from the network as usual.
sw.addEventListener("fetch", (/** @type {any} */ e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(kept(req).then((hit) => hit ?? fetch(req)));
});
