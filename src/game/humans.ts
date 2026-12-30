/**
 * humans.ts — human-looking characters built from the Quaternius "Universal Base Characters" and
 * "Universal Animation Library" (CC0; slimmed by scripts/build-characters.mjs into public/models/).
 *
 * The free base bodies only wear underwear, so every character is dressed here before it is ever
 * shown: fitted clothing shells (top, bottoms, shoes) are cut from the body mesh by which bone
 * moves each vertex most, pushed out a little along the surface and skinned to the same skeleton,
 * so they move with every animation. The hips and chest are covered by every outfit. Dresses add
 * a flared skirt. Hair comes from the pack's hairstyles, recolored to the chosen hair color.
 *
 * If the files can't be loaded (offline, very old browser), loadHumanKit() resolves false and the
 * game keeps its code-built cartoon kids (player.ts).
 */

import * as THREE from "three";
import { fabric, greySkin, hairMaterial, softSkin } from "./realism";
import { skinSkirt, skirtMesh, type SkirtBones } from "./skirt";
import { childFace, relaxHands } from "./faces";
import { StarHead, headless, eyeFor, HEAD_Y, HEAD_R, type Mood } from "./starhead";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

/** Hairstyle files, in the order of HAIR_STYLES in profile.ts. */
const HAIR_FILES = ["hair_simpleparted", "hair_long", "hair_buns", "hair_buzzed", "hair_buzzedfemale"];
const BODY_FILES = ["body_female", "body_male"];

/**
 * Average color of the pack's skin texture (a medium tan; its "light" and "dark" versions are
 * nearly identical). Each skin tone is made by scaling the texture so its average becomes the
 * chosen color: the face's painted detail (lips, shading) stays, the overall tone changes.
 */
const SKIN_TEXTURE_AVG = new THREE.Color().setRGB(167 / 255, 121 / 255, 88 / 255, THREE.SRGBColorSpace);

export interface HumanLook {
  body: number;       // 0 = girl, 1 = boy
  skinColor: number;  // the skin tone to show (sRGB hex)
  hair: number;       // index into HAIR_FILES
  hairColor: number;
  top: number;        // clothing colors
  bottom: number;
  accent: number;
  style: number;      // 0 jacket & trousers, 1 dress, 2 T-shirt & shorts, 3 dungarees
  /** Bible times (David): a knee-length shepherd's tunic with a sash, and sandals. */
  tunic?: { robe: number; trim: number };
}

/** One clip per state the game asks for (names from the animation library). */
export type Move =
  | "idle" | "walk" | "jog" | "sprint" | "jump" | "fall" | "land" | "dance" | "drive" | "sit"
  | "swim" | "float" | "talk" | "wave";
const CLIP: Record<Move, string> = {
  idle: "Idle_Loop", walk: "Walk_Loop", jog: "Jog_Fwd_Loop", sprint: "Sprint_Loop", jump: "Jump_Start",
  fall: "Jump_Loop", land: "Jump_Land", dance: "Dance_Loop", drive: "Driving_Loop", sit: "Sitting_Idle_Loop",
  swim: "Swim_Fwd_Loop", float: "Swim_Idle_Loop", talk: "Idle_Talking_Loop", wave: "Interact",
};
const ONCE = new Set<Move>(["jump", "land", "wave"]);

interface BodyKit {
  gltf: GLTF;
  /** Which part of the outfit each vertex belongs to (see regionOf). */
  regions: Uint8Array;
  /** How much the spine moves each vertex (0–1): finds the waistband, where a top overlaps the bottoms. */
  spineW: Float32Array;
  /** Smoothed, welded normals (so clothing shells have no cracks at texture seams). */
  normals: Float32Array;
  bodyMeshName: string;
  /** Where the eyes are painted in the skin picture (to clear its grown-up eye make-up). */
  eyeUV: { u: number; v: number; r: number }[];
  /** Outfit pieces per style, built once and shared by every character. */
  outfits: Map<number, { geo: THREE.BufferGeometry; part: "top" | "bottom" | "shoes" }[]>;
}

interface Kit {
  bodies: BodyKit[];
  hairs: GLTF[];
  clips: Map<string, THREE.AnimationClip>;
  /** Walk, jog and sprint, slowest first, measured from the clips themselves. */
  gaits: Gait[];
}

/** A looping way of moving on foot, and how fast its feet travel over the ground. */
interface Gait {
  move: "walk" | "jog" | "sprint";
  clip: THREE.AnimationClip;
  /** Speed (body-model units per second) at which a planted foot doesn't slide. */
  speed: number;
  /** Clip time (0–1) when the left foot is furthest forward: lines the gaits' steps up. */
  offset: number;
}

/**
 * Measure a gait clip: play it on a copy of the body and watch the feet. While a foot is down it
 * slides backward at exactly the speed the body must move for it to look planted.
 */
function measureGait(scene: THREE.Object3D, clip: THREE.AnimationClip, fallback: number): { speed: number; offset: number } {
  const body = SkeletonUtils.clone(scene);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  const feet = ["foot_l", "foot_r"].map((n) => body.getObjectByName(n));
  let result = { speed: fallback, offset: 0 };
  if (feet[0] && feet[1]) {
    const N = 64, step = clip.duration / N;
    const inv = new THREE.Matrix4(), v = new THREE.Vector3();
    const ys: number[][] = [[], []], zs: number[][] = [[], []];
    for (let i = 0; i <= N; i++) {
      mixer.setTime(i * step);
      body.updateMatrixWorld(true);
      inv.copy(body.matrixWorld).invert();
      feet.forEach((f, k) => { f!.getWorldPosition(v).applyMatrix4(inv); ys[k].push(v.y); zs[k].push(v.z); });
    }
    // average backward slide over the frames where the foot is near its lowest (on the ground)
    let dist = 0, time = 0;
    for (let k = 0; k < 2; k++) {
      const lo = Math.min(...ys[k]), hi = Math.max(...ys[k]);
      const low = lo + (hi - lo) * 0.25;
      for (let i = 0; i < N; i++) {
        if (ys[k][i] <= low && ys[k][i + 1] <= low) { dist += zs[k][i] - zs[k][i + 1]; time += step; }
      }
    }
    const speed = time > 0 ? dist / time : 0;
    const front = zs[0].indexOf(Math.max(...zs[0]));
    result = { speed: Number.isFinite(speed) && speed > 0.3 ? speed : fallback, offset: front / N };
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(body);
  return result;
}

let kit: Kit | null = null;
let loading: Promise<boolean> | null = null;

/** Foot heights and positions through a clip, in the body's own frame (for tuning). */
export function gaitTrace(clipName: string, foot = "foot_l"): string {
  const clip = kit?.clips.get(clipName);
  if (!kit || !clip) return "";
  const body = SkeletonUtils.clone(kit.bodies[0].gltf.scene);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  const f = body.getObjectByName(foot)!, r = body.getObjectByName("root")!;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), inv = new THREE.Matrix4();
  const rows: string[] = [];
  for (let i = 0; i <= 16; i++) {
    mixer.setTime((i * clip.duration) / 16);
    body.updateMatrixWorld(true);
    inv.copy(body.matrixWorld).invert();
    f.getWorldPosition(v).applyMatrix4(inv);
    r.getWorldPosition(w).applyMatrix4(inv);
    rows.push(`${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)} r${w.z.toFixed(2)}`);
  }
  return `${clip.duration.toFixed(2)}s scale ${body.scale.x} | ${rows.join(" ")} | tracks ${clip.tracks.filter((t) => /^(root|pelvis)\./.test(t.name)).map((t) => t.name).join(",")}`;
}

/** The measured gaits (for tests and tuning). */
export function gaitInfo(): { move: string; speed: number; offset: number }[] {
  return kit ? kit.gaits.map((g) => ({ move: g.move, speed: +g.speed.toFixed(2), offset: +g.offset.toFixed(2) })) : [];
}

export function humansReady(): boolean {
  return kit !== null;
}

/** Start loading the character files (once). Resolves true when human characters can be made. */
export function loadHumanKit(): Promise<boolean> {
  if (loading) return loading;
  const base = `${import.meta.env.BASE_URL}models/`;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gl = (name: string) => loader.loadAsync(`${base}${name}.glb`);
  loading = Promise.all([
    Promise.all(BODY_FILES.map(gl)),
    gl("anims"),
  ]).then(([bodies, anims]) => {
    // (hair is our own now, built in starhead.ts: the pack's hair files are no longer downloaded)
    const hairs: GLTF[] = [];
    // the clips key every bone's scale at 1; dropping those keys lets a child's proportions stay put
    // (and the bones a child's proportions resize never take a scale from a clip, even a near-1 one)
    const resized = new Set(CHILD.map(([n]) => `${n}.scale`));
    for (const c of anims.animations) c.tracks = c.tracks.filter((t) => !(t.name.endsWith(".scale") && (resized.has(t.name) || Array.from(t.values).every((v) => Math.abs(v - 1) < 0.02))));
    const clips = new Map(anims.animations.map((c) => [c.name, c]));
    const gaits: Gait[] = [];
    for (const [move, fallback] of [["walk", 1.4], ["jog", 3.3], ["sprint", 5.6]] as const) {
      const clip = clips.get(CLIP[move]);
      if (clip) gaits.push({ move, clip, ...measureGait(bodies[0].scene, clip, fallback) });
    }
    // keep walk < jog < sprint even if a clip measures oddly
    for (let i = 1; i < gaits.length; i++) gaits[i].speed = Math.max(gaits[i].speed, gaits[i - 1].speed * 1.15);
    kit = { bodies: bodies.map((g, i) => prepareBody(g, BODY_FILES[i] === "body_female")), hairs, clips, gaits };
    return true;
  }, (err) => {
    console.warn("human characters unavailable, using cartoon kids", err);
    return false;
  });
  return loading;
}

