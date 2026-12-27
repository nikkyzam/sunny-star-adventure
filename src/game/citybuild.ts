/**
 * citybuild.ts — city buildings built in code, so a whole bright city costs a handful of draws.
 *
 * Each building is a painted box dressed like a real one: a plinth; a ground floor (shop windows,
 * a door, a striped awning and a sign; a lobby; or columns and steps); white-framed windows with
 * sills on every floor above (window boxes, shutters and balconies on fronts, curtains in some
 * windows; ribbon windows on offices); a band between the floors, corner quoins, a cornice and a
 * parapet; and roof clutter (water tanks, air-conditioning boxes, roof gardens, a stair hut).
 *
 * Everything shares four materials (painted walls, glass, signs and a clock face) and every
 * building on a level is merged into one mesh per material. A town hall may carry a clock tower
 * whose hands keep real time.
 */

import * as THREE from "three";

export type CityKind = "shop" | "flats" | "office" | "civic" | "warehouse";

export interface CitySpec {
  x: number; z: number; w: number; d: number; h: number; color: number;
  /** "front": only a sign and awning, on the front of a walk-in house (its door is `door` wide). */
  kind: CityKind | "front";
  /** Which side the front faces: 0 south (+z), 1 east (+x), 2 north (-z), 3 west (-x). */
  face?: 0 | 1 | 2 | 3;
  sign?: string;
  awning?: number;
  clock?: boolean;
  door?: number;
}

/** The clock tower on a town hall: where it stands (for its walls and the roof on top). */
export function clockTower(s: { x: number; z: number; h: number }): { x: number; z: number; hw: number; hd: number; top: number } {
  return { x: s.x, z: s.z, hw: TOWER / 2, hd: TOWER / 2, top: s.h + TOWER_H };
}
const TOWER = 2.8;
const TOWER_H = 6.2;

// ── a little seeded random, so every building looks the same every visit ──
function seeded(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const WHITE = 0xfffbf2;
const FRAME = 0xffffff;
const ROOF = 0xc9c7c0;
const METAL = 0x8d939c;
const FLOWERS = [0xff5d8f, 0xffd23f, 0xff8c42, 0xffffff, 0xc77dff, 0xff4d4d];
const CURTAINS = [0xfff1d6, 0xffd6e0, 0xd8ecff, 0xfff6a8, 0xe5f5d8];
const SHUTTERS = [0x3f8f6b, 0x2f6fa8, 0xd9534f, 0x6c5fb5, 0x2f7f86];
const BOARDS: [string, string][] = [["#24594a", "#fff3c4"], ["#23395b", "#fff3c4"], ["#7a2e3b", "#fff1dc"], ["#fff6e5", "#3b2a20"], ["#3b2f5e", "#ffe9a8"]];

/** Vertices for one material. */
class Bucket {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  geometry(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

type V3 = [number, number, number];
const C = new THREE.Color();

/** One building's frame: local x runs along its front, local z points out of the front. */
class Frame {
  constructor(private cx: number, private cz: number, private cos: number, private sin: number, private y0: number) {}
  p(x: number, y: number, z: number): V3 {
    return [this.cx + x * this.cos + z * this.sin, this.y0 + y, this.cz - x * this.sin + z * this.cos];
  }
  n(x: number, y: number, z: number): V3 {
    return [x * this.cos + z * this.sin, y, -x * this.sin + z * this.cos];
  }
}

/** Builds into the buckets in one building's frame. */
class Kit {
  f!: Frame;
  constructor(readonly wall: Bucket, readonly glass: Bucket, readonly sign: Bucket) {}

  private push(b: Bucket, p: V3[], n: V3, uv: [number, number][], color: number): void {
    const base = b.pos.length / 3;
    C.setHex(color);
    for (let i = 0; i < p.length; i++) {
      b.pos.push(...p[i]);
      b.nrm.push(...n);
      b.uv.push(...uv[i]);
      b.col.push(C.r, C.g, C.b);
    }
    for (let i = 1; i + 1 < p.length; i++) b.idx.push(base, base + i, base + i + 1);
  }

  /** An axis-aligned box (in the building's frame) centred at x, y, z. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, b: Bucket = this.wall): void {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const k = 0.4; // texture repeats every 2.5 m
    const faces: [V3, V3, V3][] = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    ];
    const h: V3 = [hx, hy, hz];
    for (const [n, u, v] of faces) {
      const ext = (a: V3) => Math.abs(a[0]) * h[0] + Math.abs(a[1]) * h[1] + Math.abs(a[2]) * h[2];
      const nu = ext(n), uu = ext(u), vv = ext(v);
      const pts: V3[] = [];
      const uvs: [number, number][] = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = x + n[0] * nu + u[0] * uu * su + v[0] * vv * sv;
        const ly = y + n[1] * nu + u[1] * uu * su + v[1] * vv * sv;
        const lz = z + n[2] * nu + u[2] * uu * su + v[2] * vv * sv;
        pts.push(this.f.p(lx, ly, lz));
        // texture in metres along the face, so every wall's grain is the same size
        const a = n[0] !== 0 ? lz : lx, c = n[1] !== 0 ? lz : ly;
        uvs.push([a * k, c * k]);
      }
      this.push(b, pts, this.f.n(...n), uvs, color);
    }
  }

  /** A flat rectangle facing +z (the front), centred at x, y, z; `uv` picks part of a texture. */
  quad(b: Bucket, x: number, y: number, z: number, w: number, h: number, color: number, uv: [number, number, number, number] = [0, 0, 1, 1]): void {
    const [u0, v0, u1, v1] = uv;
    this.push(b, [this.f.p(x - w / 2, y - h / 2, z), this.f.p(x + w / 2, y - h / 2, z), this.f.p(x + w / 2, y + h / 2, z), this.f.p(x - w / 2, y + h / 2, z)],
      this.f.n(0, 0, 1), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], color);
  }

  /** A flat panel through four corners (both sides drawn), for awnings and roofs. */
  panel(corners: V3[], color: number, b: Bucket = this.wall): void {
    const [a, bb, c] = corners;
    const e1 = new THREE.Vector3(bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]);
    const e2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = e1.cross(e2).normalize();
    const uv: [number, number][] = corners.map((p) => [(p[0] + p[2]) * 0.4, p[1] * 0.4]);
    const w = corners.map((p) => this.f.p(...p));
    this.push(b, w, this.f.n(n.x, n.y, n.z), uv, color);
    this.push(b, [...w].reverse(), this.f.n(-n.x, -n.y, -n.z), [...uv].reverse(), color);
  }

  /** Any small geometry (cylinders, spheres, cones) moved into the building's frame. */
  geo(g: THREE.BufferGeometry, x: number, y: number, z: number, color: number, b: Bucket = this.wall): void {
    const src = g.index ? g.toNonIndexed() : g;
    const pos = src.getAttribute("position"), nrm = src.getAttribute("normal"), uv = src.getAttribute("uv");
    const base = b.pos.length / 3;
    C.setHex(color);
    for (let i = 0; i < pos.count; i++) {
      b.pos.push(...this.f.p(pos.getX(i) + x, pos.getY(i) + y, pos.getZ(i) + z));
      b.nrm.push(...this.f.n(nrm.getX(i), nrm.getY(i), nrm.getZ(i)));
      b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      b.col.push(C.r, C.g, C.b);
      b.idx.push(base + i);
    }
    if (src !== g) src.dispose();
    g.dispose();
  }
}

/** Soft painted plaster: blotches and specks round white, so the vertex colour sets the paint. */
let plaster: THREE.CanvasTexture | null = null;
export function plasterTexture(): THREE.CanvasTexture {
  if (plaster) return plaster;
  const N = 256;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  const rnd = seeded(4711);
  g.fillStyle = "#f4f4f4";
  g.fillRect(0, 0, N, N);
  const dot = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); }
  };
  for (let i = 0; i < 70; i++) {
    const k = Math.round((0.86 + rnd() * 0.18) * 255);
    dot(rnd() * N, rnd() * N, 10 + rnd() * 30, `rgba(${Math.min(255, k)},${Math.min(255, k)},${Math.min(255, k)},0.28)`);
  }
  for (let i = 0; i < 3500; i++) {
    const k = Math.round((0.72 + rnd() * 0.35) * 255);
    g.fillStyle = `rgba(${Math.min(255, k)},${Math.min(255, k)},${Math.min(255, k)},0.35)`;
    g.fillRect(rnd() * N, rnd() * N, 1 + rnd(), 1 + rnd());
  }
  plaster = new THREE.CanvasTexture(c);
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
  plaster.colorSpace = THREE.SRGBColorSpace;
  plaster.anisotropy = 4;
  return plaster;
}

