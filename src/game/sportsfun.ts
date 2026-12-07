/**
 * sportsfun.ts — games to play with the big beach balls:
 *  - a football goal with a white frame and a net that billows when the ball goes in.
 *  - a skittles alley: six red-striped skittles at the end of a wooden lane. Roll the ball down
 *    and knock them over; they stand back up on their own.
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

let netTex: THREE.CanvasTexture | null = null;
function netTexture(): THREE.CanvasTexture {
  if (netTex) return netTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, 64, 64);
  x.strokeStyle = "rgba(255,255,255,0.95)";
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, 1); x.lineTo(64, 1);
  x.moveTo(1, 0); x.lineTo(1, 64);
  x.stroke();
  netTex = new THREE.CanvasTexture(c);
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  netTex.colorSpace = THREE.SRGBColorSpace;
  return netTex;
}

export interface Goal {
  /** The middle of the goal line (ground height); the goal opens toward +x. */
  mouth: THREE.Vector3;
  /** The penalty spot in front of it. */
  spot: THREE.Vector3;
  /** Is a ball (its middle) inside the net? */
  inGoal(ball: THREE.Vector3): boolean;
  /** Billow the net. */
  bulge(): void;
}

/** A goal whose line is at x, centred on z, opening toward +x. */
export function buildGoal(w: CastleWorld, x: number, z: number, y: number): Goal {
  const W = 3.6, H = 1.9, D = 1.4;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  w.group.add(g);
  const white = std(0xffffff, 0.4);
  for (const s of [-1, 1]) {
    put(g, new THREE.CylinderGeometry(0.07, 0.07, H, 10), white, 0, H / 2, s * W / 2);
    // the frame's back corners slope down to the grass
    put(g, new THREE.CylinderGeometry(0.035, 0.035, D, 6).rotateZ(Math.PI / 2), white, -D / 2, 0.04, s * W / 2, false);
    const back = put(g, new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(D, H), 6), white, -D / 2, H / 2, s * W / 2, false);
    back.rotation.z = Math.atan2(D, H);
  }
  put(g, new THREE.CylinderGeometry(0.07, 0.07, W + 0.14, 10).rotateX(Math.PI / 2), white, 0, H, 0);
  put(g, new THREE.CylinderGeometry(0.035, 0.035, W, 6).rotateX(Math.PI / 2), white, -D, 0.04, 0, false);
  // the net: a sloping back and two sides
  const tex = netTexture();
  const mk = (rx: number, ry: number) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 }); };
  const net = new THREE.Group();
  g.add(net);
  {
    // from the crossbar down to the back bar on the grass
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute([0, H, -W / 2, 0, H, W / 2, -D, 0, W / 2, -D, 0, -W / 2], 3));
    const sl = Math.hypot(D, H) / 0.18;
    sg.setAttribute("uv", new THREE.Float32BufferAttribute([0, sl, W / 0.18, sl, W / 0.18, 0, 0, 0], 2));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    sg.computeVertexNormals();
    put(net, sg, mk(1, 1), 0, 0, 0, false);
  }
  for (const s of [-1, 1]) {
    const side = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, H), new THREE.Vector2(-D, 0)]);
    const sg = new THREE.ShapeGeometry(side);
    const uv = sg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.18, uv.getY(i) / 0.18);
    put(net, sg, mk(1, 1), 0, 0, s * W / 2, false);
  }
  // white lines: the goal box and the penalty spot
  const lineM = std(0xffffff, 0.9);
  const line = (lx: number, lz: number, lw: number, ld: number) => { const m = put(g, new THREE.PlaneGeometry(lw, ld).rotateX(-Math.PI / 2), lineM, lx, 0.02, lz, false); m.castShadow = false; };
  line(0, 0, 0.08, W + 3);
  line(1.6, -(W + 3) / 2, 3.2, 0.08);
  line(1.6, (W + 3) / 2, 3.2, 0.08);
  line(3.2, 0, 0.08, W + 3);
  const spotM = put(g, new THREE.CircleGeometry(0.16, 14).rotateX(-Math.PI / 2), lineM, 5.5, 0.02, 0, false);
  spotM.castShadow = false;
  // the frame and net keep the ball (and kids) out of the sides and back
  w.solids.push({ minX: x - D, maxX: x + 0.07, minZ: z - W / 2 - 0.1, maxZ: z - W / 2 + 0.02, topY: y + H });
  w.solids.push({ minX: x - D, maxX: x + 0.07, minZ: z + W / 2 - 0.02, maxZ: z + W / 2 + 0.1, topY: y + H });
  w.solids.push({ minX: x - D - 0.1, maxX: x - D + 0.15, minZ: z - W / 2, maxZ: z + W / 2, topY: y + H });

  let puff = 9;
  w.anim.push((_t, dt) => {
    puff += dt;
    const k = Math.exp(-puff * 3) * Math.sin(puff * 18);
    net.scale.set(1 + Math.max(0, k) * 0.35 + Math.exp(-puff * 4) * 0.25, 1, 1);
  });
  return {
    mouth: new THREE.Vector3(x, y, z),
    spot: new THREE.Vector3(x + 5.5, y, z),
    inGoal: (b) => b.x < x - 0.25 && b.x > x - D - 0.2 && Math.abs(b.z - z) < W / 2 && b.y < y + H,
    bulge: () => { puff = 0; },
  };
}

