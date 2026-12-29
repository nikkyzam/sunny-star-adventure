/**
 * shots-two.mjs — two children on one device. a: Sports Day for two on a keyboard, played with real keys
 * (W and Space, the up arrow and Enter): a race, turns at the long jump, the mats. b: two on one tablet,
 * with real fingers: a stick and a jump button each, a brother's or sister's own character, the camera.
 * c: on phones nothing is on top of anything else. PART=a, b or c runs just one. Pictures: 99-two-*.png.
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
const url = `http://127.0.0.1:${server.address().port}/?time=day&season=none&story=0`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-two-${name}.png`);
/** Two kids saved on the device: the one who is playing, and a sister. */
const FAMILY = () => {
  localStorage.setItem("game.profile", JSON.stringify({ name: [6, 8], body: 1, outfit: 1, hair: 0, clothes: 2, hat: 0 }));
  localStorage.setItem("game.k1.profile", JSON.stringify({ name: [2, 2], body: 0, outfit: 2, hair: 5, clothes: 1, hat: 8, skin: 3 }));
};

async function open(opts, init) {
  const ctx = await browser.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, qx: d.p2x, qy: d.p2y, qz: d.p2z, yaw: d.camYaw, coins: d.bank ?? d.coins, toasts: d.toasts.map((t) => t.replace(/\u00a0/g, " ")), state: d.state, use: d.use }; });
  const sp = (arg) => page.evaluate((l) => window.__gameDebug().sports(l), arg);
  const until = async (fn, ms = 20000) => { const t0 = Date.now(); for (;;) { const s = await sp(); if (fn(s) || Date.now() - t0 > ms) return s; await page.waitForTimeout(60); } };
  const big = () => page.evaluate(() => { const b = document.getElementById("seek-count"); return b?.classList.contains("show") ? `${document.getElementById("seek-big").textContent}|${document.getElementById("seek-small").textContent}` : ""; });
  const playing = async () => { await page.waitForFunction(() => window.__gameDebug().state !== "title", null, { timeout: 30000 }); await page.waitForTimeout(1500); };
  /** (from the Party games tile the list of games opens by itself: put it away) */
  const noList = async () => { await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 9000 }); await page.click("[data-action=games-close]"); await page.waitForTimeout(150); };
  return { ctx, page, dbg, sp, until, big, playing, noList };
}

