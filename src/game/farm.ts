/**
 * farm.ts — a little farmyard.
 *
 * The hen house: a wooden coop on legs with a ramp and nest boxes, and hens (plus a rooster on the
 * roof) wandering round it. They walk with that funny chicken head-bob, peck, scratch, and hurry
 * away from a kid who runs right at them. A kid can:
 *   - scatter grain from the bucket: the hens come running and peck it all up,
 *   - find the eggs the hens have laid round the yard (in the nest box, the hay, under the coop…)
 *     and put them in the basket,
 *   - and then hear "peep peep": an egg in the nest box hatches into a fluffy chick that follows
 *     its mother.
 *
 * The goat pen: a fence, a hay rack and a big wooden spool to climb. A kid goat bounces about, and
 * a kid can give it hay, brush it, and play: it leaps up on the spool and does a happy twisty jump.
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

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Weathered planks. */
function planks(base: string, line: string): THREE.CanvasTexture {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `rgba(0,0,0,${0.03 + ((i * 37) % 7) / 90})`;
      x.fillRect(0, i * 16, 128, 16);
      x.fillStyle = line; x.fillRect(0, i * 16, 128, 1.5);
      for (let k = 0; k < 6; k++) { x.fillStyle = "rgba(60,30,10,0.12)"; x.fillRect((i * 53 + k * 29) % 128, i * 16 + 3 + (k % 3) * 4, 18 + k * 3, 1); }
    }
  });
}

/** Straw / hay. */
function strawTex(): THREE.CanvasTexture {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = "#d9b860"; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      const px = (i * 73) % 128, py = (i * 41 + (i >> 3) * 7) % 128, a = ((i * 17) % 40) / 40 * Math.PI;
      x.strokeStyle = ["#f0d888", "#b8913a", "#e6c96e", "#a07a2a"][i % 4];
      x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 12, py + Math.sin(a) * 12); x.stroke();
    }
  });
}

/** Overlapping feather scallops: a colour map with soft variation, and a bump map to match. */
function featherTex(base: string, edge: string, bump = false): THREE.CanvasTexture {
  return canvasTex(64, 64, (x) => {
    x.fillStyle = bump ? "#808080" : base; x.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 7; col++) {
        const cx = col * 10 + (row % 2) * 5, cy = row * 8;
        const g = x.createRadialGradient(cx, cy - 3, 1, cx, cy, 7);
        if (bump) { g.addColorStop(0, "#c0c0c0"); g.addColorStop(0.8, "#909090"); g.addColorStop(1, "#404040"); }
        else { g.addColorStop(0, base); g.addColorStop(0.75, base); g.addColorStop(1, edge); }
        x.fillStyle = g;
        x.beginPath(); x.ellipse(cx, cy, 6, 7, 0, 0, Math.PI); x.fill();
      }
    }
  }, !bump);
}

// ── a hen ─────────────────────────────────────────────────────────────────

type Breed = "white" | "brown" | "black" | "rooster";
const BREED: Record<Breed, [string, string]> = {
  white: ["#f5f1e6", "#d8d0bc"], brown: ["#a4552a", "#6e3216"], black: ["#2b2c33", "#14151a"], rooster: ["#c0622a", "#7a2e12"],
};
const featherBump = featherTex("", "", true);

export interface HenModel {
  root: THREE.Group;
  body: THREE.Group;
  neck: THREE.Group;
  legs: THREE.Group[];
  wings: THREE.Mesh[];
}

function makeHen(breed: Breed): HenModel {
  const [base, edge] = BREED[breed];
  const map = featherTex(base, edge);
  map.repeat.set(3, 3);
  const feathers = new THREE.MeshStandardMaterial({ map, bumpMap: featherBump, bumpScale: 0.6, roughness: breed === "black" ? 0.45 : 0.85, metalness: breed === "black" ? 0.15 : 0 });
  const red = std(0xd8231f, 0.55), yellow = std(0xe8b43a, 0.6), eye = std(0x1a1008, 0.2);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.2;
  root.add(body);
  const trunk = put(body, new THREE.SphereGeometry(0.12, 18, 14), feathers, 0, 0, 0);
  trunk.scale.set(0.95, 0.92, 1.3);
  // a fuller breast, a fluffy bottom
  put(body, new THREE.SphereGeometry(0.085, 14, 10), feathers, 0, -0.02, 0.08);
  put(body, new THREE.SphereGeometry(0.08, 12, 10), feathers, 0, -0.03, -0.11);
  // tail feathers fanned up at the back (a rooster's long and curved, shiny green-black)
  const tailM = breed === "rooster" ? std(0x14301e, 0.3, { metalness: 0.35 }) : feathers;
  for (let i = -2; i <= 2; i++) {
    const long = breed === "rooster" ? 1.9 : 1;
    // each feather a slim, pointed blade, fanned and tipped back
    const t = put(body, new THREE.SphereGeometry(0.04, 10, 8), tailM, i * 0.014, 0.1 + 0.03 * long, -0.16 - 0.02 * long);
    t.scale.set(0.22, 1.5 * long, 0.55);
    t.rotation.set(-0.45 - (breed === "rooster" ? 0.55 : 0) - Math.abs(i) * 0.08, 0, i * 0.18);
  }
  // wings folded on the sides (they flap when a hen hurries)
  const wings: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const w = put(body, new THREE.SphereGeometry(0.09, 12, 10), feathers, s * 0.1, 0.01, -0.01);
    w.scale.set(0.3, 0.7, 1.15);
    w.rotation.x = -0.15;
    wings.push(w);
  }
  // neck and head
  const neck = new THREE.Group();
  neck.position.set(0, 0.06, 0.1);
  body.add(neck);
  const nk = put(neck, new THREE.CylinderGeometry(0.035, 0.05, 0.12, 10), feathers, 0, 0.05, 0.01);
  nk.rotation.x = 0.25;
  const head = new THREE.Group();
  head.position.set(0, 0.12, 0.03);
  neck.add(head);
  put(head, new THREE.SphereGeometry(0.045, 14, 12), feathers, 0, 0, 0);
  const beak = put(head, new THREE.ConeGeometry(0.014, 0.04, 8), yellow, 0, -0.005, 0.055);
  beak.rotation.x = Math.PI / 2 + 0.25;
  // the comb (a rooster's is big), the wattles under the beak
  const cs = breed === "rooster" ? 1.6 : 1;
  for (let i = 0; i < 4; i++) put(head, new THREE.SphereGeometry(0.014 * cs, 8, 6), red, 0, 0.042 + Math.sin(i * 1.1) * 0.006 * cs, 0.028 - i * 0.016);
  for (const s of [-1, 1]) { const wt = put(head, new THREE.SphereGeometry(0.011 * cs, 8, 6), red, s * 0.008, -0.04, 0.035); wt.scale.y = 1.6; }
  for (const s of [-1, 1]) put(head, new THREE.SphereGeometry(0.008, 8, 6), eye, s * 0.036, 0.01, 0.02, false);
  // legs: yellow, scaly, three toes forward
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.045, 0.12, 0);
    root.add(leg);
    put(leg, new THREE.CylinderGeometry(0.012, 0.01, 0.12, 6), yellow, 0, -0.06, 0);
    for (const a of [-0.5, 0, 0.5]) {
      const toe = put(leg, new THREE.BoxGeometry(0.008, 0.006, 0.045), yellow, Math.sin(a) * 0.012, -0.118, Math.cos(a) * 0.02);
      toe.rotation.y = a;
    }
    legs.push(leg);
  }
  return { root, body, neck, legs, wings };
}

