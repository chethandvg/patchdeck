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

const VERSION = "09311e3b24b8";
/** @type {string[]} */
const FILES = ["./","./assets/alac-worker-By2uOj_N.js","./assets/analyse.worker-DTMpepDi.js","./assets/app-CXOrFTpB.js","./assets/app-DfoEWJ35.css","./assets/beside-BvRYk_F8.js","./assets/calm-C_9MfcIf.js","./assets/control-Do7L_aAq.js","./assets/delay-BbBXbjO8.css","./assets/delay-CjhSKW5a.js","./assets/ear-BkJtdDxz.js","./assets/free-CwRLKIGO.js","./assets/guest-C2tm4rza.css","./assets/guest-fBxDgpmu.js","./assets/guide-Dx1dUqgx.js","./assets/guide-_IARP1te.css","./assets/hold-DQ41mPHN.js","./assets/inputs-B86Mcm98.js","./assets/kinds-D6gg8z78.js","./assets/lessons-DjVw3OQV.js","./assets/lessons-m1LBPjTH.css","./assets/level-limit-sLi45dOM.js","./assets/link-CcAidhwL.js","./assets/link-ZvHOB15v.js","./assets/made-worker-4oqOSCdc.js","./assets/main-tKI9c-EP.js","./assets/main-xFjeiPXZ.css","./assets/martian-mono-latin-ext-wdth-normal-DeTdBbNh.woff2","./assets/martian-mono-latin-wdth-normal-1TqSgyfh.woff2","./assets/message-DfvRAlhB.js","./assets/names-C8wCNO-u.js","./assets/parts-Z8Hh3wI4.js","./assets/parts-ZOpItiEc.js","./assets/picture-BUxWzAj5.js","./assets/pictures-DONfA7v1.js","./assets/play-keys-Dp_GAcm7.js","./assets/preload-helper-DUTjbZNf.js","./assets/processor-LYXai_F5.js","./assets/qr-view-BAZmnjra.css","./assets/qr-view-DRnEzVaS.js","./assets/qr.worker-DoOc_3Xt.js","./assets/read.worker-BR2TMyPx.js","./assets/record.worker-ihTw_Gbp.js","./assets/roles-BBA0qNCB.js","./assets/schema-5gYzgt1n.js","./assets/screen-Cd7xbjdn.js","./assets/screen-D33kg2Xn.css","./assets/screen-DbngnZ0F.js","./assets/setups-BXRNzxzz.js","./assets/share-C77FPvBz.js","./assets/space-BRgH70f6.css","./assets/space-R4YnhCQn.js","./assets/speaker-guest-Cethg69e.js","./assets/speaker-host-Vw_HeaE7.js","./assets/src-DUhsnHfj.js","./assets/table-CQe1mMNf.js","./assets/theme-editor-BFlXE0lh.css","./assets/theme-editor-QJe4oCgS.js","./assets/theme-file-CKJRrIQV.js","./assets/themes-CgL9r8y0.js","./assets/track_analysis_wasm_bg-5nYy6mx7.wasm","./assets/twice-CznMauoT.js","./assets/unbounded-latin-ext-wght-normal-D6H-S6MW.woff2","./assets/unbounded-latin-wght-normal-D5afBTBx.woff2","./assets/units-CiM80YH6.js","./assets/visitor-mode-68mK8swi.css","./assets/visitor-mode-D0tWE5y4.js","./assets/visuals-Cz4z0_ne.css","./assets/visuals-vOfZk-o_.js","./assets/voice-DuyTJ0iK.js","./assets/web-audio-kit-DLkz2-uU.wasm","./assets/words-fwmiVHtG.js","./fonts/OFL-Martian-Mono.txt","./fonts/OFL-Unbounded.txt","./guide.html","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./instruments/CREDITS.txt","./instruments/instruments.json","./licenses/Apache-2.0.txt","./licenses/NOTICE-web-audio-kit.txt","./licenses/analysis.txt","./licenses/engine.txt","./licenses/link.txt","./licenses/qr.txt","./manifest.webmanifest","./screen.html"];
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
