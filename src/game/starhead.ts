/**
 * starhead.ts — the game's own heads. Every person in the game, child or grown-up, wears one: a
 * smooth round head with a face we draw ourselves (big friendly eyes that blink, fine brows, a
 * smile, rosy cheeks), a little nose, ears, and hair built here from simple soft shapes.
 *
 * (The free base bodies came with realistic grown-up faces that looked stiff and stern on children.
 * The bodies and their animations stay; the heads are ours.)
 *
 * A head is laid out round the old cartoon head's place — centre (0, 1.5, 0), radius 0.26 — so the
 * hats, glasses and crowns made for that head fit this one as they are. The owner scales and places
 * the whole group on its head bone.
 *
 * The face is a picture on a patch of the sphere just above the skin. Each mood (calm, blink, happy,
 * sad, talking) is its own picture, drawn once per kind of face and shared.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BlinkClock } from "./faces";
import { neutralShade } from "./realism";

export const HEAD_Y = 1.5, HEAD_R = 0.26;
export type Mood = "calm" | "happy" | "sad" | "talk";

/** Hair styles, by number (the first five are the dress-up screen's Short, Long, Buns, Buzz, Curly). */
export const HAIR_NAMES = ["short", "long", "buns", "buzz", "curly", "pigtails", "ponytail", "bob", "side", "balding", "bun"] as const;
export const EYE_COLOURS = [0x6b4428, 0x3b78c4, 0x3f9a5c, 0x8a5c32, 0x4a2f1e];

export interface StarLook {
  skin: number;
  hair: number;
  hairColor: number;
  /** Iris colour (default: picked from the skin and hair). */
  eye?: number;
  /** Lashes. */
  girl?: boolean;
  /** A grown-up's face: smaller eyes, stronger brows, less blush. */
  grown?: boolean;
  moustache?: boolean;
  /** No hair at all (under a head cloth or veil). */
  bare?: boolean;
}

// ── the face, drawn ─────────────────────────────────────────────────────
/** The patch of the sphere the face is drawn on: ±AZ round, from EL_TOP down to EL_BOT. */
const AZ = 0.98, EL_TOP = 0.86, EL_BOT = -0.84;
const SIZE = 384;

interface FaceKind { eye: number; brow: number; girl: boolean; grown: boolean; moustache: boolean; hair: number }

