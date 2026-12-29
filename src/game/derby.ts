/**
 * derby.ts — the Soapbox Derby: three laps in home-made wooden carts round a winding dirt track on a green
 * hilltop above the clouds, for one or two children and the Sports Field's athletes (four carts in all).
 * Two children each get their own half of the screen (boot.ts draws the picture twice).
 *
 * Made for small hands: the carts roll by themselves. Steer left and right, press JUMP to hop, push
 * forward to go a little faster. In the bends a cart drifts outward, so you lean in with the stick.
 *  - yellow arrows: a push of wind
 *  - puddles: slow and splashy (hop them, or go round)
 *  - logs: hop! (a bump costs a moment)
 *  - stars: three make a coin at the end
 * Nobody can knock anybody out, and there is nothing to throw. "I press toward the mark for the prize."
 * (Philippians 3:14)
 *
 * A cart is not free to go anywhere: it has a place along the track (`s`) and across it (`d`). That keeps
 * everybody going the right way round, and nobody can get lost or stuck.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Player } from "./player";
import type { Rival } from "./sportsday";
import { makeTextSprite, disposeSprite } from "./social";

export interface DerbyCtx {
  scene: THREE.Scene;
  kids: () => Player[];
  nameOf: (k: number) => string;
  athletes: () => Rival[];
  /** What child k is doing with the stick: x right, z forward. */
  stick: (k: number) => { x: number; z: number };
  say: (text: string) => void;
  big: (text: string | null, small?: string, little?: boolean) => void;
  /** The lap and the place of each child, kept on the screen (null: put it away). */
  board: (rows: { lap: number; laps: number; place: number }[] | null) => void;
  sfx: (id: "ui" | "pop" | "whistle" | "whoosh" | "splash" | "clatter" | "star" | "jump" | "win" | "fireworks" | "checkpoint" | "bell") => void;
  burst: (x: number, y: number, z: number, color: number, n?: number) => void;
  /** Little children drift less. */
  easy: () => boolean;
  /** It is over (or was left: null): everybody's place, the stars each child has, and their best lap in seconds. */
  done: (r: { places: number[]; stars: number[]; laps: number[] } | null) => void;
}

const LAPS = 3, HALF = 3.6, EDGE = HALF + 2.3;
const ROLL = 12.2, PUSH = 13.5, SLOW = 7.4, GRAV = 19, HOP = 6.2;
const LATE = 24;
type Kind = "wind" | "puddle" | "log" | "star";
interface Thing { kind: Kind; s: number; d: number; mesh: THREE.Object3D; gone: number }
interface Cart {
  p: Player; rival: Rival | null; group: THREE.Group; wheels: THREE.Object3D[];
  s: number; d: number; v: number; a: number; up: number; vy: number; lap: number;
  wind: number; wobble: number; stars: number; time: number; lapAt: number; best: number; want: number; base: number; cam: number; pos: THREE.Vector3; hit: number; roll: number; /** Hops the driver has made (for tests). */ hops: number;
}
type State = "idle" | "grid" | "race" | "end";
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/** The way round, seen from above (metres from the middle of the hilltop). */
const WAY: [number, number][] = [[0, -23], [20, -25], [37, -17], [41, 1], [30, 13], [16, 10], [5, 0], [-7, -1], [-14, 8], [-16, 20], [-26, 28], [-40, 21], [-44, 3], [-36, -14], [-19, -22]];

export class Derby {
  readonly group = new THREE.Group();
  state: State = "idle";
  private t = 0;
  private clock = 0;
  private built = false;
  private owned: { dispose(): void }[] = [];
  private sprites: THREE.Sprite[] = [];
  /** The track, measured out: place, heading and bend every so often. */
  private readonly at: { x: number; z: number; a: number; k: number }[] = [];
  readonly length: number;
  private carts: Cart[] = [];
  private things: Thing[] = [];
  private models: { group: THREE.Group; wheels: THREE.Object3D[] }[] = [];
  private makers!: Record<Kind, () => THREE.Object3D>;
  private n = 1;
  private lastCount = "";
  private leaveT = 0;
  private place = [1, 2, 3, 4];
  private boardT = 0;
  private finished: number[] = [];

