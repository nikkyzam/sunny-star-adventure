/**
 * trails.ts — a sparkle trail behind a kid as they run: sparkles, hearts, stars, a rainbow, petals,
 * music notes or snowflakes (Shine Level gifts and Treasure Shop treats: shine.ts). Friends online
 * see your trail too. One small pool of points per kid, nothing allocated while playing.
 */

import * as THREE from "three";

const MAX = 90;

type Draw = (x: CanvasRenderingContext2D, s: number) => void;

const star = (pts: number, inner: number): Draw => (x, s) => {
  x.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = (i % 2 ? inner : 1) * s * 0.46;
    x.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
  }
  x.closePath();
  x.fill();
};

/** Each trail's little picture (white, so each point's colour tints it) and how it moves. */
const KINDS: { draw: Draw; colors: number[]; fall: boolean; add: boolean; size: number; rainbow?: boolean }[] = [
  { draw: () => {}, colors: [0xffffff], fall: false, add: false, size: 0 },
  // ✨ sparkles: a four-point twinkle
  { draw: star(4, 0.22), colors: [0xffffff, 0xfff2a8, 0xffe066, 0xcfe9ff], fall: false, add: true, size: 0.4 },
  // 💖 hearts
  {
    draw: (x, s) => {
      x.beginPath();
      x.moveTo(s * 0.5, s * 0.86);
      x.bezierCurveTo(s * 0.08, s * 0.58, s * 0.06, s * 0.18, s * 0.3, s * 0.16);
      x.bezierCurveTo(s * 0.42, s * 0.15, s * 0.5, s * 0.26, s * 0.5, s * 0.32);
      x.bezierCurveTo(s * 0.5, s * 0.26, s * 0.58, s * 0.15, s * 0.7, s * 0.16);
      x.bezierCurveTo(s * 0.94, s * 0.18, s * 0.92, s * 0.58, s * 0.5, s * 0.86);
      x.fill();
    },
    colors: [0xff4d8d, 0xff85b3, 0xff2e63, 0xffb3d1], fall: false, add: false, size: 0.36,
  },
  // ⭐ stars
  { draw: star(5, 0.45), colors: [0xffd93d, 0xffc21a, 0xfff07a], fall: false, add: false, size: 0.38 },
  // 🌈 a rainbow of soft dots
  {
    draw: (x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.55, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, s, s);
    },
    colors: [0xffffff], fall: false, add: false, size: 0.44, rainbow: true,
  },
  // 🌸 petals drifting down
  {
    draw: (x, s) => {
      x.beginPath();
      x.ellipse(s / 2, s / 2, s * 0.22, s * 0.4, 0.6, 0, Math.PI * 2);
      x.fill();
    },
    colors: [0xffb7d5, 0xff8fbf, 0xffe1ee, 0xffffff], fall: true, add: false, size: 0.32,
  },
  // 🎵 music notes
  {
    draw: (x, s) => {
      x.beginPath();
      x.ellipse(s * 0.36, s * 0.74, s * 0.17, s * 0.12, -0.4, 0, Math.PI * 2);
      x.fill();
      x.fillRect(s * 0.47, s * 0.14, s * 0.07, s * 0.62);
      x.beginPath();
      x.moveTo(s * 0.54, s * 0.14);
      x.quadraticCurveTo(s * 0.86, s * 0.26, s * 0.78, s * 0.5);
      x.quadraticCurveTo(s * 0.76, s * 0.34, s * 0.54, s * 0.32);
      x.fill();
    },
    colors: [0x6c5ce7, 0xff6b9d, 0x2fb8d6, 0xffa62b, 0x3fbf6b], fall: false, add: false, size: 0.38,
  },
  // ❄️ snowflakes drifting down
  {
    draw: (x, s) => {
      x.lineWidth = s * 0.08;
      x.lineCap = "round";
      x.strokeStyle = "#fff";
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        const dx = Math.cos(a) * s * 0.4, dy = Math.sin(a) * s * 0.4;
        x.beginPath();
        x.moveTo(s / 2 - dx, s / 2 - dy);
        x.lineTo(s / 2 + dx, s / 2 + dy);
        x.stroke();
        for (const k of [-1, 1]) {
          const bx = s / 2 + dx * 0.55 * k, by = s / 2 + dy * 0.55 * k;
          for (const t of [-0.7, 0.7]) {
            x.beginPath();
            x.moveTo(bx, by);
            x.lineTo(bx + Math.cos(a + t) * s * 0.14 * -k, by + Math.sin(a + t) * s * 0.14 * -k);
            x.stroke();
          }
        }
      }
    },
    colors: [0xffffff, 0xdff3ff, 0xbfe6ff], fall: true, add: false, size: 0.34,
  },
];

const textures: (THREE.Texture | null)[] = [];
function textureFor(kind: number): THREE.Texture | null {
  if (textures[kind] !== undefined) return textures[kind];
  let t: THREE.Texture | null = null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    KINDS[kind].draw(x, 64);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
  } catch { t = null; }
  textures[kind] = t;
  return t;
}