function css(hex: number, mul = 1, add = 0): string {
  const c = new THREE.Color(hex);
  const f = (v: number) => Math.round(THREE.MathUtils.clamp(v * mul + add, 0, 1) * 255);
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

function drawFace(k: FaceKind, mood: Mood | "blink"): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = SIZE;
  const c = cv.getContext("2d")!;
  const sx = SIZE / (2 * AZ), sy = SIZE / (EL_TOP - EL_BOT);
  const X = (az: number) => (az + AZ) * sx, Y = (el: number) => (EL_TOP - el) * sy;
  const grown = k.grown;
  const eyeEl = grown ? 0.07 : 0.03, eyeAz = grown ? 0.36 : 0.385;
  const rx = (grown ? 0.098 : 0.118) * sx, ry = (grown ? 0.128 : 0.168) * sy;
  const lash = "#2a1a17";
  c.lineCap = "round";
  c.lineJoin = "round";

  // rosy cheeks
  for (const s of [-1, 1]) {
    const bx = X(s * 0.6), by = Y(-0.24), br = 0.17 * sx;
    const g = c.createRadialGradient(bx, by, 0, bx, by, br);
    const a = (grown ? 0.2 : 0.36) * (mood === "happy" ? 1.35 : mood === "sad" ? 0.5 : 1);
    g.addColorStop(0, `rgba(255,92,110,${a})`);
    g.addColorStop(1, "rgba(255,92,110,0)");
    c.fillStyle = g;
    c.beginPath(); c.ellipse(bx, by, br, br * 0.72, 0, 0, Math.PI * 2); c.fill();
  }

  for (const s of [-1, 1]) {
    const ex = X(s * eyeAz), ey = Y(eyeEl);
    if (mood === "blink") {
      // shut: a soft curve with the lashes
      c.strokeStyle = lash; c.lineWidth = rx * 0.3;
      c.beginPath(); c.moveTo(ex - rx * 1.02, ey + ry * 0.1); c.quadraticCurveTo(ex, ey + ry * 0.55, ex + rx * 1.02, ey + ry * 0.1); c.stroke();
      if (k.girl) { c.lineWidth = rx * 0.17; for (const d of [0.2, 0.42]) { c.beginPath(); c.moveTo(ex + s * rx * 0.95, ey + ry * d); c.lineTo(ex + s * rx * 1.38, ey + ry * (d + 0.18)); c.stroke(); } }
    } else {
      // the white of the eye (a touch of it shows round the iris)
      c.fillStyle = "#fffdfa";
      c.beginPath(); c.ellipse(ex, ey, rx * 1.1, ry * 1.03, 0, 0, Math.PI * 2); c.fill();
      // the iris: dark at the top, the eye's colour glowing at the bottom
      const g = c.createLinearGradient(0, ey - ry, 0, ey + ry);
      g.addColorStop(0, css(k.eye, 0.62));
      g.addColorStop(0.45, css(k.eye, 1.15));
      g.addColorStop(1, css(k.eye, 1.7, 0.22));
      c.fillStyle = g;
      c.beginPath(); c.ellipse(ex, ey + ry * 0.02, rx * 1.02, ry * 0.98, 0, 0, Math.PI * 2); c.fill();
      // a soft dark rim, and the pupil
      c.strokeStyle = css(k.eye, 0.35); c.lineWidth = rx * 0.1;
      c.beginPath(); c.ellipse(ex, ey + ry * 0.02, rx * 0.97, ry * 0.93, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "rgba(24,14,14,0.92)";
      c.beginPath(); c.ellipse(ex, ey - ry * 0.02, rx * 0.4, ry * 0.42, 0, 0, Math.PI * 2); c.fill();
      // the shine: one big, one small
      const hi = mood === "sad" ? 0.75 : 1;
      c.fillStyle = "#ffffff";
      c.beginPath(); c.ellipse(ex - rx * 0.32, ey - ry * 0.4, rx * 0.34 * hi, ry * 0.26 * hi, -0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(ex + rx * 0.36, ey + ry * 0.42, rx * 0.16 * hi, 0, Math.PI * 2); c.fill();
      // the upper lid and lashes
      c.strokeStyle = lash; c.lineWidth = rx * (grown ? 0.24 : 0.3);
      c.beginPath(); c.ellipse(ex, ey, rx * 1.1, ry * 1.03, 0, Math.PI * 1.06, Math.PI * 1.94); c.stroke();
      if (k.girl) { c.lineWidth = rx * 0.17; for (const d of [-0.5, -0.22]) { c.beginPath(); c.moveTo(ex + s * rx * 1.02, ey + ry * d); c.lineTo(ex + s * rx * 1.42, ey + ry * (d - 0.3)); c.stroke(); } }
      if (mood === "sad") {
        // a heavy lower lid
        c.strokeStyle = "rgba(90,50,50,0.4)"; c.lineWidth = rx * 0.14;
        c.beginPath(); c.ellipse(ex, ey, rx * 1.12, ry * 1.04, 0, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
      }
    }
    // the brow
    const by = ey - ry * (grown ? 1.5 : 1.42), bw = rx * (grown ? 1.2 : 1.05);
    const tilt = mood === "sad" ? -0.3 : mood === "happy" ? 0.08 : 0;
    c.strokeStyle = css(k.brow, 0.8); c.lineWidth = rx * (grown ? 0.3 : 0.2);
    // (the inner end first: up in the middle when sad)
    const sad = mood === "sad";
    c.beginPath();
    c.moveTo(ex - s * bw, by + (sad ? -rx * 0.42 : rx * 0.12));
    c.quadraticCurveTo(ex, by - rx * (sad ? 0.1 : 0.42 + tilt), ex + s * bw, by + (sad ? rx * 0.34 : rx * 0.18));
    c.stroke();
  }

  // the mouth
  const mx = X(0), my = Y(grown ? -0.47 : -0.43), mw = (grown ? 0.15 : 0.14) * sx;
  c.strokeStyle = "#7a3b3f"; c.lineWidth = sx * 0.028;
  if (mood === "talk") {
    c.fillStyle = "#7c2f3a";
    c.beginPath(); c.ellipse(mx, my + sy * 0.01, mw * 0.56, sy * 0.062, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#ff8f9f";
    c.beginPath(); c.ellipse(mx, my + sy * 0.045, mw * 0.34, sy * 0.028, 0, 0, Math.PI * 2); c.fill();
  } else if (mood === "happy") {
    // a big open smile
    c.fillStyle = "#7c2f3a";
    c.beginPath(); c.moveTo(mx - mw * 1.15, my - sy * 0.03); c.quadraticCurveTo(mx, my + sy * 0.025, mx + mw * 1.15, my - sy * 0.03);
    c.bezierCurveTo(mx + mw * 1.0, my + sy * 0.15, mx - mw * 1.0, my + sy * 0.15, mx - mw * 1.15, my - sy * 0.03); c.fill();
    c.fillStyle = "#ff8f9f";
    c.beginPath(); c.ellipse(mx, my + sy * 0.075, mw * 0.5, sy * 0.032, 0, 0, Math.PI * 2); c.fill();
  } else if (mood === "sad") {
    c.beginPath(); c.moveTo(mx - mw * 0.7, my + sy * 0.035); c.quadraticCurveTo(mx, my - sy * 0.03, mx + mw * 0.7, my + sy * 0.035); c.stroke();
  } else {
    c.beginPath(); c.moveTo(mx - mw, my - sy * 0.022); c.quadraticCurveTo(mx, my + sy * 0.075, mx + mw, my - sy * 0.022); c.stroke();
    // dimples at the corners
    c.lineWidth = sx * 0.018;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(mx + s * mw * 1.08, my - sy * 0.045); c.lineTo(mx + s * mw * 1.16, my - sy * 0.015); c.stroke(); }
  }
  if (k.moustache) {
    // (a shade darker than the hair, so it shows on any skin: silver hair gives a silver moustache)
    c.fillStyle = css(k.hair, 0.72);
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(mx, my - sy * 0.16);
      // (a cheerful one: the ends turn up, so it never reads as a frown)
      c.bezierCurveTo(mx + s * mw * 0.6, my - sy * 0.2, mx + s * mw * 1.3, my - sy * 0.17, mx + s * mw * 1.6, my - sy * 0.15);
      c.bezierCurveTo(mx + s * mw * 1.2, my - sy * 0.085, mx + s * mw * 0.5, my - sy * 0.075, mx, my - sy * 0.095);
      c.fill();
    }
  }
  return cv;
}

const faceCache = new Map<string, THREE.CanvasTexture>();
function faceTexture(k: FaceKind, mood: Mood | "blink"): THREE.CanvasTexture {
  const key = `${k.eye}|${k.brow}|${k.girl ? 1 : 0}${k.grown ? 1 : 0}${k.moustache ? 1 : 0}|${k.hair}|${mood}`;
  let t = faceCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(drawFace(k, mood));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.userData.shared = true;
    faceCache.set(key, t);
  }
  return t;
}

// ── the shapes (shared by every head) ───────────────────────────────────
let skull: THREE.BufferGeometry | null = null, patch: THREE.BufferGeometry | null = null, extras: THREE.BufferGeometry | null = null;
const hairGeos = new Map<number, THREE.BufferGeometry | null>();
const shared = <T extends THREE.BufferGeometry>(g: T): T => { g.userData.shared = true; return g; };

function ball(r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 14): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
  g.scale(sx, sy, sz);
  g.translate(x, HEAD_Y + y, z);
  return g;
}
/** A cap of hair over the top and back of the head: `down` is how far it comes down (radians from
 *  the crown), `tilt` leans it back so the forehead shows and the nape is covered. */
