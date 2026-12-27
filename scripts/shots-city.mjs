/**
 * shots-city.mjs — Sunshine City, rebuilt bright: painted shops with awnings and signs, flats with
 * balconies, a town hall whose clock keeps real time. Checks the shop counters (ice cream, bakery,
 * sweets, juice, café, balloons, flowers to give, the doctor, the library, the big clock), paying
 * play coins and saying so when there aren't enough, giving flowers to a villager, and the pigeons
 * (they come for crumbs, and fly up when you run at them). No errors.
 * Pictures: 99-city-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-city-${name}.png`);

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
  await page.goto(`http://127.0.0.1:${port}/?level=11&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  return page;
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const page = await game(ctx, { skin: 2, body: 0, clothes: 1, hair: 2 });
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { ...d.city(), bank: d.bank, toasts: d.toasts, px: d.px, py: d.py, pz: d.pz }; });
  const d0 = await dbg();
  const signs = d0.shops.map((s) => s.sign);
  const want = ["🍦 Ice Cream", "🥐 Bakery", "🍭 Sweet Shop", "🧃 Juice Bar", "☕ Café", "🎈 Balloons", "💐 Flowers", "🩺 Doctor", "📚 Library", "🏛️ Town Hall"];
  check(want.every((w) => signs.includes(w)), "every shop counter is there", signs.join(", "));
  const at = (sign) => d0.shops.find((s) => s.sign === sign).at;
  // (the toast list keeps the last 20: look at the newest few)
  const toastSince = async (_n, re) => (await dbg()).toasts.slice(-3).find((t) => re.test(t)) ?? null;
  const landed = async () => { for (let i = 0; i < 40; i++) { const d = await dbg(); if (d.floatT <= 0 && d.py < 0.6) return; await page.waitForTimeout(250); } };
  const use = async (sign) => {
    const [x, y, z] = at(sign);
    await page.evaluate(([x, y, z]) => window.__gameDebug().warp(x, z, y + 0.3), [x, y, z]);
    await page.waitForTimeout(500);
    const before = await dbg();
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(400);
    return { before, after: await dbg() };
  };
  // plenty of coins to shop with
  await page.evaluate(() => window.__gameDebug().reward(20));
  await page.waitForTimeout(300);

  let r = await use("🍦 Ice Cream");
  check(r.before.bank - r.after.bank === 2 && r.after.speedT > 0 && (await toastSince(r.before.toasts.length, /ice cream/i)), "an ice cream costs ◉ 2 and gives super speed", JSON.stringify({ b: [r.before.bank, r.after.bank], speed: r.after.speedT }));
  await page.screenshot({ path: shot("icecream") });
  r = await use("🥐 Bakery");
  check(r.before.bank - r.after.bank === 2 && r.after.jumpT > 0 && (await toastSince(r.before.toasts.length, /bread of life/)), "a warm bun gives mega jumps (and John 6:35 the first time)", JSON.stringify(r.after.toasts.slice(-1)));
  r = await use("🍭 Sweet Shop");
  check(r.before.bank - r.after.bank === 1 && r.after.bigT > 0, "a lollipop makes you giant", JSON.stringify({ big: r.after.bigT }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("sweets") });
  r = await use("🧃 Juice Bar");
  check(r.before.bank - r.after.bank === 1 && (await toastSince(r.before.toasts.length, /juice|smoothie/i)), "a juice at the juice bar", JSON.stringify(r.after.toasts.slice(-1)));
  r = await use("☕ Café");
  check(r.before.bank - r.after.bank === 1 && (await toastSince(r.before.toasts.length, /chocolate|milk/i)), "a hot chocolate at the café", JSON.stringify(r.after.toasts.slice(-1)));
  r = await use("🎈 Balloons");
  check(r.before.bank - r.after.bank === 3 && r.after.floatT > 0, "a balloon floats you up", JSON.stringify({ float: r.after.floatT }));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot("balloon") });
  await landed();
  r = await use("🩺 Doctor");
  check(r.before.bank === r.after.bank && (await toastSince(r.before.toasts.length, /healthy|heart/i)), "a free check-up at the doctor's", JSON.stringify(r.after.toasts.slice(-1)));
  r = await use("📚 Library");
  check(r.before.bank === r.after.bank && (await toastSince(r.before.toasts.length, /📖 .*\(.+\d+:\d+/)), "a Bible verse at the library", JSON.stringify(r.after.toasts.slice(-1)));
  r = await use("🏛️ Town Hall");
  const hh = new Date().getHours() % 12 || 12;
  check(!!(await toastSince(r.before.toasts.length, new RegExp(`big clock .*says (${hh}|quarter|half|${hh % 12 + 1})`))), "the big clock tells the real time", JSON.stringify(r.after.toasts.slice(-1)));
  await page.evaluate(() => { window.__filmCam = (cam) => { cam.position.set(0, 3.2, 9); cam.lookAt(0, 7, -6); }; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("townhall") });
  await page.evaluate(() => { window.__filmCam = undefined; });

  // flowers to give: buy them, then talk to a villager
  r = await use("💐 Flowers");
  check(r.after.flowers === true && r.before.bank - r.after.bank === 2, "flowers bought to give", JSON.stringify({ flowers: r.after.flowers }));
  const mayor = await page.evaluate(() => window.__gameDebug().eyes.villagers.find((v) => v.name === "Mayor Marigold"));
  await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1.1, z, 0.3), [mayor.x, mayor.z]);
  await page.waitForTimeout(500);
  const b1 = await dbg();
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(500);
  const b2 = await dbg();
  check(b2.flowers === false && b2.bank >= b1.bank + 5 && !!(await toastSince(b1.toasts.length, /kind one to another/)), "giving flowers makes a villager happy (+5 and Ephesians 4:32)", JSON.stringify({ bank: [b1.bank, b2.bank], t: b2.toasts.slice(-1) }));
  // (the chat box closes by itself; Escape would pause the game)

  // not enough coins: spend down on juice, then a balloon says what it costs
  for (let i = 0; i < 60 && (await dbg()).bank >= 3; i++) await use("🧃 Juice Bar");
  r = await use("🎈 Balloons");
  check(r.before.bank === r.after.bank && r.after.floatT <= 0 && !!(await toastSince(r.before.toasts.length, /That's ◉ 3/)), "with too few coins it says so and takes nothing", JSON.stringify(r.after.toasts.slice(-1)));

  // the pigeons on the square: stand still and feed them, then run at them
  await landed();
  await page.evaluate(() => window.__gameDebug().warp(-5, 5.6, 0.3));
  await page.waitForTimeout(1500);
  console.log("by the pigeons:", JSON.stringify((await dbg()).action));
  const p0 = await dbg();
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(3500);
  const p1 = await dbg();
  check(p1.feeding >= 3 && !!(await toastSince(p0.toasts.length, /pigeons come for your crumbs/)), "pigeons come for crumbs when you stand still", JSON.stringify({ feeding: p1.feeding, t: p1.toasts.slice(-1) }));
  await page.evaluate(() => { window.__filmCam = (cam, scene, kid) => { cam.position.set(kid.x + 2.2, kid.y + 1.6, kid.z + 2.2); cam.lookAt(kid.x, kid.y + 0.3, kid.z); }; });
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("pigeons") });
  await page.evaluate(() => { window.__filmCam = undefined; });
  const f0 = p1.flights;
  // run at them: little steps quickly, about 8 m a second
  await page.evaluate(() => window.__gameDebug().warp(-12, 3.5, 0.3));
  await page.waitForTimeout(600);
  await page.evaluate(async () => {
    for (let x = -12; x <= -4; x += 0.35) { window.__gameDebug().warp(x, 3.5, 0.3); await new Promise((r) => setTimeout(r, 40)); }
  });
  await page.waitForTimeout(500);
  const p2 = await dbg();
  check(p2.flights > f0, "pigeons flutter up when you run at them", JSON.stringify({ flights: [f0, p2.flights] }));
  await page.evaluate(() => { window.__filmCam = (cam) => { cam.position.set(-1, 2.2, 10); cam.lookAt(-5, 2.5, 3); }; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: shot("pigeons-fly") });
  await page.waitForTimeout(8000);
  const p3 = await dbg();
  check(p3.feeding === 0, "and settle back down", JSON.stringify(p3.feeding));

  // the city from round about
  for (const [name, at, look] of [
    ["street", [3, 1.6, 20], [10, 3, -10]], ["shops", [8, 1.7, 14], [24, 4, 4]], ["homes", [-8, 1.7, 14], [-24, 4, 24]],
    ["shopping", [12, 2, 12.5], [24, 4, 22]], ["west", [-34, 2.5, 6], [-46, 4, 0]], ["east", [37, 2, 0], [46, 4, -6]],
    ["seafront", [0, 2.2, 44], [-22, 3.5, 51]], ["aerial", [60, 55, 70], [0, 0, 0]], ["skyline", [0, 2, 62], [0, 8, 0]],
  ]) {
    await page.evaluate(([at, look]) => { window.__filmCam = (cam) => { cam.position.set(...at); cam.lookAt(...look); }; }, [at, look]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot(name) });
  }
  check(errors.length === 0, "no errors", errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-CITY: ${fails} FAILED` : "SHOTS-CITY OK");
process.exit(fails ? 1 : 0);