  constructor(private readonly ctx: DerbyCtx, readonly x: number, readonly y: number, readonly z: number) {
    const curve = new THREE.CatmullRomCurve3(WAY.map(([a, b]) => new THREE.Vector3(a, 0, b)), true, "centripetal");
    curve.arcLengthDivisions = 1200;
    this.length = curve.getLength();
    const N = 720;
    for (let i = 0; i < N; i++) { const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N); this.at.push({ x: p.x, z: p.z, a: Math.atan2(t.x, t.z), k: 0 }); }
    // (how sharply it bends: plus is to the right; smoothed a little)
    const ds = this.length / N;
    const raw = this.at.map((p, i) => -wrap(this.at[(i + 1) % N].a - p.a) / ds);
    this.at.forEach((p, i) => { let k = 0; for (let j = -8; j <= 8; j++) k += raw[(i + j + N) % N]; p.k = k / 17; });
  }

  get active(): boolean { return this.state !== "idle"; }
  /** Two children: a picture each. */
  get split(): boolean { return this.active && this.n === 2 && this.state !== "end"; }

  /** The hills of the hilltop (metres above its foot). */
  private hill(x: number, z: number): number { return 1.5 * Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.07) + 0.9 * Math.sin(z * 0.11 - 0.4); }
  private mark(s: number): { x: number; z: number; a: number; k: number } {
    const N = this.at.length, u = (((s % this.length) + this.length) % this.length) / this.length * N, i = Math.floor(u) % N, f = u - Math.floor(u), p = this.at[i], q = this.at[(i + 1) % N];
    return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, a: p.a + wrap(q.a - p.a) * f, k: p.k + (q.k - p.k) * f };
  }
  /** A place on the track in the world: `s` along it, `d` to the right of the middle. */
  private spot(s: number, d: number, out: THREE.Vector3): number {
    const m = this.mark(s), x = m.x - Math.cos(m.a) * d, z = m.z + Math.sin(m.a) * d;
    out.set(this.x + x, this.y + this.hill(x, z), this.z + z);
    return m.a;
  }

  // ── the hilltop ──
  private own<T extends { dispose(): void }>(o: T): T { this.owned.push(o); return o; }
  private build(): void {
    this.built = true;
    this.group.position.set(this.x, this.y, this.z);
    const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => this.own(new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true, to: THREE.Object3D = this.group) => { const o = new THREE.Mesh(this.own(geo), m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };
    // the grass: rolling ground that falls away into the clouds all round
    const rim = (x: number, z: number) => Math.hypot((x + 1) / 52, (z - 1.5) / 37);
    const grass = new THREE.PlaneGeometry(132, 100, 88, 68).rotateX(-Math.PI / 2).translate(-1, 0, 1.5);
    const gp = grass.attributes.position as THREE.BufferAttribute, col = new Float32Array(gp.count * 3), c1 = new THREE.Color(0x86de5c), c2 = new THREE.Color(0x6cc84a), c = new THREE.Color();
    for (let i = 0; i < gp.count; i++) {
      const gx = gp.getX(i), gz = gp.getZ(i), r = rim(gx, gz);
      gp.setY(i, this.hill(gx, gz) - (r > 0.93 ? Math.pow((r - 0.93) * 13, 2) : 0));
      c.copy(c1).lerp(c2, 0.5 + 0.5 * Math.sin(gx * 0.55) * Math.sin(gz * 0.6)); // (mown in soft squares)
      col.set([c.r, c.g, c.b], i * 3);
    }
    grass.setAttribute("color", new THREE.BufferAttribute(col, 3));
    grass.computeVertexNormals();
    add(grass, mat(0xffffff, { vertexColors: true }), false);
    const puffs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, r = 1.14 + rnd(-0.03, 0.13), s = rnd(4.2, 7.4);
      puffs.push(new THREE.SphereGeometry(s, 14, 10).scale(1, 0.55, 1).translate(Math.cos(a) * 52 * r - 1, -7.6 + rnd(-1, 1.4), Math.sin(a) * 37 * r + 1.5));
    }
    add(mergeGeometries(puffs)!, mat(0xffffff, { emissive: 0xdfe9f5, emissiveIntensity: 0.35, roughness: 1 }), false);
    for (const g of puffs) g.dispose();
    // the track: a sandy ribbon with striped edges, laid over the hills
    const ribbon = (from: number, to: number, lift: number, paint: (i: number) => number | null, across = 4) => {
      const pos: number[] = [], cols: number[] = [], idx: number[] = [], N = 360;
      for (let i = 0; i <= N; i++) {
        const m = this.mark((i / N) * this.length), k = paint(i);
        c.setHex(k ?? 0xffffff);
        for (let j = 0; j <= across; j++) {
          const d = from + ((to - from) * j) / across, px = m.x - Math.cos(m.a) * d, pz = m.z + Math.sin(m.a) * d;
          pos.push(px, this.hill(px, pz) + lift, pz);
          cols.push(c.r, c.g, c.b);
          if (i < N && j < across) { const q = i * (across + 1) + j; idx.push(q, q + across + 1, q + 1, q + 1, q + across + 1, q + across + 2); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const both = mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
    add(ribbon(-HALF, HALF, 0.05, () => 0xe6bf86, 6), both, false);
    const stripe = (i: number) => (Math.floor(i / 2) % 2 ? 0xffffff : 0xff8c5a);
    add(ribbon(-HALF - 0.42, -HALF, 0.075, stripe, 1), both, false);
    add(ribbon(HALF, HALF + 0.42, 0.075, stripe, 1), both, false);
    // dashes down the middle
    const dashes: THREE.BufferGeometry[] = [], v = new THREE.Vector3();
    for (let s = 6; s < this.length - 3; s += 7) { const m = this.mark(s); dashes.push(new THREE.BoxGeometry(0.2, 0.02, 2.2).rotateY(m.a).translate(m.x, this.hill(m.x, m.z) + 0.055, m.z)); }
    add(mergeGeometries(dashes)!, mat(0xfff6df), false);
    for (const g of dashes) g.dispose();
    // straw bales on the outside of the bends, and round trees and bushes on the grass
    const bales: THREE.BufferGeometry[] = [], trunks: THREE.BufferGeometry[] = [], tops: THREE.BufferGeometry[] = [], blooms: THREE.BufferGeometry[] = [];
    for (let s = 0; s < this.length; s += 2.3) {
      const m = this.mark(s);
      if (Math.abs(m.k) < 0.035) continue;
      const d = -Math.sign(m.k) * (EDGE + 0.75), px = m.x - Math.cos(m.a) * d, pz = m.z + Math.sin(m.a) * d;
      if (this.near(px, pz) < EDGE + 0.5) continue;
      bales.push(new THREE.BoxGeometry(0.9, 0.75, 1.7).rotateY(m.a).translate(px, this.hill(px, pz) + 0.34, pz));
    }
    add(mergeGeometries(bales)!, mat(0xf0cd62));
    for (let i = 0; i < 420 && tops.length < 46; i++) {
      const px = rnd(-50, 48), pz = rnd(-34, 37);
      if (rim(px, pz) > 0.9 || this.near(px, pz) < EDGE + 2.4) continue;
      const h = this.hill(px, pz), big = Math.random() < 0.55, s = big ? rnd(1.1, 1.7) : rnd(0.45, 0.75);
      if (big) trunks.push(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 8).translate(px, h + 0.7, pz));
      tops.push(new THREE.IcosahedronGeometry(s, 2).scale(1, 1.08, 1).translate(px, h + (big ? 1.5 + s * 0.7 : s * 0.5), pz));
      for (let f = 0; f < 5; f++) { const fx = px + rnd(-2.4, 2.4), fz = pz + rnd(-2.4, 2.4); if (this.near(fx, fz) > EDGE + 0.6) blooms.push(new THREE.SphereGeometry(0.12, 8, 6).translate(fx, this.hill(fx, fz) + 0.14, fz)); }
    }
    add(mergeGeometries(tops)!, mat(0x45b04a));
    if (trunks.length) add(mergeGeometries(trunks)!, mat(0x8a5a33));
    if (blooms.length) add(mergeGeometries(blooms)!, mat(0xff8fb8), false);
    for (const g of [...bales, ...trunks, ...tops, ...blooms]) g.dispose();
    // the start and finish: a chequered line and an arch
    const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 160;
    const g2 = cv.getContext("2d")!;
    for (let i = 0; i < 32; i++) for (let j = 0; j < 5; j++) { g2.fillStyle = (i + j) % 2 ? "#ffffff" : "#2b2b33"; g2.fillRect(i * 32, j * 32, 32, 32); }
    const chequers = this.own(new THREE.CanvasTexture(cv)); chequers.colorSpace = THREE.SRGBColorSpace;
    const m0 = this.mark(0), y0 = this.hill(m0.x, m0.z);
    const gate = new THREE.Group(); gate.position.set(m0.x, y0, m0.z); gate.rotation.y = m0.a; this.group.add(gate);
    const line = add(new THREE.PlaneGeometry(HALF * 2, 1.15).rotateX(-Math.PI / 2), mat(0xffffff, { map: chequers }), false, gate); line.position.y = 0.09;
    const cw = document.createElement("canvas"); cw.width = 1024; cw.height = 150;
    const g3 = cw.getContext("2d")!;
    g3.fillStyle = "#ff7a3d"; g3.fillRect(0, 0, 1024, 150); g3.fillStyle = "#ffffff"; g3.textAlign = "center"; g3.textBaseline = "middle"; g3.font = '900 92px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif'; g3.fillText("🏁 SOAPBOX DERBY 🏁", 512, 80, 980);
    const words = this.own(new THREE.CanvasTexture(cw)); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 8;
    const pole = mat(0xffffff), banner = mat(0xffffff, { map: words }), back = mat(0xff7a3d);
    for (const sx of [-1, 1]) { const o = add(new THREE.CylinderGeometry(0.16, 0.2, 5.2, 12), pole, true, gate); o.position.set(sx * (EDGE + 0.3), 2.5, 0); }
    // (the words face the carts coming to the line, and their backs once they are through)
    add(new THREE.BoxGeometry(EDGE * 2 + 0.8, 1.35, 0.14), back, true, gate).position.set(0, 4.7, 0);
    for (const side of [0, Math.PI]) { const o = add(new THREE.PlaneGeometry(EDGE * 2 + 0.6, 1.25), banner, false, gate); o.position.set(0, 4.7, side ? -0.08 : 0.08); o.rotation.y = side; }
    // the things on the track
    const arrow = new THREE.Shape(); arrow.moveTo(0, 0.75); arrow.lineTo(0.62, 0); arrow.lineTo(0.26, 0); arrow.lineTo(0.26, -0.62); arrow.lineTo(-0.26, -0.62); arrow.lineTo(-0.26, 0); arrow.lineTo(-0.62, 0); arrow.closePath();
    const pad = this.own(new THREE.BoxGeometry(1.9, 0.04, 2.5)), arr = this.own(new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2).rotateY(Math.PI)), padM = mat(0x36c5e0, { emissive: 0x0d6f86, emissiveIntensity: 0.4 }), arrM = mat(0xfff06a, { emissive: 0xb39200, emissiveIntensity: 0.6, side: THREE.DoubleSide });
    const pud = this.own(new THREE.CircleGeometry(1.15, 26).rotateX(-Math.PI / 2)), pudM = mat(0x58aef2, { roughness: 0.12, metalness: 0.1 }), mudM = mat(0xb98f5e);
    const logG = this.own(new THREE.CylinderGeometry(0.24, 0.27, 2.7, 14).rotateZ(Math.PI / 2)), logM = mat(0x96623a), endG = this.own(new THREE.CircleGeometry(0.25, 16)), endM = mat(0xe8c79a);
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.45; if (i) st.lineTo(Math.cos(a) * r, -Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
    st.closePath();
    const starG = this.own(new THREE.ExtrudeGeometry(st, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.06)), starM = mat(0xffd23d, { emissive: 0x8a5a00, roughness: 0.35, metalness: 0.3 });
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = !cast; return o; };
    this.makers = {
      wind: () => { const g = new THREE.Group(), p = mesh(pad, padM); for (const dz of [-0.55, 0.55]) { const a = mesh(arr, arrM); a.position.set(0, 0.05, dz); g.add(a); } g.add(p); return g; },
      puddle: () => { const g = new THREE.Group(), m = mesh(pud, mudM), w = mesh(pud, pudM); m.scale.set(1.14, 1, 0.98); w.position.y = 0.012; w.scale.set(1, 1, 0.84); g.add(m, w); return g; },
      log: () => { const g = new THREE.Group(), l = mesh(logG, logM, true); l.position.y = 0.22; g.add(l); for (const sx of [-1, 1]) { const e = mesh(endG, endM); e.position.set(sx * 1.36, 0.22, 0); e.rotation.y = (sx * Math.PI) / 2; g.add(e); } return g; },
      star: () => mesh(starG, starM, true),
    };
    // four carts
    const hues = [0x2f7df6, 0xf97316, 0x2bb673, 0x9b5de5, 0xf2b705];
    const body = this.own(mergeGeometries([
      new THREE.BoxGeometry(0.98, 0.3, 1.5).translate(0, 0.42, -0.12), new THREE.BoxGeometry(0.1, 0.24, 1.2).translate(-0.46, 0.66, -0.2), new THREE.BoxGeometry(0.1, 0.24, 1.2).translate(0.46, 0.66, -0.2),
      new THREE.CylinderGeometry(0.2, 0.52, 0.75, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.44, 0.98),
    ].map((g) => g.toNonIndexed()))!);
    const plank = this.own(mergeGeometries([new THREE.BoxGeometry(0.86, 0.74, 0.1).translate(0, 0.88, -0.78), new THREE.BoxGeometry(1.42, 0.08, 0.1).translate(0, 0.28, 0.72), new THREE.BoxGeometry(1.42, 0.08, 0.1).translate(0, 0.28, -0.62), new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8).rotateX(-0.9).translate(0, 0.86, 0.42)].map((g) => g.toNonIndexed()))!);
    const wheel = this.own(mergeGeometries([new THREE.TorusGeometry(0.23, 0.065, 8, 20).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10).rotateZ(Math.PI / 2), new THREE.BoxGeometry(0.05, 0.44, 0.05), new THREE.BoxGeometry(0.05, 0.05, 0.44)].map((g) => g.toNonIndexed()))!);
    const turn = this.own(new THREE.TorusGeometry(0.17, 0.028, 8, 18));
    const number = this.own(new THREE.CircleGeometry(0.25, 28));
    const woodM = mat(0xb98555), tyre = mat(0x3a3a44);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), b = mesh(body, mat(hues[i], { roughness: 0.5 }), true), w = mesh(plank, woodM, true), h = mesh(turn, tyre);
      h.position.set(0, 1.08, 0.24); h.rotation.x = -0.9;
      g.add(b, w, h);
      const wheels = [[-0.72, 0.72], [0.72, 0.72], [-0.72, -0.62], [0.72, -0.62]].map(([wx, wz]) => { const o = mesh(wheel, tyre, true); o.position.set(wx, 0.29, wz); g.add(o); return o; });
      // its number, painted on the back of the seat and on the nose
      const cn = document.createElement("canvas"); cn.width = cn.height = 128;
      const q = cn.getContext("2d")!;
      q.fillStyle = "#ffffff"; q.beginPath(); q.arc(64, 64, 60, 0, Math.PI * 2); q.fill();
      q.fillStyle = `#${hues[i].toString(16).padStart(6, "0")}`; q.textAlign = "center"; q.textBaseline = "middle"; q.font = '900 92px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif'; q.fillText(String(i + 1), 64, 70);
      const nt = this.own(new THREE.CanvasTexture(cn)); nt.colorSpace = THREE.SRGBColorSpace;
      const nm = mat(0xffffff, { map: nt, transparent: true, roughness: 0.6 }), back = mesh(number, nm), nose = mesh(number, nm);
      back.position.set(0, 0.9, -0.836); back.rotation.y = Math.PI;
      nose.position.set(0, 0.665, 0.83); nose.rotation.set(-Math.PI / 2 + 0.2, 0, Math.PI, "YXZ"); nose.scale.setScalar(0.72);
      g.add(back, nose);
      this.group.add(g);
      this.models.push({ group: g, wheels });
    }
    void v;
  }
  /** How far this place (from the middle of the hilltop) is from the middle of the track. */
  private near(x: number, z: number): number { let b = Infinity; for (let i = 0; i < this.at.length; i += 4) { const p = this.at[i], d = Math.hypot(p.x - x, p.z - z); if (d < b) b = d; } return b; }

  /** Lay the track's surprises out: a new way every race. */
  private lay(): void {
    for (const t of this.things) t.mesh.removeFromParent();
    this.things = [];
    const L = this.length, put = (kind: Kind, s: number, d: number) => {
      const mesh = this.makers[kind](), v = new THREE.Vector3(), a = this.spot(s, d, v);
      mesh.position.set(v.x - this.x, v.y - this.y + (kind === "star" ? 0.75 : 0.1), v.z - this.z);
      mesh.rotation.y = a;
      // (lying flat on the slope)
      if (kind === "wind" || kind === "puddle") { const f = new THREE.Vector3(); this.spot(s + 0.6, d, f); mesh.rotation.order = "YXZ"; mesh.rotation.x = -Math.atan2(f.y - v.y, 0.6); this.spot(s, d + 0.6, f); mesh.rotation.z = -Math.atan2(f.y - v.y, 0.6); }
      this.group.add(mesh);
      this.things.push({ kind, s: ((s % L) + L) % L, d, mesh, gone: 0 });
    };
    // the lap in ten stretches, the first one clear for the start
    const plan: Kind[][] = [["wind", "star"], ["puddle", "star"], ["log"], ["wind", "puddle"], ["star", "star"], ["puddle", "wind"], ["log", "star"], ["star", "puddle"], ["wind", "star"]];
    plan.sort(() => Math.random() - 0.5).forEach((stretch, i) => {
      const s0 = L * (0.11 + i * 0.096);
      const side = Math.random() < 0.5 ? -1 : 1;
      stretch.forEach((k, j) => {
        const s = s0 + j * L * 0.045, d = (j ? -side : side) * rnd(0.6, 2.2);
        if (k === "star") for (let q = 0; q < 3; q++) put("star", s + q * 1.9, d + q * -Math.sign(d) * 0.35);
        else put(k, s, k === "log" ? side * rnd(0.7, 1.9) : d);
      });
    });
  }

  // ── a race ──
  start(): void {
    if (this.active) return;
    if (!this.built) this.build();
    const kids = this.ctx.kids(), rivals = this.ctx.athletes();
    this.n = Math.min(2, kids.length);
    const rest = this.n === 2 ? Math.floor(Math.random() * 3) : -1, field = rivals.filter((_, i) => i !== rest);
    const who = [...kids.slice(0, this.n).map((p) => ({ p, rival: null as Rival | null })), ...field.map((r) => ({ p: r.p, rival: r as Rival | null }))];
    this.lay();
    // four abreast; the children in the middle
    const lanes = this.n === 2 ? [-0.9, 0.9, -2.7, 2.7] : [-0.9, 0.9, -2.7, 2.7], hue = this.n === 2 ? [0, 1, 2, 3] : [0, 1, 2, 3];
    this.carts = who.map((o, i) => ({
      ...o, group: this.models[hue[i]].group, wheels: this.models[hue[i]].wheels, s: this.length - 3.2, d: lanes[i], v: 0, a: 0, up: 0, vy: 0, lap: -1, wind: 0, wobble: 0, stars: 0, time: 0, lapAt: 0, best: 0,
      want: lanes[i], base: rnd(12.3, 12.8) - (this.ctx.easy() ? 0.7 : 0) + (i - this.n) * 0.12, cam: this.mark(this.length - 3.2).a, pos: new THREE.Vector3(), hit: 0, roll: 0, hops: 0,
    }));
    for (const c of this.carts) c.p.invuln = 0; // (no blinking: they may have only just arrived)
    this.finished = [];
    this.leaveT = 0; this.clock = 0; this.lastCount = ""; this.boardT = 0;
    this.ctx.scene.add(this.group);
    this.go("grid");
    this.ctx.say('🏁 Three laps! Steer left and right, and JUMP the logs and puddles. "I press toward the mark for the prize." (Philippians 3:14)');
  }
  private go(s: State): void { this.state = s; this.t = 0; }
  private who(i: number): string { return i < this.n ? this.ctx.nameOf(i) : this.carts[i].rival?.name ?? "A friend"; }
  /** How far round a cart is, laps and all. */
  private far(c: Cart): number { return c.lap * this.length + c.s; }

  /** A child pressed JUMP. */
  press(k: number): void {
    const c = this.carts[k];
    if (!c || this.state !== "race" || this.finished.includes(k)) return;
    if (c.up <= 0.02) { c.vy = HOP; c.up = 0.03; c.hops++; this.ctx.sfx("jump"); }
  }

  update(dt: number): void {
    if (!this.active) return;
    if (this.ctx.kids().length < this.n) { this.stop(); return; }
    this.t += dt;
    if (this.leaveT > 0) this.leaveT -= dt;
    if (this.state === "grid") {
      const n = this.t < 1.6 ? "Soapbox Derby" : this.t < 2.6 ? "3" : this.t < 3.6 ? "2" : this.t < 4.6 ? "1" : "GO!";
      if (n !== this.lastCount) { this.lastCount = n; this.ctx.big(n === "Soapbox Derby" ? "🏁" : n, n === "Soapbox Derby" ? n : n === "GO!" ? "" : "Get ready…"); this.ctx.sfx(n === "GO!" ? "whistle" : n === "Soapbox Derby" ? "ui" : "pop"); }
      if (this.t >= 4.6) this.go("race");
    } else if (this.state === "race") {
      if (this.t > 0.9 && this.t - dt <= 0.9) this.ctx.big(null);
      this.clock += dt;
    } else if (this.t > 7) {
      const places = this.place.slice(), kids = this.carts.slice(0, this.n);
      this.close();
      this.ctx.done({ places, stars: kids.map((c) => c.stars), laps: kids.map((c) => c.best) });
      return;
    }
    for (const t of this.things) {
      if (t.gone > 0 && (t.gone -= dt) <= 0) t.mesh.visible = true;
      if (t.kind === "star" && t.mesh.visible) { t.mesh.rotation.y += dt * 2.4; }
    }
    this.carts.forEach((c, i) => this.drive(c, i, dt));
    this.jostle(dt);
    this.carts.forEach((c) => this.pose(c, dt));
    if (this.state === "race") this.rank(dt);
  }

  private drive(c: Cart, i: number, dt: number): void {
    const racing = this.state === "race" || this.state === "end", m = this.mark(c.s), kid = i < this.n && !this.finished.includes(i);
    let steer = 0, top = 0;
    if (racing) {
      if (kid) {
        const st = this.ctx.stick(i);
        steer = st.x;
        top = st.z > 0.3 ? PUSH : st.z < -0.5 ? 5 : ROLL;
      } else {
        this.think(c, i, dt);
        steer = THREE.MathUtils.clamp((c.want - c.d) * 0.9 + m.k * 7, -1, 1);
        // (they wait a little for a child who is behind, and hurry a little after one who is ahead)
        const lead = Math.max(...this.carts.slice(0, this.n).map((k) => this.far(k)));
        top = c.base + THREE.MathUtils.clamp((lead - this.far(c)) * (this.ctx.easy() ? 0.07 : 0.045), this.ctx.easy() ? -3 : -1.7, 1.3);
      }
      if (this.finished.includes(i) || this.state === "end") top = Math.min(top || 9, 8);
    }
    if (Math.abs(c.d) > HALF + 0.3 && c.up < 0.05) top = Math.min(top, SLOW);
    if (c.wind > 0) { c.wind -= dt; top += 6; }
    if (c.wobble > 0) c.wobble -= dt;
    c.v += (top - c.v) * Math.min(1, dt * (top > c.v ? (c.wind > 0 ? 5 : 1.5) : 2.2));
    c.a += (steer * 0.52 - c.a) * Math.min(1, dt * 7);
    // round a bend a cart is carried outward: lean in
    const drift = -m.k * c.v * c.v * (kid ? (this.ctx.easy() ? 0.07 : 0.12) : 0.07);
    c.d += (Math.sin(c.a) * c.v + drift) * dt * (c.up > 0.05 ? 0.7 : 1);
    if (Math.abs(c.d) > EDGE) { c.d = Math.sign(c.d) * EDGE; c.v *= 1 - dt * 1.2; }
    const was = c.s;
    c.s += (c.v * Math.cos(c.a) * dt) / THREE.MathUtils.clamp(1 - c.d * m.k, 0.72, 1.35);
    if (c.up > 0 || c.vy > 0) { c.vy -= GRAV * dt; c.up = Math.max(0, c.up + c.vy * dt); if (c.up === 0) c.vy = 0; }
    if (c.s >= this.length) {
      c.s -= this.length;
      c.lap++;
      if (c.lap > 0) { const lap = this.clock - c.lapAt; if (!c.best || lap < c.best) c.best = lap; }
      c.lapAt = this.clock;
      if (c.lap >= LAPS && !this.finished.includes(i)) { this.finished.push(i); c.time = this.clock; if (i < this.n) { this.ctx.sfx("win"); this.ctx.burst(c.pos.x, c.pos.y + 2, c.pos.z, 0xffd23d, 30); } }
      else if (i < this.n && c.lap > 0) { this.ctx.sfx("bell"); if (this.n === 1) this.ctx.big(c.lap === LAPS - 1 ? "Last lap!" : `Lap ${c.lap + 1}`, "", true); this.lapNote = 1.2; }
    }
    if (racing) this.meet(c, i, was);
  }
  private lapNote = 0;

  /** What the cart has just rolled over. */
  private meet(c: Cart, i: number, was: number): void {
    const kid = i < this.n;
    for (const t of this.things) {
      if (t.gone > 0) continue;
      let gap = t.s - was; if (gap < -this.length / 2) gap += this.length;
      const len = t.kind === "wind" ? 1.3 : t.kind === "puddle" ? 0.9 : 0.35, step = c.s - was < 0 ? c.s - was + this.length : c.s - was;
      if (gap > step + len || gap < -len) continue;
      const wide = t.kind === "log" ? 1.75 : t.kind === "star" ? 1.0 : t.kind === "wind" ? 1.35 : 1.35;
      if (Math.abs(t.d - c.d) > wide) continue;
      if (t.kind === "star") {
        if (!kid || this.finished.includes(i)) continue; // (left for the children; and the race is run at the line)
        t.gone = 9; t.mesh.visible = false; c.stars++;
        this.ctx.sfx("star");
        this.ctx.burst(c.pos.x, c.pos.y + 1.2, c.pos.z, 0xffd23d, 8);
      } else if (t.kind === "wind") {
        if (c.wind > 0.6 || c.up > 0.6) continue;
        c.wind = 1.15;
        if (kid) this.ctx.sfx("whoosh");
        this.ctx.burst(c.pos.x, c.pos.y + 0.6, c.pos.z, 0x9be8ff, 5);
      } else if (c.up < (t.kind === "log" ? 0.42 : 0.12) && c.hit <= 0) {
        c.hit = 0.9;
        c.wobble = 0.7;
        c.v *= t.kind === "log" ? 0.32 : 0.55;
        if (t.kind === "log") { c.vy = 3.2; c.up = 0.04; }
        if (kid) this.ctx.sfx(t.kind === "log" ? "clatter" : "splash");
        this.ctx.burst(c.pos.x, c.pos.y + 0.5, c.pos.z, t.kind === "log" ? 0xe8c79a : 0x7cc8ff, 14);
      }
    }
  }

  /** An athlete looks ahead: toward the wind, round the puddles, and over the logs. */
  private think(c: Cart, i: number, dt: number): void {
    if (c.hit > 0) c.hit -= dt;
    let plan: number | null = null, near = 15;
    for (const t of this.things) {
      if (t.kind === "star") continue;
      let gap = t.s - c.s; if (gap < 0) gap += this.length;
      if (gap > near) continue;
      if (t.kind === "wind") { plan = t.d; near = gap; }
      else if (Math.abs(t.d - c.d) < 1.9) {
        // (now and then somebody misjudges it)
        if (t.kind === "log" && gap < 2.9 && c.up <= 0 && (Math.floor(this.clock * 3 + i * 7) % 6 !== 0)) { c.vy = HOP; c.up = 0.03; }
        if (t.kind === "puddle") { plan = t.d + (t.d > 0 ? -2.3 : 2.3); near = gap; }
      }
    }
    if (plan !== null) c.want = plan;
    else if (Math.random() < dt * 0.5) c.want = rnd(-2.4, 2.4);
  }

  /** Two carts side by side nudge each other apart, softly. */
  private jostle(dt: number): void {
    for (let i = 0; i < 4; i++) {
      if (i < this.n && this.carts[i].hit > 0) this.carts[i].hit -= dt;
      for (let j = i + 1; j < 4; j++) {
        const a = this.carts[i], b = this.carts[j];
        let ds = a.s - b.s; if (ds > this.length / 2) ds -= this.length; if (ds < -this.length / 2) ds += this.length;
        const dd = a.d - b.d;
        if (Math.abs(ds) > 2.1 || Math.abs(dd) > 1.5 || Math.abs(a.up - b.up) > 0.7) continue;
        const push = (1.5 - Math.abs(dd)) * Math.min(1, dt * 7) * (dd < 0 ? -1 : 1) * 0.5;
        a.d += push; b.d -= push;
        // (nose to tail: the one behind eases off)
        if (Math.abs(ds) > 1.3) { const back = ds < 0 ? a : b; back.v *= 1 - dt * 1.1; }
      }
    }
  }

  private static readonly F = new THREE.Vector3();
  private pose(c: Cart, dt: number): void {
    const a = this.spot(c.s, c.d, c.pos), f = Derby.F;
    this.spot(c.s + 0.9, c.d, f);
    const pitch = c.up > 0.05 ? -c.vy * 0.045 : -Math.atan2(f.y - c.pos.y, 0.9);
    c.pos.y += c.up + 0.06;
    const face = a - c.a * 0.85 + (c.wobble > 0 ? Math.sin(c.wobble * 24) * 0.16 * c.wobble : 0);
    c.roll += (c.a * 0.16 - c.roll) * Math.min(1, dt * 8);
    c.group.position.set(c.pos.x - this.x, c.pos.y - this.y, c.pos.z - this.z);
    c.group.rotation.set(pitch, face, c.roll, "YXZ");
    c.wheels.forEach((w, i) => { w.rotation.order = "YXZ"; w.rotation.x += (c.v * dt) / 0.29; w.rotation.y = i < 2 ? -c.a * 0.8 : 0; });
    // the driver sits in it
    const p = c.p, back = -0.16;
    p.pos.set(c.pos.x + Math.sin(face) * back, c.pos.y + 0.24 - Math.sin(pitch) * back, c.pos.z + Math.cos(face) * back);
    p.applyRemote(dt, p.pos.x, p.pos.y, p.pos.z, Math.sin(face) * 0.01, 0, Math.cos(face) * 0.01, true, false, true, face, false);
    if (c.rival) c.rival.pos.copy(p.pos);
    c.cam += wrap(a - c.a * 0.3 - c.cam) * Math.min(1, dt * 4.5);
  }

  /** Who is where; and is it over? */
  private rank(dt: number): void {
    const order = [0, 1, 2, 3].sort((a, b) => {
      const fa = this.finished.indexOf(a), fb = this.finished.indexOf(b);
      if (fa >= 0 || fb >= 0) return fa < 0 ? 1 : fb < 0 ? -1 : fa - fb;
      return this.far(this.carts[b]) - this.far(this.carts[a]) || a - b;
    });
    order.forEach((w, i) => { this.place[w] = i + 1; });
    if (this.lapNote > 0 && (this.lapNote -= dt) <= 0 && this.n === 1) this.ctx.big(null);
    if ((this.boardT -= dt) <= 0) { this.boardT = 0.2; this.ctx.board(this.carts.slice(0, this.n).map((c, i) => ({ lap: Math.min(LAPS, Math.max(1, c.lap + 1)), laps: LAPS, place: this.place[i] }))); }
    // over when the children are home, or a while after the last athlete
    const kidsHome = this.carts.slice(0, this.n).every((_, i) => this.finished.includes(i)), others = this.carts.every((_, i) => i < this.n || this.finished.includes(i));
    const lastIn = this.finished.length ? this.carts[this.finished[this.finished.length - 1]].time : 0;
    if (kidsHome || (others && this.clock > lastIn + LATE)) this.finish();
  }

  private finish(): void {
    this.go("end");
    this.ctx.board(null);
    const kids = this.carts.slice(0, this.n), best = Math.min(...this.place.slice(0, this.n)), champ = this.place[0] === best ? 0 : 1, medal = ["🥇", "🥈", "🥉", "🎗️"];
    const nth = ["1st", "2nd", "3rd", "4th"];
    this.ctx.sfx(best === 1 ? "fireworks" : "checkpoint");
    this.ctx.big(medal[best - 1], this.n === 1 ? (best === 1 ? "You won the derby!" : `${nth[best - 1]} place. Well driven!`) : best === 1 ? `${this.who(champ)} won the derby!` : `${this.who(0)} ${nth[this.place[0] - 1]} · ${this.who(1)} ${nth[this.place[1] - 1]}`);
    this.ctx.say(`🏁 ${[0, 1, 2, 3].sort((a, b) => this.place[a] - this.place[b]).map((i) => `${medal[this.place[i] - 1]} ${this.who(i)}`.replace(/ /g, "\u00a0")).join(" · ")}${this.n === 1 && kids[0].best ? `. Your best lap: ${kids[0].best.toFixed(1)} seconds.` : ""}`);
    for (const c of kids) { this.ctx.burst(c.pos.x, c.pos.y + 1.8, c.pos.z, 0xffd23d, 26); c.p.feel("happy", 6); }
  }

  /** Asked to leave: once to be sure, twice to go. */
  leave(): void {
    if (!this.active) return;
    if (this.leaveT > 0) { this.stop(); return; }
    this.leaveT = 4;
    this.ctx.say("🚪 Go back down to the Sports Field? Press the button again to leave the derby.");
  }
  stop(quiet = false): void {
    if (!this.active) return;
    this.close();
    if (!quiet) this.ctx.done(null);
  }
  private close(): void {
    this.state = "idle";
    this.ctx.big(null);
    this.ctx.board(null);
    for (const c of this.carts) c.p.riding = false;
    this.ctx.scene.remove(this.group);
  }

  /** Where child k's camera is and what it looks at. */
  view(k: number, from: THREE.Vector3, at: THREE.Vector3): void {
    if (this.state === "end") {
      // round the winner of the family, slowly
      const c = this.carts[this.n === 2 && this.place[1] < this.place[0] ? 1 : 0], a = c.cam + Math.PI * 0.8 + this.t * 0.3;
      from.set(c.pos.x + Math.sin(a) * -6, c.pos.y + 2.6, c.pos.z + Math.cos(a) * -6);
      at.set(c.pos.x, c.pos.y + 0.9, c.pos.z);
      return;
    }
    const c = this.carts[k], sx = Math.sin(c.cam), cz = Math.cos(c.cam), back = 6.3 + c.wind * 0.7, near = this.state === "grid" ? Math.max(0, 1 - this.t / 3) * 7 : 0;
    const gy = c.pos.y - c.up * 0.6;
    // (each half of a split screen is tall: look down a little more, so it is full of track and not of sky)
    const tall = this.n === 2 ? 1 : 0;
    from.set(c.pos.x - sx * (back + near), gy + 3.15 + tall * 0.75 + near * 0.5, c.pos.z - cz * (back + near));
    at.set(c.pos.x + sx * 5, gy + 0.9 - tall * 1.4, c.pos.z + cz * 5);
  }

  /** For tests. */
  debug(): Record<string, unknown> {
    return {
      state: this.state, t: +this.t.toFixed(2), clock: +this.clock.toFixed(2), kids: this.n, length: +this.length.toFixed(1), place: this.place.slice(), finished: this.finished.slice(), split: this.split,
      carts: this.carts.map((c) => ({ s: +c.s.toFixed(2), d: +c.d.toFixed(2), v: +c.v.toFixed(2), turn: +c.a.toFixed(2), hops: c.hops, up: +c.up.toFixed(2), lap: c.lap, stars: c.stars, wind: c.wind > 0, best: +c.best.toFixed(2), bend: +this.mark(c.s).k.toFixed(3), at: [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)] })),
      things: this.things.map((t) => ({ kind: t.kind, s: +t.s.toFixed(2), d: +t.d.toFixed(2), gone: t.gone > 0 })),
    };
  }
  /** For tests: put child k's cart here. */
  put(k: number, s: number, d: number): void { const c = this.carts[k]; if (c) { c.s = s; c.d = d; } }

  dispose(): void {
    this.stop(true);
    for (const s of this.sprites) disposeSprite(s);
    for (const o of this.owned) o.dispose();
  }
}
