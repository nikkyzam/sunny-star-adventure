/**
 * meadowfun.ts — gentle nature things:
 *  - a butterfly meadow: wildflowers, butterflies that flutter from flower to flower and rest with
 *    their wings slowly opening and closing. Catch them gently (one of each color) in a jar, then let
 *    them all go together. A milkweed plant shows a caterpillar and a chrysalis.
 *  - paper boats on the duck pond: fold one at the little table, set it on the water, and blow it
 *    across to the flag. Paper gets soggy, so after a while a boat slowly sinks.
 *  - fireflies, blinking over the grass on golden evenings.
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
  x.fillStyle = ink; x.font = `bold 30px ${UI_FONT}`; x.textAlign = "center";
  x.fillText(top, 128, 54);
  x.font = `bold 22px ${UI_FONT}`; x.fillStyle = "#7a5230";
  x.fillText(bottom, 128, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
}

function sign(g: THREE.Object3D, x: number, z: number, turn: number, top: string, bottom: string, ink: string): void {
  put(g, new THREE.CylinderGeometry(0.04, 0.05, 1.1, 8), std(0x8a5a32), x, 0.55, z);
  const b = signBoard(top, bottom, ink);
  b.position.set(x, 1.05, z);
  b.rotation.y = turn;
  b.castShadow = true;
  g.add(b);
}

/* ---------------------------------------------------------------- butterflies */

export type Wing = "orange" | "blue" | "yellow" | "gold";
const WINGS: Record<Wing, { base: string; edge: string; spot: string }> = {
  orange: { base: "#f08a1c", edge: "#1a1410", spot: "#fff6e0" },  // like a monarch: black veins and edge, white dots
  blue: { base: "#3d8fe8", edge: "#14243f", spot: "#bfe3ff" },
  yellow: { base: "#ffd84a", edge: "#3a2a10", spot: "#fff8c8" },
  gold: { base: "#ffc21a", edge: "#9a6400", spot: "#fffbe0" },  // the rare golden one (a daily surprise)
};
const wingTex = new Map<Wing, THREE.CanvasTexture>();