/** A fluffy yellow chick. */
function makeChick(): HenModel {
  const fluff = new THREE.MeshStandardMaterial({ color: 0xffde59, roughness: 1, bumpMap: featherBump, bumpScale: 0.3 });
  const orange = std(0xf09a1a, 0.6), eye = std(0x111111, 0.2);
  const root = new THREE.Group(), body = new THREE.Group();
  body.position.y = 0.055;
  root.add(body);
  put(body, new THREE.SphereGeometry(0.04, 12, 10), fluff, 0, 0, 0).scale.set(1, 0.95, 1.1);
  const wings: THREE.Mesh[] = [];
  for (const s of [-1, 1]) { const w = put(body, new THREE.SphereGeometry(0.018, 8, 6), fluff, s * 0.036, 0, -0.005); w.scale.set(0.4, 0.8, 1.2); wings.push(w); }
  const neck = new THREE.Group();
  neck.position.set(0, 0.02, 0.025);
  body.add(neck);
  put(neck, new THREE.SphereGeometry(0.026, 12, 10), fluff, 0, 0.02, 0.005);
  const bk = put(neck, new THREE.ConeGeometry(0.007, 0.016, 6), orange, 0, 0.018, 0.032);
  bk.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) put(neck, new THREE.SphereGeometry(0.005, 6, 5), eye, s * 0.018, 0.027, 0.018, false);
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.015, 0.03, 0);
    root.add(leg);
    put(leg, new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5), orange, 0, -0.015, 0, false);
    put(leg, new THREE.BoxGeometry(0.014, 0.003, 0.016), orange, 0, -0.03, 0.005, false);
    legs.push(leg);
  }
  return { root, body, neck, legs, wings };
}

// ── the hen house ──────────────────────────────────────────────────────────

type HenMode = "idle" | "walk" | "peck" | "scratch" | "hurry" | "grain" | "roost";
interface Hen {
  m: HenModel;
  mode: HenMode;
  t: number;
  goal: THREE.Vector2;
  heading: number;
  phase: number;
  speed: number;
  chick: boolean;
  /** A chick's mother. */
  mum?: Hen;
}

export interface HenHouse {
  centre: THREE.Vector3;
  /** The grain bucket. */
  bucket: THREE.Vector3;
  /** The nest box (where a chick hatches). */
  nest: THREE.Vector3;
  /** Eggs still to find (index, where). */
  readonly eggs: { i: number; at: THREE.Vector3 }[];
  /** Eggs found this round (of 3). */
  readonly found: number;
  /** An egg in the nest box is about to hatch. */
  readonly hatchReady: boolean;
  readonly chicks: number;
  /** Grain left on the ground. */
  readonly grain: number;
  scatter(at: THREE.Vector3): void;
  /** Pick up egg i: returns how many of the round's three are found. */
  pick(i: number): number;
  hatch(): boolean;
  update(dt: number, kids: THREE.Vector3[]): { cluck: boolean; peep: boolean; laid: boolean };
  /** Hens (for tests). */
  readonly hens: { at: number[]; mode: string; chick: boolean }[];
}

