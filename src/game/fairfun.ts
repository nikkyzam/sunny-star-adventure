/**
 * fairfun.ts — two more treats:
 *  - a carousel: six painted horses that rise and fall on brass poles under a striped canopy with
 *    twinkling lights. A kid climbs on a horse and round it goes to a music-box "Twinkle, Twinkle,
 *    Little Star" (a folk tune, long out of copyright).
 *  - a snowy corner for Christmas: a patch of snow with snowflakes falling on it, where a kid rolls
 *    three snowballs and dresses up a snowman with a hat, a scarf and a carrot nose.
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
  x.fillStyle = ink; x.font = `bold 36px ${UI_FONT}`; x.textAlign = "center";
  x.fillText(top, 128, 56);
  x.font = `bold 24px ${UI_FONT}`; x.fillStyle = "#7a5230";
  x.fillText(bottom, 128, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
}

export interface Carousel {
  /** The middle of the turning floor (on top). */
  centre: THREE.Vector3;
  /** The turning floor's radius. */
  r: number;
  /** How many horses. */
  horses: number;
  /** How far it has turned (radians) and how fast it's turning. */
  angle: number;
  spin: number;
  /** How many kids are riding; it turns while anyone is. */
  riders: number;
  /** Where a kid sits on horse `i` right now (top of the saddle). */
  seat(i: number, out: THREE.Vector3): THREE.Vector3;
  /** Which way horse `i` is galloping right now (radians, like a kid's facing). */
  facing(i: number): number;
  /** The horse nearest `pos` that isn't in `taken`, or -1. */
  nearest(pos: THREE.Vector3, taken: Set<number>): number;
}

