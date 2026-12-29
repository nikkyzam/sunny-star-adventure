/**
 * shots-daily.mjs — the daily surprises: today's challenge (three things mixed from the island's activities,
 * +5 each, +25 and a Daily Star for all three, kept for the day) and today's surprise (a bottle, a golden butterfly).
 * Pictures: 99-daily-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-daily-${name}.png`);
// two days picked for the test: A has a bottle and a challenge of boat + 2 golden marshmallows + a crab;
// B has the golden butterfly
const DAY_A = 30488, DAY_B = 20573;

async function game(ctx, day) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none&day=${day}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const g = {
    page,
    dbg: () => page.evaluate(() => window.__gameDebug()),
    warp: (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]),
    pill: () => page.evaluate(() => { const b = document.getElementById("hud-daily"); return b && b.style.display !== "none" ? b.textContent : null; }),
    picture: async (name, from, at, wait = 400) => {
      await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [from, at]);
      await page.waitForTimeout(wait);
      await page.screenshot({ path: shot(name) });
      await page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")); });
    },
  };
  return g;
}

try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  let g = await game(ctx, DAY_A);
  let d = await g.dbg();
  check(d.play.daily?.day === DAY_A && d.play.daily.tasks.length === 3, "Adventure Island has today's challenge", JSON.stringify(d.play.daily?.tasks.map((t) => t.text)));
  check(await g.pill() === "📅 0/3", "the 📅 pill shows 0/3", await g.pill());
  await g.page.click("#hud-daily");
  await g.page.waitForTimeout(400);
  await g.page.screenshot({ path: shot("card") });
  const cardText = await g.page.evaluate(() => document.getElementById("sticker-book").innerText);
  const whys = await g.page.evaluate(() => [...document.querySelectorAll(".daily-list li .what small")].map((x) => x.textContent));
  check(whys.length === 3 && whys.every((w) => w.length > 20) && d.play.daily.tasks.every((t) => whys.includes(t.why)), "each of the three has a little story behind it", whys[0]);
  check(/Today's Challenge/.test(cardText) && d.play.daily.tasks.every((t) => cardText.includes(t.text)) && /message in a bottle/.test(cardText), "tapping it shows the challenge card with all three and the surprise");
  await g.page.click("#sticker-close");

  // today's kindness (on day A: practise a trick with the pet): a ⭐ by the puppy does it
  check(d.play.daily.kindness === "trick" && /Today's kindness: 🐾 Practise a trick/.test(cardText), "the card has today's kindness as well", (cardText.split("\n").find((l) => /kindness/.test(l)) ?? "(none)").slice(0, 120));
  let kindDone = false;
  for (let i = 0; i < 4 && !kindDone; i++) {
    await g.page.keyboard.press("Digit2");
    await g.page.waitForTimeout(1500);
    kindDone = (await g.dbg()).play.daily.kind;
  }
  let thanked = false;
  for (let i = 0; i < 40 && !thanked; i++) { await g.page.waitForTimeout(400); thanked = (await g.dbg()).toasts.some((t) => /Today's kindness: done/.test(t)); }
  d = await g.dbg();
  check(kindDone && thanked && d.play.daily.kindDays === 1 && (await g.pill()) === "📅 0/3", "a ⭐ trick with the pet does today's kindness (+10; the three stay as they were)", `${kindDone} · thanked ${thanked} · kind days ${d.play.daily.kindDays} · ${await g.pill()}`);
  await g.page.waitForTimeout(4000);

  // the bottle: every beach has a dry spot by the water for one
  const spots = await g.page.evaluate(() => window.__bottleSpots());
  check(spots.every((s) => s && s.y > -0.3), "each beach has a spot for a bottle", JSON.stringify(spots.map((s) => s && [s.x.toFixed(1), s.y.toFixed(2), s.z.toFixed(1)])));
  const B = d.play.daily.bottle;
  check(!!B && !B.opened, "a message in a bottle has washed up", JSON.stringify(B));
  const c0 = d.coins;
  await g.warp(B.at[0] + 0.8, B.at[2] + 0.4, B.at[1] + 1.5);
  await g.page.waitForTimeout(600);
  await g.picture("bottle", [B.at[0] + 1.0, B.at[1] + 0.7, B.at[2] + 0.9], B.at, 200);
  d = await g.dbg();
  check(d.use === "Open the message in a bottle", "by it you can open the bottle", `offered "${d.use}"`);
  await g.page.keyboard.press("KeyE");
  await g.page.waitForTimeout(500);
  d = await g.dbg();
  const toast = await g.page.evaluate(() => document.querySelector("#toast, .toast, #hud-toast")?.textContent ?? "");
  check(d.play.daily.found && d.coins - c0 >= 15 && /friend across the sea/.test(toast), "it holds a kind note and a verse: +15 coins", toast.slice(0, 90));

  // challenge 1: make a crab scuttle
  const pool = d.play.rockPool[0];
  const crab = pool.crabs.find((c) => !c.hidden);
  await g.warp(crab.x + 0.8, crab.z + 0.4, pool.centre[1] + 1.5);
  await g.page.waitForTimeout(3400);
  check(await g.pill() === "📅 1/3", "a crab scuttles: 1 of 3", await g.pill());

  // challenge 2: sail a paper boat
  const PB = d.play.boats[0];
  await g.warp(PB.table[0] + 0.6, PB.table[2], PB.table[1] + 1.5);
  await g.page.waitForTimeout(500);
  await g.page.keyboard.press("KeyE");
  await g.page.waitForTimeout(400);
  for (let n = 0; n < 30; n++) {
    d = await g.dbg();
    if (d.play.boats[0].done || !d.play.boats[0].afloat) break;
    const [bx, , bz] = d.play.boats[0].boat, [fx, , fz] = PB.flag;
    const dx = bx - fx, dz = bz - fz, dl = Math.hypot(dx, dz) || 1;
    await g.warp(bx + dx / dl, bz + dz / dl, PB.table[1] + 1.5);
    await g.page.waitForTimeout(250);
    d = await g.dbg();
    if (d.use === "Blow the boat") await g.page.keyboard.press("KeyE");
    await g.page.waitForTimeout(900);
  }
  await g.page.waitForTimeout(3000);
  check(await g.pill() === "📅 2/3", "a boat reaches the flag: 2 of 3", await g.pill());

  // challenge 3: two golden marshmallows
  d = await g.dbg();
  const [fx, fy, fz] = d.play.campfire[0].centre;
  const c1 = d.coins;
  await g.warp(fx, fz + 1.5, fy + 1.5);
  await g.page.waitForTimeout(600);
  for (let n = 0; n < 2; n++) {
    await g.page.keyboard.press("KeyE");
    for (let i = 0; i < 40; i++) { await g.page.waitForTimeout(200); d = await g.dbg(); if (d.play.campfire[0].t > 3.6) break; }
    await g.page.keyboard.press("KeyE");
    await g.page.waitForTimeout(1500);
  }
  await g.page.waitForTimeout(2500);
  d = await g.dbg();
  check(await g.pill() === "📅 3/3" && d.play.daily.complete && d.play.daily.stars === 1, "two golden marshmallows: all three done, a Daily Star", `${await g.pill()}, stars ${d.play.daily.stars}`);
  check(d.coins - c1 >= 30, "+5 for the last one and +25 for finishing", `coins ${c1} → ${d.coins}`);
  await g.page.click("#hud-daily");
  await g.page.waitForTimeout(400);
  await g.page.screenshot({ path: shot("all-done") });
  await g.page.close();

  // the same day again: kept
  g = await game(ctx, DAY_A);
  d = await g.dbg();
  check(await g.pill() === "📅 3/3" && d.play.daily.complete && d.play.daily.found && !d.play.daily.bottle, "come back the same day: still all done, the bottle's gone", await g.pill());
  await g.page.close();
  // and the next day there's a new one
  g = await game(ctx, DAY_A + 1);
  d = await g.dbg();
  check(await g.pill() === "📅 0/3" && !d.play.daily.complete && d.play.daily.stars === 1, "the next day: a new challenge (the star is kept)", `${await g.pill()} · ${d.play.daily.tasks.map((t) => t.text).join(" | ")}`);
  await ctx.close();

  // ---- a golden butterfly day
  const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 } });
  g = await game(ctx2, DAY_B);
  d = await g.dbg();
  check(d.play.daily.surprise === "golden-butterfly" && d.play.meadow[0].flies.some((f) => f.kind === "gold"), "a golden butterfly is visiting the meadow");
  const c2 = d.coins;
  let caught = false, pictured = false;
  for (let i = 0; i < 60 && !caught; i++) {
    d = await g.dbg();
    const gold = d.play.meadow[0].flies.find((f) => f.kind === "gold");
    if (gold.state !== "rest") { await g.page.waitForTimeout(400); continue; }
    await g.warp(gold.at[0] + 0.6, gold.at[2] + 0.6, gold.at[1] + 1.2);
    await g.page.waitForTimeout(300);
    d = await g.dbg();
    if (d.use !== "Catch the golden butterfly gently") continue;
    if (!pictured) { pictured = true; await g.picture("golden", [gold.at[0] - 0.45, gold.at[1] + 0.3, gold.at[2] - 0.35], gold.at, 150); }
    await g.page.keyboard.press("KeyE");
    await g.page.waitForTimeout(400);
    d = await g.dbg();
    caught = d.play.daily.found;
  }
  check(caught && d.coins - c2 >= 15, "catch the golden butterfly: +15 coins", `coins ${c2} → ${d.coins}`);
  await ctx2.close();
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
