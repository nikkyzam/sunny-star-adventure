/**
 * garden.ts — My Little Garden on Adventure Island: four raised beds by the house near the start.
 * Plant a seed, water it, and it grows in real time: a sprout in a minute, a little plant in ten,
 * a bud in under an hour, and a flower (or strawberries, or a big pumpkin) a few hours later, so
 * there's something lovely waiting next time. Watering helps it along. Plants never wilt or die:
 * nothing is lost by staying away. Picking one gives coins and a verse, and each kind grown goes
 * in the garden book (six to grow).
 */

import * as THREE from "three";
import type { CastleWorld } from "./castle";
import { storage } from "./storage";

export const PLANTS = [
  { icon: "🌻", name: "sunflower", seed: "a sunflower seed", plural: false, pick: "Pick the sunflower" },
  { icon: "🌷", name: "tulips", seed: "three tulip bulbs", plural: true, pick: "Pick the tulips" },
  { icon: "🍓", name: "strawberries", seed: "a little strawberry plant", plural: true, pick: "Pick the strawberries" },
  { icon: "🌹", name: "roses", seed: "a tiny rose bush", plural: true, pick: "Pick a rose" },
  { icon: "🌼", name: "daisies", seed: "some daisy seeds", plural: true, pick: "Pick the daisies" },
  { icon: "🎃", name: "pumpkin", seed: "a pumpkin seed", plural: false, pick: "Pick the pumpkin" },
];

/** Verses for the garden (KJV). */
export const GARDEN_VERSES = [
  "\"Consider the lilies of the field, how they grow; they toil not, neither do they spin.\" (Matthew 6:28)",
  "\"He hath made every thing beautiful in his time.\" (Ecclesiastes 3:11)",
  "\"The flowers appear on the earth; the time of the singing of birds is come.\" (Song of Solomon 2:12)",
  "\"While the earth remaineth, seedtime and harvest… shall not cease.\" (Genesis 8:22)",
  "\"To every thing there is a season… a time to plant, and a time to pluck up that which is planted.\" (Ecclesiastes 3:1–2)",
  "\"The earth brought forth grass, and herb yielding seed after his kind… and God saw that it was good.\" (Genesis 1:12)",
];

/** When each stage starts (ms since planting): seed, sprout, little plant, bud, in bloom. */
export const STAGE_AT = [0, 60_000, 10 * 60_000, 45 * 60_000, 3 * 3600_000];
export const STAGE_NAMES = ["seed", "sprout", "little plant", "bud", "bloom"];

interface Bed { k: number; p: number; b: number; w: number }
interface Saved { beds: (Bed | null)[]; grown: number[]; seen: number[] }
const KEY = "garden";

function load(): Saved {
  const raw = storage.get<Partial<Saved> | null>(KEY, null);
  const beds: (Bed | null)[] = [0, 1, 2, 3].map((i) => {
    const b = raw?.beds?.[i];
    return b && Number.isInteger(b.k) && b.k >= 0 && b.k < PLANTS.length && Number.isFinite(b.p)
      ? { k: b.k, p: b.p, b: Math.max(0, Number(b.b) || 0), w: Number.isInteger(b.w) ? b.w : -1 } : null;
  });
  const grown = PLANTS.map((_, i) => Math.max(0, Math.floor(Number(raw?.grown?.[i]) || 0)));
  const seen = [0, 1, 2, 3].map((i) => Math.floor(Number(raw?.seen?.[i]) || 0));
  return { beds, grown, seen };
}

/** Real time (tests can move the clock on). */
export const gardenClock = { skew: 0, now: () => Date.now() + gardenClock.skew };

function stageOf(b: Bed, now: number): number {
  const age = now - b.p + b.b;
  let s = 0;
  while (s < STAGE_AT.length - 1 && age >= STAGE_AT[s + 1]) s++;
  return s;
}

/** A friendly "how long" for a child. */
export function soon(ms: number): string {
  const m = ms / 60_000;
  if (m < 1.5) return "in a minute";
  if (m < 50) return `in about ${Math.round(m)} minutes`;
  if (m < 90) return "in about an hour";
  if (m < 300) return "in a few hours";
  return "tomorrow";
}