// ── outfit regions ─────────────────────────────────────────────────────────
const R_SKIN = 0, R_TORSO = 1, R_PELVIS = 2, R_UPPERARM = 3, R_LOWERARM = 4, R_THIGH = 5, R_CALF = 6, R_FOOT = 7;

function regionOf(bone: string): number {
  if (/^spine_0[123]$|^clavicle_/.test(bone)) return R_TORSO;
  if (bone === "pelvis" || bone === "root") return R_PELVIS;
  if (bone.startsWith("upperarm_")) return R_UPPERARM;
  if (bone.startsWith("lowerarm_")) return R_LOWERARM;
  if (bone.startsWith("thigh_")) return R_THIGH;
  if (bone.startsWith("calf_")) return R_CALF;
  if (/^(foot|ball)_/.test(bone)) return R_FOOT;
  return R_SKIN; // head, neck, hands
}

/** Which regions each piece covers, per style. Hips and chest are always covered. */
/** `overlap`: the top also covers the waistband, outside the bottoms (no skin showing between them). */
/** `shape`: dungarees come up over the tummy to a straight edge ("bib"), with a strap over each shoulder. */
type Shape = "bib" | "strapL" | "strapR";
const STYLE_PIECES: Record<number, { part: "top" | "bottom" | "shoes"; regions: number[]; inflate: number; overlap?: boolean; shape?: Shape }[]> = {
  0: [
    { part: "top", regions: [R_TORSO, R_UPPERARM, R_LOWERARM], inflate: 0.024, overlap: true },
    { part: "bottom", regions: [R_PELVIS, R_THIGH, R_CALF], inflate: 0.019 },
    { part: "shoes", regions: [R_FOOT], inflate: 0.02 },
  ],
  1: [
    { part: "top", regions: [R_TORSO, R_PELVIS, R_UPPERARM], inflate: 0.021 },
    { part: "shoes", regions: [R_FOOT], inflate: 0.02 },
  ],
  2: [
    { part: "top", regions: [R_TORSO, R_UPPERARM], inflate: 0.023, overlap: true },
    { part: "bottom", regions: [R_PELVIS, R_THIGH], inflate: 0.021 },
    { part: "shoes", regions: [R_FOOT], inflate: 0.02 },
  ],
  3: [
    { part: "top", regions: [R_TORSO, R_UPPERARM, R_LOWERARM], inflate: 0.018 },
    { part: "bottom", regions: [R_PELVIS, R_THIGH, R_CALF, R_TORSO], inflate: 0.032, shape: "bib" },
    { part: "bottom", regions: [R_TORSO, R_UPPERARM], inflate: 0.031, shape: "strapL" },
    { part: "bottom", regions: [R_TORSO, R_UPPERARM], inflate: 0.031, shape: "strapR" },
    { part: "shoes", regions: [R_FOOT], inflate: 0.02 },
  ],
};

function findBodyMesh(root: THREE.Object3D): THREE.SkinnedMesh {
  let best: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const name = (o.material as THREE.Material).name;
    if (/Superhero/i.test(name)) best = o;
  });
  if (!best) throw new Error("body mesh not found");
  return best;
}

/**
 * The base bodies are grown-ups. Reshape the mesh (in its rest pose) towards a child's build: a
 * slimmer, flatter chest, narrower hips and a smaller bottom. Done once per body; every character,
 * and every clothing shell cut from it, uses the reshaped one.
 */
function childShape(gltf: GLTF, mesh: THREE.SkinnedMesh, regions: Uint8Array, girl: boolean): void {
  gltf.scene.updateMatrixWorld(true);
  const inv = mesh.matrixWorld.clone().invert();
  const at = (n: string) => { const b = gltf.scene.getObjectByName(n); return b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv) : null; };
  const pelvis = at("pelvis"), neck = at("neck_01"), thighL = at("thigh_l"), thighR = at("thigh_r"), foot = at("foot_l"), ball = at("ball_l");
  if (!pelvis || !neck || !thighL || !thighR || !foot || !ball) return;
  // the body's own up, side and forward directions (the mesh may be turned inside its file)
  const up = neck.clone().sub(pelvis);
  const H = up.length();
  up.normalize();
  const side = thighL.clone().sub(thighR);
  side.addScaledVector(up, -side.dot(up)).normalize();
  const fwd = new THREE.Vector3().crossVectors(side, up);
  if (fwd.dot(ball.clone().sub(foot)) < 0) fwd.negate();
  const bump = (h: number, mid: number, w: number) => { const t = (h - mid) / w; return Math.abs(t) >= 1 ? 0 : 0.5 + 0.5 * Math.cos(t * Math.PI); };
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3(), rel = new THREE.Vector3();
  // a child's chest: one gentle curve from the tummy to the collarbone, the same for girls and boys.
  // The curve is measured on the body itself (how far forward it comes at the tummy and just under the
  // neck, and how wide it is), and nothing on the front of the chest comes further forward than that.
  // (Only squashing the grown-up base body's bust left its outline there.)
  let tummy = 0, top = 0, wide = 0;
  for (let i = 0; i < pos.count; i++) {
    if (regions[i] !== R_TORSO) continue;
    rel.fromBufferAttribute(pos, i).sub(pelvis);
    const h = rel.dot(up) / H, f = rel.dot(fwd), sd = Math.abs(rel.dot(side));
    if (h > 0.4 && h < 0.52) wide = Math.max(wide, sd);
    if (sd > 0.12 * H) continue;
    if (h > 0.24 && h < 0.4) tummy = Math.max(tummy, f);
    if (h > 0.86 && h < 0.98) top = Math.max(top, f);
  }
  const chest = girl ? 0.05 : 0.12, hips = girl ? 0.13 : 0.05, seat = girl ? 0.5 : 0.36;
  for (let i = 0; i < pos.count; i++) {
    const r = regions[i];
    if (r !== R_TORSO && r !== R_PELVIS && r !== R_THIGH) continue;
    v.fromBufferAttribute(pos, i);
    rel.copy(v).sub(pelvis);
    const h = rel.dot(up) / H, f = rel.dot(fwd), sd = rel.dot(side);
    let df = 0, ds = 0;
    // a flatter chest (the front of the ribcage and the bust), most at bust height
    if (f > 0 && r === R_TORSO) {
      df -= f * chest * bump(h, 0.64, 0.38);
      if (tummy > 0 && top > 0 && wide > 0) {
        const most = THREE.MathUtils.lerp(tummy, top, THREE.MathUtils.smoothstep(h, 0.32, 0.92))
          * Math.max(0.42, Math.sqrt(Math.max(0, 1 - (sd / (wide * 1.12)) ** 2)));
        const w = THREE.MathUtils.smoothstep(h, 0.2, 0.34) * (1 - THREE.MathUtils.smoothstep(h, 0.92, 1.04));
        if (f + df > most) df += (most - (f + df)) * 0.95 * w;
      }
    }
    // a smaller bottom
    if (f < 0) df -= f * seat * bump(h, -0.1, 0.3);
    // narrower hips
    ds -= sd * hips * bump(h, -0.05, 0.32);
    v.addScaledVector(fwd, df).addScaledVector(side, ds);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  // slimmer arms and legs (a grown-up's muscles made a child look like a little bodybuilder): pull
  // each limb in toward its bone, fading out at the shoulder, hip, wrist and ankle so nothing tears
  const limbs: { r: number; bones: [string, string]; k: number; fadeIn: number; fadeOut: number }[] = [
    { r: R_UPPERARM, bones: ["upperarm", "lowerarm"], k: 0.84, fadeIn: 0.3, fadeOut: 0 },
    { r: R_LOWERARM, bones: ["lowerarm", "hand"], k: 0.86, fadeIn: 0, fadeOut: 0.25 },
    { r: R_THIGH, bones: ["thigh", "calf"], k: 0.9, fadeIn: 0.3, fadeOut: 0 },
    { r: R_CALF, bones: ["calf", "foot"], k: 0.9, fadeIn: 0, fadeOut: 0.2 },
  ];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const limb = limbs.find((l) => l.r === regions[i]);
    if (!limb) continue;
    v.fromBufferAttribute(pos, i);
    const sd = v.clone().sub(pelvis).dot(side) > 0 ? "l" : "r";
    const a = at(`${limb.bones[0]}_${sd}`), b = at(`${limb.bones[1]}_${sd}`);
    if (!a || !b) continue;
    A.copy(a); B.copy(b);
    const ab = B.sub(A), L2 = ab.lengthSq();
    if (L2 < 1e-10) continue;
    const t = THREE.MathUtils.clamp(v.clone().sub(A).dot(ab) / L2, 0, 1);
    P.copy(A).addScaledVector(ab, t);
    let w = 1;
    if (limb.fadeIn > 0) w *= THREE.MathUtils.smoothstep(t, 0, limb.fadeIn);
    if (limb.fadeOut > 0) w *= 1 - THREE.MathUtils.smoothstep(t, 1 - limb.fadeOut, 1);
    const k = 1 - (1 - limb.k) * w;
    v.sub(P).multiplyScalar(k).add(P);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
}

