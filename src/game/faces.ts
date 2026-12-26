/**
 * faces.ts — the touches that make a character look like a living child rather than a mannequin.
 *
 * - childFace: the kids' base bodies have a grown-up's face. Reshape it once, in its rest pose,
 *   the way children's faces differ: bigger eyes, a smaller nose, a shorter chin, fuller cheeks
 *   and lighter, thinner eyebrows. The eyes and brows are separate meshes and get the same warp,
 *   so they stay in their sockets.
 * - relaxHands: the animations never move the fingers, so they stay straight and spread like a
 *   shop dummy's. Curl them gently toward the palm, the way a resting hand hangs.
 * - Blink: every few seconds the eyes close for a moment (sometimes twice).
 *     Kids: the eye is a painted patch; squashing its picture to a thin line and tinting it to the
 *     skin's tone reads as a closed eyelid.
 *     Grown-ups: their eyes are little dark ovals; flattening them to a line closes them.
 */

import * as THREE from "three";
import { neutralShade } from "./realism";

const V = () => new THREE.Vector3();
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Each vertex's skin weight for the bone called `name`. */
function boneWeight(mesh: THREE.SkinnedMesh, name: string): Float32Array {
  const geo = mesh.geometry, si = geo.getAttribute("skinIndex"), sw = geo.getAttribute("skinWeight");
  const out = new Float32Array(geo.getAttribute("position").count);
  const idx = mesh.skeleton.bones.findIndex((b) => b.name === name);
  if (idx < 0 || !si || !sw) return out;
  for (let i = 0; i < out.length; i++) for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === idx) out[i] += sw.getComponent(i, k);
  return out;
}

export interface FaceInfo {
  /** How far apart the eyes are (model units). */
  ied: number;
  /** Where each eye is painted in the skin picture (UV centre and a radius taking in the lids). */
  eyeUV: { u: number; v: number; r: number }[];
}

/**
 * Give a kid's body a child's face (see the top of this file). `scene` is the body file's scene in
 * its rest pose; `body` its skin mesh. Changes the shared geometry: call once per body file,
 * before its normals are worked out.
 */
