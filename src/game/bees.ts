/**
 * bees.ts — beehives by the butterfly meadow. Bees fly out to the flowers, hover at each one a
 * moment, and fly home again (nothing here ever stings). A kid can be a beekeeper:
 *   1. puff the smoker at the hive, so the bees go calm and slow,
 *   2. lift out a frame of honeycomb (golden cells, some capped with wax, honey dripping),
 *   3. pour the honey into a jar on the honey stand: it fills up, gets a lid with a checked cloth,
 *      and joins the row of jars.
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

/** Honeycomb: golden hexagon cells, some capped with pale wax. */
function combTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#8a5a12"; x.fillRect(0, 0, 128, 128);
  const r = 7;
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 11; col++) {
      const cx = col * r * 1.75 + (row % 2) * r * 0.875 + 4, cy = row * r * 1.52 + 5;
      const capped = Math.sin(col * 3.1 + row * 1.7) > 0.1;
      x.beginPath();
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; x.lineTo(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1)); }
      x.closePath();
      const gr = x.createRadialGradient(cx - 1, cy - 1, 1, cx, cy, r);
      if (capped) { gr.addColorStop(0, "#fff1c2"); gr.addColorStop(1, "#e8c46a"); }
      else { gr.addColorStop(0, "#ffd24a"); gr.addColorStop(1, "#d08a10"); }
      x.fillStyle = gr;
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type HiveStep = "smoke" | "frame" | "pour";
const LABEL: Record<HiveStep, string> = { smoke: "Puff the smoker", frame: "Lift out a honey frame", pour: "Pour the honey into a jar" };

export interface Apiary {
  hive: THREE.Vector3;
  /** The honey stand, with its jars. */
  stand: THREE.Vector3;
  readonly next: HiveStep;
  readonly label: string;
  /** The bees are calm (smoked). */
  readonly calm: boolean;
  readonly jars: number;
  step(): HiveStep;
  update(dt: number): { buzz: boolean; filled: boolean };
  /** Bees (for tests): where, and if they're out at the flowers. */
  readonly bees: { at: number[]; out: boolean }[];
}

