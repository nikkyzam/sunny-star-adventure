/**
 * shots-leaders.mjs — the Leader's Guide (public/leaders.html): every session's link must set its memory verse and
 * start what the guide says. The ten links are opened from the page itself. a, b, c: a third of them each; c also
 * tries links that mean nothing. PART=a, b or c runs just one. Pictures: 99-leaders-*.png. DIST=dist-x.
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
const at = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-leaders-${name}.png`);

const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
/** What each session should have started, as the game itself tells it. */
const WANT = {
  creation: (g) => g.level === "Adventure Island" && g.toast(/stand quite still/),
  sheep: (g) => g.sports.plan.join() === "sheep" && g.sports.state !== "idle",
  lamp: (g) => g.sports.plan.join() === "lamp" && g.sports.state !== "idle",
  ark: (g) => g.level === "Noah's Ark",
  jonah: (g) => g.level === "Jonah and the Big Fish",
  david: (g) => g.level === "David and Goliath",
  sports: (g) => g.sports.plan.length === 3 && g.sports.state !== "idle",
  trail: (g) => g.trail.state !== "idle",
  kindness: (g) => g.level === "Adventure Island" && g.toast(/Who needs a friend/),
  christmas: (g) => g.level === "Bethlehem",
};
const guide = await ctx.newPage();
await guide.goto(`${at}leaders.html`, { waitUntil: "load" });
const sessions = await guide.$$eval(".session", (l) => l.map((s) => ({ title: s.querySelector("h2").textContent.trim(), verse: /\(([^)]+)\)\s*$/.exec(s.querySelector(".verse").textContent)[1], href: s.querySelector("a.btn").getAttribute("href"), parts: s.querySelectorAll("h3").length })));

async function ready(query) {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(at + query, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  return page;
}
async function follow(s) {
  const go = /go=(\w+)/.exec(s.href)[1], page = await ready(s.href.replace(/^\.\//, ""));
  const title = await page.evaluate(() => ({ button: document.querySelector("#ov-title [data-action=play]").textContent, refs: window.__gameDebug().lesson.refs }));
  await page.click("#ov-title [data-action=play]");
  if (await page.isVisible("#ov-two")) await page.click("[data-two=one]");
  const look = () => page.evaluate(() => { const d = window.__gameDebug(); return { level: document.getElementById("hud-level").textContent.replace(/^\d+\. /, ""), toasts: d.toasts, sports: d.sports() ?? { plan: [], state: "idle" }, trail: d.trail() ?? { state: "idle" }, storm: d.storm().active }; });
  let g, ok = false;
  for (let i = 0; i < 120 && !ok; i++) { g = await look(); g.toast = (re) => g.toasts.some((t) => re.test(t)); ok = WANT[go](g); if (!ok) await page.waitForTimeout(100); }
  if (go === "lamp") await page.screenshot({ path: shot("lamp") });
  check(ok && title.refs.join() === s.verse.replace(/^Ephesians 4:32$/, "Ephesians 4:32a") && /^▶ Start: /.test(title.button) && !g.storm, `${s.title}: ${s.verse}`, `${title.button}${ok ? "" : ` · but: ${g.level}, ${g.sports.plan.join("+")}`}`);
  await page.context().close();
}

async function partA() {
  check(sessions.length === 10 && sessions.every((s) => s.parts === 6), "the guide has ten sessions, each with its six parts");
  await guide.screenshot({ path: shot("guide") });
  for (const s of sessions.slice(0, 4)) await follow(s);
}
async function partB() { for (const s of sessions.slice(4, 7)) await follow(s); }
async function partC() {
  for (const s of sessions.slice(7)) await follow(s);
  // a link that means nothing is only the game; and Play is Play again once a session has been started
  const page = await ready("?go=constructor&class=nonsense");
  const b = await page.evaluate(() => [document.querySelector("#ov-title [data-action=play]").textContent, window.__gameDebug().session(), window.__gameDebug().lesson.refs.length]);
  check(b[0] === "▶ Play" && b[1] === null, "an address with nonsense in it just opens the game", b.join(" · "));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${at}?go=creation`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 60000 });
  const fits = await page.evaluate(() => { const r = document.querySelector("#ov-title [data-action=play]").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
  await page.screenshot({ path: shot("phone") });
  check(fits, "on a phone the Start button fits");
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
