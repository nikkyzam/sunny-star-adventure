/**
 * shorefun.ts — two more things to do down the east beach:
 *  - a rock pool: a ring of real-looking, lumpy rocks (green with weed low down) round a shallow,
 *    shimmering pool. Little crabs scuttle sideways on the sand round it, and dash off and dig in when
 *    a kid runs at them. Three flat rocks in the pool can be lifted to peek at what lives under them:
 *    a crab, a starfish and a sea snail.
 *  - a campfire: a stone ring, crackling logs, flickering flames that light up the sand, sparks and
 *    smoke, log benches, and a tin of marshmallows. Toast one on a stick: white, then golden (eat it
 *    now!), then brown, and if you wait too long it catches fire.
 */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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

function sign(g: THREE.Object3D, x: number, z: number, turn: number, top: string, bottom: string, ink: string): void {
  const post = put(g, new THREE.CylinderGeometry(0.04, 0.05, 1.1, 8), std(0x8a5a32), x, 0.55, z);
  post.rotation.y = turn;
  const b = signBoard(top, bottom, ink);
  b.position.set(x, 1.05, z);
  b.rotation.y = turn;
  b.castShadow = true;
  g.add(b);
}

/* ---------------------------------------------------------------- rocks */

/** A little hash noise from a position, so the same corner always moves the same way. */
function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * A lumpy, real-looking rock: a round shape pushed in and out by noise, squashed flat, colored
 * with a little speckle and (if `weed`) green weed on its lower half.
 */
export function rockGeometry(seed: number, weed: boolean, base = 0x8f8a80): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, 3);
  ico.deleteAttribute("normal");
  ico.deleteAttribute("uv");
  const geo = mergeVertices(ico); // shared corners, so the light runs smoothly over it
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(base), green = new THREE.Color(0x4f6b2c), dark = new THREE.Color(0x4a4640), tmp = new THREE.Color();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = hash3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7);
    const n2 = hash3(v.x * 4.1, v.y * 4.1 + seed, v.z * 4.1);
    const r = 0.82 + n1 * 0.3 + n2 * 0.08;
    v.multiplyScalar(r);
    v.y = v.y * 0.62;
    if (v.y < -0.3) v.y = -0.3 - (v.y + 0.3) * 0.2; // a flat bottom to sit on
    pos.setXYZ(i, v.x, v.y, v.z);
    tmp.copy(c0).lerp(dark, n2 * 0.45);
    tmp.multiplyScalar(0.9 + n1 * 0.2);
    if (weed && v.y < 0.05) tmp.lerp(green, Math.min(0.85, (0.05 - v.y) * 2.6 * (0.6 + n2 * 0.6)));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

const ROCK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
const WET_ROCK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });

/* ---------------------------------------------------------------- crabs and friends */

export interface Crab {
  group: THREE.Group;
  legs: THREE.Object3D[];
  claws: THREE.Object3D[];
  /** Move the legs (scuttling) and the claws (snapping) along. */
  animate(t: number, speed: number, snap: number): void;
}

/** A little shore crab, about 20 cm across: a shell, eyes on stalks, four legs a side and two claws. */
export function makeCrab(color = 0xd2552a): Crab {
  const group = new THREE.Group();
  const shell = std(color, 0.45);
  const under = std(0xf0b48a, 0.6);
  const body = put(group, new THREE.SphereGeometry(0.1, 14, 8), shell, 0, 0.06, 0);
  body.scale.set(1, 0.42, 0.78);
  const belly = put(group, new THREE.SphereGeometry(0.095, 12, 6), under, 0, 0.05, 0);
  belly.scale.set(1, 0.25, 0.74);
  // eyes on stalks
  const eyeM = std(0x111111, 0.2), stalkM = std(color, 0.5);
  for (const s of [-1, 1]) {
    put(group, new THREE.CylinderGeometry(0.006, 0.008, 0.05, 6), stalkM, s * 0.03, 0.1, 0.06, false);
    put(group, new THREE.SphereGeometry(0.013, 8, 6), eyeM, s * 0.03, 0.127, 0.06, false);
  }
  const legs: THREE.Object3D[] = [];
  const legGeo = new THREE.CylinderGeometry(0.006, 0.009, 0.11, 5);
  legGeo.translate(0, -0.055, 0);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.085, 0.06, -0.04 + k * 0.03);
      pivot.rotation.z = s * 1.05;
      pivot.rotation.y = s * (k - 1.5) * 0.25;
      put(pivot, legGeo, shell, 0, 0, 0, false);
      group.add(pivot);
      legs.push(pivot);
    }
  }
  const claws: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.07, 0.06, 0.07);
    arm.rotation.y = s * 0.5;
    const fore = put(arm, new THREE.CylinderGeometry(0.008, 0.01, 0.06, 6), shell, 0, 0, 0.03, false);
    fore.rotation.x = Math.PI / 2;
    const pincer = put(arm, new THREE.SphereGeometry(0.03, 10, 6), shell, 0, 0.005, 0.075, true);
    pincer.scale.set(0.7, 0.55, 1.15);
    const tip = new THREE.Group();
    tip.position.set(0, 0.005, 0.09);
    const finger = put(tip, new THREE.ConeGeometry(0.008, 0.035, 5), shell, 0, 0, 0.015, false);
    finger.rotation.x = Math.PI / 2;
    arm.add(tip);
    group.add(arm);
    claws.push(tip);
  }
  return {
    group, legs, claws,
    animate(t: number, speed: number, snap: number) {
      legs.forEach((l, i) => {
        const s = i < 4 ? -1 : 1;
        l.rotation.z = s * (1.05 + Math.sin(t * 24 + i * 1.7) * 0.35 * speed);
        l.rotation.x = Math.cos(t * 24 + i * 1.7) * 0.25 * speed;
      });
      claws.forEach((c) => { c.rotation.y = Math.abs(Math.sin(t * 9)) * 0.6 * snap; });
    },
  };
}

