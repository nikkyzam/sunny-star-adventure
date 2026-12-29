/**
 * shots-sports.mjs — Sports Day on the Sports Field: the Dash, the Long Jump and the Star Scramble against
 * three young athletes, then the mats and the medals; the Hurdles, and Stop and Go; and a round played with real
 * keys. Three parts, each on a page of its own, side by side (PART=a, b or c runs just one). Pictures: 99-sports-*.png. DIST=dist-x for another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-sports-${name}.png`);

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, coins: d.bank ?? d.coins, toasts: d.toasts.map((t) => t.replace(/\u00a0/g, " ")), state: d.state }; });
  // (a number: a long jump that has just landed; "dash,jump,stars": start with those games)
  const sp = (arg) => page.evaluate((l) => window.__gameDebug().sports(l), arg);
  const warp = (x, z) => page.evaluate(([a, b]) => window.__gameDebug().warp(a, b, 3), [x, z]);
  const until = async (fn, ms = 20000) => { const t0 = Date.now(); for (;;) { const s = await sp(); if (fn(s)) return s; if (Date.now() - t0 > ms) return s; await page.waitForTimeout(80); } };
  const big = () => page.evaluate(() => { const b = document.getElementById("seek-count"); return b?.classList.contains("show") ? `${document.getElementById("seek-big").textContent}|${document.getElementById("seek-small").textContent}` : ""; });
  const film = (from, at, fov = 50) => page.evaluate(([f, a, v]) => { window.__filmCam = (c) => { c.fov = v; c.updateProjectionMatrix?.(); c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at, fov]);
  const free = () => page.evaluate(() => { window.__filmCam = undefined; });

  return { page, dbg, sp, warp, until, big, film, free };
}
/** Straight to the Sports Field from the title screen. */
async function atField() {
  const g = await open();
  await g.page.goto(url, { waitUntil: "load" });
  await g.page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await g.page.click("[data-action=sports]");
  await g.page.click("[data-two=one]");
  await g.page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 }); // (the list of games opens by itself)
  await g.page.click("[data-action=games-close]");
  await g.page.waitForTimeout(1500);
  return g;
}
/** a: the way in, the Dash, the Long Jump, the Star Scramble, the podium. */
async function partA() {
  const { page, dbg, sp, warp, until, big, film, free } = await open();
  // ── the title screen's tile goes straight to the field ──
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  check(await page.isVisible("[data-action=sports]"), "the title screen has a Sports Day tile");
  await page.click("[data-action=sports]");
  check(await page.isVisible("#ov-two") && await page.isVisible("[data-two=one]") && await page.isVisible("[data-two=friend]"), "it asks who is playing: just me, or me and a friend");
  await page.click("[data-two=one]");
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 }); // (the list of games opens by itself)
  await page.click("[data-action=games-close]");
  await page.waitForTimeout(2500);
  let s = await sp();
  let d = await dbg();
  check(!!s && s.state === "idle" && Math.hypot(d.px - s.sign[0], d.pz - s.sign[2]) < 4 && s.rivals.length === 3, "it starts at the Sports Field's sign, with three athletes waiting", s ? s.rivals.map((r) => r.name).join(", ") : "no field");
  const [fx, fz] = s.center;
  await film([fx + 24, 12, fz + 16], [fx - 2, 0, fz], 55);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("field") });
  await free();

  // ── start: E at the sign ──
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(700);
  const prompt = await page.evaluate(() => window.__gameDebug().use);
  await page.keyboard.press("KeyE");
  await page.click("[data-action=games-mix]"); // (the list of games: three surprises)
  s = await until((x) => x.state !== "idle", 5000);
  d = await dbg();
  const races = ["dash", "hurdles", "statues", "sack", "egg"];
  check(/Party games/.test(String(prompt)) && s.plan.length === 3 && new Set(s.plan).size === 3 && races.includes(s.plan[0]) && /^(ready|partyIntro)$/.test(s.state) && d.toasts.some((t) => /Today's games: .*Hebrews 12:1/.test(t)), "E at the sign starts it: three different games, a race on the track first", `${prompt} · ${s.plan.join(", ")}`);
  // (for the test, the same three every time: stop that one and start the Dash, the Long Jump and the Star Scramble)
  await warp(0, 12);
  await until((x) => x.state === "idle", 5000);
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(500);
  await sp("dash,jump,stars");
  s = await until((x) => x.state === "ready", 5000);
  d = await dbg();
  check(s.game === "dash" && Math.abs(d.px - (s.startX + 0.6)) < 0.5 && Math.abs(d.pz - s.laneZ[1]) < 0.5, "everyone lines up for the Dash: the child in lane 2", `at ${d.px.toFixed(1)}, ${d.pz.toFixed(1)}`);
  // a false start is held on the line
  await page.keyboard.down("KeyW"); await page.keyboard.down("KeyA");
  await page.waitForTimeout(900);
  await page.keyboard.up("KeyW"); await page.keyboard.up("KeyA");
  d = await dbg();
  const b1 = await big();
  check(d.px >= s.startX + 0.5 && /On your marks|Get ready/.test(b1), "3, 2, 1: nobody crosses the line before GO", `${b1} · x ${d.px.toFixed(2)} (line ${s.startX})`);
  await film([s.startX + 7, 3.2, s.laneZ[1] + 5], [s.startX - 6, 1, s.laneZ[1]], 50);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("dash-start") });
  s = await until((x) => x.state === "dash", 8000);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("dash-running") });
  await free();
  // the child sprints home first
  await warp(s.finishX - 0.6, s.laneZ[1]);
  s = await until((x) => x.state === "between", 12000);
  d = await dbg();
  check(s.places[0] === 1 && s.points[0] === 4 && d.toasts.some((t) => /🥇 Dash: you won!/.test(t)), "first over the line wins the Dash: gold and 4 points", d.toasts.filter((t) => /Dash/.test(t)).pop());

  // ── the Long Jump ──
  s = await until((x) => x.state === "jump", 12000);
  d = await dbg();
  check(s.tries === 1 && Math.abs(d.pz - s.runZ) < 0.6 && d.px > s.boardX + 5, "the Long Jump: the child is at the top of the runway", `x ${d.px.toFixed(1)}, board at ${s.boardX}`);
  await film([s.boardX + 2, 3, s.runZ + 8], [s.boardX - 3, 0.6, s.runZ], 55);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("jump") });
  await free();
  await sp(3.1); await page.waitForTimeout(300);
  await sp(0); await page.waitForTimeout(300);
  s = await sp();
  check(s.tries === 3 && s.best === 3.1, "three tries, and the longest counts (a try with no jump is no harm)", `best ${s.best} m after 2 tries`);
  await sp(4.2);
  s = await until((x) => x.state === "jumpRivals", 4000);
  await page.waitForTimeout(1300);
  await film([s.boardX + 1, 2.6, s.runZ + 7], [s.boardX - 3, 1, s.runZ], 55);
  await page.waitForTimeout(250);
  await page.screenshot({ path: shot("jump-rival") });
  await free();
  s = await until((x) => x.state === "between", 25000);
  d = await dbg();
  const near = s.rivalJumps.every((j) => j > 1.4 && j < 4.2 * 1.07 + 0.11);
  check(s.best === 4.2 && s.places.length === 2 && near && d.toasts.some((t) => /Long Jump: .*4\.2 m/.test(t)), "then the athletes jump, each close to the child's best, and the places are told", `yours 4.2 · theirs ${s.rivalJumps.join(", ")} → ${s.places[1]}${["st", "nd", "rd", "th"][s.places[1] - 1]}`);

  // ── the Star Scramble ──
  s = await until((x) => x.state === "stars", 20000);
  let mine = 0;
  for (let i = 0; i < 60; i++) {
    s = await sp();
    if (s.state !== "stars") break;
    if (i === 6) { await film([fx + 16, 11, fz + 14], [fx, 0, fz], 55); await page.waitForTimeout(250); await page.screenshot({ path: shot("stars") }); await free(); }
    const star = s.stars[0];
    if (star) { await warp(star[0], star[1]); mine = s.got[0]; }
    await page.waitForTimeout(350);
  }
  s = await until((x) => x.state === "between" || x.state === "podium", 45000);
  const total = s.got.reduce((a, b) => a + b, 0);
  check(s.got[0] >= 5 && total === 14 && s.places.length === 3, "the Star Scramble: 14 stars pop up, and whoever gathers most wins", `you ${s.got[0]}, the athletes ${s.got.slice(1).join(", ")}`);

  // ── the mats and the medals ──
  const coins0 = (await dbg()).coins;
  s = await until((x) => x.state === "podium", 12000);
  await page.waitForTimeout(900);
  d = await dbg();
  const sum = s.points.reduce((a, b) => a + b, 0);
  const myPlace = [...s.points].map((p, i) => [p, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).findIndex((x) => x[1] === 0);
  check(sum === 30 && Math.hypot(d.px - s.mats[myPlace][0], d.pz - s.mats[myPlace][1]) < 0.8, "at the end everyone stands on their mat (30 points shared out over three games)", `points ${s.points.join(", ")} → mat ${myPlace + 1}`);
  await film([s.mats[0][0] + 0.8, 2.6, s.mats[0][1] - 7.5], [s.mats[0][0] + 1, 1.3, s.mats[0][1]], 50);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("podium") });
  await free();
  await page.waitForFunction(() => window.__gameDebug().toasts.some((t) => /Sports Day: .*1 Corinthians 9:24/.test(t)), null, { timeout: 10000 }).catch(() => {});
  d = await dbg();
  const prize = [20, 15, 12, 10][myPlace];
  check(d.toasts.some((t) => /Sports Day: .*1 Corinthians 9:24/.test(t)) && d.coins - coins0 === prize, "a ribbon and coins for everyone, with a verse", `+${d.coins - coins0} coins for ${["1st", "2nd", "3rd", "4th"][myPlace]}`);
  const saved = await page.evaluate(() => ({ days: localStorage.getItem("game.sportsDays"), gold: localStorage.getItem("game.sportsGold") }));
  check(saved.days === "1" && Number(saved.gold) >= 1, "the Shine book keeps count of sports days and gold medals", JSON.stringify(saved));
  // (a new Shine Level waits its turn: no card over the winners)
  const card = () => page.evaluate(() => document.getElementById("shine-pop")?.classList.contains("show") ?? false);
  const early = await card();
  // back to waiting; it can be played again (the big prize is once a day)
  s = await until((x) => x.state === "idle", 15000);
  await page.waitForTimeout(600);
  check(!early && await card(), "the new Shine Level is celebrated after the winners' mats, not on top of them");
  check(s.state === "idle", "afterwards it can be played again straight away");

}
/** b: the Hurdles, and Stop and Go. */
async function partB() {
  const { page, dbg, sp, warp, until, big, film, free } = await atField();
  let s = await sp(), d;
  // ── the other two games: the Hurdles, and Stop and Go ──
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(500);
  await sp("hurdles,statues,stars");
  s = await until((x) => x.state === "dash", 12000);
  check(s.game === "hurdles" && s.hurdles.length === 4, "the Hurdles: four hurdles in every lane", s.hurdles.join(", "));
  await film([s.startX + 6, 3, s.laneZ[1] + 6], [s.startX - 8, 0.8, s.laneZ[1]], 50);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("hurdles") });
  await free();
  // running through one without jumping knocks it: back a step to hop it
  await warp(s.hurdles[0] + 0.6, s.laneZ[1]);
  await page.waitForTimeout(250);
  await warp(s.hurdles[0] - 0.5, s.laneZ[1]);
  await page.waitForTimeout(350);
  s = await sp(); d = await dbg();
  check(s.knocks[0] === 1 && d.px > s.hurdles[0] + 0.5 && d.toasts.some((t) => /Hop over the hurdle/.test(t)), "run through a hurdle without jumping and it's knocked: back a step, with a hint", `x ${d.px.toFixed(1)} (hurdle at ${s.hurdles[0]})`);
  // (knocked twice it stays down, so nobody is stuck)
  await warp(s.hurdles[0] - 0.5, s.laneZ[1]);
  await page.waitForTimeout(350);
  s = await sp(); d = await dbg();
  check(s.knocks[0] === 2 && d.px < s.hurdles[0], "knocked twice, it stays down and the child runs on", `x ${d.px.toFixed(1)}`);
  for (let h = 1; h < 4; h++) for (let k = 0; k < 2; k++) { await warp(s.hurdles[h] - 0.5, s.laneZ[1]); await page.waitForTimeout(260); }
  await warp(s.finishX - 0.6, s.laneZ[1]);
  s = await until((x) => x.state === "between", 30000);
  d = await dbg();
  check(s.places.length === 1 && d.toasts.some((t) => /Hurdles: /.test(t)), "the Hurdles finish and the place is told", d.toasts.filter((t) => /Hurdles: /.test(t)).pop());

  // Stop and Go
  s = await until((x) => x.state === "dash" && x.game === "statues", 15000);
  // (a STOP lasts about two seconds: on a busy computer the test can miss one, so it has three goes)
  let sig = "", x0 = 0;
  for (let go = 0; go < 3; go++) {
    await until((x) => x.signal === "go" || x.state !== "dash", 8000);
    s = await until((x) => x.signal === "stop" || x.state !== "dash", 12000);
    x0 = (await dbg()).px;
    await page.keyboard.down("KeyW");
    sig ||= await big();
    if (go === 0) await page.screenshot({ path: shot("stop-and-go") });
    await page.waitForTimeout(900);
    await page.keyboard.up("KeyW");
    d = await dbg();
    if (d.toasts.some((t) => /Oops, you moved/.test(t))) break;
  }
  check(/STOP/.test(sig) && d.toasts.some((t) => /Oops, you moved/.test(t)), "Stop and Go: moving on STOP sends the child a few steps back, kindly", `${sig} · x ${x0.toFixed(1)} → ${d.px.toFixed(1)}`);
  s = await until((x) => x.signal === "go" || x.state !== "dash", 8000);
  await warp(s.finishX - 0.6, s.laneZ[1]);
  s = await until((x) => x.state === "between", 40000);
  d = await dbg();
  check(s.places.length === 2 && d.toasts.some((t) => /Stop and Go: /.test(t)), "Stop and Go finishes and the place is told", d.toasts.filter((t) => /Stop and Go: /.test(t)).pop());
  // (leave before the last game)
  await warp(0, 12);
  await until((x) => x.state === "idle", 5000);

}
/** c: played for real, with keys; and wandering off. */
async function partC() {
  const { page, dbg, sp, warp, until, big, film, free } = await atField();
  let s = await sp(), d;
  // ── played for real, with the keys a child uses (no jumping about by the test) ──
  await page.waitForTimeout(500);
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(500);
  await sp("dash,hurdles,jump");
  await until((x) => x.state === "dash", 12000);
  await page.keyboard.down("KeyW");
  s = await until((x) => x.state === "between", 20000);
  await page.keyboard.up("KeyW");
  d = await dbg();
  const dashSaid = d.toasts.filter((t) => /Dash: /.test(t)).pop() ?? "";
  const secs = Number(/Your time: ([\d.]+)/.exec(dashSaid)?.[1] ?? 99);
  check(secs > 3 && secs < 5.5 && Math.abs(d.pz - s.laneZ[1]) < 1.2, "holding forward runs straight down the lane to the finish", dashSaid);
  await until((x) => x.state === "dash" && x.game === "hurdles", 15000);
  await page.keyboard.down("KeyW");
  for (const hx of s.hurdles) {
    for (let i = 0; i < 100; i++) { if ((await dbg()).px < hx + 1.7) break; await page.waitForTimeout(15); }
    await page.keyboard.press("Space");
  }
  s = await until((x) => x.state === "between", 25000);
  await page.keyboard.up("KeyW");
  const clean = s.knocks.filter((k) => k === 0).length;
  check(clean >= 3, "pressing JUMP just before a hurdle clears it", `${clean} of 4 cleared · ${(await dbg()).toasts.filter((t) => /Hurdles: /.test(t)).pop()}`);
  s = await until((x) => x.state === "jump", 15000);
  await page.keyboard.down("KeyW");
  for (let i = 0; i < 300; i++) { if ((await dbg()).px < s.boardX + 0.8) break; await page.waitForTimeout(15); }
  await page.keyboard.press("Space");
  s = await until((x) => x.tries === 2, 8000);
  await page.keyboard.up("KeyW");
  check(s.best > 1.5 && s.best < 11, "a real run-up and JUMP lands in the sand and is measured", `${s.best} m`);
  await warp(0, 12);
  await until((x) => x.state === "idle", 5000);

  // ── wandering off pauses it kindly ──
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(600);
  await page.keyboard.press("KeyE");
  await page.click("[data-action=games-mix]"); // (the list of games: three surprises)
  await until((x) => x.state === "ready", 5000);
  await warp(0, 12);
  s = await until((x) => x.state === "idle", 5000);
  d = await dbg();
  check(s.state === "idle" && d.toasts.some((t) => /Sports Day is paused/.test(t)) && (await big()) === "", "walking away from the field stops it, with no fuss");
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