/** A wing picture: a rounded upper and lower wing, dark veins and edge, little pale dots. */
function wingTexture(kind: Wing): THREE.CanvasTexture {
  const have = wingTex.get(kind);
  if (have) return have;
  const w = WINGS[kind];
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const shape = () => {
    x.beginPath();
    x.moveTo(4, 64);
    x.bezierCurveTo(20, 0, 110, -10, 122, 30);  // the big upper wing
    x.bezierCurveTo(128, 52, 100, 64, 70, 66);
    x.bezierCurveTo(110, 80, 112, 120, 80, 124); // the smaller lower wing
    x.bezierCurveTo(50, 128, 20, 100, 4, 64);
    x.closePath();
  };
  shape();
  x.fillStyle = w.edge; x.fill();
  x.save();
  x.translate(64, 64); x.scale(0.86, 0.84); x.translate(-64, -60);
  shape();
  x.fillStyle = w.base; x.fill();
  x.restore();
  x.strokeStyle = w.edge; x.lineWidth = 3;
  for (const [ex, ey] of [[110, 24], [90, 14], [118, 46], [92, 110], [70, 116]]) { x.beginPath(); x.moveTo(8, 64); x.quadraticCurveTo((ex + 8) / 2, (ey + 64) / 2 + 6, ex, ey); x.stroke(); }
  x.fillStyle = w.spot;
  for (const [sx, sy] of [[112, 32], [104, 22], [96, 16], [84, 112], [94, 104], [70, 120]]) { x.beginPath(); x.arc(sx, sy, 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  wingTex.set(kind, t);
  return t;
}

class Butterfly {
  readonly group = new THREE.Group();
  private left: THREE.Object3D;
  private right: THREE.Object3D;
  /** Flying to `to`, or resting on a flower. */
  state: "fly" | "rest" | "jar" | "free" = "rest";
  to = new THREE.Vector3();
  rest = 0;
  flap = Math.random() * 6;
  speed = 0.9 + Math.random() * 0.3;
  constructor(readonly kind: Wing) {
    const tex = wingTexture(kind);
    const gold = kind === "gold";
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: gold ? 0.25 : 0.7, metalness: gold ? 0.6 : 0, emissive: gold ? 0x6a4a00 : 0x000000 });
    const geo = new THREE.PlaneGeometry(0.12, 0.12);
    geo.translate(0.06, 0, 0);
    geo.rotateX(-Math.PI / 2);
    this.left = new THREE.Group();
    this.right = new THREE.Group();
    const lw = new THREE.Mesh(geo, mat); lw.scale.x = -1; lw.castShadow = true;
    const rw = new THREE.Mesh(geo, mat); rw.castShadow = true;
    this.left.add(lw); this.right.add(rw);
    this.group.add(this.left, this.right);
    const body = put(this.group, new THREE.CapsuleGeometry(0.008, 0.07, 3, 6), std(0x1a1410, 0.6), 0, 0, 0, false);
    body.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const a = put(this.group, new THREE.CylinderGeometry(0.0015, 0.0015, 0.05, 3), std(0x1a1410), s * 0.01, 0.012, 0.055, false);
      a.rotation.set(0.9, 0, s * -0.4);
    }
  }
  /** Wings: fast beats in flight, slow open and close at rest. */
  wings(dt: number): void {
    const flying = this.state !== "rest";
    this.flap += dt * (flying ? 28 : 1.6);
    const a = flying ? 0.2 + Math.abs(Math.sin(this.flap)) * 1.2 : 0.3 + (Math.sin(this.flap) * 0.5 + 0.5) * 1.1;
    this.left.rotation.z = a;
    this.right.rotation.z = -a;
  }
}

export interface ButterflyMeadow {
  centre: THREE.Vector3;
  /** The jar on its tree stump. */
  jar: THREE.Vector3;
  /** Colors in the jar. */
  readonly inJar: Wing[];
  /** A resting butterfly in reach of (x, y, z), or -1. */
  catchable(x: number, y: number, z: number): number;
  kindOf(i: number): Wing;
  /** Where the flowers' heads are (bees visit them too). */
  readonly flowers: THREE.Vector3[];
  /** Today's golden butterfly comes to visit. */
  addGolden(): void;
  /** Let butterfly i flutter off up into the air (the golden one, after a kid catches it). */
  shoo(i: number): void;
  /** Catch butterfly i gently into the jar: false if that color's already in it (it flutters off). */
  catch(i: number): boolean;
  /** Open the jar: they all fly out and up, then back to the flowers. */
  release(): void;
  update(dt: number): void;
  /** Where each butterfly is (for tests). */
  readonly where: { kind: Wing; state: string; at: number[] }[];
}

