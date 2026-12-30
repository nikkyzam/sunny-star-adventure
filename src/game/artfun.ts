/**
 * artfun.ts — two quieter treats:
 *  - an art corner: a wooden easel with a big canvas, a little table of paint pots and a sign. A kid
 *    paints on the canvas (paint.ts) and their picture stays up on the easel.
 *  - an apple orchard: three apple trees to shake. Apples drop and bounce onto the grass; a kid picks
 *    them up by walking over them and fills the wooden cart. The trees grow new apples.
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

export interface Easel {
  /** Where a kid stands to paint (in front of the canvas). */
  spot: THREE.Vector3;
  /** The middle of the canvas. */
  canvasAt: THREE.Vector3;
  /** Show this picture on the canvas. */
  show(picture: HTMLCanvasElement): void;
}

/** An easel at (x, z) on ground height y; its canvas faces +z. */
export function buildEasel(w: CastleWorld, x: number, z: number, y: number): Easel {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const wood = std(0xc08a52, 0.8), dark = std(0x8a5a32, 0.8);
  // three legs: two at the front leaning back, one behind
  for (const s of [-1, 1]) {
    const leg = put(g, new THREE.BoxGeometry(0.07, 2.0, 0.07), wood, s * 0.42, 0.98, 0.08);
    leg.rotation.set(-0.12, 0, s * -0.1);
  }
  const back = put(g, new THREE.BoxGeometry(0.07, 2.0, 0.07), wood, 0, 0.95, -0.45);
  back.rotation.x = 0.3;
  put(g, new THREE.BoxGeometry(1.1, 0.06, 0.16), dark, 0, 0.78, 0.17);   // the ledge the canvas sits on
  put(g, new THREE.BoxGeometry(0.06, 0.12, 0.1), dark, 0, 1.92, 0.0);    // the top clamp
  // the canvas: a white frame with the picture on its front
  const canvasG = new THREE.Group();
  canvasG.position.set(0, 1.32, 0.1);
  canvasG.rotation.x = -0.12;
  g.add(canvasG);
  put(canvasG, new THREE.BoxGeometry(1.0, 1.0, 0.05), std(0xf3ead8, 0.9), 0, 0, 0);
  const tex = new THREE.CanvasTexture(document.createElement("canvas"));
  tex.colorSpace = THREE.SRGBColorSpace;
  const picMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const pic = put(canvasG, new THREE.PlaneGeometry(0.92, 0.92), picMat, 0, 0, 0.027, false);
  pic.castShadow = false;
  // a little table with paint pots, a jar of brushes and a palette
  const tx = 1.25, tz = 0.25;
  put(g, new THREE.BoxGeometry(0.8, 0.05, 0.55), wood, tx, 0.62, tz);
  for (const [lx, lz] of [[-0.34, -0.22], [0.34, -0.22], [-0.34, 0.22], [0.34, 0.22]]) put(g, new THREE.BoxGeometry(0.05, 0.6, 0.05), dark, tx + lx, 0.3, tz + lz);
  [0xe84a5f, 0xffd93d, 0x2f80ed, 0x3fbf6b, 0x8a5cf6].forEach((c, i) => {
    put(g, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), std(0xffffff, 0.5), tx - 0.28 + i * 0.14, 0.7, tz - 0.12);
    put(g, new THREE.CylinderGeometry(0.052, 0.052, 0.01, 12), std(c, 0.4), tx - 0.28 + i * 0.14, 0.755, tz - 0.12, false);
  });
  put(g, new THREE.CylinderGeometry(0.06, 0.05, 0.16, 10), std(0xbfe6ff, 0.2, { transparent: true, opacity: 0.7 }), tx + 0.25, 0.73, tz + 0.12);
  for (let i = 0; i < 3; i++) {
    const b = put(g, new THREE.CylinderGeometry(0.01, 0.012, 0.3, 5), wood, tx + 0.24 + (i - 1) * 0.02, 0.85, tz + 0.12, false);
    b.rotation.z = (i - 1) * 0.2;
    put(g, new THREE.SphereGeometry(0.018, 6, 4), std([0xe84a5f, 0x3fbf6b, 0x2f80ed][i], 0.5), tx + 0.24 + (i - 1) * 0.05, 1.0, tz + 0.12, false);
  }
  const pal = put(g, new THREE.CylinderGeometry(0.16, 0.16, 0.015, 16), wood, tx - 0.05, 0.655, tz + 0.12, false);
  pal.scale.z = 0.75;
  [0xe84a5f, 0xffd93d, 0x2f80ed, 0x3fbf6b].forEach((c, i) => put(g, new THREE.SphereGeometry(0.03, 6, 4), std(c, 0.4), tx - 0.13 + i * 0.055, 0.665, tz + 0.12 + (i % 2) * 0.04, false).scale.y = 0.4);
  // the sign
  const post = put(g, new THREE.BoxGeometry(0.1, 1.4, 0.1), std(0x7a5230, 0.9), -1.3, 0.7, 0.4);
  post.castShadow = true;
  const board = signBoard("ART CORNER", "paint a picture 🎨", "#8a5cf6");
  board.position.set(-1.3, 1.3, 0.46);
  g.add(board);
  w.solids.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.2, topY: y + 2 });
  w.solids.push({ minX: x + tx - 0.42, maxX: x + tx + 0.42, minZ: z + tz - 0.3, maxZ: z + tz + 0.3, topY: y + 0.66 });
  w.solids.push({ minX: x - 1.36, maxX: x - 1.24, minZ: z + 0.34, maxZ: z + 0.46, topY: y + 1.4 });

  g.updateMatrixWorld(true);
  return {
    spot: new THREE.Vector3(x, y, z + 1.0),
    canvasAt: pic.localToWorld(new THREE.Vector3()),
    show: (picture) => {
      tex.image = picture;
      tex.needsUpdate = true;
      picMat.map = tex;
      picMat.needsUpdate = true;
    },
  };
}