function cap(r: number, down: number, tilt: number, sy = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 30, 16, 0, Math.PI * 2, 0, down);
  g.scale(1, sy, 1);
  g.rotateX(-tilt);
  g.translate(0, HEAD_Y, 0);
  return g;
}
/** A fringe: soft locks lying on the forehead, swept to one side. */
function fringe(R: number, sweep = 1): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const n = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1);
  for (const [az, el, w, h, roll] of [[-0.66, 0.74, 0.1, 0.085, 0.5], [-0.24, 0.9, 0.12, 0.095, 0.2], [0.24, 0.88, 0.125, 0.1, -0.15], [0.68, 0.72, 0.105, 0.09, -0.5]] as const) {
    const a = az * sweep;
    n.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
    const g = new THREE.SphereGeometry(1, 12, 9);
    g.scale(w, h, 0.03);
    g.rotateZ(roll * sweep);
    q.setFromUnitVectors(Z, n);
    g.applyMatrix4(m.makeRotationFromQuaternion(q));
    g.translate(n.x * R, HEAD_Y + n.y * R, n.z * R);
    out.push(g);
  }
  return out;
}
function hairGeo(style: number): THREE.BufferGeometry | null {
  const id = ((style % HAIR_NAMES.length) + HAIR_NAMES.length) % HAIR_NAMES.length;
  if (hairGeos.has(id)) return hairGeos.get(id)!;
  const R = HEAD_R;
  const parts: THREE.BufferGeometry[] = [];
  const name = HAIR_NAMES[id];
  switch (name) {
    case "short":
      parts.push(cap(R * 1.07, 1.5, 0.52), ...fringe(R * 1.02));
      break;
    case "long":
      parts.push(cap(R * 1.08, 1.55, 0.5), ...fringe(R * 1.02),
        ball(R, 0, -0.2, -0.07, 0.98, 1.25, 0.62, 18),                       // down the back to the shoulders
        ball(0.075, -R * 0.93, -0.2, 0.0, 0.8, 2.5, 1.2), ball(0.075, R * 0.93, -0.2, 0.0, 0.8, 2.5, 1.2));
      break;
    case "buns":
      parts.push(cap(R * 1.07, 1.52, 0.5), ...fringe(R * 1.02), ball(0.105, -0.19, 0.25, -0.04), ball(0.105, 0.19, 0.25, -0.04));
      break;
    case "buzz":
      parts.push(cap(R * 1.03, 1.42, 0.48));
      break;
    case "curly": {
      parts.push(cap(R * 1.05, 1.5, 0.5));
      // soft curls all over
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 46; i++) {
        const u = rnd(), v = rnd();
        const th = Math.acos(1 - u * 1.25), ph = v * Math.PI * 2;      // down to a little under the equator
        let x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        // lean the whole mop back like the cap
        const t = -0.42, y2 = y * Math.cos(t) - z * Math.sin(t) * -1, z2 = z * Math.cos(t) + y * Math.sin(t);
        y = y2; z = z2;
        if (z > 0.55 && y < 0.62) continue; // not over the face
        x *= R * 1.1; y *= R * 1.1; z *= R * 1.1;
        parts.push(ball(0.062 + rnd() * 0.022, x, y, z, 1, 1, 1, 9));
      }
      break;
    }
    case "pigtails":
      parts.push(cap(R * 1.07, 1.52, 0.5), ...fringe(R * 1.02, -1),
        ball(0.085, -0.27, -0.08, -0.05, 1, 1.5, 1), ball(0.085, 0.27, -0.08, -0.05, 1, 1.5, 1),
        ball(0.04, -0.26, 0.04, -0.05), ball(0.04, 0.26, 0.04, -0.05));
      break;
    case "ponytail":
      parts.push(cap(R * 1.07, 1.5, 0.52), ...fringe(R * 1.02), ball(0.05, 0, 0.14, -0.27), ball(0.09, 0, -0.03, -0.33, 0.9, 1.9, 0.85));
      break;
    case "bob":
      parts.push(cap(R * 1.09, 1.62, 0.5), ...fringe(R * 1.02, -1),
        ball(R, 0, -0.07, -0.05, 1.07, 0.95, 0.78, 18),
        ball(0.08, -R * 0.97, -0.1, 0.02, 0.75, 1.9, 1.3), ball(0.08, R * 0.97, -0.1, 0.02, 0.75, 1.9, 1.3));
      break;
    case "side":
      // neat, parted and combed over (a grown-up's cut)
      parts.push(cap(R * 1.06, 1.5, 0.6), ...fringe(R * 1.035, 1).slice(1, 3), ball(0.1, 0.1, 0.235, 0.06, 1.5, 0.5, 1.1));
      break;
    case "balding": {
      // hair round the sides and back only
      const ring = new THREE.SphereGeometry(R * 1.05, 30, 12, 0, Math.PI * 2, 0.95, 0.95);
      ring.rotateX(-0.42);
      ring.translate(0, HEAD_Y, 0);
      parts.push(ring);
      break;
    }
    case "bun":
      // swept back into a bun (grandmas and teachers)
      parts.push(cap(R * 1.06, 1.5, 0.55), ball(0.2, 0, 0.19, 0.08, 1.15, 0.4, 0.7), ball(0.105, 0, 0.2, -0.24));
      break;
  }
  for (const g of parts) g.deleteAttribute("uv");
  const merged = mergeGeometries(parts, false);
  if (merged) shared(merged);
  for (const g of parts) g.dispose();
  hairGeos.set(id, merged ?? null);
  return merged ?? null;
}

