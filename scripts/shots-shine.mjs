/**
 * shots-shine.mjs — Shine Levels (src/game/shine.ts):
 *  - every coin earned fills the Shine bar (the ✨ pill); a new level pops up a celebration card with
 *    its gift and a verse, and tapping the card puts the gift on,
 *  - a sparkle trail follows the kid as they run,
 *  - the Shine book lists every gift; the Treasure Shop sells treats for coins (tap twice to buy),
 *  - gifts that aren't theirs yet are locked on the dress-up screen (with the level or the price),
 *  - pictures of every new hat, pet and trail.
 * Pictures: 99-shine-*.png. DIST=dist-x to test another build.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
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
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-shine-${name}.png`);

const film = async (page, which, dist, dy, ay, side = 0) => page.evaluate(([which, dist, dy, ay, side]) => {
  const f = window.__gameDebug().facing;
  window.__filmCam = (c, scene, kid) => {
    let head = null, best = 1e9;
    const v = new c.position.constructor();
    scene.traverse((o) => {
      if (o.name !== "Head") return;
      o.getWorldPosition(v);
      const d = Math.hypot(v.x - kid.x, v.z - kid.z);
      // (a grown-up's head is well above the kid's feet: not a pet's)
      if (which === "kid" ? d < best : d > 1.2 && d < best && v.y - kid.y > 1.45) { best = d; head = v.clone(); }
    });
    if (!head) return;
    const ang = which === "kid" ? f + side : Math.atan2(kid.x - head.x, kid.z - head.z);
    c.fov = 35;
    c.position.set(head.x + Math.sin(ang) * dist, head.y + dy, head.z + Math.cos(ang) * dist);
    c.lookAt(head.x, head.y + ay, head.z);
  };
  document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden"));
}, [which, dist, dy, ay, side]);

async function game(ctx, profile) {
  await ctx.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  return page;
}


const D = (page) => page.evaluate(() => { const d = window.__gameDebug(); return { shine: d.shine, coins: d.bank, toasts: d.toasts.slice(-3) }; });
const walk = async (page, ms) => { await page.keyboard.down("KeyW"); await page.waitForTimeout(ms); await page.keyboard.up("KeyW"); };
const sideCam = (page, dist = 4.2, side = 1.25, dy = 1.4) => page.evaluate(([dist, side, dy]) => {
  window.__filmCam = (c, scene, kid) => {
    const f = window.__gameDebug().facing + side;
    c.fov = 45;
    c.position.set(kid.x + Math.sin(f) * dist, kid.y + dy, kid.z + Math.cos(f) * dist);
    c.lookAt(kid.x, kid.y + 0.8, kid.z);
  };
}, [dist, side, dy]);
const petCam = (page, up = 0) => page.evaluate((up) => {
  window.__filmCam = (c, scene, kid) => {
    const p = window.__gameDebug().shine.petAt;
    const mx = (p[0] + kid.x) / 2, mz = (p[2] + kid.z) / 2;
    const dx = p[0] - kid.x, dz = p[2] - kid.z, d = Math.hypot(dx, dz) || 1;
    // look across the line between kid and pet, from the pet's side
    const nx = -dz / d, nz = dx / d;
    c.fov = 40;
    c.position.set(mx + nx * 3.2, kid.y + 1.2, mz + nz * 3.2);
    c.lookAt(mx, kid.y + 0.55 + up, mz);
  };
}, up);

try {
  // ---- a new player: level 1, then a few coins, then the first level
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await game(ctx, { skin: 1, body: 0, clothes: 0, hair: 1 });
  let d = await D(page);
  check(d.shine.level === 1 && d.shine.trail === 0, "a new player starts at Shine Level 1, no trail", JSON.stringify(d.shine));
  check((await page.textContent("#hud-shine")).includes("1"), "the ✨ pill shows the level");
  // (a new player may already have a few coins from today's gift)
  await page.evaluate((n) => window.__gameDebug().reward(n), 22 - d.shine.points);
  await page.waitForTimeout(300);
  const fill = await page.evaluate(() => getComputedStyle(document.getElementById("hud-shine")).getPropertyValue("--p"));
  check(fill.trim() === "73%" && !(await page.isVisible("#shine-pop.show")), "coins fill the pill's bar (no level yet)", fill);
  await page.evaluate(() => window.__gameDebug().reward(13));
  await page.waitForTimeout(700);
  d = await D(page);
  check(d.shine.level === 2 && await page.isVisible("#shine-pop.show"), "30 coins: Shine Level 2, and a celebration card", JSON.stringify(d.shine));
  const popText = await page.textContent("#shine-pop");
  check(/Sparkle trail/.test(popText) && /Matthew 5:16/.test(popText), "the card names the gift and a verse", popText.slice(0, 140));
  await page.screenshot({ path: shot("levelup") });
  await page.click("#shine-pop");
  await page.waitForTimeout(300);
  d = await D(page);
  check(d.shine.trail === 1, "tapping the card puts the sparkle trail on", JSON.stringify(d.shine));
  // (out on the open sand, clear of the playground)
  await page.evaluate(() => window.__gameDebug().warp(25.8, 0.2, 2));
  await page.waitForTimeout(500);
  await sideCam(page);
  await walk(page, 900);
  d = await D(page);
  check(d.shine.sparkles > 10, "sparkles follow the kid as they run", `${d.shine.sparkles} sparkles`);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("trail-sparkle") });
  await page.keyboard.up("KeyW");

  // the Shine book
  await page.evaluate(() => { window.__filmCam = undefined; });
  await page.click("#hud-shine");
  await page.waitForTimeout(300);
  check(await page.isVisible("#shine-book"), "tapping the pill opens the Shine book");
  const gifts = await page.$$eval("#shine-gifts .shine-gift", (b) => b.length);
  const shop = await page.$$eval("#shine-shop .shine-gift", (b) => b.length);
  check(gifts === 15 && shop === 8, "the book shows 15 gifts and 8 shop treats", `${gifts} / ${shop}`);
  await page.screenshot({ path: shot("book") });
  // a treat they can't afford yet: tapping does nothing
  const before = (await D(page)).coins;
  await page.click("#shine-shop .shine-gift >> nth=7");
  await page.click("#shine-shop .shine-gift >> nth=7");
  check((await D(page)).coins === before, "a treat costing more than they have can't be bought");
  await page.click("#shine-close");

  // lots of coins at once: several levels, celebrated once
  await page.evaluate(() => window.__gameDebug().reward(500));
  await page.waitForTimeout(600);
  d = await D(page);
  check(d.shine.level === 9 && /Level 9/.test(await page.textContent("#shine-pop")), "a big reward: straight to level 9, one card", JSON.stringify(d.shine));
  await page.waitForTimeout(400);
  await page.click("#shine-pop");
  await page.waitForTimeout(300);
  check((await D(page)).shine.pet === 8, "tapping it brings the bunny along");

  // buy the top hat (80): one tap asks, the second buys
  await page.click("#hud-shine");
  await page.waitForTimeout(200);
  const coins0 = (await D(page)).coins;
  const hat = page.locator("#shine-shop .shine-gift", { hasText: "Top hat" });
  await hat.click();
  await page.waitForTimeout(150);
  const asking = await hat.textContent();
  check(/Tap again/.test(asking) && (await D(page)).shine.hat !== 12, "first tap on a treat asks to tap again", asking);
  await hat.click();
  await page.waitForTimeout(300);
  d = await D(page);
  check(d.shine.hat === 12 && d.coins === coins0 - 80, "the second tap buys the top hat and puts it on", `${coins0} → ${d.coins}, hat ${d.shine.hat}`);
  await page.screenshot({ path: shot("shop") });
  await page.click("#shine-close");
  check(errors.length === 0, "no page errors (so far)", errors.join("\n").slice(0, 300));
  await ctx.close();

  // ---- the dress-up screen: locked gifts show their level or price
  const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx2.addInitScript(() => {
    localStorage.setItem("game.shine", "200");
    localStorage.setItem("game.profile", JSON.stringify({ skin: 2, body: 1, clothes: 2, hair: 0 }));
  });
  const t = await ctx2.newPage();
  t.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await t.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await t.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const line = `${await t.textContent("#title-shine")} | ${await t.getAttribute("#title-shine", "aria-label")}`;
  check(/Shine Level 5/.test(line) && /Fox/.test(line), "the title screen shows the level and the next gift", line);
  await t.click("[data-action=dress]");
  await t.waitForTimeout(800);
  const locks = await t.$$eval("#pets .swatch", (b) => b.map((x) => x.dataset.lock ?? ""));
  check(locks[6] === "" && locks[7] === "🔒6" && locks[14] === "◉150", "pets: the lamb is theirs, the fox waits for level 6, the alpaca is ◉150", locks.join(","));
  await t.click("#pets .swatch >> nth=7");
  await t.waitForTimeout(200);
  check(/Shine Level 6/.test(await t.textContent("#dress-tip")), "tapping a locked one says how to get it");
  await t.click("#pets .swatch >> nth=6");
  await t.waitForTimeout(1200);
  await t.screenshot({ path: shot("dress") });
  await t.click("#hats .swatch >> nth=12");
  await t.waitForTimeout(300);
  check(await t.isVisible("#shine-book"), "tapping a shop treat opens the Treasure Shop");
  await ctx2.close();

  // ---- a kid who was playing before Shine Levels came: their coins already count
  const ctx4 = await browser.newContext({ viewport: { width: 900, height: 600 } });
  await ctx4.addInitScript(() => { localStorage.setItem("game.bank", "300"); });
  const w = await game(ctx4, { skin: 1, body: 0, clothes: 0, hair: 1 });
  await w.waitForTimeout(500);
  const welcome = await w.textContent("#shine-pop");
  check((await D(w)).shine.level === 6 && /New: Shine Levels/.test(welcome) && await w.isVisible("#shine-pop.show"), "a kid with 300 coins saved starts at level 6, with a welcome card", welcome.slice(0, 80));
  await ctx4.close();

  // ---- every hat, pet and trail (a kid who has them all)
  const ctx3 = await browser.newContext({ viewport: { width: 900, height: 600 } });
  await ctx3.addInitScript(() => {
    localStorage.setItem("game.shine", "3000");
    localStorage.setItem("game.shine.seen", "30");
    localStorage.setItem("game.shine.bought", JSON.stringify(["hat:10", "hat:11", "hat:12", "trail:6", "trail:7", "pet:12", "pet:13", "pet:14"]));
  });
  const g = await game(ctx3, { skin: 1, body: 0, clothes: 0, hair: 1 });
  await g.evaluate(() => window.__gameDebug().warp(25.8, 0.2, 2));
  await g.waitForTimeout(500);
  for (const h of [6, 7, 8, 9, 10, 11, 12]) {
    await g.evaluate((h) => window.__gameDebug().wear("hat", h), h);
    await film(g, "kid", 1.6, 0.32, 0.2, 0.45);
    await g.waitForTimeout(350);
    await g.screenshot({ path: shot(`hat-${h}`) });
  }
  await g.evaluate(() => window.__gameDebug().wear("hat", 0));
  for (const p of [6, 7, 8, 9, 10, 11, 12, 13, 14]) {
    await g.evaluate((p) => { window.__filmCam = undefined; window.__gameDebug().wear("pet", p); }, p);
    await g.waitForTimeout(2600);
    await petCam(g, p === 10 ? 0.55 : 0); // (the dove flies at shoulder height)
    await g.waitForTimeout(400);
    await g.screenshot({ path: shot(`pet-${p}`) });
  }
  await g.evaluate(() => window.__gameDebug().wear("pet", 0));
  for (const tr of [2, 3, 4, 5, 6, 7]) {
    await g.evaluate((tr) => { window.__filmCam = undefined; window.__gameDebug().warp(25.8, 0.2, 2); window.__gameDebug().wear("trail", tr); }, tr);
    await g.waitForTimeout(400);
    await sideCam(g);
    await g.keyboard.down("KeyW");
    await g.waitForTimeout(1100);
    await g.screenshot({ path: shot(`trail-${tr}`) });
    await g.keyboard.up("KeyW");
  }
  await ctx3.close();
  check(errors.length === 0, "no page errors", errors.join("\n").slice(0, 400));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-SHINE: ${fails} FAILED` : "SHOTS-SHINE OK");
process.exit(fails ? 1 : 0);