const CELL_W = 512, CELL_H = 80;

/** A rounded rectangle path (drawn by hand: older iPads have no `roundRect`). */
function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** All the level's shop signs painted on one picture: boards with an emoji and a name. */
function signAtlas(signs: string[]): { tex: THREE.CanvasTexture; rect: (i: number) => [number, number, number, number] } {
  const rows = Math.max(1, Math.ceil(signs.length / 2));
  const H = THREE.MathUtils.ceilPowerOfTwo(rows * CELL_H);
  const c = document.createElement("canvas");
  c.width = CELL_W * 2;
  c.height = H;
  const g = c.getContext("2d")!;
  signs.forEach((text, i) => {
    const x = (i % 2) * CELL_W, y = Math.floor(i / 2) * CELL_H;
    const [bg, fg] = BOARDS[(i * 3 + text.length) % BOARDS.length];
    g.fillStyle = bg;
    rounded(g, x + 3, y + 3, CELL_W - 6, CELL_H - 6, 12);
    g.fill();
    g.strokeStyle = fg;
    g.globalAlpha = 0.7;
    g.lineWidth = 3;
    rounded(g, x + 10, y + 10, CELL_W - 20, CELL_H - 20, 8);
    g.stroke();
    g.globalAlpha = 1;
    let size = 46;
    const font = (s: number) => `bold ${s}px "Comic Sans MS", "Chalkboard SE", "Baloo 2", system-ui, sans-serif`;
    g.font = font(size);
    while (size > 20 && g.measureText(text).width > CELL_W - 44) g.font = font((size -= 2));
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x + CELL_W / 2, y + CELL_H / 2 + 2);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const rect = (i: number): [number, number, number, number] => {
    const x = (i % 2) * CELL_W, y = Math.floor(i / 2) * CELL_H;
    // (canvas y runs down; texture v runs up)
    return [(x + 2) / c.width, 1 - (y + CELL_H - 2) / H, (x + CELL_W - 2) / c.width, 1 - (y + 2) / H];
  };
  return { tex, rect };
}

/** The clock's face: a cream dial with numbers and minute ticks. */
function clockFace(): THREE.CanvasTexture {
  const N = 256;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2f3a4a";
  g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fff8e6";
  g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 14, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#2f3a4a";
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, r0 = i % 5 === 0 ? 92 : 100;
    g.lineWidth = i % 5 === 0 ? 5 : 2;
    g.beginPath();
    g.moveTo(N / 2 + Math.sin(a) * r0, N / 2 - Math.cos(a) * r0);
    g.lineTo(N / 2 + Math.sin(a) * 108, N / 2 - Math.cos(a) * 108);
    g.stroke();
  }
  g.fillStyle = "#2f3a4a";
  g.font = 'bold 30px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2;
    g.fillText(String(n), N / 2 + Math.sin(a) * 74, N / 2 - Math.cos(a) * 74 + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();
const tintTo = (hex: number, to: number, k: number) => new THREE.Color(hex).lerp(new THREE.Color(to), k).getHex();

/** A window on a wall facing +z at depth `z0`: frame bars, glass, a sill, maybe curtains, shutters and flowers. */
function windowAt(k: Kit, rnd: () => number, x: number, y0: number, z0: number, ww: number, wh: number, o: { box?: boolean; shutters?: number; tall?: boolean } = {}): void {
  const t = 0.09;
  const glassC = tintTo(0x4c7ea6, 0x9cc4dc, rnd() * 0.45);
  k.quad(k.glass, x, y0 + wh / 2, z0 + 0.03, ww, wh, glassC);
  // the frame: four bars and a middle bar (and a cross bar on wide windows)
  k.box(x, y0 + wh + t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, FRAME);
  k.box(x, y0 - t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, FRAME);
  k.box(x - ww / 2 - t / 2, y0 + wh / 2, z0 + 0.05, t, wh, 0.1, FRAME);
  k.box(x + ww / 2 + t / 2, y0 + wh / 2, z0 + 0.05, t, wh, 0.1, FRAME);
  if (ww > 0.8) k.box(x, y0 + wh / 2, z0 + 0.05, 0.05, wh, 0.07, FRAME);
  if (!o.tall) k.box(x, y0 + wh * 0.62, z0 + 0.05, ww, 0.05, 0.07, FRAME);
  // a stone sill under it
  k.box(x, y0 - t - 0.05, z0 + 0.08, ww + 0.36, 0.1, 0.16, WHITE);
  // some windows have curtains drawn to the sides
  if (rnd() < 0.45) {
    const cc = CURTAINS[Math.floor(rnd() * CURTAINS.length)];
    for (const s of [-1, 1]) k.box(x + s * (ww / 2 - 0.1), y0 + wh / 2, z0 + 0.05, 0.18, wh - 0.04, 0.012, cc);
  }
  if (o.shutters !== undefined) {
    for (const s of [-1, 1]) {
      k.box(x + s * (ww / 2 + t + 0.22), y0 + wh / 2, z0 + 0.04, 0.4, wh + 0.1, 0.06, o.shutters);
      for (let j = 1; j < 5; j++) k.box(x + s * (ww / 2 + t + 0.22), y0 + (wh * j) / 5, z0 + 0.075, 0.34, 0.03, 0.02, shade(o.shutters, 0.8));
    }
  }
  if (o.box) {
    // a window box of flowers on the sill
    k.box(x, y0 - 0.02, z0 + 0.22, ww + 0.1, 0.22, 0.24, 0xb5653d);
    const n = Math.max(3, Math.round(ww * 4));
    for (let j = 0; j < n; j++) {
      const fx = x - ww / 2 + (j + 0.5) * (ww / n);
      k.geo(new THREE.IcosahedronGeometry(0.09 + rnd() * 0.03, 0), fx, y0 + 0.13 + rnd() * 0.04, z0 + 0.22 + (rnd() - 0.5) * 0.08, j % 2 ? 0x4f9a3c : FLOWERS[Math.floor(rnd() * FLOWERS.length)]);
    }
  }
}

/** A striped awning across the front: from the wall at `top` sloping down `drop` over `out`. */
function awning(k: Kit, x0: number, x1: number, top: number, z0: number, color: number, out = 1.05, drop = 0.5): void {
  const n = Math.max(3, Math.round((x1 - x0) / 0.34));
  const sw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * sw, b = a + sw;
    const c = i % 2 ? WHITE : color;
    k.panel([[a, top, z0], [b, top, z0], [b, top - drop, z0 + out], [a, top - drop, z0 + out]], c);
    // the flap hanging off the front edge, scalloped
    k.panel([[a, top - drop, z0 + out], [b, top - drop, z0 + out], [b, top - drop - 0.2, z0 + out], [a, top - drop - 0.2, z0 + out]], c);
    k.geo(new THREE.CircleGeometry(sw / 2, 8, Math.PI, Math.PI), (a + b) / 2, top - drop - 0.2, z0 + out, c);
  }
  // the side cheeks
  for (const sx of [x0, x1]) k.panel([[sx, top, z0], [sx, top - drop, z0 + out], [sx, top - drop - 0.2, z0 + out], [sx, top - 0.2, z0]], color);
}

interface Built { group: THREE.Group; tick: (d: Date) => void }

/** Build every city building on a level into a few meshes. */
export function buildCity(specs: CitySpec[]): Built {
  const wallB = new Bucket(), glassB = new Bucket(), signB = new Bucket(), clockB = new Bucket();
  const k = new Kit(wallB, glassB, signB);
  const signs = [...new Set(specs.map((s) => s.sign).filter((s): s is string => !!s))];
  const atlas = signAtlas(signs.length ? signs : [""]);
  const group = new THREE.Group();
  const hands: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  const handMat = new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.5 });

  for (const [si, s] of specs.entries()) {
    const face = s.face ?? 0;
    const ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
    k.f = new Frame(s.x, s.z, Math.cos(ang), Math.sin(ang), 0);
    const W = face % 2 ? s.d : s.w, D = face % 2 ? s.w : s.d;
    const rnd = seeded(Math.round(s.x * 73 + s.z * 131 + si * 7 + 999));
    const sign = s.sign ? atlas.rect(signs.indexOf(s.sign)) : null;
    if (s.kind === "front") { dressFront(k, s, W, D, sign, rnd); continue; }
    building(k, s, W, D, sign, rnd);
    if (s.clock) hands.push(...tower(k, s, clockB, handMat, group));
  }

  const meshes: [Bucket, THREE.Material, boolean][] = [
    [wallB, new THREE.MeshStandardMaterial({ vertexColors: true, map: plasterTexture(), roughness: 0.82 }), true],
    [glassB, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.6, envMapIntensity: 1.5 }), false],
    [signB, new THREE.MeshStandardMaterial({ map: atlas.tex, emissive: 0xffffff, emissiveMap: atlas.tex, emissiveIntensity: 0.22, roughness: 0.55 }), false],
    // (the dial is round: the picture's empty corners are cut away)
    [clockB, new THREE.MeshStandardMaterial({ map: clockFace(), alphaTest: 0.5, roughness: 0.5, emissive: 0xfff3d6, emissiveIntensity: 0.15 }), false],
  ];
  for (const [b, m, shadow] of meshes) {
    const g = b.geometry();
    if (!g) { m.dispose(); continue; }
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const tick = (d: Date) => {
    const m = d.getMinutes() + d.getSeconds() / 60;
    const h = (d.getHours() % 12) + m / 60;
    for (const hd of hands) {
      hd.minute.rotation.z = -(m / 60) * Math.PI * 2;
      hd.hour.rotation.z = -(h / 12) * Math.PI * 2;
    }
  };
  tick(new Date());
  return { group, tick };
}