function shapes(): { skull: THREE.BufferGeometry; patch: THREE.BufferGeometry; extras: THREE.BufferGeometry } {
  if (!skull) {
    const g = new THREE.SphereGeometry(HEAD_R, 40, 30);
    // a soft jaw: a little narrower low down, a little fuller at the cheeks
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / HEAD_R;
      const f = y < 0 ? 1 + 0.05 * Math.sin(Math.PI * Math.min(1, -y * 1.4)) - 0.1 * Math.max(0, -y - 0.55) : 1;
      p.setX(i, p.getX(i) * f);
      p.setZ(i, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    g.translate(0, HEAD_Y, 0);
    skull = shared(g);
    // the face's patch, just above the skin (matching the skull's shape there)
    const f = new THREE.SphereGeometry(HEAD_R * 1.012, 28, 24, Math.PI / 2 - AZ, 2 * AZ, Math.PI / 2 - EL_TOP, EL_TOP - EL_BOT);
    const fp = f.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i) / (HEAD_R * 1.012);
      const k = y < 0 ? 1 + 0.05 * Math.sin(Math.PI * Math.min(1, -y * 1.4)) - 0.1 * Math.max(0, -y - 0.55) : 1;
      fp.setX(i, fp.getX(i) * k);
      fp.setZ(i, fp.getZ(i) * k);
    }
    f.translate(0, HEAD_Y, 0);
    patch = shared(f);
    // ears and a little nose
    const bits = [ball(0.05, -HEAD_R * 0.985, -0.035, -0.01, 0.5, 1, 0.8), ball(0.05, HEAD_R * 0.985, -0.035, -0.01, 0.5, 1, 0.8),
      ball(0.021, 0, -0.052, HEAD_R * 0.992, 1.05, 0.8, 0.6, 12)];
    for (const b of bits) b.deleteAttribute("uv");
    extras = shared(mergeGeometries(bits, false)!);
  }
  return { skull: skull!, patch: patch!, extras: extras! };
}