function prepareBody(gltf: GLTF, girl: boolean): BodyKit {
  const mesh = findBodyMesh(gltf.scene);
  const geo = mesh.geometry;
  const pos = geo.getAttribute("position");
  let nor = geo.getAttribute("normal");
  const si = geo.getAttribute("skinIndex");
  const sw = geo.getAttribute("skinWeight");
  const bones = mesh.skeleton.bones;

  // each vertex's region = the region of the bone that moves it most
  const regions = new Uint8Array(pos.count);
  const spineW = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let best = 0, bestW = -1;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (w > bestW) { bestW = w; best = si.getComponent(i, k); }
      if (/^spine_0/.test(bones[si.getComponent(i, k)]?.name ?? "")) spineW[i] += w;
    }
    regions[i] = regionOf(bones[best]?.name ?? "");
  }
  childShape(gltf, mesh, regions, girl);
  const face = childFace(gltf.scene, mesh);
  // fresh normals for the new shape (welded below, so texture seams don't show). The file packs
  // normals in with other data, so they get a buffer of their own rather than being written over.
  const old = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { old[i * 3] = nor.getX(i); old[i * 3 + 1] = nor.getY(i); old[i * 3 + 2] = nor.getZ(i); }
  geo.deleteAttribute("normal");
  geo.computeVertexNormals();
  nor = geo.getAttribute("normal");
  // (the file's triangles may wind the other way: keep each normal facing out, as the original did)
  for (let i = 0; i < pos.count; i++) {
    if (nor.getX(i) * old[i * 3] + nor.getY(i) * old[i * 3 + 1] + nor.getZ(i) * old[i * 3 + 2] < 0) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  }

  // weld normals by position so shells don't split along texture seams
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = sums.get(k) ?? sums.set(k, new THREE.Vector3()).get(k)!;
    v.x += nor.getX(i); v.y += nor.getY(i); v.z += nor.getZ(i);
  }
  const normals = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = sums.get(key(i))!.clone().normalize();
    normals[i * 3] = v.x; normals[i * 3 + 1] = v.y; normals[i * 3 + 2] = v.z;
  }
  // the skin uses the welded normals too
  geo.setAttribute("normal", new THREE.BufferAttribute(normals.slice(), 3));

  gltf.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.frustumCulled = false; // animated limbs leave the bind-pose bounds
    }
  });
  return { gltf, regions, spineW, normals, bodyMeshName: mesh.name, eyeUV: face?.eyeUV ?? [], outfits: new Map() };
}

/**
 * Make a clothing shell hang like cloth instead of painted-on skin: smooth away the body's
 * muscles and creases underneath (Taubin smoothing, which doesn't shrink it), keeping the
 * openings (neck, cuffs, hems) where they are. Corners split at texture seams move together.
 */