/** What's waiting in the garden (for the title screen and the welcome back). Null if nothing's planted. */
export function gardenNews(): { blooming: number; growing: number; grewSince: boolean } | null {
  const s = load();
  const now = gardenClock.now();
  let blooming = 0, growing = 0, grewSince = false;
  s.beds.forEach((b, i) => {
    if (!b) return;
    const st = stageOf(b, now);
    if (st >= 4) blooming++; else growing++;
    if (st > s.seen[i]) grewSince = true;
  });
  return blooming || growing ? { blooming, growing, grewSince } : null;
}

const std = (color: number, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const LEAF = std(0x4f9a3a), LEAF2 = std(0x6cbf4a), STEM = std(0x5a9a3c), SOIL = std(0x5a3d26, 1), WOOD = std(0xa8794a);

function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** A leaf: a flattened, pointed sphere. */
function leaf(parent: THREE.Object3D, x: number, y: number, z: number, len: number, yaw: number, tilt = 0.6, mat: THREE.Material = LEAF, wide = 0.42): void {
  const l = put(parent, new THREE.SphereGeometry(0.5, 8, 6), mat, x, y, z);
  l.scale.set(len * wide, len * 0.08, len);
  l.rotation.set(-tilt, yaw, 0, "YXZ");
  l.position.x += Math.sin(yaw) * len * 0.45;
  l.position.z += Math.cos(yaw) * len * 0.45;
}

function stem(parent: THREE.Object3D, x: number, z: number, h: number, r = 0.012): void {
  put(parent, new THREE.CylinderGeometry(r * 0.8, r, h, 6), STEM, x, h / 2, z);
}

/** A ring of petals round a middle, facing up (tilt turns it to face sideways). */
function flower(parent: THREE.Object3D, x: number, y: number, z: number, r: number, n: number, petal: number, middle: number, tilt = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.x = tilt;
  parent.add(g);
  const pm = std(petal, 0.7);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const p = put(g, new THREE.SphereGeometry(0.5, 8, 5), pm, Math.cos(a) * r * 0.62, 0, Math.sin(a) * r * 0.62);
    p.scale.set(r * 0.7, r * 0.12, r * 0.28);
    p.rotation.y = -a;
  }
  put(g, new THREE.SphereGeometry(r * 0.34, 10, 6), std(middle, 0.9), 0, r * 0.04, 0).scale.y = 0.5;
  return g;
}