/** a: Sports Day for two, with the keys two children use. */
async function partA() {
  const { page, dbg, sp, until, big, playing, noList } = await open({ viewport: { width: 1100, height: 700 } });
  await page.click("[data-action=sports]");
  const cards = await page.$$eval("[data-two]", (l) => l.map((b) => b.innerText.replace(/\n/g, " ")));
  await page.screenshot({ path: shot("card") });
  await page.click("[data-two=friend]");
  await playing();
  await noList();
  let s = await sp(), d = await dbg();
  check(cards.length === 2 && Math.hypot(d.px - s.sign[0], d.pz - s.sign[2]) < 5 && Math.hypot(d.px - d.qx, d.pz - d.qz) < 3, "Sports Day for two: both children start together at the field", cards.join(" | "));
  // E at the sign (either child may be the one standing there)
  await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowUp");
  for (let i = 0; i < 100 && !/Party games/.test(String((await dbg()).use)); i++) await page.waitForTimeout(40);
  await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp");
  check(/Party games/.test(String((await dbg()).use)), "walking up to the sign together offers the party games", String((await dbg()).use));
  await sp("dash,jump,statues");
  s = await until((x) => x.state === "ready", 5000);
  d = await dbg();
  check(s.kids === 2 && s.field.length === 2 && Math.abs(d.pz - s.laneZ[1]) < 0.4 && Math.abs(d.qz - s.laneZ[2]) < 0.4, "two children and two athletes line up: the children in the middle lanes", `${s.field.join(", ")} · the third cheers`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: shot("line-up") });
  await until((x) => x.state === "dash", 9000);
  // player 1 runs at once; player 2 starts a moment later
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(900);
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(900);
  await page.screenshot({ path: shot("dash") });
  s = await until((x) => x.state === "between", 25000);
  await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp");
  d = await dbg();
  let said = d.toasts.filter((t) => /^Dash: /.test(t)).pop() ?? "";
  check(s.places[0] < s.places2[0] && /Player 1 \([\d.]+ s\).*Player 2 \([\d.]+ s\)/.test(said) && s.points.reduce((a, b) => a + b, 0) === 10, "both run their own race, and both times and places are told", said);

  // the long jump: taking turns
  s = await until((x) => x.state === "jump", 15000);
  const turns = [];
  for (let go = 0; go < 4; go++) {
    s = await until((x) => x.state !== "jump" || x.tries + x.tries2 === go + 1, 20000);
    const p2 = s.turn === 1;
    turns.push(s.turn + 1);
    if (go === 1) { await page.waitForTimeout(500); check(/Player 2, your turn!/.test(await big()), "it says whose turn it is", await big()); await page.screenshot({ path: shot("turn") }); }
    // (the one who is waiting pushes the stick too: they must stay where they are)
    const w0 = await dbg();
    await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowUp");
    for (let i = 0; i < 400; i++) { const q = await dbg(); if ((p2 ? q.qx : q.px) < s.boardX + 0.8) break; await page.waitForTimeout(12); }
    await page.keyboard.press(p2 ? "Enter" : "Space");
    if (go === 0) { const w1 = await dbg(); check(Math.hypot(w1.qx - w0.qx, w1.qz - w0.qz) < 0.6, "the other child waits beside the sand", `moved ${Math.hypot(w1.qx - w0.qx, w1.qz - w0.qz).toFixed(2)} m`); }
    await until((x) => x.state !== "jump" || x.tries + x.tries2 > go + 1, 12000);
    await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp");
  }
  s = await sp();
  check(turns.join() === "1,2,1,2" && s.best > 1.2 && s.best2 > 1.2, "they take turns, two jumps each, and each child's longest counts", `turns ${turns.join(", ")} · ${s.best} m and ${s.best2} m`);
  s = await until((x) => x.state === "between", 30000);
  d = await dbg();
  said = d.toasts.filter((t) => /^Long Jump: /.test(t)).pop() ?? "";
  check(s.rivalJumps.length === 2 && s.places.length === 2 && s.places2.length === 2 && /Player 1 \([\d.]+ m\)/.test(said) && /Player 2 \([\d.]+ m\)/.test(said), "then the two athletes jump", said);

  // Stop and Go: only the child who moves is sent back
  s = await until((x) => x.state === "dash" && x.game === "statues", 20000);
  let moved = null;
  for (let go = 0; go < 3 && !moved; go++) {
    await until((x) => x.signal === "go" || x.state !== "dash", 8000);
    await until((x) => x.signal === "stop" || x.state !== "dash", 12000);
    const a = await dbg();
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(900);
    await page.keyboard.up("ArrowUp");
    const b = await dbg();
    if (b.toasts.some((t) => /Oops, Player 2 moved!/.test(t))) moved = [Math.abs(b.px - a.px), a.qx, b.qx];
  }
  check(!!moved && moved[0] < 0.5, "Stop and Go: only the one who moved goes back", moved ? `player 2 from ${moved[1].toFixed(1)} to ${moved[2].toFixed(1)}; player 1 stayed` : "no STOP was caught");
  // run it home: hold on GO, let go on STOP
  for (let i = 0; i < 400; i++) {
    s = await sp();
    if (s.state !== "dash") break;
    if (s.signal === "go") { await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowUp"); } else { await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp"); }
    await page.waitForTimeout(50);
  }
  await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowUp");
  // the mats
  const coins0 = (await dbg()).coins;
  s = await until((x) => x.state === "podium", 20000);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot("podium") });
  d = await dbg();
  const placeOf = (who) => 1 + s.points.filter((p) => p > s.points[who]).length;
  const at = (x, z, m) => Math.hypot(x - s.mats[m - 1][0], z - s.mats[m - 1][1]) < 0.9;
  check(at(d.px, d.pz, placeOf(0)) && at(d.qx, d.qz, placeOf(1)), "both stand on their own mat", `points ${s.points.join(", ")} → ${placeOf(0)} and ${placeOf(1)}`);
  await page.waitForFunction(() => window.__gameDebug().toasts.some((t) => /Sports Day: .*Player 1.*Player 2.*1 Corinthians 9:24/.test(t)), null, { timeout: 10000 }).catch(() => {});
  d = await dbg();
  check(d.toasts.some((t) => /Sports Day: .*Player 1.*Player 2.*1 Corinthians 9:24/.test(t)) && d.coins - coins0 === [20, 15, 12, 10][Math.min(placeOf(0), placeOf(1)) - 1], "one prize for the two of them, with a verse", `+${d.coins - coins0} · ${d.toasts.filter((t) => /Sports Day: /.test(t)).pop()}`);
  s = await until((x) => x.state === "idle", 15000);
  check(s.state === "idle", "and it can be played again");
}

