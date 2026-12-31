// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Draws the README's picture: a desk of the packed app on its made-up music (?demo: two decks with their waveforms, the crossfader
// and the master), once in a light and once in a dark body colour, as docs/desk-light.jpg and docs/desk-dark.jpg. Run it again
// when the desk's look changes; nothing else makes these files, and no check reads them.
// Usage: npm run build, then node scripts/picture.mjs     (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { setupOf } from "../src/setups.js";
import { serve } from "./serve.mjs";

/** The desk of the picture: level 2's, its decks in the form of level 4, as a desk of one's own may have them. */
const DESK = { modules: setupOf(2).modules.map((m) => (m.type === "deck" ? { ...m, form: 4 } : m)) };
const PORT = Number(process.env.PORT ?? 8893);
const server = await serve(PORT);
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  for (const [name, theme] of [["light", "putty"], ["dark", "graphite"]]) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    await page.goto(`http://127.0.0.1:${PORT}/?demo&all&level=2`);
    await page.waitForFunction(() => /** @type {any} */ (window).patchdeck?.ready);
    await page.evaluate(({ theme, desk }) => {
      document.documentElement.dataset.djTheme = theme;
      const { rig, useSetup } = /** @type {any} */ (window).patchdeck;
      // the made-up tracks name their parts (Intro, Drop); no song of a person's own does, so the picture shows none
      for (const id of ["deck:A", "deck:B"]) delete rig.get(id).deck.track.sections;
      useSetup(desk, 2);
      rig.set("cross", "value", 0.4);
      rig.get("deck:B").deck.seek(150);
    }, { theme, desk: DESK });
    await page.waitForTimeout(2500); // the made-up music plays until the lights are up
    await page.locator("#desk").screenshot({ type: "jpeg", quality: 84, path: fileURLToPath(new URL(`../docs/desk-${name}.jpg`, import.meta.url)) });
    await page.close();
    console.log(`wrote docs/desk-${name}.jpg`);
  }
} finally {
  await browser.close();
  server.close();
}
