/**
 * train.ts — the Sunset Line: a little steam railway from the beach out over the sea to Sunset
 * Island and back.
 *
 * A small green engine pulls two open carriages with striped canopies round a loop of track: from
 * Seaside Halt on the main island's east beach, over a wooden trestle bridge past the sandbar, to
 * Sunset Island station, round the island's west meadow and back over a second bridge. It stops at
 * both stations, toots its whistle, and puffs steam as it goes.
 *
 * The train runs to a timetable worked out from the clock (not from when the level loaded), so
 * friends playing online see the same train in the same place and can ride it together.
 *
 * A kid can hop on at either station when the train is in, sit on a carriage bench, blow the
 * whistle on the way, hop off at the other end, and ring the station bell.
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

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The loop of track, in order (the train runs this way round). Station straights run along x. */
const ROUTE: [number, number][] = [
  [21.5, 8.5], [24, 8.5], [26.5, 8.5],                    // Seaside Halt (heading east)
  [29, 9.6], [31.5, 11.8], [37, 14.2], [43, 16.8], [46.5, 18.6], // past the sandbar, over the sea
  [48.5, 19.5], [51, 19.5], [53.5, 19.5],                 // Sunset Island station (heading east)
  [56, 20.6], [57.8, 23.4], [57.4, 26.8], [54.8, 29], [51.2, 29.2], // round the west meadow
  [47.5, 27.6], [41, 24.3], [34.5, 20.6], [29, 17.8], [24.5, 15.3], [21, 13.6], // back over the sea
  [19, 11.6], [19.6, 9.4],                                // round onto the beach
];

/** The stations: the middle of each platform's straight. */
const STATIONS = [
  { name: "Seaside Halt", icon: "🚂", x: 24, z: 8.5 },
  { name: "Sunset Island", icon: "🌅", x: 51, z: 19.5 },
] as const;

const GAUGE = 0.5;
const DECK = 0.5;         // how high the bridges carry the track above the sea's surface level
const ENGINE_LEN = 1.7, CAR_LEN = 1.6, GAP = 0.22;
/** Where each vehicle's middle is, behind the engine's front. */
const OFFS = [ENGINE_LEN / 2, ENGINE_LEN + GAP + CAR_LEN / 2, ENGINE_LEN + GAP * 2 + CAR_LEN * 1.5];
const TRAIN_LEN = ENGINE_LEN + GAP * 2 + CAR_LEN * 2;
const VMAX = 4.2, ACC = 1.0;
const WAIT = 11;          // seconds at each station
const SEAT_Z = [0.36, -0.42];
const SEAT_Y = 0.6;       // bench top above the rails
const WHEEL_R = 0.16;

export interface TrainStation {
  name: string;
  icon: string;
  /** Where along the loop the engine's front stops. */
  stopS: number;
  /** The middle of the platform's top. */
  platform: THREE.Vector3;
  /** Where a kid stands to get on, and is put when they get off. */
  board: THREE.Vector3;
  bell: THREE.Vector3;
}

export interface TrainEvents {
  whistle: boolean;
  chuff: boolean;
  /** The station the train just pulled in at, or -1. */
  arrived: number;
  departed: number;
}

export interface Train {
  stations: TrainStation[];
  /** The engine's chimney, for the camera and the sound. */
  engine: THREE.Vector3;
  /** Which station the train is standing at (doors open), or -1 while it's moving. */
  stoppedAt(): number;
  /** Seconds until the train is next standing at station `i` (0 if it's there now). */
  dueIn(i: number): number;
  /** Seconds until the train leaves the station it's standing at. */
  leavesIn(): number;
  /** Seat `i` (0..3): where a seated kid's feet go, and which way they face. */
  seat(i: number, out: THREE.Vector3): number;
  seats: number;
  /** A kid blows the whistle. */
  toot(): void;
  ringBell(i: number): void;
  /** Push a walking kid out of the way of the train (true if they were in it). */
  pushOut(p: THREE.Vector3): boolean;
  /** Move the timetable along (tests). */
  shift: number;
  /** Seconds into the timetable's cycle, and the cycle's length. */
  phase(): number;
  cycle: number;
  /** When in the cycle the train stands at each station (start, end). */
  standing: [number, number][];
  update(dt: number): TrainEvents;
}