export function buildApiary(w: CastleWorld, x: number, z: number, y: number, flowers: THREE.Vector3[]): Apiary {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const wood = std(0xf4ecd8, 0.7), wood2 = std(0xe9dcbc, 0.7), roofM = std(0x8a9aa6, 0.4, { metalness: 0.5 }), standM = std(0x7a5232, 0.9);

  // two hives on stands; the first is the one a kid opens
  const hives: { lid: THREE.Group; top: THREE.Vector3; door: THREE.Vector3 }[] = [];
  for (const [hx, hz] of [[0, 0], [1.3, 0.25]]) {
    const h = new THREE.Group();
    h.position.set(hx, 0, hz);
    g.add(h);
    for (const [lx, lz] of [[-0.22, -0.18], [0.22, -0.18], [-0.22, 0.18], [0.22, 0.18]]) put(h, new THREE.BoxGeometry(0.05, 0.3, 0.05), standM, lx, 0.15, lz);
    put(h, new THREE.BoxGeometry(0.56, 0.05, 0.5), standM, 0, 0.32, 0);
    put(h, new THREE.BoxGeometry(0.5, 0.3, 0.44), wood, 0, 0.5, 0);
    put(h, new THREE.BoxGeometry(0.5, 0.22, 0.44), wood2, 0, 0.76, 0);
    // the entrance slot and its landing board, at the front
    put(h, new THREE.BoxGeometry(0.3, 0.03, 0.01), std(0x2a1a0a, 1), 0, 0.38, 0.225, false);
    put(h, new THREE.BoxGeometry(0.34, 0.02, 0.08), wood2, 0, 0.35, 0.26);
    // a lid that lifts off
    const lid = new THREE.Group();
    lid.position.set(0, 0.87, 0);
    put(lid, new THREE.BoxGeometry(0.56, 0.05, 0.5), roofM, 0, 0.025, 0);
    h.add(lid);
    hives.push({ lid, top: new THREE.Vector3(x + hx, y + 0.87, z + hz), door: new THREE.Vector3(x + hx, y + 0.39, z + hz + 0.26) });
    w.solids.push({ minX: x + hx - 0.28, maxX: x + hx + 0.28, minZ: z + hz - 0.25, maxZ: z + hz + 0.25, topY: y + 0.92 });
  }
  // the honey frame (hidden in the hive until lifted)
  const frame = new THREE.Group();
  const comb = new THREE.MeshStandardMaterial({ map: combTexture(), roughness: 0.25, metalness: 0.05 });
  put(frame, new THREE.BoxGeometry(0.4, 0.26, 0.03), comb, 0, 0, 0);
  put(frame, new THREE.BoxGeometry(0.46, 0.025, 0.04), wood2, 0, 0.14, 0);
  for (const s of [-1, 1]) put(frame, new THREE.BoxGeometry(0.02, 0.28, 0.04), wood2, s * 0.21, 0, 0);
  const drip = put(frame, new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf0a81e, roughness: 0.1, transparent: true, opacity: 0.9 }), 0.05, -0.14, 0.02, false);
  drip.scale.y = 1.6;
  frame.position.set(0, 0.7, 0);
  frame.visible = false;
  g.add(frame);
  // the smoker, on the stand by the hive
  const smoker = new THREE.Group();
  smoker.position.set(-0.55, 0.32, 0.15);
  put(smoker, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12), std(0xb7bec6, 0.3, { metalness: 0.8 }), 0, 0.09, 0);
  const spout = put(smoker, new THREE.ConeGeometry(0.06, 0.08, 12), std(0xb7bec6, 0.3, { metalness: 0.8 }), 0, 0.22, 0);
  spout.rotation.z = 0.4;
  put(smoker, new THREE.BoxGeometry(0.1, 0.12, 0.03), std(0x7a4a2a, 0.8), 0.08, 0.08, 0);
  put(g, new THREE.BoxGeometry(0.22, 0.32, 0.22), standM, -0.55, 0.16, 0.15);
  g.add(smoker);
  // smoke puffs
  const smC = document.createElement("canvas");
  smC.width = smC.height = 32;
  const smx = smC.getContext("2d")!;
  const sg = smx.createRadialGradient(16, 16, 1, 16, 16, 15);
  sg.addColorStop(0, "rgba(235,235,235,0.9)"); sg.addColorStop(1, "rgba(235,235,235,0)");
  smx.fillStyle = sg; smx.fillRect(0, 0, 32, 32);
  const smTex = new THREE.CanvasTexture(smC);
  const puffs = Array.from({ length: 8 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smTex, transparent: true, depthWrite: false, opacity: 0 }));
    g.add(s);
    return { s, t: 99, vx: 0, vz: 0 };
  });

  // the honey stand: a little table with jars and a sign
  const stX = -0.4, stZ = 1.35;
  put(g, new THREE.BoxGeometry(0.9, 0.05, 0.45), standM, stX, 0.62, stZ);
  for (const [lx, lz] of [[-0.4, -0.18], [0.4, -0.18], [-0.4, 0.18], [0.4, 0.18]]) put(g, new THREE.BoxGeometry(0.05, 0.62, 0.05), standM, stX + lx, 0.31, stZ + lz);
  w.solids.push({ minX: x + stX - 0.45, maxX: x + stX + 0.45, minZ: z + stZ - 0.23, maxZ: z + stZ + 0.23, topY: y + 0.65 });
  const sc = document.createElement("canvas");
  sc.width = 256; sc.height = 96;
  const scx = sc.getContext("2d")!;
  scx.fillStyle = "#fff6d8"; scx.fillRect(0, 0, 256, 96);
  scx.strokeStyle = "#c98a12"; scx.lineWidth = 8; scx.strokeRect(4, 4, 248, 88);
  scx.fillStyle = "#9a5a00"; scx.font = `bold 36px ${UI_FONT}`; scx.textAlign = "center"; scx.fillText("HONEY 🍯", 128, 46);
  scx.font = `bold 20px ${UI_FONT}`; scx.fillStyle = "#7a5230"; scx.fillText("puff · lift · pour", 128, 80);
  const stex = new THREE.CanvasTexture(sc);
  stex.colorSpace = THREE.SRGBColorSpace;
  const signB = put(g, new THREE.PlaneGeometry(0.7, 0.26), new THREE.MeshStandardMaterial({ map: stex, roughness: 0.9, side: THREE.DoubleSide }), stX, 0.98, stZ - 0.2, false);
  void signB;
  for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(0.015, 0.015, 0.4, 6), standM, stX + s * 0.33, 0.83, stZ - 0.2);
  // jars: glass with honey inside (its level rises while pouring), and a lid with a checked cloth
  // (plain see-through glass: "transmission" glass makes the whole scene draw twice every frame)
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
  const honeyM = new THREE.MeshStandardMaterial({ color: 0xf0a81e, roughness: 0.15, emissive: 0x4a2a00, emissiveIntensity: 0.3 });
  const clothC = document.createElement("canvas");
  clothC.width = clothC.height = 32;
  const cx2 = clothC.getContext("2d")!;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { cx2.fillStyle = (i + j) % 2 ? "#ffffff" : "#d63a3a"; cx2.fillRect(i * 8, j * 8, 8, 8); }
  const clothM = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(clothC), roughness: 0.9 });
  const jarSlots = [-0.3, -0.1, 0.1, 0.3];
  const jarObjs = jarSlots.map((jx) => {
    const j = new THREE.Group();
    j.position.set(stX + jx, 0.645, stZ + 0.05);
    put(j, new THREE.CylinderGeometry(0.055, 0.055, 0.13, 16, 1, true), glass, 0, 0.065, 0, false);
    const honey = put(j, new THREE.CylinderGeometry(0.05, 0.05, 1, 16), honeyM, 0, 0, 0, false);
    honey.scale.y = 0.001;
    const lid = new THREE.Group();
    lid.position.y = 0.135;
    put(lid, new THREE.CylinderGeometry(0.058, 0.058, 0.015, 16), std(0xd4a017, 0.4, { metalness: 0.6 }), 0, 0, 0, false);
    put(lid, new THREE.CylinderGeometry(0.075, 0.085, 0.03, 8), clothM, 0, 0.01, 0, false);
    j.add(lid);
    j.visible = false;
    g.add(j);
    return { j, honey, lid };
  });

  // the bees
  const beeBody = new THREE.CapsuleGeometry(0.018, 0.03, 4, 8);
  beeBody.rotateX(Math.PI / 2);
  const stripeC = document.createElement("canvas");
  stripeC.width = 4; stripeC.height = 32;
  const stx = stripeC.getContext("2d")!;
  for (let i = 0; i < 8; i++) { stx.fillStyle = i % 2 ? "#1a1208" : "#f2b811"; stx.fillRect(0, i * 4, 4, 4); }
  const stripeTex = new THREE.CanvasTexture(stripeC);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  const beeM = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 });
  const wingM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const wingGeo = new THREE.CircleGeometry(0.022, 8);
  wingGeo.rotateX(-Math.PI / 2);
  type Bee = { m: THREE.Group; wings: THREE.Mesh[]; phase: "out" | "visit" | "home" | "in"; t: number; to: THREE.Vector3; from: THREE.Vector3; hive: number; sp: number; ph: number };
  const bees: Bee[] = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Group();
    put(m, beeBody, beeM, 0, 0, 0, false);
    const wings: THREE.Mesh[] = [];
    for (const s of [-1, 1]) { const wg = put(m, wingGeo, wingM, s * 0.02, 0.018, -0.005, false); wings.push(wg); }
    w.group.add(m);
    const hv = i % 2;
    const b: Bee = { m, wings, phase: "in", t: i * 0.7, to: new THREE.Vector3(), from: hives[hv].door.clone(), hive: hv, sp: 1.6 + (i % 5) * 0.2, ph: i * 1.3 };
    m.position.copy(hives[hv].door);
    m.visible = false;
    bees.push(b);
  }

  let calm = 0, time = 0, nextStep: HiveStep = "smoke", lidUp = 0, frameUp = 0, pouring = 0, jarCount = 0, buzzT = 0;
  const flowerAt = () => (flowers.length ? flowers[Math.floor(Math.random() * flowers.length)] : new THREE.Vector3(x + (Math.random() - 0.5) * 6, y + 0.4, z - 3));
  return {
    hive: hives[0].top.clone(),
    stand: new THREE.Vector3(x + stX, y, z + stZ),
    get next() { return nextStep; },
    get label() { return LABEL[nextStep]; },
    get calm() { return calm > 0; },
    get jars() { return jarCount; },
    get bees() { return bees.map((b) => ({ at: b.m.position.toArray(), out: b.phase === "visit" })); },
    step() {
      const s = nextStep;
      if (s === "smoke") {
        calm = 25;
        for (let i = 0; i < puffs.length; i++) { const p = puffs[i]; p.t = -i * 0.08; p.vx = 0.3 + Math.random() * 0.2; p.vz = -0.05 + Math.random() * 0.1; }
        nextStep = "frame";
      } else if (s === "frame") {
        lidUp = 0.001;
        frameUp = 0.001;
        frame.visible = true;
        nextStep = "pour";
      } else {
        pouring = 2.2;
        nextStep = "smoke";
      }
      return s;
    },
    update(dt: number) {
      time += dt;
      let filled = false;
      if (calm > 0) calm = Math.max(0, calm - dt);
      // smoke drifting from the smoker to the hive door
      for (const p of puffs) {
        p.t += dt;
        const u = p.t / 1.8;
        if (u < 0 || u > 1) { (p.s.material as THREE.SpriteMaterial).opacity = 0; continue; }
        p.s.position.set(-0.5 + p.vx * p.t * 1.5, 0.6 + u * 0.4, 0.15 + p.vz * p.t + u * 0.1);
        p.s.scale.setScalar(0.08 + u * 0.35);
        (p.s.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.6;
      }
      // the lid tips off and the frame rises out of the hive, held up in the sun
      if (lidUp > 0) {
        lidUp = Math.min(1, lidUp + dt * 2);
        hives[0].lid.position.set(-lidUp * 0.15, 0.87 + lidUp * 0.05, -lidUp * 0.42);
        hives[0].lid.rotation.x = -lidUp * 1.2;
      }
      if (frameUp > 0) {
        frameUp = Math.min(1, frameUp + dt * 1.2);
        frame.position.set(0, 0.7 + frameUp * 0.55, 0);
        frame.rotation.y = Math.sin(time * 0.8) * 0.3;
        drip.position.y = -0.14 - ((time * 0.4) % 0.2);
      }
      // pouring: the frame goes back, the lid goes on, a jar fills
      if (pouring > 0) {
        pouring = Math.max(0, pouring - dt);
        const jo = jarObjs[jarCount % jarObjs.length];
        jo.j.visible = true;
        jo.lid.visible = pouring < 0.3;
        const lv = Math.min(1, (2.2 - pouring) / 1.9);
        jo.honey.scale.y = Math.max(0.001, lv * 0.11);
        jo.honey.position.y = lv * 0.055 + 0.005;
        frameUp = Math.max(0, 1 - (2.2 - pouring));
        frame.position.y = 0.7 + frameUp * 0.55;
        if (frameUp === 0) frame.visible = false;
        if (pouring < 1.4) { lidUp = Math.max(0, lidUp - dt * 2); hives[0].lid.position.set(-lidUp * 0.15, 0.87 + lidUp * 0.05, -lidUp * 0.42); hives[0].lid.rotation.x = -lidUp * 1.2; }
        if (pouring === 0) {
          lidUp = 0;
          jarCount++;
          filled = true;
          // the stand shows the last four jars
          if (jarCount > jarObjs.length) for (const o of jarObjs) o.j.visible = true;
        }
      }
      // the bees: out to a flower, hover there, home again (slow and few when calm)
      let near = 0;
      for (const b of bees) {
        const slow = calm > 0 ? 0.45 : 1;
        b.t -= dt;
        const p = b.m.position;
        if (b.phase === "in") {
          b.m.visible = false;
          if (b.t <= 0 && !(calm > 0 && b.hive === 0 && Math.random() < 0.7)) {
            b.phase = "out"; b.from.copy(hives[b.hive].door); b.to.copy(flowerAt()).add(new THREE.Vector3(0, 0.06, 0)); b.t = 0;
            p.copy(b.from);
            b.m.visible = true;
          } else if (b.t <= 0) b.t = 1 + Math.random() * 2;
        } else if (b.phase === "out" || b.phase === "home") {
          const target = b.phase === "out" ? b.to : hives[b.hive].door;
          const d = target.clone().sub(p);
          const dist = d.length();
          if (dist < 0.06) {
            if (b.phase === "out") { b.phase = "visit"; b.t = 1.5 + Math.random() * 2.5; }
            else { b.phase = "in"; b.t = 2 + Math.random() * 4; }
          } else {
            d.normalize();
            // a wiggly, bumbly flight
            const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(Math.sin(time * 7 + b.ph) * 0.35);
            const step = Math.min(dist, b.sp * slow * dt);
            p.addScaledVector(d, step).addScaledVector(side, step);
            p.y += Math.sin(time * 11 + b.ph) * dt * 0.25;
            b.m.rotation.y = Math.atan2(d.x, d.z);
          }
        } else {
          // hovering at the flower, then home
          p.x = b.to.x + Math.sin(time * 3 + b.ph) * 0.04;
          p.y = b.to.y + Math.sin(time * 5 + b.ph) * 0.02;
          p.z = b.to.z + Math.cos(time * 3 + b.ph) * 0.04;
          if (b.t <= 0) b.phase = "home";
        }
        // wings: a blur of beating
        const flap = Math.sin(time * 90 + b.ph) * 0.7;
        b.wings[0].rotation.z = 0.3 + flap;
        b.wings[1].rotation.z = -0.3 - flap;
        if (b.m.visible) near++;
      }
      buzzT -= dt;
      const buzz = near > 2 && buzzT <= 0;
      if (buzz) buzzT = 2.5 + Math.random() * 2;
      return { buzz, filled };
    },
  };
}