function makeStarfish(): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.045 : 0.13;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 3 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, std(0xf07a3c, 0.75));
  m.castShadow = true;
  return m;
}

function makeSnail(): THREE.Group {
  const g = new THREE.Group();
  const shellM = std(0xe8d3b0, 0.4), stripe = std(0x8a5a3a, 0.5);
  // a coiled shell: smaller and smaller rings, round and up
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    const r = 0.055 * (1 - t * 0.8);
    const a = t * Math.PI * 3.4;
    const m = put(g, new THREE.SphereGeometry(r, 10, 8), i % 3 === 2 ? stripe : shellM, Math.cos(a) * 0.035 * (1 - t), 0.045 + t * 0.06, Math.sin(a) * 0.035 * (1 - t));
    m.scale.y = 0.85;
  }
  const foot = put(g, new THREE.CapsuleGeometry(0.022, 0.08, 4, 8), std(0x9a8f86, 0.7), 0, 0.02, 0.03);
  foot.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const horn = put(g, new THREE.CylinderGeometry(0.004, 0.005, 0.045, 5), std(0x9a8f86, 0.7), s * 0.012, 0.045, 0.08, false);
    horn.rotation.x = 0.5;
  }
  return g;
}

/* ---------------------------------------------------------------- the rock pool */

export type PoolFind = "crab" | "starfish" | "snail";

export interface RockPool {
  centre: THREE.Vector3;
  r: number;
  /** The three flat rocks that can be lifted (world positions). */
  peeks: THREE.Vector3[];
  /** What's under each one. */
  under: PoolFind[];
  /** Which have been looked under (this visit). */
  found: Set<PoolFind>;
  /** The lift-able rock in reach of (x, z), or -1. */
  peekAt(x: number, z: number): number;
  /** Lift rock i for a few seconds: says what was under it. */
  lift(i: number): PoolFind;
  /** The rock is up right now. */
  isUp(i: number): boolean;
  /** Crabs scuttling on the sand round the pool: where they are, and if they're dug in. */
  readonly crabs: { x: number; z: number; hidden: boolean }[];
  /** Move the crabs, the lifted rocks, the water along; `kid` is where the kid is (to run from). */
  update(dt: number, kid: THREE.Vector3 | null): ("dash" | "dig")[];
}

/** The pool's water: a little ripply sheen over a sandy, stony bottom with light dancing on it. */
function causticTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#000"; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = "rgba(255,255,255,0.75)";
  x.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const cx = (i * 47) % 128, cy = (i * 83) % 128, r = 8 + (i % 5) * 4;
    x.beginPath();
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const rr = r * (0.75 + 0.35 * Math.sin(a * 3 + i));
      if (k === 0) x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.5, 2.5);
  return t;
}

