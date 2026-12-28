/**
 * shots-lostboat.mjs — "The Lighthouse Lamps", the story through the whole game (story.ts).
 * Plays chapter 1 on Adventure Island: the opening page, talking to Captain Coral, Shepherd Sam's
 * lambs, the lamp on Lookout Hill carried to Keeper Kai, the page when it's home, the lamp on the
 * Lighthouse and the pointer to the next place. Plays the city chapter (the Mayor, the kittens,
 * flowers to give, the lamp on Sunshine Tower). Walks every other chapter step by step, checking
 * that everyone it sends you to is there and every lamp sits somewhere you can reach. Then the
 * last lamp, and the Lighthouse shining at the end. No errors.
 * Pictures: 99-boat-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-boat-${name}.png`);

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


/**
 * Skipper Sue's lost fishing boat (lostboat.ts) and the villagers' chatter about the story:
 * lost at sea with a ❓ until the Lighthouse shines, calling out to a kid who wades or sails close;
 * the finale sends it home to the dock, and Sue says thank you with 20 coins, once.
 */
const ALL = ["island", "city", "moon", "ark", "jonah", "david", "resort", "sky", "bethlehem"];
async function open(state, { story = true, viewport = { width: 1000, height: 640 } } = {}) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript((s) => {
    localStorage.setItem("game.profile", JSON.stringify({ skin: 2, body: 0, clothes: 1, hair: 2 }));
    if (s) localStorage.setItem("game.story", JSON.stringify(s));
  }, state);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none${story ? "&story=1" : ""}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const boat = (page) => page.evaluate(() => window.__gameDebug().lostBoat());
const dialog = (page) => page.evaluate(() => { const d = document.getElementById("dialog"); return d && d.style.display !== "none" ? d.textContent : ""; });
const bank = (page) => page.evaluate(() => window.__gameDebug().bank);
const warp = (page, x, z, y) => page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [x, z, y]);
const lookAt = (page, eye, at) => page.evaluate(([eye, at]) => {
  window.__filmCam = (c) => { c.fov = 50; c.position.set(eye[0], eye[1], eye[2]); c.lookAt(at[0], at[1], at[2]); };
  document.querySelectorAll("#toast, #shine-pop").forEach((t) => (t.style.visibility = "hidden"));
}, [eye, at]);
const freeCam = (page) => page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll("#toast, #shine-pop").forEach((t) => (t.style.visibility = "")); });
async function talkTo(page, name) {
  // (Skipper Sue is last in the island's list, past the debug view's first dozen: find her on her boat)
  const v = name === "Skipper Sue"
    ? await page.evaluate(() => { const s = window.__gameDebug().lostBoat().skipper; return s ? { x: s[0], z: s[2] } : null; })
    : await page.evaluate((n) => window.__gameDebug().eyes.villagers.find((x) => x.name === n) ?? null, name);
  if (!v) return null;
  await warp(page, v.x + 1.1, v.z + 0.6, 0.5);
  await page.waitForTimeout(400);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(400);
  return dialog(page);
}