export function buildHenHouse(w: CastleWorld, x: number, z: number, y: number, ground: (x: number, z: number) => number): HenHouse {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const wallTex = planks("#b5793f", "#6b4220");
  wallTex.repeat.set(1.5, 1);
  const wall = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 });
  const trim = std(0xf3ead8, 0.7), post = std(0x6e4a2a, 0.9);
  const roofTex = canvasTex(64, 64, (c) => {
    c.fillStyle = "#9c2f22"; c.fillRect(0, 0, 64, 64);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { c.fillStyle = `rgba(0,0,0,${0.06 + ((r * 5 + k * 3) % 4) * 0.04})`; c.fillRect(k * 8 + (r % 2) * 4, r * 8, 7, 7); }
  });
  roofTex.repeat.set(2, 2);
  const roofM = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.75 });
  const straw = strawTex();
  const strawM = new THREE.MeshStandardMaterial({ map: straw, roughness: 1 });

  // the house, up on legs (facing +z), with its nest box on the east side
  const HW = 0.65, HD = 0.5, FLOOR = 0.5, WALLH = 0.6;
  for (const [lx, lz] of [[-HW + 0.05, -HD + 0.05], [HW - 0.05, -HD + 0.05], [-HW + 0.05, HD - 0.05], [HW - 0.05, HD - 0.05]]) put(g, new THREE.BoxGeometry(0.07, FLOOR, 0.07), post, lx, FLOOR / 2, lz);
  put(g, new THREE.BoxGeometry(HW * 2, 0.05, HD * 2), post, 0, FLOOR, 0);
  put(g, new THREE.BoxGeometry(HW * 2, WALLH, HD * 2), wall, 0, FLOOR + WALLH / 2 + 0.025, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) put(g, new THREE.BoxGeometry(0.05, WALLH, 0.05), trim, s * HW, FLOOR + WALLH / 2 + 0.025, t * HD);
  // a little pop door and a window
  put(g, new THREE.BoxGeometry(0.2, 0.24, 0.01), std(0x2a170a, 1), -0.25, FLOOR + 0.15, HD + 0.006, false);
  put(g, new THREE.BoxGeometry(0.24, 0.03, 0.02), trim, -0.25, FLOOR + 0.285, HD + 0.01);
  put(g, new THREE.BoxGeometry(0.2, 0.16, 0.01), std(0x3a5060, 0.2, { metalness: 0.2 }), 0.25, FLOOR + 0.38, HD + 0.006, false);
  for (const [w2, h2, dy, dx] of [[0.24, 0.025, 0.09, 0], [0.24, 0.025, -0.09, 0], [0.025, 0.2, 0, 0.11], [0.025, 0.2, 0, -0.11], [0.02, 0.18, 0, 0]] as const) put(g, new THREE.BoxGeometry(w2, h2, 0.02), trim, 0.25 + dx, FLOOR + 0.38 + dy, HD + 0.012);
  // a gable roof
  const RISE = 0.38, slope = Math.hypot(HD + 0.15, RISE);
  for (const s of [-1, 1]) {
    const r = put(g, new THREE.BoxGeometry(HW * 2 + 0.25, 0.04, slope), roofM, 0, FLOOR + WALLH + RISE / 2 + 0.03, s * (HD + 0.15) / 2);
    r.rotation.x = s * Math.atan2(RISE, HD + 0.15);
  }
  const gable = new THREE.Shape();
  gable.moveTo(-HD, 0); gable.lineTo(HD, 0); gable.lineTo(0, RISE); gable.closePath();
  for (const s of [-1, 1]) { const gm = put(g, new THREE.ShapeGeometry(gable), wall, s * HW, FLOOR + WALLH + 0.025, 0); gm.rotation.y = Math.PI / 2; (gm.material as THREE.Material).side = THREE.DoubleSide; }
  put(g, new THREE.BoxGeometry(HW * 2 + 0.3, 0.05, 0.05), trim, 0, FLOOR + WALLH + RISE + 0.05, 0);
  // the ramp down from the pop door, with slats
  const ramp = new THREE.Group();
  ramp.position.set(-0.25, FLOOR / 2, HD + 0.36);
  ramp.rotation.x = Math.atan2(FLOOR, 0.72);
  put(ramp, new THREE.BoxGeometry(0.22, 0.025, Math.hypot(FLOOR, 0.72)), wall, 0, 0, 0);
  for (let i = -3; i <= 3; i++) put(ramp, new THREE.BoxGeometry(0.22, 0.02, 0.02), post, 0, 0.02, i * 0.12);
  g.add(ramp);
  // the nest box: a lean-to on the east side, open in front, three straw nests
  const NX = HW + 0.2;
  put(g, new THREE.BoxGeometry(0.4, 0.3, HD * 1.7), wall, NX, FLOOR + 0.17, 0);
  put(g, new THREE.BoxGeometry(0.46, 0.035, HD * 1.8), roofM, NX + 0.02, FLOOR + 0.35, 0).rotation.z = -0.3;
  for (let i = 0; i < 3; i++) {
    const nz = (i - 1) * 0.28;
    put(g, new THREE.BoxGeometry(0.02, 0.2, 0.02), post, NX + 0.2, FLOOR + 0.13, nz + 0.14);
    const ns = put(g, new THREE.CylinderGeometry(0.1, 0.08, 0.06, 12), strawM, NX + 0.08, FLOOR + 0.06, nz);
    ns.scale.z = 0.9;
  }
  // a front lip so you can see in
  put(g, new THREE.BoxGeometry(0.03, 0.1, HD * 1.7), post, NX + 0.2, FLOOR + 0.06, 0);
  w.solids.push({ minX: x - HW, maxX: x + NX + 0.22, minZ: z - HD, maxZ: z + HD, topY: y + FLOOR + WALLH + RISE });

  // round the yard: a hay bale, a water trough, the grain bucket, the egg basket on a crate, a sign
  const bale = put(g, new THREE.BoxGeometry(0.8, 0.4, 0.45), strawM, -1.35, 0.2, -0.2);
  void bale;
  w.solids.push({ minX: x - 1.75, maxX: x - 0.95, minZ: z - 0.43, maxZ: z + 0.03, topY: y + 0.4 });
  const zinc = std(0xa8b0b6, 0.35, { metalness: 0.75 });
  put(g, new THREE.BoxGeometry(0.6, 0.16, 0.22), zinc, 1.0, 0.08, 1.15);
  put(g, new THREE.BoxGeometry(0.56, 0.01, 0.18), new THREE.MeshStandardMaterial({ color: 0x5f8fa8, roughness: 0.05, metalness: 0.1 }), 1.0, 0.15, 1.15, false);
  const BX = -1.05, BZ = 0.75;
  put(g, new THREE.CylinderGeometry(0.13, 0.11, 0.26, 16, 1, true), zinc, BX, 0.13, BZ).material = zinc;
  put(g, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), zinc, BX, 0.01, BZ);
  put(g, new THREE.CylinderGeometry(0.125, 0.125, 0.02, 16), std(0xe2c25a, 1), BX, 0.24, BZ, false);
  const handle = put(g, new THREE.TorusGeometry(0.13, 0.008, 6, 16, Math.PI), zinc, BX, 0.26, BZ);
  handle.rotation.y = Math.PI / 2;
  // the crate and basket
  const CX = -1.55, CZ = 0.55;
  put(g, new THREE.BoxGeometry(0.4, 0.3, 0.35), wall, CX, 0.15, CZ);
  w.solids.push({ minX: x + CX - 0.2, maxX: x + CX + 0.2, minZ: z + CZ - 0.18, maxZ: z + CZ + 0.18, topY: y + 0.3 });
  const wicker = new THREE.MeshStandardMaterial({ map: canvasTex(32, 32, (c) => { c.fillStyle = "#b07a3a"; c.fillRect(0, 0, 32, 32); for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? "#8a5a22" : "#d0a060"; c.fillRect(i * 4, k * 4, 4, 3); } }), roughness: 0.9, side: THREE.DoubleSide });
  put(g, new THREE.CylinderGeometry(0.15, 0.11, 0.12, 16, 1, true), wicker, CX, 0.36, CZ);
  put(g, new THREE.CylinderGeometry(0.11, 0.11, 0.01, 16), wicker, CX, 0.305, CZ);
  const bh = put(g, new THREE.TorusGeometry(0.15, 0.012, 6, 20, Math.PI), wicker, CX, 0.42, CZ);
  bh.rotation.y = Math.PI / 2;
  // the sign
  const sign = canvasTex(256, 96, (c) => {
    c.fillStyle = "#fff6e0"; c.fillRect(0, 0, 256, 96);
    c.strokeStyle = "#9c2f22"; c.lineWidth = 8; c.strokeRect(4, 4, 248, 88);
    c.fillStyle = "#7a2a1a"; c.font = `bold 38px ${UI_FONT}`; c.textAlign = "center"; c.fillText("HENS 🐔", 128, 48);
    c.font = `bold 19px ${UI_FONT}`; c.fillStyle = "#6b4220"; c.fillText("feed us · find our eggs", 128, 80);
  });
  sign.wrapS = sign.wrapT = THREE.ClampToEdgeWrapping;
  const sg = new THREE.Group();
  sg.position.set(1.4, 0, -0.1);
  sg.rotation.y = -0.5;
  put(sg, new THREE.BoxGeometry(0.05, 0.9, 0.05), post, 0, 0.45, 0);
  put(sg, new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.9, side: THREE.DoubleSide }), 0, 0.85, 0.03, false);
  g.add(sg);

  // eggs: three hidden each round, in spots round the yard
  const SPOTS: [number, number, number][] = [
    [NX + 0.08, FLOOR + 0.1, -0.28],   // in a nest box
    [-1.5, 0.42, -0.25],               // on top of the hay bale
    [0.3, 0.03, 0.4],                  // just under the front of the coop
    [1.25, 0.03, 1.42],                // by the water trough
    [-0.6, 0.03, -1.0],                // round the back
    [1.55, 0.03, 0.15],                // by the sign post
    [-1.1, 0.03, -0.55],               // tucked behind the bale
    [NX + 0.08, FLOOR + 0.1, 0.28],    // in another nest box
  ];
  const shell = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 });
  const EGG_COLORS = [0xf3e7d3, 0xc98f5a, 0xb9d6c8, 0xf8f6f0, 0xd9a877];
  const eggGeo = new THREE.SphereGeometry(0.03, 14, 10);
  eggGeo.scale(1, 1.3, 1);
  const eggs = SPOTS.map(([ex, ey, ez], i) => {
    const m = put(g, eggGeo, shell(EGG_COLORS[i % EGG_COLORS.length]), ex, ey + 0.012, ez, false);
    m.visible = false;
    return m;
  });
  // eggs in the basket (they pile up)
  const basketEggs = Array.from({ length: 6 }, (_, i) => {
    const a = i * 2.4;
    const m = put(g, eggGeo, shell(EGG_COLORS[i % EGG_COLORS.length]), CX + Math.cos(a) * 0.06 * (i ? 1 : 0), 0.34 + (i > 3 ? 0.03 : 0), CZ + Math.sin(a) * 0.06 * (i ? 1 : 0), false);
    m.rotation.z = 1.3;
    m.visible = false;
    return m;
  });
  // the hatching egg in the middle nest
  const hatchEgg = new THREE.Group();
  hatchEgg.position.set(NX + 0.08, FLOOR + 0.11, 0);
  const halfTop = put(hatchEgg, new THREE.SphereGeometry(0.03, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shell(0xf3e7d3), 0, 0.005, 0, false);
  halfTop.scale.y = 1.3;
  const halfBot = put(hatchEgg, new THREE.SphereGeometry(0.03, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell(0xf3e7d3), 0, 0, 0, false);
  halfBot.scale.y = 1.3;
  hatchEgg.visible = false;
  g.add(hatchEgg);

  // the hens and the rooster (they go round these: local x0, x1, z0, z1)
  const BLOCKS: [number, number, number, number][] = [[-1.75, -0.95, -0.43, 0.03], [-1.75, -1.35, 0.37, 0.73], [0.7, 1.3, 1.04, 1.26], [BX - 0.13, BX + 0.13, BZ - 0.13, BZ + 0.13], [-0.36, -0.14, HD, HD + 0.72]];
  const hens: Hen[] = [];
  const R = 2.6;
  const home = new THREE.Vector2(x, z + 0.4);
  const inYard = (v: THREE.Vector2) => {
    const d = v.clone().sub(home);
    if (d.length() > R) v.copy(home).addScaledVector(d.normalize(), R);
    // keep out of the house, bale and crate
    const lx = v.x - x, lz = v.y - z;
    if (lx > -HW - 0.15 && lx < NX + 0.35 && lz > -HD - 0.15 && lz < HD + 0.15) v.y = z + HD + 0.25;
    if (lx > -1.85 && lx < -0.85 && lz > -0.55 && lz < 0.85) v.x = x - 0.7;
    return v;
  };
  const pick = () => inYard(new THREE.Vector2(home.x + (Math.random() - 0.5) * 2 * R, home.y + (Math.random() - 0.5) * 2 * R));
  const addHen = (m: HenModel, at: THREE.Vector2, chick: boolean, mum?: Hen) => {
    m.root.position.set(at.x, ground(at.x, at.y), at.y);
    w.group.add(m.root);
    const h: Hen = { m, mode: "idle", t: Math.random() * 2, goal: at.clone(), heading: Math.random() * 6, phase: Math.random() * 6, speed: 0, chick, mum };
    hens.push(h);
    return h;
  };
  (["white", "brown", "black", "brown", "white"] as Breed[]).forEach((b, i) => addHen(makeHen(b), new THREE.Vector2(x + Math.cos(i * 1.3) * 1.6, z + 1.0 + Math.sin(i * 1.3) * 1.2), false));
  // the rooster keeps watch from the roof ridge
  const rooster = makeHen("rooster");
  rooster.root.scale.setScalar(1.25);
  rooster.root.position.set(0.15, FLOOR + WALLH + RISE + 0.07, 0);
  rooster.root.rotation.y = 0.6;
  g.add(rooster.root);

  // grain on the ground
  const grainGeo = new THREE.SphereGeometry(0.012, 5, 4);
  const grainM = std(0xe8c14a, 0.8);
  const grains: THREE.Mesh[] = [];
  let found = 0, round: number[] = [], hatchReady = false, chicks = 0, layT = 0, time = 0, cluckT = 3, crowT = 6;
  const newRound = () => {
    const order = SPOTS.map((_, i) => i).sort(() => Math.random() - 0.5);
    round = order.slice(0, 3);
    for (const [i, e] of eggs.entries()) e.visible = round.includes(i);
    found = 0;
  };
  newRound();
  const tmp = new THREE.Vector2();

  return {
    centre: new THREE.Vector3(x, y, z),
    bucket: new THREE.Vector3(x + BX, y + 0.2, z + BZ),
    nest: new THREE.Vector3(x + NX + 0.08, y + FLOOR + 0.1, z),
    get eggs() { return round.filter((i) => eggs[i].visible).map((i) => ({ i, at: eggs[i].getWorldPosition(new THREE.Vector3()) })); },
    get found() { return found; },
    get hatchReady() { return hatchReady; },
    get chicks() { return chicks; },
    get grain() { return grains.length; },
    get hens() { return hens.map((h) => ({ at: h.m.root.position.toArray(), mode: h.mode, chick: h.chick })); },
    scatter(at: THREE.Vector3) {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.55;
        const gx = at.x + Math.cos(a) * r, gz = at.z + Math.sin(a) * r;
        const m = put(w.group, grainGeo, grainM, gx, ground(gx, gz) + 0.008, gz, false);
        grains.push(m);
      }
      // everyone comes running
      for (const h of hens) if (!h.chick || Math.random() < 0.8) { h.mode = "grain"; h.t = 12; }
    },
    pick(i: number) {
      if (!eggs[i].visible) return found;
      eggs[i].visible = false;
      basketEggs[Math.min(found, 5)].visible = true;
      found++;
      if (found >= 3) {
        // one egg in the nest box is warm… it's going to hatch
        if (chicks < 3) { hatchReady = true; hatchEgg.visible = true; }
        layT = 25;
      }
      return found;
    },
    hatch() {
      if (!hatchReady) return false;
      hatchReady = false;
      hatchEgg.visible = false;
      chicks++;
      // the chick hops out of the nest box to its mother
      const mum = hens.find((h) => !h.chick && h.mode !== "roost") ?? hens[0];
      const c = makeChick();
      const at = new THREE.Vector2(x + NX + 0.45, z + 0.1);
      const ch = addHen(c, at, true, mum);
      ch.mode = "hurry";
      ch.t = 2;
      return true;
    },
    update(dt: number, kids: THREE.Vector3[]) {
      time += dt;
      let cluck = false, peep = false, laid = false;
      // the hatching egg wobbles and peeps
      if (hatchReady) {
        hatchEgg.rotation.z = Math.sin(time * 14) * 0.25 * (Math.sin(time * 1.7) > 0.3 ? 1 : 0);
        halfTop.position.y = 0.005;
        if (Math.sin(time * 1.7) > 0.95) peep = true;
      }
      // the hens lay more eggs a while after a round is found
      if (layT > 0) { layT -= dt; if (layT <= 0) { newRound(); for (const b of basketEggs) b.visible = false; laid = true; } }
      // the rooster turns his head about, and crows now and then
      crowT -= dt;
      rooster.neck.rotation.y = Math.sin(time * 0.7) * 0.6;
      rooster.neck.rotation.x = crowT < 0.6 && crowT > 0 ? -0.6 : 0;
      if (crowT <= 0) crowT = 14 + Math.random() * 10;

      for (const h of hens) {
        const p = h.m.root.position;
        h.t -= dt;
        // a kid running right up makes a hen hurry off, wings flapping
        if (!h.chick && h.mode !== "grain") for (const k of kids) {
          const d = Math.hypot(k.x - p.x, k.z - p.z);
          if (d < 0.8 && Math.abs(k.y - p.y) < 1.2 && h.mode !== "hurry") {
            const ax = p.x - k.x, az = p.z - k.z, l = Math.hypot(ax, az) || 1;
            h.goal = inYard(tmp.set(p.x + (ax / l) * 1.5, p.z + (az / l) * 1.5).clone());
            h.mode = "hurry"; h.t = 2.5;
            cluck = true;
          }
        }
        // chicks keep close to their mum
        if (h.chick && h.mum && h.mode !== "grain") {
          const mp = h.mum.m.root.position;
          const d = Math.hypot(mp.x - p.x, mp.z - p.z);
          if (d > 0.45) { h.goal.set(mp.x - Math.sin(h.mum.heading) * 0.3 + Math.sin(h.phase) * 0.15, mp.z - Math.cos(h.mum.heading) * 0.3 + Math.cos(h.phase) * 0.15); h.mode = d > 1.2 ? "hurry" : "walk"; }
        }
        // off to the grain
        if (h.mode === "grain") {
          if (!grains.length || h.t <= 0) { h.mode = "idle"; h.t = 1; }
          else {
            let best = grains[0], bd = Infinity;
            for (const gr of grains) { const d = (gr.position.x - p.x) ** 2 + (gr.position.z - p.z) ** 2; if (d < bd) { bd = d; best = gr; } }
            h.goal.set(best.position.x, best.position.z);
            if (bd < 0.12 * 0.12 + (h.chick ? 0 : 0.01)) {
              // peck it up
              if (Math.sin(time * 9 + h.phase) > 0.9) { w.group.remove(best); grains.splice(grains.indexOf(best), 1); if (Math.random() < 0.3) cluck = true; }
            }
          }
        }
        const moving = h.mode === "walk" || h.mode === "hurry" || h.mode === "grain";
        const dx = h.goal.x - p.x, dz = h.goal.y - p.z, dist = Math.hypot(dx, dz);
        const arrived = dist < (h.mode === "grain" ? 0.1 : 0.08);
        if (moving && !arrived) {
          const want = Math.atan2(dx, dz);
          let dh = want - h.heading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          h.heading += dh * Math.min(1, dt * 6);
          const top = (h.mode === "walk" ? 0.35 : 1.1) * (h.chick ? 0.8 : 1);
          h.speed += THREE.MathUtils.clamp(top * Math.min(1, dist / 0.3) - h.speed, -3 * dt, 3 * dt);
        } else {
          h.speed = Math.max(0, h.speed - 3 * dt);
          if (moving && arrived && h.mode !== "grain") { h.mode = Math.random() < 0.5 ? "peck" : Math.random() < 0.5 ? "scratch" : "idle"; h.t = 1.5 + Math.random() * 3; }
        }
        p.x += Math.sin(h.heading) * h.speed * dt;
        p.z += Math.cos(h.heading) * h.speed * dt;
        // walk round the hay bale, the crate, the trough and the bucket (not through them)
        for (const [x0, x1, z0, z1] of BLOCKS) {
          const lx = p.x - x, lz = p.z - z, r = h.chick ? 0.05 : 0.1;
          if (lx < x0 - r || lx > x1 + r || lz < z0 - r || lz > z1 + r) continue;
          const push = [[lx - (x0 - r), -1, 0], [(x1 + r) - lx, 1, 0], [lz - (z0 - r), 0, -1], [(z1 + r) - lz, 0, 1]].sort((a, b) => a[0] - b[0])[0];
          p.x += push[1] * push[0];
          p.z += push[2] * push[0];
        }
        p.y = ground(p.x, p.z);
        h.m.root.rotation.y = h.heading;
        // what to do next
        if (h.t <= 0 && !moving) {
          if (h.chick && h.mum) { h.mode = Math.random() < 0.5 ? "peck" : "idle"; h.t = 1 + Math.random() * 2; }
          else { h.mode = "walk"; h.goal = pick(); h.t = 8; }
        } else if (h.t <= 0 && h.mode !== "grain") { h.mode = "idle"; h.t = 1; }
        // the body: walking makes the head bob forward and back and the legs step
        h.phase += dt * (h.speed > 0.05 ? 6 + h.speed * 10 : 0);
        const step = Math.sin(h.phase);
        h.m.legs[0].rotation.x = h.speed > 0.05 ? step * 0.6 : 0;
        h.m.legs[1].rotation.x = h.speed > 0.05 ? -step * 0.6 : 0;
        h.m.body.position.y = (h.chick ? 0.055 : 0.2) + (h.speed > 0.05 ? Math.abs(step) * 0.01 : 0);
        const peckDown = (h.mode === "peck" || (h.mode === "grain" && dist < 0.15)) ? Math.max(0, Math.sin(time * 9 + h.phase)) : 0;
        h.m.neck.rotation.x = peckDown * 1.3;
        h.m.neck.position.z = (h.chick ? 0.025 : 0.1) + (h.speed > 0.05 ? Math.sin(h.phase * 2) * 0.02 : 0);
        h.m.body.rotation.x = peckDown * 0.35;
        // scratching: one foot rakes back
        if (h.mode === "scratch") h.m.legs[Math.floor(time * 2) % 2].rotation.x = -Math.max(0, Math.sin(time * 12)) * 0.8;
        // looking about
        if (h.mode === "idle") h.m.neck.rotation.y = Math.sin(time * 1.3 + h.phase) * 0.7;
        else h.m.neck.rotation.y = 0;
        // hurrying hens flap
        const flap = h.mode === "hurry" ? Math.sin(time * 30) * 0.7 : 0;
        h.m.wings[0].rotation.z = -Math.abs(flap);
        h.m.wings[1].rotation.z = Math.abs(flap);
      }
      cluckT -= dt;
      if (cluckT <= 0) { cluck = true; cluckT = 4 + Math.random() * 5; }
      return { cluck, peep, laid };
    },
  };
}

