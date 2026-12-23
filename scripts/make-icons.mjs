/**
 * make-icons.mjs — draws the game's app icon (a smiling gold star in a blue sky) and saves it in
 * the sizes phones, tablets and browsers ask for, into public/icons/. Run: node scripts/make-icons.mjs
 */
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const OUT = fileURLToPath(new URL("../public/icons/", import.meta.url));
const star = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R;
  return `${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`;
}).join(" ");
/** `full`: fills the square edge to edge, with the star inside the middle 70% (for "maskable" icons). */
const svg = (full) => {
  const s = full ? 0.78 : 1;
  const t = (v) => 256 + (v - 256) * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb6ff"/><stop offset="1" stop-color="#1f6fd6"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.47" r="0.5"><stop offset="0" stop-color="#fff6b0" stop-opacity="0.85"/><stop offset="1" stop-color="#fff6b0" stop-opacity="0"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe45c"/><stop offset="1" stop-color="#ffb21e"/></linearGradient>
  </defs>
  ${full ? `<rect width="512" height="512" fill="url(#sky)"/>` : `<rect x="8" y="8" width="496" height="496" rx="112" fill="url(#sky)"/>`}
  <circle cx="256" cy="246" r="${230 * s}" fill="url(#glow)"/>
  <ellipse cx="${t(150)}" cy="${t(400)}" rx="${90 * s}" ry="${34 * s}" fill="#ffffff" opacity="0.85"/>
  <ellipse cx="${t(380)}" cy="${t(420)}" rx="${110 * s}" ry="${38 * s}" fill="#ffffff" opacity="0.85"/>
  <polygon points="${star(256, t(250), 190 * s, 84 * s)}" fill="url(#gold)" stroke="#f08a00" stroke-width="${14 * s}" stroke-linejoin="round"/>
  <ellipse cx="${t(222)}" cy="${t(246)}" rx="${13 * s}" ry="${19 * s}" fill="#4a2a00"/>
  <ellipse cx="${t(290)}" cy="${t(246)}" rx="${13 * s}" ry="${19 * s}" fill="#4a2a00"/>
  <circle cx="${t(226)}" cy="${t(239)}" r="${5 * s}" fill="#fff"/><circle cx="${t(294)}" cy="${t(239)}" r="${5 * s}" fill="#fff"/>
  <path d="M ${t(218)} ${t(284)} Q ${t(256)} ${t(318)} ${t(294)} ${t(284)}" fill="none" stroke="#4a2a00" stroke-width="${11 * s}" stroke-linecap="round"/>
  <circle cx="${t(196)}" cy="${t(282)}" r="${14 * s}" fill="#ff8a7a" opacity="0.6"/><circle cx="${t(316)}" cy="${t(282)}" r="${14 * s}" fill="#ff8a7a" opacity="0.6"/>
  <polygon points="${star(t(410), t(96), 26 * s, 10 * s)}" fill="#fff"/>
  <polygon points="${star(t(104), t(130), 18 * s, 7 * s)}" fill="#fff"/>
</svg>`;
};

await writeFile(join(OUT, "icon.svg"), svg(false));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, full] of [["icon-192.png", 192, false], ["icon-512.png", 512, false], ["icon-maskable-512.png", 512, true], ["apple-touch-icon.png", 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(full).replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: join(OUT, name), omitBackground: true });
}
await browser.close();
console.log("icons written to", OUT);