export function childFace(scene: THREE.Object3D, body: THREE.SkinnedMesh): FaceInfo | null {
  scene.updateMatrixWorld(true);
  let eyes: THREE.SkinnedMesh | null = null, brows: THREE.SkinnedMesh | null = null;
  scene.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh) || o === body) return;
    const n = (o.material as THREE.Material).name;
    if (/Eye/i.test(n)) eyes = o;
    else if (/Hair/i.test(n) || /brow/i.test(o.name)) brows = o;
  });
  const head = scene.getObjectByName("Head"), neck = scene.getObjectByName("neck_01");
  if (!eyes || !head || !neck) return null;
  const E = eyes as THREE.SkinnedMesh;

  // the head's own frame: up the neck, forward toward the eyes
  const H = head.getWorldPosition(V());
  const up = H.clone().sub(neck.getWorldPosition(V())).normalize();
  const epos = E.geometry.getAttribute("position");
  const world = (m: THREE.Object3D, a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => V().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
  const mid = V();
  for (let i = 0; i < epos.count; i++) mid.add(world(E, epos, i));
  mid.divideScalar(Math.max(1, epos.count));
  const fwd = mid.clone().sub(H);
  fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  const side = V().crossVectors(up, fwd).normalize();
  const coords = (p: THREE.Vector3) => { const r = p.clone().sub(H); return { u: r.dot(up), s: r.dot(side), f: r.dot(fwd) }; };
  const back = (u: number, s: number, f: number) => H.clone().addScaledVector(up, u).addScaledVector(side, s).addScaledVector(fwd, f);

  // the two eyes (split left and right of the middle of the face)
  const eye = [{ u: 0, s: 0, f: 0, n: 0 }, { u: 0, s: 0, f: 0, n: 0 }];
  const ms = coords(mid).s;
  for (let i = 0; i < epos.count; i++) {
    const c = coords(world(E, epos, i));
    const e = eye[c.s < ms ? 0 : 1];
    e.u += c.u; e.s += c.s; e.f += c.f; e.n++;
  }
  if (!eye[0].n || !eye[1].n) return null;
  for (const e of eye) { e.u /= e.n; e.s /= e.n; e.f /= e.n; }
  const ied = Math.abs(eye[1].s - eye[0].s);
  if (!(ied > 1e-5)) return null;
  const eyeU = (eye[0].u + eye[1].u) / 2, eyeF = (eye[0].f + eye[1].f) / 2;

  // the tip of the nose: the furthest-forward point of the face between the eyes and the mouth
  const bpos = body.geometry.getAttribute("position");
  const hw = boneWeight(body, "Head");
  let tip: { u: number; s: number; f: number } | null = null;
  for (let i = 0; i < bpos.count; i++) {
    if (hw[i] < 0.9) continue;
    const c = coords(world(body, bpos, i));
    if (Math.abs(c.s - ms) > 0.3 * ied || c.u > eyeU - 0.15 * ied || c.u < eyeU - 1.0 * ied) continue;
    if (!tip || c.f > tip.f) tip = c;
  }

  // where the eyes are painted in the skin picture: the grown-up face has dark eye make-up there
  const buv = body.geometry.getAttribute("uv");
  const eyeUV: FaceInfo["eyeUV"] = [];
  if (buv) {
    for (const e of eye) {
      let best = -1, bd = Infinity;
      const ring: number[] = [];
      for (let i = 0; i < bpos.count; i++) {
        if (hw[i] < 0.9) continue;
        const c = coords(world(body, bpos, i));
        if (c.f < eyeF - 0.5 * ied) continue;
        const d = Math.hypot(c.u - e.u, c.s - e.s);
        if (d < bd) { bd = d; best = i; }
        if (d > 0.5 * ied && d < 0.62 * ied) ring.push(i);
      }
      if (best < 0 || !ring.length) continue;
      const u = buv.getX(best), v = buv.getY(best);
      const r = ring.reduce((a, i) => a + Math.hypot(buv.getX(i) - u, buv.getY(i) - v), 0) / ring.length;
      eyeUV.push({ u, v, r });
    }
  }

  const R_EYE = 0.75 * ied, GROW = 0.22;
  const warp = (p: THREE.Vector3, w: number, isBrow: boolean): THREE.Vector3 => {
    let { u, s, f } = coords(p);
    // only the face (the front of the head), never the back of it
    const front = smooth((f - (eyeF - 0.8 * ied)) / (0.45 * ied)) * w;
    if (front <= 0) return p;
    // bigger eyes: everything near each eye spreads out from its middle (across the face, not deeper)
    for (const e of eye) {
      const du = u - e.u, ds = s - e.s, d = Math.hypot(du, ds);
      if (d >= R_EYE) continue;
      const k = 1 + GROW * (1 - smooth(d / R_EYE)) * front;
      u = e.u + du * k;
      s = e.s + ds * k;
    }
    // a shorter chin and jaw (the lower face is what grows most from child to grown-up)
    if (u < eyeU) {
      const jaw = smooth((f - (eyeF - 1.6 * ied)) / (1.2 * ied)) * w;
      u = eyeU + (u - eyeU) * (1 - 0.19 * jaw);
      // ...and a rounder, wider lower face
      s = ms + (s - ms) * (1 + 0.06 * jaw * smooth((eyeU - u) / (0.5 * ied)));
    }
    // a smaller, less pointed nose
    if (tip) {
      const d = Math.hypot(u - tip.u, s - tip.s, f - tip.f), r = 0.6 * ied;
      const base = tip.f - 0.45 * ied;
      if (d < r && f > base) f -= (f - base) * 0.38 * (1 - smooth(d / r)) * front;
    }
    // fuller cheeks
    for (const e of eye) {
      const cu = e.u - 0.62 * ied, cs = ms + (e.s - ms) * 1.15;
      const d = Math.hypot(u - cu, s - cs), r = 0.62 * ied;
      if (d < r && !isBrow) f += 0.09 * ied * (1 - smooth(d / r)) * front;
    }
    return back(u, s, f);
  };

  const apply = (mesh: THREE.SkinnedMesh, weights: Float32Array | null, isBrow: boolean) => {
    const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const inv = mesh.matrixWorld.clone().invert();
    // brows: thinner (each brow narrows toward its own middle line) and raised a touch. (The same
    // mesh holds the eyelashes, at eye height: they're left as they are.)
    const isBrowVert = (c: { u: number }) => c.u > eyeU + 0.2 * ied;
    let browU = [0, 0], browF = [0, 0], browN = [0, 0];
    if (isBrow) {
      for (let i = 0; i < pos.count; i++) { const c = coords(world(mesh, pos, i)); if (!isBrowVert(c)) continue; const k = c.s < ms ? 0 : 1; browU[k] += c.u; browF[k] += c.f; browN[k]++; }
      browU = browU.map((v, k) => v / Math.max(1, browN[k]));
      browF = browF.map((v, k) => v / Math.max(1, browN[k]));
    }
    const moved: THREE.Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      let p = world(mesh, pos, i);
      if (isBrow) {
        const c = coords(p), k = c.s < ms ? 0 : 1;
        // (and flatter: some brows stand off the skin like little slabs)
        if (isBrowVert(c) && browN[k]) p = back(browU[k] + (c.u - browU[k]) * 0.5 + 0.05 * ied, c.s, browF[k] + (c.f - browF[k]) * 0.5);
        // the lashes: shorter, with no grown-up "wing" at the outer corner
        else if (!isBrowVert(c)) { const e = eye[k]; p = back(e.u + (c.u - e.u) * 0.94, e.s + (c.s - e.s) * 0.86, c.f); }
      }
      moved.push(warp(p, weights ? weights[i] : 1, isBrow).applyMatrix4(inv));
    }
    // (written in place: the body's caller keeps using this attribute)
    moved.forEach((p, i) => pos.setXYZ(i, p.x, p.y, p.z));
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  };
  apply(body, hw, false);
  // a child's neck is short and sturdy next to a grown-up's long, slim one: thicken it
  const nw = boneWeight(body, "neck_01");
  const N0 = neck.getWorldPosition(V());
  const inv = body.matrixWorld.clone().invert();
  for (let i = 0; i < bpos.count; i++) {
    if (nw[i] < 0.05) continue;
    const p = world(body, bpos, i);
    const r = p.clone().sub(N0);
    const along = r.dot(up);
    const out = r.addScaledVector(up, -along);
    p.addScaledVector(out, 0.14 * Math.min(1, nw[i] * 1.4));
    p.applyMatrix4(inv);
    bpos.setXYZ(i, p.x, p.y, p.z);
  }
  apply(E, null, false);
  if (brows) apply(brows, null, true);
  return { ied, eyeUV };
}