/** Pick an eye colour that suits (darker skin and hair: mostly brown eyes). */
export function eyeFor(skin: number, hairColor: number, seed = 0): number {
  const s = new THREE.Color(skin), h = new THREE.Color(hairColor);
  const lightSkin = s.r + s.g + s.b > 1.9, darkHair = h.r + h.g + h.b < 0.9;
  if (!lightSkin) return EYE_COLOURS[seed % 3 === 0 ? 4 : 0];
  if (darkHair) return EYE_COLOURS[[0, 3, 0, 1][seed % 4]];
  return EYE_COLOURS[[1, 2, 3, 0, 1][seed % 5]];
}

export class StarHead {
  /** Head, face and hair (laid out round the old cartoon head: centre (0, 1.5, 0), radius 0.26). */
  readonly group = new THREE.Group();
  private readonly clock = new BlinkClock();
  private readonly faceMat: THREE.MeshStandardMaterial;
  private readonly kind: FaceKind;
  private readonly hairMesh: THREE.Mesh | null = null;
  /** How they feel (until told otherwise), and a passing look on top of it (for a few seconds). */
  private base: Mood = "calm";
  private mood: Mood = "calm";
  private moodFor = 0;
  private talkT = 0;
  private talkFor = 0;
  private shown = "";
  shut = 0;
  get blinks(): number { return this.clock.blinks; }