/** The plant in a bed at one stage, built fresh when it grows. */
function plantModel(kind: number, stage: number): THREE.Group {
  const g = new THREE.Group();
  const rnd = (k: number) => Math.sin(k * 12.9898 + kind * 78.233) * 0.5 + 0.5;
  if (stage === 0) {
    // a little mound of fresh soil with the seed on top
    put(g, new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(0x4a3020, 1), 0, 0, 0).scale.y = 0.45;
    put(g, new THREE.SphereGeometry(0.022, 8, 6), std(kind === 5 ? 0xf3e2b3 : kind === 0 ? 0x3b3b3b : 0xc9a36b), 0, 0.05, 0).scale.set(1, 0.7, 1.4);
    return g;
  }
  if (stage === 1) {
    stem(g, 0, 0, 0.08, 0.008);
    leaf(g, 0, 0.08, 0, 0.07, Math.PI / 2, 0.3, LEAF2);
    leaf(g, 0, 0.08, 0, 0.07, -Math.PI / 2, 0.3, LEAF2);
    return g;
  }
  const grownUp = stage >= 3;
  // where the plant's own stems stand (clumps for tulips and daisies)
  const spots: [number, number][] = kind === 1 || kind === 4 ? [[0, 0], [0.16, 0.1], [-0.14, 0.12], [0.05, -0.17], [-0.12, -0.08]].slice(0, kind === 1 ? 3 : 5) as [number, number][] : [[0, 0]];
  const s = stage === 2 ? 0.45 : 1;
  if (kind === 0) {
    // sunflower: a tall stem, big leaves and a big head turned to the sun
    const h = 0.95 * s;
    stem(g, 0, 0, h, 0.022);
    for (let k = 0; k < (stage === 2 ? 2 : 5); k++) leaf(g, 0, h * (0.25 + k * 0.15), 0, 0.2 * s, k * 2.3, 0.4);
    if (stage === 3) put(g, new THREE.SphereGeometry(0.07, 10, 8), std(0x6f9a3a), 0, h + 0.04, 0).scale.y = 0.7;
    if (stage === 4) flower(g, 0.04, h + 0.03, 0, 0.3, 16, 0xffc81a, 0x5a3416, -1.1);
  } else if (kind === 2) {
    // strawberries: a low, bushy mound of round three-part leaves, white flowers, then red berries
    const n = stage === 2 ? 5 : 11;
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996, r = (k === 0 ? 0 : 0.06 + (k % 4) * 0.035) * s;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = (0.07 + ((k * 5) % 3) * 0.025) * s;
      stem(g, x, z, y, 0.005);
      for (let j = 0; j < 3; j++) leaf(g, x, y, z, 0.075 * s, a + (j - 1) * 1.2, 0.35 + (k % 2) * 0.2, j === 1 ? LEAF : LEAF2, 0.9);
    }
    if (grownUp) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.4;
        const x = Math.cos(a) * 0.19, z = Math.sin(a) * 0.19;
        if (stage === 3) flower(g, x, 0.12, z, 0.05, 5, 0xffffff, 0xffd93d);
        else {
          // a berry hanging at the edge of the leaves, with its green cap and seeds
          const b = put(g, new THREE.SphereGeometry(0.034, 10, 8), std(0xe8283c, 0.45), x, 0.05, z);
          b.scale.set(1, 1.3, 1);
          for (let q = 0; q < 5; q++) put(g, new THREE.SphereGeometry(0.006, 4, 3), std(0xffe08a), x + Math.cos(q * 1.3) * 0.03, 0.035 + (q % 3) * 0.015, z + Math.sin(q * 1.3) * 0.03);
          put(g, new THREE.ConeGeometry(0.03, 0.02, 6), LEAF2, x, 0.093, z).rotation.x = Math.PI;
        }
      }
    }
  } else if (kind === 3) {
    // roses: a leafy bush with three roses
    for (let k = 0; k < (stage === 2 ? 4 : 9); k++) {
      const a = k * 2.4;
      put(g, new THREE.SphereGeometry(0.09 * s + 0.03, 8, 6), k % 2 ? LEAF : std(0x3f7f30), Math.cos(a) * 0.12 * s, 0.14 * s + (k % 3) * 0.05 * s, Math.sin(a) * 0.12 * s);
    }
    if (grownUp) {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5;
        const x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, y = 0.34 + (k % 2) * 0.05;
        const red = std(0xd81f3c, 0.6);
        if (stage === 3) { put(g, new THREE.SphereGeometry(0.035, 8, 6), red, x, y, z).scale.y = 1.4; continue; }
        // a rose: layers of petals curled round the middle
        for (let j = 0; j < 3; j++) {
          for (let q = 0; q < 5; q++) {
            const b = (q / 5) * Math.PI * 2 + j;
            const r = 0.015 + j * 0.022;
            const p = put(g, new THREE.SphereGeometry(0.5, 6, 5), red, x + Math.cos(b) * r, y - j * 0.006, z + Math.sin(b) * r);
            p.scale.set(0.05 + j * 0.012, 0.045, 0.03);
            p.rotation.y = -b;
          }
        }
      }
    }
  } else if (kind === 5) {
    // a pumpkin: a spreading vine with big leaves, then a big orange pumpkin
    for (let k = 0; k < (stage === 2 ? 3 : 6); k++) {
      const a = k * 1.05;
      leaf(g, Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1, 0.22 * s, a + Math.PI / 2, 0.15);
    }
    if (stage === 3) put(g, new THREE.SphereGeometry(0.06, 10, 8), std(0x9fbf3a), 0.15, 0.05, 0.05);
    if (stage === 4) {
      const orange = std(0xff8a1a, 0.6);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rib = put(g, new THREE.SphereGeometry(0.17, 12, 10), orange, Math.cos(a) * 0.07, 0.15, Math.sin(a) * 0.07);
        rib.scale.set(0.75, 0.85, 0.75);
      }
      put(g, new THREE.CylinderGeometry(0.018, 0.025, 0.08, 6), std(0x6b5a2a), 0, 0.31, 0).rotation.z = 0.3;
    }
  } else {
    // tulips (1) and daisies (4): a clump of stems
    for (const [x, z] of spots) {
      const h = (kind === 1 ? 0.42 : 0.28) * s * (0.85 + rnd(x * 10 + z) * 0.3);
      stem(g, x, z, h, 0.01);
      for (const side of [0, Math.PI]) leaf(g, x, 0.02, z, kind === 1 ? 0.22 * s : 0.1 * s, rnd(z * 7 + x) * 6 + side, kind === 1 ? 0.95 : 0.5, LEAF, kind === 1 ? 0.3 : 0.42);
      if (!grownUp) continue;
      if (kind === 1) {
        const col = [0xff3d6e, 0xffd23f, 0xff7a2f][spots.findIndex((p) => p[0] === x) % 3];
        if (stage === 3) put(g, new THREE.SphereGeometry(0.04, 8, 6), std(0x8fbf4a), x, h + 0.03, z).scale.y = 1.5;
        else {
          // a tulip cup: six petals standing up round the middle
          for (let q = 0; q < 6; q++) {
            const b = (q / 6) * Math.PI * 2;
            const p = put(g, new THREE.SphereGeometry(0.5, 8, 6), std(col, 0.6), x + Math.cos(b) * 0.028, h + 0.05, z + Math.sin(b) * 0.028);
            p.scale.set(0.05, 0.11, 0.03);
            p.rotation.set(0, -b + Math.PI / 2, 0);
            p.rotateX(-0.18);
          }
        }
      } else if (stage === 3) put(g, new THREE.SphereGeometry(0.022, 8, 6), std(0xcfe6a0), x, h + 0.01, z);
      else flower(g, x, h + 0.01, z, 0.09, 12, 0xffffff, 0xffc81a, -0.25);
    }
  }
  return g;
}