// ── the goat pen ───────────────────────────────────────────────────────────

export type GoatThing = "hay" | "brush" | "play";
const GOAT_LABEL: Record<GoatThing, string> = { hay: "Give the goat some hay", brush: "Brush the goat", play: "Play with the goat" };

export interface GoatPen {
  centre: THREE.Vector3;
  /** Where the goat is now. */
  readonly goat: THREE.Vector3;
  readonly next: GoatThing;
  readonly label: string;
  readonly busy: boolean;
  /** Which of the three it's had this time round. */
  readonly had: GoatThing[];
  /** True while it's standing on the spool. */
  readonly onTop: boolean;
  give(): GoatThing;
  update(dt: number, kids: THREE.Vector3[]): { maa: boolean; allThree: boolean };
}

/** Goat coat: white with soft brown patches, and a fur bump. */
function goatCoat(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const map = canvasTex(128, 128, (c) => {
    c.fillStyle = "#f4efe4"; c.fillRect(0, 0, 128, 128);
    for (const [px, py, r] of [[30, 40, 26], [92, 80, 30], [70, 20, 14], [20, 100, 18]]) {
      const g = c.createRadialGradient(px, py, r * 0.4, px, py, r);
      g.addColorStop(0, "#8a5a32"); g.addColorStop(0.8, "#9c6a3e"); g.addColorStop(1, "rgba(156,106,62,0)");
      c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
    }
  });
  const bump = canvasTex(64, 64, (c) => {
    c.fillStyle = "#808080"; c.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 500; i++) { const px = (i * 37) % 64, py = (i * 23 + (i >> 4)) % 64; c.strokeStyle = i % 2 ? "#a8a8a8" : "#5a5a5a"; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 1, py + 5); c.stroke(); }
  }, false);
  bump.repeat.set(3, 3);
  return { map, bump };
}