/** The town hall's clock tower: the walls, four clock faces with hands, a copper roof and a flag. */
function tower(k: Kit, s: CitySpec, clockB: Bucket, handMat: THREE.Material, parent: THREE.Group): { hour: THREE.Object3D; minute: THREE.Object3D }[] {
  const H = s.h, T = TOWER, top = H + TOWER_H;
  const stone = tintTo(s.color, 0xffffff, 0.25);
  k.box(0, H + (TOWER_H - 0.4) / 2, 0, T, TOWER_H - 0.4, T, stone);
  // quoins up the corners, a band under the clock, and a cornice
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(cx * T / 2, H + (TOWER_H - 0.4) / 2, cz * T / 2, 0.3, TOWER_H - 0.4, 0.3, WHITE);
  k.box(0, H + 2.4, 0, T + 0.2, 0.18, T + 0.2, WHITE);
  k.box(0, top - 0.3, 0, T + 0.4, 0.3, T + 0.4, WHITE);
  k.box(0, top - 0.05, 0, T + 0.2, 0.2, T + 0.2, ROOF);
  // a little arched window on each side below the clock
  const out: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  const cy = H + 4.15, R = 0.95;
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const save = k.f;
    const [wx, , wz] = save.p(0, 0, 0);
    k.f = new Frame(wx, wz, Math.cos(a + angOf(s)), Math.sin(a + angOf(s)), 0);
    windowAt(k, seeded(q + 5), 0, H + 0.6, T / 2, 0.6, 1.3, { tall: true });
    // the dial, in its own bucket, and a stone ring round it
    k.quad(clockB, 0, cy, T / 2 + 0.06, 2 * R, 2 * R, 0xffffff);
    k.geo(new THREE.TorusGeometry(R + 0.02, 0.07, 6, 28), 0, cy, T / 2 + 0.06, WHITE);
    k.f = save;
    // the hands turn about the dial's middle
    const pivot = new THREE.Object3D();
    const [px, py, pz] = new Frame(wx, wz, Math.cos(a + angOf(s)), Math.sin(a + angOf(s)), 0).p(0, cy, T / 2 + 0.1);
    pivot.position.set(px, py, pz);
    pivot.rotation.y = a + angOf(s);
    const hand = (len: number, wid: number) => {
      const o = new THREE.Object3D();
      const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.03), handMat);
      m.position.y = len / 2 - 0.08;
      o.add(m);
      pivot.add(o);
      return o;
    };
    const hour = hand(0.55, 0.09), minute = hand(0.82, 0.06);
    minute.position.z = 0.03;
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), handMat);
    hub.position.z = 0.05;
    pivot.add(hub);
    parent.add(pivot);
    out.push({ hour, minute });
  }
  // a copper pyramid roof, a gold ball and a flag
  const cone = new THREE.ConeGeometry(T * 0.78, 2.1, 4, 1);
  cone.rotateY(Math.PI / 4);
  k.geo(cone, 0, top + 1.05, 0, 0x5fb3a0);
  k.geo(new THREE.CylinderGeometry(0.04, 0.05, 2.0, 6), 0, top + 3.0, 0, METAL);
  k.geo(new THREE.SphereGeometry(0.14, 10, 8), 0, top + 2.15, 0, 0xffc93c);
  k.panel([[0.05, top + 3.85, 0], [1.25, top + 3.75, 0], [1.25, top + 3.05, 0], [0.05, top + 3.15, 0]], 0xff6b9d);
  return out;
}

