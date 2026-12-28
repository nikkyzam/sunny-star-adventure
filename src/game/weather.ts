/**
 * weather.ts — gentle rain showers on the outdoor worlds, and the rainbow after them.
 *
 * Every few minutes of play a little shower passes over: the sky goes soft grey, rain falls round
 * the camera with a quiet pitter-patter, and the villagers put up their umbrellas. When it stops, a
 * rainbow comes out with one end touching the ground nearby, and where it touches there's a little
 * glowing chest: run there for play coins and God's rainbow promise (Genesis 9:13). Puddles gather
 * while it rains, to splash through and jump in, and dry up afterwards. Nothing is lost
 * by missing one: another shower comes along later. No lightning and no thunder: showers are for fun.
 *
 * `Rain` is shared with the storm at the start of the story (storm.ts). boot.ts runs the showers.
 */
import * as THREE from "three";
import { glowTexture } from "./lostboat";
import { fadeTexture } from "./story";

export interface RainOpts {
  drops: number;
  /** Falling speed and sideways wind (m/s). */
  fall: number;
  wind: number;
  opacity: number;
  /** Half sizes of the box of rain that follows the camera. */
  box: [number, number, number];
  /** How long each streak is, in seconds of its fall, and how wide (m). */
  streak: number;
  width: number;
  color: number;
}

/**
 * Slanting streaks of rain in a box that follows the camera. Each is a thin strip turned to face
 * the camera (a plain line is only ever one pixel wide, too thin to see on a bright day).
 */
export class Rain {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly drops: Float32Array;

  constructor(private readonly o: RainOpts) {
    const pos = new Float32Array(o.drops * 12);
    const idx = new Uint16Array(o.drops * 6);
    for (let i = 0; i < o.drops; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity, fog: false, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.drops = new Float32Array(o.drops * 3);
    const [bx, by, bz] = o.box;
    for (let i = 0; i < o.drops; i++) {
      this.drops[i * 3] = (Math.random() * 2 - 1) * bx;
      this.drops[i * 3 + 1] = (Math.random() * 2 - 1) * by;
      this.drops[i * 3 + 2] = (Math.random() * 2 - 1) * bz;
    }
  }

  /** `right`: the camera's right, flat on the ground (a unit vector), so the strips face it. */
  update(dt: number, cam: THREE.Vector3, right: THREE.Vector3): void {
    const { fall, wind, streak, width, box: [bx, by] } = this.o;
    const p = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    const hx = right.x * width * 0.5, hz = right.z * width * 0.5;
    const tx = -wind * streak, ty = fall * streak;
    for (let i = 0; i < this.o.drops; i++) {
      let x = this.drops[i * 3] + wind * dt, y = this.drops[i * 3 + 1] - fall * dt;
      const z = this.drops[i * 3 + 2];
      if (y < -by) y += by * 2;
      if (x > bx) x -= bx * 2;
      this.drops[i * 3] = x;
      this.drops[i * 3 + 1] = y;
      const X = cam.x + x, Y = cam.y + y, Z = cam.z + z, k = i * 12;
      arr[k] = X - hx; arr[k + 1] = Y; arr[k + 2] = Z - hz;
      arr[k + 3] = X + hx; arr[k + 4] = Y; arr[k + 5] = Z + hz;
      arr[k + 6] = X + tx - hx; arr[k + 7] = Y + ty; arr[k + 8] = Z - hz;
      arr[k + 9] = X + tx + hx; arr[k + 10] = Y + ty; arr[k + 11] = Z + hz;
    }
    p.needsUpdate = true;
  }
}

/** Red on the outside to violet on the inside. */
const BANDS = [0x9a5cf0, 0x5b6cf0, 0x3fa9f5, 0x55c76a, 0xffe14d, 0xff9a3d, 0xff4b4b];
/** The rainbow's size (m): its outer radius and the width of the bands. */
export const RAINBOW_R = 26;
const BAND_W = 3.4;

/** A rainbow standing over the land, and the little chest where one end touches the ground. */
export class Rainbow {
  readonly group = new THREE.Group();
  /** Where the end touches the ground (the chest). */
  readonly foot = new THREE.Vector3();
  /** The kid has reached the chest this time. */
  found = false;
  private readonly arc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly chest = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly column: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glow: THREE.Sprite;
  /** How much it shows (0..1), and where that is heading. */
  private fade = 0;
  private want = 0;
  private t = 0;
  private openT = 0;

