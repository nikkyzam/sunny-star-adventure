/**
 * pottery.ts — a potter's hut: an open-sided hut with a tiled roof, a potter's wheel, a brick kiln
 * and a shelf for finished pots. At the wheel, a kid makes a real pot step by step: centre the
 * wobbly lump of wet clay, open the middle, pull the walls up (twice), shape it (a bowl, a vase or a
 * mug, a different one each time), glaze it a color, and fire it in the kiln. The pot then goes on
 * the shelf for everyone to see.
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

/* ---------------------------------------------------------------- the shapes, step by step */

type P = [number, number][];
/** Each shape: 7 points up the outside (from the middle of the base), then 7 down the inside. */
const LUMP: P = [[0, 0], [0.15, 0], [0.165, 0.05], [0.15, 0.11], [0.11, 0.16], [0.05, 0.19], [0.012, 0.2], [0.01, 0.2], [0.008, 0.2], [0.006, 0.2], [0.004, 0.2], [0.002, 0.2], [0.001, 0.2], [0, 0.2]];
const CENTRED: P = [[0, 0], [0.14, 0], [0.15, 0.06], [0.14, 0.13], [0.1, 0.18], [0.05, 0.21], [0.02, 0.22], [0.015, 0.22], [0.012, 0.22], [0.009, 0.22], [0.006, 0.22], [0.004, 0.22], [0.002, 0.22], [0, 0.22]];
const OPENED: P = [[0, 0], [0.15, 0], [0.16, 0.05], [0.16, 0.12], [0.155, 0.16], [0.14, 0.18], [0.12, 0.19], [0.1, 0.19], [0.09, 0.17], [0.08, 0.14], [0.06, 0.11], [0.03, 0.1], [0.01, 0.1], [0, 0.1]];
const PULL1: P = [[0, 0], [0.13, 0], [0.135, 0.06], [0.13, 0.13], [0.125, 0.2], [0.12, 0.25], [0.11, 0.26], [0.09, 0.26], [0.095, 0.22], [0.1, 0.15], [0.1, 0.08], [0.08, 0.04], [0.03, 0.035], [0, 0.035]];
const PULL2: P = [[0, 0], [0.12, 0], [0.125, 0.07], [0.12, 0.16], [0.115, 0.26], [0.11, 0.34], [0.1, 0.36], [0.085, 0.36], [0.09, 0.3], [0.095, 0.2], [0.095, 0.1], [0.075, 0.04], [0.03, 0.03], [0, 0.03]];
const FINAL: Record<PotShape, P> = {
  bowl: [[0, 0], [0.08, 0], [0.15, 0.04], [0.2, 0.1], [0.23, 0.17], [0.24, 0.21], [0.235, 0.22], [0.215, 0.22], [0.21, 0.18], [0.18, 0.12], [0.13, 0.07], [0.07, 0.04], [0.03, 0.035], [0, 0.035]],
  vase: [[0, 0], [0.1, 0], [0.15, 0.08], [0.16, 0.17], [0.1, 0.3], [0.07, 0.36], [0.09, 0.42], [0.075, 0.42], [0.055, 0.36], [0.085, 0.3], [0.14, 0.17], [0.13, 0.08], [0.05, 0.035], [0, 0.035]],
  mug: [[0, 0], [0.12, 0], [0.13, 0.05], [0.135, 0.14], [0.13, 0.22], [0.125, 0.28], [0.125, 0.3], [0.105, 0.3], [0.105, 0.26], [0.11, 0.18], [0.11, 0.1], [0.1, 0.04], [0.04, 0.03], [0, 0.03]],
};
export type PotShape = "bowl" | "vase" | "mug";
const SHAPES: PotShape[] = ["bowl", "vase", "mug"];
const GLAZES: { name: string; color: number }[] = [
  { name: "sky blue", color: 0x3f7fc8 }, { name: "leaf green", color: 0x3a8f5a }, { name: "cherry red", color: 0xc8403a },
  { name: "sunny yellow", color: 0xf2c14e }, { name: "snow white", color: 0xf4f1ea }, { name: "plum purple", color: 0x7a4aa0 },
];

/** Throwing rings: faint lines round the clay, like a real pot spun on a wheel. */
let ringTex: THREE.CanvasTexture | null = null;
function rings(): THREE.CanvasTexture {
  if (ringTex) return ringTex;
  const c = document.createElement("canvas");
  c.width = 8; c.height = 128;
  const x = c.getContext("2d")!;
  for (let j = 0; j < 128; j++) {
    const l = 225 + Math.round(Math.sin(j * 1.3) * 18 + Math.sin(j * 0.37) * 10);
    x.fillStyle = `rgb(${l},${l},${l})`;
    x.fillRect(0, j, 8, 1);
  }
  ringTex = new THREE.CanvasTexture(c);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  return ringTex;
}