function drape(pos: Float32Array, tris: number[], normals: Float32Array): Float32Array {
  // weld corners that share a place (texture seams) so they move as one
  const idOf = new Map<string, number>();
  const id = new Int32Array(pos.length / 3).fill(-1);
  let n = 0;
  for (const v of tris) {
    if (id[v] >= 0) continue;
    const key = `${Math.round(pos[v * 3] * 2000)},${Math.round(pos[v * 3 + 1] * 2000)},${Math.round(pos[v * 3 + 2] * 2000)}`;
    let k = idOf.get(key);
    if (k === undefined) { k = n++; idOf.set(key, k); }
    id[v] = k;
  }
  if (!n) return normals;
  const p = new Float64Array(n * 3);
  for (let v = 0; v < id.length; v++) if (id[v] >= 0) { p[id[v] * 3] = pos[v * 3]; p[id[v] * 3 + 1] = pos[v * 3 + 1]; p[id[v] * 3 + 2] = pos[v * 3 + 2]; }
  // neighbours, and the open edges (used by one triangle only)
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  const edges = new Map<string, number>();
  for (let t = 0; t < tris.length; t += 3) {
    const a = id[tris[t]], b = id[tris[t + 1]], c = id[tris[t + 2]];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      nb[u].add(v); nb[v].add(u);
      const e = u < v ? `${u}:${v}` : `${v}:${u}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  const pinned = new Uint8Array(n);
  const rim: number[][] = Array.from({ length: n }, () => []);
  for (const [e, count] of edges) if (count === 1) { const [u, v] = e.split(":").map(Number); pinned[u] = pinned[v] = 1; rim[u].push(v); rim[v].push(u); }
  // straighten the openings (hems and cuffs follow the body's triangles, so they're zig-zag)
  // ...only ever outwards, filling the dips up to the points, so nothing underneath shows
  const outward = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (rim[i].length !== 2) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const j of nb[i]) if (!rim[j].length) { x += p[j * 3]; y += p[j * 3 + 1]; z += p[j * 3 + 2]; c++; }
    if (!c) continue;
    outward[i * 3] = p[i * 3] - x / c; outward[i * 3 + 1] = p[i * 3 + 1] - y / c; outward[i * 3 + 2] = p[i * 3 + 2] - z / c;
  }
  const r = new Float64Array(n * 3);
  for (let it = 0; it < 24; it++) {
    r.set(p);
    for (let i = 0; i < n; i++) {
      if (rim[i].length !== 2) continue;
      const [a, b] = rim[i];
      const mx = ((p[a * 3] + p[b * 3]) / 2 - p[i * 3]) * 0.5, my = ((p[a * 3 + 1] + p[b * 3 + 1]) / 2 - p[i * 3 + 1]) * 0.5, mz = ((p[a * 3 + 2] + p[b * 3 + 2]) / 2 - p[i * 3 + 2]) * 0.5;
      if (mx * outward[i * 3] + my * outward[i * 3 + 1] + mz * outward[i * 3 + 2] <= 0) continue;
      r[i * 3] += mx; r[i * 3 + 1] += my; r[i * 3 + 2] += mz;
    }
    p.set(r);
  }
  const q = new Float64Array(n * 3);
  for (let it = 0; it < 40; it++) {
    const f = it % 2 ? -0.64 : 0.6;
    for (let i = 0; i < n; i++) {
      q[i * 3] = p[i * 3]; q[i * 3 + 1] = p[i * 3 + 1]; q[i * 3 + 2] = p[i * 3 + 2];
      if (pinned[i] || !nb[i].size) continue;
      let x = 0, y = 0, z = 0;
      for (const j of nb[i]) { x += p[j * 3]; y += p[j * 3 + 1]; z += p[j * 3 + 2]; }
      const k = 1 / nb[i].size;
      q[i * 3] += (x * k - p[i * 3]) * f;
      q[i * 3 + 1] += (y * k - p[i * 3 + 1]) * f;
      q[i * 3 + 2] += (z * k - p[i * 3 + 2]) * f;
    }
    p.set(q);
  }
  for (let v = 0; v < id.length; v++) if (id[v] >= 0) { pos[v * 3] = p[id[v] * 3]; pos[v * 3 + 1] = p[id[v] * 3 + 1]; pos[v * 3 + 2] = p[id[v] * 3 + 2]; }
  // fresh, smooth normals for the smoothed shape (shared across seams, so no cracks in the light)
  const nn = new Float64Array(n * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const a = id[tris[t]], b = id[tris[t + 1]], c = id[tris[t + 2]];
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { nn[k * 3] += cx; nn[k * 3 + 1] += cy; nn[k * 3 + 2] += cz; }
  }
  const out = new Float32Array(normals);
  for (let v = 0; v < id.length; v++) {
    const k = id[v];
    if (k < 0) continue;
    const l = Math.hypot(nn[k * 3], nn[k * 3 + 1], nn[k * 3 + 2]) || 1;
    out[v * 3] = nn[k * 3] / l; out[v * 3 + 1] = nn[k * 3 + 1] / l; out[v * 3 + 2] = nn[k * 3 + 2] / l;
  }
  return out;
}

/** A copy of the body's triangles in `regions`, pushed out along the surface by `inflate`. */
/** A cut across a clothing piece: keeps the side `n` points to; trims the triangles of `regions`. */
interface Cut { p: THREE.Vector3; n: THREE.Vector3; regions: Set<number>; near?: THREE.Vector3; reach: number }

/** Where a bone is, in the body mesh's own space. */
function bonePos(bk: BodyKit, name: string): THREE.Vector3 | null {
  const scene = bk.gltf.scene, b = scene.getObjectByName(name);
  if (!b) return null;
  scene.updateMatrixWorld(true);
  const inv = findBodyMesh(scene).matrixWorld.clone().invert();
  return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
}

/**
 * Where a piece's openings are cut straight. The body's triangles are big, so an edge along them
 * zig-zags (a shirt's hem by up to 12 cm); each opening is instead cut along a flat line:
 *  - a top that overlaps the trousers stops just below the lowest point of their waistband, and the
 *    trousers stop just above it, so they overlap all round (no skin, nothing poking through),
 *  - sleeves stop just above the wrist (long) or halfway down the upper arm (short),
 *  - trouser legs stop just above the ankle, shorts above the knee.
 */
/** Where a top's hem goes: the lowest pelvis point on the seam between pelvis and torso (height along `up`). */
function waistBand(bk: BodyKit, src: THREE.BufferGeometry): { up: THREE.Vector3; band: number } | null {
  const up = bodyUp(bk);
  if (!up) return null;
  const pos = src.getAttribute("position"), idx = src.getIndex()!;
  const h = (i: number) => pos.getX(i) * up.x + pos.getY(i) * up.y + pos.getZ(i) * up.z;
  let band = Infinity;
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const rs = tri.map((v) => bk.regions[v]);
    if (!rs.includes(R_PELVIS) || !rs.includes(R_TORSO)) continue;
    for (const v of tri) if (bk.regions[v] === R_PELVIS) band = Math.min(band, h(v));
  }
  return Number.isFinite(band) ? { up, band } : null;
}

function cutsFor(bk: BodyKit, src: THREE.BufferGeometry, want: Set<number>, overlap: boolean, underTop: boolean, shape?: Shape): Cut[] {
  const cuts: Cut[] = [];
  if (shape) {
    const up = bodyUp(bk), hip = bonePos(bk, "pelvis"), neck = bonePos(bk, "neck_01"), l = bonePos(bk, "thigh_l"), r = bonePos(bk, "thigh_r");
    if (up && hip && neck && l && r) {
      const H = neck.distanceTo(hip), torso = new Set([R_TORSO]);
      if (shape === "bib") cuts.push({ p: hip.clone().addScaledVector(up, H * 0.55), n: up.clone().negate(), regions: torso, reach: 0 });
      else {
        // a band of the body's own surface, front, over the shoulder and down the back (the patch where
        // the shoulder becomes the arm belongs to it too, or its edge is ragged there)
        torso.add(R_UPPERARM);
        const out = l.clone().sub(r);
        out.addScaledVector(up, -out.dot(up)).normalize().multiplyScalar(shape === "strapL" ? 1 : -1);
        cuts.push({ p: hip.clone().addScaledVector(out, H * 0.17), n: out.clone(), regions: torso, reach: 0 });
        cuts.push({ p: hip.clone().addScaledVector(out, H * 0.255), n: out.clone().negate(), regions: torso, reach: 0 });
        cuts.push({ p: hip.clone().addScaledVector(up, H * 0.5), n: up.clone(), regions: torso, reach: 0 });
        cuts.push({ p: neck.clone().addScaledVector(up, H * 0.2), n: up.clone().negate(), regions: torso, reach: 0 }); // (not up round the ears)
        return cuts;
      }
    }
  }
  const wb = overlap || underTop ? waistBand(bk, src) : null;
  if (wb) {
    const { up, band } = wb;
    {
      // (and the thighs: on the girl's body they reach up past the waistband at the hips, and left out
      // of the cut they took ragged bites from the hem)
      const trunk = new Set([R_TORSO, R_PELVIS, R_THIGH]);
      if (overlap) cuts.push({ p: up.clone().multiplyScalar(band - 0.015), n: up.clone(), regions: trunk, reach: 0.15 });
      // (the trousers keep their own waist edge, out of sight under the top: cut straight too, their
      // new edge points bent a little differently from the body under them and skin showed through)
    }
  }
  const limb = (from: string, to: string, at: number, covered: number, next: number) => {
    if (!want.has(covered) || want.has(next)) return;
    for (const sd of ["l", "r"]) {
      const a = bonePos(bk, `${from}_${sd}`), b = bonePos(bk, `${to}_${sd}`);
      if (!a || !b) continue;
      const d = b.clone().sub(a);
      const p = a.clone().addScaledVector(d, at);
      cuts.push({ p, n: d.clone().normalize().negate(), regions: new Set([covered, next]), near: p, reach: Math.max(0.12, d.length() * 0.45) });
    }
  };
  limb("lowerarm", "hand", 0.9, R_LOWERARM, R_SKIN);      // long sleeves
  limb("upperarm", "lowerarm", 0.55, R_UPPERARM, R_LOWERARM); // short sleeves (straps have returned by now)
  limb("calf", "foot", 0.93, R_CALF, R_FOOT);              // trouser legs
  limb("thigh", "calf", 0.72, R_THIGH, R_CALF);            // shorts
  return cuts;
}

/** `underTop`: these are trousers or shorts under a top that overlaps them (their waist is cut too). */
function shell(bk: BodyKit, src: THREE.BufferGeometry, regions: number[], inflate: number, overlap = false, underTop = false, shape?: Shape): THREE.BufferGeometry {
  const want = new Set(regions);
  const pos = src.getAttribute("position"), uv = src.getAttribute("uv");
  const si = src.getAttribute("skinIndex"), sw = src.getAttribute("skinWeight");
  const idx = src.getIndex()!;
  const cuts = cutsFor(bk, src, want, overlap, underTop, shape);
  const V0 = new THREE.Vector3();
  const at = (i: number) => V0.set(pos.getX(i), pos.getY(i), pos.getZ(i));
  // does this cut apply to vertex i (its region, and for a limb, the right arm or leg)?
  const applies = (c: Cut, i: number) => c.regions.has(bk.regions[i]) && (!c.near || at(i).distanceTo(c.near) < c.reach);
  const dist = (c: Cut, i: number) => at(i).sub(c.p).dot(c.n);
  // a piece takes its own regions, plus the bit of a neighbouring region up to each cut
  const ok = (v: number) => want.has(bk.regions[v])
    || cuts.some((c) => applies(c, v) && dist(c, v) > -c.reach)
    || (overlap && !cuts.length && bk.regions[v] === R_PELVIS && bk.spineW[v] >= 0.08);

  // every vertex of the body, plus the new ones made where a cut crosses an edge
  const P: number[] = [], N: number[] = [], UV: number[] = [], SI: number[] = [], SW: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    N.push(bk.normals[i * 3], bk.normals[i * 3 + 1], bk.normals[i * 3 + 2]);
    UV.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    for (let k = 0; k < 4; k++) { SI.push(si.getComponent(i, k)); SW.push(sw.getComponent(i, k)); }
  }
  const pdist = (c: Cut, i: number) => (P[i * 3] - c.p.x) * c.n.x + (P[i * 3 + 1] - c.p.y) * c.n.y + (P[i * 3 + 2] - c.p.z) * c.n.z;
  const made = new Map<string, number>();
  const onCut = (c: Cut, ci: number, a: number, b: number): number => {
    const key = a < b ? `${ci}:${a}:${b}` : `${ci}:${b}:${a}`;
    const had = made.get(key);
    if (had !== undefined) return had;
    const da = pdist(c, a), db = pdist(c, b);
    const f = da / (da - db);
    const id = P.length / 3;
    for (let k = 0; k < 3; k++) { P.push(P[a * 3 + k] + (P[b * 3 + k] - P[a * 3 + k]) * f); N.push(N[a * 3 + k] + (N[b * 3 + k] - N[a * 3 + k]) * f); }
    const l = Math.hypot(N[id * 3], N[id * 3 + 1], N[id * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) N[id * 3 + k] /= l;
    UV.push(UV[a * 2] + (UV[b * 2] - UV[a * 2]) * f, UV[a * 2 + 1] + (UV[b * 2 + 1] - UV[a * 2 + 1]) * f);
    // skinned like the body at that point: both ends' bones, blended, the strongest four kept
    const w = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      w.set(SI[a * 4 + k], (w.get(SI[a * 4 + k]) ?? 0) + SW[a * 4 + k] * (1 - f));
      w.set(SI[b * 4 + k], (w.get(SI[b * 4 + k]) ?? 0) + SW[b * 4 + k] * f);
    }
    const best = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const tot = best.reduce((m, [, x]) => m + x, 0) || 1;
    for (let k = 0; k < 4; k++) { SI.push(best[k]?.[0] ?? 0); SW.push((best[k]?.[1] ?? 0) / tot); }
    made.set(key, id);
    (byCut[ci] ??= []).push(id);
    return id;
  };
  const byCut: number[][] = [];
  const keep: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    if (!tri.every(ok)) continue;
    // keep what's on the kept side of every cut that applies (a crossing triangle is clipped,
    // keeping its winding)
    let poly = tri;
    cuts.forEach((c, ci) => {
      if (!poly.length || !tri.every((v) => applies(c, v))) return;
      const next: number[] = [];
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        const ia = pdist(c, a) >= 0, ib = pdist(c, b) >= 0;
        if (ia) next.push(a);
        if (ia !== ib) next.push(onCut(c, ci, a, b));
      }
      poly = next;
    });
    for (let k = 1; k + 1 < poly.length; k++) keep.push(poly[0], poly[k], poly[k + 1]);
  }
  // the waist's cut edge: smooth how its points are skinned round the body, so the hem bends as one
  // smooth curve (each new point took its weights from the two ends of a long edge, and neighbours
  // could differ a lot: the hem went jagged as soon as the hips moved)
  cuts.forEach((c, ci) => {
    const ids = byCut[ci];
    if (c.near || !ids || ids.length < 6) return;
    const ax = new THREE.Vector3(1, 0, 0).addScaledVector(c.n, -c.n.x).normalize(), ay = new THREE.Vector3().crossVectors(c.n, ax);
    const ctr = ids.reduce((m, i) => m.add(new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])), new THREE.Vector3()).divideScalar(ids.length);
    const ang = (i: number) => { const d = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(ctr); return Math.atan2(d.dot(ay), d.dot(ax)); };
    const ring = [...new Set(ids)].sort((a, b) => ang(a) - ang(b));
    let w = ring.map((i) => { const m = new Map<number, number>(); for (let k = 0; k < 4; k++) m.set(SI[i * 4 + k], (m.get(SI[i * 4 + k]) ?? 0) + SW[i * 4 + k]); return m; });
    for (let it = 0; it < 8; it++) {
      w = w.map((_, j) => {
        const m = new Map<number, number>();
        for (const [dj, f] of [[-2, 0.1], [-1, 0.2], [0, 0.4], [1, 0.2], [2, 0.1]] as const) {
          for (const [b, x] of w[(j + dj + ring.length) % ring.length]) m.set(b, (m.get(b) ?? 0) + x * f);
        }
        return m;
      });
    }
    const put = (i: number, m: Map<number, number>) => {
      const best = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const tot = best.reduce((acc, [, x]) => acc + x, 0) || 1;
      for (let k = 0; k < 4; k++) { SI[i * 4 + k] = best[k]?.[0] ?? 0; SW[i * 4 + k] = (best[k]?.[1] ?? 0) / tot; }
    };
    ring.forEach((i, j) => put(i, w[j]));
  });
  const count = P.length / 3;
  const out = new Float32Array(count * 3), nrm = new Float32Array(N);
  // a hem hangs a little loose (and so stays outside the trousers' waistband as the body moves); the
  // trousers' waist sits snug just under it
  const waist = cuts.find((c) => !c.near);
  // trousers under a top: the part hidden under the top hugs the body, so its ragged edge (the body's
  // own big triangles) can't poke out through the shirt's hem as the child moves
  const tuck = underTop ? waistBand(bk, src) : null;
  for (let i = 0; i < count; i++) {
    let extra = 0;
    if (waist) {
      const d = pdist(waist, i);
      if (overlap) extra = 0.016 * (1 - THREE.MathUtils.smoothstep(d, 0, 0.08));
    }
    let inf = inflate;
    if (tuck) {
      const h = P[i * 3] * tuck.up.x + P[i * 3 + 1] * tuck.up.y + P[i * 3 + 2] * tuck.up.z;
      inf = inflate * (1 - 0.75 * THREE.MathUtils.smoothstep(h, tuck.band - 0.01, tuck.band + 0.015));
    }
    for (let k = 0; k < 3; k++) out[i * 3 + k] = P[i * 3 + k] + N[i * 3 + k] * (inf + extra);
  }
  const normals = drape(out, keep, nrm);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(out, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(keep);
  return g;
}

/**
 * A strap over the shoulder: the shirt's own surface a little farther out (so the shirt can't poke through
 * it, however it is smoothed), with how far inside each of the strap's four sides every corner is.
 * neatEdge() leaves out what is outside dot by dot, so its edges are straight lines, whatever shape the
 * triangles under it are.
 */
function strapOver(shirt: THREE.BufferGeometry, sides: Cut[], out: number): THREE.BufferGeometry {
  const g = shirt.clone(), p = g.getAttribute("position"), n = g.getAttribute("normal"), idx = shirt.getIndex()!;
  const e = new Float32Array(p.count * 4), V = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    V.set(p.getX(i), p.getY(i), p.getZ(i));
    sides.forEach((c, k) => { e[i * 4 + k] = (V.x - c.p.x) * c.n.x + (V.y - c.p.y) * c.n.y + (V.z - c.p.z) * c.n.z; });
    p.setXYZ(i, V.x + n.getX(i) * out, V.y + n.getY(i) * out, V.z + n.getZ(i) * out);
  }
  g.setAttribute("aEdge", new THREE.BufferAttribute(e, 4));
  const keep: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    if (![0, 1, 2, 3].some((k) => tri.every((v) => e[v * 4 + k] < 0))) keep.push(...tri);
  }
  g.setIndex(keep);
  return g;
}

/** Draw only the part of a piece that is inside all four of its sides (the `aEdge` a strap has). */
function neatEdge(m: THREE.Material): void {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aEdge;\nvarying vec4 vEdge;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = aEdge;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vEdge;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w)) < 0.0) discard;");
  };
  m.customProgramCacheKey = () => "neat-edge";
}

/** The body mesh's own "up" (its file may lay it on its side), from the pelvis to the neck. */
function bodyUp(bk: BodyKit): THREE.Vector3 | null {
  const scene = bk.gltf.scene, mesh = findBodyMesh(scene);
  scene.updateMatrixWorld(true);
  const inv = mesh.matrixWorld.clone().invert();
  const p = scene.getObjectByName("pelvis"), n = scene.getObjectByName("neck_01");
  if (!p || !n) return null;
  const a = new THREE.Vector3().setFromMatrixPosition(p.matrixWorld).applyMatrix4(inv);
  const b = new THREE.Vector3().setFromMatrixPosition(n.matrixWorld).applyMatrix4(inv);
  const up = b.sub(a);
  return up.lengthSq() > 1e-12 ? up.normalize() : null;
}

function outfitFor(bk: BodyKit, style: number) {
  let o = bk.outfits.get(style);
  if (!o) {
    const src = findBodyMesh(bk.gltf.scene).geometry;
    const pieces = STYLE_PIECES[style] ?? STYLE_PIECES[0];
    const topOverlaps = pieces.some((p) => p.overlap);
    const cut = (p: (typeof pieces)[number]) => shell(bk, src, p.regions, p.inflate, p.overlap, topOverlaps && p.part === "bottom", p.shape);
    const shirt = pieces.find((p) => p.part === "top");
    let shirtGeo: THREE.BufferGeometry | null = null;
    o = pieces.map((p) => {
      if (shirtGeo && shirt && (p.shape === "strapL" || p.shape === "strapR")) {
        const sides = cutsFor(bk, src, new Set(p.regions), false, false, p.shape);
        if (sides.length === 4) return { geo: strapOver(shirtGeo, sides, p.inflate - shirt.inflate), part: p.part };
      }
      const geo = cut(p);
      if (p === shirt) shirtGeo = geo;
      return { geo, part: p.part };
    });
    bk.outfits.set(style, o);
  }
  return o;
}

/** Skinned skirts are the same for every character of one body: made once and shared. */
const skirtCache = new Map<string, THREE.BufferGeometry>();
function cachedSkirt(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  return skirtCache.get(key) ?? skirtCache.set(key, make()).get(key)!;
}

/** The kid skeleton's hips and thighs, for skirts that swing with the legs. */
function skirtBones(bones: Map<string, THREE.Bone>): SkirtBones | null {
  const hips = bones.get("pelvis"), legL = bones.get("thigh_l"), legR = bones.get("thigh_r");
  return hips && legL && legR ? { hips, legL, legR } : null;
}

/** An Object3D under `bone` whose children can be placed in the character's model space. */
function anchorAt(bone: THREE.Object3D, root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const a = new THREE.Group();
  a.matrixAutoUpdate = false;
  a.matrix.copy(bone.matrixWorld).invert().multiply(root.matrixWorld);
  bone.add(a);
  return a;
}

// ── a character ────────────────────────────────────────────────────────────

// scratch values (one character is posed at a time)
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3();
const V5 = new THREE.Vector3(), V6 = new THREE.Vector3(), V7 = new THREE.Vector3();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion();
const Q5 = new THREE.Quaternion(), Q6 = new THREE.Quaternion();
const E1 = new THREE.Euler();

/**
 * Bones we turn by hand (head look, foot IK) are only safe to turn again once the animation has
 * set them afresh. Some clips leave a bone alone; then last frame's turn would still be there and
 * the next turn would add on top, frame after frame: a head that slowly spins round. So before
 * turning, put back what the bone was if the animation didn't touch it since our last turn.
 */
export class BoneGuard {
  private saved = new Map<THREE.Object3D, { before: THREE.Quaternion; after: THREE.Quaternion }>();

  /** Call before turning any bones this frame. */
  restore(): void {
    for (const [bone, s] of this.saved) {
      if (Math.abs(bone.quaternion.dot(s.after)) > 0.999999) bone.quaternion.copy(s.before);
      bone.updateMatrixWorld(true);
    }
  }

  /** Call just before turning a bone. */
  mark(bone: THREE.Object3D): void {
    let s = this.saved.get(bone);
    if (!s) this.saved.set(bone, (s = { before: new THREE.Quaternion(), after: new THREE.Quaternion() }));
    s.before.copy(bone.quaternion);
  }

  /** Call after all turning is done this frame. */
  commit(): void {
    for (const [bone, s] of this.saved) s.after.copy(bone.quaternion);
  }
}

/** Rotate a bone by `q` in world space (keeps its children attached). */
function turnBoneWorld(bone: THREE.Object3D, q: THREE.Quaternion): void {
  const world = bone.getWorldQuaternion(Q5);
  world.premultiply(q);
  const parent = bone.parent ? bone.parent.getWorldQuaternion(Q6) : Q6.identity();
  bone.quaternion.copy(parent.invert().multiply(world));
}

/** Bend the knee and swing the thigh so the foot lands on `target`; the foot keeps its angle. */
export function solveLeg(thigh: THREE.Object3D, calf: THREE.Object3D, foot: THREE.Object3D, target: THREE.Vector3): void {
  const footQ = foot.getWorldQuaternion(new THREE.Quaternion());
  const H = thigh.getWorldPosition(V5), K = calf.getWorldPosition(V6), A = foot.getWorldPosition(V7);
  const a = H.distanceTo(K), b = K.distanceTo(A);
  if (a < 1e-4 || b < 1e-4) return;
  const d = THREE.MathUtils.clamp(H.distanceTo(target), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const u = H.clone().sub(K), w = A.clone().sub(K);
  const now = u.angleTo(w);
  const want = Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  const n = u.cross(w);
  if (n.lengthSq() > 1e-10) {
    turnBoneWorld(calf, Q1.setFromAxisAngle(n.normalize(), want - now));
    calf.updateWorldMatrix(false, true);
  }
  const A2 = foot.getWorldPosition(V7);
  const from = A2.sub(thigh.getWorldPosition(V5)).normalize();
  const to = target.clone().sub(V5).normalize();
  turnBoneWorld(thigh, Q2.setFromUnitVectors(from, to));
  thigh.updateWorldMatrix(false, true);
  // the foot keeps the angle the animation gave it
  const parent = foot.parent!.getWorldQuaternion(Q3);
  foot.quaternion.copy(parent.invert().multiply(footQ));
  foot.updateWorldMatrix(false, true);
}

const BONES = ["thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r", "neck_01", "Head", "pelvis", "spine_01",
  "upperarm_l", "lowerarm_l", "hand_l", "upperarm_r", "lowerarm_r", "hand_r"] as const;
type BoneName = (typeof BONES)[number];

/** On an animal's back: how fast it goes and where in its stride it is (0–1), for the rider's hands. */
/** Riding pose: speed and stride phase; `bar` = hands on a handlebar (further forward, wider, higher). */
export interface Saddle { speed: number; phase: number; bar?: boolean }

/** Bone scales that turn the grown-up base body into a child (each multiplies down its chain). */
const CHILD_LEG = 0.82;
const CHILD: [string, number][] = [
  ["spine_03", 0.88],                         // narrower shoulders, a shorter chest (arms and head follow)
  ["Head", 1.36],                             // (our own head sits on this bone: starhead.ts)
  ["upperarm_l", 0.93], ["upperarm_r", 0.93], // shorter, slimmer arms
  ["thigh_l", CHILD_LEG], ["thigh_r", CHILD_LEG],
];
const VC = new THREE.Vector3();
/** The radius of a kid's head (in the body's own units: the body stands about 1.6 tall). */
const KID_HEAD_R = 0.2;

export class Human {
  readonly root: THREE.Group;
  /** Accessories built for the old cartoon head (center (0, 1.5, 0), radius 0.26) go in here. */
  readonly headAcc = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<Move, THREE.AnimationAction>();
  private owned: THREE.Material[] = [];
  private sleepT = 0;
  private eyes: StarHead | null = null;

  constructor(look: HumanLook) {
    const k = kit!;
    const bk = k.bodies[look.body % k.bodies.length];
    this.root = SkeletonUtils.clone(bk.gltf.scene) as THREE.Group;
    // geometry is shared between characters: cleanup code must not dispose anything in here
    this.root.userData.shared = true;
    const body = findBodyMesh(this.root);
    const bones = new Map<string, THREE.Bone>();
    this.root.traverse((o) => { if (o instanceof THREE.Bone) bones.set(o.name, o); });
    // the head is our own (starhead.ts): the base body's head, eyes and brows go
    body.geometry = headless(body);
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== body) o.visible = false; });

    // skin: scale the texture's tone to the chosen color (works in linear space, may go above 1)
    const want = new THREE.Color(look.skinColor);
    const skinMat = softSkin(body.material as THREE.MeshStandardMaterial);
    // (a little extra: the texture's shading and normal map read darker than its average color)
    const boost = 1.15;
    // (the girl's model carries vertex colours, a mask from the tools it was made in, that tint
    // her face green: skin doesn't use them)
    skinMat.vertexColors = false;
    const grey = greySkin(skinMat.map, bk.eyeUV);
    if (grey) {
      // one even tone over the texture's light and shade
      skinMat.map = grey.tex;
      skinMat.color.setRGB(want.r / grey.lin, want.g / grey.lin, want.b / grey.lin);
      // real skin glows a little warm in the shade (light passes through it): without this, a face
      // shaded by a cap only gets the sky's and the grass's blue-green light and looks sickly
      skinMat.emissive.setRGB(want.r * 0.22, want.g * 0.15, want.b * 0.12);
      skinMat.emissiveMap = grey.tex;
    } else skinMat.color.setRGB(want.r / SKIN_TEXTURE_AVG.r * boost, want.g / SKIN_TEXTURE_AVG.g * boost, want.b / SKIN_TEXTURE_AVG.b * boost);
    // a child's skin is smoother: soften the grown-up base body's muscle detail
    if (skinMat.normalMap) skinMat.normalScale.multiplyScalar(0.32);
    body.material = skinMat;
    this.owned.push(skinMat);
    const hairColor = new THREE.Color(look.hairColor);

    // clothes
    const cloth = (color: number, rough = 0.85) => {
      const m = fabric(color, rough);
      this.owned.push(m);
      return m;
    };
    const tunic = look.tunic;
    const colors = tunic ? { top: tunic.robe, bottom: tunic.robe, shoes: 0x6b4a2b }
      : { top: look.top, bottom: look.bottom, shoes: look.style === 1 ? look.accent : 0x3a3a44 };
    for (const piece of outfitFor(bk, tunic ? 1 : look.style)) {
      const m = new THREE.SkinnedMesh(piece.geo, cloth(colors[piece.part], piece.part === "shoes" ? 0.5 : 0.85));
      if (piece.geo.hasAttribute("aEdge")) neatEdge(m.material as THREE.Material);
      m.castShadow = true;
      m.frustumCulled = false;
      m.bind(body.skeleton, body.bindMatrix);
      m.position.copy(body.position);
      m.quaternion.copy(body.quaternion);
      m.scale.copy(body.scale);
      body.parent!.add(m);
    }

    // (hair: our own, with the head, further down)

    // dress: a flared skirt that turns with the hips
    const pelvis = bones.get("pelvis");
    if (look.style === 1 && pelvis) {
      const hips = anchorAt(pelvis, this.root);
      this.root.updateMatrixWorld(true);
      const waistY = new THREE.Vector3().setFromMatrixPosition(pelvis.matrixWorld).y + 0.12;
      const legs = skirtBones(bones);
      const sg = new THREE.CylinderGeometry(0.17, 0.33, 0.48, 20, 6, true);
      sg.translate(0, waistY - 0.24, 0);
      const skirtM = cloth(look.top);
      skirtM.side = THREE.DoubleSide;
      if (legs) skirtMesh(cachedSkirt(`${look.body % k.bodies.length}:dress`, () => skinSkirt(sg, this.root, body, legs, waistY, waistY - 0.48)), skirtM, body, legs);
      else { const skirt = new THREE.Mesh(sg, skirtM); skirt.castShadow = true; hips.add(skirt); }
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 24), cloth(look.accent));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = waistY - 0.02;
      hips.add(belt);
    }

    // (trousers and shorts: the top hangs over the waistband, so there's no gap to cover with a belt)

    // the shepherd's tunic: from the waist to just past the knee, a band at the hem, a sash
    if (tunic && pelvis) {
      const hips = anchorAt(pelvis, this.root);
      const y = (n: string) => { const b = bones.get(n); return b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).y : 0; };
      const hipY = y("pelvis"), kneeY = y("calf_l") || hipY * 0.55;
      const waistY = hipY + 0.12, hemY = kneeY - 0.06;
      const robeM = cloth(tunic.robe), trimM = cloth(tunic.trim);
      robeM.side = THREE.DoubleSide;
      robeM.flatShading = true;
      const pts = [[0.165, waistY], [0.18, (waistY + hipY) / 2], [0.2, hipY], [0.23, hipY - (hipY - kneeY) * 0.33], [0.26, (hipY + kneeY) / 2], [0.3, hipY - (hipY - kneeY) * 0.8], [0.34, hemY]].map(([r, h]) => new THREE.Vector2(r, h));
      const add = (m: THREE.Mesh) => { m.castShadow = true; m.frustumCulled = false; hips.add(m); return m; };
      // the skirt and its hem band swing with the legs (skirt.ts), the sash stays on the hips
      const lathe = new THREE.LatheGeometry(pts, 20);
      const hem = new THREE.CylinderGeometry(0.342, 0.346, 0.045, 20, 1, true);
      hem.translate(0, hemY + 0.02, 0);
      const legs = skirtBones(bones);
      if (legs) {
        skirtMesh(cachedSkirt(`${look.body % k.bodies.length}:tunic`, () => skinSkirt(lathe, this.root, body, legs, waistY, hemY)), robeM, body, legs);
        skirtMesh(cachedSkirt(`${look.body % k.bodies.length}:tunic-hem`, () => skinSkirt(hem, this.root, body, legs, waistY, hemY)), trimM, body, legs);
      } else {
        add(new THREE.Mesh(lathe, robeM));
        add(new THREE.Mesh(hem, trimM));
      }
      const sash = add(new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.022, 6, 20), trimM));
      sash.rotation.x = Math.PI / 2;
      sash.position.y = waistY - 0.025;
      const knot = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.025), trimM));
      knot.position.set(0.1, waistY - 0.09, 0.168);
      knot.rotation.z = 0.25;
    }

    // a child's proportions: the base bodies are grown-ups, so give them a bigger head, shorter
    // legs and arms, and narrower shoulders. (Clothes, hair and the cap all follow the bones.)
    {
      this.root.updateMatrixWorld(true);
      const inv = this.root.matrixWorld.clone().invert();
      const footY = () => { const f = bones.get("foot_l"); return f ? VC.setFromMatrixPosition(f.matrixWorld).applyMatrix4(inv).y : 0; };
      const before = footY();
      for (const [n, s] of CHILD) bones.get(n)?.scale.multiplyScalar(s);
      // and a shorter neck: the head sits a little lower on it
      bones.get("Head")?.position.multiplyScalar(0.82);
      this.root.updateMatrixWorld(true);
      // shorter legs leave the feet in the air: the whole body comes down to meet the ground
      this.legLift = footY() - before;
    }

    // our own head (starhead.ts): round, with a drawn face that blinks, and our own hair. It sits on
    // the head bone, low on the neck; hats and glasses made for the old cartoon head fit it as is.
    const head = bones.get("Head");
    if (head) {
      this.root.updateMatrixWorld(true);
      const at = this.root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
      const R = KID_HEAD_R, s = R / HEAD_R;
      const plain = softSkin(new THREE.MeshStandardMaterial({ color: want, roughness: 0.7 }));
      plain.emissive.setRGB(want.r * 0.16, want.g * 0.11, want.b * 0.09);
      const hairM = hairMaterial(new THREE.MeshStandardMaterial({ roughness: 0.6 }), hairColor);
      this.owned.push(plain, hairM);
      const seed = (look.skinColor ^ look.hairColor ^ (look.top >> 3)) >>> 0;
      this.eyes = new StarHead({ skin: look.skinColor, hair: look.hair, hairColor: look.hairColor, eye: eyeFor(look.skinColor, look.hairColor, seed % 7), girl: look.body % 2 === 0 }, plain, hairM, this.owned);
      const holder = anchorAt(head, this.root);
      for (const g of [this.eyes.group, this.headAcc]) {
        g.scale.setScalar(s);
        g.position.set(at.x, at.y + R * 0.66 - HEAD_Y * s, at.z + R * 0.08);
        holder.add(g);
      }
    }

    for (const n of BONES) {
      this.bone[n] = bones.get(n);
    }
    // resting hands, not a shop dummy's flat spread fingers
    relaxHands(bones, this.root);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.play("idle");
  }

  /** Switch to a move (fades over; one-shot moves hold their last frame). Walk, jog and sprint go
   *  through moveAt, which picks and blends them by speed. */
  play(move: Move, timeScale = 1): void {
    if (move === "walk" || move === "jog" || move === "sprint") {
      const g = kit!.gaits.find((x) => x.move === move);
      this.moveAt((g ? g.speed * this.unit() : 1.6) * timeScale);
      return;
    }
    this.rate = timeScale;
    if (this.mode === move) return;
    this.mode = move;
    const a = this.action(move);
    if (a && ONCE.has(move)) a.reset();
  }

  /**
   * On foot at `speed` m/s: idle, walk, jog and sprint blend into each other, and the steps are
   * timed so a planted foot keeps still on the ground (no skating).
   */
  moveAt(speed: number): void {
    this.mode = "loco";
    this.wantSpeed = speed;
  }

  /** The move that shows most right now. */
  get move(): Move | null {
    if (this.mode !== "loco") return this.mode;
    let best: Move = "idle", bw = this.weight.get("idle") ?? 0;
    for (const g of kit!.gaits) {
      const w = this.weight.get(g.move) ?? 0;
      if (w > bw) { bw = w; best = g.move; }
    }
    return best;
  }

  /** Advance the animation. Far-away characters (`near` false) only update a few times a second. */
  update(dt: number, near = true): void {
    this.fresh = false;
    if (near) {
      this.eyes?.update(dt);
      this.tick(dt + this.sleepT);
      this.sleepT = 0;
      return;
    }
    this.sleepT += dt;
    if (this.sleepT > 0.2) {
      this.tick(this.sleepT);
      this.sleepT = 0;
    }
  }

  /**
   * After update: the touches that make movement look alive. Lean into turns and with speed
   * changes, keep both feet on uneven ground, and turn the head toward something interesting.
   * Only does anything on a frame when update() moved the bones.
   */
  pose(dt: number, o: {
    turnRate: number; accel: number; grounded: boolean;
    ground?: ((x: number, z: number) => number | null) | null; baseY: number;
    look?: THREE.Vector3 | null;
    saddle?: Saddle | null;
    /** Knees bend this far (metres) to soak up a landing. */
    squat?: number;
    /** The right hand reaches toward `at`, `w` of the way (0–1), as when pressing or picking something. */
    reach?: { at: THREE.Vector3; w: number } | null;
  }): void {
    if (!this.fresh) return;
    this.guard.restore();
    const speed = this.shownSpeed;
    // lean: into the turn (more when fast), forward when speeding up, back when stopping
    const roll = o.grounded ? THREE.MathUtils.clamp(-o.turnRate * speed * 0.035, -0.2, 0.2) : 0;
    // (a landing squat tips the body forward a little too, the way real knees-and-hips landings do)
    const pitch = o.grounded ? THREE.MathUtils.clamp(o.accel * 0.012, -0.1, 0.12) + (o.squat ?? 0) * 0.9 : 0;
    const k = Math.min(1, dt * 8);
    this.root.rotation.z += (roll - this.root.rotation.z) * k;
    this.root.rotation.x += (pitch - this.root.rotation.x) * k;
    this.root.updateMatrixWorld(true);

    if (o.ground) this.plantFeet(dt, o.ground, o.baseY, o.grounded, o.squat ?? 0);
    if (o.saddle) this.holdReins(dt, o.saddle);
    if (o.reach && o.reach.w > 0.01) this.reachOut(o.reach.at, o.reach.w);
    this.turnHead(dt, o.look ?? null);
    this.guard.commit();
  }

  /** Each ankle's height above the ground under it (for tests). */
  debugFeet(ground: (x: number, z: number) => number | null): number[] {
    return [this.bone.foot_l, this.bone.foot_r].map((f) => {
      if (!f) return NaN;
      f.getWorldPosition(V1);
      const g = ground(V1.x, V1.z);
      return g === null ? NaN : +(V1.y - g).toFixed(3);
    }).concat([+this.drop.toFixed(3)]);
  }

  // ── inner workings ──────────────────────────────────────────────────────

  private mode: Move | "loco" = "idle";
  private rate = 1;
  private wantSpeed = 0;
  /** The speed the legs show (follows wantSpeed quickly, but not in a single frame). */
  private shownSpeed = 0;
  /** Where in the step cycle the feet are (0–1, shared by every gait so they blend in step). */
  private phase = 0;
  private weight = new Map<Move, number>();
  /** update() moved the bones this frame, so pose() may adjust them. */
  private fresh = false;
  private bone: Partial<Record<BoneName, THREE.Bone>> = {};
  /** How much the rider is moving with the animal (eases in and out). */
  private rideSway = 0;
  private rideT = 0;
  private footOff = [0, 0];
  private drop = 0;
  /** How far the body is lowered so a child's shorter legs reach the ground (model units). */
  private legLift = 0;
  private lookYaw = 0;
  private readonly guard = new BoneGuard();
  private lookPitch = 0;

  private action(move: Move): THREE.AnimationAction | null {
    let a = this.actions.get(move);
    if (!a) {
      const clip = kit!.clips.get(CLIP[move]);
      if (!clip) return null;
      a = this.mixer.clipAction(clip);
      if (ONCE.has(move)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      a.setEffectiveWeight(0);
      a.play();
      this.actions.set(move, a);
      this.weight.set(move, 0);
    }
    return a;
  }

  /** World units per model unit (the model sits inside a scaled kid). */
  private unit(): number {
    // (shorter legs take shorter steps)
    return this.root.getWorldScale(V1).y * CHILD_LEG;
  }

  private tick(dt: number): void {
    const want = new Map<Move, number>();
    const gaits = kit!.gaits;
    if (this.mode === "loco" && gaits.length) {
      // the legs catch up with the body fast, but slow down over a short "stopping" step
      const diff = this.wantSpeed - this.shownSpeed;
      this.shownSpeed += THREE.MathUtils.clamp(diff, -16 * dt, 20 * dt);
      const unit = this.unit();
      const v = this.shownSpeed / unit; // in model units, like the gait speeds
      // which two gaits, and how far between them
      let a = 0, b = 0, t = 0;
      if (v >= gaits[gaits.length - 1].speed) a = b = gaits.length - 1;
      else {
        while (b < gaits.length - 1 && v > gaits[b].speed) b++;
        a = Math.max(0, b - 1);
        t = a === b ? 0 : THREE.MathUtils.clamp((v - gaits[a].speed) / (gaits[b].speed - gaits[a].speed), 0, 1);
      }
      // distance covered by one full step cycle, blended
      const stride = (g: Gait) => g.speed * g.clip.duration;
      const len = stride(gaits[a]) * (1 - t) + stride(gaits[b]) * t;
      // barely moving: mostly standing, legs shuffling gently
      const moving = THREE.MathUtils.clamp((v - 0.05) / (gaits[0].speed * 0.45), 0, 1);
      this.phase = (this.phase + (Math.max(v, gaits[0].speed * 0.35 * moving) / len) * dt) % 1;
      want.set("idle", 1 - moving);
      want.set(gaits[a].move, (want.get(gaits[a].move) ?? 0) + moving * (1 - t));
      if (b !== a) want.set(gaits[b].move, moving * t);
      for (const g of gaits) {
        const act = this.action(g.move);
        if (!act) continue;
        act.timeScale = 0;
        act.time = ((this.phase + g.offset) % 1) * g.clip.duration;
      }
    } else {
      // not on foot: the legs' speed fades so landing starts from a stand
      this.shownSpeed = Math.max(0, this.shownSpeed - 20 * dt);
      want.set(this.mode as Move, 1);
      const act = this.action(this.mode as Move);
      if (act) act.timeScale = this.rate;
    }
    if (want.has("idle")) {
      const idle = this.action("idle");
      if (idle) idle.timeScale = 1;
    }

    // fade every move toward its target weight, then share the weights out so they add up to 1
    const fade = Math.min(1, dt / 0.16);
    let sum = 0;
    for (const [m] of this.actions) {
      const w0 = this.weight.get(m) ?? 0;
      const w = w0 + ((want.get(m) ?? 0) - w0) * fade;
      this.weight.set(m, w < 0.002 ? 0 : w);
      sum += this.weight.get(m)!;
    }
    for (const [m, act] of this.actions) {
      const w = sum > 0 ? this.weight.get(m)! / sum : 0;
      act.enabled = w > 0;
      act.setEffectiveWeight(w);
    }
    this.mixer.update(dt);
    this.fresh = true;
  }

  /** Two-bone leg IK: lower the hips to the lower foot's ground, bend the other knee to reach its own. */
  private plantFeet(dt: number, ground: (x: number, z: number) => number | null, baseY: number, grounded: boolean, squat = 0): void {
    const legs = [["thigh_l", "calf_l", "foot_l"], ["thigh_r", "calf_r", "foot_r"]] as const;
    const k = Math.min(1, dt * 14);
    for (let i = 0; i < 2; i++) {
      const foot = this.bone[legs[i][2]];
      let off = 0;
      if (grounded && foot) {
        foot.getWorldPosition(V1);
        const g = ground(V1.x, V1.z);
        if (g !== null) off = THREE.MathUtils.clamp(g - baseY, -0.4, 0.35);
      }
      this.footOff[i] += (off - this.footOff[i]) * k;
    }
    // the hips sink to the lower foot's ground, plus any landing squat (the knees bend to make up for it)
    const drop = Math.max(0, -Math.min(this.footOff[0], this.footOff[1])) + (grounded ? squat : 0);
    this.drop = drop;
    const parentScale = this.root.parent ? this.root.parent.getWorldScale(V2).y : 1;
    this.root.position.y = -drop / parentScale - this.legLift;
    if (drop < 0.004 && Math.abs(this.footOff[0]) < 0.004 && Math.abs(this.footOff[1]) < 0.004) return;
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const [th, ca, fo] = legs[i];
      const thigh = this.bone[th], calf = this.bone[ca], foot = this.bone[fo];
      if (!thigh || !calf || !foot) continue;
      const target = foot.getWorldPosition(V3).add(V4.set(0, this.footOff[i] + drop, 0));
      this.guard.mark(thigh);
      this.guard.mark(calf);
      solveLeg(thigh, calf, foot, target);
    }
  }

  /**
   * Riding: both hands hold the reins in front of the tummy and go with the animal's stride (forward
   * and down on each beat, a little loose), and the body leans in and rocks when it goes fast.
   */
  private holdReins(dt: number, s: Saddle): void {
    const b = this.bone;
    if (!b.pelvis || !b.thigh_l || !b.calf_l) return;
    this.rideT += dt;
    const go = THREE.MathUtils.clamp(s.speed / 7, 0, 1);
    this.rideSway += (go - this.rideSway) * Math.min(1, dt * 4);
    const a = this.rideSway, ph = s.phase * Math.PI * 2;
    // the body: lean forward when going fast, rock with each stride
    if (b.spine_01) {
      this.guard.mark(b.spine_01);
      const axis = V1.set(1, 0, 0).transformDirection(this.root.matrixWorld);
      turnBoneWorld(b.spine_01, Q4.setFromAxisAngle(axis, 0.04 + a * 0.2 + Math.sin(ph) * (0.03 + a * 0.06)));
      b.spine_01.updateWorldMatrix(false, true);
    }
    // the hands, in the body's space: low in front of the tummy, a fist's width apart
    const toRoot = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const hip = b.pelvis.getWorldPosition(V2).applyMatrix4(toRoot);
    const u = b.thigh_l.getWorldPosition(V3).distanceTo(b.calf_l.getWorldPosition(V4)) / this.root.getWorldScale(V4).y;
    const breathe = Math.sin(this.rideT * 1.7) * 0.015;
    for (const [side, up, low, hand] of [[1, b.upperarm_l, b.lowerarm_l, b.hand_l], [-1, b.upperarm_r, b.lowerarm_r, b.hand_r]] as const) {
      if (!up || !low || !hand) continue;
      const lag = side > 0 ? 0 : 0.35; // the hands don't move quite together
      const bar = s.bar ? 1 : 0;
      const t = V5.set(
        hip.x + side * (0.2 + bar * 0.45) * u,
        hip.y + (0.4 + bar * 0.35 + breathe + Math.cos(ph - lag) * 0.06 * a) * u,
        hip.z + (0.4 + bar * 0.75 + a * 0.06 + Math.sin(ph - lag) * 0.07 * a) * u,
      ).applyMatrix4(this.root.matrixWorld);
      this.guard.mark(up);
      this.guard.mark(low);
      this.guard.mark(hand);
      solveLeg(up, low, hand, t.clone());
    }
  }

  /** The right arm reaches out toward `at` (world space), blended `w` of the way from where it is. */
  private reachOut(at: THREE.Vector3, w: number): void {
    const up = this.bone.upperarm_r, low = this.bone.lowerarm_r, hand = this.bone.hand_r;
    if (!up || !low || !hand) return;
    this.root.updateMatrixWorld(true);
    const from = hand.getWorldPosition(V1);
    const t = V5.copy(from).lerp(at, THREE.MathUtils.clamp(w, 0, 1));
    this.guard.mark(up);
    this.guard.mark(low);
    this.guard.mark(hand);
    solveLeg(up, low, hand, t.clone());
  }

  /** Turn the neck and head (a share each) toward `look`, if it's in front; back to straight if not. */
  private turnHead(dt: number, look: THREE.Vector3 | null): void {
    const head = this.bone.Head, neck = this.bone.neck_01;
    if (!head || !neck) return;
    let yaw = 0, pitch = 0;
    if (look) {
      const hp = this.root.worldToLocal(head.getWorldPosition(V1));
      const tp = this.root.worldToLocal(V2.copy(look));
      const dx = tp.x - hp.x, dy = tp.y - hp.y, dz = tp.z - hp.z;
      const y = Math.atan2(dx, dz);
      if (Math.abs(y) < 1.9) {
        yaw = THREE.MathUtils.clamp(y, -1.1, 1.1);
        pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.45, 0.5);
      }
    }
    const k = Math.min(1, dt * 4);
    this.lookYaw += (yaw - this.lookYaw) * k;
    this.lookPitch += (pitch - this.lookPitch) * k;
    if (Math.abs(this.lookYaw) < 0.002 && Math.abs(this.lookPitch) < 0.002) return;
    const rootQ = this.root.getWorldQuaternion(Q1);
    for (const [bone, share] of [[neck, 0.4], [head, 0.6]] as const) {
      // the turn, in the character's own frame, carried into world space
      Q2.setFromEuler(E1.set(this.lookPitch * share, this.lookYaw * share, 0, "YXZ"));
      Q3.copy(rootQ).multiply(Q2).multiply(Q4.copy(rootQ).invert());
      this.guard.mark(bone);
      turnBoneWorld(bone, Q3);
      bone.updateWorldMatrix(false, true);
    }
  }

  /** Show a feeling on the face for a while (seconds; 0 = until told otherwise). */
  feel(mood: Mood, secs = 0): void {
    this.eyes?.feel(mood, secs);
  }
  get feeling(): Mood { return this.eyes?.feeling ?? "calm"; }

  /** How closed the eyes are right now (0 open, 1 shut: blinking). */
  get eyesShut(): number {
    return this.eyes?.shut ?? 0;
  }

  /** Blinks so far (for tests). */
  get blinks(): number {
    return this.eyes?.blinks ?? 0;
  }

  /** Where the head is (world space): eating brings the hand up to it. */
  headPos(): THREE.Vector3 | null {
    return this.bone.Head ? this.bone.Head.getWorldPosition(new THREE.Vector3()) : null;
  }

  /** Where the right hand is (world space, for tests). */
  handPos(): THREE.Vector3 | null {
    return this.bone.hand_r ? this.bone.hand_r.getWorldPosition(new THREE.Vector3()) : null;
  }

  /** How far the head is turned from the body (radians, for tests). */
  headYaw(): number {
    const h = this.bone.Head;
    if (!h) return 0;
    const hq = h.getWorldQuaternion(new THREE.Quaternion());
    const rq = this.root.getWorldQuaternion(new THREE.Quaternion());
    const rel = rq.invert().multiply(hq);
    return new THREE.Euler().setFromQuaternion(rel, "YXZ").y;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    for (const m of this.owned) m.dispose();
    this.root.removeFromParent();
  }
}

export function makeHuman(look: HumanLook): Human | null {
  return kit ? new Human(look) : null;
}