/** b: two on one tablet, with real fingers. */
async function partB() {
  const { ctx, page, dbg, playing } = await open({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, FAMILY);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  await page.tap("[data-action=play2]");
  const cards = await page.$$eval("[data-two]", (l) => l.map((b) => b.innerText.replace(/\n/g, " ")));
  await page.screenshot({ path: shot("who") });
  check(cards.length === 3 && cards.some((c) => /Me and Sunny Otter/.test(c)) && cards.some((c) => /Helper Star/.test(c)), "2 Players asks who: another kid on this device can play as themselves", cards.join(" | "));
  await page.tap("[data-two=kid1]");
  await playing();
  let d = await dbg();
  check(d.toasts.some((t) => /Brave Fox: the blue side · Sunny Otter: the orange side/.test(t)), "it says who has which side", d.toasts.find((t) => /blue side/.test(t)));
  const shown = await page.evaluate(() => ["stick-base", "stick2-base", "btn-jump", "btn-jump2"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), r.width]; }));
  check(shown.every((r) => r[2] > 40) && shown[0][0] < 590 && shown[2][0] < 590 && shown[1][0] > 590 && shown[3][0] > 590, "each half of the screen has a stick and a jump button", JSON.stringify(shown));
  // one finger each: player 1 pushes up, player 2 pushes right
  const a = await dbg();
  await touch("touchStart", [[1, 150, 600]]);
  await touch("touchStart", [[1, 150, 600], [2, 1020, 600]]);
  for (let i = 1; i <= 5; i++) { await touch("touchMove", [[1, 150, 600 - i * 10], [2, 1020 + i * 10, 600]]); await page.waitForTimeout(30); }
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot("tablet") });
  const b = await dbg();
  // (as seen on the screen: how far to the right, how far up)
  const seen = (dx, dz) => [dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw), -dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)];
  const one = seen(b.px - a.px, b.pz - a.pz), two = seen(b.qx - a.qx, b.qz - a.qz);
  check(one[1] > 1 && Math.abs(one[0]) < one[1] * 0.5 && two[0] > 1 && Math.abs(two[1]) < two[0] * 0.5, "two fingers steer two children at the same time, each their own way", `player 1 went ${one[1].toFixed(1)} m up the screen, player 2 ${two[0].toFixed(1)} m to the right`);
  // a third finger on player 2's jump button while both are steering: only player 2 jumps
  const [jx, jy] = shown[3];
  let up1 = 0, up2 = 0;
  await touch("touchStart", [[1, 150, 550], [2, 1070, 600], [3, jx, jy]]);
  for (let i = 0; i < 8; i++) { const q = await dbg(); up1 = Math.max(up1, q.py - b.py); up2 = Math.max(up2, q.qy - b.qy); await page.waitForTimeout(30); }
  await touch("touchEnd", [[3, jx, jy]]); // (the fingers named are the ones that lift)
  check(up2 > 0.6 && up1 < 0.5, "the orange jump button makes player 2 jump, and nobody else", `player 1 ${up1.toFixed(2)} m, player 2 ${up2.toFixed(2)} m`);
  // player 1 lifts: player 2 keeps going
  await touch("touchEnd", [[1, 150, 550]]);
  await page.waitForTimeout(350);
  const c = await dbg();
  await page.waitForTimeout(500);
  const e = await dbg();
  check(Math.hypot(e.px - c.px, e.pz - c.pz) < 0.6 && Math.hypot(e.qx - c.qx, e.qz - c.qz) > 1, "one child letting go does not stop the other", `player 1 ${Math.hypot(e.px - c.px, e.pz - c.pz).toFixed(1)} m, player 2 ${Math.hypot(e.qx - c.qx, e.qz - c.qz).toFixed(1)} m`);
  await touch("touchEnd", []);
  await page.waitForTimeout(400);
  // a finger near the top turns the camera (nobody walks)
  const f = await dbg();
  await touch("touchStart", [[1, 500, 200]]);
  for (let i = 1; i <= 8; i++) { await touch("touchMove", [[1, 500 + i * 25, 200]]); await page.waitForTimeout(16); }
  await touch("touchEnd", []);
  await page.waitForTimeout(250);
  const g = await dbg();
  check(Math.abs(g.yaw - f.yaw) > 0.1 && Math.hypot(g.px - f.px, g.pz - f.pz) < 0.4, "a finger near the top looks round", `turned ${(g.yaw - f.yaw).toFixed(2)}`);
}

