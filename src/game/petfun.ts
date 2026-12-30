/**
 * petfun.ts — two games by the start beach:
 *  - fetch: a little red kennel with a basket of sticks. A kid throws a stick and their pet (or
 *    Biscuit, the kennel's puppy, for a kid with no pet) dashes after it, picks it up in its mouth
 *    and trots back with it.
 *  - hopscotch: a chalk hopscotch painted on paving stones, squares 1 to 10. Hop up it in order;
 *    each square chimes a note higher and lights up.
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

function makeStick(): THREE.Group {
  const g = new THREE.Group();
  const bark = std(0x8a5a32, 0.9);
  const s = put(g, new THREE.CylinderGeometry(0.03, 0.035, 0.62, 6), bark, 0, 0, 0);
  s.rotation.z = Math.PI / 2;
  const twig = put(g, new THREE.CylinderGeometry(0.015, 0.02, 0.18, 5), bark, 0.1, 0.06, 0);
  twig.rotation.z = -0.7;
  return g;
}

export interface Kennel {
  /** Where the kennel's puppy sits, in front of its door. */
  door: THREE.Vector3;
  /** The basket of sticks (a kid stands by it to throw one). */
  basket: THREE.Vector3;
  /** The middle of the kennel. */
  centre: THREE.Vector3;
}

/** A kennel at (x, z) on ground height y, its door facing -x, with a basket of sticks to its +z side. */
export function buildKennel(w: CastleWorld, x: number, z: number, y: number): Kennel {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const red = std(0xd9483b, 0.7), white = std(0xfff4e0, 0.8), roof = std(0x5a6b8c, 0.7), dark = std(0x2a1d16, 0.95);
  // walls with a round-topped doorway on the -x side
  put(g, new THREE.BoxGeometry(1.3, 0.9, 1.2), red, 0, 0.45, 0);
  put(g, new THREE.PlaneGeometry(0.5, 0.5), dark, -0.672, 0.3, 0, false).rotation.y = -Math.PI / 2;
  const arch = put(g, new THREE.CircleGeometry(0.25, 16, 0, Math.PI), dark, -0.672, 0.55, 0, false);
  arch.rotation.y = -Math.PI / 2;
  // a pitched roof
  for (const s of [-1, 1]) {
    const r = put(g, new THREE.BoxGeometry(1.5, 0.06, 0.82), roof, 0, 1.12, s * 0.33);
    r.rotation.x = s * 0.62;
  }
  put(g, new THREE.BoxGeometry(1.5, 0.08, 0.08), white, 0, 1.36, 0);
  // gable ends
  for (const s of [-1, 1]) {
    const tri = new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 0.45)]);
    const gm = put(g, new THREE.ShapeGeometry(tri), red, s * 0.651, 0.9, 0);
    gm.rotation.y = s * Math.PI / 2;
    (gm.material as THREE.Material).side = THREE.DoubleSide;
  }
  // a name plate over the door: a bone
  const plate = document.createElement("canvas");
  plate.width = 128; plate.height = 48;
  const px = plate.getContext("2d")!;
  px.fillStyle = "#fff4e0";
  px.beginPath(); px.arc(16, 14, 12, 0, 7); px.arc(16, 34, 12, 0, 7); px.arc(112, 14, 12, 0, 7); px.arc(112, 34, 12, 0, 7); px.fill();
  px.fillRect(14, 10, 100, 28);
  px.fillStyle = "#7a5230"; px.font = `bold 22px ${UI_FONT}`; px.textAlign = "center"; px.fillText("BISCUIT", 64, 32);
  const pt = new THREE.CanvasTexture(plate);
  pt.colorSpace = THREE.SRGBColorSpace;
  const pm = put(g, new THREE.PlaneGeometry(0.56, 0.21), new THREE.MeshStandardMaterial({ map: pt, transparent: true, roughness: 0.9 }), -0.665, 0.98, 0, false);
  pm.rotation.y = -Math.PI / 2;
  // a water bowl
  put(g, new THREE.CylinderGeometry(0.16, 0.13, 0.08, 14), std(0x2f80ed, 0.4), -0.85, 0.04, -0.55);
  put(g, new THREE.CylinderGeometry(0.13, 0.13, 0.01, 14), std(0x8fd3ff, 0.1), -0.85, 0.075, -0.55, false);
  // the basket of sticks
  const bx = -0.3, bz = 1.25;
  put(g, new THREE.CylinderGeometry(0.3, 0.24, 0.4, 14, 1, true), std(0xc9a26b, 0.9, { side: THREE.DoubleSide }), bx, 0.2, bz);
  put(g, new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), std(0x8a6a42, 0.9), bx, 0.02, bz);
  put(g, new THREE.TorusGeometry(0.3, 0.025, 6, 18), std(0xa07a4a, 0.9), bx, 0.4, bz).rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const st = makeStick();
    st.position.set(bx + Math.cos(i * 1.3) * 0.1, 0.45, bz + Math.sin(i * 1.3) * 0.1);
    st.rotation.set(0.3 * Math.sin(i), i * 0.7, Math.PI / 2 - 0.35 + (i % 2) * 0.3);
    g.add(st);
  }
  // the sign
  const post = put(g, new THREE.BoxGeometry(0.07, 1.3, 0.07), std(0x8a5a32, 0.8), 0.45, 0.65, 1.35);
  post.castShadow = true;
  const board = signBoard("FETCH!", "throw a stick 🐶", "#d9483b");
  board.position.set(0.45, 1.25, 1.39);
  g.add(board);
  w.solids.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.65, maxZ: z + 0.65, topY: y + 1.4 });
  w.solids.push({ minX: x + bx - 0.3, maxX: x + bx + 0.3, minZ: z + bz - 0.3, maxZ: z + bz + 0.3, topY: y + 0.45 });
  return {
    door: new THREE.Vector3(x - 1.2, y, z),
    basket: new THREE.Vector3(x + bx, y, z + bz),
    centre: new THREE.Vector3(x, y, z),
  };
}