/**
 * `ground(x, z)` is the land's height there, or null for the sea (or anything below `sea`).
 */
export function buildTrain(w: CastleWorld, ground: (x: number, z: number) => number | null, sea: number): Train {
  const g = new THREE.Group();
  g.name = "train";
  w.group.add(g);

  // ── the track's path and heights ──
  const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  curve.arcLengthDivisions = 3000;
  const L = curve.getLength();
  const N = Math.ceil(L / 0.2);
  const ds = L / N;
  const P: THREE.Vector3[] = [], T: THREE.Vector3[] = [], H: number[] = [], wet: boolean[] = [], land: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = curve.getUtoTmapping(Math.min(1, (i * ds) / L), 0);
    P.push(curve.getPoint(u));
    T.push(curve.getTangent(u).setY(0).normalize());
    const gy = ground(P[i].x, P[i].z);
    const isWet = gy === null || gy < sea + 0.15;
    wet.push(isWet);
    land.push(gy ?? sea - 1.6);
    H.push(isWet ? sea + DECK + 0.5 : gy + 0.1);
  }
  // gentle slopes up onto the bridges (never steeper than 1 in 10), never below the ground
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i <= N; i++) H[i] = Math.max(H[i], H[i - 1] - 0.1 * ds);
    for (let i = N - 1; i >= 0; i--) H[i] = Math.max(H[i], H[i + 1] - 0.1 * ds);
  }
  const wrap = (s: number) => ((s % L) + L) % L;
  const idx = (s: number) => wrap(s) / ds;
  const heightAt = (s: number) => {
    const f = idx(s), i = Math.floor(f), k = f - i;
    return H[i % (N + 1)] * (1 - k) + H[(i + 1) % (N + 1)] * k;
  };
  const pointAt = (s: number, out: THREE.Vector3) => {
    const f = idx(s), i = Math.floor(f) % N, k = f - Math.floor(f);
    out.lerpVectors(P[i], P[i + 1], k);
    out.y = heightAt(s);
    return out;
  };
  // the loop position nearest a spot
  const sNear = (x: number, z: number) => {
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i++) {
      const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best * ds;
  };

  // ── track: ballast, sleepers, rails; bridges with piers, beams and railings ──
  const side = (i: number) => new THREE.Vector3(T[i].z, 0, -T[i].x); // (to the right of travel)
  /** A long box following the track, `off` to the side, for samples where `keep` holds. */
  const strip = (off: number, width: number, top: number, height: number, mat: THREE.Material, keep: (i: number) => boolean) => {
    const pos: number[] = [], ix: number[] = [];
    let open = false;
    for (let i = 0; i <= N; i++) {
      if (!keep(i % N)) { open = false; continue; }
      const sd = side(i % N), b = P[i];
      const y1 = H[i] + top, y0 = y1 - height;
      const l = [b.x + sd.x * (off - width / 2), b.z + sd.z * (off - width / 2)];
      const r = [b.x + sd.x * (off + width / 2), b.z + sd.z * (off + width / 2)];
      const v = pos.length / 3;
      pos.push(l[0], y1, l[1], r[0], y1, r[1], l[0], y0, l[1], r[0], y0, r[1]);
      if (open) {
        const a = v - 4;
        // top, left side, right side, bottom
        ix.push(a, v, a + 1, a + 1, v, v + 1);
        ix.push(a + 2, v + 2, a, a, v + 2, v);
        ix.push(a + 1, v + 1, a + 3, a + 3, v + 1, v + 3);
        ix.push(a + 3, v + 3, a + 2, a + 2, v + 3, v + 2);
      }
      open = true;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(ix);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const gravel = canvasTex(64, 64, (x) => {
    x.fillStyle = "#8d8478"; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 300; i++) { x.fillStyle = ["#a39a8c", "#6f675c", "#b8ae9e", "#7d7468"][i % 4]; x.fillRect((i * 37) % 64, (i * 23 + (i >> 2)) % 64, 2 + (i % 3), 2); }
  });
  const ballastMat = std(0xffffff, 0.95, { map: gravel });
  const deckMat = std(0x8a6038, 0.85), beamMat = std(0x6b4423, 0.85), railMat = std(0x9aa0a6, 0.35, { metalness: 0.7 });
  const onLand = (i: number) => !wet[i] && H[i] - land[i] < 0.35;
  strip(0, 1.0, 0.02, 0.2, ballastMat, onLand);
  strip(0, 1.15, 0.01, 0.07, deckMat, (i) => !onLand(i));
  strip(-0.6, 0.08, 0.02, 0.18, beamMat, (i) => !onLand(i));
  strip(0.6, 0.08, 0.02, 0.18, beamMat, (i) => !onLand(i));
  strip(-0.6, 0.05, 0.5, 0.05, beamMat, (i) => !onLand(i)); // the railings' top rails
  strip(0.6, 0.05, 0.5, 0.05, beamMat, (i) => !onLand(i));
  for (const o of [-GAUGE / 2, GAUGE / 2]) strip(o, 0.045, 0.13, 0.06, railMat, () => true);
  // sleepers, every 0.4 along the loop
  {
    const count = Math.floor(L / 0.4);
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 0.06, 0.14), std(0x5a3a22, 0.9), count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let k = 0; k < count; k++) {
      const s = k * 0.4, i = Math.round(idx(s)) % N;
      pointAt(s, v); v.y += 0.06;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(T[i].x, T[i].z));
      sl.setMatrixAt(k, m4.compose(v, q, one));
    }
    sl.castShadow = true;
    sl.receiveShadow = true;
    g.add(sl);
  }
  // piers and railing posts on the bridges
  {
    const piers: THREE.Matrix4[] = [], posts: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion();
    let lastPier = -9, lastPost = -9;
    for (let i = 0; i < N; i++) {
      if (onLand(i)) continue;
      const s = i * ds, sd = side(i);
      if (s - lastPier > 2.4) {
        lastPier = s;
        const bottom = Math.min(land[i], sea - 0.4) - 0.6, top = H[i] - 0.06;
        for (const o of [-0.42, 0.42]) piers.push(new THREE.Matrix4().compose(new THREE.Vector3(P[i].x + sd.x * o, (top + bottom) / 2, P[i].z + sd.z * o), q, new THREE.Vector3(1, top - bottom, 1)));
      }
      if (s - lastPost > 1.2) {
        lastPost = s;
        for (const o of [-0.6, 0.6]) posts.push(new THREE.Matrix4().compose(new THREE.Vector3(P[i].x + sd.x * o, H[i] + 0.27, P[i].z + sd.z * o), q, new THREE.Vector3(1, 1, 1)));
      }
    }
    const pier = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 1, 8), std(0x5c3d24, 0.9), piers.length);
    piers.forEach((m, k) => pier.setMatrixAt(k, m));
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), beamMat, posts.length);
    posts.forEach((m, k) => post.setMatrixAt(k, m));
    for (const im of [pier, post]) { im.castShadow = true; im.receiveShadow = true; g.add(im); }
  }

  // ── the stations ──
  const bells: { pivot: THREE.Group; t: number }[] = [];
  const stations: TrainStation[] = STATIONS.map((st) => {
    const s0 = sNear(st.x, st.z);
    const ty = heightAt(s0);
    const sg = new THREE.Group();
    g.add(sg);
    // the platform, on the right of the train (south of a station straight)
    const PZ = st.z - 1.05, PH = 0.3;
    const base = Math.max(ground(st.x, PZ) ?? ty - 0.1, ty - 0.25);
    const top = Math.max(base + 0.12, ty + PH - 0.05);
    const brick = canvasTex(128, 64, (x) => {
      x.fillStyle = "#8a7a66"; x.fillRect(0, 0, 128, 64);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
        x.fillStyle = ["#c9a27a", "#b88f68", "#d4b08a", "#c09872"][(r * 5 + c) % 4];
        x.fillRect(c * 28 - (r % 2) * 14 + 1, r * 16 + 1, 26, 14);
      }
    });
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
    brick.repeat.set(4, Math.max(1, (top - base + 0.3) / 0.35));
    const slab = put(sg, new THREE.BoxGeometry(5.6, top - base + 0.3, 1.35), std(0xffffff, 0.9, { map: brick }), st.x, (top + base - 0.3) / 2, PZ);
    put(sg, new THREE.BoxGeometry(5.7, 0.05, 1.42), std(0xcfc6b6, 0.85), st.x, top - 0.02, PZ); // paving
    put(sg, new THREE.BoxGeometry(5.6, 0.04, 0.18), std(0xffffff, 0.8), st.x, top + 0.02, PZ + 0.6, false); // the white edge line
    w.platforms.push({ kind: "box", x: st.x, z: PZ, r: 0, hw: 2.8, hd: 0.67, topY: top, spring: 0, baseX: st.x, baseZ: PZ, dx: 0, dz: 0, mesh: slab, squashT: 0 });
    // a canopy over the back half of the platform
    const post = std(0x2f6f4f, 0.6), roofTex = canvasTex(128, 32, (x) => {
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#ffffff" : "#d64545"; x.fillRect(i * 16, 0, 16, 32); }
    });
    for (const dx of [-1.6, 1.6]) put(sg, new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), post, st.x + dx, top + 0.95, PZ - 0.45);
    const roof = put(sg, new THREE.BoxGeometry(4, 0.06, 1.0), std(0xffffff, 0.7, { map: roofTex }), st.x, top + 1.92, PZ - 0.3);
    roof.rotation.x = -0.12;
    // a bench
    put(sg, new THREE.BoxGeometry(1.2, 0.06, 0.32), std(0x9a6c42, 0.8), st.x - 0.6, top + 0.42, PZ - 0.45);
    put(sg, new THREE.BoxGeometry(1.2, 0.3, 0.05), std(0x9a6c42, 0.8), st.x - 0.6, top + 0.62, PZ - 0.6);
    for (const dx of [-1.1, -0.1]) put(sg, new THREE.BoxGeometry(0.06, 0.4, 0.3), std(0x333333, 0.6), st.x + dx, top + 0.2, PZ - 0.45);
    // the name board
    const signTex = canvasTex(512, 128, (x) => {
      x.fillStyle = "#1f4f8a"; x.fillRect(0, 0, 512, 128);
      x.strokeStyle = "#ffffff"; x.lineWidth = 8; x.strokeRect(8, 8, 496, 112);
      x.fillStyle = "#ffffff"; x.font = `bold 58px ${UI_FONT}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(`${st.icon} ${st.name}`, 256, 68);
    });
    const sign = put(sg, new THREE.BoxGeometry(2.2, 0.55, 0.06), [std(0x1f4f8a), std(0x1f4f8a), std(0x1f4f8a), std(0x1f4f8a), std(0xffffff, 0.6, { map: signTex }), std(0xffffff, 0.6, { map: signTex })] as unknown as THREE.Material, st.x + 1.2, top + 1.45, PZ - 0.62);
    sign.castShadow = true;
    // the bell, on a post at the platform's east end
    const bellPos = new THREE.Vector3(st.x + 2.45, top, PZ - 0.35);
    put(sg, new THREE.CylinderGeometry(0.04, 0.05, 1.4, 8), post, bellPos.x, top + 0.7, bellPos.z);
    put(sg, new THREE.BoxGeometry(0.04, 0.04, 0.3), post, bellPos.x, top + 1.38, bellPos.z + 0.13);
    const bellPivot = new THREE.Group();
    bellPivot.position.set(bellPos.x, top + 1.36, bellPos.z + 0.27);
    sg.add(bellPivot);
    const bell = put(bellPivot, new THREE.CylinderGeometry(0.05, 0.12, 0.17, 14, 1, true), std(0xd4a017, 0.3, { metalness: 0.8, side: THREE.DoubleSide }), 0, -0.1, 0);
    bell.castShadow = true;
    bells.push({ pivot: bellPivot, t: 9 });
    // the train stops with its carriages along the platform
    const stopS = wrap(s0 + TRAIN_LEN / 2);
    return { name: st.name, icon: st.icon, stopS, platform: new THREE.Vector3(st.x, top, PZ), board: new THREE.Vector3(st.x - 0.9, top, PZ + 0.2), bell: bellPos };
  });

  // ── the engine and carriages ──
  const vehicles: { grp: THREE.Group; off: number; wheels: THREE.Object3D[]; rods?: THREE.Object3D[] }[] = [];
  const green = std(0x1f7a4a, 0.4, { metalness: 0.3 }), red = std(0xc0392b, 0.6), black = std(0x222222, 0.6, { metalness: 0.3 });
  const brass = std(0xd4a017, 0.3, { metalness: 0.85 });
  const wheel = (parent: THREE.Object3D, x: number, z: number, r: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, r, z);
    parent.add(wg);
    const rim = put(wg, new THREE.CylinderGeometry(r, r, 0.05, 18), black, 0, 0, 0);
    rim.rotation.z = Math.PI / 2;
    const hub = put(wg, new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.055, 12), red, Math.sign(x) * 0.004, 0, 0, false);
    hub.rotation.z = Math.PI / 2;
    const spoke = put(wg, new THREE.BoxGeometry(0.058, r * 1.5, 0.03), black, Math.sign(x) * 0.006, 0, 0, false);
    spoke.rotation.x = 0.3;
    return wg;
  };
  {
    // the engine
    const e = new THREE.Group();
    g.add(e);
    const wheels: THREE.Object3D[] = [], rods: THREE.Object3D[] = [];
    put(e, new THREE.BoxGeometry(0.6, 0.12, 1.66), red, 0, 0.27, 0);
    put(e, new THREE.BoxGeometry(0.8, 0.04, 1.6), black, 0, 0.35, -0.02);
    const boiler = put(e, new THREE.CylinderGeometry(0.26, 0.26, 1.0, 22), green, 0, 0.62, 0.28);
    boiler.rotation.x = Math.PI / 2;
    for (const bz of [-0.15, 0.28, 0.7]) { const b = put(e, new THREE.CylinderGeometry(0.266, 0.266, 0.04, 22), brass, 0, 0.62, bz, false); b.rotation.x = Math.PI / 2; }
    const smoke = put(e, new THREE.CylinderGeometry(0.275, 0.275, 0.18, 22), black, 0, 0.62, 0.86);
    smoke.rotation.x = Math.PI / 2;
    const door = put(e, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), std(0x3a3a3a, 0.5, { metalness: 0.4 }), 0, 0.62, 0.96, false);
    door.rotation.x = Math.PI / 2;
    put(e, new THREE.SphereGeometry(0.03, 8, 6), brass, 0, 0.62, 0.98, false);
    put(e, new THREE.CylinderGeometry(0.1, 0.075, 0.32, 14), black, 0, 1.03, 0.8);
    put(e, new THREE.CylinderGeometry(0.125, 0.1, 0.06, 14), black, 0, 1.21, 0.8);
    const dome = put(e, new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0.85, 0.3);
    dome.scale.y = 1.1;
    put(e, new THREE.CylinderGeometry(0.025, 0.03, 0.14, 8), brass, 0, 0.95, -0.02);
    // the cab
    put(e, new THREE.BoxGeometry(0.74, 0.62, 0.05), green, 0, 0.68, -0.2);
    for (const sx of [-1, 1]) {
      put(e, new THREE.BoxGeometry(0.04, 0.62, 0.55), green, sx * 0.35, 0.68, -0.47);
      put(e, new THREE.BoxGeometry(0.01, 0.2, 0.22), std(0x223344, 0.2, { metalness: 0.5 }), sx * 0.375, 0.82, -0.47, false);
      put(e, new THREE.BoxGeometry(0.01, 0.16, 0.14), std(0x223344, 0.2), sx * 0.14, 0.84, -0.17, false);
    }
    put(e, new THREE.BoxGeometry(0.86, 0.05, 0.68), red, 0, 1.01, -0.47);
    // buffers, cowcatcher and lamp
    put(e, new THREE.BoxGeometry(0.76, 0.12, 0.06), red, 0, 0.3, 0.86);
    for (const sx of [-0.24, 0.24]) put(e, new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8), black, sx, 0.3, 0.93).rotation.x = Math.PI / 2;
    const catcher = put(e, new THREE.BoxGeometry(0.6, 0.1, 0.18), black, 0, 0.13, 0.94);
    catcher.rotation.x = 0.5;
    put(e, new THREE.CylinderGeometry(0.06, 0.06, 0.07, 12), std(0xfff3c0, 0.3, { emissive: 0xffe9a0, emissiveIntensity: 0.6 }), 0, 0.5, 0.95).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      for (const wz of [0.55, 0.1, -0.35]) wheels.push(wheel(e, sx * 0.28, wz, WHEEL_R));
      const rod = put(e, new THREE.BoxGeometry(0.025, 0.035, 0.95), std(0xb0b6bc, 0.3, { metalness: 0.8 }), sx * 0.315, WHEEL_R, 0.1, false);
      rods.push(rod);
    }
    vehicles.push({ grp: e, off: OFFS[0], wheels, rods });
  }
  const canopyTex = canvasTex(128, 32, (x) => {
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#ffffff" : "#2b7bd6"; x.fillRect(i * 16, 0, 16, 32); }
  });
  for (const [k, body] of [[1, 0xffc93c], [2, 0xff7aa8]] as const) {
    const c = new THREE.Group();
    g.add(c);
    const wheels: THREE.Object3D[] = [];
    const bodyMat = std(body, 0.6), wood = std(0x9a6c42, 0.8);
    put(c, new THREE.BoxGeometry(0.6, 0.1, 1.5), black, 0, 0.24, 0);
    put(c, new THREE.BoxGeometry(0.86, 0.05, 1.6), wood, 0, 0.33, 0);
    for (const sx of [-1, 1]) put(c, new THREE.BoxGeometry(0.04, 0.28, 1.6), bodyMat, sx * 0.41, 0.49, 0);
    for (const sz of [-1, 1]) put(c, new THREE.BoxGeometry(0.86, 0.28, 0.04), bodyMat, 0, 0.49, sz * 0.78);
    for (const zz of SEAT_Z) {
      put(c, new THREE.BoxGeometry(0.72, 0.06, 0.3), wood, 0, SEAT_Y - 0.03, zz);
      put(c, new THREE.BoxGeometry(0.72, 0.32, 0.05), wood, 0, SEAT_Y + 0.17, zz - 0.17);
    }
    for (const sx of [-0.39, 0.39]) for (const sz of [-0.74, 0.74]) put(c, new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6), std(0xdddddd, 0.4, { metalness: 0.5 }), sx, 1.2, sz);
    put(c, new THREE.BoxGeometry(1.0, 0.05, 1.74), std(0xffffff, 0.7, { map: canopyTex }), 0, 1.82, 0);
    for (const sz of [-1, 1]) put(c, new THREE.BoxGeometry(0.14, 0.06, 0.08), black, 0, 0.28, sz * 0.84);
    for (const sx of [-1, 1]) for (const wz of [0.5, -0.5]) wheels.push(wheel(c, sx * 0.28, wz, 0.12));
    vehicles.push({ grp: c, off: OFFS[k], wheels });
  }

  // ── steam ──
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const puffs: { m: THREE.Mesh; life: number; max: number; vy: number; grow: number }[] = [];
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(puffGeo, new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 1, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    g.add(m);
    puffs.push({ m, life: 0, max: 1, vy: 0, grow: 1 });
  }
  let nextPuff = 0;
  const puff = (at: THREE.Vector3, big: number) => {
    const p = puffs[nextPuff];
    nextPuff = (nextPuff + 1) % puffs.length;
    p.m.position.copy(at);
    p.m.position.x += (Math.random() - 0.5) * 0.05;
    p.m.scale.setScalar(0.08 * big);
    p.m.visible = true;
    p.max = p.life = 1.1 + big * 0.5;
    p.vy = 0.7 + Math.random() * 0.3;
    p.grow = 0.35 * big;
  };

  // ── the timetable: Seaside Halt → wait → Sunset Island → wait → round again ──
  const dAB = wrap(stations[1].stopS - stations[0].stopS), dBA = L - dAB;
  const runTime = (d: number) => (d >= VMAX * VMAX / ACC ? d / VMAX + VMAX / ACC : 2 * Math.sqrt(d / ACC));
  const covered = (d: number, t: number) => {
    const tt = runTime(d);
    if (t <= 0) return 0;
    if (t >= tt) return d;
    const vtop = Math.min(VMAX, Math.sqrt(d * ACC));
    const ta = vtop / ACC, da = 0.5 * ACC * ta * ta;
    if (t < ta) return 0.5 * ACC * t * t;
    if (t < tt - ta) return da + vtop * (t - ta);
    const r = tt - t;
    return d - 0.5 * ACC * r * r;
  };
  const tAB = runTime(dAB), tBA = runTime(dBA);
  // [start, end) of each part of the cycle
  const standing: [number, number][] = [[0, WAIT], [WAIT + tAB, WAIT * 2 + tAB]];
  const cycle = WAIT * 2 + tAB + tBA;
  const train: Train = {
    stations,
    engine: new THREE.Vector3(),
    seats: 4,
    shift: 0,
    cycle,
    standing,
    phase: () => ((Date.now() / 1000 + train.shift) % cycle + cycle) % cycle,
    stoppedAt: () => {
      const t = train.phase();
      return t < standing[0][1] ? 0 : t >= standing[1][0] && t < standing[1][1] ? 1 : -1;
    },
    dueIn: (i) => {
      const t = train.phase();
      const [a, b] = standing[i];
      return t >= a && t < b ? 0 : ((a - t) % cycle + cycle) % cycle;
    },
    leavesIn: () => {
      const t = train.phase(), at = train.stoppedAt();
      return at < 0 ? 0 : standing[at][1] - t;
    },
    seat: (i, out) => {
      const v = vehicles[1 + (i >> 1)];
      out.set(0, SEAT_Y - 0.45, SEAT_Z[i & 1] - 0.02);
      v.grp.localToWorld(out);
      return v.grp.rotation.y;
    },
    toot: () => { tootT = 0.9; },
    ringBell: (i) => { bells[i].t = 0; },
    pushOut: (p) => {
      let moved = false;
      for (const v of vehicles) {
        const lp = v.grp.worldToLocal(TMP.copy(p));
        const hl = (v === vehicles[0] ? ENGINE_LEN : CAR_LEN) / 2 + 0.25;
        if (Math.abs(lp.z) > hl || Math.abs(lp.x) > 0.75 || lp.y > 2.2 || lp.y < -0.6) continue;
        lp.x = lp.x < 0 ? -0.76 : 0.76;
        v.grp.localToWorld(lp);
        p.x = lp.x; p.z = lp.z;
        moved = true;
      }
      return moved;
    },
    update: (dt) => {
      const ev: TrainEvents = { whistle: false, chuff: false, arrived: -1, departed: -1 };
      const t = train.phase();
      // where the engine's front is
      let s: number;
      if (t < standing[0][1]) s = stations[0].stopS;
      else if (t < standing[1][0]) s = stations[0].stopS + covered(dAB, t - standing[0][1]);
      else if (t < standing[1][1]) s = stations[1].stopS;
      else s = stations[1].stopS + covered(dBA, t - standing[1][1]);
      s = wrap(s);
      const at = train.stoppedAt();
      if (lastStop !== -2 && at !== lastStop) {
        if (at >= 0) ev.arrived = at;
        else if (lastStop >= 0) { ev.departed = lastStop; ev.whistle = true; tootT = 1.0; }
      }
      // a toot as it comes into each station
      for (const [a] of standing) {
        const before = ((a - 2.6 - lastT) % cycle + cycle) % cycle, now = ((a - 2.6 - t) % cycle + cycle) % cycle;
        if (lastStop !== -2 && now > before && before < 1) { ev.whistle = true; tootT = 0.9; }
      }
      lastStop = at;
      lastT = t;
      // how far it moved (the wheels and the chuffing)
      let moved = s - lastS;
      if (moved < -L / 2) moved += L;
      if (moved > L / 2 || moved < 0) moved = 0;
      lastS = s;
      // place each vehicle by its two bogies
      for (const v of vehicles) {
        const sc = s - v.off, half = (v === vehicles[0] ? ENGINE_LEN : CAR_LEN) * 0.32;
        pointAt(sc + half, FRONT);
        pointAt(sc - half, BACK);
        v.grp.position.lerpVectors(FRONT, BACK, 0.5);
        v.grp.rotation.set(-Math.atan2(FRONT.y - BACK.y, Math.hypot(FRONT.x - BACK.x, FRONT.z - BACK.z)), Math.atan2(FRONT.x - BACK.x, FRONT.z - BACK.z), 0, "YXZ");
        const r = v === vehicles[0] ? WHEEL_R : 0.12;
        for (const wh of v.wheels) wh.rotation.x += moved / r;
        if (v.rods) {
          const a = v.wheels[0].rotation.x;
          for (const rod of v.rods) { rod.position.y = WHEEL_R + Math.sin(a) * 0.07; rod.position.z = 0.1 + Math.cos(a) * 0.07; }
        }
      }
      const e = vehicles[0].grp;
      train.engine.set(0, 1.25, 0.8);
      e.localToWorld(train.engine);
      // steam: a puff every half turn of the big wheels, a lazy one while standing
      travelled += moved;
      if (travelled > 0.55) {
        travelled = 0;
        puff(train.engine, 1);
        ev.chuff = true;
      }
      idleT -= dt;
      if (moved === 0 && idleT <= 0) { idleT = 1.4; puff(train.engine, 0.6); }
      if (tootT > 0) {
        tootT -= dt;
        // the whistle's own little white jet
        if (Math.random() < 0.6) { TMP.set(0, 1.05, -0.02); e.localToWorld(TMP); puff(TMP, 0.5); }
      }
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { p.m.visible = false; continue; }
        const k = 1 - p.life / p.max;
        p.m.position.y += p.vy * dt * (1 - k * 0.6);
        p.m.scale.setScalar(p.m.scale.x + p.grow * dt);
        (p.m.material as THREE.MeshStandardMaterial).opacity = 0.75 * Math.min(1, k * 6) * (1 - k);
      }
      for (const b of bells) {
        b.t += dt;
        b.pivot.rotation.x = b.t < 1.6 ? Math.sin(b.t * 14) * 0.55 * (1 - b.t / 1.6) : 0;
      }
      return ev;
    },
  };
  const TMP = new THREE.Vector3(), FRONT = new THREE.Vector3(), BACK = new THREE.Vector3();
  let lastS = 0, lastT = 0, lastStop = -2, travelled = 0, idleT = 0, tootT = 0;
  train.update(0);
  lastS = 0;
  return train;
}

/** Sample points along the track, so trees and grass can be kept off it. */
export function trainClearance(): [number, number][] {
  const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  return curve.getSpacedPoints(Math.ceil(curve.getLength() / 1.2)).map((p) => [p.x, p.z]);
}