/** A carousel with its middle at (x, z) on ground height y. */
export function buildCarousel(w: CastleWorld, x: number, z: number, y: number): Carousel {
  const R = 3.2, STEP = 0.25, FLOOR = 0.15, HR = 2.25, N = 6, ROOF = 3.7;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const cream = std(0xf4ead2, 0.8), gold = std(0xffc83d, 0.3, { metalness: 0.7 }), red = std(0xe84a5f, 0.6), white = std(0xffffff, 0.6);
  const brass = std(0xe8c25a, 0.25, { metalness: 0.85 });

  // the round step it stands on (it doesn't turn)
  // (it reaches down a little, so a sloping edge never shows a gap underneath)
  const step = put(g, new THREE.CylinderGeometry(R + 0.3, R + 0.4, STEP + 0.5, 32), cream, 0, (STEP - 0.5) / 2, 0);
  w.platforms.push({ kind: "disc", x, z, r: R + 0.3, hw: 0, hd: 0, topY: y + STEP, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh: step, squashT: 0 });

  // everything above it turns together
  const rot = new THREE.Group();
  rot.position.y = STEP;
  g.add(rot);
  const floor = put(rot, new THREE.CylinderGeometry(R, R, FLOOR, 32), std(0xc0533f, 0.7), 0, FLOOR / 2, 0);
  w.platforms.push({ kind: "disc", x, z, r: R, hw: 0, hd: 0, topY: y + STEP + FLOOR, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh: floor, squashT: 0 });
  put(rot, new THREE.TorusGeometry(R, 0.05, 6, 40).rotateX(Math.PI / 2), gold, 0, FLOOR, 0);
  // floorboards: a ring of lighter planks
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const p = put(rot, new THREE.BoxGeometry(0.05, 0.01, R - 0.9), std(0xe0a46a, 0.8), Math.cos(a) * (R / 2 + 0.45), FLOOR + 0.005, Math.sin(a) * (R / 2 + 0.45), false);
    p.rotation.y = -a + Math.PI / 2;
  }

  // the middle column, with coloured mirror panels that catch the light
  const H = ROOF - FLOOR;
  put(rot, new THREE.CylinderGeometry(0.72, 0.72, H, 16), cream, 0, FLOOR + H / 2, 0);
  const PANEL = [0xff6b9d, 0x4fb3ff, 0xffd93d, 0x3fbf6b, 0xb197fc, 0xff9f43, 0x2fd3c4, 0xff4757];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = put(rot, new THREE.BoxGeometry(0.5, 1.1, 0.04), std(PANEL[i], 0.2, { metalness: 0.4, emissive: PANEL[i], emissiveIntensity: 0.25 }), Math.cos(a) * 0.73, FLOOR + 2.2, Math.sin(a) * 0.73, false);
    p.rotation.y = -a + Math.PI / 2;
    const q = put(rot, new THREE.BoxGeometry(0.5, 0.5, 0.04), std(0xfff4d6, 0.2, { metalness: 0.6 }), Math.cos(a) * 0.73, FLOOR + 0.8, Math.sin(a) * 0.73, false);
    q.rotation.y = -a + Math.PI / 2;
  }
  w.solids.push({ minX: x - 0.75, maxX: x + 0.75, minZ: z - 0.75, maxZ: z + 0.75, topY: y + ROOF + 1 });

  // the canopy: red and white stripes, a scalloped gold edge, a ring of light bulbs and a flag
  const CR = R + 0.25, CH = 1.3;
  for (let i = 0; i < 16; i++) {
    put(rot, new THREE.ConeGeometry(CR, CH, 2, 1, false, (i / 16) * Math.PI * 2, (Math.PI * 2) / 16), i % 2 ? white : red, 0, ROOF + CH / 2, 0);
  }
  put(rot, new THREE.CylinderGeometry(CR, CR, 0.32, 32, 1, true), std(0xffffff, 0.6, { side: THREE.DoubleSide }), 0, ROOF - 0.1, 0);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const s = put(rot, new THREE.CircleGeometry(0.2, 10, 0, Math.PI), i % 2 ? gold : red, Math.cos(a) * (CR + 0.01), ROOF - 0.26, Math.sin(a) * (CR + 0.01), false);
    s.rotation.set(Math.PI, -a - Math.PI / 2, 0);
    (s.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  }
  const bulbs: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const m = std(0xfff2a8, 0.4, { emissive: 0xffd34d, emissiveIntensity: 0.5 });
    bulbs.push(m);
    put(rot, new THREE.SphereGeometry(0.07, 8, 6), m, Math.cos(a) * (CR + 0.03), ROOF + 0.07, Math.sin(a) * (CR + 0.03), false);
  }
  put(rot, new THREE.SphereGeometry(0.16, 10, 8), gold, 0, ROOF + CH + 0.08, 0);
  put(rot, new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), white, 0, ROOF + CH + 0.5, 0);
  const flag = put(rot, new THREE.BoxGeometry(0.5, 0.3, 0.02), std(0xffd93d, 0.6), 0.27, ROOF + CH + 0.75, 0, false);

  // six horses on brass poles, each a different colour
  const COAT = [0xffffff, 0xf7cfe2, 0xcfe6ff, 0xfff0c2, 0xe2d6ff, 0xffdcb0];
  const SADDLE = [0xe84a5f, 0x2f80ed, 0x3fbf6b, 0x8a5cf6, 0xff6bb5, 0xff9f43];
  const MANE = [0xffc83d, 0xb5651d, 0xffc83d, 0xffffff, 0xff6bb5, 0x7a4a24];
  const horses: THREE.Group[] = [];
  const BASE = FLOOR + 0.62;   // the horse's belly height at the middle of its bob
  const SEAT = 0.42;           // saddle top above the horse's origin
  const bob = (i: number, ang: number) => Math.sin(ang * 4 + i * 2.1) * 0.18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    put(rot, new THREE.CylinderGeometry(0.035, 0.035, ROOF - FLOOR, 8), brass, Math.cos(a) * HR, FLOOR + (ROOF - FLOOR) / 2, Math.sin(a) * HR, false);
    const h = new THREE.Group();
    h.position.set(Math.cos(a) * HR, BASE, Math.sin(a) * HR);
    // nose along +z, then turned to gallop the way the floor carries it
    h.rotation.y = Math.PI - a;
    rot.add(h);
    horses.push(h);
    const coat = std(COAT[i], 0.5), mane = std(MANE[i], 0.7), sad = std(SADDLE[i], 0.5);
    const body = put(h, new THREE.CapsuleGeometry(0.2, 0.55, 6, 12).rotateX(Math.PI / 2), coat, 0, 0.18, 0);
    body.scale.set(1, 1.1, 1);
    const neck = put(h, new THREE.CapsuleGeometry(0.12, 0.32, 4, 10), coat, 0, 0.5, 0.36);
    neck.rotation.x = 0.55;
    const head = put(h, new THREE.CapsuleGeometry(0.1, 0.24, 4, 10).rotateX(Math.PI / 2), coat, 0, 0.72, 0.56);
    head.rotation.x = 0.5;
    for (const s of [-1, 1]) {
      put(h, new THREE.ConeGeometry(0.035, 0.1, 6), coat, s * 0.06, 0.86, 0.47);
      put(h, new THREE.SphereGeometry(0.022, 6, 4), std(0x222222, 0.3), s * 0.085, 0.76, 0.6, false);
    }
    // the mane down the neck and a flowing tail
    const mn = put(h, new THREE.BoxGeometry(0.05, 0.1, 0.42), mane, 0, 0.66, 0.3);
    mn.rotation.x = -0.75;
    const tail = put(h, new THREE.ConeGeometry(0.08, 0.5, 8), mane, 0, 0.12, -0.55);
    tail.rotation.x = -2.2;
    // prancing legs: the front pair tucked up, the back pair reaching back
    for (const [lx, lz, rx] of [[-0.1, 0.28, -0.9], [0.1, 0.24, -0.5], [-0.1, -0.28, 0.45], [0.1, -0.28, 0.3]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.05, lz);
      leg.rotation.x = rx;
      h.add(leg);
      put(leg, new THREE.CylinderGeometry(0.045, 0.035, 0.42, 6), coat, 0, -0.2, 0);
      put(leg, new THREE.CylinderGeometry(0.045, 0.05, 0.07, 6), gold, 0, -0.42, 0, false);
    }
    // a saddle with a gold rim, and a bridle
    put(h, new THREE.BoxGeometry(0.34, 0.06, 0.36), sad, 0, SEAT - 0.03, -0.02);
    put(h, new THREE.BoxGeometry(0.36, 0.02, 0.38), gold, 0, SEAT - 0.065, -0.02, false);
    for (const s of [-1, 1]) put(h, new THREE.BoxGeometry(0.02, 0.24, 0.16), sad, s * 0.2, SEAT - 0.17, -0.02, false);
    put(h, new THREE.TorusGeometry(0.1, 0.012, 4, 12), gold, 0, 0.7, 0.62, false).rotation.y = Math.PI / 2;
  }

  // a sign by the step
  const post = put(g, new THREE.BoxGeometry(0.1, 1.4, 0.1), std(0x7a5230, 0.9), 0, 0.7, R + 1.3);
  post.position.x = 1.3;
  const board = signBoard("CAROUSEL", "hop on a horse 🎠", "#c0392b");
  board.position.set(1.3, 1.3, R + 1.36);
  g.add(board);
  w.solids.push({ minX: x + 1.24, maxX: x + 1.36, minZ: z + R + 1.24, maxZ: z + R + 1.36, topY: y + 1.4 });

  const c: Carousel = {
    centre: new THREE.Vector3(x, y + STEP + FLOOR, z),
    r: R,
    horses: N,
    angle: 0,
    spin: 0,
    riders: 0,
    seat: (i, out) => {
      const a = (i / N) * Math.PI * 2 - c.angle;
      return out.set(x + Math.cos(a) * HR, y + STEP + BASE + bob(i, c.angle) + SEAT, z + Math.sin(a) * HR);
    },
    facing: (i) => {
      const a = (i / N) * Math.PI * 2 - c.angle;
      return Math.atan2(Math.sin(a), -Math.cos(a));
    },
    nearest: (pos, taken) => {
      let best = -1, bd = 99;
      const v = new THREE.Vector3();
      for (let i = 0; i < N; i++) {
        if (taken.has(i)) continue;
        const d = Math.hypot(pos.x - c.seat(i, v).x, pos.z - v.z);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },
  };

  w.anim.push((t, dt) => {
    // it gathers speed gently while anyone rides, and slows to a stop when they've all hopped off
    if (c.riders > 0) c.spin += (0.55 - c.spin) * Math.min(1, dt * 0.6);
    else c.spin *= Math.exp(-0.9 * dt);
    if (c.spin < 0.003 && c.riders === 0) c.spin = 0;
    c.angle += c.spin * dt;
    rot.rotation.y = c.angle;
    horses.forEach((h, i) => { h.position.y = BASE + bob(i, c.angle); });
    const run = c.spin > 0.05;
    bulbs.forEach((m, i) => { m.emissiveIntensity = run ? 0.55 + 0.5 * Math.max(0, Math.sin(t * 5 + i * 0.9)) : 0.45; });
    flag.rotation.y = Math.sin(t * 3) * 0.25;
  });
  return c;
}

