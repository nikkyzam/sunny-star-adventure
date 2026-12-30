/**
 * make-store-shots.mjs — the pictures used to show the game off: the share preview (public/og-cover.jpg,
 * 1200 × 630, what a link shows in a chat or on a church page) and nine store screenshots
 * (public/shots/*.jpg, 1280 × 720). All filmed in the real game. DIST=dist-x to film another build;
 * ONLY=party makes just the three party-game pictures, ONLY=title the cover, title and wardrobe.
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

/** 7, 8 and 9: a party game, the Star Trail and the Soapbox Derby, two children playing on one device. */
async function party() {
  const page = await open(1280, 720, "?time=day&season=none&story=0&gfx=uhd");
  // (a sister on the same device plays as herself)
  await page.evaluate(() => localStorage.setItem("game.k1.profile", JSON.stringify({ name: [2, 2], body: 1, outfit: 3, hair: 0, hairColor: 0, clothes: 2, hat: 0, skin: 3 })));
  await page.reload({ waitUntil: "load" });
  await ready(page);
  const film = (f, a, v) => page.evaluate(([from, at, fov]) => { window.__filmCam = (c) => { c.fov = fov; c.updateProjectionMatrix?.(); c.position.set(...from); c.lookAt(...at); }; }, [f, a, v]);
  const list = async () => { await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 }); };
  const bare = () => page.evaluate(() => { for (const id of ["toast", "seek-count", "hud-story", "story-arrow", "sticker-bar", "btn-car", "btn-jump"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; } });
  await page.click("[data-action=sports]");
  await page.click("[data-two=kid1]");
  await list();
  await page.click("[data-game=sheep]");
  await page.waitForFunction(() => window.__gameDebug().sports().state === "party", null, { timeout: 15000 });
  await bare();
  const g = await page.evaluate(() => window.__gameDebug().sports());
  await film([g.center[0] + 15.5, 6.2, g.center[1] + 1.5], [g.center[0] + 2, 0.7, g.center[1] - 1.6], 46);
  // (off they go to the lambs)
  await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(900);
  await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp");
  await page.waitForTimeout(700);
  await jpg(page, "shots/7-party-games.jpg");
  // leave that one, and go up the hill
  await page.evaluate(() => { window.__filmCam = undefined; window.__gameDebug().warp(0, 12, 3); });
  await page.waitForFunction(() => window.__gameDebug().sports().state === "idle", null, { timeout: 8000 });
  await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1, z, 3), [g.sign[0], g.sign[2]]);
  await page.waitForTimeout(900);
  await page.keyboard.press("KeyE");
  await list();
  await page.click("[data-action=games-trail]");
  await page.waitForFunction(() => window.__gameDebug().trail().state === "turn", null, { timeout: 15000 });
  for (const [who, key, n] of [[0, "Space", 5], [1, "Enter", 3]]) {
    await page.waitForFunction((k) => { const t = window.__gameDebug().trail(); return t.state === "turn" && t.now === k; }, who, { timeout: 40000 });
    await page.evaluate((v) => { const t = window.__gameDebug().trail(); window.__gameDebug().trail("set", t.at[t.now] + v, "plain"); window.__gameDebug().trail("ask", v); }, n);
    await page.keyboard.press(key);
    await page.waitForTimeout(600);
  }
  await page.waitForFunction(() => { const t = window.__gameDebug().trail(); return t.state === "turn" && t.now === 0; }, null, { timeout: 60000 });
  await bare();
  const c = (await page.evaluate(() => window.__gameDebug().trail())).spots;
  const mid = [c[30][0], c[30][1] - 7.6, c[30][2]], a = Math.atan2(c[4][2] - mid[2], c[4][0] - mid[0]);
  await film([mid[0] + Math.cos(a) * 25, mid[1] + 11.5, mid[2] + Math.sin(a) * 25], [mid[0], mid[1] + 4.9, mid[2]], 47);
  await page.waitForTimeout(900);
  await jpg(page, "shots/8-star-trail.jpg");
  // down again, and off to the races
  await page.evaluate(() => { window.__filmCam = undefined; });
  await page.keyboard.press("KeyE"); await page.waitForTimeout(500); await page.keyboard.press("KeyE");
  await page.waitForFunction(() => window.__gameDebug().trail().state === "idle", null, { timeout: 8000 });
  await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1, z, 3), [g.sign[0], g.sign[2]]);
  await page.waitForTimeout(900);
  await page.keyboard.press("KeyE");
  await list();
  await page.click("[data-action=games-derby]");
  await page.waitForFunction(() => window.__gameDebug().derby().state === "race", null, { timeout: 20000 });
  await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowUp");
  for (const [t, keys] of [[3300, []], [700, ["KeyD", "ArrowRight"]], [900, []]]) { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(t); for (const k of keys) await page.keyboard.up(k); }
  await page.keyboard.press("Enter");
  await page.waitForTimeout(260);
  await bare();
  await jpg(page, "shots/9-soapbox-derby.jpg");
  await page.context().close();
}

try {
  if (process.env.ONLY !== "title") await party();
  if (process.env.ONLY === "party") throw "done";
  // ── the share preview: the kid waving, the name of the game beside them ──
  let page = await open(1200, 630, "?time=day&season=none&gfx=uhd");
  await ready(page);
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    document.querySelector(".title-side").style.visibility = "hidden";
    document.getElementById("btn-mute").style.display = "none";
    const d = document.createElement("div");
    d.style.cssText = "position:absolute;left:60px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center;gap:14px;font-family:inherit;text-align:left;";
    d.innerHTML = `<div class="logo" data-text="Shine" style="font-size:104px;width:max-content"><span>Shine</span></div><div class="logo" data-text="Like Stars" style="font-size:104px;width:max-content;margin-top:-12px"><span>Like Stars</span></div>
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
  if (process.env.ONLY === "title") throw "done";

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
  if (e !== "done") { console.log("FAIL  " + (e.stack || e)); fails++; }
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `${fails} FAILED` : "STORE SHOTS MADE");
process.exit(fails ? 1 : 0);