export function buildButterflyMeadow(w: CastleWorld, x: number, z: number, y: number, ground: (x: number, z: number) => number = () => y): ButterflyMeadow {
  /** Ground height under a spot in the meadow (relative to its middle), so nothing sinks into a slope. */
  const gh = (lx: number, lz: number) => ground(x + lx, z + lz) - y;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const R = 3.4;
  // wildflowers: stems, leaves and heads in a few colors, more in the middle
  const flowers: THREE.Vector3[] = [];
  const stemM = std(0x4e8a32, 0.8);
  const heads = [0xf25c8a, 0xffffff, 0xb070e0, 0xffd23f, 0xff7a3d, 0x6fa8ff].map((c) => std(c, 0.6));
  const centreM = std(0xf2b51c, 0.6);
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.01, 1, 4);
  stemGeo.translate(0, 0.5, 0);
  const petalGeo = new THREE.SphereGeometry(0.035, 6, 4);
  petalGeo.scale(1, 0.35, 0.6);
  const dotGeo = new THREE.SphereGeometry(0.022, 6, 4);
  for (let i = 0; i < 70; i++) {
    const a = i * 2.399, r = Math.sqrt((i + 0.5) / 70) * R;
    const fx = Math.cos(a) * r + Math.sin(i * 7.1) * 0.2, fz = Math.sin(a) * r + Math.cos(i * 5.3) * 0.2;
    const h = 0.28 + ((i * 13) % 7) * 0.05;
    const base = gh(fx, fz);
    const s = put(g, stemGeo, stemM, fx, base, fz, false);
    s.scale.y = h;
    s.rotation.z = Math.sin(i) * 0.08;
    const head = new THREE.Group();
    head.position.set(fx + Math.sin(i) * 0.08 * h, base + h, fz);
    const pm = heads[i % heads.length];
    for (let k = 0; k < 5; k++) {
      const p = put(head, petalGeo, pm, Math.cos(k * 1.257) * 0.035, 0, Math.sin(k * 1.257) * 0.035, false);
      p.rotation.y = -k * 1.257;
    }
    put(head, dotGeo, centreM, 0, 0.008, 0, false);
    head.rotation.set(Math.sin(i * 3) * 0.25, 0, Math.cos(i * 2) * 0.25);
    g.add(head);
    flowers.push(new THREE.Vector3(x + head.position.x, y + base + h + 0.025, z + head.position.z));
  }
  // a tree stump with the jar on it
  const stumpX = -R - 0.7, stumpZ = 0.6;
  put(g, new THREE.CylinderGeometry(0.32, 0.38, 0.55, 14), std(0x6b4a2b, 0.95), stumpX, 0.275, stumpZ);
  const ringM = std(0xd7b98a, 0.8);
  const top = put(g, new THREE.CircleGeometry(0.31, 14), ringM, stumpX, 0.552, stumpZ, false);
  top.rotation.x = -Math.PI / 2;
  // (plain see-through glass: "transmission" glass makes the whole scene draw twice every frame)
  const glass = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
  const jarY = 0.55;
  put(g, new THREE.CylinderGeometry(0.11, 0.11, 0.26, 18, 1, true), glass, stumpX, jarY + 0.13, stumpZ, false);
  const lid = put(g, new THREE.CylinderGeometry(0.115, 0.115, 0.03, 18), std(0xd94c4c, 0.5), stumpX + 0.2, jarY + 0.015, stumpZ + 0.05, false);
  lid.rotation.z = 0.1;
  w.solids.push({ minX: x + stumpX - 0.34, maxX: x + stumpX + 0.34, minZ: z + stumpZ - 0.34, maxZ: z + stumpZ + 0.34, topY: y + 0.55 });
  const jar = new THREE.Vector3(x + stumpX, y + jarY + 0.13, z + stumpZ);
  // milkweed with a caterpillar munching a leaf, and a green chrysalis hanging under one
  const mx = R + 0.4, mz = -0.8;
  const leafM = std(0x5f9a3c, 0.7, { side: THREE.DoubleSide });
  put(g, new THREE.CylinderGeometry(0.015, 0.02, 0.8, 6), stemM, mx, 0.4, mz);
  const leafGeo = new THREE.SphereGeometry(0.09, 8, 6);
  leafGeo.scale(1.6, 0.12, 0.7);
  for (let k = 0; k < 5; k++) {
    const l = put(g, leafGeo, leafM, mx + Math.cos(k * 2.1) * 0.12, 0.25 + k * 0.11, mz + Math.sin(k * 2.1) * 0.12, true);
    l.rotation.y = -k * 2.1;
    l.rotation.z = 0.25;
  }
  const cat = new THREE.Group();
  const stripes = [0xf6f2e6, 0x161616, 0xf3c623];
  for (let k = 0; k < 7; k++) put(cat, new THREE.SphereGeometry(0.014, 8, 6), std(stripes[k % 3], 0.6), k * 0.017, 0, 0, false);
  cat.position.set(mx + 0.12, 0.27, mz);
  g.add(cat);
  const chrys = put(g, new THREE.CapsuleGeometry(0.022, 0.04, 4, 8), std(0x6fc25a, 0.35), mx - 0.1, 0.55, mz + 0.06, false);
  chrys.position.y = 0.6 - 0.05;
  for (let k = 0; k < 3; k++) put(g, new THREE.SphereGeometry(0.004, 4, 3), std(0xffd24a, 0.3, { metalness: 0.6 }), mx - 0.1 + (k - 1) * 0.012, 0.565, mz + 0.078, false);
  sign(g, 0, -R - 0.6, 0, "BUTTERFLIES", "catch gently, then let go!", "#c0461b");
  sign(g, mx + 0.5, mz + 0.6, -Math.PI / 2, "egg → caterpillar", "→ chrysalis → 🦋", "#3a7a2a");

  // the butterflies: two of each color
  const kinds: Wing[] = ["orange", "blue", "yellow", "orange", "blue", "yellow"];
  const flies = kinds.map((k, i) => {
    const b = new Butterfly(k);
    const f = flowers[(i * 11) % flowers.length];
    b.group.position.copy(f);
    b.state = i % 2 ? "rest" : "fly";
    b.rest = 1 + i;
    b.to.copy(flowers[(i * 17 + 5) % flowers.length]);
    w.group.add(b.group);
    return b;
  });
  const inJar: Wing[] = [];
  let time = 0;
  const pick = () => flowers[Math.floor(Math.random() * flowers.length)];
  return {
    centre: new THREE.Vector3(x, y, z),
    jar,
    get inJar() { return inJar; },
    flowers,
    get where() { return flies.map((b) => ({ kind: b.kind, state: b.state, at: b.group.position.toArray() })); },
    catchable(px: number, py: number, pz: number) {
      let best = -1, bd = 1.5;
      flies.forEach((b, i) => {
        if (b.state !== "rest") return;
        const d = Math.hypot(px - b.group.position.x, pz - b.group.position.z);
        if (d < bd && Math.abs(py - b.group.position.y) < 1.6) { bd = d; best = i; }
      });
      return best;
    },
    kindOf(i: number) { return flies[i].kind; },
    addGolden() {
      if (flies.some((b) => b.kind === "gold")) return;
      const b = new Butterfly("gold");
      b.group.scale.setScalar(1.25);
      b.group.position.copy(pick());
      b.state = "rest";
      b.rest = 5;
      w.group.add(b.group);
      flies.push(b);
    },
    shoo(i: number) { flies[i].state = "free"; flies[i].rest = 3; },
    catch(i: number) {
      const b = flies[i];
      if (inJar.includes(b.kind)) { b.state = "fly"; b.to.copy(pick()); return false; }
      inJar.push(b.kind);
      b.state = "jar";
      return true;
    },
    release() {
      for (const b of flies) if (b.state === "jar") { b.state = "free"; b.rest = 2.5; }
      inJar.length = 0;
    },
    update(dt: number) {
      time += dt;
      // the caterpillar inches along, the chrysalis sways
      cat.position.x = mx + 0.12 + Math.sin(time * 0.3) * 0.04;
      cat.children.forEach((c, k) => { c.position.y = Math.max(0, Math.sin(time * 3 - k * 0.8)) * 0.012; });
      chrys.rotation.z = Math.sin(time * 0.8) * 0.06;
      let jarN = 0;
      for (const b of flies) {
        const p = b.group.position;
        if (b.state === "jar") {
          // fluttering about inside the jar
          const k = jarN++;
          p.set(jar.x + Math.sin(time * 2.3 + k * 2) * 0.05, jar.y - 0.04 + k * 0.05 + Math.sin(time * 3 + k) * 0.02, jar.z + Math.cos(time * 1.9 + k * 2) * 0.05);
          b.group.rotation.y = time * 0.8 + k * 2;
          b.group.scale.setScalar(0.85);
          b.state = "jar";
          b.wings(dt);
          continue;
        }
        b.group.scale.setScalar(b.kind === "gold" ? 1.25 : 1);
        if (b.state === "free") {
          // up and away, spiralling, then off to the flowers again
          b.rest -= dt;
          p.y += dt * 1.1;
          p.x += Math.cos(time * 2 + b.speed * 9) * dt * 1.2;
          p.z += Math.sin(time * 2 + b.speed * 9) * dt * 1.2;
          b.group.rotation.y = time * 2 + b.speed * 9;
          if (b.rest <= 0) { b.state = "fly"; b.to.copy(pick()); }
        } else if (b.state === "rest") {
          b.rest -= dt;
          if (b.rest <= 0) { b.state = "fly"; b.to.copy(pick()); }
        } else {
          // fluttery flight: bobbing up and down, wandering a little side to side
          const d = b.to.clone().sub(p);
          const dist = d.length();
          if (dist < 0.05) { p.copy(b.to); b.state = "rest"; b.rest = 2.5 + Math.random() * 4; }
          else {
            d.normalize();
            const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(Math.sin(time * 5 + b.speed * 7) * 0.5);
            const step = Math.min(dist, b.speed * dt);
            p.addScaledVector(d, step).addScaledVector(side, step);
            if (dist > 0.4) p.y += Math.sin(time * 9 + b.speed * 5) * dt * 0.8 + dt * 0.3 * Math.max(0, y + 1.1 - p.y);
            b.group.rotation.y = Math.atan2(d.x, d.z);
          }
        }
        b.wings(dt);
      }
    },
  };
}