export function buildRockPool(w: CastleWorld, x: number, z: number, y: number): RockPool {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const R = 1.9;
  // a wet, darker sandy bottom with pebbles, and light dancing on it
  const bottom = put(g, new THREE.CircleGeometry(R - 0.05, 40), std(0x9c8a62, 0.95), 0, 0.015, 0, false);
  bottom.rotation.x = -Math.PI / 2;
  const caustic = causticTexture();
  const lightM = new THREE.MeshBasicMaterial({ map: caustic, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  const light = put(g, new THREE.CircleGeometry(R - 0.1, 40), lightM, 0, 0.03, 0, false);
  light.rotation.x = -Math.PI / 2;
  const pebbleGeo = new THREE.SphereGeometry(0.05, 8, 5);
  const pebbleMats = [0x7f8790, 0xa49a88, 0x6c6258, 0xc4b9a4].map((c) => std(c, 0.35));
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39, r = 0.3 + ((i * 37) % 13) / 13 * (R - 0.55);
    const p = put(g, pebbleGeo, pebbleMats[i % 4], Math.cos(a) * r, 0.025, Math.sin(a) * r, false);
    p.scale.set(1 + (i % 3) * 0.4, 0.45, 0.8 + (i % 2) * 0.4);
    p.rotation.y = a;
  }
  // seaweed, swaying
  const weeds: THREE.Mesh[] = [];
  const weedGeo = new THREE.ConeGeometry(0.03, 0.4, 4, 3);
  weedGeo.translate(0, 0.2, 0);
  const weedM = std(0x3f7a33, 0.6);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.4, r = R - 0.35 - (i % 3) * 0.15;
    const m = put(g, weedGeo, weedM, Math.cos(a) * r, 0.02, Math.sin(a) * r, false);
    m.scale.set(1, 0.6 + (i % 4) * 0.25, 1);
    weeds.push(m);
  }
  // the water: a clear, shiny sheet just above the bottom
  const waterM = new THREE.MeshStandardMaterial({ color: 0x5fb9c4, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.45, depthWrite: false });
  const water = put(g, new THREE.CircleGeometry(R - 0.02, 48), waterM, 0, 0.17, 0, false);
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 4;
  // the ring of rocks, wet and weedy where the water touches them
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + (i % 2) * 0.08;
    const s = 0.28 + ((i * 7) % 5) * 0.06;
    const m = put(g, rockGeometry(i * 3.1, true), i % 3 ? WET_ROCK_MAT : ROCK_MAT, Math.cos(a) * (R + 0.05), s * 0.32, Math.sin(a) * (R + 0.05));
    m.scale.set(s * 1.3, s, s);
    m.rotation.y = -a + (i % 4) * 0.3;
  }
  // two big boulders behind, where the bigger children sit
  for (const [a, s] of [[2.5, 0.5], [2.95, 0.38]] as const) {
    const m = put(g, rockGeometry(a * 9, true, 0x857f76), ROCK_MAT, Math.cos(a) * (R + 0.7), s * 0.35, Math.sin(a) * (R + 0.7));
    m.scale.set(s * 1.4, s, s * 1.1);
    w.solids.push({ minX: x + Math.cos(a) * (R + 0.7) - s, maxX: x + Math.cos(a) * (R + 0.7) + s, minZ: z + Math.sin(a) * (R + 0.7) - s * 0.8, maxZ: z + Math.sin(a) * (R + 0.7) + s * 0.8, topY: y + s * 0.62 });
  }
  sign(g, Math.cos(0.4) * (R + 0.9), Math.sin(0.4) * (R + 0.9), -Math.PI / 2 + 0.4 - Math.PI, "ROCK POOL", "peek under a rock!", "#2f6f8a");

  // the three flat rocks to lift, and what's under them (a different order every visit)
  const finds: PoolFind[] = ["crab", "starfish", "snail"];
  for (let i = finds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [finds[i], finds[j]] = [finds[j], finds[i]]; }
  const peekRocks: { pivot: THREE.Group; up: number; t: number; at: THREE.Vector3; critter: THREE.Object3D; crab: Crab | null }[] = [];
  const peeks: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = 0.9 + i * 2.1, r = 1.0;
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    // the creature, waiting underneath
    let critter: THREE.Object3D, crab: Crab | null = null;
    if (finds[i] === "crab") { crab = makeCrab(0xc8502a); critter = crab.group; }
    else if (finds[i] === "starfish") critter = makeStarfish();
    else critter = makeSnail();
    critter.position.set(px, 0.03, pz);
    critter.rotation.y = a + Math.PI;
    critter.visible = false;
    g.add(critter);
    // the rock: it tips up on its far edge
    const pivot = new THREE.Group();
    pivot.position.set(px + Math.cos(a) * 0.24, 0.02, pz + Math.sin(a) * 0.24);
    pivot.rotation.y = -a;
    const rock = put(pivot, rockGeometry(i * 11 + 5, true, 0x7c776e), WET_ROCK_MAT, -0.24, 0.07, 0);
    rock.scale.set(0.3, 0.2, 0.26);
    g.add(pivot);
    peekRocks.push({ pivot, up: 0, t: 0, at: new THREE.Vector3(x + px, y, z + pz), critter, crab });
    peeks.push(new THREE.Vector3(x + px, y, z + pz));
  }

  // crabs on the sand round the pool
  type Roamer = { crab: Crab; x: number; z: number; dir: number; go: number; wait: number; dig: number; hidden: boolean; flee: number };
  const roamers: Roamer[] = [];
  for (let i = 0; i < 3; i++) {
    const c = makeCrab(i === 1 ? 0xb5482b : 0xd8632f);
    const a = i * 2.2 + 0.3;
    const rr = R + 1.2 + i * 0.4;
    const ro: Roamer = { crab: c, x: Math.cos(a) * rr, z: Math.sin(a) * rr, dir: Math.random() * 6.28, go: 0, wait: 1 + i, dig: 0, hidden: false, flee: 0 };
    c.group.scale.setScalar(0.9 + i * 0.15);
    g.add(c.group);
    roamers.push(ro);
  }

  let time = 0;
  const found = new Set<PoolFind>();
  return {
    centre: new THREE.Vector3(x, y, z),
    r: R,
    peeks,
    under: finds,
    found,
    get crabs() { return roamers.map((r) => ({ x: x + r.x, z: z + r.z, hidden: r.hidden })); },
    peekAt(px: number, pz: number) {
      let best = -1, bd = 1.35;
      peekRocks.forEach((p, i) => {
        if (p.t > 0) return;
        const d = Math.hypot(px - p.at.x, pz - p.at.z);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    },
    lift(i: number) {
      const p = peekRocks[i];
      p.t = 4.5;
      p.critter.visible = true;
      found.add(finds[i]);
      return finds[i];
    },
    isUp(i: number) { return peekRocks[i].t > 0; },
    update(dt: number, kid: THREE.Vector3 | null) {
      time += dt;
      const events: ("dash" | "dig")[] = [];
      caustic.offset.set(Math.sin(time * 0.3) * 0.2, time * 0.05);
      lightM.opacity = 0.18 + Math.sin(time * 1.7) * 0.05;
      water.position.y = 0.17 + Math.sin(time * 1.3) * 0.006;
      weeds.forEach((m, i) => { m.rotation.z = Math.sin(time * 1.4 + i) * 0.22; m.rotation.x = Math.cos(time * 1.1 + i * 2) * 0.15; });
      // the lifted rocks
      for (const p of peekRocks) {
        if (p.t > 0) {
          p.t -= dt;
          p.up = Math.min(1, p.up + dt * 3);
          if (p.t <= 0) p.t = 0;
        } else p.up = Math.max(0, p.up - dt * 2.5);
        p.pivot.rotation.z = -p.up * 1.25;
        if (p.up === 0 && p.t === 0) p.critter.visible = false;
        if (p.crab) p.crab.animate(time, 0.15, p.up);
        else if (p.critter.visible && !(p.critter instanceof THREE.Mesh)) p.critter.rotation.y += dt * 0.15; // the snail, turning slowly
      }
      // the crabs on the sand
      const kx = kid ? kid.x - x : 99, kz = kid ? kid.z - z : 99;
      for (const r of roamers) {
        const dk = Math.hypot(kx - r.x, kz - r.z);
        if (r.hidden) {
          r.dig -= dt;
          // dug in: just the eyes peep out; up again when the kid's gone a bit
          if (r.dig <= 0 && dk > 2.6) { r.hidden = false; r.wait = 1.5; }
          r.crab.group.position.y = Math.max(-0.1, r.crab.group.position.y - dt * 0.4);
          r.crab.animate(time, 0, 0);
          continue;
        }
        r.crab.group.position.y = Math.min(0, r.crab.group.position.y + dt * 0.3);
        let speed = 0;
        if (dk < 1.8 && r.flee <= 0) {
          // a kid's coming: dash away, sideways like crabs do, then dig in
          r.flee = 1.1;
          const away = Math.atan2(r.x - kx, r.z - kz);
          r.dir = away - Math.PI / 2; // the crab faces across its way, so it goes sideways
          events.push("dash");
        }
        if (r.flee > 0) {
          r.flee -= dt;
          speed = 2.2;
          if (r.flee <= 0) { r.hidden = true; r.dig = 3 + Math.random() * 2; events.push("dig"); }
        } else if (r.wait > 0) {
          r.wait -= dt;
          if (r.wait <= 0) { r.go = 0.8 + Math.random() * 1.4; r.dir += (Math.random() - 0.5) * 2.4; }
        } else {
          r.go -= dt;
          speed = 0.55;
          if (r.go <= 0) r.wait = 0.8 + Math.random() * 2.5;
        }
        // sideways: along the crab's own x axis
        const sx = Math.cos(r.dir), sz = -Math.sin(r.dir);
        r.x += sx * speed * dt;
        r.z += sz * speed * dt;
        // keep to the sand round the pool (not in it, not too far)
        const d = Math.hypot(r.x, r.z);
        if (d < R + 0.5) { r.x *= (R + 0.5) / d; r.z *= (R + 0.5) / d; r.dir += Math.PI; }
        if (d > R + 4) { r.x *= (R + 4) / d; r.z *= (R + 4) / d; r.dir += Math.PI; }
        r.crab.group.position.x = r.x;
        r.crab.group.position.z = r.z;
        r.crab.group.rotation.y = r.dir;
        r.crab.animate(time, speed > 0 ? 1 : 0.05, speed > 1 ? 1 : 0.25);
      }
      return events;
    },
  };
}

/* ---------------------------------------------------------------- the campfire */

export interface Campfire {
  centre: THREE.Vector3;
  /** The marshmallow tin. */
  tin: THREE.Vector3;
  /** Within toasting reach of the fire (and not in it). */
  near(x: number, z: number): boolean;
  /** Flicker the flames and the light, puff smoke and sparks. Says if a log popped. */
  update(dt: number): boolean;
}

function flameTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 128;
  const x = c.getContext("2d")!;
  const gr = x.createRadialGradient(32, 100, 4, 32, 80, 60);
  gr.addColorStop(0, "rgba(255,250,210,1)");
  gr.addColorStop(0.25, "rgba(255,205,80,0.95)");
  gr.addColorStop(0.55, "rgba(255,110,30,0.7)");
  gr.addColorStop(1, "rgba(200,40,10,0)");
  x.fillStyle = gr;
  // a teardrop of flame
  x.beginPath();
  x.moveTo(32, 2);
  x.bezierCurveTo(50, 40, 62, 80, 52, 110);
  x.bezierCurveTo(44, 128, 20, 128, 12, 110);
  x.bezierCurveTo(2, 80, 14, 40, 32, 2);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function smokeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, "rgba(200,200,200,0.8)");
  gr.addColorStop(1, "rgba(200,200,200,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildCampfire(w: CastleWorld, x: number, z: number, y: number): Campfire {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  // a dark, ashy patch of sand under it
  const ashC = document.createElement("canvas");
  ashC.width = ashC.height = 64;
  const ax = ashC.getContext("2d")!;
  const ag = ax.createRadialGradient(32, 32, 4, 32, 32, 32);
  ag.addColorStop(0, "rgba(30,24,20,0.95)"); ag.addColorStop(0.6, "rgba(60,50,40,0.6)"); ag.addColorStop(1, "rgba(60,50,40,0)");
  ax.fillStyle = ag; ax.fillRect(0, 0, 64, 64);
  const ash = put(g, new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(ashC), transparent: true, depthWrite: false, roughness: 1 }), 0, 0.02, 0, false);
  ash.rotation.x = -Math.PI / 2;
  // the stone ring
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const s = 0.15 + (i % 3) * 0.03;
    const m = put(g, rockGeometry(i * 5.7 + 2, false, 0x8a847b), ROCK_MAT, Math.cos(a) * 0.62, s * 0.4, Math.sin(a) * 0.62);
    m.scale.set(s * 1.2, s, s);
    m.rotation.y = -a;
  }
  // logs leaning together, charred at the ends
  const bark = std(0x5a3c22, 0.95), char = std(0x1c1612, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const log = new THREE.Group();
    log.position.set(Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32);
    log.rotation.y = -a;
    log.rotation.z = 0.85; // leaning in
    put(log, new THREE.CylinderGeometry(0.055, 0.065, 0.62, 8), bark, 0, 0, 0);
    put(log, new THREE.CylinderGeometry(0.056, 0.056, 0.14, 8), char, 0, 0.26, 0, false);
    g.add(log);
  }
  // glowing coals in the middle
  const coalM = new THREE.MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff4a10, emissiveIntensity: 1.2, roughness: 0.9 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.3, r = (i % 3) * 0.09;
    const c = put(g, rockGeometry(i * 2.7, false, 0x222222), coalM, Math.cos(a) * r, 0.05, Math.sin(a) * r, false);
    c.scale.setScalar(0.06 + (i % 2) * 0.03);
  }
  // flames: crossed cards of a soft teardrop of fire, flickering
  const ftex = flameTexture();
  const flames: { m: THREE.Mesh; ph: number; s: number }[] = [];
  const flameGeo = new THREE.PlaneGeometry(0.5, 0.95);
  flameGeo.translate(0, 0.45, 0);
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: i < 3 ? 0xffffff : 0xffb070 });
    const m = put(g, flameGeo, mat, ((i * 37) % 7 - 3) * 0.04, 0.05, ((i * 53) % 5 - 2) * 0.04, false);
    m.rotation.y = (i / 7) * Math.PI;
    const s = i < 3 ? 1 : 0.65;
    m.scale.setScalar(s);
    flames.push({ m, ph: i * 1.9, s });
  }
  // the fire's warm, wavering light
  const glow = new THREE.PointLight(0xff8a3c, 2.2, 9, 1.6);
  glow.position.set(0, 0.7, 0);
  g.add(glow);
  // smoke and sparks
  const smokeM = new THREE.SpriteMaterial({ map: smokeTexture(), transparent: true, depthWrite: false, color: 0x9a9a9a });
  const smoke: { s: THREE.Sprite; t: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Sprite(smokeM.clone());
    g.add(s);
    smoke.push({ s, t: i / 8 * 4 });
  }
  const sparkGeo = new THREE.BufferGeometry();
  const SPARKS = 24;
  const sp = new Float32Array(SPARKS * 3), sv: { t: number; vx: number; vz: number; life: number }[] = [];
  for (let i = 0; i < SPARKS; i++) sv.push({ t: Math.random() * 1.5, vx: 0, vz: 0, life: 1 + Math.random() });
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffb347, size: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  g.add(sparks);

  // log benches round it (three sides; the south side's open to walk up)
  const benchM = std(0x6b4a2b, 0.9), ringM = std(0xc9a271, 0.8);
  for (const [bx, bz, along] of [[0, -2.3, "x"], [2.3, 0, "z"], [-2.3, 0, "z"]] as const) {
    const b = put(g, new THREE.CylinderGeometry(0.22, 0.22, 1.8, 12), benchM, bx, 0.22, bz);
    if (along === "x") b.rotation.z = Math.PI / 2; else b.rotation.x = Math.PI / 2;
    for (const e of [-0.9, 0.9]) {
      const ring = put(g, new THREE.CircleGeometry(0.21, 16), ringM, along === "x" ? bx + e * 1.001 : bx, 0.22, along === "z" ? bz + e * 1.001 : bz, false);
      ring.rotation.y = along === "x" ? (e > 0 ? Math.PI / 2 : -Math.PI / 2) : (e > 0 ? 0 : Math.PI);
    }
    const hw = along === "x" ? 0.9 : 0.22, hd = along === "x" ? 0.22 : 0.9;
    w.solids.push({ minX: x + bx - hw, maxX: x + bx + hw, minZ: z + bz - hd, maxZ: z + bz + hd, topY: y + 0.44 });
  }
  // the marshmallow tin and a bucket of toasting sticks, by the south-east
  const tinC = document.createElement("canvas");
  tinC.width = 256; tinC.height = 64;
  const tx = tinC.getContext("2d")!;
  tx.fillStyle = "#f7b6c8"; tx.fillRect(0, 0, 256, 64);
  tx.fillStyle = "#fff"; for (let i = 0; i < 8; i++) { tx.beginPath(); tx.arc(16 + i * 32, 48, 9, 0, 7); tx.fill(); }
  tx.fillStyle = "#8a2a50"; tx.font = `bold 26px ${UI_FONT}`; tx.textAlign = "center"; tx.fillText("MARSHMALLOWS", 128, 28);
  const tinTex = new THREE.CanvasTexture(tinC);
  tinTex.colorSpace = THREE.SRGBColorSpace;
  const tinX = 1.35, tinZ = 1.35;
  put(g, new THREE.CylinderGeometry(0.16, 0.16, 0.24, 20, 1, true), new THREE.MeshStandardMaterial({ map: tinTex, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }), tinX, 0.12, tinZ);
  put(g, new THREE.CylinderGeometry(0.165, 0.165, 0.02, 20), std(0xd0d4da, 0.25, { metalness: 0.7 }), tinX, 0.25, tinZ);
  const mallowM = std(0xfffaf0, 0.9);
  for (let i = 0; i < 4; i++) put(g, new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10), mallowM, tinX + Math.cos(i * 1.6) * 0.06, 0.29, tinZ + Math.sin(i * 1.6) * 0.06, false);
  put(g, new THREE.CylinderGeometry(0.12, 0.1, 0.25, 12), std(0x7d8a96, 0.5, { metalness: 0.5 }), tinX + 0.45, 0.125, tinZ - 0.1);
  for (let i = 0; i < 5; i++) {
    const st = put(g, new THREE.CylinderGeometry(0.008, 0.01, 0.9, 5), std(0xa07850), tinX + 0.45 + Math.cos(i * 1.3) * 0.04, 0.5, tinZ - 0.1 + Math.sin(i * 1.3) * 0.04, false);
    st.rotation.set(Math.sin(i) * 0.15, 0, Math.cos(i * 2) * 0.15);
  }
  sign(g, 1.9, 0.9, Math.PI / 4 - Math.PI / 2 - 0.4, "CAMPFIRE", "toast a marshmallow!", "#c0461b");

  let time = 0, pop = 2;
  return {
    centre: new THREE.Vector3(x, y, z),
    tin: new THREE.Vector3(x + tinX, y + 0.3, z + tinZ),
    near(px: number, pz: number) {
      const d = Math.hypot(px - x, pz - z);
      return d > 0.75 && d < 2.2;
    },
    update(dt: number) {
      time += dt;
      for (const f of flames) {
        const k = 0.75 + Math.sin(time * 9 + f.ph) * 0.12 + Math.sin(time * 23 + f.ph * 2) * 0.08 + Math.sin(time * 3.1 + f.ph) * 0.1;
        f.m.scale.set(f.s * (0.9 + Math.sin(time * 13 + f.ph) * 0.1), f.s * k, f.s);
        f.m.rotation.z = Math.sin(time * 5 + f.ph) * 0.08;
      }
      glow.intensity = 2 + Math.sin(time * 11) * 0.3 + Math.sin(time * 27) * 0.2 + Math.sin(time * 3.7) * 0.25;
      glow.position.x = Math.sin(time * 7) * 0.05;
      coalM.emissiveIntensity = 1.1 + Math.sin(time * 2.3) * 0.3;
      for (const s of smoke) {
        s.t += dt;
        if (s.t > 4) s.t -= 4;
        const u = s.t / 4;
        s.s.position.set(Math.sin(s.t * 1.3 + u * 4) * 0.15 + u * 0.4, 0.9 + u * 2.6, Math.cos(s.t) * 0.1);
        s.s.scale.setScalar(0.3 + u * 1.2);
        (s.s.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.35;
      }
      for (let i = 0; i < SPARKS; i++) {
        const v = sv[i];
        v.t += dt;
        if (v.t > v.life) { v.t = 0; v.life = 0.8 + Math.random() * 1.2; v.vx = (Math.random() - 0.5) * 0.5; v.vz = (Math.random() - 0.5) * 0.5; }
        sp[i * 3] = v.vx * v.t + Math.sin(v.t * 6 + i) * 0.05;
        sp[i * 3 + 1] = 0.3 + v.t * 1.3;
        sp[i * 3 + 2] = v.vz * v.t;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      pop -= dt;
      if (pop <= 0) { pop = 1.5 + Math.random() * 3; return true; }
      return false;
    },
  };
}

/* ---------------------------------------------------------------- toasting a marshmallow */

export type Toast = "raw" | "golden" | "brown" | "burnt";

const TOAST_KEYS: [number, THREE.Color][] = [
  [0, new THREE.Color(0xfffaf0)],
  [2.5, new THREE.Color(0xf6dca8)],
  [4, new THREE.Color(0xe6a85a)],
  [6.5, new THREE.Color(0x9a5a26)],
  [8.5, new THREE.Color(0x2a1a10)],
];

/** A stick with a marshmallow on the end, held out over the fire, browning as it toasts. */
export class Toaster {
  readonly group = new THREE.Group();
  private mallow: THREE.Mesh;
  private mat = std(0xfffaf0, 0.85);
  private fire: THREE.Mesh;
  /** Seconds over the fire. */
  t = 0;
  /** It caught fire (and was blown out). */
  burnt = false;
  onFire = false;
  active = false;

  constructor(scene: THREE.Object3D) {
    const stick = put(this.group, new THREE.CylinderGeometry(0.008, 0.012, 1.2, 6), std(0xa07850), 0, 0, 0.6, false);
    stick.rotation.x = Math.PI / 2;
    this.mallow = put(this.group, new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14), this.mat, 0, 0, 1.17, false);
    this.mallow.rotation.x = Math.PI / 2;
    this.fire = put(this.group, new THREE.ConeGeometry(0.05, 0.16, 8), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.09, 1.17, false);
    this.fire.visible = false;
    this.group.visible = false;
    scene.add(this.group);
  }

  start(): void {
    this.active = true; this.t = 0; this.burnt = false; this.onFire = false;
    this.group.visible = true;
    this.mat.color.copy(TOAST_KEYS[0][1]);
    this.mallow.scale.set(1, 1, 1);
  }

  stop(): void { this.active = false; this.group.visible = false; this.fire.visible = false; }

  get grade(): Toast {
    if (this.burnt || this.t >= 8.5) return "burnt";
    if (this.t >= 6) return "brown";
    if (this.t >= 2.5) return "golden";
    return "raw";
  }

  /** Blow out a flaming marshmallow. */
  blowOut(): void { this.onFire = false; this.burnt = true; this.fire.visible = false; }

  /** Hold it from the kid's hand at `hand`, out over the fire at `fire`. Says when it catches fire. */
  update(dt: number, hand: THREE.Vector3, fire: THREE.Vector3): "golden" | "fire" | null {
    if (!this.active) return null;
    const was = this.t;
    if (!this.burnt) this.t += dt;
    const tip = new THREE.Vector3(fire.x, fire.y + 0.75, fire.z);
    const dir = tip.clone().sub(hand);
    const len = dir.length();
    this.group.position.copy(hand);
    this.group.lookAt(len > 1.15 ? tip : hand.clone().add(dir.setLength(1.2)));
    this.group.position.y += Math.sin(this.t * 2.2) * 0.01;
    // the color
    const t = this.burnt ? 99 : this.t;
    let k = TOAST_KEYS.length - 1;
    for (let i = 1; i < TOAST_KEYS.length; i++) if (t < TOAST_KEYS[i][0]) { k = i; break; }
    if (t >= TOAST_KEYS[TOAST_KEYS.length - 1][0]) this.mat.color.copy(TOAST_KEYS[TOAST_KEYS.length - 1][1]);
    else {
      const [t0, c0] = TOAST_KEYS[k - 1], [t1, c1] = TOAST_KEYS[k];
      this.mat.color.copy(c0).lerp(c1, (t - t0) / (t1 - t0));
    }
    // it puffs up as it warms
    const puff = 1 + Math.min(0.35, this.t * 0.06);
    this.mallow.scale.set(puff, 1 + Math.min(0.2, this.t * 0.03), puff);
    if (this.onFire) {
      this.fire.visible = true;
      this.fire.scale.set(1, 0.8 + Math.sin(this.t * 30) * 0.25, 1);
    }
    if (was < 2.5 && this.t >= 2.5) return "golden";
    if (!this.onFire && !this.burnt && was < 9 && this.t >= 9) { this.onFire = true; return "fire"; }
    return null;
  }
}