  constructor() {
    // the arc: a half ring, coloured band by band from the inside out
    const geo = new THREE.RingGeometry(RAINBOW_R - BAND_W, RAINBOW_R, 72, 14, 0, Math.PI);
    const pos = geo.getAttribute("position");
    // (with alpha: the last stretch of each end fades a little, so close up it's soft, not a wall of colour)
    const col = new Float32Array(pos.count * 4);
    const c = new THREE.Color(), c2 = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      const k = THREE.MathUtils.clamp((r - (RAINBOW_R - BAND_W)) / BAND_W, 0, 1) * (BANDS.length - 1);
      const a = Math.floor(k), b = Math.min(BANDS.length - 1, a + 1);
      c.setHex(BANDS[a]).lerp(c2.setHex(BANDS[b]), k - a);
      const th = Math.atan2(pos.getY(i), pos.getX(i));
      const end = Math.min(Math.max(0, th), Math.max(0, Math.PI - th));
      col[i * 4] = c.r;
      col[i * 4 + 1] = c.g;
      col[i * 4 + 2] = c.b;
      col[i * 4 + 3] = 0.4 + 0.6 * THREE.MathUtils.smoothstep(end, 0, 0.32);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
    this.arc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.group.add(this.arc);

    // the chest at the foot: warm wood with gold bands, its lid on a hinge at the back
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a5b2e, roughness: 0.7 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.3, metalness: 0.6, emissive: 0x6b4a00, emissiveIntensity: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.48), wood);
    base.position.y = 0.2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.5), gold);
    band.position.y = 0.34;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.03), gold);
    lock.position.set(0, 0.36, 0.25);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 12, 1, false, 0, Math.PI), wood);
    top.rotation.z = Math.PI / 2;
    top.position.z = 0.24; // (the lid turns about the back edge)
    const topBand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12, 1, false, 0, Math.PI), gold);
    topBand.rotation.z = Math.PI / 2;
    topBand.position.z = 0.24;
    this.lid.add(top, topBand);
    this.lid.position.set(0, 0.4, -0.24);
    // inside: a heap of shining play coins
    const coins = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    coins.scale.set(1.15, 0.45, 0.75);
    coins.position.y = 0.38;
    this.chest.add(base, band, lock, this.lid, coins);
    this.chest.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    this.group.add(this.chest);

    // a soft column of light so it can be seen from far off, and a glow round the chest
    this.column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.65, 9, 16, 1, true),
      new THREE.MeshBasicMaterial({ map: fadeTexture(), color: 0xfff1b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    this.column.position.y = 4.5;
    this.group.add(this.column);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.glow.scale.setScalar(2.2);
    this.glow.position.y = 0.5;
    this.group.add(this.glow);
    this.group.visible = false;
  }

  get active(): boolean {
    return this.group.visible;
  }

  /** Is it out (and not fading away)? */
  get out(): boolean {
    return this.group.visible && this.want > 0;
  }

  /**
   * Come out with one end at `foot`, the arc standing across `side` (flat on the ground, a unit
   * vector), so it faces whoever is looking along the line at right angles to it.
   */
  show(foot: THREE.Vector3, side: THREE.Vector3): void {
    this.foot.copy(foot);
    this.found = false;
    this.openT = 0;
    this.lid.rotation.x = 0;
    this.chest.position.copy(foot);
    this.chest.rotation.y = Math.atan2(-side.z, side.x) + Math.PI / 2;
    this.column.position.set(foot.x, foot.y + 4.5, foot.z);
    this.glow.position.set(foot.x, foot.y + 0.5, foot.z);
    // the arc's middle is a radius along the side; its plane holds the side and straight up
    const mid = RAINBOW_R - BAND_W / 2;
    this.arc.position.set(foot.x + side.x * mid, foot.y - 0.6, foot.z + side.z * mid);
    this.arc.rotation.set(0, Math.atan2(-side.z, side.x), 0);
    this.want = 1;
    this.group.visible = true;
  }

  /** A point to look at to see the arc (between the near end and the top). */
  lookPoint(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.foot).lerp(this.arc.position, 0.55).setY(this.foot.y + RAINBOW_R * 0.45);
  }

  /** Fade away. */
  hide(): void {
    this.want = 0;
  }

  /** Gone at once (a new level). */
  clear(): void {
    this.want = 0;
    this.fade = 0;
    this.group.visible = false;
  }

  /** True the moment the kid reaches the chest. */
  update(dt: number, kid: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    this.t += dt;
    this.fade = this.want > this.fade ? Math.min(this.want, this.fade + dt * 0.45) : Math.max(this.want, this.fade - dt * 0.3);
    if (this.fade <= 0 && this.want <= 0) {
      this.group.visible = false;
      return false;
    }
    const f = this.fade * this.fade * (3 - 2 * this.fade);
    this.arc.material.opacity = 0.62 * f;
    const pulse = 0.85 + Math.sin(this.t * 3) * 0.15;
    this.column.material.opacity = (this.found ? 0.12 : 0.32) * f * pulse;
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.8 * f * pulse;
    this.chest.visible = f > 0.05;
    this.chest.scale.setScalar(Math.max(0.01, f) * 1.25);
    if (this.found) {
      this.openT = Math.min(1, this.openT + dt * 2.5);
      this.lid.rotation.x = -1.9 * (1 - Math.pow(1 - this.openT, 3));
      return false;
    }
    this.chest.position.y = this.foot.y + Math.abs(Math.sin(this.t * 2.2)) * 0.06;
    if (this.want > 0 && f > 0.5) {
      const dx = kid.x - this.foot.x, dz = kid.z - this.foot.z;
      if (dx * dx + dz * dz < 1.6 * 1.6 && Math.abs(kid.y - this.foot.y) < 2.2) {
        this.found = true;
        return true;
      }
    }
    return false;
  }
}

