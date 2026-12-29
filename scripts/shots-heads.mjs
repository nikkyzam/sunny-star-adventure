/**
 * shots-heads.mjs — the game's own heads (starhead.ts): kids with each hair style, skin and outfit, and
 * the grown-up villagers, in portrait and full length. Pictures: 99-heads-*.png, and one sheet,
 * 99-heads-sheet.png. DIST=dist-x to test another build. HEADS=quick for two kids only.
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
const shot = (name) => join(ROOT, `verification-shots/99-heads-${name}.png`);
const W = 520, H = 640;

/** Film a head: the kid's ("kid") or the one nearest a place; from `dist` in front, `side` radians round. */
const film = (page, who, dist, side = 0, up = 0, fov = 30) => page.evaluate(([who, dist, side, up, fov]) => {
  const f = window.__gameDebug().facing;
  window.__filmCam = (c, scene, kid) => {
    let head = null, best = 1e9;
    const v = new c.position.constructor();
    const want = who === "kid" ? kid : { x: who[0], z: who[1] };
    scene.traverse((o) => {
      if (o.name !== "starSkull") return;
      o.getWorldPosition(v);
      const d = Math.hypot(v.x - want.x, v.z - want.z);
      if (d < best) { best = d; head = v.clone(); head.y += 1.5 * o.getWorldScale(new c.position.constructor()).y; }
    });
    if (!head) return;
    const ang = (who === "kid" ? f : Math.atan2(kid.x - head.x, kid.z - head.z)) + side;
    c.fov = fov;
    c.updateProjectionMatrix?.();
    c.position.set(head.x + Math.sin(ang) * dist, head.y + up, head.z + Math.cos(ang) * dist);
    c.lookAt(head.x, head.y + up * 0.4 - (dist > 3 ? 0.55 : 0), head.z);
  };
  document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden"));
  for (const id of ["hud-top", "sticker-bar", "btn-jump", "btn-mute", "btn-photo", "btn-read", "hud-story", "story-arrow", "btn-talk", "btn-car", "dialog"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
}, [who, dist, side, up, fov]);

async function game(ctx, profile, level = 9) {
  const page = await ctx.newPage();
  await page.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=${level}&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2200);
  return page;
}

const KIDS = [
  { name: "girl-long", p: { skin: 0, body: 0, clothes: 1, hair: 1, hairColor: 0, outfit: 3, hat: 13 } },
  { name: "boy-short", p: { skin: 2, body: 1, clothes: 2, hair: 0, hairColor: 1, outfit: 1, hat: 1 } },
  { name: "girl-buns", p: { skin: 3, body: 0, clothes: 0, hair: 2, hairColor: 1, outfit: 4, hat: 13 } },
  { name: "boy-curly", p: { skin: 4, body: 1, clothes: 3, hair: 4, hairColor: 1, outfit: 2, hat: 13 } },
  { name: "girl-pigtails", p: { skin: 1, body: 0, clothes: 3, hair: 5, hairColor: 3, outfit: 5, hat: 13 } },
  { name: "boy-buzz", p: { skin: 1, body: 1, clothes: 0, hair: 3, hairColor: 2, outfit: 0, hat: 13 } },
  { name: "girl-ponytail", p: { skin: 2, body: 0, clothes: 2, hair: 6, hairColor: 4, outfit: 6, hat: 13 } },
  { name: "girl-bob-cap", p: { skin: 0, body: 0, clothes: 0, hair: 7, hairColor: 2, outfit: 1, hat: 0 } },
];
const made = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const kids = process.env.HEADS === "quick" ? KIDS.slice(0, 2) : KIDS;
  let page = null;
  // the wardrobe: "no hat" is the first hat choice, free for everyone, and it sticks
  {
    const wp = await ctx.newPage();
    wp.on("pageerror", (e) => errors.push(String(e.stack || e)));
    await wp.goto(`http://127.0.0.1:${port}/?time=day&season=none`, { waitUntil: "load" });
    await wp.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await wp.evaluate(() => document.querySelector("[data-action=dress]").click());
    await wp.waitForTimeout(800);
    const hat = await wp.evaluate(() => {
      const btns = [...document.querySelectorAll("#hats .swatch")];
      const none = btns.find((b) => b.getAttribute("aria-label") === "No hat");
      // (first in its row: nothing in the hat row is further left on the top line)
      const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const [nx, ny] = none ? mid(none) : [0, 0];
      const first = !!none && btns.every((b) => { const [x, y] = mid(b); return b === none || y > ny + 10 || x > nx; });
      none?.click();
      return { found: !!none, first, locked: /🔒|◉/.test(none?.textContent ?? ""), on: none?.classList.contains("on"), saved: JSON.parse(localStorage.getItem("game.profile") ?? "{}").hat };
    });
    check(hat.found && hat.first && !hat.locked && hat.on && hat.saved === 13, "the wardrobe's first hat choice is no hat at all (free, and it is kept)", JSON.stringify(hat));
    await wp.waitForTimeout(1200);
    // (on a phone held upright the wardrobe keeps to the lower part, so the kid shows above it)
    const top = await wp.evaluate(() => document.querySelector(".dress-panel").getBoundingClientRect().top / innerHeight);
    check(top > 0.4, "on a phone the wardrobe leaves the kid in view above it", `starts ${(top * 100).toFixed(0)}% of the way down`);
    await wp.screenshot({ path: shot("wardrobe-no-hat") });
    await wp.close();
  }
  for (const k of kids) {
    page = await game(ctx, k.p);
    await film(page, "kid", 1.25);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot(k.name) });
    made.push(shot(k.name));
    await film(page, "kid", 4.6, 0.35, 0, 32);
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot(k.name + "-body") });
    made.push(shot(k.name + "-body"));
    const d = await page.evaluate(() => window.__gameDebug());
    check(d.state === "playing", `${k.name}: in the game`);
    if (k !== kids[kids.length - 1]) await page.close();
  }
  // a side view and a back view of the last kid
  await film(page, "kid", 1.3, Math.PI / 2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("side") });
  await film(page, "kid", 1.3, Math.PI);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("back") });
  made.push(shot("side"), shot("back"));

  // the grown-ups of the island, each from where a kid would stand
  const vill = (await page.evaluate(() => window.__gameDebug().village())).villagers;
  let n = 0;
  for (const v of vill) {
    if (n >= 10) break;
    await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [v.at[0] + 1.6, v.at[2] + 1.2, v.at[1] + 0.4]);
    await page.waitForTimeout(900);
    await film(page, [v.at[0], v.at[2]], 1.35, 0, 0, 30);
    await page.waitForTimeout(450);
    const file = shot("villager-" + v.name.toLowerCase().replace(/[^a-z]+/g, "-"));
    await page.screenshot({ path: file });
    made.push(file);
    // (and the first few from the side and further back: the neck and how the head sits)
    if (n < 3) {
      await film(page, [v.at[0], v.at[2]], 3.4, 1.1, 0, 30);
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot("villager-side-" + n) });
      made.push(shot("villager-side-" + n));
    }
    n++;
  }
  check(n >= 6, "grown-ups filmed", `${n}`);
  check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log("FILES " + made.join("|"));
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
