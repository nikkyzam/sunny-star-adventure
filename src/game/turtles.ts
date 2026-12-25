/**
 * turtles.ts — sea life on Sunset Island.
 *
 * A sea turtles' nest on the east beach. A kid gently brushes the sand away (three times), the
 * eggs wobble and hatch, and six tiny turtles set off for the sea. Little ones need help:
 *   - one or two topple onto their backs and wave their flippers: turn them over,
 *   - a piece of driftwood lies across the way: lift the ones stuck behind it over,
 *   - a seagull comes down beside any turtle that's on its own: walk over and it flaps away
 *     (the turtle just tucks in and waits; nothing bad happens).
 * Each reaches the waves with a splash and swims off. When all six are safe the nest is quiet for
 * a while, then there's a new mound to uncover.
 *
 * Dolphins: a pod of three swims round the island just offshore (under the train bridge too),
 * now and then leaping out of the water in a big arc.
 */
import * as THREE from "three";
import type { CastleWorld } from "./castle";

const std = (color: number, rough = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const HATCHLINGS = 6;
const CRAWL = 0.32;        // how fast a little turtle crawls (units a second)
const REST = 40;           // quiet seconds after all are safe, before a new nest

type TurtleState = "egg" | "crawl" | "flipped" | "stuck" | "hiding" | "swim" | "gone";

interface Hatchling {
  g: THREE.Group;
  shell: THREE.Object3D;
  flippers: THREE.Object3D[];
  egg: THREE.Mesh;
  state: TurtleState;
  /** Distance travelled from the nest along its own heading. */
  d: number;
  heading: number;
  wiggle: number;
  t: number;
  /** Will it topple over on the way (and where)? */
  flipAt: number;
  pos: THREE.Vector3;
}

export interface TurtleNest {
  centre: THREE.Vector3;
  /** "mound": buried eggs to uncover · "hatching" · "crawling" · "rest": all safe, quiet for a bit. */
  stage: "mound" | "hatching" | "crawling" | "rest";
  /** How many times the sand has been brushed (3 uncovers the eggs). */
  brushed: number;
  saved: number;
  total: number;
  log: THREE.Vector3;
  gull: THREE.Vector3;
  turtles(): { at: THREE.Vector3; state: TurtleState }[];
  brush(): number;
  /** A little turtle near `p` that needs a hand: turn it over or lift it over the log. */
  needsHelp(p: THREE.Vector3, reach: number): { i: number; kind: "flip" | "lift"; at: THREE.Vector3 } | null;
  help(i: number): void;
  update(dt: number, kids: THREE.Vector3[]): { hatched: boolean; splash: THREE.Vector3 | null; gull: "land" | "shoo" | null; allSafe: boolean; peep: boolean };
}

export function buildTurtleNest(w: CastleWorld, x: number, z: number, ground: (x: number, z: number) => number | null, sea: number, from: [number, number]): TurtleNest {
  const g = new THREE.Group();
  g.name = "turtle-nest";
  w.group.add(g);
  const gy = (px: number, pz: number) => ground(px, pz) ?? sea - 0.2;
  const y = gy(x, z);
  // the way to the sea: straight out from the island's middle
  const out = Math.atan2(x - from[0], z - from[1]);
  const dir = new THREE.Vector3(Math.sin(out), 0, Math.cos(out));
  let reach = 1;
  while (reach < 12 && (ground(x + dir.x * reach, z + dir.z * reach) ?? -9) > sea + 0.02) reach += 0.1;
  const toSea = reach + 0.3;

  const sand = std(0xe6cf98, 1);
  // the nest: a low mound of sand ringed with pebbles, and a little sign
  const mound = put(g, new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), sand, x, y - 0.02, z);
  mound.scale.y = 0.35;
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    const r = 0.72 + ((k * 7) % 3) * 0.03;
    const st = put(g, new THREE.DodecahedronGeometry(0.05 + (k % 3) * 0.015), std([0x9a948a, 0xb8b0a2, 0x7f786d][k % 3], 0.9), x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r);
    st.rotation.set(k, k * 2, 0);
  }
  const signTex = canvasTex(256, 128, (c) => {
    c.fillStyle = "#f5e6c4"; c.fillRect(0, 0, 256, 128);
    c.strokeStyle = "#7a5232"; c.lineWidth = 8; c.strokeRect(4, 4, 248, 120);
    c.fillStyle = "#2f6f4f"; c.font = "bold 40px Comic Sans MS, Chalkboard SE, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("🐢 Turtle nest", 128, 46);
    c.font = "bold 30px Comic Sans MS, Chalkboard SE, sans-serif"; c.fillStyle = "#7a5232";
    c.fillText("Shh! Babies!", 128, 92);
  });
  const sx = x - dir.x * 1.0 + dir.z * 0.8, sz = z - dir.z * 1.0 - dir.x * 0.8;
  put(g, new THREE.CylinderGeometry(0.035, 0.04, 0.9, 6), std(0x7a5232, 0.9), sx, gy(sx, sz) + 0.45, sz);
  const board = put(g, new THREE.BoxGeometry(0.62, 0.31, 0.03), [std(0x7a5232), std(0x7a5232), std(0x7a5232), std(0x7a5232), std(0xffffff, 0.8, { map: signTex }), std(0xffffff, 0.8, { map: signTex })] as unknown as THREE.Material, sx, gy(sx, sz) + 0.8, sz);
  board.rotation.y = out + Math.PI;
  // the driftwood across the way, a little under halfway to the water
  const LOG_D = Math.min(toSea * 0.45, 1.6);
  const log = new THREE.Vector3(x + dir.x * LOG_D, 0, z + dir.z * LOG_D);
  log.y = gy(log.x, log.z);
  const wood = put(g, new THREE.CylinderGeometry(0.07, 0.09, 0.62, 9), std(0xb8a184, 0.95), log.x, log.y + 0.07, log.z);
  wood.rotation.set(0, out, Math.PI / 2);
  put(g, new THREE.CylinderGeometry(0.03, 0.02, 0.3, 6), std(0xb8a184, 0.95), log.x + dir.z * 0.22, log.y + 0.14, log.z - dir.x * 0.22).rotation.set(0.6, out, 0.8);

  // the hatchlings
  const shellTex = canvasTex(64, 64, (c) => {
    c.fillStyle = "#3f4f2a"; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = "#7c8a4e"; c.lineWidth = 2.5;
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
      const cx = k * 18 + (r % 2) * 9, cy = r * 16;
      c.beginPath();
      for (let s = 0; s < 6; s++) { const a = (s / 6) * Math.PI * 2; c.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8); }
      c.closePath(); c.stroke();
    }
  });
  const shellMat = std(0xffffff, 0.55, { map: shellTex }), skin = std(0x4a5a3a, 0.7), belly = std(0xd9cfa0, 0.8);
  const eggMat = std(0xf6f1e4, 0.6);
  const hs: Hatchling[] = [];
  for (let i = 0; i < HATCHLINGS; i++) {
    const tg = new THREE.Group();
    g.add(tg);
    const shell = new THREE.Group();
    tg.add(shell);
    const top = put(shell, new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shellMat, 0, 0.025, 0);
    top.scale.set(0.85, 0.55, 1.1);
    const under = put(shell, new THREE.CylinderGeometry(0.064, 0.062, 0.02, 14), belly, 0, 0.02, 0);
    under.scale.z = 1.25;
    put(shell, new THREE.SphereGeometry(0.03, 10, 8), skin, 0, 0.035, 0.095);
    for (const ex of [-1, 1]) put(shell, new THREE.SphereGeometry(0.006, 6, 4), std(0x111111, 0.3), ex * 0.016, 0.045, 0.118, false);
    const flippers: THREE.Object3D[] = [];
    for (const [fx, fz, len] of [[-1, 1, 0.07], [1, 1, 0.07], [-1, -1, 0.04], [1, -1, 0.04]] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(fx * 0.05, 0.025, fz * 0.045);
      shell.add(pivot);
      const f = put(pivot, new THREE.BoxGeometry(len, 0.008, 0.028), skin, fx * len / 2, 0, 0, false);
      f.rotation.y = fx * fz * 0.4;
      flippers.push(pivot);
    }
    const egg = put(g, new THREE.SphereGeometry(0.045, 12, 8), eggMat, 0, 0, 0);
    egg.scale.y = 1.15;
    hs.push({ g: tg, shell, flippers, egg, state: "egg", d: 0, heading: out, wiggle: 0, t: 0, flipAt: 99, pos: new THREE.Vector3() });
  }

  // a seagull
  const gull = new THREE.Group();
  g.add(gull);
  const white = std(0xf7f7f7, 0.7), grey = std(0xa8b0b8, 0.7);
  const gb = put(gull, new THREE.SphereGeometry(0.1, 12, 8), white, 0, 0, 0);
  gb.scale.set(0.8, 0.8, 1.6);
  put(gull, new THREE.SphereGeometry(0.06, 10, 8), white, 0, 0.07, 0.15);
  const beak = put(gull, new THREE.ConeGeometry(0.018, 0.08, 6), std(0xf2b233, 0.5), 0, 0.06, 0.23);
  beak.rotation.x = Math.PI / 2;
  for (const ex of [-1, 1]) put(gull, new THREE.SphereGeometry(0.01, 6, 4), std(0x111111), ex * 0.035, 0.09, 0.19, false);
  const wings: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group();
    pv.position.set(s * 0.06, 0.03, 0);
    gull.add(pv);
    const wgm = put(pv, new THREE.BoxGeometry(0.32, 0.015, 0.14), grey, s * 0.16, 0, 0);
    put(wgm, new THREE.BoxGeometry(0.08, 0.016, 0.14), std(0x333333, 0.7), s * 0.14, 0, 0, false);
    wings.push(pv);
  }
  for (const s of [-1, 1]) put(gull, new THREE.CylinderGeometry(0.007, 0.007, 0.1, 4), std(0xf2b233, 0.5), s * 0.03, -0.1, 0, false);
  const home = new THREE.Vector3(x + dir.x * 3 - dir.z * 4, y + 5, z + dir.z * 3 + dir.x * 4);
  gull.position.copy(home);
  let gullState: "circle" | "down" | "sit" | "up" = "circle", gullT = 0, gullFor = -1, gullWait = 4;

  const nest: TurtleNest = {
    centre: new THREE.Vector3(x, y, z),
    stage: "mound",
    brushed: 0,
    saved: 0,
    total: HATCHLINGS,
    log,
    gull: gull.position,
    turtles: () => hs.map((h) => ({ at: h.pos.clone(), state: h.state })),
    brush: () => {
      if (nest.stage !== "mound") return nest.brushed;
      nest.brushed++;
      mound.scale.y = 0.35 * (1 - nest.brushed / 3.4);
      if (nest.brushed >= 3) {
        nest.stage = "hatching";
        stageT = 0;
        mound.visible = false;
      }
      layEggs();
      return nest.brushed;
    },
    needsHelp: (p, rch) => {
      let best: { i: number; kind: "flip" | "lift"; at: THREE.Vector3 } | null = null, bd = rch;
      hs.forEach((h, i) => {
        if (h.state !== "flipped" && h.state !== "stuck") return;
        const d = Math.hypot(h.pos.x - p.x, h.pos.z - p.z);
        if (d < bd) { bd = d; best = { i, kind: h.state === "flipped" ? "flip" : "lift", at: h.pos.clone() }; }
      });
      return best;
    },
    help: (i) => {
      const h = hs[i];
      if (h.state === "flipped") { h.state = "crawl"; h.flipAt = 99; h.t = 0; }
      else if (h.state === "stuck") { h.d = LOG_D + 0.25; h.state = "crawl"; h.t = 0; }
    },
    update: (dt, kids) => {
      const ev = { hatched: false, splash: null as THREE.Vector3 | null, gull: null as "land" | "shoo" | null, allSafe: false, peep: false };
      stageT += dt;
      if (nest.stage === "hatching") {
        hs.forEach((h, i) => { h.egg.rotation.z = Math.sin(stageT * 18 + i) * 0.25 * Math.min(1, stageT); });
        if (stageT > 2.2) {
          nest.stage = "crawling";
          ev.hatched = true;
          hs.forEach((h, i) => {
            h.egg.visible = false;
            h.g.visible = true;
            h.state = "crawl";
            h.d = 0.05 + (i % 3) * 0.08;
            h.heading = out + (i - (HATCHLINGS - 1) / 2) * 0.13;
            h.t = -i * 0.35; // they come out one after another
            // two of them will topple over on the way
            h.flipAt = i === 1 || i === 4 ? LOG_D + 0.5 + (i % 2) * 0.3 : 99;
          });
        }
      }
      if (nest.stage === "crawling") {
        let anyLeft = false;
        hs.forEach((h, i) => {
          h.t += dt;
          if (h.state === "gone") return;
          anyLeft = true;
          if (h.state === "crawl" && h.t > 0) {
            const before = h.d;
            h.d += CRAWL * dt * (0.8 + (i % 3) * 0.15);
            // (the short log only blocks the ones heading straight for it)
            if (before < LOG_D - 0.12 && h.d >= LOG_D - 0.12 && Math.abs(Math.sin(h.heading - out) * h.d) < 0.18) { h.d = LOG_D - 0.12; h.state = "stuck"; }
            else if (h.d >= h.flipAt) h.state = "flipped";
            else if (h.d >= toSea) { h.state = "swim"; h.t = 0; ev.splash = h.pos.clone(); ev.peep = true; }
          } else if (h.state === "swim") {
            h.d += 0.6 * dt;
            if (h.t > 2.2) {
              h.state = "gone";
              h.g.visible = false;
              nest.saved++;
            }
          } else if (h.state === "hiding" && (gullState === "up" || gullState === "circle")) h.state = "crawl";
          // place it: crawling across the sand, then bobbing and diving in the waves
          const px = x + Math.sin(h.heading) * h.d, pz = z + Math.cos(h.heading) * h.d;
          h.pos.set(px, h.state === "swim" ? sea - 0.02 - Math.max(0, h.t - 1.2) * 0.2 : gy(px, pz), pz);
          h.g.position.copy(h.pos);
          h.g.rotation.y = h.heading + Math.sin(h.t * 3 + i) * 0.15;
          const paddle = h.state === "crawl" || h.state === "swim" ? Math.sin(h.t * (h.state === "swim" ? 9 : 7) + i) : h.state === "stuck" ? Math.sin(h.t * 14) * 1.3 : h.state === "flipped" ? Math.sin(h.t * 11) * 1.6 : 0;
          h.flippers.forEach((f, k) => { f.rotation.y = paddle * 0.5 * (k % 2 ? -1 : 1) * (k < 2 ? 1 : -0.6); });
          h.shell.rotation.z = h.state === "flipped" ? Math.PI : 0;
          h.shell.position.y = h.state === "flipped" ? 0.06 : 0;
          h.shell.scale.setScalar(h.state === "hiding" ? 0.9 : 1);
        });
        // the seagull: comes down beside a turtle that's on its own, and is off when a kid comes over
        gullT += dt;
        if (gullState === "circle") {
          gullWait -= dt;
          const lonely = hs.findIndex((h) => (h.state === "crawl" || h.state === "stuck") && h.t > 0 && !kids.some((k) => Math.hypot(k.x - h.pos.x, k.z - h.pos.z) < 4));
          if (gullWait <= 0 && lonely >= 0) { gullState = "down"; gullFor = lonely; gullT = 0; }
        } else if (gullState === "down" || gullState === "sit") {
          const h = hs[gullFor];
          const spot = TMP.set(h.pos.x + Math.cos(h.heading) * 0.35, h.pos.y + 0.12, h.pos.z - Math.sin(h.heading) * 0.35);
          if (gullState === "down") {
            gull.position.lerp(spot, Math.min(1, dt * 1.6));
            if (gull.position.distanceTo(spot) < 0.08) { gullState = "sit"; ev.gull = "land"; }
          } else gull.position.copy(spot);
          if (h.state === "crawl") h.state = "hiding";
          if (kids.some((k) => Math.hypot(k.x - gull.position.x, k.z - gull.position.z) < 2.3) || h.state === "gone" || h.state === "swim") {
            gullState = "up";
            gullT = 0;
            ev.gull = "shoo";
          }
        }
        if (!anyLeft) {
          nest.stage = "rest";
          stageT = 0;
          ev.allSafe = true;
        }
      }
      if (gullState === "up") {
        gull.position.lerp(home, Math.min(1, dt * 0.9));
        if (gull.position.distanceTo(home) < 0.3) { gullState = "circle"; gullWait = 7; }
      }
      if (gullState === "circle") {
        const a = gullT * 0.5;
        gull.position.set(home.x + Math.cos(a) * 2.5, home.y + Math.sin(a * 2) * 0.3, home.z + Math.sin(a) * 2.5);
        gull.rotation.y = -a;
      } else if (gullState !== "sit") gull.rotation.y = Math.atan2(TMP.x - gull.position.x, TMP.z - gull.position.z);
      if (gullState === "sit" || (gullState === "down" && gull.position.distanceTo(TMP) < 0.45)) {
        // wings folded back along its sides
        wings[0].rotation.set(0, -1.5, 0.05);
        wings[1].rotation.set(0, 1.5, -0.05);
        for (const wg of wings) wg.scale.set(0.55, 1, 1);
      } else {
        for (const wg of wings) wg.scale.set(1, 1, 1);
        const flap = Math.sin(gullT * (gullState === "circle" ? 4 : 12)) * (gullState === "circle" ? 0.25 : 0.7);
        wings[0].rotation.set(0, 0, flap);
        wings[1].rotation.set(0, 0, -flap);
      }
      if (nest.stage === "rest" && stageT > REST) reset();
      return ev;
    },
  };
  const TMP = new THREE.Vector3();
  let stageT = 0;
  function layEggs(): void {
    // the eggs show once the sand's brushed away
    const show = nest.brushed >= 2;
    hs.forEach((h, i) => {
      const a = (i / HATCHLINGS) * Math.PI * 2;
      h.egg.position.set(x + Math.cos(a) * 0.14 * (i % 2 ? 1 : 0.5), y + 0.03, z + Math.sin(a) * 0.14 * (i % 2 ? 1 : 0.5));
      h.egg.visible = show;
    });
  }
  function reset(): void {
    nest.stage = "mound";
    nest.brushed = 0;
    nest.saved = 0;
    mound.visible = true;
    mound.scale.y = 0.35;
    hs.forEach((h) => { h.state = "egg"; h.g.visible = false; h.egg.visible = false; h.egg.rotation.z = 0; h.d = 0; });
  }
  reset();
  return nest;
}