/** One puddle: where it lies, how big it is when full, and its own material (each dries on its own). */
interface Puddle {
  m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  x: number;
  y: number;
  z: number;
  r: number;
  /** How full it is (0..1): it grows in the rain and shrinks as it dries. */
  full: number;
}

interface Ripple {
  m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  t: number;
  o0: number;
  /** How long it lasts and how big it gets (m). */
  len: number;
  size: number;
}

/**
 * Puddles a shower leaves behind: they gather while it rains (rings ripple where the drops land),
 * shine like water, splash when you run through and SPLASH when you jump in, then dry up a minute
 * or so after the sun comes back.
 */
export class Puddles {
  readonly group = new THREE.Group();
  private items: Puddle[] = [];
  private ripples: Ripple[] = [];
  private readonly ringGeo = new THREE.RingGeometry(0.82, 1, 28);
  private readonly shapes: THREE.BufferGeometry[] = [];

  constructor() {
    // a few lumpy outlines to share (no two puddles quite alike once turned and sized)
    for (let k = 0; k < 4; k++) {
      const g = new THREE.CircleGeometry(1, 22);
      const pos = g.getAttribute("position");
      const ph = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
      for (let i = 1; i < pos.count; i++) {
        const a = Math.atan2(pos.getY(i), pos.getX(i));
        const r = 0.82 + Math.sin(a * 2 + ph[0]) * 0.1 + Math.sin(a * 3 + ph[1]) * 0.07 + Math.sin(a * 5 + ph[2]) * 0.04;
        pos.setXY(i, Math.cos(a) * r, Math.sin(a) * r);
      }
      g.rotateX(-Math.PI / 2);
      this.shapes.push(g);
    }
  }

  get count(): number {
    return this.items.length;
  }

  /** Lay puddles at these spots (on the ground: x, y, z), empty to begin with. */
  lay(spots: THREE.Vector3[]): void {
    this.clear();
    for (const s of spots) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x7f9cc0, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const m = new THREE.Mesh(this.shapes[this.items.length % this.shapes.length], mat);
      m.rotation.y = Math.random() * Math.PI * 2;
      m.position.set(s.x, s.y + 0.03, s.z);
      m.receiveShadow = true;
      m.scale.setScalar(0.01);
      this.group.add(m);
      this.items.push({ m, x: s.x, y: s.y, z: s.z, r: 0.65 + Math.random() * 0.6, full: 0 });
    }
  }

  clear(): void {
    for (const p of this.items) {
      this.group.remove(p.m);
      p.m.material.dispose();
    }
    this.items = [];
    for (const r of this.ripples) {
      this.group.remove(r.m);
      r.m.material.dispose();
    }
    this.ripples = [];
  }

  /** The puddle a kid standing at `at` is in (-1: none). */
  under(at: THREE.Vector3): number {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (p.full < 0.3 || Math.abs(at.y - p.y) > 0.4) continue;
      const r = p.r * p.full * 0.85;
      if ((at.x - p.x) ** 2 + (at.z - p.z) ** 2 < r * r) return i;
    }
    return -1;
  }

  /** A ring spreading out over the water from (x, z) on puddle `i`. */
  ripple(i: number, x: number, z: number, size: number, len: number, opacity = 0.7): void {
    const p = this.items[i];
    if (!p) return;
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, p.y + 0.04, z);
    m.scale.setScalar(0.05);
    this.group.add(m);
    this.ripples.push({ m, t: 0, o0: opacity, len, size });
  }

  /**
   * `raining`: puddles fill, and drops ripple them; otherwise they shrink away at `dry` (fullness
   * per second; 0 keeps them). Returns false once every puddle has gone.
   */
  update(dt: number, raining: boolean, dry: number): boolean {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.full = raining ? Math.min(1, p.full + dt / 8) : Math.max(0, p.full - dt * dry);
      const f = p.full;
      p.m.scale.setScalar(Math.max(0.01, p.r * (0.35 + 0.65 * f)));
      p.m.material.opacity = 0.72 * Math.min(1, f * 2);
      if (raining && f > 0.3 && Math.random() < dt * 2.2) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * p.r * f * 0.6;
        this.ripple(i, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.22, 0.55, 0.45);
      }
      if (!raining && f <= 0) {
        this.group.remove(p.m);
        p.m.material.dispose();
        this.items.splice(i, 1);
      }
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      const k = r.t / r.len;
      if (k >= 1) {
        this.group.remove(r.m);
        r.m.material.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      r.m.scale.setScalar(Math.max(0.05, r.size * (1 - (1 - k) ** 2)));
      r.m.material.opacity = r.o0 * (1 - k);
    }
    return this.items.length > 0;
  }

  /** For tests. */
  debug(): { at: number[]; r: number; full: number }[] {
    return this.items.map((p) => ({ at: [p.x, p.y, p.z], r: p.r, full: p.full }));
  }
}