export interface SnowCorner {
  /** The middle of the snow patch, where the snowman goes (ground height). */
  centre: THREE.Vector3;
  /** Where a kid stands to build (in front of the snowman). */
  spot: THREE.Vector3;
  /** 0 nothing yet, 1 the big ball, 2 the middle, 3 the head, 4 dressed up. */
  stage: number;
  /** Do the next bit; returns the new stage. */
  build(): number;
}

/** A Christmas snow patch with its middle at (x, z) on ground height y; the snowman faces +z. */
export function buildSnowCorner(w: CastleWorld, x: number, z: number, y: number): SnowCorner {
  const R = 3.2;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const snow = std(0xfbfdff, 0.95), shade = std(0xe6f0fb, 0.95);
  put(g, new THREE.CylinderGeometry(R, R + 0.25, 0.08, 36), snow, 0, 0.04, 0).castShadow = false;
  // soft drifts round the edge and a few snowy little pines at the back
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    if (Math.sin(a) > 0.55) continue; // leave the front open
    const d = put(g, new THREE.SphereGeometry(0.5 + (i % 3) * 0.15, 12, 8), i % 2 ? snow : shade, Math.cos(a) * (R - 0.3), 0, Math.sin(a) * (R - 0.3), false);
    d.scale.set(1.3, 0.45, 1);
  }
  for (const [px, pz, s] of [[-2.1, -1.6, 1], [-0.6, -2.5, 0.8], [1.9, -1.8, 1.15]] as const) {
    put(g, new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6), std(0x6b4a2b, 0.9), px, 0.2, pz);
    for (let k = 0; k < 3; k++) {
      const r = (0.65 - k * 0.17) * s, hy = 0.4 + k * 0.42 * s;
      put(g, new THREE.ConeGeometry(r, 0.7 * s, 10), std(0x2f7d4a, 0.9), px, hy + 0.35 * s, pz);
      put(g, new THREE.ConeGeometry(r * 0.72, 0.36 * s, 10), snow, px, hy + 0.56 * s, pz, false);
    }
    w.solids.push({ minX: x + px - 0.3, maxX: x + px + 0.3, minZ: z + pz - 0.3, maxZ: z + pz + 0.3, topY: y + 2 });
  }
  const post = put(g, new THREE.BoxGeometry(0.1, 1.4, 0.1), std(0x7a5230, 0.9), 2.4, 0.7, 1.6);
  post.castShadow = true;
  const board = signBoard("SNOW DAY ❄", "build a snowman ⛄", "#2f80ed");
  board.position.set(2.4, 1.3, 1.66);
  g.add(board);
  w.solids.push({ minX: x + 2.34, maxX: x + 2.46, minZ: z + 1.54, maxZ: z + 1.66, topY: y + 1.4 });

  // snowflakes drifting down over the patch (only here, like a little snow globe)
  const FLAKES = 160, FH = 7;
  const fpos = new Float32Array(FLAKES * 3), fseed = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R + 0.6);
    fpos[i * 3] = Math.cos(a) * r; fpos[i * 3 + 1] = Math.random() * FH; fpos[i * 3 + 2] = Math.sin(a) * r;
    fseed[i] = Math.random() * 6;
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
  const flakes = new THREE.Points(fgeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false }));
  flakes.frustumCulled = false;
  g.add(flakes);

  // the snowman, built a bit at a time
  const man = new THREE.Group();
  g.add(man);
  const BALLS = [[0.62, 0.55], [0.45, 1.45], [0.32, 2.1]] as const; // radius, height of middle
  const balls = BALLS.map(([r, hy]) => {
    const b = put(man, new THREE.SphereGeometry(r, 20, 14), snow, 0, hy, 0);
    b.visible = false;
    return b;
  });
  const dress = new THREE.Group();
  dress.visible = false;
  man.add(dress);
  const coal = std(0x222222, 0.6);
  const hy = BALLS[2][1];
  for (const s of [-1, 1]) put(dress, new THREE.SphereGeometry(0.045, 8, 6), coal, s * 0.11, hy + 0.09, 0.27, false);
  for (let k = 0; k < 5; k++) put(dress, new THREE.SphereGeometry(0.025, 6, 4), coal, (k - 2) * 0.06, hy - 0.12 + Math.abs(k - 2) * 0.025, 0.28, false);
  for (let k = 0; k < 3; k++) put(dress, new THREE.SphereGeometry(0.05, 8, 6), coal, 0, BALLS[1][1] + 0.22 - k * 0.2, 0.44 - Math.abs(k - 1) * 0.03, false);
  put(dress, new THREE.ConeGeometry(0.05, 0.32, 8).rotateX(Math.PI / 2), std(0xff8a1f, 0.6), 0, hy, 0.44);
  // a black top hat with a red band
  put(dress, new THREE.CylinderGeometry(0.34, 0.34, 0.04, 18), coal, 0, hy + 0.27, 0);
  put(dress, new THREE.CylinderGeometry(0.22, 0.22, 0.36, 18), coal, 0, hy + 0.46, 0);
  put(dress, new THREE.CylinderGeometry(0.225, 0.225, 0.08, 18), std(0xe84a5f, 0.6), 0, hy + 0.33, 0, false);
  // a red and white scarf with a hanging end
  put(dress, new THREE.TorusGeometry(0.31, 0.07, 8, 20).rotateX(Math.PI / 2), std(0xe84a5f, 0.7), 0, hy - 0.24, 0);
  const end = put(dress, new THREE.BoxGeometry(0.14, 0.42, 0.05), std(0xe84a5f, 0.7), 0.18, hy - 0.45, 0.33);
  end.rotation.z = 0.15;
  put(dress, new THREE.BoxGeometry(0.145, 0.06, 0.055), white(), 0.19, hy - 0.55, 0.335, false).rotation.z = 0.15;
  // twig arms: the right one waves once he's finished
  const twig = std(0x6b4a2b, 0.9);
  const arms = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.4, BALLS[1][1] + 0.12, 0);
    arm.rotation.z = s * -0.9;
    dress.add(arm);
    put(arm, new THREE.CylinderGeometry(0.025, 0.035, 0.75, 5), twig, 0, 0.37, 0);
    const f = put(arm, new THREE.CylinderGeometry(0.015, 0.02, 0.2, 4), twig, s * -0.06, 0.65, 0);
    f.rotation.z = s * 0.7;
    return arm;
  });

  const grow = [9, 9, 9, 9];
  const sc: SnowCorner = {
    centre: new THREE.Vector3(x, y, z),
    spot: new THREE.Vector3(x, y, z + 1.35),
    stage: 0,
    build: () => {
      if (sc.stage >= 4) return 4;
      const k = sc.stage;
      grow[k] = 0;
      if (k < 3) balls[k].visible = true;
      else dress.visible = true;
      if (k === 0) w.solids.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, topY: y + 2.6 });
      return ++sc.stage;
    },
  };

  w.anim.push((t, dt) => {
    for (let i = 0; i < FLAKES; i++) {
      let fy = fpos[i * 3 + 1] - dt * (0.55 + (fseed[i] % 1) * 0.3);
      if (fy < 0.05) fy += FH;
      fpos[i * 3 + 1] = fy;
      fpos[i * 3] += Math.sin(t * 0.9 + fseed[i]) * 0.12 * dt;
      fpos[i * 3 + 2] += Math.cos(t * 0.7 + fseed[i] * 1.3) * 0.12 * dt;
    }
    fgeo.attributes.position.needsUpdate = true;
    // each new snowball pops into place with a little squash
    for (let k = 0; k < 3; k++) {
      if (grow[k] > 2) continue;
      grow[k] += dt;
      const u = Math.min(1, grow[k] / 0.5);
      const s = u < 1 ? u * (1 + 0.25 * Math.sin(u * Math.PI)) : 1;
      balls[k].scale.set(s, s * (u < 1 ? 0.85 + 0.15 * u : 1), s);
    }
    if (grow[3] <= 2) {
      grow[3] += dt;
      const s = Math.min(1, grow[3] / 0.4);
      dress.scale.setScalar(0.6 + 0.4 * s);
    }
    // finished: he waves hello
    if (sc.stage >= 4) arms[1].rotation.z = -0.4 + Math.sin(t * 4) * 0.35;
  });
  return sc;
}

function white(): THREE.MeshStandardMaterial { return std(0xffffff, 0.7); }
