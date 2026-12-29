/**
 * shots-together.mjs — ways of playing together that a code review found broken (round 57). a: the Helper Star:
 * starting a party game from the sign, never losing the cloud underfoot, finishing a level with the star lagging
 * behind. b: a brand-new child who goes straight to the party games gets them, and the story keeps for later.
 * c: the second game controller works on cards. PART=a, b or c runs just one. DIST=dist-x for another build.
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
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const at = `http://127.0.0.1:${server.address().port}/?time=day&season=none`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-first-${name}.png`);

async function open(query, init) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(at + query, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { state: d.state, px: d.px, py: d.py, pz: d.pz, hearts: d.hearts, use: d.use, toasts: d.toasts, star: d.helper?.() ?? null }; });
  const warp = (x, z, y = 3) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const list = () => page.evaluate(() => document.getElementById("ov-games").style.display === "flex");
  return { page, dbg, warp, list };
}
const star = async (page) => { await page.click("[data-action=play2]"); await page.click("[data-two=helper]"); await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 }); await page.waitForTimeout(700); };

/** a: with a Helper Star. */
async function partA() {
  let { page, dbg, warp, list } = await open("&story=0&level=9");
  await star(page);
  // the cloud underfoot stays, however often the little one taps
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  const c = (await dbg()).star.clouds[0];
  await warp(c.x, c.z, c.top + 0.6);
  await page.waitForTimeout(700);
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(160); }
  await page.waitForTimeout(500);
  let d = await dbg();
  check(d.star.clouds.length === 3 && d.star.clouds.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.05) && d.py > c.top - 0.1, "four more clouds, and the one player 1 is standing on is still there", `standing at ${d.py.toFixed(2)}, cloud at ${c.top}`);
  // party games from the sign, the way a child starts them
  const s = await page.evaluate(() => window.__gameDebug().sports());
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForFunction(() => /Party games/.test(String(window.__gameDebug().use)), null, { timeout: 8000 });
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  const opened = await list();
  if (opened) await page.click("[data-game=dash]");
  await page.waitForTimeout(500);
  const g = await page.evaluate(() => window.__gameDebug().sports());
  d = await dbg();
  check(opened && g.state === "ready" && g.kids === 2, "the sign starts a party game with a Helper Star along", opened ? g.state : d.toasts[d.toasts.length - 1]);
  await page.context().close();

  // finishing a level while the star trails behind
  ({ page, dbg, warp } = await open("&story=0&level=0"));
  await star(page);
  for (let i = 0; i < 40; i++) {
    const next = await page.evaluate(() => window.__gameDebug().stars[0] ?? null);
    if (!next) break;
    await warp(next.x, next.z, next.y - 0.6);
    await page.waitForTimeout(120);
  }
  const p = await page.evaluate(() => { const d = window.__gameDebug(); return { left: d.stars.length, portal: d.portal?.pos ?? d.portal ?? null }; });
  const pos = Array.isArray(p.portal) ? p.portal : [p.portal.x, p.portal.y, p.portal.z];
  // stand short of it, the star sent out behind, and walk in
  await warp(pos[0], pos[2] + 4.6, pos[1] + 1);
  await page.waitForTimeout(700);
  await page.keyboard.down("ArrowDown");
  await page.waitForTimeout(900);
  await page.keyboard.down("KeyW");
  let through = false, near = 99;
  for (let i = 0; i < 60 && !through; i++) { d = await dbg(); near = Math.min(near, Math.hypot(d.px - pos[0], d.pz - pos[2])); through = d.state !== "playing"; await page.waitForTimeout(50); }
  await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowDown");
  check(p.left === 0 && through, "player 1 walks into the open portal and the level is done, wherever the star is", through ? d.state : `came within ${near.toFixed(1)} m · ${d.toasts[d.toasts.length - 1]}`);
}

/** b: a first visit that begins with the party games. */
async function partB() {
  const { page, dbg, list } = await open("");
  await page.click("[data-action=sports]");
  await page.click("[data-two=one]");
  for (let i = 0; i < 80 && !(await list()); i++) await page.waitForTimeout(100);
  await page.click("[data-game=dash]");
  await page.waitForTimeout(900);
  const a = await page.evaluate(() => ({ cinema: document.body.classList.contains("cinema"), storm: window.__gameDebug().storm(), seen: window.__gameDebug().story().open, jump: getComputedStyle(document.getElementById("btn-jump")).visibility }));
  await page.screenshot({ path: shot("visit") });
  await page.waitForFunction(() => window.__gameDebug().sports().state === "dash", null, { timeout: 12000 });
  const x0 = (await dbg()).px;
  await page.keyboard.down("KeyW"); await page.waitForTimeout(1200); await page.keyboard.up("KeyW");
  const ran = x0 - (await dbg()).px;
  check(!a.cinema && !a.storm.active && !a.seen && a.jump === "visible" && ran > 3, "a new child who picks Party games gets the race: no storm film over it, and they can run", `ran ${ran.toFixed(1)} m · storm ${a.storm.active}`);
  // and the adventure still begins with the storm, the first time they press Play
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 60000 });
  await page.evaluate(() => window.__play("island"));
  const later = await page.waitForFunction(() => { const s = window.__gameDebug().storm(); return s.active || window.__gameDebug().story().open; }, null, { timeout: 12000 }).then(() => true, () => false);
  check(later, "the story keeps: it begins when they go on the adventure");
}

/** c: two controllers, and the second one on a card. */
async function partC() {
  const { page } = await open("&story=0", () => {
    window.__pads = [{ axes: [0, 0, 0, 0], down: [] }, { axes: [0, 0, 0, 0], down: [] }];
    navigator.getGamepads = () => window.__pads.map((p, i) => ({ index: i, id: "Test pad", mapping: "standard", connected: true, axes: p.axes, buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: p.down.includes(b), touched: false, value: 0 })) }));
  });
  await page.waitForTimeout(400);
  await page.click("[data-action=sports]");
  await page.click("[data-two=one]");
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 });
  await page.waitForTimeout(300);
  // (the list of games has rows enough to run away down) every move of the ring, counted
  await page.evaluate(() => { window.__moves = 0; new MutationObserver((l) => { for (const m of l) if (m.target.classList.contains("pad-focus") && !(m.oldValue ?? "").includes("pad-focus")) window.__moves++; }).observe(document.getElementById("ov-games"), { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true }); });
  const push = async (k, ms) => { await page.evaluate((i) => { window.__moves = 0; window.__pads[i].axes = [0, 1, 0, 0]; }, k); await page.waitForTimeout(ms); return page.evaluate((i) => { window.__pads[i].axes = [0, 0, 0, 0]; return window.__moves; }, k); };
  const ring = () => page.evaluate(() => { const e = document.querySelector(".pad-focus"); return e?.dataset.game ?? e?.dataset.action ?? null; });
  const from = await ring(), second = await push(1, 260), to = await ring();
  check(from === "games-mix" && second === 1 && to !== "games-close", "one push of the second controller's stick moves the ring one button", `${from} → ${to} in ${second} ${second === 1 ? "move" : "moves"}`);
}

try {
  const all = { a: partA, b: partB, c: partC };
  const pick = process.env.PART ? process.env.PART.split("") : ["a", "b", "c"];
  await Promise.all(pick.map((k) => all[k]().catch((e) => { console.log(`FAIL  part ${k} crashed — ` + (e.stack || e)); fails++; })));
  check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
