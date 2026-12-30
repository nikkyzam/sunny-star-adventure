/**
 * beachfun.ts — two things to do on the east beach:
 *  - skipping stones: a pile of flat pebbles by the water. A kid skips one out to sea; it hops
 *    across the water, a ring of ripples at each touch, then sinks with a plop.
 *  - a lemonade stand: a striped stand with a glass jug and a bowl of lemons. A kid squeezes lemons
 *    to fill the jug, and pours cups for the thirsty children who walk up to the counter.
 */
import * as THREE from "three";
import type { CastleWorld } from "./castle";
import { UI_FONT } from "./font";

const std = (color: number, rough = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function signBoard(top: string, bottom: string, ink: string): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f6e7c8"; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = "#7a5230"; x.lineWidth = 10; x.strokeRect(5, 5, 246, 118);
  x.fillStyle = ink; x.font = `bold 34px ${UI_FONT}`; x.textAlign = "center";
  x.fillText(top, 128, 56);
  x.font = `bold 24px ${UI_FONT}`; x.fillStyle = "#7a5230";
  x.fillText(bottom, 128, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
}

/* ---------------------------------------------------------------- skipping stones */

const PEBBLE_GEO = new THREE.SphereGeometry(0.1, 10, 6);
PEBBLE_GEO.scale(1, 0.32, 0.8);

export interface SkipEvent {
  kind: "skip" | "sink";
  x: number; z: number;
  /** Which touch this is (0 = the first). */
  n: number;
}

export interface StoneSkipping {
  /** The pebble pile (stand by it to skip a stone). */
  pile: THREE.Vector3;
  /** Which way is out to sea (radians, 0 = +z). */
  dir: number;
  /** A stone is in the air. */
  readonly busy: boolean;
  /** Skip a stone from (x, y, z) out to sea: it touches the water `skips` times before it sinks. */
  skip(x: number, y: number, z: number, skips: number): void;
  /** Move the stone and the ripples along; says what happened this frame. */
  update(dt: number): SkipEvent[];
  /** How many times the stone in the air has touched the water so far. */
  readonly touches: number;
}

/**
 * A pile of flat pebbles at (x, z) on ground height y with a little sign, by the sea; `dir` points out
 * to sea. `water(x, z)` says if there's open sea there, `seaY` is the sea's height.
 */
export function buildStoneSkipping(w: CastleWorld, x: number, z: number, y: number, dir: number, seaY: number, water: (x: number, z: number) => boolean): StoneSkipping {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const greys = [0x9aa0a6, 0x7d8590, 0xb7b0a2, 0x8c8478, 0xa9b2b9].map((c) => std(c, 0.55));
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 0.08 + (i % 5) * 0.07;
    const p = put(g, PEBBLE_GEO, greys[i % greys.length], Math.cos(a) * r, 0.03 + Math.floor(i / 6) * 0.04, Math.sin(a) * r);
    p.rotation.set((i % 3) * 0.2, a, (i % 2) * 0.25);
    p.scale.setScalar(0.9 + (i % 4) * 0.15);
  }
  // the sign, to one side of the pile
  const sx = Math.cos(dir) * 0.9, sz = -Math.sin(dir) * 0.9; // (to the right of "out to sea")
  const post = put(g, new THREE.BoxGeometry(0.07, 1.2, 0.07), std(0x8a5a32, 0.8), sx, 0.6, sz);
  post.castShadow = true;
  const board = signBoard("SKIP A STONE", "how many hops? 🌊", "#2f80ed");
  board.position.set(sx, 1.1, sz);
  board.rotation.y = dir + Math.PI; // facing back up the beach
  g.add(board);
  w.solids.push({ minX: x + sx - 0.06, maxX: x + sx + 0.06, minZ: z + sz - 0.06, maxZ: z + sz + 0.06, topY: y + 1.3 });

  // the stone in flight
  const stone = new THREE.Mesh(PEBBLE_GEO, greys[1]);
  stone.castShadow = true;
  stone.visible = false;
  stone.scale.setScalar(1.6);
  w.group.add(stone);
  // ripple rings
  const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: 10 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Mesh(ringGeo, mat);
    m.visible = false;
    m.renderOrder = 5; // over the sea
    w.group.add(m);
    return { m, mat, t: 99, big: 1 };
  });
  let rippleNext = 0;
  const ripple = (rx: number, rz: number, big: number) => {
    const r = ripples[rippleNext];
    rippleNext = (rippleNext + 1) % ripples.length;
    r.m.position.set(rx, seaY + 0.1, rz);
    r.t = 0;
    r.big = big;
    r.m.visible = true;
  };

  // the flight: a list of points where it touches the water
  let pts: THREE.Vector3[] = [];
  let seg = -1, segT = 0, segLen = 1, touched = 0;
  const from = new THREE.Vector3();
  const st: StoneSkipping = {
    pile: new THREE.Vector3(x, y, z),
    dir,
    get busy() { return seg >= 0; },
    get touches() { return touched; },
    skip(kx: number, ky: number, kz: number, skips: number): void {
      const dx = Math.sin(dir), dz = Math.cos(dir);
      pts = [new THREE.Vector3(kx, ky, kz)];
      let px = kx, pz = kz, hop = 3.4;
      for (let i = 0; i < skips + 1; i++) {
        // a little wobble left and right, like a real stone
        const wob = (Math.random() - 0.5) * 0.25;
        px += (dx + wob * dz) * hop;
        pz += (dz - wob * dx) * hop;
        if (!water(px, pz)) break;
        pts.push(new THREE.Vector3(px, seaY, pz));
        hop *= i === 0 ? 0.62 : 0.8;
      }
      if (pts.length < 2) { pts.push(new THREE.Vector3(kx + dx * 2, seaY, kz + dz * 2)); }
      seg = 0;
      segT = 0;
      touched = 0;
      from.copy(pts[0]);
      segLen = pts[0].distanceTo(pts[1]);
      stone.visible = true;
      stone.position.copy(pts[0]);
    },
    update(dt: number): SkipEvent[] {
      const ev: SkipEvent[] = [];
      for (const r of ripples) {
        if (r.t > 2) continue;
        r.t += dt;
        const s = (0.2 + r.t * 1.2) * r.big;
        r.m.scale.set(s, 1, s);
        r.mat.opacity = Math.max(0, 0.9 * (1 - r.t / 2));
        if (r.t > 2) r.m.visible = false;
      }
      if (seg < 0) return ev;
      // quick, flat hops: the first is a throw, the rest little bounces
      const speed = seg === 0 ? 9 : 7.5;
      segT += (dt * speed) / Math.max(0.5, segLen);
      const a = pts[seg], b = pts[seg + 1];
      const s = Math.min(1, segT);
      stone.position.lerpVectors(a, b, s);
      const h = seg === 0 ? 0.35 : Math.min(0.45, segLen * 0.12);
      stone.position.y += Math.sin(s * Math.PI) * h;
      stone.rotation.y += dt * 22;
      if (s >= 1) {
        const last = seg + 1 === pts.length - 1;
        ev.push({ kind: last ? "sink" : "skip", x: b.x, z: b.z, n: seg });
        ripple(b.x, b.z, last ? 1.5 : 1);
        if (!last) touched++;
        seg++;
        segT = 0;
        if (last) { seg = -1; stone.visible = false; }
        else segLen = pts[seg].distanceTo(pts[seg + 1]);
      }
      return ev;
    },
  };
  return st;
}

