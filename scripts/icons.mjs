// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Draws the app's icon: an olive body (the Moulded look's dark theme) crossed by one cable of three
// strands, low, mid and high, lit in the colours of the light formula. Writes public/icons/icon.svg
// and renders the PNG sizes an installed app needs with Playwright's Chromium.
// Usage: node scripts/icons.mjs
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

/** OKLCH to an sRGB hex colour (CSS Color 4: OKLab, linear sRGB, then the sRGB curve). */
function hex(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
  const enc = (x) => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)));
  return `#${lin.map((x) => enc(x).toString(16).padStart(2, '0')).join('')}`;
}

// The band centres on the axis from 20 Hz to 20 kHz, and the spectrum ramp's hues (28 to 305).
const axis = (hz) => Math.log2(hz / 20) / Math.log2(1000);
const hue = (hz) => 28 + (305 - 28) * axis(hz);
const body = hex(0.425, 0.042, 124);
const ink = hex(0.9, 0.02, 95);
const strands = [Math.sqrt(20 * 250), Math.sqrt(250 * 2500), Math.sqrt(2500 * 20000)].map((hz) => hex(0.8, 0.145, hue(hz)));

/** @param {boolean} full A maskable icon fills its square; the plain one has round corners. */
const svg = (full) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${full ? 0 : 112}" fill="${body}"/>
  ${strands.map((c, i) => `<path d="M 96 ${196 + i * 60} H 176 C 256 ${196 + i * 60} 256 ${136 + i * 60} 336 ${136 + i * 60} H 416" fill="none" stroke="${c}" stroke-width="34" stroke-linecap="round"/>`).join('\n  ')}
  <rect x="64" y="170" width="40" height="172" rx="14" fill="${ink}"/>
  <rect x="408" y="110" width="40" height="172" rx="14" fill="${ink}"/>
</svg>`;

writeFileSync('public/icons/icon.svg', svg(false));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, full] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(full).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: true });
}
await browser.close();
console.log(`icons written; body ${body}, strands ${strands.join(' ')}`);
