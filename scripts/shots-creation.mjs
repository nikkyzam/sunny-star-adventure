/**
 * shots-creation.mjs — the Creation Book (creation.ts). a: meet the donkey, watch it (moving off too soon does
 * not count), pat it, the book, and that it is all kept. b: every other creature on Adventure Island can be
 * met. c: the book on phones. PART=a, b or c runs just one. Pictures: 99-creation-*.png. DIST=dist-x.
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
const url = `http://127.0.0.1:${server.address().port}/?level=9&time=day&season=none&story=0`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-creation-${name}.png`);

async function open(opts = { viewport: { width: 1100, height: 700 } }, saved = null) {
  const ctx = await browser.newContext(opts);
  if (saved) await ctx.addInitScript((v) => { if (!localStorage.getItem("game.creation")) localStorage.setItem("game.creation", JSON.stringify(v)); }, saved);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  const start = async () => {
    await page.goto(url, { waitUntil: "load" });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    await page.waitForTimeout(700);
  };
  await start();
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, pz: d.pz, hearts: d.hearts, coins: d.bank ?? d.coins, toasts: d.toasts, use: d.use }; });
  const book = () => page.evaluate(() => window.__gameDebug().creation());
  const warp = (x, z, y = 3) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const until = async (fn, ms = 12000) => { const t0 = Date.now(); for (;;) { const b = await book(); if (fn(b) || Date.now() - t0 > ms) return b; await page.waitForTimeout(60); } };
  return { ctx, page, start, dbg, book, warp, until };
}
const has = (b, id, bit) => ((b.got[id] ?? 0) & bit) !== 0;

/** a: one creature, all the way. */
async function partA() {
  const { page, start, dbg, book, warp, until } = await open();
  let b = await book();
  check(b.met === 0 && await page.isHidden("#hud-creation"), "a new book is empty, and stays out of the way", `${b.of} things to do`);
  // the donkey, by Farmer Fern's field
  const c0 = (await dbg()).coins;
  await warp(-3, -13.2);
  b = await until((x) => x.met > 0, 15000);
  const id = Object.keys(b.got)[0];
  let d;
  // watching: it gets curious, and comes closer to a child who stands still; moving off too soon does not count
  b = await until((x) => x.watching, 9000);
  await page.waitForTimeout(500);
  const hush = await page.evaluate(() => document.getElementById("seek-small").textContent);
  await page.screenshot({ path: shot("watching") });
  // (the hot-air balloon stands right behind a child in this field: it must not fill the screen)
  const solid = await page.evaluate(() => window.__gameDebug().balloonSolid);
  check(solid < 0.4, "the big balloon goes see-through when it is in the way", `${Math.round(solid * 100)}% solid`);
  await page.keyboard.down("KeyD"); await page.waitForTimeout(350); await page.keyboard.up("KeyD");
  b = await until((x) => !x.watching, 2000);
  const early = !Object.values(b.got).some((v) => v & 2);
  check(/Watching the/.test(hush) && early, "stand still and it says to hush; walk off too soon and nothing is lost, nothing is learned", hush);
  b = await until((x) => Object.values(x.got).some((v) => v & 2), 15000);
  const seen = Object.entries(b.got).find(([, v]) => v & 2)?.[0];
  await page.waitForTimeout(600);
  d = await dbg();
  check(!!seen, "stand still long enough and it teaches you its secret", d.toasts[d.toasts.length - 1]);
  check(d.hearts === 3, "and nothing bumps into a child who is watching", `${d.hearts} hearts`);
  // (it waits until the day's first message has been read)
  await page.waitForFunction(() => window.__gameDebug().toasts.some((t) => /You met/.test(t)), null, { timeout: 12000 }).catch(() => {});
  d = await dbg();
  check(b.met >= 1 && d.toasts.some((t) => /You met the .*first page of your Creation Book/.test(t)) && d.coins > c0 && await page.isVisible("#hud-creation"), "come near an animal and you meet it: the first page", `${id} · ${d.toasts.filter((t) => /You met/.test(t)).pop()}`);
  // a kind thing: a ride together (donkeys, horses and alpacas are for riding; the others are patted)
  let patted = null;
  for (let i = 0; i < 24 && !patted; i++) {
    const at = await page.evaluate(() => { const h = window.__gameDebug().herds ?? []; const p = window.__gameDebug(); return h.map((o) => ({ k: o.kind, x: o.x, z: o.z, d: Math.hypot(o.x - p.px, o.z - p.pz) })).sort((q, r) => q.d - r.d)[0]; });
    if (at) await warp(at.x + 1.0, at.z + 0.2);
    await page.waitForTimeout(350);
    if (/Pat the|Ride/.test(String((await dbg()).use))) { await page.keyboard.press("KeyE"); b = await until((x) => Object.values(x.got).some((v) => v & 4), 6000); patted = Object.entries(b.got).find(([, v]) => v & 4)?.[0] ?? null; }
  }
  check(!!patted, "go for a ride together, and you have made a friend", patted ?? String((await dbg()).use));
  // the book
  await page.waitForTimeout(500);
  await page.click("#hud-creation");
  const words = await page.evaluate(() => ({ title: document.getElementById("sticker-title").textContent, count: document.getElementById("sticker-count").textContent, tiles: document.querySelectorAll(".sticker.creature").length, got: document.querySelectorAll(".sticker.creature.got").length, card: document.getElementById("creature-card").innerText.replace(/\s+/g, " ") }));
  await page.waitForTimeout(250);
  await page.screenshot({ path: shot("book") });
  check(/Creation Book/.test(words.title) && words.tiles === 22 && words.got === b.met, "the 🐾 opens the book: 22 creatures", `${words.count} · ${words.card.slice(0, 120)}`);
  await page.click("[data-creature=dolphin]");
  const hint = await page.evaluate(() => document.getElementById("creature-card").innerText.replace(/\s+/g, " "));
  await page.click(`[data-creature=${seen}]`);
  const learned = await page.evaluate(() => document.getElementById("creature-card").innerText.replace(/\s+/g, " "));
  check(/Sunset Island/.test(hint) && !/whistle/.test(hint) && /💡/.test(learned), "tap one you have not met for where to look (its secret stays a secret); one you have watched for what it taught you", `${hint.slice(0, 60)} | ${learned.slice(0, 90)}`);
  await page.click("#sticker-close");
  // kept
  await start();
  const kept = await book();
  check(JSON.stringify(kept.got) === JSON.stringify((await book()).got) && kept.met >= b.met, "the book is kept for next time", `${kept.met} met`);
}