/**
 * One stick on its way: it flies in an arc, lands, gets picked up by the dog, and is carried back.
 * The dog itself is moved by its owner: `update` says where it should run.
 */
export class FetchStick {
  readonly stick = makeStick();
  phase: "idle" | "fly" | "wait" | "back" | "lying" = "idle";
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private t = 0;
  private carriedBy: THREE.Object3D | null = null;

  constructor(private scene: THREE.Object3D) {
    this.stick.visible = false;
    scene.add(this.stick);
  }

  get busy(): boolean {
    return this.phase === "fly" || this.phase === "wait" || this.phase === "back";
  }

  /** Where the stick lies after the dog dropped it at the kid's feet (null if it isn't lying about). */
  get lyingAt(): THREE.Vector3 | null {
    return this.phase === "lying" ? this.stick.position : null;
  }

  /** Where the stick is now (or will land). */
  get landing(): THREE.Vector3 {
    return this.to;
  }

  throw(from: THREE.Vector3, to: THREE.Vector3): void {
    this.drop();
    this.from.copy(from);
    this.to.copy(to);
    this.t = 0;
    this.phase = "fly";
    this.stick.visible = true;
    this.stick.position.copy(from);
  }

  /** Put the stick away: nothing to fetch. */
  drop(): void {
    this.release();
    this.stick.visible = false;
    this.phase = "idle";
  }

  private release(): void {
    if (this.carriedBy) {
      this.carriedBy.remove(this.stick);
      this.scene.add(this.stick);
      this.carriedBy = null;
    }
  }

  /** The dog lets go: the stick lies on the ground in front of it, ready to throw again. */
  private layDown(dog: THREE.Object3D, groundY: number): void {
    const f = dog.rotation.y;
    this.release();
    this.stick.position.set(dog.position.x + Math.sin(f) * 0.55, groundY + 0.04, dog.position.z + Math.cos(f) * 0.55);
    this.stick.rotation.set(0, f + Math.PI / 2, 0);
    this.stick.visible = true;
    this.phase = "lying";
  }