/* ---------------------------------------------------------------- a message in a bottle */

export interface Bottle {
  at: THREE.Vector3;
  readonly opened: boolean;
  open(): void;
  update(dt: number): void;
}

/** A green glass bottle with a cork and a rolled-up note inside, washed up at the water's edge. */
export function buildBottle(scene: THREE.Object3D, x: number, y: number, z: number, turn: number): Bottle {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  scene.add(g);
  // (plain see-through glass: "transmission" glass makes the whole scene draw twice every frame)
  const glass = new THREE.MeshStandardMaterial({ color: 0x5fa86a, roughness: 0.08, transparent: true, opacity: 0.6, metalness: 0.1 });
  const tilt = new THREE.Group();
  tilt.rotation.z = Math.PI / 2 - 0.12;
  tilt.position.y = 0.07;
  g.add(tilt);
  const pts = [[0, -0.14], [0.065, -0.14], [0.07, -0.12], [0.07, 0.04], [0.05, 0.08], [0.024, 0.1], [0.022, 0.17], [0.026, 0.18], [0, 0.18]].map(([r, h]) => new THREE.Vector2(r, h));
  put(tilt, new THREE.LatheGeometry(pts, 18), glass, 0, 0, 0);
  put(tilt, new THREE.CylinderGeometry(0.02, 0.018, 0.04, 10), std(0xb48a5a, 0.9), 0, 0.19, 0, false);
  const note = put(tilt, new THREE.CylinderGeometry(0.03, 0.03, 0.13, 12), std(0xf3e6c2, 0.9), 0, -0.04, 0, false);
  put(tilt, new THREE.TorusGeometry(0.031, 0.004, 4, 12), std(0xd2443a, 0.6), 0, -0.04, 0, false).rotation.x = Math.PI / 2;
  void note;
  // a little wet patch of sand round it
  const wet = put(g, new THREE.CircleGeometry(0.35, 18), new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 0.4, transparent: true, opacity: 0.45, depthWrite: false }), 0, 0.015, 0, false);
  wet.rotation.x = -Math.PI / 2;
  let opened = false, t = Math.random() * 5;
  return {
    at: new THREE.Vector3(x, y, z),
    get opened() { return opened; },
    open() { opened = true; g.visible = false; },
    update(dt: number) {
      if (opened) return;
      t += dt;
      // rolled a little by the lapping water
      tilt.rotation.x = Math.sin(t * 1.4) * 0.12;
      tilt.position.y = 0.07 + Math.max(0, Math.sin(t * 1.4)) * 0.01;
    },
  };
}