/* ---------------------------------------------------------------- the lemonade stand */

export interface LemonadeStand {
  /** Where the kid stands to make and pour lemonade (behind the counter). */
  seller: THREE.Vector3;
  /** Where a customer stands, in front of the counter. */
  front: THREE.Vector3;
  /** Which way the counter faces (radians: the way a customer looks at the seller is this + PI). */
  facing: number;
  /** The jug: 0 empty, 1 full (a squeeze adds a third; a cup takes a quarter). */
  level: number;
  /** Squeeze a lemon into the jug. */
  squeeze(): void;
  /** Pour a cup (if there's lemonade): true if one was poured. */
  pour(): boolean;
  /** Where the jug's spout is (for juice drops). */
  spout: THREE.Vector3;
  /** Where the lemons are. */
  lemons: THREE.Vector3;
}

/** A lemonade stand at (x, z) on ground y, its counter facing `facing` (customers stand that way). */
export function buildLemonadeStand(w: CastleWorld, x: number, z: number, y: number, facing: number): LemonadeStand {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = facing;
  w.group.add(g);
  const wood = std(0xd8b27a, 0.8), dark = std(0x9a6a3a, 0.8), yellow = std(0xffd93d, 0.6), white = std(0xffffff, 0.7);
  // the counter (front is +z in the stand's own frame)
  put(g, new THREE.BoxGeometry(1.8, 0.95, 0.6), wood, 0, 0.475, 0);
  put(g, new THREE.BoxGeometry(1.9, 0.06, 0.7), dark, 0, 0.98, 0);
  // yellow and white stripes on the front
  for (let i = 0; i < 6; i++) put(g, new THREE.BoxGeometry(0.3, 0.8, 0.02), i % 2 ? white : yellow, -0.75 + i * 0.3, 0.5, 0.31, false);
  // posts and a striped awning
  for (const sx of [-0.88, 0.88]) for (const sz of [-0.28, 0.28]) put(g, new THREE.BoxGeometry(0.07, 2.1, 0.07), dark, sx, 1.05, sz);
  for (let i = 0; i < 6; i++) {
    const strip = put(g, new THREE.BoxGeometry(0.33, 0.04, 1.05), i % 2 ? white : yellow, -0.83 + i * 0.332, 2.15, 0.12);
    strip.rotation.x = 0.22;
  }
  // a scalloped edge along the front of the awning
  for (let i = 0; i < 9; i++) put(g, new THREE.SphereGeometry(0.1, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), i % 2 ? yellow : white, -0.8 + i * 0.2, 2.03, 0.64).rotation.x = Math.PI;
  // the sign board on the awning
  const sign = signBoard("LEMONADE 🍋", "free for friends!", "#e0a800");
  sign.position.set(0, 2.5, 0.25);
  sign.scale.set(1.5, 1.5, 1);
  g.add(sign);
  // the glass jug with lemonade that rises and falls
  const jx = -0.45;
  put(g, new THREE.CylinderGeometry(0.17, 0.15, 0.4, 16, 1, true), std(0xdff3ff, 0.05, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), jx, 1.21, 0, false);
  put(g, new THREE.TorusGeometry(0.1, 0.022, 6, 12, Math.PI), std(0xdff3ff, 0.05, { transparent: true, opacity: 0.6 }), jx + 0.19, 1.22, 0, false).rotation.z = -Math.PI / 2;
  const juice = put(g, new THREE.CylinderGeometry(0.155, 0.145, 1, 16), std(0xfff08a, 0.3, { transparent: true, opacity: 0.88 }), jx, 1.02, 0, false);
  juice.scale.y = 0.001;
  const lemonSlice = put(g, new THREE.CylinderGeometry(0.07, 0.07, 0.015, 12), yellow, jx, 1.03, 0, false);
  lemonSlice.rotation.x = 0.3;
  // a bowl of lemons
  const lx = 0.15;
  put(g, new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std(0x4fc3f7, 0.4, { side: THREE.DoubleSide }), lx, 1.2, -0.05).rotation.x = Math.PI;
  const lemonGeo = new THREE.SphereGeometry(0.075, 10, 8);
  lemonGeo.scale(1.25, 1, 1);
  const lemonMat = std(0xffe135, 0.5);
  const lemons: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const l = put(g, lemonGeo, lemonMat, lx + Math.cos(a) * 0.1, 1.08 + (i > 3 ? 0.07 : 0), -0.05 + Math.sin(a) * 0.1);
    l.rotation.y = a;
    lemons.push(l);
  }
  // a stack of paper cups
  for (let i = 0; i < 4; i++) put(g, new THREE.CylinderGeometry(0.06, 0.045, 0.12, 10), i % 2 ? white : std(0xff6b9d, 0.6), 0.6, 1.07 + i * 0.03, 0.05);
  // a squeezer
  put(g, new THREE.CylinderGeometry(0.09, 0.07, 0.05, 12), white, 0.42, 1.035, 0.15);
  put(g, new THREE.ConeGeometry(0.05, 0.08, 10), white, 0.42, 1.09, 0.15);
  // a stool behind for the seller
  put(g, new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), dark, 0.5, 0.5, -0.75);
  for (const [a, b] of [[-0.1, -0.1], [0.1, -0.1], [0, 0.1]]) put(g, new THREE.BoxGeometry(0.04, 0.5, 0.04), dark, 0.5 + a, 0.25, -0.75 + b);

  // the counter is solid (rotated to the stand's facing)
  const c = Math.cos(facing), s = Math.sin(facing);
  const hw = Math.abs(c) * 0.95 + Math.abs(s) * 0.35, hd = Math.abs(s) * 0.95 + Math.abs(c) * 0.35;
  w.solids.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, topY: y + 1.0 });

  const local = (lx2: number, ly: number, lz: number) => new THREE.Vector3(lx2, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), facing).add(new THREE.Vector3(x, y, z));
  let squeezes = 0;
  const stand: LemonadeStand = {
    seller: local(0, 0, -1.05),
    front: local(0, 0, 1.15),
    facing,
    level: 0,
    spout: local(jx + 0.17, 1.4, 0),
    lemons: local(lx, 1.15, -0.05),
    squeeze(): void {
      stand.level = Math.min(1, stand.level + 0.34);
      squeezes++;
      // a lemon from the bowl goes (and the bowl fills up again bit by bit)
      lemons.forEach((l, i) => (l.visible = i >= squeezes % 4));
    },
    pour(): boolean {
      if (stand.level < 0.2) return false;
      stand.level = Math.max(0, stand.level - 0.25);
      return true;
    },
  };
  // the juice level follows the jug's level, smoothly
  let shown = 0;
  w.anim.push((_t, dt) => {
    shown += (stand.level - shown) * Math.min(1, dt * 4);
    const h = Math.max(0.001, shown * 0.36);
    juice.scale.y = h;
    juice.position.y = 1.02 + h / 2;
    lemonSlice.position.y = 1.025 + h;
    lemonSlice.visible = shown > 0.05;
  });
  return stand;
}