export class Trail {
  readonly points: THREE.Points;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array(MAX * 3);
  private readonly col = new Float32Array(MAX * 4);
  private readonly vel = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly max = new Float32Array(MAX);
  private readonly rgb = new Float32Array(MAX * 3);
  private readonly mat: THREE.PointsMaterial;
  private kind = 0;
  private cursor = 0;
  private due = 0;
  private lastX = NaN;
  private lastZ = 0;
  private lastY = 0;
  private speed = 0;
  private hue = Math.random();
  private readonly tmp = new THREE.Color();
  /** How many points are showing (for tests). */
  alive = 0;

  constructor() {
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -9999;
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    // four numbers a point: its colour and how see-through it is (it fades away)
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    this.mat = new THREE.PointsMaterial({ size: 0.25, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.visible = false;
  }

  get current(): number { return this.kind; }

  /** Change the trail (0 = none). */
  setKind(kind: number): void {
    if (kind === this.kind) return;
    this.kind = kind >= 0 && kind < KINDS.length ? kind : 0;
    for (let i = 0; i < MAX; i++) { this.life[i] = 0; this.pos[i * 3 + 1] = -9999; }
    this.alive = 0;
    const k = KINDS[this.kind];
    this.points.visible = this.kind > 0;
    if (!this.kind) return;
    this.mat.map = textureFor(this.kind);
    this.mat.size = k.size;
    this.mat.blending = k.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.needsUpdate = true;
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** A happy burst all around the kid (a new trail, a new Shine Level). */
  burst(x: number, y: number, z: number, n = 24): void {
    if (!this.kind) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.5;
      this.spawn(x + Math.cos(a) * r, y + 0.3 + Math.random() * 1.4, z + Math.sin(a) * r, Math.cos(a) * 1.2, 0.6 + Math.random() * 1.2, Math.sin(a) * 1.2, 1.1 + Math.random() * 0.5);
    }
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    const k = KINDS[this.kind];
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.max[i] = life;
    if (k.rainbow) {
      this.hue = (this.hue + 0.045) % 1;
      this.tmp.setHSL(this.hue, 0.9, 0.62);
    } else {
      this.tmp.setHex(k.colors[Math.floor(Math.random() * k.colors.length)]);
    }
    this.rgb[i * 3] = this.tmp.r; this.rgb[i * 3 + 1] = this.tmp.g; this.rgb[i * 3 + 2] = this.tmp.b;
  }

  /** Follow the kid's feet at x, y, z: a stream of sparkles while they move, a twinkle when they stop. */
  update(dt: number, x: number, y: number, z: number, show = true): void {
    if (!this.kind) return;
    const k = KINDS[this.kind];
    if (Number.isNaN(this.lastX) || dt <= 0) { this.lastX = x; this.lastY = y; this.lastZ = z; }
    const moved = dt > 0 ? Math.hypot(x - this.lastX, z - this.lastZ, (y - this.lastY) * 0.5) / dt : 0;
    const jumped = moved > 30; // a teleport, not a run: no streak across the map
    this.speed += ((jumped ? 0 : Math.min(moved, 14)) - this.speed) * Math.min(1, dt * 10);
    if (show && !jumped) {
      // about 35 a second at a run, 4 a second standing still
      this.due += dt * (this.speed > 0.8 ? 16 + this.speed * 3.2 : 4);
      while (this.due >= 1) {
        this.due -= 1;
        const f = Math.random();
        // spread along the path walked this frame, so a fast run leaves an even ribbon
        const sx = this.lastX + (x - this.lastX) * f, sz = this.lastZ + (z - this.lastZ) * f, sy = this.lastY + (y - this.lastY) * f;
        const a = Math.random() * Math.PI * 2, r = this.speed > 0.8 ? 0.18 * Math.random() : 0.25 + Math.random() * 0.25;
        const up = k.fall ? 0.9 + Math.random() * 0.8 : this.speed > 0.8 ? 0.2 + Math.random() * 0.8 : 0.4 + Math.random() * 1.1;
        this.spawn(sx + Math.cos(a) * r, sy + up, sz + Math.sin(a) * r,
          (Math.random() - 0.5) * 0.4, k.fall ? -0.35 - Math.random() * 0.2 : 0.25 + Math.random() * 0.45, (Math.random() - 0.5) * 0.4,
          k.fall ? 1.6 + Math.random() * 0.6 : 1.0 + Math.random() * 0.6);
      }
    }
    this.lastX = x; this.lastY = y; this.lastZ = z;
    let alive = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -9999; this.col[i * 4 + 3] = 0; continue; }
      alive++;
      const sway = k.fall ? Math.sin((this.max[i] - this.life[i]) * 4 + i) * 0.35 : 0;
      this.pos[i * 3] += (this.vel[i * 3] + sway) * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 1 - dt * 1.5;
      this.vel[i * 3 + 2] *= 1 - dt * 1.5;
      const t = 1 - this.life[i] / this.max[i];
      const fade = Math.min(1, t * 8) * Math.min(1, (1 - t) * 2.2);
      // a sparkle twinkles as it fades
      const tw = this.kind === 1 ? 0.65 + 0.35 * Math.sin((this.max[i] - this.life[i]) * 22 + i * 1.7) : 1;
      this.col[i * 4] = this.rgb[i * 3]; this.col[i * 4 + 1] = this.rgb[i * 3 + 1]; this.col[i * 4 + 2] = this.rgb[i * 3 + 2];
      this.col[i * 4 + 3] = fade * tw;
    }
    this.alive = alive;
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