/* ---------------------------------------------------------------- paper boats */

export interface PaperBoats {
  /** The table with the paper on it. */
  table: THREE.Vector3;
  /** The flag to sail to. */
  flag: THREE.Vector3;
  /** A boat's on the water. */
  readonly afloat: boolean;
  readonly boat: THREE.Vector3;
  /** How soggy (0 dry, 1 sunk). */
  readonly soggy: number;
  fold(): void;
  /** Blow from (x, z): the boat sails away from you. */
  blow(x: number, z: number): void;
  /** In blowing reach of the boat. */
  canBlow(x: number, z: number): boolean;
  update(dt: number): "arrived" | "sunk" | null;
}

function boatGeometry(): THREE.BufferGeometry {
  // a folded paper boat: a flat-bottomed hull with pointed ends and a tall triangle sail in the middle
  const v: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => v.push(...a, ...b, ...c);
  const L = 0.2, W = 0.07, H = 0.06;
  const bowB = [0, 0, L * 0.55], sternB = [0, 0, -L * 0.55];
  const bl = [-W * 0.6, 0, 0], br = [W * 0.6, 0, 0];
  const bowT = [0, H, L], sternT = [0, H, -L];
  const tl = [-W, H, 0], tr = [W, H, 0];
  // sides
  tri(sternB, bl, sternT); tri(bl, tl, sternT); tri(bl, bowB, tl); tri(bowB, bowT, tl);
  tri(sternB, sternT, br); tri(br, sternT, tr); tri(br, tr, bowB); tri(bowB, tr, bowT);
  // bottom
  tri(sternB, br, bl); tri(bl, br, bowB);
  // the sail
  const s0 = [0, H, -L * 0.45], s1 = [0, H, L * 0.45], s2 = [0, H + 0.11, 0];
  tri(s0, s1, s2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export function buildPaperBoats(w: CastleWorld, cx: number, cz: number, waterY: number, r: number, groundY: number): PaperBoats {
  const g = new THREE.Group();
  w.group.add(g);
  // the little table on the east side, with a stack of paper and a folded example
  const tx = cx + r + 1.0, tz = cz;
  const wood = std(0x9a6a3e, 0.8);
  put(g, new THREE.BoxGeometry(0.7, 0.05, 0.5), wood, tx, groundY + 0.55, tz);
  for (const [lx, lz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) put(g, new THREE.BoxGeometry(0.05, 0.55, 0.05), wood, tx + lx, groundY + 0.275, tz + lz);
  const paperM = std(0xfbfaf4, 0.9, { side: THREE.DoubleSide });
  for (let k = 0; k < 6; k++) {
    const sh = put(g, new THREE.BoxGeometry(0.21, 0.004, 0.3), k % 2 ? paperM : std(0xf2f6ff, 0.9), tx - 0.12, groundY + 0.58 + k * 0.005, tz, false);
    sh.rotation.y = Math.sin(k) * 0.08;
  }
  const geo = boatGeometry();
  const demo = put(g, geo, paperM, tx + 0.18, groundY + 0.578, tz, true);
  demo.rotation.y = 0.6;
  w.solids.push({ minX: tx - 0.36, maxX: tx + 0.36, minZ: tz - 0.26, maxZ: tz + 0.26, topY: groundY + 0.58 });
  // the flag on a cork float, on the far (west) side
  const fx = cx - r + 0.55, fz = cz;
  const flag = new THREE.Group();
  flag.position.set(fx, waterY, fz);
  put(flag, new THREE.CylinderGeometry(0.06, 0.07, 0.06, 12), std(0xc89a5a, 0.9), 0, 0.01, 0, false);
  put(flag, new THREE.CylinderGeometry(0.006, 0.006, 0.45, 5), std(0x6b4a2b), 0, 0.24, 0, false);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), std(0xe8403a, 0.7, { side: THREE.DoubleSide }));
  cloth.position.set(0.08, 0.41, 0);
  flag.add(cloth);
  g.add(flag);
  // a little sign by the table
  const sb = signBoard("PAPER BOATS", "blow yours to the flag!", "#2f6f8a");
  sb.position.set(tx + 0.1, groundY + 1.05, tz + 0.55);
  sb.rotation.y = Math.PI / 2;
  g.add(sb);
  put(g, new THREE.CylinderGeometry(0.03, 0.04, 1.0, 6), std(0x8a5a32), tx + 0.1, groundY + 0.5, tz + 0.55);

  // the boat
  const boatM = std(0xfbfaf4, 0.9, { side: THREE.DoubleSide });
  const boat = put(g, geo, boatM, 0, 0, 0, true);
  boat.scale.setScalar(1.3);
  boat.visible = false;
  const vel = new THREE.Vector2();
  let afloat = false, wet = 0, spin = 0, time = 0, sinking = 0;
  const dry = new THREE.Color(0xfbfaf4), sog = new THREE.Color(0xb9c0c4);
  return {
    table: new THREE.Vector3(tx, groundY, tz),
    flag: new THREE.Vector3(fx, waterY, fz),
    get afloat() { return afloat; },
    get boat() { return boat.position.clone(); },
    get soggy() { return wet; },
    fold() {
      afloat = true; wet = 0; sinking = 0; vel.set(0, 0); spin = 0;
      boat.visible = true;
      boat.position.set(cx + r - 0.45, waterY, cz + 0.15);
      boat.rotation.set(0, -Math.PI / 2, 0);
      boatM.color.copy(dry);
    },
    blow(bx: number, bz: number) {
      const dx = boat.position.x - bx, dz = boat.position.z - bz;
      const d = Math.hypot(dx, dz) || 1;
      vel.x += (dx / d) * 0.75;
      vel.y += (dz / d) * 0.75;
      spin += (Math.random() - 0.5) * 1.5;
    },
    canBlow(bx: number, bz: number) {
      return afloat && sinking === 0 && Math.hypot(bx - boat.position.x, bz - boat.position.z) < 2.3;
    },
    update(dt: number) {
      if (!afloat) return null;
      time += dt;
      const p = boat.position;
      if (sinking > 0) {
        sinking += dt;
        p.y = waterY - sinking * 0.05;
        boat.rotation.z = Math.min(0.9, sinking * 0.3);
        if (sinking > 3) { afloat = false; boat.visible = false; return "sunk"; }
        return null;
      }
      // a soft breeze and the water slow it down; it turns to face the way it's going
      p.x += vel.x * dt; p.z += vel.y * dt;
      vel.multiplyScalar(Math.max(0, 1 - dt * 0.6));
      const sp = vel.length();
      if (sp > 0.05) {
        const want = Math.atan2(vel.x, vel.y);
        let da = want - boat.rotation.y;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        boat.rotation.y += da * Math.min(1, dt * 2);
      }
      boat.rotation.y += spin * dt;
      spin *= Math.max(0, 1 - dt * 1.5);
      // bob, and rock on the ripples
      p.y = waterY + Math.sin(time * 2.6) * 0.008;
      boat.rotation.x = Math.sin(time * 2.1) * 0.06;
      boat.rotation.z = Math.cos(time * 1.7) * 0.07;
      // keep to the water: bump gently off the stone edge
      const ox = p.x - cx, oz = p.z - cz, od = Math.hypot(ox, oz), lim = r - 0.3;
      if (od > lim) {
        p.x = cx + (ox / od) * lim; p.z = cz + (oz / od) * lim;
        const nx = ox / od, nz = oz / od, dot = vel.x * nx + vel.y * nz;
        if (dot > 0) { vel.x -= 1.6 * dot * nx; vel.y -= 1.6 * dot * nz; }
      }
      // paper gets soggy
      wet = Math.min(1, wet + dt / 60);
      boatM.color.copy(dry).lerp(sog, wet);
      if (wet >= 1) sinking = 0.001;
      if (Math.hypot(p.x - fx, p.z - fz) < 0.5) {
        vel.multiplyScalar(0.2);
        sinking = 0.001; // it's done its job: it gently goes down by the flag
        return "arrived";
      }
      return null;
    },
  };
}

/* ---------------------------------------------------------------- fireflies */

/** Little lights that drift low over the grass and blink on and off, round the given spots. */
export class Fireflies {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private seeds: { x: number; y: number; z: number; ph: number; sp: number; r: number }[] = [];
  private t = 0;

  constructor(scene: THREE.Object3D, spots: [number, number, number, number][], perSpot = 14) {
    for (const [x, y, z, r] of spots) {
      for (let i = 0; i < perSpot; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r;
        this.seeds.push({ x: x + Math.cos(a) * rr, y: y + 0.3 + Math.random() * 1.2, z: z + Math.sin(a) * rr, ph: Math.random() * 20, sp: 0.3 + Math.random() * 0.5, r: 0.4 + Math.random() * 0.8 });
      }
    }
    const n = this.seeds.length;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const x = c.getContext("2d")!;
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,220,1)"); gr.addColorStop(0.3, "rgba(220,255,120,0.8)"); gr.addColorStop(1, "rgba(180,255,80,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.update(0);
  }

  get count(): number { return this.seeds.length; }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;
    this.seeds.forEach((s, i) => {
      this.pos[i * 3] = s.x + Math.sin(t * s.sp + s.ph) * s.r;
      this.pos[i * 3 + 1] = s.y + Math.sin(t * s.sp * 1.7 + s.ph * 2) * 0.25;
      this.pos[i * 3 + 2] = s.z + Math.cos(t * s.sp * 0.8 + s.ph) * s.r;
      // a slow glow on, then off for a while
      const k = Math.max(0, Math.sin(t * 1.3 + s.ph * 3)) ** 3;
      const b = 0.15 + k * 1.6;
      this.col[i * 3] = b * 0.95; this.col[i * 3 + 1] = b; this.col[i * 3 + 2] = b * 0.45;
    });
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
