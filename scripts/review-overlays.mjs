/** Visual fixtures for statically populated end/verse overlays on the current build. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, "dist");
const OUT = join(ROOT, "verification-shots/review-ui");
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0]; if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/?level=0&story=0&season=none&time=day`);
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const show = async (id) => page.evaluate((id) => {
    document.querySelectorAll(".overlay").forEach((e) => { if (e.id !== "ov-title") e.style.display = "none"; });
    document.getElementById("ov-title").style.display = "none";
    document.getElementById(id).style.display = "flex";
    document.body.classList.remove("playing");
    document.getElementById("toast").classList.remove("show");
  }, id);
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: join(OUT, name + ".png") }); console.log("SHOT", name); };
  await page.evaluate(() => {
    document.getElementById("clear-stars").textContent = "★ 10/10";
    document.getElementById("clear-time").textContent = "Time 1:24";
    document.getElementById("clear-bonus").textContent = "All stars bonus +500";
    document.getElementById("clear-total").textContent = "2,450";
  });
  await show("ov-clear"); await shot("40-level-clear-current");
  await page.evaluate(() => {
    const p = document.getElementById("shine-pop");
    p.innerHTML = '<div class="shine-pop-title">✨ Shine Level 2: Bright Spark!</div><div class="shine-pop-gift">🎁 ✨ Sparkle trail! Tap to wear it</div><div class="shine-pop-verse">“Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.” (Matthew 5:16)</div>';
    p.classList.add("show");
  });
  await shot("41-level-clear-with-shine-current");
  await page.evaluate(() => document.getElementById("shine-pop").classList.remove("show"));
  await page.evaluate(() => {
    document.getElementById("verse-ref").textContent = "Genesis 1:1";
    document.getElementById("verse-text").textContent = "In the beginning God created the heaven and the earth.";
    document.getElementById("verse-learn").style.display = "none";
    document.getElementById("verse-type").style.display = "flex";
    document.getElementById("verse-input").value = "In the beginning God made the sky";
    document.getElementById("verse-feedback").textContent = "Almost! The green words are right. Peek, then try again.";
  });
  await page.setViewportSize({ width: 568, height: 320 });
  await show("ov-verse"); await shot("42-verse-current-landscape");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => { document.getElementById("go-score").textContent = "1,200"; document.getElementById("go-best").textContent = "2,450"; });
  await show("ov-gameover"); await shot("43-gameover-current");
  await page.evaluate(() => { document.getElementById("win-score").textContent = "12,400"; document.getElementById("win-best").textContent = "12,400"; });
  await show("ov-win"); await shot("44-win-current");
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
