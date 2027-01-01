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

const VERSION = "4dcfc933c5ac";
/** @type {string[]} */
const FILES = ["./","./assets/alac-worker-CQAURrzy.js","./assets/analyse.worker-CLVlJ5tX.js","./assets/app--fweCgwX.js","./assets/app-CIhfQBZQ.css","./assets/calm-F1OpgfYf.js","./assets/control-fn1vn1F3.js","./assets/delay-BbBXbjO8.css","./assets/delay-mDwExMfW.js","./assets/desks-fniouLbH.js","./assets/ear-DvLuZlR4.js","./assets/free-KxGI2FxS.js","./assets/guest-CV56wm1o.js","./assets/guide-CL-poioy.js","./assets/guide-DxbZWwiH.css","./assets/hold-DQ41mPHN.js","./assets/inputs-CJUmqYHY.js","./assets/instrument-DJZ1KWpM.css","./assets/instrument-w_ciIxmi.js","./assets/kinds-uzDdN2Sa.js","./assets/lessons-CP_1RS53.js","./assets/lessons-DRg4jZjj.css","./assets/level-limit-BzdxpVyt.js","./assets/link-BVCEWg-8.js","./assets/link-DeexMr9z.js","./assets/made-worker-BUFxfT-E.js","./assets/main-BF_c6QQP.js","./assets/main-yD2VTg7X.css","./assets/martian-mono-latin-ext-wdth-normal-DeTdBbNh.woff2","./assets/martian-mono-latin-wdth-normal-1TqSgyfh.woff2","./assets/message-sywsd3_g.js","./assets/names-gfhA2Ipx.js","./assets/parts-BEqiFtmd.js","./assets/parts-Cmrf5KCB.js","./assets/parts-vWbzZqFC.js","./assets/picks-Dsjh6Bfm.js","./assets/picture-D8iEbaGA.js","./assets/pictures-BPseQ9dk.js","./assets/play-keys-qCZSaZjL.js","./assets/preload-helper-DUTjbZNf.js","./assets/processor-LYXai_F5.js","./assets/qr-view-2YpvlTcQ.css","./assets/qr-view-DlqwjxjX.js","./assets/qr.worker-DoOc_3Xt.js","./assets/read.worker-BR2TMyPx.js","./assets/record.worker-ihTw_Gbp.js","./assets/roles-BpLETK9V.js","./assets/schema-Cx2yF8cQ.js","./assets/screen-BdQ13AG-.js","./assets/screen-DKiST10W.css","./assets/screen-OBvGNnc6.js","./assets/share-D4pHJeoC.js","./assets/sheet-DAscJux4.js","./assets/speaker-guest-H9L1TFnX.js","./assets/speaker-host-CEZoposA.js","./assets/src-CaCcFPMN.js","./assets/table-BLt_674d.js","./assets/theme-editor-3MFX_6lk.css","./assets/theme-editor-B7yx1qEg.js","./assets/theme-file-ozNFnLqe.js","./assets/themes-BYgu1WHj.js","./assets/together-DY8yEuSQ.js","./assets/track_analysis_wasm_bg-C2Y6U8Wg.wasm","./assets/twice-CL_g53gx.js","./assets/unbounded-latin-ext-wght-normal-D6H-S6MW.woff2","./assets/unbounded-latin-wght-normal-D5afBTBx.woff2","./assets/units-CE4UCrTj.js","./assets/visitor-mode-CiZH2UB5.js","./assets/visitor-mode-CmFRsNWU.css","./assets/visuals-Cfz2NP19.js","./assets/voice-D528MX5J.js","./assets/web-audio-kit-Dq1Hqpuo.wasm","./assets/words-CItThNed.js","./fonts/OFL-Martian-Mono.txt","./fonts/OFL-Unbounded.txt","./guide.html","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./instruments/CREDITS.txt","./instruments/instruments.json","./licenses/Apache-2.0.txt","./licenses/NOTICE-web-audio-kit.txt","./licenses/analysis.txt","./licenses/engine.txt","./licenses/link.txt","./licenses/qr.txt","./manifest.webmanifest","./screen.html"];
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