/** Curl the fingers (and the thumb a little) toward the palm, as a resting hand does. */
export function relaxHands(bones: Map<string, THREE.Object3D>, root: THREE.Object3D, curl = 1): void {
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const turn = (bone: THREE.Object3D, axis: THREE.Vector3, angle: number) => {
    // rotate in world space, keeping children attached
    const w = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(q.setFromAxisAngle(axis, angle));
    const parent = bone.parent ? bone.parent.getWorldQuaternion(pq) : pq.identity();
    bone.quaternion.copy(parent.invert().multiply(w));
    bone.updateMatrixWorld(true);
  };
  const at = (n: string) => bones.get(n)?.getWorldPosition(V()) ?? null;
  root.updateMatrixWorld(true);
  for (const sd of ["l", "r"]) {
    const hand = at(`hand_${sd}`), midF = at(`middle_01_${sd}`), idx = at(`index_01_${sd}`), pk = at(`pinky_01_${sd}`), th = at(`thumb_02_${sd}`);
    if (!hand || !midF || !idx || !pk || !th) continue;
    const dir = midF.clone().sub(hand).normalize();
    const across = idx.clone().sub(pk);
    across.addScaledVector(dir, -across.dot(dir)).normalize();
    // the palm is on the thumb's side of the flat of the fingers
    const palm = th.clone().sub(hand);
    palm.addScaledVector(dir, -palm.dot(dir)).addScaledVector(across, -palm.dot(across));
    if (palm.lengthSq() < 1e-12) continue;
    palm.normalize();
    ["index", "middle", "ring", "pinky"].forEach((f, fi) => {
      for (let j = 1; j <= 3; j++) {
        const b = bones.get(`${f}_0${j}_${sd}`);
        const next = bones.get(j < 3 ? `${f}_0${j + 1}_${sd}` : `${f}_04_leaf_${sd}`);
        if (!b) continue;
        const bp = b.getWorldPosition(V());
        const d = next ? next.getWorldPosition(V()).sub(bp).normalize() : dir.clone();
        const axis = V().crossVectors(d, palm);
        if (axis.lengthSq() < 1e-12) continue;
        // the little finger curls most, the pointing finger least
        turn(b, axis.normalize(), [0.3, 0.5, 0.35][j - 1] * (0.75 + fi * 0.17) * curl);
      }
    });
    for (const j of [2, 3]) {
      const b = bones.get(`thumb_0${j}_${sd}`);
      const next = bones.get(j < 3 ? `thumb_0${j + 1}_${sd}` : `thumb_04_leaf_${sd}`);
      if (!b || !next) continue;
      const d = next.getWorldPosition(V()).sub(b.getWorldPosition(V())).normalize();
      const axis = V().crossVectors(d, palm);
      if (axis.lengthSq() < 1e-12) continue;
      turn(b, axis.normalize(), 0.22 * curl);
    }
  }
}