/** c: small screens: no control on top of another. */
async function partC() {
  for (const [name, w, h] of [["phone", 390, 844], ["phone-side", 844, 390], ["small-tablet", 820, 1180]]) {
    const { ctx, page, playing, noList } = await open({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, FAMILY);
    await page.tap("[data-action=sports]");
    const over = await page.evaluate(() => { const p = document.querySelector("#ov-two .panel"); const r = p.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && [...document.querySelectorAll("[data-two]")].every((b) => { b.scrollIntoView({ block: "nearest" }); const q = b.getBoundingClientRect(); return q.top >= -1 && q.bottom <= innerHeight + 1; }); });
    await page.tap("[data-two=kid1]");
    await playing();
    await noList();
    // up to the sign, so its button is showing too
    await page.evaluate(() => { const g = window.__gameDebug(), s = g.sports().sign; g.warp(s[0] + 1, s[2], 3); });
    await page.waitForTimeout(3200);
    await page.screenshot({ path: shot(name) });
    const bad = await page.evaluate(() => {
      const ids = ["stick-base", "stick2-base", "btn-jump", "btn-jump2", "btn-car", "sticker-bar", "hud-top", "btn-mute", "btn-photo", "btn-read", "btn-book"];
      const box = ids.map((id) => [id, document.getElementById(id)?.getBoundingClientRect()]).filter(([, r]) => r && r.width > 0);
      const out = [];
      for (let i = 0; i < box.length; i++) {
        const [a, r] = box[i];
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${a} off screen`);
        for (let j = i + 1; j < box.length; j++) { const [b, q] = box[j]; if (r.left < q.right - 2 && q.left < r.right - 2 && r.top < q.bottom - 2 && q.top < r.bottom - 2) out.push(`${a} on ${b}`); }
      }
      return { out, n: box.length };
    });
    check(over && bad.n >= 9 && !bad.out.length, `${name} (${w}×${h}): the card fits, and no button is on top of another`, `${bad.n} controls${bad.out.length ? " · " + bad.out.join(", ") : ""}`);
    await ctx.close();
  }
}

try {
  const all = { a: partA, b: partB, c: partC };
  const pick = process.env.PART ? [process.env.PART] : ["a", "b", "c"];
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