/** A floating hint over a bed: 💧 (thirsty) or ✨ (ready to pick). */
const hintTex = new Map<string, THREE.Texture>();
function hint(icon: string): THREE.Sprite {
  let t = hintTex.get(icon);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    x.font = "48px sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(icon, 32, 36);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    hintTex.set(icon, t);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  sp.scale.setScalar(0.32);
  return sp;
}

export interface BedInfo {
  kind: number | null;
  stage: number;
  canWater: boolean;
  /** ms until the next stage (0 in bloom). */
  nextIn: number;
}

export class GardenPlot {
  readonly centre: THREE.Vector3;
  readonly beds: THREE.Vector3[] = [];
  private readonly holders: THREE.Group[] = [];
  private readonly hints: (THREE.Sprite | null)[] = [null, null, null, null];
  private readonly shown: number[] = [-2, -2, -2, -2];
  private s: Saved;
  private check = 0;
  private readonly root: THREE.Group;

  constructor(w: CastleWorld, x: number, z: number, y: number) {
    this.centre = new THREE.Vector3(x, y, z);
    this.s = load();
    const g = new THREE.Group();
    g.name = "garden";
    w.group.add(g);
    this.root = g;
    // four raised beds in a square, with paths between, and a low picket fence open to the east
    for (let i = 0; i < 4; i++) {
      const bx = x + (i % 2 ? 0.75 : -0.75), bz = z + (i < 2 ? -0.75 : 0.75);
      this.beds.push(new THREE.Vector3(bx, y + 0.14, bz));
      for (const [dx, dz, sx, sz] of [[0, -0.5, 1.08, 0.08], [0, 0.5, 1.08, 0.08], [-0.5, 0, 0.08, 0.92], [0.5, 0, 0.08, 0.92]] as const) {
        put(g, new THREE.BoxGeometry(sx, 0.16, sz), WOOD, bx + dx, y + 0.08, bz + dz);
      }
      const soil = put(g, new THREE.BoxGeometry(0.92, 0.04, 0.92), SOIL, bx, y + 0.12, bz);
      soil.receiveShadow = true;
      for (let r = -1; r <= 1; r++) put(g, new THREE.BoxGeometry(0.86, 0.025, 0.05), std(0x6b4a30, 1), bx, y + 0.145, bz + r * 0.27).receiveShadow = true;
      const h = new THREE.Group();
      h.position.set(bx, y + 0.14, bz);
      g.add(h);
      this.holders.push(h);
    }
    // the fence: white pickets round the plot, with a gap on the east side to walk in
    const white = std(0xfaf6ee, 0.7);
    const R = 1.75;
    for (let k = -7; k <= 7; k++) {
      const t = (k / 7) * R;
      for (const [px, pz] of [[t, -R], [t, R], [-R, t], [R, t]] as const) {
        if (px === R && Math.abs(pz) < 0.6) continue; // the way in
        const p = put(g, new THREE.BoxGeometry(0.06, 0.42, 0.03), white, x + px, y + 0.21, z + pz);
        if (Math.abs(px) === R) p.rotation.y = Math.PI / 2;
        put(g, new THREE.ConeGeometry(0.045, 0.08, 4), white, x + px, y + 0.46, z + pz).rotation.y = Math.PI / 4;
      }
    }
    for (const [cx, cz, len, rot] of [[0, -R, 2 * R, 0], [0, R, 2 * R, 0], [-R, 0, 2 * R, Math.PI / 2], [R, -1.2, 1.1, Math.PI / 2], [R, 1.2, 1.1, Math.PI / 2]] as const) {
      for (const hy of [0.14, 0.32]) put(g, new THREE.BoxGeometry(len, 0.04, 0.025), white, x + cx, y + hy, z + cz).rotation.y = rot;
      // children walk in through the gap, not through the pickets
      const hx = rot ? 0.05 : len / 2, hz = rot ? len / 2 : 0.05;
      w.solids.push({ minX: x + cx - hx, maxX: x + cx + hx, minZ: z + cz - hz, maxZ: z + cz + hz, topY: y + 0.5 });
    }
    // a sign by the way in, and a watering can on the path
    const signTex = (() => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 128;
      const s = c.getContext("2d")!;
      s.fillStyle = "#f5e6c4"; s.fillRect(0, 0, 256, 128);
      s.strokeStyle = "#7a5232"; s.lineWidth = 8; s.strokeRect(4, 4, 248, 120);
      s.fillStyle = "#2f6f2f"; s.font = "bold 38px Comic Sans MS, Chalkboard SE, sans-serif"; s.textAlign = "center"; s.textBaseline = "middle";
      s.fillText("🌱 My Garden", 128, 46);
      s.font = "bold 26px Comic Sans MS, Chalkboard SE, sans-serif"; s.fillStyle = "#7a5232";
      s.fillText("Plant · Water · Grow", 128, 92);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    put(g, new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), WOOD, x + R + 0.25, y + 0.45, z - 0.85);
    const sign = put(g, new THREE.BoxGeometry(0.7, 0.36, 0.04), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }), x + R + 0.25, y + 0.85, z - 0.85);
    sign.rotation.y = Math.PI / 2;
    const can = new THREE.Group();
    can.position.set(x + 0.1, y, z + 0.05);
    can.rotation.y = 0.7;
    g.add(can);
    const tin = std(0x4fa3d9, 0.4);
    put(can, new THREE.CylinderGeometry(0.09, 0.1, 0.18, 12), tin, 0, 0.09, 0);
    put(can, new THREE.CylinderGeometry(0.014, 0.02, 0.22, 6), tin, 0.13, 0.15, 0).rotation.z = -0.9;
    put(can, new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI), tin, -0.02, 0.19, 0).rotation.z = 0.2;
    w.anim.push((t) => this.sway(t));
  }

  /** What one bed is doing. */
  info(i: number): BedInfo {
    const b = this.s.beds[i];
    if (!b) return { kind: null, stage: -1, canWater: false, nextIn: 0 };
    const now = gardenClock.now();
    const st = stageOf(b, now);
    return { kind: b.k, stage: st, canWater: st < 4 && b.w < st, nextIn: st < 4 ? Math.max(0, STAGE_AT[st + 1] - (now - b.p + b.b)) : 0 };
  }

  /** The bed a child at `pos` is next to (or -1). */
  bedNear(pos: THREE.Vector3, r = 0.95): number {
    let best = -1, bd = r;
    this.beds.forEach((b, i) => {
      const d = Math.hypot(pos.x - b.x, pos.z - b.z);
      if (d < bd && Math.abs(pos.y - b.y) < 1.2) { bd = d; best = i; }
    });
    return best;
  }

  /** Plant a seed: the next kind not grown yet (then round again). Returns the kind. */
  plant(i: number): number {
    const used = new Set(this.s.beds.filter((b): b is Bed => !!b).map((b) => b.k));
    const order = PLANTS.map((_, k) => k).sort((a, b) => this.s.grown[a] - this.s.grown[b] || a - b);
    const k = order.find((x) => !used.has(x)) ?? order[0];
    this.s.beds[i] = { k, p: gardenClock.now(), b: 0, w: -1 };
    this.s.seen[i] = 0;
    this.save();
    this.refresh(i);
    return k;
  }

  /** Water it: it grows halfway to its next stage straight away (once a stage). */
  water(i: number): void {
    const b = this.s.beds[i];
    if (!b) return;
    const inf = this.info(i);
    if (!inf.canWater) return;
    b.b += inf.nextIn * 0.5;
    b.w = inf.stage;
    this.save();
    this.refresh(i);
  }

  /** Pick what grew: the bed is empty again. Returns the kind, and whether it's a new one for the book. */
  pick(i: number): { kind: number; first: boolean } | null {
    const b = this.s.beds[i];
    if (!b || this.info(i).stage < 4) return null;
    const first = this.s.grown[b.k] === 0;
    this.s.grown[b.k]++;
    this.s.beds[i] = null;
    this.save();
    this.refresh(i);
    return { kind: b.k, first };
  }

  /** How many kinds have been grown (the garden book). */
  get kindsGrown(): number { return this.s.grown.filter((n) => n > 0).length; }

  /** The child came to look: remember what they saw (for "your garden grew while you were away"). */
  saw(): void {
    let changed = false;
    this.s.beds.forEach((b, i) => {
      if (!b) return;
      const st = stageOf(b, gardenClock.now());
      if (st !== this.s.seen[i]) { this.s.seen[i] = st; changed = true; }
    });
    if (changed) this.save();
  }

  /** Once a second: beds that grew since last time (they're rebuilt; the caller can cheer). */
  update(dt: number): number[] {
    this.check -= dt;
    if (this.check > 0) return [];
    this.check = 1;
    this.s = load(); // (another tab, or the test clock, may have moved things on)
    const grew: number[] = [];
    for (let i = 0; i < 4; i++) {
      const inf = this.info(i);
      const key = inf.kind === null ? -1 : inf.stage * 10 + (inf.canWater ? 1 : 0);
      if (key === this.shown[i]) continue;
      if (this.shown[i] !== -2 && inf.kind !== null && Math.floor(this.shown[i] / 10) < inf.stage && this.shown[i] >= 0) grew.push(i);
      this.refresh(i);
    }
    return grew;
  }

  private refresh(i: number): void {
    const inf = this.info(i);
    const h = this.holders[i];
    for (const c of [...h.children]) {
      h.remove(c);
      c.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    if (inf.kind !== null) h.add(plantModel(inf.kind, inf.stage));
    this.shown[i] = inf.kind === null ? -1 : inf.stage * 10 + (inf.canWater ? 1 : 0);
    const old = this.hints[i];
    if (old) { this.root.remove(old); old.material.dispose(); this.hints[i] = null; }
    const icon = inf.kind === null ? "" : inf.stage >= 4 ? "✨" : inf.canWater ? "💧" : "";
    if (icon) {
      const sp = hint(icon);
      const b = this.beds[i];
      sp.position.set(b.x, b.y + (inf.stage >= 3 ? (inf.kind === 0 ? 1.45 : 0.85) : 0.6), b.z);
      sp.userData.baseY = sp.position.y;
      this.root.add(sp);
      this.hints[i] = sp;
    }
  }

  private sway(t: number): void {
    this.holders.forEach((h, i) => {
      const p = h.children[0];
      if (p) { p.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.04; p.rotation.x = Math.sin(t * 1.1 + i) * 0.03; }
      const sp = this.hints[i];
      if (sp) sp.position.y = sp.userData.baseY + Math.sin(t * 2.5 + i) * 0.06;
    });
  }

  private save(): void {
    storage.set(KEY, this.s);
  }
}

export function buildGarden(w: CastleWorld, x: number, z: number, y: number): GardenPlot {
  return new GardenPlot(w, x, z, y);
}