function makeGoat() {
  const { map, bump } = goatCoat();
  const coat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.2, roughness: 0.95 });
  const hoof = std(0x2a2420, 0.5), nose = std(0x6a5048, 0.6), horn = std(0xc8b89a, 0.5), inner = std(0xe6b0a8, 0.8);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.42;
  root.add(body);
  const trunk = put(body, new THREE.CapsuleGeometry(0.13, 0.28, 6, 14), coat, 0, 0, 0);
  trunk.rotation.x = Math.PI / 2;
  trunk.scale.set(1, 1, 0.95);
  // legs: upper and lower, with knees, and little dark hooves
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [[-0.075, 0.17], [0.075, 0.17], [-0.075, -0.17], [0.075, -0.17]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, -0.06, lz);
    body.add(leg);
    put(leg, new THREE.CylinderGeometry(0.035, 0.028, 0.18, 8), coat, 0, -0.09, 0);
    put(leg, new THREE.CylinderGeometry(0.022, 0.02, 0.17, 8), coat, 0, -0.26, 0);
    put(leg, new THREE.CylinderGeometry(0.022, 0.025, 0.04, 8), hoof, 0, -0.355, 0);
    legs.push(leg);
  }
  // a short tail that wags
  const tail = new THREE.Group();
  tail.position.set(0, 0.07, -0.26);
  body.add(tail);
  const tl = put(tail, new THREE.SphereGeometry(0.03, 8, 6), coat, 0, 0.03, -0.01);
  tl.scale.set(0.8, 1.6, 0.8);
  // neck and head
  const neck = new THREE.Group();
  neck.position.set(0, 0.06, 0.2);
  body.add(neck);
  const nk = put(neck, new THREE.CylinderGeometry(0.06, 0.08, 0.2, 10), coat, 0, 0.08, 0.03);
  nk.rotation.x = 0.5;
  const head = new THREE.Group();
  head.position.set(0, 0.18, 0.08);
  neck.add(head);
  const skull = put(head, new THREE.SphereGeometry(0.075, 14, 12), coat, 0, 0, 0);
  skull.scale.set(0.95, 0.95, 1.1);
  const muzzle = put(head, new THREE.SphereGeometry(0.05, 12, 10), coat, 0, -0.04, 0.09);
  muzzle.scale.set(0.9, 0.85, 1.25);
  put(head, new THREE.SphereGeometry(0.03, 10, 8), nose, 0, -0.035, 0.145).scale.set(1.1, 0.7, 0.6);
  // a chin tuft
  const beard = put(head, new THREE.ConeGeometry(0.018, 0.06, 6), coat, 0, -0.1, 0.09);
  beard.rotation.x = Math.PI;
  // floppy ears sticking out sideways
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(s * 0.065, 0.025, -0.01);
    ear.rotation.z = s * -1.2;
    head.add(ear);
    put(ear, new THREE.SphereGeometry(0.04, 10, 8), coat, 0, 0.04, 0).scale.set(0.5, 1.2, 0.25);
    put(ear, new THREE.SphereGeometry(0.03, 10, 8), inner, 0, 0.04, 0.006).scale.set(0.4, 1.0, 0.15);
  }
  // little horn buds
  for (const s of [-1, 1]) { const hb = put(head, new THREE.ConeGeometry(0.014, 0.045, 8), horn, s * 0.03, 0.075, -0.015); hb.rotation.x = -0.4; }
  // eyes: gold with a goat's sideways pupil
  const eyeTex = canvasTex(32, 32, (c) => { c.fillStyle = "#d8a83a"; c.fillRect(0, 0, 32, 32); c.fillStyle = "#111"; c.beginPath(); c.ellipse(16, 16, 10, 3.5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(255,255,255,0.8)"; c.beginPath(); c.arc(11, 11, 2.5, 0, Math.PI * 2); c.fill(); });
  eyeTex.wrapS = eyeTex.wrapT = THREE.ClampToEdgeWrapping;
  const eyeM = new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.15 });
  const lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = put(head, new THREE.SphereGeometry(0.018, 12, 10), eyeM, s * 0.058, 0.02, 0.045, false);
    e.rotation.y = s * (Math.PI / 2 - 0.35);
    const lid = put(head, new THREE.SphereGeometry(0.02, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), coat, s * 0.058, 0.02, 0.045, false);
    lid.rotation.y = s * (Math.PI / 2 - 0.35);
    lid.rotation.x = Math.PI / 2;
    lid.scale.y = 0.01;
    lids.push(lid);
  }
  return { root, body, legs, neck, head, tail, lids, jaw: muzzle };
}