  /**
   * Move the stick along. `dog` is the fetching dog's group, `kid` the thrower.
   * Returns where the dog should run (and how close it should get), and what just happened.
   */
  update(dt: number, dog: THREE.Object3D, kid: THREE.Vector3): { x: number; z: number; reach: number; event: null | "landed" | "picked" | "brought" } | null {
    if (this.phase === "idle" || this.phase === "lying") return null;
    this.t += dt;
    let event: null | "landed" | "picked" | "brought" = null;
    const dp = dog.position;
    if (this.phase === "fly") {
      const s = Math.min(1, this.t / 0.85);
      this.stick.position.lerpVectors(this.from, this.to, s);
      this.stick.position.y += Math.sin(s * Math.PI) * 2.2;
      this.stick.rotation.set(0, this.t * 3, this.t * 14);
      if (s >= 1) {
        this.phase = "wait";
        this.t = 0;
        this.stick.position.copy(this.to).y += 0.04;
        this.stick.rotation.set(0, Math.random() * 6, 0);
        event = "landed";
      }
      return { x: this.to.x, z: this.to.z, reach: 0.3, event };
    }
    if (this.phase === "wait") {
      if (Math.hypot(dp.x - this.to.x, dp.z - this.to.z) < 0.55 || this.t > 9) {
        // into the dog's mouth (or, if it got stuck, it just appears there)
        this.scene.remove(this.stick);
        dog.add(this.stick);
        this.carriedBy = dog;
        this.stick.position.set(0, 0.42, 0.5);
        this.stick.rotation.set(0, 0, 0);
        this.phase = "back";
        this.t = 0;
        return { x: kid.x, z: kid.z, reach: 1.0, event: "picked" };
      }
      return { x: this.to.x, z: this.to.z, reach: 0.3, event };
    }
    // back to the kid
    if (Math.hypot(dp.x - kid.x, dp.z - kid.z) < 1.35 || this.t > 12) {
      this.layDown(dog, dp.y);
      return { x: kid.x, z: kid.z, reach: 1.0, event: "brought" };
    }
    return { x: kid.x, z: kid.z, reach: 1.0, event };
  }
}

export interface Hopscotch {
  /** The middle of the hopscotch. */
  centre: THREE.Vector3;
  /** Where to stand to start, just before square 1. */
  start: THREE.Vector3;
  /** The hops in order (each is one square, or two side by side). */
  hops: number;
  /** The middle of each hop's (first) square. */
  spots: THREE.Vector3[];
  /** Which hop (0-based) the point is on, or -1. */
  hopAt(x: number, z: number): number;
  /** Is the point on (or right by) the hopscotch? */
  near(x: number, z: number): boolean;
  /** Light up a hop's squares for a moment. */
  glow(hop: number): void;
  /** Light up the lot (a win). */
  sparkle(): void;
}

const ROWS = [[1], [2], [3], [4, 5], [6], [7, 8], [9], [10]];
const CELL = 0.8;

