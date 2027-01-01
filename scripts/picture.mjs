// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Draws the README's picture: the packed app on a computer and on a phone as its own two songs play, once in a dark and once in a
// light body colour, as docs/desk-dark.jpg and docs/desk-light.jpg. Run it again when the app's look changes; nothing else makes
// these files, and no check reads them.
// Usage: npm run build, then node scripts/picture.mjs     (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { serve } from "./serve.mjs";

const PORT = Number(process.env.PORT ?? 8893);
const server = await serve(PORT);
const browser = await chromium.launch({ args: ["--mute-audio"] });

/** The app after nine seconds of its music, as a picture. @param {{ width: number, height: number, theme: string, part: string }} how */
async function shot({ width, height, theme, part }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.25, colorScheme: "dark", hasTouch: width < 900 });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => /** @type {any} */ (window).patchdeck?.ready);
  await page.evaluate((to) => {
    const choice = /** @type {HTMLSelectElement} */ (document.getElementById("theme"));
    choice.value = to;
    choice.dispatchEvent(new Event("input"));
  }, theme);
  await page.click("#first-play");
  await page.waitForFunction(() => {
    const { rig } = /** @type {any} */ (window).patchdeck;
    return /** @type {HTMLElement} */ (document.getElementById("first")).hidden && ["deck:A", "deck:B"].every((id) => rig.get(id).deck.playing);
  });
  await page.evaluate((name) => {
    const { rig, frame } = /** @type {any} */ (window).patchdeck;
    rig.set("cross", "value", 0.5);
    frame.show(name);
    for (const hint of ["slide", "part", "hit", "together"]) frame.did(hint);
  }, part);
  await page.waitForTimeout(9000);
  const png = await page.screenshot({ type: "png" });
  await context.close();
  return `data:image/png;base64,${png.toString("base64")}`;
}

try {
  for (const [name, theme, ground] of [["dark", "olive", "#12150c"], ["light", "putty", "#efece2"]]) {
    const [desk, phone] = await Promise.all([shot({ width: 1280, height: 720, theme, part: "pads" }), shot({ width: 390, height: 720, theme, part: "songs" })]);
    const page = await browser.newPage({ viewport: { width: 1600, height: 820 } });
    await page.setContent(`<style>
      body { margin: 0; background: ${ground}; }
      img { position: absolute; box-shadow: 0 18px 50px #0007; }
      #desk { left: 40px; top: 60px; width: 1180px; border-radius: 18px; }
      #phone { right: 50px; top: 110px; width: 350px; border-radius: 30px; border: 7px solid #1a1d14; }
    </style><img id="desk" src="${desk}"><img id="phone" src="${phone}">`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: fileURLToPath(new URL(`../docs/desk-${name}.jpg`, import.meta.url)), type: "jpeg", quality: 84 });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