  constructor(look: StarLook, skinMat: THREE.Material, hairMat: THREE.Material, owned: THREE.Material[]) {
    const s = shapes();
    this.group.name = "starHead";
    const head = new THREE.Mesh(s.skull, skinMat);
    head.castShadow = true;
    head.name = "starSkull";
    const bits = new THREE.Mesh(s.extras, skinMat);
    bits.castShadow = false;
    this.kind = { eye: look.eye ?? eyeFor(look.skin, look.hairColor), brow: look.hairColor, girl: !!look.girl, grown: !!look.grown, moustache: !!look.moustache, hair: look.hairColor };
    // (brows: the hair colour, softened toward dark so fair brows still show)
    const b = new THREE.Color(look.hairColor);
    if (b.r + b.g + b.b > 1.6) b.multiplyScalar(0.62);
    this.kind.brow = b.getHex();
    this.faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(this.kind, "calm"), transparent: true, depthWrite: false, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.faceMat.name = "starFace";
    // eyes stay bright and white: no blue-green light from the sky and the grass, and a little light
    // of their own, so they still sparkle in the shade of a hat
    neutralShade(this.faceMat);
    this.faceMat.emissive.setHex(0xffffff);
    this.faceMat.emissiveIntensity = 0.3;
    this.faceMat.emissiveMap = this.faceMat.map;
    owned.push(this.faceMat);
    const face = new THREE.Mesh(s.patch, this.faceMat);
    face.name = "starFace";
    face.renderOrder = 2;
    this.group.add(head, bits, face);
    const hg = look.bare ? null : hairGeo(look.hair);
    if (hg) {
      this.hairMesh = new THREE.Mesh(hg, hairMat);
      this.hairMesh.castShadow = true;
      this.hairMesh.name = "starHair";
      this.group.add(this.hairMesh);
    }
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  /** Show a mood for a while (seconds; 0 = until changed). */
  feel(mood: Mood, secs = 0): void {
    // (talking moves the mouth for a while: whatever they feel shows between the words)
    if (mood === "talk") { this.talkFor = secs > 0 ? secs : 2.5; return; }
    if (secs > 0) { this.mood = mood; this.moodFor = secs; }
    else { this.base = mood; if (this.moodFor <= 0) this.mood = mood; }
  }
  /** What shows on the face (not counting a moving mouth). */
  get feeling(): Mood { return this.mood; }
  get talking(): boolean { return this.talkFor > 0; }
  /** Hide the hair (under a hat that covers the whole head). */
  set hairShown(on: boolean) { if (this.hairMesh) this.hairMesh.visible = on; }

  update(dt: number): void {
    if (this.moodFor > 0) { this.moodFor -= dt; if (this.moodFor <= 0) this.mood = this.base; }
    this.shut = this.clock.step(dt);
    let want: Mood | "blink" = this.mood;
    if (this.talkFor > 0) {
      // the mouth opens and shuts while talking
      this.talkFor -= dt;
      this.talkT += dt;
      if (Math.sin(this.talkT * 13) > -0.1) want = "talk";
    }
    if (this.shut > 0.5) want = "blink";
    if (want !== this.shown) {
      this.shown = want;
      this.faceMat.map = this.faceMat.emissiveMap = faceTexture(this.kind, want);
    }
  }
}

// ── taking the old head off a body ──────────────────────────────────────
const headlessCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/**
 * The same mesh without its head: every triangle whose corners are all moved most by the head bone
 * (or a bone under it) is left out. The neck stays. Shares the original's vertex data.
 */
export function headless(mesh: THREE.SkinnedMesh, headBone = "Head", smooth = false): THREE.BufferGeometry {
  const src = mesh.geometry;
  const hit = headlessCache.get(src);
  if (hit) return hit;
  const bones = mesh.skeleton.bones;
  const isHead = bones.map((b) => { for (let o: THREE.Object3D | null = b; o; o = o.parent) if (o.name === headBone) return true; return false; });
  const si = src.getAttribute("skinIndex"), sw = src.getAttribute("skinWeight"), n = src.getAttribute("position").count;
  const head = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    head[i] = isHead[best] ? 1 : 0;
  }
  const old = src.index ? Array.from(src.index.array as ArrayLike<number>) : Array.from({ length: n }, (_, i) => i);
  const keep: number[] = [];
  for (let i = 0; i + 2 < old.length; i += 3) if (!(head[old[i]] && head[old[i + 1]] && head[old[i + 2]])) keep.push(old[i], old[i + 1], old[i + 2]);
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) out.setAttribute(name, src.getAttribute(name));
  out.setIndex(keep);
  out.morphAttributes = src.morphAttributes;
  out.morphTargetsRelative = src.morphTargetsRelative;
  if (src.boundingBox) out.boundingBox = src.boundingBox.clone();
  if (src.boundingSphere) out.boundingSphere = src.boundingSphere.clone();
  if (smooth) out.setAttribute("normal", smoothNormals(src, keep));
  out.userData.shared = true;
  headlessCache.set(src, out);
  headlessCache.set(out, out);
  return out;
}

