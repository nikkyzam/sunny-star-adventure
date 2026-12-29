/**
 * make-store-shots.mjs — the pictures used to show the game off: the share preview (public/og-cover.jpg,
 * 1200 × 630, what a link shows in a chat or on a church page) and six store screenshots
 * (public/shots/*.jpg, 1280 × 720). All filmed in the real game. DIST=dist-x to film another build.
 * Run after a change to the look, then rebuild so the new pictures ship.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST ?? "dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
await mkdir(join(ROOT, "public/shots"), { recursive: true });
const jpg = (page, file) => page.screenshot({ path: join(ROOT, "public", file), type: "jpeg", quality: 84 });
const PROFILE = { skin: 1, body: 0, clothes: 1, hair: 5, hairColor: 3, outfit: 1, hat: 4, pet: 1, name: [6, 8] };
let fails = 0;

async function open(w, h, query = "", profile = PROFILE) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  await page.goto(`http://127.0.0.1:${port}/${query}`, { waitUntil: "load" });
  return page;
}
const ready = (page) => page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
const play = async (page) => {
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
};
const quiet = (page) => page.evaluate(() => { document.querySelectorAll(".toast, #hud-toast, #toast, #hud-story, #story-arrow").forEach((t) => (t.style.visibility = "hidden")); });

try {
  // ── the share preview: the kid waving, the name of the game beside them ──
  let page = await open(1200, 630, "?time=day&season=none&gfx=uhd");
  await ready(page);
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    document.querySelector(".title-panel").style.display = "none";
    document.getElementById("btn-mute").style.display = "none";
    const d = document.createElement("div");
    d.style.cssText = "position:absolute;left:60px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center;gap:14px;font-family:inherit;text-align:left;";
    d.innerHTML = `<div class="game-title" style="font-size:86px;line-height:1.02;margin:0;filter:drop-shadow(0 4px 0 rgba(0,0,0,.18))">Shine<br>Like Stars</div>
      <div style="font-size:30px;font-weight:800;color:#fff;text-shadow:0 2px 8px rgba(30,20,80,.7)">A 3D Bible adventure for kids</div>
      <div style="font-size:21px;font-weight:700;color:#fff6c8;text-shadow:0 2px 8px rgba(30,20,80,.8)">Explore · Help others · Learn verses<br>No accounts · No chat · No ads</div>`;
    const shade = document.createElement("div");
    shade.style.cssText = "position:absolute;inset:0;background:linear-gradient(90deg,rgba(40,30,110,.62),rgba(40,30,110,.34) 45%,rgba(40,30,110,0) 68%)";
    document.getElementById("ov-title").append(shade, d);
  });
  await page.waitForTimeout(1200);
  await jpg(page, "og-cover.jpg");
  await page.context().close();

  // ── 1: the title screen ──
  page = await open(1280, 720, "?time=day&season=none&gfx=uhd");
  await ready(page);
  await page.waitForTimeout(4000);
  await jpg(page, "shots/1-title.jpg");
  // ── 2: the wardrobe ──
  await page.evaluate(() => document.querySelector("[data-action=dress]").click());
  await page.waitForTimeout(2600);
  await jpg(page, "shots/2-dress-up.jpg");
  await page.context().close();

  // ── 3: Adventure Island, and 4: talking to a villager ──
  page = await open(1280, 720, "?level=9&time=day&season=none&gfx=uhd");
  await ready(page);
  await play(page);
  await page.waitForTimeout(6000);
  await quiet(page);
  await jpg(page, "shots/3-adventure-island.jpg");
  // (the game's own camera, as a child sees it: the kid, the villager, and what they say)
  const v = (await page.evaluate(() => window.__gameDebug().village())).villagers.find((x) => x.name === "Captain Coral");
  if (v) {
    await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [v.at[0] + 1.7, v.at[2] + 1.3, v.at[1] + 0.4]);
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(900);
    await quiet(page);
    await jpg(page, "shots/4-friends.jpg");
  } else { console.log("FAIL  no Captain Coral to film"); fails++; }
  await page.context().close();

  // ── 5: Christmas in Bethlehem ──
  page = await open(1280, 720, "?time=day&season=none&gfx=uhd");
  await ready(page);
  await page.evaluate(() => document.querySelector("[data-action=christmas]").click());
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  // (past any story card)
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(1500);
    const up = await page.evaluate(() => { const o = document.getElementById("ov-story"); if (o && o.style.display !== "none") { document.querySelector("[data-action=story-ok]").click(); return true; } return false; });
    if (!up && i > 0) break;
  }
  await page.waitForTimeout(5000);
  await quiet(page);
  await jpg(page, "shots/5-bethlehem.jpg");
  await page.context().close();

  // ── 6: Baby Play ──
  page = await open(1280, 720, "?babyscene=1#/baby");
  await page.waitForSelector("[data-action=baby-start]");
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().scene === "animals");
  await page.waitForTimeout(1200);
  const d = await page.evaluate(() => window.__babyDebug());
  for (const b of d.bushes) { await page.mouse.click(b.x, b.y); await page.waitForTimeout(90); }
  for (const [x, y] of [[0.2, 0.9], [0.45, 0.93], [0.62, 0.88], [0.85, 0.92]]) await page.mouse.click(d.w * x, d.h * y);
  await page.waitForTimeout(900);
  await jpg(page, "shots/6-baby-play.jpg");
  await page.context().close();
} catch (e) {
  console.log("FAIL  " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `${fails} FAILED` : "STORE SHOTS MADE");
process.exit(fails ? 1 : 0);