interface Pin { g: THREE.Group; home: THREE.Vector3; fall: number; dx: number; dz: number; down: boolean }

export interface Skittles {
  /** Where the ball starts (the far end of the lane), and the head skittle. */
  start: THREE.Vector3;
  head: THREE.Vector3;
  /** How many skittles are standing. */
  standing(): number;
  /** Where each skittle stands, and whether it's down (for tests). */
  pins(): { at: number[]; down: boolean }[];
  /**
   * Knock over any skittle a ball or a kid touches (and falling skittles knock their neighbours).
   * Returns how many fell this step, and whether a ball or a kid knocked one.
   */
  update(dt: number, balls: { pos: THREE.Vector3; vel: THREE.Vector3 }[], kids: THREE.Vector3[]): { fell: number; byBall: boolean; byKid: boolean };
  /** Stand them all back up. */
  reset(): void;
}

/** A skittles alley along x: the skittles near x0, the ball at x1, centred on z. */
export function buildSkittles(w: CastleWorld, x0: number, x1: number, z: number, y: number): Skittles {
  const dir = Math.sign(x1 - x0);
  const len = Math.abs(x1 - x0) + 1.6, mid = (x0 + x1) / 2;
  const g = new THREE.Group();
  g.position.set(0, y, 0);
  w.group.add(g);
  const wood = std(0xd9a066, 0.6), dark = std(0x8a5a32, 0.8);
  const lane = put(g, new THREE.BoxGeometry(len, 0.05, 2.0), wood, mid, 0.025, z);
  w.platforms.push({ kind: "box", x: mid, z, r: 0, hw: len / 2, hd: 1.0, topY: y + 0.05, spring: 0, baseX: mid, baseZ: z, dx: 0, dz: 0, mesh: lane, squashT: 0 });
  for (let i = 1; i < 6; i++) put(g, new THREE.BoxGeometry(len, 0.052, 0.015), dark, mid, 0.026, z - 1 + i * (2 / 6), false);
  // rounded bumpers down each side (just for looks: kids can step over them)
  for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(0.09, 0.09, len, 8).rotateZ(Math.PI / 2), std(0x2f80ed, 0.5), mid, 0.09, z + s * 1.05, false);
  // a padded backstop behind the skittles
  const bx = x0 - dir * 1.0;
  put(g, new THREE.BoxGeometry(0.25, 1.0, 2.6), dark, bx, 0.5, z);
  put(g, new THREE.BoxGeometry(0.1, 0.8, 2.3), std(0xe84a5f, 0.9), bx + dir * 0.15, 0.5, z, false);
  w.solids.push({ minX: bx - 0.13, maxX: bx + 0.13, minZ: z - 1.3, maxZ: z + 1.3, topY: y + 1 });
  // a throwing line and three arrows at the ball's end
  put(g, new THREE.BoxGeometry(0.06, 0.054, 2.0), std(0xffffff, 0.6), x1 - dir * 0.9, 0.027, z, false);
  for (const s of [-0.5, 0, 0.5]) {
    const a = put(g, new THREE.ConeGeometry(0.1, 0.26, 3).rotateZ(dir * Math.PI / 2), std(0xe84a5f, 0.6), x1 - dir * 2.3, 0.06, z + s, false);
    a.scale.y = 1;
  }

  // the skittles: a lathe-turned white body with two red stripes
  const prof = [[0, 0], [0.09, 0], [0.12, 0.12], [0.13, 0.28], [0.09, 0.45], [0.06, 0.53], [0.075, 0.62], [0.06, 0.7], [0, 0.72]].map(([r, h]) => new THREE.Vector2(r, h));
  const body = new THREE.LatheGeometry(prof, 14);
  const whiteM = std(0xffffff, 0.35), redM = std(0xe84a5f, 0.4);
  const ROWS = [[0], [-0.33, 0.33], [-0.66, 0, 0.66]];
  const pins: Pin[] = [];
  ROWS.forEach((row, ri) => {
    for (const oz of row) {
      const px = x0 + dir * (1.4 - ri * 0.55), pz = z + oz;
      const pg = new THREE.Group();
      pg.position.set(px, 0.05, pz);
      g.add(pg);
      put(pg, body, whiteM, 0, 0, 0);
      put(pg, new THREE.CylinderGeometry(0.073, 0.08, 0.04, 14), redM, 0, 0.52, 0, false);
      put(pg, new THREE.CylinderGeometry(0.068, 0.07, 0.03, 14), redM, 0, 0.58, 0, false);
      pins.push({ g: pg, home: pg.position.clone(), fall: 0, dx: 0, dz: 0, down: false });
    }
  });

  const axis = new THREE.Vector3();
  const topple = (p: Pin, dx: number, dz: number) => {
    const l = Math.hypot(dx, dz) || 1;
    p.dx = dx / l; p.dz = dz / l;
    p.down = true;
    p.fall = 0.001;
  };
  const sk: Skittles = {
    start: new THREE.Vector3(x1, y + 0.05, z),
    head: new THREE.Vector3(pins[0].home.x, y + 0.05, z),
    standing: () => pins.filter((p) => !p.down).length,
    pins: () => pins.map((p) => ({ at: [p.home.x, y, p.home.z], down: p.down })),
    update: (dt, balls, kids) => {
      let fell = 0, byBall = false, byKid = false;
      for (const p of pins) {
        if (p.down) continue;
        const hx = p.home.x, hz = p.home.z;
        for (const b of balls) {
          if (b.pos.y - 0.6 > y + 0.75 || Math.hypot(b.pos.x - hx, b.pos.z - hz) > 0.6 + 0.14) continue;
          const sp = Math.hypot(b.vel.x, b.vel.z);
          topple(p, (hx - b.pos.x) * 0.6 + (sp > 0.3 ? b.vel.x / sp : 0), (hz - b.pos.z) * 0.6 + (sp > 0.3 ? b.vel.z / sp : 0));
          fell++; byBall = true;
          break;
        }
        if (p.down) continue;
        for (const k of kids) {
          if (Math.abs(k.y - y) > 1 || Math.hypot(k.x - hx, k.z - hz) > 0.42) continue;
          topple(p, hx - k.x, hz - k.z);
          fell++;
          byKid = true;
          break;
        }
      }
      // a falling skittle knocks over the ones it falls onto
      for (const p of pins) {
        if (!p.down || p.fall < 0.35 || p.fall >= 1) continue;
        for (const q of pins) {
          if (q.down) continue;
          const ox = q.home.x - p.home.x, oz = q.home.z - p.home.z, d = Math.hypot(ox, oz);
          if (d < 0.75 && (ox * p.dx + oz * p.dz) / d > 0.5) { topple(q, p.dx + ox * 0.5, p.dz + oz * 0.5); fell++; }
        }
      }
      for (const p of pins) {
        if (!p.down || p.fall >= 1) continue;
        p.fall = Math.min(1, p.fall + dt * (1.5 + p.fall * 6));
        axis.set(p.dz, 0, -p.dx);
        p.g.quaternion.setFromAxisAngle(axis, p.fall * Math.PI / 2);
        p.g.position.set(p.home.x + p.dx * p.fall * 0.15, 0.05 + p.fall * 0.1, p.home.z + p.dz * p.fall * 0.15);
      }
      return { fell, byBall, byKid };
    },
    reset: () => {
      for (const p of pins) {
        p.down = false;
        p.fall = 0;
        p.g.quaternion.identity();
        p.g.position.copy(p.home);
      }
    },
  };
  return sk;
}