function lathe(p: P): THREE.BufferGeometry {
  return new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(Math.max(0.0005, r), h)), 40);
}

function blend(a: P, b: P, t: number): P {
  return a.map(([r, h], i) => [r + (b[i][0] - r) * t, h + (b[i][1] - h) * t]);
}

/* ---------------------------------------------------------------- the hut */

export type PotStep = "centre" | "open" | "pull" | "pull2" | "shape" | "glaze" | "fire";
const STEP_LABEL: Record<PotStep, string> = {
  centre: "Centre the clay", open: "Open the middle", pull: "Pull up the walls", pull2: "Pull the walls up higher",
  shape: "Shape your pot", glaze: "Glaze it", fire: "Fire it in the kiln",
};

export interface PotteryHut {
  centre: THREE.Vector3;
  /** Where a kid stands to work the wheel. */
  seat: THREE.Vector3;
  /** The wheel head (where the clay is). */
  wheel: THREE.Vector3;
  /** What's next at the wheel (null while the kiln's firing). */
  readonly next: PotStep | null;
  readonly label: string | null;
  readonly busy: boolean;
  /** Pots finished and on the shelf. */
  readonly made: { shape: PotShape; glaze: string }[];
  /** The shape this pot will be, and the glaze. */
  readonly shape: PotShape;
  readonly glaze: string;
  /** Do the next step. */
  step(): PotStep | null;
  /** Spin the wheel, morph the clay, fire the kiln. Says when a pot comes out of the kiln. */
  update(dt: number): "fired" | null;
}

