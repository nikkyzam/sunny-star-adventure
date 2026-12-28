/**
 * shots-story.mjs — "The Lighthouse Lamps", the story through the whole game (story.ts).
 * Plays chapter 1 on Adventure Island: the opening page, talking to Captain Coral, Shepherd Sam's
 * lambs, the lamp on Lookout Hill carried to Keeper Kai, the page when it's home, the lamp on the
 * Lighthouse and the pointer to the next place. Plays the city chapter (the Mayor, the kittens,
 * flowers to give, the lamp on Sunshine Tower). Walks every other chapter step by step, checking
 * that everyone it sends you to is there and every lamp sits somewhere you can reach. Then the
 * last lamp, and the Lighthouse shining at the end. No errors.
 * Pictures: 99-story-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-story-${name}.png`);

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

async function game(ctx, profile, level = 9) {
  await ctx.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=${level}&time=day&season=none&story=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  return page;
}


const STATE = (lamps, steps = {}, seen = []) => ({ lamps, steps, seen, finale: false });
const ALL = ["island", "city", "moon", "ark", "jonah", "david", "resort", "sky", "bethlehem"];

try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  let page = await game(ctx, { skin: 2, body: 0, clothes: 1, hair: 2 });
  const st = () => page.evaluate(() => { const d = window.__gameDebug(); return { ...d.story(), state: d.state, px: d.px, py: d.py, pz: d.pz, toasts: d.toasts, bank: d.bank }; });
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { const d = await st(); if (fn(d)) return d; if (Date.now() - t0 > ms) return d; await page.waitForTimeout(200); } };
  const closeCard = async () => { await page.waitForTimeout(800); await page.click("#story-ok"); await waitFor((d) => d.state === "playing" && !d.open, 4000); };
  const warp = (x, z, y) => page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [x, z, y]);
  const talkTo = async (t) => { await warp(t[0] + 1.1, t[2] + 0.6, t[1] + 0.3); await page.waitForTimeout(450); await page.keyboard.press("KeyF"); await page.waitForTimeout(500); };
  const lookAt = (eye, at) => page.evaluate(([eye, at]) => {
    window.__filmCam = (c) => { c.fov = 50; c.position.set(eye[0], eye[1], eye[2]); c.lookAt(at[0], at[1], at[2]); };
    document.querySelectorAll("#toast, #shine-pop, #dialog").forEach((t) => (t.style.visibility = "hidden"));
  }, [eye, at]);
  const freeCam = () => page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll("#toast, #shine-pop, #dialog").forEach((t) => (t.style.visibility = "")); });

  // ── the night of the big storm: a brand-new story begins with the storm itself ──
  const storm = () => page.evaluate(() => window.__gameDebug().storm());
  let sm = await storm();
  check(sm.active && sm.bg === "2e384b", "a brand-new story begins with a dark and stormy night on the island", JSON.stringify(sm));
  const film = await page.evaluate(() => ({ cinema: document.body.classList.contains("cinema"), jump: getComputedStyle(document.getElementById("btn-jump")).visibility, top: getComputedStyle(document.getElementById("hud-top")).visibility }));
  check(film.cinema && film.jump === "hidden" && film.top === "hidden", "it plays like a little film: black bars, no buttons", JSON.stringify(film));
  await page.screenshot({ path: shot("storm-1") });
  for (let i = 0; i < 40 && sm.t < 4.4; i++) { await page.waitForTimeout(150); sm = await storm(); }
  check(sm.spread > 10, "then a great gust blows the nine lamps off the Lighthouse, far away", `${sm.spread.toFixed(1)} m from the lantern`);
  await page.screenshot({ path: shot("storm-2") });
  const mid = await st();
  check(!mid.open && mid.toasts.some((t) => /WHOOSH/.test(t)), "WHOOSH! (and the story's page waits until the storm is over)", mid.toasts.slice(-2).join(" | "));

  // ── chapter 1: the opening page ──
  let d = await waitFor((x) => x.open, 12000);
  check(d.open && d.card === "The Night of the Big Storm", "a new game opens with the story's first page", `${d.card}`);
  sm = await storm();
  const after = await page.evaluate(() => document.body.classList.contains("cinema"));
  check(!sm.active && sm.bg !== "2e384b" && !after, "once the storm has passed, the sky comes back and the buttons too", JSON.stringify(sm));
  const page1 = await page.evaluate(() => ({ lines: document.getElementById("story-lines").textContent, lamps: document.querySelectorAll("#story-lamps .lamp").length, lit: document.querySelectorAll("#story-lamps .lamp.lit").length, go: document.getElementById("story-ok").textContent, verse: document.getElementById("story-verse").textContent }));
  check(/blew the nine lamps/.test(page1.lines) && page1.lamps === 9 && page1.lit === 0 && /help/.test(page1.go) && /Matthew 5:14/.test(page1.verse), "it tells of the storm, shows nine dark lamps and a verse", JSON.stringify(page1).slice(0, 160));
  await page.screenshot({ path: shot("prologue") });
  await closeCard();
  d = await st();
  check(d.state === "playing" && /Captain Coral/.test(d.pill ?? "") && d.kind === "talk", "then the line at the top says who to talk to", d.pill);
  check(d.target !== null, "and the marker points at Captain Coral", JSON.stringify(d.target));
  await page.screenshot({ path: shot("pill") });

  // the arrow: turn away from the target and it appears at the edge of the screen
  await warp(d.target[0] + 30, d.target[2] - 40, 0.3);
  await page.waitForTimeout(600);
  const arrowOn = (await st()).arrow;
  await page.screenshot({ path: shot("arrow") });
  check(arrowOn, "with the target off screen, an arrow at the edge points the way");

  // talk to Captain Coral: she tells of the lamp in the hills
  await talkTo(d.target);
  d = await st();
  const said = await page.evaluate(() => document.getElementById("dialog-text").textContent);
  check(d.kind === "quest" && /Shepherd Sam/.test(said), "Captain Coral sends you to Shepherd Sam", `${d.kind} · ${said.slice(0, 70)}`);

  // the lambs come home (as if found): the story moves on to the lamp
  await page.evaluate(() => localStorage.setItem("game.quest.lambs", JSON.stringify(["Snowy", "Pebble", "Clover"])));
  d = await waitFor((x) => x.kind === "lamp", 3000);
  check(d.kind === "lamp" && d.lamp && d.lamp[1] > 1.5, "with the lambs home, the lamp waits on top of Lookout Hill", JSON.stringify(d.lamp));
  const L = d.lamp;
  await warp(L[0] + 3.2, L[2] + 2.4, L[1] + 0.5);
  await page.waitForTimeout(500);
  await lookAt([L[0] + 4.5, L[1] + 2.6, L[2] + 4.5], [L[0], L[1] + 0.6, L[2]]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("lamp-hill") });
  await freeCam();
  await warp(L[0], L[2], L[1] + 0.3);
  d = await waitFor((x) => x.kind !== "lamp", 3000);
  check(d.kind === "talk" && d.carrying && /Keeper Kai/.test(d.pill ?? ""), "picking it up: the kid carries it overhead, off to Keeper Kai", `${d.kind} ${d.carrying} ${d.pill}`);
  check(/hop in the sailboat/.test(d.pill ?? "") && d.target && Math.hypot(d.target[0] - 9.4, d.target[2] - 21) < 6, "the Lighthouse is over the water, so it points to the sailboat first", `${JSON.stringify(d.target)}`);
  await page.waitForTimeout(1200);
  const dc = await st();
  check(dc.py < L[1] + 1 && Math.hypot(dc.px - L[0], dc.pz - L[2]) < 1.5, "picking up the lamp doesn't grab the hill's party balloon and float away", `${dc.px.toFixed(1)}, ${dc.py.toFixed(1)}, ${dc.pz.toFixed(1)}`);
  await lookAt([dc.px + 3.2, dc.py + 3.4, dc.pz + 3.2], [dc.px, dc.py + 1.8, dc.pz]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("carry") });
  await freeCam();

  // Keeper Kai at the Lighthouse: the lamp goes home (once there, the marker is on him, not the boat)
  const kai = await page.evaluate(() => window.__gameDebug().eyes.villagers.find((v) => v.name === "Keeper Kai"));
  await warp(kai.x + 1.1, kai.z + 0.6, 0.5);
  await page.waitForTimeout(500);
  d = await st();
  check(d.target && Math.hypot(d.target[0] - kai.x, d.target[2] - kai.z) < 1 && !/sailboat/.test(d.pill ?? ""), "at the Lighthouse, the marker is on Keeper Kai", JSON.stringify(d.target));
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(500);
  d = await st();
  check(d.lit === 1 && d.chapter === null, "giving it to Keeper Kai brings the first lamp home", `lit ${d.lit}`);
  d = await waitFor((x) => x.open, 6000);
  // Space straight away (a jump still held from play) doesn't skip the page before it can be read
  await page.keyboard.press("Space");
  const still = (await st()).open;
  check(still, "a quick Space doesn't skip a page the moment it opens");
  check(d.card === "The Lamp of Helping is home!", "a page says the lamp is home", d.card);
  await page.screenshot({ path: shot("home") });
  await closeCard();
  d = await st();
  check(/Next lamp: 🏙️ Sunshine City/.test(d.pill ?? "") && d.house === 1 && d.target !== null, "then it points to the next place (and the travel gate), with one lamp on the Lighthouse", `${d.pill} · house ${d.house}`);
  await lookAt([14, 13.5, -70], [6, 9.6, -78]);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("lighthouse-1") });
  await freeCam();
  check((await st()).bank >= 25, "the lamp comes with coins");

  // the travel gate marks the places: 🪔 where the lamp is home, ✨ where the next one is
  await warp(-2.8, 16.4, 0.3);
  await page.waitForTimeout(900);
  const rows = await page.evaluate(() => document.getElementById("ov-travel")?.style.display === "flex" ? document.getElementById("ov-travel").innerText : "");
  check(/Adventure Island[^\n]*🪔/.test(rows) && /Sunshine City[^\n]*next lamp/.test(rows), "the travel gate shows which lamps are home and where the next one is", rows.replace(/\n+/g, " | ").slice(0, 200));
  if (rows) { await page.evaluate(() => document.getElementById("shine-pop").classList.remove("show")); await page.screenshot({ path: shot("travel") }); await page.click("[data-action=travel-close]"); await page.waitForTimeout(400); }

  // ── chapter 2: Sunshine City, for a kid who starts there (no story yet) ──
  await page.evaluate(() => localStorage.removeItem("game.story"));
  await page.close();
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=11&time=day&season=none&story=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  d = await waitFor((x) => x.open, 8000);
  const kicker = await page.evaluate(() => document.getElementById("story-kicker").textContent);
  check(d.card === "The Night of the Big Storm" && /how it all began/.test(kicker), "starting somewhere else, the story's beginning comes first", `${d.card} · ${kicker}`);
  await closeCard();
  d = await waitFor((x) => x.open, 4000);
  check(d.card === "The Lamp in the City", "then the city's own chapter", d.card);
  await page.screenshot({ path: shot("city-intro") });
  await closeCard();
  // tapping the line at the top tells the chapter again, with what to do now
  await page.click("#hud-story");
  d = await waitFor((x) => x.open, 3000);
  const recap = await page.evaluate(() => document.getElementById("story-lines").textContent);
  check(d.open && /Now: Talk to Mayor Marigold/.test(recap), "tapping the story line shows the chapter again and what to do now", recap.slice(-60));
  await closeCard();
  d = await st();
  await talkTo(d.target);
  d = await st();
  check(d.kind === "quest" && /Granny Whiskers/.test(d.pill ?? ""), "the Mayor sends you to Granny Whiskers", d.pill);
  await page.evaluate(() => localStorage.setItem("game.quest.kittens", JSON.stringify(["Mittens", "Patches", "Tiger"])));
  d = await waitFor((x) => x.kind === "flowers", 3000);
  check(d.kind === "flowers" && d.target, "kittens home: now buy flowers to cheer someone up (the marker is at the flower shop)", JSON.stringify(d.target));
  await page.evaluate(() => window.__gameDebug().reward(10));
  await warp(d.target[0], d.target[2], d.target[1] + 0.3);
  await page.waitForTimeout(500);
  await page.keyboard.press("KeyE");
  d = await waitFor((x) => /give the flowers/.test(x.pill ?? ""), 2500);
  check(/give the flowers/.test(d.pill ?? ""), "holding flowers, the line says to give them to someone", d.pill);
  const someone = await page.evaluate(() => window.__gameDebug().eyes.villagers.find((v) => v.name === "Officer Ollie"));
  await talkTo([someone.x, 0, someone.z]);
  d = await waitFor((x) => x.kind === "lamp", 3000);
  check(d.kind === "lamp" && d.lamp && d.lamp[1] > 30, "giving them away sends you up Sunshine Tower for the lamp", JSON.stringify(d.lamp));
  const T = d.lamp;
  await warp(T[0] + 2.5, T[2] + 2.5, T[1] + 0.5);
  await page.waitForTimeout(500);
  await lookAt([T[0] + 5, T[1] + 3.2, T[2] + 5], [T[0], T[1] + 0.5, T[2]]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("lamp-tower") });
  await freeCam();
  await warp(T[0], T[2], T[1] + 0.3);
  d = await waitFor((x) => x.lit === 1, 3000);
  check(d.lit === 1 && d.lamps[0] === "city", "the tower lamp flies home", `lit ${d.lit}`);
  await page.waitForTimeout(900);
  await page.screenshot({ path: shot("fly-home") });
  d = await waitFor((x) => x.open, 6000);
  check(d.card === "The Lamp of Kindness is home!", "and its page shows", d.card);
  await closeCard();

  // ── every other chapter, step by step: is everyone there, and can each lamp be reached? ──
  const LEVEL = { moon: 10, ark: 12, jonah: 13, david: 14, resort: 15, sky: 2, bethlehem: 16 };
  for (const id of ["moon", "ark", "jonah", "david", "resort", "sky", "bethlehem"]) {
    const lamps = ALL.filter((k) => k !== id && k !== "bethlehem" && k !== "sky").slice(0, 2);
    await page.evaluate(([s]) => localStorage.setItem("game.story", JSON.stringify(s)), [STATE(lamps, { [id]: 0 }, [id])]);
    await page.goto(`http://127.0.0.1:${port}/?level=${LEVEL[id]}&time=day&season=none&story=1`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const seen = [];
    for (let k = 0; k < 6; k++) {
      d = await st();
      if (d.chapter !== id) break;
      seen.push(`${d.kind}${d.target ? "✓" : "✗"}`);
      check(d.target !== null || d.kind === "lamp", `${id} step ${d.step + 1} (${d.kind}): "${d.text}" has somewhere to go`, JSON.stringify(d.target));
      if (d.kind === "lamp") {
        const P = d.lamp;
        const g = await page.evaluate(([x, z, y]) => window.__gameDebug().groundAt(x, z) , P);
        check(P && P[1] > -0.2, `${id}: the lamp sits on something`, JSON.stringify(P));
        await warp(P[0] + 2.2, P[2] + 2.2, P[1] + 0.4);
        await page.waitForTimeout(500);
        await lookAt([P[0] + 4.2, P[1] + 2.4, P[2] + 4.2], [P[0], P[1] + 0.4, P[2]]);
        await page.waitForTimeout(400);
        await page.screenshot({ path: shot(`lamp-${id}`) });
        await freeCam();
        await warp(P[0], P[2], P[1] + 0.3);
        await page.waitForTimeout(500);
        d = await st();
        check(d.chapter !== id || d.kind !== "lamp", `${id}: walking onto the lamp picks it up`, `${d.chapter} ${d.kind}`);
        continue;
      }
      await page.evaluate(() => window.__gameDebug().storyStep());
      await page.waitForTimeout(250);
    }
    d = await st();
    check(d.lamps.includes(id), `${id}: the chapter finishes and its lamp goes home`, seen.join(" "));
  }

  // ── the last lamp, and the Lighthouse at the end ──
  await page.evaluate(([s]) => localStorage.setItem("game.story", JSON.stringify(s)), [STATE(ALL.filter((k) => k !== "bethlehem"), { bethlehem: 2 }, ALL)]);
  await page.goto(`http://127.0.0.1:${port}/?level=16&time=day&season=none&story=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  d = await st();
  check(d.kind === "talk" && /baby Jesus/.test(d.pill ?? ""), "Bethlehem's last step: visit baby Jesus", d.pill);
  await talkTo(d.target);
  d = await waitFor((x) => x.lit === 9, 3000);
  check(d.lit === 9, "Mary's lamp is the ninth", `lit ${d.lit}`);
  d = await waitFor((x) => x.open, 6000);
  check(d.card === "The Lamp of the Star is home!", "its page shows", d.card);
  await closeCard();
  d = await waitFor((x) => x.open, 4000);
  check(d.card === "Every lamp is home!", "then: every lamp is home!", d.card);
  await closeCard();
  d = await st();
  check(/Go back to Adventure Island/.test(d.pill ?? ""), "and the line says to go back and see the Lighthouse", d.pill);

  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none&story=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  d = await st();
  check(d.finaleHere && d.house === 9 && /Lighthouse/.test(d.pill ?? ""), "home again: all nine lamps on the Lighthouse, and Keeper Kai is waiting", `${d.pill} · ${d.house}`);
  await talkTo(d.target);
  d = await st();
  check(d.finale, "Keeper Kai: the end of the story");
  // seen the way a kid sees it, from the shore (the glow faces the player's own camera, so walk back first)
  await warp(-2, -46, 3);
  await lookAt([-14, 7, -48], [6, 11, -78]);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: shot("lighthouse-9") });
  await freeCam();
  d = await waitFor((x) => x.open, 7000);
  check(d.card === "The Lighthouse Shines!", "the last page: the Lighthouse shines", d.card);
  await page.screenshot({ path: shot("finale") });
  await closeCard();
  d = await st();
  check(d.pill === null, "and after the end, the line at the top steps aside", d.pill);

  // ── a plain link (what players open): the story is on, and it starts at the beginning ──
  {
    const ctx9 = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    await ctx9.addInitScript(() => { localStorage.setItem("game.profile", JSON.stringify({ skin: 1, body: 1, clothes: 2, hair: 1 })); });
    const p9 = await ctx9.newPage();
    p9.on("pageerror", (e) => errors.push(String(e.stack || e)));
    await p9.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    await p9.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    const tl = await p9.evaluate(() => document.getElementById("title-story")?.textContent ?? "");
    check(/Lighthouse Lamps: 0 of 9/.test(tl), "the title screen shows how many lamps are home", tl);
    await p9.click("[data-action=play]");
    // (the storm plays first; a tap on the scene skips it)
    const stormed = await p9.waitForFunction(() => window.__gameDebug().storm().active, null, { timeout: 15000 }).then(() => true).catch(() => false);
    await p9.waitForTimeout(700);
    await p9.mouse.click(500, 330);
    const skipped = await p9.waitForFunction(() => !window.__gameDebug().storm().active, null, { timeout: 2500 }).then(() => true).catch(() => false);
    check(stormed && skipped, "a new player's first time begins with the storm, and a tap skips it", `${stormed} ${skipped}`);
    const c9 = await p9.waitForFunction(() => window.__gameDebug().story().open && window.__gameDebug().story().card, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
    check(c9 === "The Night of the Big Storm", "a plain link starts with the first page of the story", c9);
    // the hidden Shine pop-up never catches a tap meant for a button
    const ghost = await p9.evaluate(() => { const b = document.getElementById("story-ok").getBoundingClientRect(); const pop = document.getElementById("shine-pop").getBoundingClientRect(); const x = document.elementFromPoint(pop.left + pop.width / 2, pop.top + pop.height / 2); return x?.id === "shine-pop"; });
    check(!ghost, "the hidden Shine pop-up can't be tapped", String(ghost));
    await ctx9.close();
  }
  // ?story=0 turns it off, even on a plain link
  {
    const ctx8 = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    const p8 = await ctx8.newPage();
    p8.on("pageerror", (e) => errors.push(String(e.stack || e)));
    await p8.goto(`http://127.0.0.1:${port}/?story=0`, { waitUntil: "load" });
    await p8.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await p8.click("[data-action=play]");
    await p8.waitForTimeout(2500);
    const s8 = await p8.evaluate(() => ({ open: window.__gameDebug().story().open, state: window.__gameDebug().state }));
    check(!s8.open && s8.state === "playing", "story=0 leaves the story off", JSON.stringify(s8));
    await ctx8.close();
  }

  check(errors.length === 0, "zero page errors", errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-STORY: ${fails} FAILED` : "SHOTS-STORY OK");
process.exit(fails ? 1 : 0);