/**
 * Rounded shading for a body modelled in flat facets: at each corner, the average of the faces that
 * meet there, leaving out any that turn away sharply (a hem, the edge of a sleeve), which stay crisp.
 */
function smoothNormals(src: THREE.BufferGeometry, index: number[]): THREE.BufferAttribute {
  const pos = src.getAttribute("position"), old = src.getAttribute("normal"), n = pos.count;
  const out = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), own = new THREE.Vector3(), sum = new THREE.Vector3();
  const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
  const cell = Math.max(1e-6, box.getSize(a).length() * 1e-4);
  const keyOf = (i: number) => `${Math.round(pos.getX(i) / cell)},${Math.round(pos.getY(i) / cell)},${Math.round(pos.getZ(i) / cell)}`;
  const meet = new Map<string, THREE.Vector3[]>();
  for (let t = 0; t + 2 < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, j); c.fromBufferAttribute(pos, k);
    f.crossVectors(e.subVectors(b, a), c.sub(a)); // (its length is the face's size: big faces count for more)
    if (f.lengthSq() < 1e-20) continue;
    for (const v of [i, j, k]) { const key = keyOf(v); const list = meet.get(key); if (list) list.push(f.clone()); else meet.set(key, [f.clone()]); }
  }
  for (let i = 0; i < n; i++) {
    own.fromBufferAttribute(old, i).normalize();
    sum.set(0, 0, 0);
    for (const face of meet.get(keyOf(i)) ?? []) if (face.dot(own) > 0.35 * face.length()) sum.add(face);
    if (sum.lengthSq() < 1e-20) sum.copy(own);
    sum.normalize();
    out[i * 3] = sum.x; out[i * 3 + 1] = sum.y; out[i * 3 + 2] = sum.z;
  }
  return new THREE.BufferAttribute(out, 3);
}