export function buildGoatPen(w: CastleWorld, x: number, z: number, y: number): GoatPen {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const post = std(0x7a5232, 0.9), rail = std(0x9a6c42, 0.85);
  const PW = 1.9, PD = 1.5;
  // a post-and-rail fence round three sides, with a wide way in at the front (+z)
  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.9));
    for (let i = 0; i <= n; i++) put(g, new THREE.BoxGeometry(0.07, 0.75, 0.07), post, x0 + (x1 - x0) * i / n, 0.375, z0 + (z1 - z0) * i / n);
    for (const ry of [0.35, 0.62]) {
      const r = put(g, new THREE.BoxGeometry(len, 0.06, 0.03), rail, (x0 + x1) / 2, ry, (z0 + z1) / 2);
      r.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    }
    // the fence keeps kids out of the back and sides only (they walk in at the front)
    const T = 0.06;
    w.solids.push({ minX: x + Math.min(x0, x1) - T, maxX: x + Math.max(x0, x1) + T, minZ: z + Math.min(z0, z1) - T, maxZ: z + Math.max(z0, z1) + T, topY: y + 0.75 });
  };
  fence(-PW, -PD, PW, -PD);
  fence(-PW, -PD, -PW, PD);
  fence(PW, -PD, PW, PD);
  fence(-PW, PD, -0.7, PD);
  fence(0.7, PD, PW, PD);
  // a hay rack on the back fence, with hay
  const strawM = new THREE.MeshStandardMaterial({ map: strawTex(), roughness: 1 });
  put(g, new THREE.BoxGeometry(0.8, 0.05, 0.3), post, -0.9, 0.4, -PD + 0.18);
  for (let i = 0; i < 6; i++) put(g, new THREE.BoxGeometry(0.03, 0.4, 0.03), rail, -1.25 + i * 0.14, 0.6, -PD + 0.3);
  const hay = put(g, new THREE.BoxGeometry(0.74, 0.12, 0.24), strawM, -0.9, 0.48, -PD + 0.18);
  // a big wooden cable spool to climb on (it's the goat's favourite)
  const SX = 0.95, SZ = -0.45, SH = 0.5;
  const spoolM = new THREE.MeshStandardMaterial({ map: planks("#b88a55", "#7a5232"), roughness: 0.85 });
  put(g, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 24), spoolM, SX, SH, SZ);
  put(g, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 24), spoolM, SX, 0.025, SZ);
  put(g, new THREE.CylinderGeometry(0.22, 0.22, SH, 16), spoolM, SX, SH / 2, SZ);
  // a log to hop over, and a water bucket
  const log = put(g, new THREE.CylinderGeometry(0.12, 0.13, 1.0, 12), std(0x6e4a2a, 0.95), -0.6, 0.12, 0.35);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.4;
  put(g, new THREE.CylinderGeometry(0.12, 0.1, 0.22, 14), std(0x3a7fbf, 0.5), 1.45, 0.11, 0.9);
  // the brush hangs on a post
  const brush = new THREE.Group();
  put(brush, new THREE.BoxGeometry(0.16, 0.035, 0.06), std(0xb5793f, 0.7), 0, 0, 0);
  put(brush, new THREE.BoxGeometry(0.15, 0.03, 0.05), std(0x3a2a1a, 1), 0, -0.03, 0);
  brush.position.set(PW + 0.05, 0.55, 0.8);
  brush.rotation.z = Math.PI / 2;
  g.add(brush);
  const brushHome = brush.position.clone();
  // a sign
  const sign = canvasTex(256, 96, (c) => {
    c.fillStyle = "#f2f7e8"; c.fillRect(0, 0, 256, 96);
    c.strokeStyle = "#4a7a2a"; c.lineWidth = 8; c.strokeRect(4, 4, 248, 88);
    c.fillStyle = "#2f5a1a"; c.font = `bold 36px ${UI_FONT}`; c.textAlign = "center"; c.fillText("POPPY 🐐", 128, 46);
    c.font = `bold 19px ${UI_FONT}`; c.fillStyle = "#5a4020"; c.fillText("hay · brush · play!", 128, 80);
  });
  sign.wrapS = sign.wrapT = THREE.ClampToEdgeWrapping;
  put(g, new THREE.PlaneGeometry(0.6, 0.23), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.9, side: THREE.DoubleSide }), -1.3, 0.62, PD + 0.04, false);

  const gt = makeGoat();
  g.add(gt.root);
  gt.root.position.set(0, 0, 0);
  let heading = 0, speed = 0, mode: "idle" | "walk" | "eat" | "brushed" | "toSpool" | "leap" | "top" | "down" | "pronk" | "nibble" = "idle";
  let t = 2, time = 0, hop = 0, vy = 0, nextThing: GoatThing = "hay", had: GoatThing[] = [], maaT = 5, twist = 0;
  const goal = new THREE.Vector2(0, 0);
  const randomGoal = () => goal.set((Math.random() - 0.5) * (PW * 2 - 0.7), (Math.random() - 0.5) * (PD * 2 - 0.6));
  const spoolEdge = new THREE.Vector2(SX - 0.55, SZ + 0.25);
  const world = new THREE.Vector3();
  return {
    centre: new THREE.Vector3(x, y, z),
    get goat() { return gt.root.getWorldPosition(world).clone(); },
    get next() { return nextThing; },
    get label() { return GOAT_LABEL[nextThing]; },
    get busy() { return mode === "eat" || mode === "brushed" || mode === "toSpool" || mode === "leap" || mode === "top" || mode === "down"; },
    get had() { return had.slice(); },
    get onTop() { return mode === "top" || (mode === "leap" && hop > 0.3); },
    give() {
      const s = nextThing;
      if (s === "hay") { mode = "eat"; goal.set(-0.9, -PD + 0.55); t = 5; hay.scale.y = 1; }
      else if (s === "brush") { mode = "brushed"; t = 3.5; speed = 0; }
      else { mode = "toSpool"; goal.copy(spoolEdge); t = 8; }
      if (!had.includes(s)) had.push(s);
      nextThing = s === "hay" ? "brush" : s === "brush" ? "play" : "hay";
      return s;
    },
    update(dt: number, kids: THREE.Vector3[]) {
      time += dt;
      t -= dt;
      let maa = false, allThree = false;
      const p = gt.root.position;
      // walking somewhere
      const walkTo = (fast: boolean) => {
        const dx = goal.x - p.x, dz = goal.y - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.06) { speed = 0; return true; }
        const want = Math.atan2(dx, dz);
        let dh = want - heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        heading += dh * Math.min(1, dt * 5);
        speed += THREE.MathUtils.clamp((fast ? 1.3 : 0.45) * Math.min(1, dist / 0.3) - speed, -3 * dt, 3 * dt);
        p.x += Math.sin(heading) * speed * dt;
        p.z += Math.cos(heading) * speed * dt;
        return false;
      };
      const face = (tx: number, tz: number) => {
        let dh = Math.atan2(tx - p.x, tz - p.z) - heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        heading += dh * Math.min(1, dt * 4);
      };
      gt.head.rotation.set(0, 0, 0);
      gt.lids.forEach((l) => (l.scale.y = 0.01));
      brush.position.copy(brushHome);
      brush.rotation.set(0, 0, Math.PI / 2);
      brush.scale.setScalar(1);
      const near = kids.reduce<THREE.Vector3 | null>((best, k) => {
        const lx = k.x - x, lz = k.z - z;
        if (Math.abs(lx) > PW + 1.5 || Math.abs(lz) > PD + 1.5) return best;
        return !best || Math.hypot(lx - p.x, lz - p.z) < Math.hypot(best.x - x - p.x, best.z - z - p.z) ? k : best;
      }, null);
      switch (mode) {
        case "idle":
        case "nibble":
          speed = 0;
          // a curious goat watches a kid nearby
          if (near) face(near.x - x, near.z - z);
          if (mode === "nibble") { gt.neck.rotation.x = 0.9; gt.jaw.position.x = Math.sin(time * 10) * 0.006; }
          if (t <= 0) {
            const r = Math.random();
            if (r < 0.15) { mode = "pronk"; vy = 2.2; hop = 0.001; maa = true; }
            else if (r < 0.45) { mode = "nibble"; t = 2 + Math.random() * 2; }
            else { mode = "walk"; randomGoal(); t = 6; }
          }
          break;
        case "walk":
          if (walkTo(false) || t <= 0) { mode = "idle"; t = 1 + Math.random() * 3; }
          break;
        case "pronk":
          // a happy bounce, all four feet off the ground at once
          vy -= 9.8 * dt; hop += vy * dt;
          if (hop <= 0) { hop = 0; mode = "idle"; t = 1.5; }
          break;
        case "eat":
          // trot to the hay rack and munch
          if (walkTo(true)) {
            face(-0.9, -PD);
            gt.neck.rotation.x = -0.15;
            gt.jaw.position.x = Math.sin(time * 12) * 0.008;
            hay.scale.y = Math.max(0.35, hay.scale.y - dt * 0.1);
            if (t <= 0) { mode = "idle"; t = 2; maa = true; }
          } else t = Math.max(t, 3);
          break;
        case "brushed":
          // stands still, eyes half shut, tail wagging; the brush strokes along its back
          speed = 0;
          gt.lids.forEach((l) => (l.scale.y = 0.75));
          gt.head.rotation.z = Math.sin(time * 2) * 0.12;
          // the brush strokes along the top of its back, nose to tail
          {
            const stroke = Math.sin(time * 6) * 0.16;
            brush.position.set(p.x + Math.sin(heading) * stroke, 0.6 + hop, p.z + Math.cos(heading) * stroke);
            brush.rotation.set(0, heading + Math.PI / 2, 0);
            brush.scale.setScalar(1.4);
          }
          if (t <= 0) { mode = "idle"; t = 2; maa = true; }
          break;
        case "toSpool":
          if (walkTo(true) || t <= 0) { mode = "leap"; vy = 3.4; hop = 0.001; face(SX, SZ); }
          break;
        case "leap": {
          // up and over onto the spool top
          vy -= 9.8 * dt;
          hop = Math.max(0, hop + vy * dt);
          const tx = SX - p.x, tz = SZ - p.z, d = Math.hypot(tx, tz);
          if (d > 0.05) { p.x += (tx / d) * Math.min(d, 1.2 * dt); p.z += (tz / d) * Math.min(d, 1.2 * dt); }
          if (vy < 0 && hop <= SH + 0.025 && d < 0.2) { hop = SH + 0.025; mode = "top"; t = 3; twist = 0; maa = true; }
          else if (vy < 0 && hop <= 0) { hop = 0; mode = "idle"; t = 1; }
          break;
        }
        case "top":
          // king of the castle! a twisty jump, then a look round
          if (twist === 0 && t < 2.4) { twist = 0.001; vy = 2.4; }
          if (twist > 0) {
            vy -= 9.8 * dt;
            hop += vy * dt;
            twist += dt;
            gt.body.rotation.z = Math.sin(twist * 9) * 0.5;
            if (hop <= SH + 0.025) { hop = SH + 0.025; twist = -1; gt.body.rotation.z = 0; }
          }
          heading += dt * 0.6;
          if (t <= 0) { mode = "down"; vy = 2; goal.set(SX - 0.8, SZ + 0.6); }
          break;
        case "down": {
          vy -= 9.8 * dt;
          hop = Math.max(0, hop + vy * dt);
          const tx = goal.x - p.x, tz = goal.y - p.z, d = Math.hypot(tx, tz);
          if (d > 0.05) { p.x += (tx / d) * Math.min(d, 1.6 * dt); p.z += (tz / d) * Math.min(d, 1.6 * dt); heading = Math.atan2(tx, tz); }
          if (hop <= 0) {
            hop = 0; mode = "idle"; t = 2;
            if (had.length === 3) { allThree = true; had = []; }
          }
          break;
        }
      }
      if (mode !== "nibble" && mode !== "eat") gt.neck.rotation.x = 0;
      if (mode !== "top") gt.body.rotation.z = 0;
      // stay in the pen
      p.x = THREE.MathUtils.clamp(p.x, -PW + 0.3, PW - 0.3);
      p.z = THREE.MathUtils.clamp(p.z, -PD + 0.3, PD - 0.3);
      p.y = hop;
      gt.root.rotation.y = heading;
      // legs: a walking trot, or tucked up in a jump
      const air = hop > 0.02 && mode !== "top";
      const ph = time * (4 + speed * 9);
      gt.legs.forEach((l, i) => { l.rotation.x = air ? (i < 2 ? -0.5 : 0.5) : speed > 0.05 ? Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : 0; });
      gt.tail.rotation.x = Math.sin(time * (mode === "brushed" ? 14 : 3)) * (mode === "brushed" ? 0.6 : 0.2);
      maaT -= dt;
      if (maaT <= 0) { maa = true; maaT = 9 + Math.random() * 8; }
      return { maa, allThree };
    },
  };
}
