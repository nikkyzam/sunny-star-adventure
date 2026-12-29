/**
 * shots-baby.mjs — Baby Play (#/baby): the grown-up's set-up card, the five scenes (every touch does
 * something), the scene playing by itself, the lock (hold 3 s, then a sum), and the sleepy ending.
 * Pictures: 99-baby-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-baby-${name}.png`);
/** Everything that can go wrong quietly: script errors, console errors, downloads that fail or come back 4xx/5xx. */
const watch = (page) => {
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e.stack || e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("requestfailed", (r) => errors.push(`failed: ${r.url()} ${r.failure()?.errorText ?? ""}`));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
};
const hide = (page, hidden) => page.evaluate((h) => { Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);

try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 }, hasTouch: true });
  const page = await ctx.newPage();
  watch(page);
  const dbg = () => page.evaluate(() => window.__babyDebug());
  const open = async (q = "") => { await page.goto(`http://127.0.0.1:${port}/?x=${Math.random()}${q}#/baby`, { waitUntil: "load" }); await page.waitForSelector("[data-action=baby-start]"); };

  // ── the title screen has the way in ──
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const link = await page.evaluate(() => { const a = document.getElementById("btn-baby"); const r = a?.getBoundingClientRect(); return a ? { href: a.getAttribute("href"), seen: r.width > 0 && r.bottom <= innerHeight + 400 } : null; });
  check(link?.href === "#/baby" && link.seen, "the title screen has a Baby Play link", JSON.stringify(link));
  await page.screenshot({ path: shot("title") });

  // ── the grown-up's card ──
  await open("&babyscene=0");
  const card = await page.evaluate(() => ({ chips: [...document.querySelectorAll("[data-min]")].map((b) => b.textContent), on: document.querySelector("[data-min].on")?.textContent, tips: document.querySelectorAll(".baby-tips li").length }));
  check(card.chips.length === 5 && card.on === "10 min" && card.tips >= 4, "the set-up card: play times (10 min to start with) and tips", JSON.stringify(card));
  await page.screenshot({ path: shot("setup") });
  await page.click("[data-min='5']");
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().scene === "bubbles");
  await page.waitForTimeout(1200);

  // ── bubbles ──
  let d = await dbg();
  check(d.screen === "play" && d.bubbles.length >= 6 && /Bubbles/.test(d.said.join("|")), "it starts with bubbles", `${d.bubbles.length} bubbles`);
  await page.screenshot({ path: shot("bubbles") });
  for (let i = 0; i < 4; i++) { const b = (await dbg()).bubbles.find((q) => q.y > 60 && q.y < d.h - 40); if (b) await page.mouse.click(b.x, b.y); await page.waitForTimeout(120); }
  d = await dbg();
  check(d.pops >= 3, "tapping a bubble pops it", `${d.pops} popped`);
  // (a spot no bubble covers: a tap on a bubble would pop it instead)
  const before = d.bubbles.length, notes0 = d.notes, pops0 = d.pops;
  const free = [[18, d.h - 12], [d.w - 18, d.h - 12], [18, 70], [d.w / 2, d.h - 10]].find(([x, y]) => d.bubbles.every((b) => Math.hypot(b.x - x, b.y - y) > b.r + 30)) ?? [18, d.h - 12];
  await page.mouse.click(free[0], free[1]);
  d = await dbg();
  check(d.notes > notes0 && (d.bubbles.length > before || d.pops > pops0), "a tap on nothing still makes bubbles and a note", `${before} → ${d.bubbles.length} bubbles, ${d.notes - notes0} more notes`);
  await page.keyboard.press("KeyJ"); await page.keyboard.press("Space");
  check((await dbg()).touches >= d.touches + 2, "any key counts as a touch");

  // ── put away: silent (the tab hidden, the tablet locked), and back again ──
  const a1 = (await dbg()).audio;
  await hide(page, true);
  await page.waitForTimeout(400);
  const a2 = (await dbg()).audio;
  await hide(page, false);
  await page.waitForTimeout(400);
  const a3 = (await dbg()).audio;
  check(a1 === "running" && a2 === "suspended" && a3 === "running", "it goes silent when put away, and carries on when it's back", `${a1} → ${a2} → ${a3}`);

  // ── animal friends ──
  await page.evaluate(() => window.__babyNext());
  await page.waitForFunction(() => window.__babyDebug().scene === "animals");
  await page.waitForTimeout(1500);
  d = await dbg();
  const b0 = d.bushes[0];
  await page.mouse.click(b0.x, b0.y);
  await page.waitForTimeout(900);
  d = await dbg();
  const lastSaid = d.said[d.said.length - 1];
  check(d.peeks === 1 && /^(Cow|Dog|Cat|Sheep|Chick|Pig|Frog|Bunny)! /.test(lastSaid), "tapping a bush brings an animal out, and it says its name", lastSaid);
  for (const b of d.bushes.slice(1)) { await page.mouse.click(b.x, b.y); await page.waitForTimeout(80); }
  await page.mouse.click(d.w * 0.3, d.h * 0.9); await page.mouse.click(d.w * 0.6, d.h * 0.92);
  await page.waitForTimeout(900);
  d = await dbg();
  check(d.flowers === 2 && d.peeks === d.bushes.length, "every bush has a friend, and a tap on the grass grows a flower", `${d.peeks} friends, ${d.flowers} flowers`);
  await page.screenshot({ path: shot("animals") });

  // ── the rainbow ──
  await page.evaluate(() => window.__babyNext());
  await page.waitForFunction(() => window.__babyDebug().scene === "rainbow");
  await page.waitForTimeout(1500);
  let n0 = (await dbg()).notes;
  for (let i = 0; i < 7; i++) { await page.mouse.click(d.w * (i + 0.5) / 7, d.h * 0.5); await page.waitForTimeout(90); }
  d = await dbg();
  check(d.notes - n0 === 7, "each rainbow bar plays a note", `${d.notes - n0} notes`);
  await page.screenshot({ path: shot("rainbow") });

  // ── the sea ──
  await page.evaluate(() => window.__babyNext());
  await page.waitForFunction(() => window.__babyDebug().scene === "sea");
  await page.waitForTimeout(1500);
  await page.mouse.click(d.w * 0.5, d.h * 0.5);
  await page.waitForTimeout(1800);
  d = await dbg();
  check(d.fish === 6, "six fish swim to the finger", `${d.fish} fish`);
  await page.screenshot({ path: shot("sea") });
  // left alone, the scene plays by itself
  const a0 = d.auto;
  await page.waitForTimeout(8500);
  check((await dbg()).auto > a0, "left alone, it plays gently by itself", `${(await dbg()).auto - a0} times`);

  // ── stars ──
  await page.evaluate(() => window.__babyNext());
  await page.waitForFunction(() => window.__babyDebug().scene === "stars");
  await page.waitForTimeout(1500);
  const s0 = (await dbg()).stars;
  await page.mouse.click(d.w * 0.3, d.h * 0.4);
  await page.mouse.move(d.w * 0.2, d.h * 0.6); await page.mouse.down(); await page.mouse.move(d.w * 0.6, d.h * 0.3, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(500);
  d = await dbg();
  check(d.stars - s0 >= 5, "a tap makes a star, a drag makes a trail of them", `${d.stars - s0} stars`);
  await page.screenshot({ path: shot("stars") });

  // ── the lock: a short press does nothing; 3 seconds asks a sum ──
  const lock = await page.locator(".baby-lock").boundingBox();
  await page.mouse.click(lock.x + 20, lock.y + 20);
  await page.waitForTimeout(300);
  check((await dbg()).screen === "play", "a quick tap on the lock does nothing");
  await page.mouse.move(lock.x + 20, lock.y + 20); await page.mouse.down(); await page.waitForTimeout(3300); await page.mouse.up();
  await page.waitForSelector(".baby-gate");
  const q = await page.evaluate(() => ({ q: document.querySelector(".baby-q").textContent, picks: [...document.querySelectorAll(".baby-picks button")].map((b) => Number(b.textContent)) }));
  const m = /What is (\d+) \+ (\d+)\?/.exec(q.q);
  const right = Number(m[1]) + Number(m[2]);
  check(q.picks.length === 3 && q.picks.includes(right) && new Set(q.picks).size === 3, "holding it for 3 seconds asks a grown-up's sum", `${q.q} ${q.picks.join(", ")}`);
  await page.screenshot({ path: shot("gate") });
  // a wrong answer goes back to the toy
  await page.click(`.baby-picks button:text-is("${q.picks.find((p) => p !== right)}")`);
  await page.waitForTimeout(300);
  check((await dbg()).screen === "play" && (await page.locator(".baby-gate").count()) === 0, "a wrong answer goes back to playing");
  await page.mouse.move(lock.x + 20, lock.y + 20); await page.mouse.down(); await page.waitForTimeout(3300); await page.mouse.up();
  await page.waitForSelector(".baby-gate");
  const q2 = /What is (\d+) \+ (\d+)\?/.exec(await page.textContent(".baby-q"));
  await page.click(`.baby-picks button:text-is("${Number(q2[1]) + Number(q2[2])}")`);
  await page.waitForSelector("[data-action=baby-start]");
  check((await page.evaluate(() => document.querySelector("[data-min].on")?.textContent)) === "5 min", "the right answer stops the toy, and the chosen time is remembered");

  // ── the lock and the sum with a keyboard only ──
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().scene === "bubbles");
  await page.waitForTimeout(800);
  let onLock = false;
  for (let i = 0; i < 4 && !onLock; i++) { await page.keyboard.press("Tab"); onLock = await page.evaluate(() => document.activeElement?.classList.contains("baby-lock") ?? false); }
  await page.keyboard.down("Enter"); await page.waitForTimeout(3300); await page.keyboard.up("Enter");
  await page.waitForSelector(".baby-gate");
  await page.waitForTimeout(200);
  const k0 = await dbg();
  const focus0 = await page.evaluate(() => document.activeElement?.closest(".baby-picks") ? document.activeElement.textContent : null);
  // (keys do nothing to the toy while the sum is up)
  await page.keyboard.press("KeyJ"); await page.keyboard.press("KeyK");
  const k1 = await dbg();
  check(onLock && focus0 !== null && k1.paused && k1.touches === k0.touches, "keyboard: Tab reaches the lock, holding Enter asks the sum, and the toy ignores keys meanwhile", `lock ${onLock} · focus on ${focus0} · touches ${k0.touches} → ${k1.touches}`);
  const kq = /What is (\d+) \+ (\d+)\?/.exec(await page.textContent(".baby-q"));
  const kr = String(Number(kq[1]) + Number(kq[2]));
  let found = false;
  for (let i = 0; i < 5 && !found; i++) {
    found = (await page.evaluate(() => (document.activeElement?.closest(".baby-picks") ? document.activeElement.textContent : ""))) === kr;
    if (!found) await page.keyboard.press("Tab");
  }
  if (found) await page.keyboard.press("Enter");
  const left = await page.waitForSelector("[data-action=baby-start]", { timeout: 4000 }).then(() => true, () => false);
  check(found && left, "keyboard: Tab to the right answer and Enter stops the toy", `answer ${kr} ${found ? "found" : "not reached"}`);

  // ── sound off: no sound at all ──
  await page.click(".baby-chip:has-text('Off')");
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().scene === "bubbles");
  await page.mouse.click(300, 300);
  await page.waitForTimeout(300);
  const off = await dbg();
  check(off.audio === "none" && off.touches >= 1, "with sound off there is no sound (the toy still plays)", `audio ${off.audio}`);
  // turning the tablet: it fills the new shape
  await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : null));
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 640, height: 1000 });
  await page.waitForTimeout(500);
  const turned = await dbg();
  check(turned.w === 640 && turned.h === 1000 && turned.bubbles.every((b) => b.x <= 640 + b.r), "turned round, it fills the new shape", `${turned.w} × ${turned.h}`);
  await page.setViewportSize({ width: 1000, height: 640 });
  await page.evaluate(() => { localStorage.setItem("game.babySound", "true"); });

  // ── the sleepy ending (a 6-second play time) ──
  await open("&babysecs=6&babyscene=1");
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().sleepy === true && window.__babyDebug().scene === "stars", null, { timeout: 20000 });
  d = await dbg();
  check(/Night night/.test(d.said.join("|")), "when time is up it turns to night and says night night", d.said.slice(-1)[0]);
  const n1 = d.notes;
  await page.mouse.click(d.w * 0.4, d.h * 0.5); await page.mouse.click(d.w * 0.5, d.h * 0.4);
  await page.waitForTimeout(300);
  // (the lullaby's notes were all scheduled when it began, so nothing new should sound now)
  check((await dbg()).notes === n1, "after that, touches are quiet");
  await page.waitForTimeout(21000);
  await page.screenshot({ path: shot("night") });

  // ── a phone held upright ──
  const pctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const pp = await pctx.newPage();
  watch(pp);
  await pp.goto(`http://127.0.0.1:${port}/?babyscene=1#/baby`, { waitUntil: "load" });
  await pp.waitForSelector("[data-action=baby-start]");
  const fits = await pp.evaluate(() => { const b = document.querySelector("[data-action=baby-start]").getBoundingClientRect(); return b.right <= innerWidth && b.left >= 0; });
  await pp.screenshot({ path: shot("phone-setup") });
  await pp.tap("[data-action=baby-start]");
  await pp.waitForFunction(() => window.__babyDebug().scene === "animals");
  await pp.waitForTimeout(1500);
  const pd = await pp.evaluate(() => window.__babyDebug());
  for (const b of pd.bushes) { await pp.touchscreen.tap(b.x, b.y); await pp.waitForTimeout(80); }
  await pp.waitForTimeout(900);
  const pd2 = await pp.evaluate(() => window.__babyDebug());
  check(fits && pd2.peeks === pd.bushes.length && pd.bushes.every((b) => b.x - b.r > -20 && b.x + b.r < pd.w + 20), "it fits a phone held upright, and touch works", `${pd.bushes.length} bushes, ${pd2.peeks} friends`);
  await pp.screenshot({ path: shot("phone-animals") });
  await pctx.close();

  // ── the smallest phones (320 px wide), and a phone on its side: the card fits, nothing is cut off ──
  for (const [name, w, h] of [["320", 320, 568], ["landscape", 568, 320]]) {
    const sctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const sp = await sctx.newPage();
    watch(sp);
    await sp.goto(`http://127.0.0.1:${port}/#/baby`, { waitUntil: "load" });
    await sp.waitForSelector("[data-action=baby-start]");
    const fit = await sp.evaluate(() => {
      const c = document.querySelector(".baby-card").getBoundingClientRect();
      const box = document.querySelector(".baby-setup");
      const inside = [...document.querySelectorAll(".baby-card *")].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= c.left - 0.5 && r.right <= c.right + 0.5); });
      return { left: Math.round(c.left), right: Math.round(c.right), w: innerWidth, sideways: box.scrollWidth > box.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, inside };
    });
    await sp.screenshot({ path: shot("small-" + name) });
    // (the Start button can be reached, by scrolling if need be, and it works)
    await sp.locator("[data-action=baby-start]").scrollIntoViewIfNeeded();
    await sp.tap("[data-action=baby-start]");
    const started = await sp.waitForFunction(() => window.__babyDebug().screen === "play", null, { timeout: 5000 }).then(() => true, () => false);
    check(fit.left >= 0 && fit.right <= fit.w && !fit.sideways && fit.inside && started, `the card fits a ${w} × ${h} screen`, JSON.stringify(fit));
    await sctx.close();
  }

  check(errors.length === 0, "no script errors, console errors or failed downloads", errors.slice(0, 3).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