export interface DolphinPod {
  /** Where each dolphin is (for the camera and for spotting). */
  dolphins: { at: THREE.Vector3; leaping: boolean }[];
  update(dt: number): { splash: THREE.Vector3[]; leapAt: THREE.Vector3 | null };
}

/** Three dolphins swimming round a circle of sea, `r` out from (cx, cz). */
export function buildDolphins(w: CastleWorld, cx: number, cz: number, r: number, sea: number): DolphinPod {
  const g = new THREE.Group();
  g.name = "dolphins";
  w.group.add(g);
  const top = std(0x6c8aa6, 0.35, { metalness: 0.1 }), bellyMat = std(0xe3e9ee, 0.45);
  const make = () => {
    const d = new THREE.Group();
    // a smooth body: a lathe turned on its side (nose at +z)
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      const rad = 0.22 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * (t > 0.92 ? 0.6 : 1);
      pts.push(new THREE.Vector2(Math.max(0.004, rad), (t - 0.5) * 1.5));
    }
    const body = put(d, new THREE.LatheGeometry(pts, 18), top, 0, 0, 0);
    body.rotation.x = Math.PI / 2;
    body.scale.set(1, 1, 0.85); // a little flatter than round
    const tummy = put(d, new THREE.SphereGeometry(0.17, 14, 8), bellyMat, 0, -0.07, 0.12, false);
    tummy.scale.set(0.95, 0.6, 3.2);
    const beak = put(d, new THREE.CylinderGeometry(0.035, 0.06, 0.18, 10), top, 0, -0.02, 0.8);
    beak.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) put(d, new THREE.SphereGeometry(0.018, 8, 6), std(0x111111, 0.2), s * 0.1, 0.05, 0.52, false);
    const fin = put(d, new THREE.ConeGeometry(0.09, 0.26, 4), top, 0, 0.26, -0.05);
    fin.scale.set(0.25, 1, 1);
    fin.rotation.x = -0.45;
    for (const s of [-1, 1]) {
      const pec = put(d, new THREE.BoxGeometry(0.2, 0.02, 0.09), top, s * 0.2, -0.08, 0.25, false);
      pec.rotation.set(0.2, s * 0.5, s * -0.5);
    }
    const flukes = new THREE.Group();
    flukes.position.set(0, 0, -0.75);
    d.add(flukes);
    for (const s of [-1, 1]) {
      const f = put(flukes, new THREE.BoxGeometry(0.2, 0.02, 0.1), top, s * 0.1, 0, -0.03, false);
      f.rotation.y = s * 0.45;
    }
    g.add(d);
    return { d, flukes };
  };
  const pod = [0, 1, 2].map((k) => ({ ...make(), a: k * 0.09, lane: [0, 1.2, -1.1][k], leapT: -1, next: 3 + k * 2.3, at: new THREE.Vector3() }));
  const SPEED = 0.085; // radians a second round the circle (about 2 units a second)
  let t = 0;
  const pos = (a: number, lane: number, out: THREE.Vector3) => out.set(cx + Math.sin(a) * (r + lane), sea, cz + Math.cos(a) * (r + lane));
  const ahead = new THREE.Vector3();
  const api: DolphinPod = {
    dolphins: pod.map((p) => ({ at: p.at, leaping: false })),
    update: (dt) => {
      t += dt;
      const ev = { splash: [] as THREE.Vector3[], leapAt: null as THREE.Vector3 | null };
      pod.forEach((p, k) => {
        p.a += SPEED * dt;
        pos(p.a, p.lane, p.at);
        pos(p.a + 0.02, p.lane, ahead);
        let y = sea - 0.18 + Math.sin(t * 1.3 + k) * 0.06, pitch = Math.sin(t * 1.3 + k) * 0.08;
        p.next -= dt;
        if (p.leapT < 0 && p.next <= 0) { p.leapT = 0; ev.splash.push(p.at.clone()); ev.leapAt = p.at.clone(); }
        if (p.leapT >= 0) {
          p.leapT += dt;
          const u = p.leapT / 1.4;
          if (u >= 1) {
            p.leapT = -1;
            p.next = 5 + ((k * 3.7 + t) % 4);
            ev.splash.push(p.at.clone());
          } else {
            y = sea - 0.2 + Math.sin(Math.PI * u) * 1.6;
            pitch = Math.cos(Math.PI * u) * 0.9;
          }
        }
        p.at.y = y;
        api.dolphins[k].leaping = p.leapT >= 0;
        p.d.position.copy(p.at);
        p.d.rotation.set(-pitch, Math.atan2(ahead.x - p.at.x, ahead.z - p.at.z), 0, "YXZ");
        p.flukes.rotation.x = Math.sin(t * 6 + k) * 0.3;
      });
      return ev;
    },
  };
  return api;
}