/** When to blink: every 2–6 s, now and then twice in a row. Returns how closed the eyes are (0–1). */
export class BlinkClock {
  private t = 0;
  private next = 0.5 + Math.random() * 4;
  private twice = false;
  private readonly LEN = 0.17;
  /** This blink has been on screen for at least one frame. */
  private shown = false;
  /** Blinks so far (for tests). */
  blinks = 0;

  step(dt: number): number {
    this.t += dt;
    if (this.t < this.next) return 0;
    const p = (this.t - this.next) / this.LEN;
    if (!this.shown) {
      this.shown = true;
      this.blinks++;
      // on a slow device one frame can be longer than a whole blink: show it shut for that frame
      if (p >= 1) return 1;
    }
    if (p >= 1) {
      this.t = 0;
      this.shown = false;
      this.twice = !this.twice && Math.random() < 0.18;
      this.next = this.twice ? 0.12 : 2 + Math.random() * 4;
      return 0;
    }
    // close quickly, hold a moment, open a little slower
    return p < 0.35 ? p / 0.35 : p < 0.5 ? 1 : 1 - (p - 0.5) / 0.5;
  }

  /** Blink now (when something surprising happens). */
  now(): void {
    this.next = this.t;
  }
}

/**
 * The eye's picture with everything round the almond of the eye (the white and the iris) painted one
 * soft skin colour, `LID`. Open, that part is mostly hidden behind the lids; squashed to blink, it's
 * all that shows (with a thin dark line where the lashes meet), and tinted to the skin it's an eyelid.
 * (The picture's own surround is darker red at its edges, so a closed eye looked dark and sore.)
 */
const LID = new THREE.Color().setRGB(0.93, 0.76, 0.7, THREE.SRGBColorSpace);
const lidTextures = new WeakMap<object, THREE.Texture | null>();
function eyeTexture(src: THREE.Texture, cu: number, cv: number): THREE.Texture | null {
  const key = src.source as object;
  if (lidTextures.has(key)) return lidTextures.get(key)!;
  let out: THREE.Texture | null = null;
  try {
    const img = src.image as CanvasImageSource & { width: number; height: number };
    if (img?.width) {
      const W = img.width, H = img.height;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, W, H);
      const lr = Math.round(LID.clone().convertLinearToSRGB().r * 255), lg = Math.round(LID.clone().convertLinearToSRGB().g * 255), lb = Math.round(LID.clone().convertLinearToSRGB().b * 255);
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        // outside an ellipse round the almond (it spans about 56% across and 36% down the picture)
        const ex = (px / W - cu) / 0.31, ey = (py / H - cv) / 0.2;
        const r = Math.hypot(ex, ey);
        const f = THREE.MathUtils.smoothstep(r, 0.92, 1.12);
        if (f <= 0) continue;
        const i = (py * W + px) * 4;
        d.data[i] += (lr - d.data[i]) * f; d.data[i + 1] += (lg - d.data[i + 1]) * f; d.data[i + 2] += (lb - d.data[i + 2]) * f;
      }
      x.putImageData(d, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = src.flipY;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      out = t;
    }
  } catch { out = null; }
  lidTextures.set(key, out);
  return out;
}

/** A kid's eyes: a painted patch per eye, squashed to a line and tinted to the skin to blink. */
export class KidEyes {
  private readonly clock = new BlinkClock();
  private readonly mat: THREE.MeshStandardMaterial | null = null;
  private readonly tint = new THREE.Color();
  private readonly white = new THREE.Color(1, 1, 1);
  shut = 0;
  /** Blinks so far (for tests). */
  get blinks(): number { return this.clock.blinks; }