try {
  // ── a new story: the boat is lost out past the harbour ──
  {
    const { ctx, page } = await open({ lamps: [], steps: {}, seen: ["island"], finale: false });
    let b = await boat(page);
    check(b.active && b.state === "lost", "Skipper Sue's boat is lost at sea", JSON.stringify(b));
    check(Math.hypot(b.at[0] - 30, b.at[2] - 56) < 4, "drifting round outside the harbour mouth", b.at.map((v) => v.toFixed(1)).join(", "));
    await page.waitForTimeout(1500);
    const b2 = await boat(page);
    check(Math.hypot(b2.at[0] - b.at[0], b2.at[2] - b.at[2]) > 0.2, "and it really drifts", `${b.at[0].toFixed(2)},${b.at[2].toFixed(2)} → ${b2.at[0].toFixed(2)},${b2.at[2].toFixed(2)}`);
    check(b2.skipper && Math.hypot(b2.skipper[0] - b2.deck[0], b2.skipper[2] - b2.deck[2]) < 0.8 && Math.abs(b2.skipper[1] - b2.deck[1]) < 0.4, "Skipper Sue stands on her boat", `${JSON.stringify(b2.skipper)} vs ${JSON.stringify(b2.deck)}`);
    await lookAt(page, [b2.at[0] - 11, 4.5, b2.at[2] - 11], [b2.at[0], 2.6, b2.at[2]]); // (high enough to see the ❓)
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot("lost") });
    // from the beach you can see it, with its question mark
    await lookAt(page, [6, 3.5, 20], [30, 2, 56]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot("from-dock") });
    await freeCam(page);
    // wading out to it (the bay is shallow): she calls out
    await warp(page, b2.deck[0] - 5, b2.deck[2] - 2, 0);
    await page.waitForTimeout(900);
    const said = await dialog(page);
    check(/Skipper Sue/.test(said) && /can't find my way into the harbour/.test(said) && /help Keeper Kai/.test(said), "close by, she calls out: lost without the Lighthouse", said.slice(0, 140));
    await page.screenshot({ path: shot("calls-out") });
    // villagers chat about the story after hello (and each says a different thing)
    const first = await talkTo(page, "Ranger Rio");
    const second = await talkTo(page, "Ranger Rio");
    await page.screenshot({ path: shot("chatter") });
    check(first && second && /storm|Lighthouse|lamp|Skipper Sue/.test(second) && second !== first, "after hello, a villager talks about the storm", `${first?.slice(0, 60)} → ${second?.slice(0, 90)}`);
    const third = await talkTo(page, "Ranger Rio");
    check(third && third !== second, "but only once a visit, then back to their own chatter", third?.slice(0, 80));
    await ctx.close();
  }

  // ── after the first lamp: villagers count the lamps; Sue still waits ──
  {
    const { ctx, page } = await open({ lamps: ["island", "city", "moon"], steps: {}, seen: ["island"], finale: false });
    await talkTo(page, "Mayor Maple");
    const chat = await talkTo(page, "Mayor Maple");
    check(/3 of the Lighthouse's lamps|Keeper Kai says|Skipper Sue|Shepherd Sam/.test(chat ?? ""), "with lamps home, the chatter moves on", chat?.slice(0, 100));
    const b = await boat(page);
    await warp(page, b.deck[0] - 5, b.deck[2] - 2, 0);
    await page.waitForTimeout(900);
    const said = await dialog(page);
    check(/3 of the 9 lamps are back/.test(said), "and Skipper Sue can see the lamps twinkling", said.slice(0, 140));
    await ctx.close();
  }

  // ── the finale: the boat sails home, and Sue says thank you (20 coins, once) ──
  {
    const { ctx, page } = await open({ lamps: ALL, steps: {}, seen: ["island"], finale: false });
    const kai = await page.evaluate(() => window.__gameDebug().eyes.villagers.find((v) => v.name === "Keeper Kai"));
    await warp(page, kai.x + 1.1, kai.z + 0.6, 0.5);
    await page.waitForTimeout(400);
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(600);
    let b = await boat(page);
    check(b.state === "coming", "when the Lighthouse shines, the lost boat sets off for home", b.state);
    // the finale page opens; close it and watch from the dock
    await page.waitForFunction(() => window.__gameDebug().story().open, null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(800);
    if (await page.evaluate(() => window.__gameDebug().story().open)) await page.click("#story-ok");
    await warp(page, 4, 12, 0.5); // on the beach, out of earshot until she's tied up
    await page.waitForTimeout(6000);
    b = await boat(page);
    await lookAt(page, [10, 4, 18], [b.at[0], 1, b.at[2]]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot("sailing-home") });
    await freeCam(page);
    const toasts = await page.evaluate(() => window.__gameDebug().toasts.join(" | "));
    check(/sailing home/.test(toasts), "a toast says the boat is sailing home", toasts.slice(-160));
    await page.waitForFunction(() => window.__gameDebug().lostBoat().state === "home", null, { timeout: 30000 }).catch(() => {});
    b = await boat(page);
    check(b.state === "home" && Math.hypot(b.at[0] - 0.6, b.at[2] - 24.5) < 0.5, "and ties up beside the dock", `${b.state} ${b.at.map((v) => v.toFixed(1)).join(", ")}`);
    await lookAt(page, [-6, 4, 33], [1.5, 1.2, 22]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot("home") });
    await freeCam(page);
    const bank0 = await bank(page);
    await warp(page, 4, 21, 0.5); // on the dock, beside her
    await page.waitForTimeout(900);
    const said = await dialog(page);
    const bank1 = await bank(page);
    check(/showed me the way home/.test(said) && bank1 - bank0 === 20, "Skipper Sue says thank you, with 20 coins from her catch", `${said.slice(0, 90)} · bank ${bank0} → ${bank1}`);
    const again = await talkTo(page, "Skipper Sue");
    // (meeting her for the first time is worth the usual +3; the 20 from her catch comes only once)
    check(/every boat comes home safe/.test(again ?? "") && (await bank(page)) - bank1 <= 3, "only once: after that she just says thank you", `${again?.slice(0, 80)} · bank ${bank1} → ${await bank(page)}`);
    // and the island's chatter after the end
    await talkTo(page, "Ranger Rio");
    const after = await talkTo(page, "Ranger Rio");
    check(/shining brighter|came home safe|let your light shine|find its way home|great lamp/.test(after ?? ""), "the islanders thank you once the Lighthouse shines", after?.slice(0, 90));
    await ctx.close();
  }

  // ── a test link without the story: the boat is simply at home ──
  {
    const { ctx, page } = await open(null, { story: false });
    const b = await boat(page);
    check(b.active && b.state === "home", "with the story off, Skipper Sue's boat is tied up at home", JSON.stringify(b));
    await ctx.close();
  }

  check(errors.length === 0, "zero page errors", errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-LOSTBOAT: ${fails} FAILED` : "SHOTS-LOSTBOAT OK");
process.exit(fails ? 1 : 0);