export function buildPotteryHut(w: CastleWorld, x: number, z: number, y: number): PotteryHut {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const HW = 1.9, HD = 1.6;
  // a wooden floor, a step up
  const floorTop = 0.14;
  const floor = put(g, new THREE.BoxGeometry(HW * 2, floorTop, HD * 2), std(0xa77a4c, 0.85), 0, floorTop / 2, 0);
  w.platforms.push({ kind: "box", x, z, r: 0, hw: HW, hd: HD, topY: y + floorTop, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh: floor, squashT: 0 });
  // posts and a pitched roof of terracotta tiles
  const postM = std(0x7a5232, 0.9);
  for (const [px, pz] of [[-HW + 0.1, -HD + 0.1], [HW - 0.1, -HD + 0.1], [-HW + 0.1, HD - 0.1], [HW - 0.1, HD - 0.1]]) put(g, new THREE.BoxGeometry(0.14, 2.3, 0.14), postM, px, floorTop + 1.15, pz);
  const tileC = document.createElement("canvas");
  tileC.width = 64; tileC.height = 64;
  const tx = tileC.getContext("2d")!;
  tx.fillStyle = "#b5532d"; tx.fillRect(0, 0, 64, 64);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    tx.fillStyle = ["#c0603a", "#a84a28", "#b85a34"][(r + k) % 3];
    tx.beginPath(); tx.ellipse(k * 16 + (r % 2) * 8 + 8, r * 16 + 12, 8, 9, 0, 0, Math.PI); tx.fill();
    tx.strokeStyle = "rgba(60,20,10,0.5)"; tx.lineWidth = 1.5; tx.stroke();
  }
  const tileTex = new THREE.CanvasTexture(tileC);
  tileTex.colorSpace = THREE.SRGBColorSpace;
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(5, 3);
  const roofM = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.85, side: THREE.DoubleSide });
  const slope = Math.atan2(0.7, HD + 0.3);
  for (const s of [-1, 1]) {
    const r = put(g, new THREE.BoxGeometry(HW * 2 + 0.5, 0.06, Math.hypot(HD + 0.3, 0.7)), roofM, 0, floorTop + 2.3 + 0.35, s * (HD + 0.3) / 2);
    r.rotation.x = s * slope;
  }
  put(g, new THREE.BoxGeometry(HW * 2 + 0.55, 0.1, 0.12), std(0x8a3a20, 0.8), 0, floorTop + 3.02, 0);
  // the sign over the front
  const sc = document.createElement("canvas");
  sc.width = 256; sc.height = 64;
  const sx = sc.getContext("2d")!;
  sx.fillStyle = "#f6e7c8"; sx.fillRect(0, 0, 256, 64);
  sx.strokeStyle = "#7a5230"; sx.lineWidth = 8; sx.strokeRect(4, 4, 248, 56);
  sx.fillStyle = "#9a3a1e"; sx.font = `bold 34px ${UI_FONT}`; sx.textAlign = "center"; sx.fillText("POTTERY 🏺", 128, 44);
  const stex = new THREE.CanvasTexture(sc);
  stex.colorSpace = THREE.SRGBColorSpace;
  const sign = put(g, new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshStandardMaterial({ map: stex, roughness: 0.9 }), 0, floorTop + 2.12, HD + 0.02, false);
  sign.rotation.y = 0;

  // the potter's wheel: a splash tray, the metal wheel head, a stool
  const wx = -0.3, wz = 0.15;
  const metal = std(0x9aa3ad, 0.35, { metalness: 0.7 });
  put(g, new THREE.BoxGeometry(0.7, 0.42, 0.6), std(0x5d7f96, 0.6, { metalness: 0.2 }), wx, floorTop + 0.21, wz - 0.05);
  const tray = put(g, new THREE.CylinderGeometry(0.33, 0.3, 0.1, 28, 1, true), std(0x4c6f86, 0.5, { side: THREE.DoubleSide }), wx, floorTop + 0.47, wz);
  void tray;
  const head = put(g, new THREE.CylinderGeometry(0.24, 0.24, 0.035, 32), metal, wx, floorTop + 0.45, wz);
  // a few wet clay smears on the tray rim
  for (let k = 0; k < 6; k++) put(g, new THREE.SphereGeometry(0.03, 6, 4), std(0x8c5c3c, 0.4), wx + Math.cos(k * 1.1) * 0.31, floorTop + 0.51, wz + Math.sin(k * 1.1) * 0.31, false).scale.set(1, 0.4, 1.6);
  put(g, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), std(0x7a5232, 0.8), wx, floorTop + 0.45, wz + 0.75);
  for (let k = 0; k < 3; k++) put(g, new THREE.CylinderGeometry(0.02, 0.02, 0.43, 6), std(0x5d3c22), wx + Math.cos(k * 2.1) * 0.12, floorTop + 0.21, wz + 0.75 + Math.sin(k * 2.1) * 0.12);
  // a water bucket with a sponge, and a bag of clay
  put(g, new THREE.CylinderGeometry(0.13, 0.11, 0.24, 16), std(0x8aa0b0, 0.4, { metalness: 0.5 }), wx + 0.55, floorTop + 0.12, wz + 0.25);
  put(g, new THREE.CylinderGeometry(0.115, 0.115, 0.01, 16), std(0x7fb6d6, 0.05, { metalness: 0.2 }), wx + 0.55, floorTop + 0.21, wz + 0.25, false);
  put(g, new THREE.BoxGeometry(0.08, 0.04, 0.06), std(0xf2d36b, 0.9), wx + 0.55, floorTop + 0.23, wz + 0.25, false);
  const bag = put(g, new THREE.SphereGeometry(0.22, 12, 8), std(0x6d7f5a, 0.9), wx - 0.6, floorTop + 0.16, wz - 0.3);
  bag.scale.set(1, 0.75, 0.8);

  // the clay on the wheel
  const clayM = new THREE.MeshStandardMaterial({ color: 0x9c6b4a, roughness: 0.38, map: rings(), side: THREE.DoubleSide });
  const pot = new THREE.Mesh(lathe(LUMP), clayM);
  pot.position.set(wx, floorTop + 0.47, wz);
  pot.castShadow = true;
  g.add(pot);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 16, Math.PI), clayM);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.13, 0.15, 0);
  handle.visible = false;
  pot.add(handle);

  // the kiln: a brick dome with a chimney and a little arched door
  const kx = 1.15, kz = -0.75;
  const brickC = document.createElement("canvas");
  brickC.width = brickC.height = 64;
  const bx = brickC.getContext("2d")!;
  bx.fillStyle = "#d8c9b4"; bx.fillRect(0, 0, 64, 64);
  for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
    bx.fillStyle = ["#b0573a", "#9e4a30", "#bb6644", "#a35236"][(r * 3 + k) % 4];
    bx.fillRect(k * 16 + (r % 2) * 8 + 1, r * 8 + 1, 14, 6);
  }
  const brickTex = new THREE.CanvasTexture(brickC);
  brickTex.colorSpace = THREE.SRGBColorSpace;
  brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
  brickTex.repeat.set(4, 2);
  const brickM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.95 });
  put(g, new THREE.SphereGeometry(0.6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), brickM, kx, floorTop, kz);
  put(g, new THREE.CylinderGeometry(0.62, 0.62, 0.12, 20), brickM, kx, floorTop + 0.06, kz);
  put(g, new THREE.BoxGeometry(0.16, 0.6, 0.16), brickM, kx + 0.25, floorTop + 0.75, kz - 0.25);
  const fireM = new THREE.MeshStandardMaterial({ color: 0x1a0d08, emissive: 0xff5a14, emissiveIntensity: 0, roughness: 1 });
  const door = put(g, new THREE.CircleGeometry(0.17, 16, 0, Math.PI), fireM, kx - 0.33, floorTop + 0.14, kz + 0.48, false);
  door.rotation.y = -0.6;
  const doorBox = put(g, new THREE.BoxGeometry(0.34, 0.14, 0.02), fireM, kx - 0.33, floorTop + 0.07, kz + 0.48, false);
  doorBox.rotation.y = -0.6;
  const glow = new THREE.PointLight(0xff7a2a, 0, 3, 2);
  glow.position.set(kx - 0.45, floorTop + 0.3, kz + 0.65);
  g.add(glow);
  w.solids.push({ minX: x + kx - 0.6, maxX: x + kx + 0.6, minZ: z + kz - 0.6, maxZ: z + kz + 0.6, topY: y + floorTop + 0.6 });
  // smoke from the chimney while firing
  const smokeC = document.createElement("canvas");
  smokeC.width = smokeC.height = 32;
  const smx = smokeC.getContext("2d")!;
  const sg = smx.createRadialGradient(16, 16, 1, 16, 16, 15);
  sg.addColorStop(0, "rgba(180,180,180,0.8)"); sg.addColorStop(1, "rgba(180,180,180,0)");
  smx.fillStyle = sg; smx.fillRect(0, 0, 32, 32);
  const smokeTex = new THREE.CanvasTexture(smokeC);
  const smoke = Array.from({ length: 6 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
    g.add(s);
    return { s, t: i / 6 * 2 };
  });

  // the shelf of finished pots, along the back
  const shelfM = std(0x8a5f3a, 0.85);
  for (const h of [0.55, 1.1]) put(g, new THREE.BoxGeometry(2.0, 0.05, 0.32), shelfM, -0.75, floorTop + h, -HD + 0.3);
  for (const sx2 of [-1.7, 0.2]) put(g, new THREE.BoxGeometry(0.05, 1.15, 0.32), shelfM, sx2, floorTop + 0.575, -HD + 0.3);
  w.solids.push({ minX: x - 1.75, maxX: x + 0.25, minZ: z - HD + 0.14, maxZ: z - HD + 0.46, topY: y + floorTop + 1.13 });
  // two pots the potter made earlier, so the shelf isn't empty
  const shelfSpots: [number, number][] = [[-1.5, 0.555], [-1.05, 0.555], [-0.6, 0.555], [-0.15, 0.555], [-1.5, 1.105], [-1.05, 1.105], [-0.6, 1.105], [-0.15, 1.105]];
  const shelfGeos = new Map<PotShape, THREE.BufferGeometry>();
  const shelfPot = (shape: PotShape, color: number, slot: number) => {
    let geo = shelfGeos.get(shape);
    if (!geo) { geo = lathe(FINAL[shape]); shelfGeos.set(shape, geo); }
    const m = std(color, 0.22, { side: THREE.DoubleSide, map: rings() });
    const [sx3, sy3] = shelfSpots[slot % shelfSpots.length];
    const p = put(g, geo, m, sx3, floorTop + sy3 + 0.025, -HD + 0.3);
    p.scale.setScalar(shape === "vase" ? 0.9 : 1.05);
    if (shape === "mug") {
      const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 16, Math.PI), m);
      hdl.rotation.z = -Math.PI / 2;
      hdl.position.set(0.13, 0.15, 0);
      p.add(hdl);
    }
    return p;
  };
  shelfPot("vase", 0x2f6db5, 4);
  shelfPot("bowl", 0xd9a441, 5);
  let shelfNext = 0;

  // the pot in progress
  const steps: PotStep[] = ["centre", "open", "pull", "pull2", "shape", "glaze", "fire"];
  let at = -1; // -1: nothing on the wheel yet (the next press puts a lump on and centres it)
  let from: P = LUMP, to: P = LUMP, morph = 1, spin = 0, wobble = 0, firing = 0, potNo = 0;
  let shape: PotShape = "bowl";
  let glaze = GLAZES[0];
  const made: { shape: PotShape; glaze: string }[] = [];
  const clayColor = new THREE.Color(0x9c6b4a);
  const resetClay = () => {
    clayM.color.copy(clayColor);
    clayM.roughness = 0.38;
    handle.visible = false;
    pot.visible = true;
    pot.position.set(wx, floorTop + 0.47, wz);
    pot.scale.setScalar(1);
    from = LUMP; to = LUMP; morph = 1;
    pot.geometry.dispose();
    pot.geometry = lathe(LUMP);
  };
  resetClay();
  pot.visible = false;

  return {
    centre: new THREE.Vector3(x, y, z),
    seat: new THREE.Vector3(x + wx, y + floorTop, z + wz + 0.6),
    wheel: new THREE.Vector3(x + wx, y + floorTop + 0.5, z + wz),
    get next() { return firing > 0 ? null : steps[at + 1] ?? "centre"; },
    get label() { const n = firing > 0 ? null : steps[at + 1] ?? "centre"; return n ? (at < 0 ? "Make a pot on the wheel" : STEP_LABEL[n]) : null; },
    get busy() { return firing > 0; },
    get made() { return made; },
    get shape() { return shape; },
    get glaze() { return glaze.name; },
    step() {
      if (firing > 0) return null;
      if (at < 0) {
        // a fresh lump of clay, slapped down on the wheel (wobbly until it's centred)
        resetClay();
        shape = SHAPES[potNo % SHAPES.length];
        glaze = GLAZES[(potNo * 4 + 1) % GLAZES.length];
        wobble = 1;
      }
      at++;
      const s = steps[at];
      const target: Partial<Record<PotStep, P>> = { centre: CENTRED, open: OPENED, pull: PULL1, pull2: PULL2, shape: FINAL[shape] };
      if (target[s]) { from = blend(from, to, morph); to = target[s]!; morph = 0; }
      if (s === "centre") wobble = 1;
      if (s === "shape" && shape === "mug") handle.visible = true;
      if (s === "glaze") { clayM.color.setHex(glaze.color); clayM.roughness = 0.18; }
      if (s === "fire") { firing = 3; }
      return s;
    },
    update(dt: number) {
      // the wheel spins while there's clay on it
      const spinning = at >= 0 && at < 5;
      spin += dt * (spinning ? 9 : at === 5 ? 1.5 : 0);
      head.rotation.y = spin;
      pot.rotation.y = spin;
      if (morph < 1) {
        morph = Math.min(1, morph + dt * 1.4);
        const k = morph * morph * (3 - 2 * morph);
        pot.geometry.dispose();
        pot.geometry = lathe(blend(from, to, k));
      }
      // a lump that isn't centred wobbles round
      if (wobble > 0 && at <= 0) {
        if (at === 0) wobble = Math.max(0, wobble - dt * 1.2);
        pot.position.x = wx + Math.sin(spin) * 0.02 * wobble;
        pot.position.z = wz + Math.cos(spin) * 0.02 * wobble;
      } else { pot.position.x = wx; pot.position.z = wz; }
      // the kiln
      if (firing > 0) {
        firing -= dt;
        const k = Math.min(1, (3 - firing) * 2, firing * 2 + 0.2);
        fireM.emissiveIntensity = 1.6 * Math.max(0, k) + Math.sin(firing * 20) * 0.15;
        glow.intensity = 1.6 * Math.max(0, k);
        // the pot's in the kiln
        pot.visible = firing < 2.8 ? false : true;
        for (const s of smoke) {
          s.t += dt;
          if (s.t > 2) s.t -= 2;
          const u = s.t / 2;
          s.s.position.set(kx + 0.25 + u * 0.2, floorTop + 1.1 + u * 1.4, kz - 0.25);
          s.s.scale.setScalar(0.2 + u * 0.6);
          (s.s.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.5;
        }
        if (firing <= 0) {
          firing = 0;
          fireM.emissiveIntensity = 0;
          glow.intensity = 0;
          for (const s of smoke) (s.s.material as THREE.SpriteMaterial).opacity = 0;
          // out of the kiln and onto the shelf
          shelfPot(shape, glaze.color, shelfNext);
          shelfNext = (shelfNext + 1) % 4;
          made.push({ shape, glaze: glaze.name });
          potNo++;
          at = -1;
          pot.visible = false;
          return "fired";
        }
      }
      return null;
    },
  };
}
