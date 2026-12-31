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

const VERSION = "dev";
/** @type {string[]} */
const FILES = [];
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