  constructor(root: THREE.Object3D, skin: THREE.Color, owned: THREE.Material[]) {
    let eyes: THREE.SkinnedMesh | null = null;
    root.traverse((o) => { if (o instanceof THREE.SkinnedMesh && /Eye/i.test((o.material as THREE.Material).name)) eyes = o; });
    if (!eyes) return;
    const mesh = eyes as THREE.SkinnedMesh;
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (!src.map) return;
    const m = src.clone();
    // squash about the middle of the eye's picture (where its UVs are centred)
    const uv = mesh.geometry.getAttribute("uv");
    let cu = 0.5, cv = 0.5;
    if (uv) {
      let lo = Infinity, hi = -Infinity, lu = Infinity, hu = -Infinity;
      for (let i = 0; i < uv.count; i++) { lo = Math.min(lo, uv.getY(i)); hi = Math.max(hi, uv.getY(i)); lu = Math.min(lu, uv.getX(i)); hu = Math.max(hu, uv.getX(i)); }
      if (hi > lo) cv = (lo + hi) / 2;
      if (hu > lu) cu = (lu + hu) / 2;
    }
    // (each kid has its own copy of the texture settings, so each blinks on its own)
    const lids = eyeTexture(src.map, cu, cv);
    m.map = (lids ?? src.map).clone();
    m.map.wrapT = THREE.ClampToEdgeWrapping;
    m.map.wrapS = THREE.ClampToEdgeWrapping;
    m.map.center.set(cu, cv);
    m.map.needsUpdate = true;
    m.normalMap = null;
    // (the file's eyes carry a green colour mask from the tools they were made in, like the girl's
    // body: it tinted the lids green)
    m.vertexColors = false;
    neutralShade(m);
    mesh.material = m;
    owned.push(m);
    this.mat = m;
    // closed, the lid takes this character's skin tone (a shade darker: a lid is in its own shadow)
    this.tint.setRGB(skin.r / LID.r, skin.g / LID.g, skin.b / LID.b).multiplyScalar(0.85);
  }

  update(dt: number): void {
    if (!this.mat?.map) return;
    const c = this.clock.step(dt);
    if (c === this.shut) return;
    this.shut = c;
    this.mat.map.repeat.y = 1 + 14 * c;
    this.mat.color.copy(this.white).lerp(this.tint, smooth((c - 0.15) / 0.5));
  }

  blinkNow(): void {
    this.clock.now();
  }
}

/** A grown-up's eyes: dark ovals, flattened to a line to blink (a shape key added to the shared mesh). */
export class AdultEyes {
  private readonly clock = new BlinkClock();
  private mesh: THREE.Mesh | null = null;
  shut = 0;
  /** Blinks so far (for tests). */
  get blinks(): number { return this.clock.blinks; }

  constructor(body: THREE.Object3D) {
    body.updateMatrixWorld(true);
    body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.Material).name !== "Eyes") return;
      const geo = m.geometry;
      if (!geo.morphAttributes.position) {
        const pos = geo.getAttribute("position");
        // world up in the mesh's own space, and each eye's middle height
        const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
        const n = new THREE.Matrix3().setFromMatrix4(inv);
        const wp = (i: number) => V().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        let cx = 0;
        for (let i = 0; i < pos.count; i++) cx += wp(i).x;
        cx /= Math.max(1, pos.count);
        const sum = [0, 0], cnt = [0, 0];
        for (let i = 0; i < pos.count; i++) { const p = wp(i); const k = p.x < cx ? 0 : 1; sum[k] += p.y; cnt[k]++; }
        const mid = sum.map((s, k) => s / Math.max(1, cnt[k]));
        const delta = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const p = wp(i);
          // (a closed eye sits a little below the open eye's middle: the upper lid comes down)
          const target = mid[p.x < cx ? 0 : 1] - 0.15 * Math.abs(p.y - mid[p.x < cx ? 0 : 1]);
          const d = V().set(0, (target - p.y) * 0.88, 0).applyMatrix3(n);
          delta[i * 3] = d.x; delta[i * 3 + 1] = d.y; delta[i * 3 + 2] = d.z;
        }
        geo.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)];
        geo.morphTargetsRelative = true;
      }
      m.updateMorphTargets();
      this.mesh = m;
    });
  }

  update(dt: number): void {
    if (!this.mesh?.morphTargetInfluences) return;
    const c = this.clock.step(dt);
    if (c === this.shut) return;
    this.shut = c;
    this.mesh.morphTargetInfluences[0] = c;
  }
}
