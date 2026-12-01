/**
 * parkfun.ts — two more outdoor treats:
 *  - a treehouse in a big old oak: steps up to a little hut, a wobbly-looking rope bridge across to
 *    a lookout in a second tree, and a fireman's pole to whizz back down.
 *  - a bandstand: a white gazebo with a xylophone, two drums and a rack of hand-bells. Each one
 *    plays a little tune (old hymns, long out of copyright) when a kid has a go.
 */
import * as THREE from "three";
import type { CastleWorld } from "./castle";

const std = (color: number, rough = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function platBox(w: CastleWorld, x: number, z: number, hw: number, hd: number, topY: number, mesh: THREE.Object3D): void {
  w.platforms.push({ kind: "box", x, z, r: 0, hw, hd, topY, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh, squashT: 0 });
}

export interface Treehouse {
  /** The foot of the steps. */
  stepsFoot: THREE.Vector3;
  /** The hut's deck (middle, on top). */
  deck: THREE.Vector3;
  /** The lookout's deck (middle, on top). */
  lookout: THREE.Vector3;
  /** The fireman's pole: where a kid grabs it on the lookout, and the ground at its foot. */
  pole: { top: THREE.Vector3; bottom: THREE.Vector3 };
}

/** A big oak with a hut 3 m up at (x, z), a rope bridge east to a lookout in a second tree. */
export function buildTreehouse(w: CastleWorld, x: number, z: number, groundAt: (x: number, z: number) => number): Treehouse {
  const y = groundAt(x, z);
  const H = 3.0;
  const top = y + H;
  const bark = std(0x6b4a2b, 0.95), plank = std(0xb07a46, 0.9), dark = std(0x7a5230, 0.9), roofM = std(0x3f8f4a, 0.8), rope = std(0xd9c39a, 1);
  const leafA = std(0x3f9a3c, 0.9, { flatShading: true }), leafB = std(0x2f7d32, 0.9, { flatShading: true });
  const g = new THREE.Group();
  w.group.add(g);

  const oak = (tx: number, tz: number, scale: number) => {
    const gy = groundAt(tx, tz);
    put(g, new THREE.CylinderGeometry(0.42 * scale, 0.62 * scale, 7.2, 10), bark, tx, gy + 3.6, tz);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      const root = put(g, new THREE.CylinderGeometry(0.08, 0.22, 1.1, 6), bark, tx + Math.cos(a) * 0.55, gy + 0.2, tz + Math.sin(a) * 0.55);
      root.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
    }
    // the crown: big leafy clumps high up, clear of the decks (and of the camera above them)
    for (const [cx, cy, cz, r] of [[0, 8.4, 0, 2.8], [1.9, 7.6, 0.6, 2.1], [-1.8, 7.7, -0.5, 2.2], [0.4, 7.5, -1.9, 2.0], [-0.5, 7.6, 1.9, 2.0], [0.2, 9.6, 0.2, 1.8]]) {
      put(g, new THREE.IcosahedronGeometry(r * scale, 1), cy > 9 || cx > 1 ? leafA : leafB, tx + cx * scale, gy + cy, tz + cz * scale);
    }
    // a branch reaching out under the crown
    const br = put(g, new THREE.CylinderGeometry(0.1, 0.18, 2.4, 6), bark, tx - 0.9, gy + 6.0, tz + 0.3);
    br.rotation.z = 0.9;
    w.solids.push({ minX: tx - 0.5 * scale, maxX: tx + 0.5 * scale, minZ: tz - 0.5 * scale, maxZ: tz + 0.5 * scale, topY: gy + 7.2 });
  };
  oak(x, z, 1);
  const x2 = x + 7.2;
  oak(x2, z, 0.85);

  // the hut's deck all round the trunk, with half walls on the north and west and a leafy roof
  const deck = put(g, new THREE.BoxGeometry(3.4, 0.16, 3.4), plank, x, top - 0.08, z);
  platBox(w, x, z, 1.7, 1.7, top, deck);
  for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
    put(g, new THREE.BoxGeometry(0.14, 2.1, 0.14), dark, x + px, top + 1.05, z + pz);
    put(g, new THREE.BoxGeometry(0.16, H, 0.16), dark, x + px, y + H / 2, z + pz);
  }
  // north wall (−z) and west wall (−x), with a window gap in each
  for (const [wx, wz, len, alongX] of [[0, -1.65, 3.3, true], [-1.65, 0, 3.3, false]] as const) {
    for (const s of [-1, 1]) {
      const part = put(g, new THREE.BoxGeometry(alongX ? len * 0.3 : 0.08, 0.95, alongX ? 0.08 : len * 0.3), plank, x + wx + (alongX ? s * len * 0.35 : 0), top + 0.48, z + wz + (alongX ? 0 : s * len * 0.35));
      part.castShadow = true;
    }
    put(g, new THREE.BoxGeometry(alongX ? len : 0.08, 0.3, alongX ? 0.08 : len), plank, x + wx, top + 0.15, z + wz);
    put(g, new THREE.BoxGeometry(alongX ? len : 0.1, 0.08, alongX ? 0.1 : len), dark, x + wx, top + 1.0, z + wz);
    w.solids.push(alongX
      ? { minX: x - 1.7, maxX: x + 1.7, minZ: z + wz - 0.06, maxZ: z + wz + 0.06, topY: top + 1.0 }
      : { minX: x + wx - 0.06, maxX: x + wx + 0.06, minZ: z - 1.7, maxZ: z + 1.7, topY: top + 1.0 });
  }
  const roof = put(g, new THREE.ConeGeometry(2.7, 1.1, 4).rotateY(Math.PI / 4), roofM, x, top + 2.65, z);
  roof.castShadow = true;
  // a flag on the roof and a sign
  put(g, new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), dark, x + 1.5, top + 2.6, z + 1.5);
  const flag = put(g, new THREE.PlaneGeometry(0.5, 0.3), std(0xffd93d, 0.6, { side: THREE.DoubleSide }), x + 1.75, top + 2.88, z + 1.5, false);

  // the steps down the south side (+z)
  const STEPS = 9, rise = H / (STEPS + 0.5), run = 0.5;
  for (let i = 0; i < STEPS; i++) {
    const sz = z + 1.7 + run / 2 + i * run;
    const gy = groundAt(x, sz);
    const t = top - (i + 1) * rise;
    if (t < gy + 0.12) break;
    const st = put(g, new THREE.BoxGeometry(1.1, 0.1, run), i % 2 ? plank : dark, x, t - 0.05, sz);
    platBox(w, x, sz, 0.55, run / 2, t, st);
    for (const s of [-1, 1]) if (t - gy > 0.3) put(g, new THREE.BoxGeometry(0.08, t - gy, 0.08), dark, x + s * 0.5, gy + (t - gy) / 2, sz);
  }
  {
    const len = STEPS * run;
    for (const s of [-1, 1]) {
      const rail = put(g, new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(len, H), 6), rope, x + s * 0.6, y + H / 2 + 0.8, z + 1.7 + len / 2);
      rail.rotation.x = Math.PI / 2 - Math.atan2(H, len);
    }
  }
  const stepsFoot = new THREE.Vector3(x, groundAt(x, z + 1.7 + STEPS * run + 0.6), z + 1.7 + STEPS * run + 0.6);

  // the rope bridge east to the lookout: planks that dip a little in the middle
  const b0 = x + 1.7, b1 = x2 - 1.3, N = 11;
  const bw = (b1 - b0) / N;
  const planks: THREE.Mesh[] = [];
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const t = top - Math.sin(Math.PI * u) * 0.28;
    const p = put(g, new THREE.BoxGeometry(bw - 0.04, 0.07, 1.0), i % 2 ? plank : dark, b0 + (i + 0.5) * bw, t - 0.035, z);
    planks.push(p);
    platBox(w, b0 + (i + 0.5) * bw, z, bw / 2, 0.5, t, p);
  }
  // hand ropes: sagging lines either side, tied to posts at both ends
  const ropeLine = (zz: number, h: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      pts.push(new THREE.Vector3(b0 + (b1 - b0) * u, top + h - Math.sin(Math.PI * u) * 0.32, zz));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 5), rope);
    tube.castShadow = true;
    g.add(tube);
  };
  for (const s of [-1, 1]) {
    ropeLine(z + s * 0.55, 0.95);
    ropeLine(z + s * 0.55, 0.45);
    for (const bx of [b0, b1]) put(g, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), dark, bx, top + 0.5, z + s * 0.55);
    for (let i = 1; i < N; i += 2) {
      const u = i / N;
      const v = put(g, new THREE.CylinderGeometry(0.015, 0.015, 0.95, 4), rope, b0 + (b1 - b0) * u, top - Math.sin(Math.PI * u) * 0.3 + 0.48, z + s * 0.55, false);
      v.castShadow = false;
    }
  }

  // the lookout: a smaller deck round the second tree, a telescope, and the pole on its east side
  const ly = groundAt(x2, z);
  const lookDeck = put(g, new THREE.BoxGeometry(2.6, 0.16, 2.6), plank, x2, top - 0.08, z);
  platBox(w, x2, z, 1.3, 1.3, top, lookDeck);
  for (const [px, pz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) put(g, new THREE.BoxGeometry(0.16, top - ly + 1.0, 0.16), dark, x2 + px, ly + (top - ly + 1.0) / 2, z + pz);
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(2.5, 0.08, 0.08), dark, x2, top + 0.95, z + s * 1.25);
    put(g, new THREE.BoxGeometry(2.5, 0.08, 0.08), dark, x2, top + 0.5, z + s * 1.25);
    w.solids.push({ minX: x2 - 1.3, maxX: x2 + 1.3, minZ: z + s * 1.25 - 0.06, maxZ: z + s * 1.25 + 0.06, topY: top + 1.0 });
  }
  // the east rail has a gap in the middle for the pole
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.08, 0.08, 0.8), dark, x2 + 1.25, top + 0.95, z + s * 0.85);
    w.solids.push({ minX: x2 + 1.19, maxX: x2 + 1.31, minZ: z + s * 0.85 - 0.4, maxZ: z + s * 0.85 + 0.4, topY: top + 1.0 });
  }
  const brass = std(0xc9a227, 0.3, { metalness: 0.8 });
  put(g, new THREE.CylinderGeometry(0.03, 0.05, 1.0, 6), dark, x2 - 0.7, top + 0.5, z - 0.8);
  const scope = put(g, new THREE.CylinderGeometry(0.05, 0.08, 0.7, 10), brass, x2 - 0.7, top + 1.05, z - 0.8);
  scope.rotation.z = Math.PI / 2 - 0.35;
  scope.rotation.y = 0.6;
  // the fireman's pole: shiny, from above the deck to the ground
  const px = x2 + 1.75;
  const pgy = groundAt(px, z);
  put(g, new THREE.CylinderGeometry(0.05, 0.05, top + 1.7 - pgy, 10), std(0xd9dee5, 0.2, { metalness: 0.9 }), px, pgy + (top + 1.7 - pgy) / 2, z);
  put(g, new THREE.BoxGeometry(0.7, 0.08, 0.08), dark, x2 + 1.4, top + 1.65, z);
  put(g, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), std(0x3fbf6b, 0.9), px, pgy + 0.03, z, false);

  w.anim.push((t) => {
    flag.rotation.y = Math.sin(t * 2.1) * 0.3;
    // the bridge sways a touch (looks only: the planks you stand on stay put)
    planks.forEach((p, i) => { p.rotation.x = Math.sin(t * 1.3 + i * 0.25) * 0.04 * Math.sin(Math.PI * (i + 0.5) / N); });
  });

  return {
    stepsFoot,
    deck: new THREE.Vector3(x, top, z),
    lookout: new THREE.Vector3(x2, top, z),
    pole: { top: new THREE.Vector3(px, top, z), bottom: new THREE.Vector3(px, pgy, z) },
  };
}