const angOf = (s: CitySpec) => [0, Math.PI / 2, Math.PI, -Math.PI / 2][s.face ?? 0];

/** A sign and an awning on the front of a walk-in house (its doorway in the middle). */
function dressFront(k: Kit, s: CitySpec, W: number, D: number, sign: [number, number, number, number] | null, _rnd: () => number): void {
  const z = D / 2 + 0.02;
  const door = s.door ?? 1.8;
  const top = Math.min(s.h - 0.35, 3.1);
  if (sign) {
    const sw = Math.min(W - 0.6, 4.2), sh = sw / (CELL_W / CELL_H);
    k.box(0, top - sh / 2, z + 0.04, sw + 0.16, sh + 0.16, 0.08, 0x3b2a20);
    k.quad(k.sign, 0, top - sh / 2, z + 0.1, sw, sh, 0xffffff, sign);
  }
  if (s.awning !== undefined) {
    // two awnings, either side of the door (over the windows), so the doorway stays clear
    const at = Math.min(top - 0.75, 2.45);
    const half = (W - door) / 2;
    if (half > 0.8) {
      awning(k, -W / 2 + 0.25, -door / 2 - 0.15, at, z, s.awning, 0.8, 0.4);
      awning(k, door / 2 + 0.15, W / 2 - 0.25, at, z, s.awning, 0.8, 0.4);
    }
  }
}