/** A hopscotch at (x, z) on ground height y: square 1 at the +z end, 10 at the -z end. */
export function buildHopscotch(w: CastleWorld, x: number, z: number, y: number): Hopscotch {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const W = 2.0, L = ROWS.length * CELL + 1.2; // paving with a margin; 0.4 before 1 and 0.8 after 10
  const z1 = L / 2 - 0.6 - CELL / 2;            // the middle of row 1 (local)
  const rowZ = (r: number) => z1 - r * CELL;
  // the paving and its chalk
  const PX = 128;
  const c = document.createElement("canvas");
  c.width = W * PX; c.height = L * PX;
  const cx = c.getContext("2d")!;
  cx.fillStyle = "#d8d2c6"; cx.fillRect(0, 0, c.width, c.height);
  // paving-stone joints
  cx.strokeStyle = "#bdb5a6"; cx.lineWidth = 3;
  for (let yy = 0; yy < c.height; yy += 64) { cx.beginPath(); cx.moveTo(0, yy); cx.lineTo(c.width, yy); cx.stroke(); }
  for (let yy = 0, k = 0; yy < c.height; yy += 64, k++) for (let xx = (k % 2) * 32; xx < c.width; xx += 64) { cx.beginPath(); cx.moveTo(xx, yy); cx.lineTo(xx, yy + 64); cx.stroke(); }
  // canvas y grows toward +z (the canvas top is the -z end, where 10 is)
  const toPx = (lx: number, lz: number) => [(lx + W / 2) * PX, (lz + L / 2) * PX];
  const chalk = ["#ff6b9d", "#ffd93d", "#4fc3f7", "#8ee26b", "#b197fc", "#ff9f43"];
  let ci = 0;
  ROWS.forEach((row, r) => {
    row.forEach((n, k) => {
      const lx = row.length === 1 ? 0 : (k === 0 ? -CELL / 2 : CELL / 2);
      const [px, py] = toPx(lx - CELL / 2, rowZ(r) - CELL / 2);
      const col = chalk[ci++ % chalk.length];
      cx.strokeStyle = col; cx.lineWidth = 7; cx.lineJoin = "round";
      cx.strokeRect(px + 4, py + 4, CELL * PX - 8, CELL * PX - 8);
      cx.fillStyle = "#ffffff"; cx.font = `bold 52px ${UI_FONT}`; cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText(String(n), px + CELL * PX / 2, py + CELL * PX / 2 + 3);
    });
  });
  // a chalk sun past 10, and a smiley at the start
  {
    const [sx, sy] = toPx(0, rowZ(ROWS.length - 1) - CELL * 0.95);
    cx.strokeStyle = "#ffd93d"; cx.lineWidth = 6;
    cx.beginPath(); cx.arc(sx, sy, 22, 0, 7); cx.stroke();
    for (let a = 0; a < 8; a++) { cx.beginPath(); cx.moveTo(sx + Math.cos(a * 0.785) * 30, sy + Math.sin(a * 0.785) * 30); cx.lineTo(sx + Math.cos(a * 0.785) * 42, sy + Math.sin(a * 0.785) * 42); cx.stroke(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  put(g, new THREE.BoxGeometry(W, 0.5, L), std(0xcfc8ba, 0.95), 0, -0.22, 0, false);
  const top = put(g, new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 0, 0.032, 0, false);
  top.rotation.x = -Math.PI / 2;
  w.platforms.push({ kind: "box", x, z, r: 0, hw: W / 2, hd: L / 2, topY: y + 0.03, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh: top, squashT: 0 });
  // the glows: one bright square over each cell
  const glowGeo = new THREE.PlaneGeometry(CELL - 0.1, CELL - 0.1);
  const glows: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }[][] = ROWS.map((row, r) => row.map((_, k) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0, depthWrite: false });
    const lx = row.length === 1 ? 0 : (k === 0 ? -CELL / 2 : CELL / 2);
    const mesh = put(g, glowGeo, mat, lx, 0.04, rowZ(r), false);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    return { mesh, mat, t: 0 };
  }));
  w.anim.push((_t, dt) => {
    for (const row of glows) for (const gl of row) {
      if (gl.t <= 0) continue;
      gl.t = Math.max(0, gl.t - dt);
      gl.mat.opacity = Math.min(1, gl.t * 1.6) * 0.75;
      gl.mesh.visible = gl.t > 0;
    }
  });
  // a little sign at the start
  const post = put(g, new THREE.BoxGeometry(0.07, 1.2, 0.07), std(0x8a5a32, 0.8), 1.35, 0.6, L / 2 - 0.4);
  post.castShadow = true;
  const board = signBoard("HOPSCOTCH", "hop 1 to 10!", "#ff6b9d");
  board.position.set(1.35, 1.12, L / 2 - 0.36);
  g.add(board);
  w.solids.push({ minX: x + 1.3, maxX: x + 1.4, minZ: z + L / 2 - 0.45, maxZ: z + L / 2 - 0.35, topY: y + 1.3 });

  const glow = (hop: number) => { for (const gl of glows[hop] ?? []) { gl.t = 1.1; gl.mesh.visible = true; } };
  return {
    centre: new THREE.Vector3(x, y, z),
    start: new THREE.Vector3(x, y + 0.03, z + rowZ(0) + CELL * 0.95),
    hops: ROWS.length,
    spots: ROWS.map((row, r) => new THREE.Vector3(x + (row.length === 1 ? 0 : -CELL / 2), y + 0.03, z + rowZ(r))),
    hopAt(px: number, pz: number): number {
      const lx = px - x, lz = pz - z;
      if (Math.abs(lx) > CELL + 0.05) return -1;
      const r = Math.round((z1 - lz) / CELL);
      if (r < 0 || r >= ROWS.length || Math.abs(lz - rowZ(r)) > CELL / 2 + 0.05) return -1;
      if (ROWS[r].length === 1 && Math.abs(lx) > CELL / 2 + 0.1) return -1;
      return r;
    },
    near(px: number, pz: number): boolean {
      return Math.abs(px - x) < W / 2 + 0.6 && Math.abs(pz - z) < L / 2 + 0.6;
    },
    glow,
    sparkle(): void { for (let r = 0; r < ROWS.length; r++) glow(r); for (const row of glows) for (const gl of row) gl.t = 2.2; },
  };
}