/** b: the others on Adventure Island. */
async function partB() {
  const { page, warp, until, dbg, book } = await open();
  const places = await page.evaluate(() => { const p = window.__gameDebug().play ?? {}, d = window.__gameDebug(); return { duck: p.pond?.[0]?.centre, hen: p.hens?.[0]?.centre, goat: p.goat?.[0]?.at, butterfly: p.meadow?.[0]?.centre, bee: p.apiary?.[0]?.hive, crab: p.rockPool?.[0]?.centre, dog: p.kennel?.[0]?.door, peacock: d.castleFun?.().peacocks?.[0] }; });
  const spots = { ...places, cow: [61, 1, 25], deer: [-73, 1, -66], dolphin: [80, 1, 22] };
  const off = { duck: 5.2, hen: 3.4, goat: 2.6, butterfly: 1.5, bee: 2.4, crab: 3.2, dog: 1.6, peacock: 2.2, cow: 3, deer: 3, dolphin: 0 };
  const met = [], not = [];
  for (const [id, at] of Object.entries(spots)) {
    if (!at) { not.push(`${id} (not found)`); continue; }
    await warp(at[0] + off[id], at[2], (at[1] ?? 0) + 2.5);
    const b = await until((x) => has(x, id, 1), 9000);
    (has(b, id, 1) ? met : not).push(id);
  }
  check(!not.length, "each of the others can be met by going to where the book says", `${met.join(", ")}${not.length ? ` · NOT: ${not.join(", ")}` : ""}`);
  // starfish and snail: under the flat rocks
  const pool = await page.evaluate(() => window.__gameDebug().play.rockPool?.[0]);
  for (const v of pool.peeks) {
    await warp(v[0], v[2] + 0.75, v[1] + 1.2);
    await page.waitForTimeout(700);
    if (/Peek/.test(String((await dbg()).use))) { await page.keyboard.press("KeyE"); await page.waitForTimeout(500); }
  }
  let b = await book();
  const under = ["crab", "starfish", "snail"].filter((k) => b.got[k]);
  check(under.length === 3 && has(b, "crab", 4), "lifting the rocks: a crab, a starfish and a sea snail", under.join(", "));
  const all = await page.evaluate(() => window.__gameDebug().toasts.length);
  check(all > 0 && b.met >= 13, "the book fills up", `${b.met} met, ${b.steps} of ${b.of}`);
}

/** c: on phones. */
async function partC() {
  const { page, start } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, { cow: 7, donkey: 3, duck: 5, starfish: 3, fox: 1 });
  for (const [name, w, h] of [["phone", 390, 844], ["small-phone", 320, 568], ["phone-side", 844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.tap("#hud-creation");
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => { const c = document.querySelector("#sticker-book .sticker-card").getBoundingClientRect(), x = document.getElementById("sticker-close").getBoundingClientRect(); const wide = [...document.querySelectorAll(".sticker.creature, .creature-card")].every((e) => { const q = e.getBoundingClientRect(); return q.left >= c.left - 1 && q.right <= c.right + 1; }); return { in: c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight, close: x.width >= 36 && x.right <= innerWidth, wide }; });
    if (name === "phone") await page.screenshot({ path: shot("phone") });
    check(r.in && r.close && r.wide, `${name}: the book fits`, JSON.stringify(r));
    await page.tap("#sticker-close");
  }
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