/** One building, its front facing local +z. */
function building(k: Kit, s: CitySpec, W: number, D: number, sign: [number, number, number, number] | null, rnd: () => number): void {
  const H = s.h, kind = s.kind as CityKind;
  const wall = s.color;
  const dark = shade(wall, 0.72);
  const trim = kind === "warehouse" ? tintTo(wall, 0xffffff, 0.55) : WHITE;
  const G = H >= 6 ? (kind === "civic" ? 3.8 : 3.4) : H * 0.55;
  const upper = Math.max(0.1, H - G - 0.6);
  const floors = Math.max(1, Math.round(upper / 3));
  const fh = upper / floors;
  const shutters = (kind === "shop" && rnd() < 0.6) ? SHUTTERS[Math.floor(rnd() * SHUTTERS.length)] : undefined;

  // the body, with a darker plinth, a band over the ground floor, quoins and a cornice
  k.box(0, H / 2, 0, W, H, D, wall);
  k.box(0, 0.2, 0, W + 0.08, 0.4, D + 0.08, dark);
  if (kind !== "office") k.box(0, G, 0, W + 0.14, 0.2, D + 0.14, trim);
  if (kind === "flats") for (let f = 1; f < floors; f++) k.box(0, G + f * fh, 0, W + 0.08, 0.1, D + 0.08, trim);
  if (kind !== "office") for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    k.box(cx * (W / 2), H / 2, cz * (D / 2), 0.42, H, 0.42, kind === "warehouse" ? dark : trim);
  }
  k.box(0, H - 0.3, 0, W + 0.4, 0.32, D + 0.4, trim);
  k.box(0, H - 0.55, 0, W + 0.2, 0.14, D + 0.2, trim);
  // the parapet round a flat roof (whose top is where kids land)
  k.box(0, H + 0.12, 0, W - 0.3, 0.24, D - 0.3, ROOF);
  for (const [x, z, w, d] of [[0, D / 2 - 0.1, W, 0.2], [0, -D / 2 + 0.1, W, 0.2], [W / 2 - 0.1, 0, 0.2, D], [-W / 2 + 0.1, 0, 0.2, D]]) {
    k.box(x, H + 0.2, z, w, 0.4, d, trim);
  }

  // every side: the ground floor, then the floors above
  for (let side = 0; side < 4; side++) {
    const L = side % 2 ? D : W, depth = side % 2 ? W / 2 : D / 2;
    const save = k.f;
    k.f = rotated(save, side);
    const front = side === 0;
    const z0 = depth;
    ground(front, L, z0);
    for (let f = 0; f < floors; f++) {
      const fy = G + f * fh;
      if (kind === "office") { ribbon(L, z0, fy); continue; }
      if (kind === "warehouse" && f < floors - 1) continue; // warehouses: one row of windows up high
      const bays = Math.max(1, Math.round((L - 0.6) / (kind === "civic" ? 2.2 : 2.7)));
      const bay = (L - 0.6) / bays;
      for (let b = 0; b < bays; b++) {
        const x = -L / 2 + 0.3 + (b + 0.5) * bay;
        const ww = Math.min(kind === "civic" ? 0.95 : 1.2, bay * 0.5);
        const wh = Math.min(kind === "civic" ? fh * 0.68 : 1.5, fh * 0.56);
        const y0 = fy + (fh - wh) * (kind === "civic" ? 0.5 : 0.42);
        if (kind === "flats" && front && (b + f) % 2 === 0 && fh >= 2.5) { balcony(x, fy, z0, Math.min(bay * 0.82, 2.2), fh); continue; }
        windowAt(k, rnd, x, y0, z0, ww, wh, { box: front && kind !== "civic" && rnd() < 0.55, shutters: front ? shutters : undefined, tall: kind === "civic" });
        if (kind === "civic") k.box(x, y0 + wh + 0.22, z0 + 0.06, 0.28, 0.24, 0.12, trim); // a keystone
      }
    }
    k.f = save;
  }

  // things on the roof, kept to the back corners (the middle is where stars and kids land)
  const roofY = H + 0.24;
  if (W >= 4.5 && D >= 4.5) {
    if (kind !== "civic" && rnd() < 0.6) {
      // a wooden water tank on legs
      const tx = W / 2 - 1.0, tz = -D / 2 + 1.0;
      for (const [lx, lz] of [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) k.box(tx + lx, roofY + 0.45, tz + lz, 0.08, 0.9, 0.08, 0x5b4636);
      k.geo(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 14), tx, roofY + 1.45, tz, 0x9c6b43);
      for (const by of [1.1, 1.75]) k.geo(new THREE.CylinderGeometry(0.635, 0.635, 0.06, 14), tx, roofY + by, tz, 0x4a3b30);
      k.geo(new THREE.ConeGeometry(0.68, 0.42, 14), tx, roofY + 2.21, tz, 0x6d5444);
    }
    // air-conditioning boxes, each with a fan on top
    const n = 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const ax = -W / 2 + 1.0 + i * 1.15, az = -D / 2 + 0.9;
      k.box(ax, roofY + 0.32, az, 0.9, 0.64, 0.7, 0xd9dcdf);
      k.geo(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 12), ax, roofY + 0.66, az, 0x5b626b);
    }
    if ((kind === "flats" || kind === "office") && W >= 6 && D >= 6) {
      // the stair hut, with its door
      k.box(0.4, roofY + 1.05, -D / 2 + 1.05, 1.5, 2.1, 1.4, tintTo(wall, 0xffffff, 0.3));
      k.box(0.4, roofY + 2.15, -D / 2 + 1.05, 1.7, 0.12, 1.6, trim);
      k.box(0.4, roofY + 0.95, -D / 2 + 1.76, 0.8, 1.8, 0.04, 0x6b4a33);
    }
    if (kind === "flats" && rnd() < 0.7) {
      // a roof garden along the front: planters with bushes and flowers
      for (let i = 0; i < Math.floor((W - 1.5) / 1.6); i++) {
        const px = -W / 2 + 1.2 + i * 1.6;
        k.box(px, roofY + 0.22, D / 2 - 0.55, 1.2, 0.44, 0.5, 0xb5653d);
        k.geo(new THREE.IcosahedronGeometry(0.34, 1), px - 0.25, roofY + 0.6, D / 2 - 0.55, 0x4f9a3c);
        k.geo(new THREE.IcosahedronGeometry(0.26, 1), px + 0.3, roofY + 0.55, D / 2 - 0.55, 0x5fb34a);
        k.geo(new THREE.IcosahedronGeometry(0.1, 0), px + 0.05, roofY + 0.62, D / 2 - 0.4, FLOWERS[i % FLOWERS.length]);
      }
    }
    if (kind === "office") {
      k.geo(new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6), -W / 2 + 0.9, roofY + 1.6, D / 2 - 1.2, METAL);
      k.geo(new THREE.SphereGeometry(0.12, 8, 6), -W / 2 + 0.9, roofY + 3.25, D / 2 - 1.2, 0xff4757);
    }
  }

  function ground(front: boolean, L: number, z0: number): void {
    if (kind === "shop" && front) {
      // pilasters each end, a kick plate, big shop windows either side of a glass door
      const frameC = shade(s.awning ?? 0x2f3542, 0.55);
      for (const sx of [-1, 1]) k.box(sx * (L / 2 - 0.22), G / 2, z0 + 0.06, 0.44, G, 0.14, trim);
      const x0 = -L / 2 + 0.44, x1 = L / 2 - 0.44;
      const glassTop = G - 1.05;
      k.box(0, 0.3, z0 + 0.04, x1 - x0, 0.6, 0.1, dark);
      const doorW = 1.05;
      const panes: [number, number][] = [[x0, -doorW / 2 - 0.06], [doorW / 2 + 0.06, x1]];
      for (const [a, b] of panes) {
        if (b - a < 0.3) continue;
        k.quad(k.glass, (a + b) / 2, (0.6 + glassTop) / 2, z0 + 0.04, b - a, glassTop - 0.6, tintTo(0x5d8fb3, 0xbfe0f0, 0.25));
        const mull = Math.max(1, Math.round((b - a) / 1.5));
        for (let m = 0; m <= mull; m++) k.box(a + ((b - a) * m) / mull, (0.6 + glassTop) / 2, z0 + 0.07, 0.08, glassTop - 0.6, 0.08, frameC);
        k.box((a + b) / 2, glassTop, z0 + 0.07, b - a, 0.1, 0.1, frameC);
        k.box((a + b) / 2, 0.62, z0 + 0.07, b - a, 0.06, 0.12, frameC);
      }
      // the door: glass in a painted frame, a brass handle
      k.quad(k.glass, 0, 1.12, z0 + 0.03, doorW, 2.2, 0x3e6a8c);
      for (const sx of [-1, 1]) k.box(sx * (doorW / 2 + 0.03), 1.15, z0 + 0.07, 0.1, 2.3, 0.1, frameC);
      k.box(0, 2.27, z0 + 0.07, doorW + 0.16, 0.12, 0.1, frameC);
      k.box(0, 0.1, z0 + 0.07, doorW, 0.2, 0.1, frameC);
      k.box(doorW / 2 - 0.14, 1.05, z0 + 0.1, 0.05, 0.3, 0.05, 0xd4a72c);
      // the fascia with the sign, and the awning under it
      const fy = G - 0.55;
      k.box(0, fy, z0 + 0.06, L - 0.9, 0.78, 0.12, frameC);
      if (sign) {
        const sw = Math.min(L - 1.2, 4.8), sh = Math.min(0.64, sw / (CELL_W / CELL_H));
        k.quad(k.sign, 0, fy, z0 + 0.14, sh * (CELL_W / CELL_H), sh, 0xffffff, sign);
      }
      awning(k, x0, x1, G - 1.0, z0 + 0.1, s.awning ?? 0xff6b6b);
      return;
    }
    if (kind === "office" && front) {
      // a glass lobby the whole width, with a canopy over the doors
      k.quad(k.glass, 0, (G - 0.4) / 2 + 0.2, z0 + 0.03, L - 0.8, G - 0.6, 0x4f7fa5);
      const n = Math.max(2, Math.round((L - 0.8) / 1.5));
      for (let m = 0; m <= n; m++) k.box(-L / 2 + 0.4 + ((L - 0.8) * m) / n, G / 2, z0 + 0.06, 0.1, G - 0.2, 0.1, 0x39424e);
      k.box(0, G - 0.3, z0 + 0.06, L - 0.8, 0.2, 0.12, 0x39424e);
      k.box(0, 2.75, z0 + 0.8, 3.0, 0.14, 1.6, 0xe9edf0);
      if (sign) {
        // the name on the wall above the lobby, under the first row of windows
        const sw = Math.min(L - 1.4, 3.6), sh = sw / (CELL_W / CELL_H);
        k.quad(k.sign, 0, G + 0.33, z0 + 0.06, sw, sh, 0xffffff, sign);
      }
      return;
    }
    if (kind === "civic" && front) {
      // steps up to a portico of columns, a pediment above, and tall doors
      for (let st = 0; st < 3; st++) k.box(0, 0.08 + st * 0.16, z0 + 1.35 - st * 0.3, L * 0.72 + 0.6 - st * 0.3, 0.16, 0.6 + st * 0.3, 0xeae4d8);
      const cols = Math.max(4, Math.round((L * 0.72) / 1.5) | 0);
      const span = L * 0.72;
      for (let c = 0; c < cols; c++) {
        const cx = -span / 2 + (span * c) / (cols - 1);
        k.geo(new THREE.CylinderGeometry(0.2, 0.24, G - 0.2, 12), cx, (G - 0.2) / 2 + 0.48, z0 + 1.0, WHITE);
        k.box(cx, 0.55, z0 + 1.0, 0.56, 0.14, 0.56, WHITE);
        k.box(cx, G + 0.22, z0 + 1.0, 0.56, 0.16, 0.56, WHITE);
      }
      k.box(0, G + 0.45, z0 + 0.65, span + 0.9, 0.34, 1.5, WHITE);
      // the pediment's triangle and its sloping roofs
      const pw = (span + 0.9) / 2, ph = 1.05, py = G + 0.62;
      k.panel([[-pw, py, z0 + 1.38], [pw, py, z0 + 1.38], [0, py + ph, z0 + 1.38], [0, py + ph, z0 + 1.38]], WHITE);
      k.panel([[-pw - 0.1, py - 0.02, z0 + 1.45], [0, py + ph + 0.08, z0 + 1.45], [0, py + ph + 0.08, z0 - 0.1], [-pw - 0.1, py - 0.02, z0 - 0.1]], 0x5fb3a0);
      k.panel([[0, py + ph + 0.08, z0 + 1.45], [pw + 0.1, py - 0.02, z0 + 1.45], [pw + 0.1, py - 0.02, z0 - 0.1], [0, py + ph + 0.08, z0 - 0.1]], 0x5fb3a0);
      k.quad(k.glass, 0, 1.4, z0 + 0.03, 1.5, 2.6, 0x3e5f7a);
      k.box(0, 2.78, z0 + 0.06, 1.8, 0.16, 0.12, 0x6b4a33);
      for (const sx of [-1, 1]) k.box(sx * 0.82, 1.4, z0 + 0.06, 0.14, 2.8, 0.12, 0x6b4a33);
      for (const sx of [-1, 1]) windowAt(k, rnd, sx * (span / 2 - 0.4), 0.9, z0, 0.8, 2.0, { tall: true });
      if (sign) {
        const sw = Math.min(span, 4.6), sh = sw / (CELL_W / CELL_H);
        k.box(0, G - 0.45, z0 + 0.05, sw + 0.16, sh + 0.16, 0.08, trim);
        k.quad(k.sign, 0, G - 0.45, z0 + 0.12, sw, sh, 0xffffff, sign);
      }
      return;
    }
    if (kind === "warehouse" && front) {
      // two big roller doors with ribs, and a sign between
      const dw = Math.min(3.2, (L - 2) / 2.4);
      for (const sx of [-1, 1]) {
        const cx = sx * (L / 4);
        k.box(cx, (G - 0.4) / 2, z0 + 0.03, dw, G - 0.4, 0.06, 0xb7bec6);
        for (let r = 1; r < 9; r++) k.box(cx, ((G - 0.4) * r) / 9, z0 + 0.07, dw, 0.04, 0.03, 0x8e969f);
        k.box(cx, G - 0.3, z0 + 0.08, dw + 0.3, 0.2, 0.16, trim);
      }
      if (sign) {
        const sw = Math.min(L / 2 - 0.6, 3.6), sh = sw / (CELL_W / CELL_H);
        k.quad(k.sign, 0, G - 0.6, z0 + 0.05, sw, sh, 0xffffff, sign);
      }
      return;
    }
    if (kind === "flats" && front) {
      // the front door, with a canopy, between ground-floor windows
      k.quad(k.glass, 0, 1.2, z0 + 0.03, 1.5, 2.4, 0x3e6a8c);
      for (const sx of [-1, 0, 1]) k.box(sx * 0.78, 1.2, z0 + 0.06, 0.1, 2.4, 0.1, 0x39424e);
      k.box(0, 2.45, z0 + 0.06, 1.7, 0.12, 0.1, 0x39424e);
      k.box(0, 2.85, z0 + 0.5, 2.2, 0.12, 1.0, trim);
      for (const sx of [-1, 1]) k.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), sx * 1.0, 2.4, z0 + 0.95, METAL);
      for (const sx of [-1, 1]) if (L > 4.5) windowAt(k, rnd, sx * (L / 4 + 0.5), 0.95, z0, Math.min(1.2, L / 4 - 0.5), 1.5, {});
      return;
    }
    if (kind === "office") { ribbon(L, z0, 0, G); return; }
    if (kind === "warehouse") return;
    // the other sides: plain windows on the ground floor
    const bays = Math.max(1, Math.round((L - 0.6) / 2.7));
    const bay = (L - 0.6) / bays;
    for (let b = 0; b < bays; b++) windowAt(k, rnd, -L / 2 + 0.3 + (b + 0.5) * bay, 0.95, z0, Math.min(1.2, bay * 0.5), Math.min(1.5, G * 0.45), {});
  }

  /** An office floor: a band of glass with slim mullions, the wall showing between floors. */
  function ribbon(L: number, z0: number, fy: number, hgt = fh): void {
    const y0 = fy + 0.65, y1 = fy + hgt - 0.25;
    k.quad(k.glass, 0, (y0 + y1) / 2, z0 + 0.02, L - 0.5, y1 - y0, tintTo(0x4c7ea6, 0x8fb8d4, rnd() * 0.4));
    const n = Math.max(2, Math.round((L - 0.5) / 1.4));
    for (let m = 0; m <= n; m++) k.box(-L / 2 + 0.25 + ((L - 0.5) * m) / n, (y0 + y1) / 2, z0 + 0.04, 0.07, y1 - y0, 0.08, 0xeef1f4);
    k.box(0, y1 + 0.03, z0 + 0.04, L - 0.5, 0.06, 0.08, 0xeef1f4);
    k.box(0, y0 - 0.03, z0 + 0.05, L - 0.5, 0.06, 0.1, 0xeef1f4);
  }

  /** A balcony: a French window behind a slab with railings and maybe a pot plant. */
  function balcony(x: number, fy: number, z0: number, bw: number, fh: number): void {
    const dh = Math.min(2.15, fh - 0.45);
    windowAt(k, rnd, x, fy + 0.12, z0, Math.min(1.1, bw * 0.55), dh, { tall: true });
    const out = 0.85;
    k.box(x, fy + 0.06, z0 + out / 2, bw, 0.14, out, trim);
    const rail = 0.9;
    k.box(x, fy + rail, z0 + out - 0.03, bw, 0.06, 0.06, 0x39424e);
    for (const sx of [-1, 1]) k.box(x + sx * (bw / 2 - 0.03), fy + rail / 2 + 0.06, z0 + out / 2, 0.05, 0.06, out, 0x39424e);
    for (const sx of [-1, 1]) k.box(x + sx * (bw / 2 - 0.03), fy + rail, z0 + out / 2, 0.06, 0.06, out, 0x39424e);
    const posts = Math.max(4, Math.round(bw / 0.16));
    for (let p = 0; p <= posts; p++) k.box(x - bw / 2 + (bw * p) / posts, fy + rail / 2 + 0.07, z0 + out - 0.03, 0.025, rail - 0.1, 0.025, 0x39424e);
    if (rnd() < 0.6) {
      const px = x + (rnd() < 0.5 ? -1 : 1) * (bw / 2 - 0.3);
      k.geo(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 10), px, fy + 0.27, z0 + out - 0.3, 0xb5653d);
      k.geo(new THREE.IcosahedronGeometry(0.24, 1), px, fy + 0.55, z0 + out - 0.3, 0x4f9a3c);
    }
  }
}

/** The same building turned to look out of its side `side` (0 front, 1 right, 2 back, 3 left). */
function rotated(f: Frame, side: number): Frame {
  // read the frame's own origin and axes back out of it
  const o = f.p(0, 0, 0), ax = f.n(1, 0, 0);
  const a = Math.atan2(-ax[2], ax[0]) + [0, Math.PI / 2, Math.PI, -Math.PI / 2][side];
  return new Frame(o[0], o[2], Math.cos(a), Math.sin(a), o[1]);
}