export type InstrumentKind = "xylo" | "bells" | "drum";

export interface Bandstand {
  centre: THREE.Vector3;
  instruments: { kind: InstrumentKind; at: THREE.Vector3; label: string; icon: string; tune: [number, number][] }[];
  /** Show instrument `k` being played on note `n` (a bar dips, a bell swings, a drum skin bounces). */
  hit(k: number, n: number): void;
}

/** A white bandstand with a red roof at (x, z), its open side facing +z. */
export function buildBandstand(w: CastleWorld, x: number, z: number, y: number): Bandstand {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const R = 2.7, FLOOR = 0.2;
  const white = std(0xffffff, 0.6), red = std(0xe84a5f, 0.6), wood = std(0xb07a46, 0.8), gold = std(0xffc83d, 0.3, { metalness: 0.7 });
  const floor = put(g, new THREE.CylinderGeometry(R, R + 0.1, FLOOR, 8), std(0xe8dcc8, 0.9), 0, FLOOR / 2, 0);
  w.platforms.push({ kind: "disc", x, z, r: R, hw: 0, hd: 0, topY: y + FLOOR, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh: floor, squashT: 0 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    put(g, new THREE.CylinderGeometry(0.07, 0.08, 2.6, 8), white, Math.cos(a) * (R - 0.15), FLOOR + 1.3, Math.sin(a) * (R - 0.15));
    const px = x + Math.cos(a) * (R - 0.15), pz = z + Math.sin(a) * (R - 0.15);
    w.solids.push({ minX: px - 0.09, maxX: px + 0.09, minZ: pz - 0.09, maxZ: pz + 0.09, topY: y + 2.8 });
    // a low white rail between posts, except on the open front
    const b = a + Math.PI / 8;
    if (Math.sin(b) < 0.9) {
      const rail = put(g, new THREE.BoxGeometry(0.06, 0.06, 2 * (R - 0.15) * Math.sin(Math.PI / 8)), white, Math.cos(b) * (R - 0.22), FLOOR + 0.75, Math.sin(b) * (R - 0.22));
      rail.rotation.y = -b;
    }
  }
  put(g, new THREE.ConeGeometry(R + 0.4, 1.3, 8).rotateY(Math.PI / 8), red, 0, FLOOR + 3.25, 0);
  put(g, new THREE.TorusGeometry(R + 0.05, 0.08, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8), white, 0, FLOOR + 2.6, 0);
  put(g, new THREE.SphereGeometry(0.15, 10, 8), gold, 0, FLOOR + 4.0, 0);
  // bunting round the roof edge
  const flagCols = [0xff6b9d, 0xffd93d, 0x4fb3ff, 0x3fbf6b];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const f = put(g, new THREE.ConeGeometry(0.09, 0.2, 3), std(flagCols[i % 4], 0.6), Math.cos(a) * (R + 0.2), FLOOR + 2.45, Math.sin(a) * (R + 0.2), false);
    f.rotation.x = Math.PI;
  }

  // the xylophone, at the back-left: eight rainbow bars on a frame
  const xa = -2.65, xr = 1.4;
  const xylo = new THREE.Group();
  xylo.position.set(Math.cos(xa) * xr, FLOOR, Math.sin(xa) * xr);
  xylo.rotation.y = -xa - Math.PI / 2;
  g.add(xylo);
  for (const s of [-1, 1]) put(xylo, new THREE.BoxGeometry(1.2, 0.06, 0.06), wood, 0, 0.72, s * 0.22);
  for (const [lx, lz] of [[-0.55, -0.2], [0.55, -0.2], [-0.55, 0.2], [0.55, 0.2]]) put(xylo, new THREE.BoxGeometry(0.05, 0.7, 0.05), wood, lx, 0.35, lz);
  const BAR_COLS = [0xff4757, 0xff9f43, 0xffd93d, 0x3fbf6b, 0x2fd3c4, 0x2f80ed, 0x8a5cf6, 0xff6bb5];
  const bars: THREE.Mesh[] = BAR_COLS.map((c, i) => put(xylo, new THREE.BoxGeometry(0.11, 0.04, 0.52 - i * 0.03), std(c, 0.4, { emissive: c, emissiveIntensity: 0 }), -0.5 + i * 0.143, 0.77, 0));
  // two drums, at the back-right
  const da = -0.85, dr = 1.4;
  const drums: THREE.Mesh[] = [];
  [[0, 0.32, 0.5], [0.62, 0.24, 0.62]].forEach(([off, rad, h]) => {
    const dx = Math.cos(da) * dr + Math.cos(da + Math.PI / 2) * off, dz = Math.sin(da) * dr + Math.sin(da + Math.PI / 2) * off;
    put(g, new THREE.CylinderGeometry(rad, rad, h, 18), red, dx, FLOOR + h / 2 + 0.1, dz);
    for (const yy of [0.12, h + 0.08]) put(g, new THREE.TorusGeometry(rad, 0.025, 6, 18).rotateX(Math.PI / 2), gold, dx, FLOOR + yy, dz);
    drums.push(put(g, new THREE.CylinderGeometry(rad - 0.01, rad - 0.01, 0.02, 18), std(0xf8f2e4, 0.7), dx, FLOOR + h + 0.11, dz));
  });
  // the hand-bells, at the back: five golden bells on a little wooden frame
  const ba = -Math.PI / 2 + 0.05, brd = 1.75;
  const rack = new THREE.Group();
  rack.position.set(Math.cos(ba) * brd, FLOOR, Math.sin(ba) * brd);
  g.add(rack);
  put(rack, new THREE.BoxGeometry(1.3, 0.07, 0.07), wood, 0, 1.25, 0);
  for (const s of [-1, 1]) put(rack, new THREE.BoxGeometry(0.07, 1.25, 0.07), wood, s * 0.62, 0.62, 0);
  const bells: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    b.position.set(-0.48 + i * 0.24, 1.2, 0);
    const s = 1 - i * 0.08;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.1 * s, 0.16 * s, 12, 1, true), std(0xffc83d, 0.3, { metalness: 0.7, side: THREE.DoubleSide }));
    body.position.y = -0.14;
    b.add(body);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), std(0x7a5230, 0.8));
    handle.position.y = -0.03;
    b.add(handle);
    rack.add(b);
    bells.push(b);
  }

  const kick = { bar: new Array(8).fill(0), bell: new Array(5).fill(9), drum: [0, 0] };
  w.anim.push((_t, dt) => {
    bars.forEach((b, i) => {
      kick.bar[i] = Math.max(0, kick.bar[i] - dt * 4);
      b.position.y = 0.77 - kick.bar[i] * 0.03;
      (b.material as THREE.MeshStandardMaterial).emissiveIntensity = kick.bar[i] * 0.8;
    });
    bells.forEach((b, i) => { kick.bell[i] += dt; b.rotation.z = Math.sin(kick.bell[i] * 14) * 0.5 * Math.exp(-kick.bell[i] * 3); });
    drums.forEach((d, i) => { kick.drum[i] = Math.max(0, kick.drum[i] - dt * 6); d.scale.y = 1 + kick.drum[i] * 2; });
  });

  const world = (o: THREE.Object3D, lx: number, ly: number, lz: number) => o.localToWorld(new THREE.Vector3(lx, ly, lz));
  g.updateMatrixWorld(true);
  return {
    centre: new THREE.Vector3(x, y + FLOOR, z),
    instruments: [
      // "Jesus Loves Me" (William Bradbury, 1862): sol mi mi re mi sol sol, la la do' la la sol
      { kind: "xylo", at: world(xylo, 0, 0.8, 0), label: "Play the xylophone", icon: "🎶", tune: [[4, 0.3], [2, 0.3], [2, 0.3], [1, 0.3], [2, 0.3], [4, 0.3], [4, 0.6], [5, 0.3], [5, 0.3], [7, 0.3], [5, 0.3], [5, 0.3], [4, 0.8]] },
      // "Joy to the World" (arranged by Lowell Mason, 1839): the falling scale of its first line
      { kind: "bells", at: world(rack, 0, 1.1, 0), label: "Ring the hand-bells", icon: "🔔", tune: [[7, 0.6], [6, 0.45], [5, 0.15], [4, 0.9], [3, 0.3], [2, 0.6], [1, 0.6], [0, 1.0]] },
      // a marching beat on the two drums
      { kind: "drum", at: new THREE.Vector3(x + Math.cos(da) * dr, y + FLOOR + 0.6, z + Math.sin(da) * dr), label: "Bang the drums", icon: "🥁", tune: [[0, 0.4], [1, 0.4], [0, 0.4], [1, 0.4], [0, 0.2], [0, 0.2], [1, 0.4], [0, 0.4], [1, 0.8]] },
    ],
    hit: (k, n) => {
      if (k === 0) kick.bar[Math.max(0, Math.min(7, n))] = 1;
      else if (k === 1) kick.bell[n % 5] = 0;
      else kick.drum[n ? 1 : 0] = 1;
    },
  };
}