interface Apple { m: THREE.Mesh; tree: number; on: boolean; vel: THREE.Vector3; ground: boolean; slot: THREE.Vector3 }

export interface Orchard {
  /** The trunks (ground height). */
  trees: THREE.Vector3[];
  /** The cart, and how many apples are in it. */
  cart: THREE.Vector3;
  inCart: number;
  /** Shake tree `i`: up to three apples drop. Returns how many fell. */
  shake(i: number): number;
  /** How many apples are on tree `i`. */
  onTree(i: number): number;
  /** Apples lying on the grass (for tests). */
  fallen(): number[][];
  /** Pick up any fallen apple a kid is standing by; returns how many were picked up. */
  pick(kids: THREE.Vector3[]): number;
  /** Put n apples in the cart. */
  fill(n: number): void;
}

/** Apple trees at `trees` on ground height y, with a cart. */
export function buildOrchard(w: CastleWorld, y: number, trees: [number, number][], cart: [number, number]): Orchard {
  const g = new THREE.Group();
  w.group.add(g);
  const bark = std(0x7a5230, 0.95), leafA = std(0x4caf50, 0.85, { flatShading: true }), leafB = std(0x3d9142, 0.85, { flatShading: true });
  const red = std(0xe8333c, 0.35), stalk = std(0x5a3a1e, 0.9), leafS = std(0x3fbf6b, 0.6);
  const appleGeo = new THREE.SphereGeometry(0.12, 12, 8);
  const makeApple = () => {
    const m = new THREE.Mesh(appleGeo, red);
    m.castShadow = true;
    m.scale.set(1, 0.92, 1);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.07, 4), stalk);
    s.position.y = 0.13;
    m.add(s);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), leafS);
    l.position.set(0.035, 0.14, 0);
    l.scale.set(1.4, 0.4, 0.8);
    m.add(l);
    g.add(m);
    return m;
  };
  const crowns: THREE.Group[] = [];
  const shakeT: number[] = [];
  const apples: Apple[] = [];
  const trunks: THREE.Vector3[] = [];
  trees.forEach(([tx, tz], i) => {
    trunks.push(new THREE.Vector3(tx, y, tz));
    put(g, new THREE.CylinderGeometry(0.16, 0.24, 1.8, 8), bark, tx, y + 0.9, tz);
    const crown = new THREE.Group();
    crown.position.set(tx, y + 1.8, tz);
    g.add(crown);
    crowns.push(crown);
    shakeT.push(9);
    for (const [cx, cy, cz, r] of [[0, 0.7, 0, 1.05], [0.7, 0.45, 0.2, 0.75], [-0.65, 0.5, -0.2, 0.8], [0.1, 0.5, 0.7, 0.7], [-0.1, 0.45, -0.7, 0.72]]) {
      put(crown, new THREE.IcosahedronGeometry(r, 1), cy > 0.6 ? leafA : leafB, cx, cy, cz);
    }
    // five apples peeping out of the leaves, low enough to see
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + i;
      const slot = new THREE.Vector3(Math.cos(a) * 1.0, 0.15 + (k % 2) * 0.35, Math.sin(a) * 1.0);
      const m = makeApple();
      crown.add(m);
      m.position.copy(slot);
      apples.push({ m, tree: i, on: true, vel: new THREE.Vector3(), ground: false, slot });
    }
    w.solids.push({ minX: tx - 0.25, maxX: tx + 0.25, minZ: tz - 0.25, maxZ: tz + 0.25, topY: y + 1.8 });
  });

  // a wooden cart with red wheels, and a sign
  const [cx, cz] = cart;
  const cg = new THREE.Group();
  cg.position.set(cx, y, cz);
  g.add(cg);
  const plank = std(0xc08a52, 0.85), wheel = std(0xe84a5f, 0.6);
  put(cg, new THREE.BoxGeometry(1.3, 0.08, 0.8), plank, 0, 0.55, 0);
  for (const s of [-1, 1]) {
    put(cg, new THREE.BoxGeometry(1.3, 0.3, 0.06), plank, 0, 0.72, s * 0.4);
    put(cg, new THREE.BoxGeometry(0.06, 0.3, 0.8), plank, s * 0.65, 0.72, 0);
    const wh = put(cg, new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14).rotateX(Math.PI / 2), wheel, 0.2, 0.32, s * 0.47);
    wh.castShadow = true;
    put(cg, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8).rotateX(Math.PI / 2), std(0xffd93d, 0.5), 0.2, 0.32, s * 0.52, false);
  }
  put(cg, new THREE.BoxGeometry(0.06, 0.5, 0.06), plank, -0.55, 0.3, 0);
  const handle = put(cg, new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6).rotateZ(Math.PI / 2), plank, -1.1, 0.6, 0.25, false);
  handle.rotation.y = 0.15;
  put(cg, new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6).rotateZ(Math.PI / 2), plank, -1.1, 0.6, -0.25, false).rotation.y = -0.15;
  const sign = signBoard("APPLES 🍎", "fill the cart!", "#c0392b");
  sign.scale.setScalar(0.7);
  sign.position.set(0, 1.12, 0.43);
  cg.add(sign);
  const cartApples: THREE.Mesh[] = [];
  for (let k = 0; k < 12; k++) {
    const m = makeApple();
    cg.add(m);
    // eight in the bottom layer, four heaped on top
    if (k < 8) m.position.set(-0.45 + (k % 4) * 0.3, 0.7, -0.17 + Math.floor(k / 4) * 0.34);
    else m.position.set(-0.3 + (k % 4) * 0.2, 0.9, 0);
    m.visible = false;
    cartApples.push(m);
  }
  w.solids.push({ minX: cx - 0.7, maxX: cx + 0.7, minZ: cz - 0.45, maxZ: cz + 0.45, topY: y + 0.9 });

  const groundY = y + 0.11;
  const tmp = new THREE.Vector3();
  let regrow = 0;
  const o: Orchard = {
    trees: trunks,
    cart: new THREE.Vector3(cx, y, cz),
    inCart: 0,
    shake: (i) => {
      shakeT[i] = 0;
      let n = 0;
      for (const a of apples) {
        if (a.tree !== i || !a.on || n >= 3) continue;
        // let go: from the crown into the world, with a little toss outward
        a.m.getWorldPosition(tmp);
        crowns[i].remove(a.m);
        g.add(a.m);
        a.m.position.copy(tmp);
        a.on = false;
        a.ground = false;
        const out = Math.atan2(tmp.z - trunks[i].z, tmp.x - trunks[i].x);
        a.vel.set(Math.cos(out) * 0.9, 0.5, Math.sin(out) * 0.9);
        n++;
      }
      return n;
    },
    onTree: (i) => apples.filter((a) => a.tree === i && a.on).length,
    fallen: () => apples.filter((a) => !a.on && a.m.visible).map((a) => a.m.position.toArray()),
    pick: (kids) => {
      let n = 0;
      for (const a of apples) {
        if (a.on || !a.m.visible || !a.ground) continue;
        if (kids.some((k) => Math.hypot(k.x - a.m.position.x, k.z - a.m.position.z) < 0.65 && Math.abs(k.y - y) < 1)) {
          a.m.visible = false;
          n++;
        }
      }
      return n;
    },
    fill: (n) => {
      o.inCart += n;
      cartApples.forEach((m, k) => { m.visible = k < Math.min(12, o.inCart); });
    },
  };

  w.anim.push((t, dt) => {
    crowns.forEach((c, i) => {
      shakeT[i] += dt;
      const k = Math.exp(-shakeT[i] * 3);
      c.rotation.z = Math.sin(shakeT[i] * 30) * 0.08 * k;
      c.rotation.x = Math.cos(shakeT[i] * 26) * 0.06 * k;
      c.position.x = trunks[i].x + Math.sin(t * 0.8 + i) * 0.01;
    });
    for (const a of apples) {
      if (a.on || a.ground || !a.m.visible) continue;
      a.vel.y -= 14 * dt;
      a.m.position.addScaledVector(a.vel, dt);
      a.m.rotation.x += dt * 6;
      if (a.m.position.y <= groundY) {
        a.m.position.y = groundY;
        if (a.vel.y < -1.5) { a.vel.y *= -0.35; a.vel.x *= 0.6; a.vel.z *= 0.6; }
        else { a.ground = true; a.m.rotation.set(0, a.m.rotation.y, 0.3); }
      }
    }
    // the trees slowly grow new apples (one every 15 s), so there's always more to shake
    regrow += dt;
    if (regrow > 15) {
      regrow = 0;
      for (const a of apples) {
        if (a.on || a.m.visible) continue;
        g.remove(a.m);
        crowns[a.tree].add(a.m);
        a.m.position.copy(a.slot);
        a.m.rotation.set(0, 0, 0);
        a.m.visible = true;
        a.on = true;
        a.ground = false;
        break;
      }
    }
  });
  return o;
}
