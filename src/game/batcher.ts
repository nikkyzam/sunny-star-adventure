/**
 * batcher.ts — draws the world's still things in a few big batches instead of one at a time.
 *
 * Each separate mesh (a fence post, a flower, a window) costs a draw call, and thousands of them are
 * what make a big island slow on a tablet. So once a level has settled, every mesh that has kept
 * still and shares its look with others (the same kind of material and settings, in any colour) is
 * copied into one BatchedMesh per look, with its own colour.
 *
 * The original stays where it was, so the game can still move it, hide it, recolour it or take it
 * away; it just sits on a layer the camera doesn't draw. Every frame the batches follow the
 * originals: shown and hidden with them, recoloured with them. One that moves (more than a nudge),
 * changes its material or shape, or leaves the world goes back to being drawn by itself.
 *
 * `?batch=0` turns it off (to compare).
 */
import * as THREE from "three";

/** The layer the batched originals sit on (the camera and the shadows only see layer 0). */
const AWAY = 7;
/** Materials that batch safely (no custom shaders). */
const LOOKS = new Set(["MeshStandardMaterial", "MeshLambertMaterial", "MeshPhongMaterial", "MeshBasicMaterial", "MeshToonMaterial", "MeshMatcapMaterial"]);
/** Material settings that don't change how it draws (the colour goes on each copy). */
const SKIP = new Set(["uuid", "name", "id", "version", "userData", "color", "type"]);
const ENTRY = Symbol("batched");
/** On the originals' parents: the frame they were last worked out, and whether shown (see state()). */
const SEEN = Symbol("seen");
const STATE = Symbol("state");
const NO_HOOK = THREE.Object3D.prototype.onBeforeRender;
const NO_AFTER = THREE.Object3D.prototype.onAfterRender;
const NO_COMPILE = THREE.Material.prototype.onBeforeCompile;
/** How long a mesh must keep still before it's batched. */
const SETTLE_MS = 750;
/**
 * Batches are split into squares this wide, and a whole square is skipped when it's out of view.
 * (Checking each copy every frame costs more than drawing them on a slow tablet.)
 */
const CELL = 40;

type Look = THREE.Material & {
  color: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number; map?: THREE.Texture | null;
  roughness?: number; metalness?: number;
};

interface Entry {
  mesh: THREE.Mesh;
  /** The batch drawing it; null once it's drawn by itself again. */
  batch: THREE.BatchedMesh | null;
  id: number;
  /** Its matrixWorld when last copied to the batch. */
  m: Float64Array;
  vis: boolean;
  moves: number;
  mat: Look;
  geo: THREE.BufferGeometry;
  cast: boolean;
  recv: boolean;
}

interface MatWatch {
  mat: Look; key: string; entries: Entry[]; dead: boolean;
  r: number; g: number; b: number;
  er: number; eg: number; eb: number; ei: number;
  op: number; tr: boolean; vi: boolean; map: THREE.Texture | null; side: number; ro: number; me: number;
}

interface GeoWatch {
  geo: THREE.BufferGeometry; entries: Entry[]; dead: boolean;
  p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; pv: number;
  n: unknown; nv: number; i: THREE.BufferAttribute | null; iv: number; ds: number; dc: number;
}

type Tagged = THREE.Object3D & { [ENTRY]?: Entry };
type Marked = THREE.Object3D & { [SEEN]?: number; [STATE]?: number };

/** What a material looks like, apart from its colour (null: leave it alone). */
function lookKey(m: THREE.Material): string | null {
  if (!LOOKS.has(m.type) || m.transparent || !m.visible || m.onBeforeCompile !== NO_COMPILE || !(m as Look).color) return null;
  const parts: string[] = [m.type, `alphaTest=${m.alphaTest}`];
  const rec = m as unknown as Record<string, unknown>;
  for (const name of Object.keys(m).sort()) {
    if (SKIP.has(name) || name.charCodeAt(0) === 95) continue; // (and the _private ones)
    const v = rec[name];
    if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean" || typeof v === "string") parts.push(`${name}=${v}`);
    else if ((v as THREE.Color).isColor) parts.push(`${name}=${(v as THREE.Color).getHexString()}`);
    else if ((v as THREE.Texture).isTexture) parts.push(`${name}=${(v as THREE.Texture).uuid}`);
    else if ((v as THREE.Vector2).isVector2) parts.push(`${name}=${(v as THREE.Vector2).x},${(v as THREE.Vector2).y}`);
    else if ((v as THREE.Euler).isEuler) { const e = v as THREE.Euler; parts.push(`${name}=${e.x},${e.y},${e.z},${e.order}`); }
    else if (Array.isArray(v)) { if (v.length) return null; }
    else if (typeof v === "object") parts.push(`${name}=${JSON.stringify(v)}`);
    else return null; // (a function of its own, or something new: leave it alone)
  }
  return parts.join("|");
}

/** A geometry's attribute layout (null: it can't be batched). */
function shapeKey(g: THREE.BufferGeometry): string | null {
  if (Object.keys(g.morphAttributes).length || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return null;
  const pos = g.attributes.position;
  if (!pos || pos.count === 0) return null;
  const parts: string[] = [g.index ? "i" : "n"];
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.attributes[name];
    if ((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return null;
    parts.push(`${name}:${a.itemSize}:${a.normalized}:${(a as THREE.BufferAttribute).array.constructor.name}`);
  }
  return parts.join(",");
}

function candidate(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  return m.isMesh === true && !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh
    && !(m as THREE.BatchedMesh).isBatchedMesh && !Array.isArray(m.material) && m.layers.mask === 1 && m.frustumCulled
    && m.renderOrder === 0 && m.onBeforeRender === NO_HOOK && m.onAfterRender === NO_AFTER && !m.userData.noBatch
    && !m.customDepthMaterial && !m.customDistanceMaterial; // (a shadow of its own shape)
}

function collect(o: THREE.Object3D, out: THREE.Mesh[]): void {
  if (o.userData.noBatch || o.userData.hideInPhoto) return;
  if (candidate(o)) out.push(o);
  for (const c of o.children) collect(c, out);
}

function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

function same(a: Float64Array, b: number[]): boolean {
  for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class Batcher {
  /** Holds the batches (add it to the scene). */
  readonly group = new THREE.Group();
  enabled = true;
  private roots: THREE.Object3D[] = [];
  private rootSet = new Set<THREE.Object3D>();
  private entries: Entry[] = [];
  private batches: THREE.BatchedMesh[] = [];
  private mats: MatWatch[] = [];
  private geos: GeoWatch[] = [];
  private stamp = 0;
  /** Meshes being watched to see if they keep still: their matrices when the watch began. */
  private watch: Map<THREE.Mesh, Float64Array> | null = null;
  private watchAt = 0;
  private rounds = 0;
  private matTurn = 0;
  private released = 0;
  /** Batches whose copies moved this frame (their bounds need redoing). */
  private moved = new Set<THREE.BatchedMesh>();
  /** Time spent each frame (ms, smoothed). */
  private cost = 0;

  constructor() {
    this.group.name = "batches";
  }

  /** A new world: watch which meshes keep still for a moment, then batch those. */
  start(roots: THREE.Object3D[]): void {
    this.clear();
    if (!this.enabled) return;
    this.roots = roots;
    this.rootSet = new Set(roots);
    this.rounds = 0;
    this.beginWatch(null);
  }

  /** Each frame, just before drawing. */
  update(): void {
    const t0 = performance.now();
    if (this.watch && t0 - this.watchAt >= SETTLE_MS) this.build();
    if (this.entries.length) this.sync();
    this.cost += (performance.now() - t0 - this.cost) * 0.05;
  }

  /** Put everything back as it was and drop the batches. */
  clear(): void {
    for (const e of this.entries) if (e.batch) this.unhook(e);
    for (const b of this.batches) {
      this.group.remove(b);
      b.dispose();
      (b.material as THREE.Material).dispose();
    }
    this.entries = [];
    this.batches = [];
    this.mats = [];
    this.geos = [];
    this.watch = null;
    this.roots = [];
    this.released = 0;
  }

  /** For tests and the perf hook. */
  stats(): { batches: number; batched: number; released: number; watching: boolean; ms: number } {
    let batched = 0;
    for (const e of this.entries) if (e.batch) batched++;
    return { batches: this.batches.length, batched, released: this.released, watching: this.watch !== null, ms: Math.round(this.cost * 100) / 100 };
  }

  /** Start watching meshes (all of them, or only those not yet batched or watched). */
  private beginWatch(only: THREE.Mesh[] | null): void {
    for (const r of this.roots) r.updateMatrixWorld(true);
    const list = only ?? [];
    if (!only) for (const r of this.roots) collect(r, list);
    this.watch = new Map(list.map((m) => [m, new Float64Array(m.matrixWorld.elements)]));
    this.watchAt = performance.now();
  }

  private build(): void {
    const watch = this.watch!;
    this.watch = null;
    this.rounds++;
    for (const r of this.roots) r.updateMatrixWorld(true);
    const list: THREE.Mesh[] = [];
    for (const r of this.roots) collect(r, list);
    const looks = new Map<THREE.Material, string | null>();
    const shapes = new Map<THREE.BufferGeometry, string | null>();
    const groups = new Map<string, THREE.Mesh[]>();
    const late: THREE.Mesh[] = [];
    for (const m of list) {
      if ((m as Tagged)[ENTRY]) continue; // (batched in an earlier round)
      const was = watch.get(m);
      if (!was) { late.push(m); continue; } // (it arrived since: watch it next round)
      if (!same(was, m.matrixWorld.elements)) continue; // (it moves: leave it be)
      const mat = m.material as THREE.Material;
      let lk = looks.get(mat);
      if (lk === undefined) looks.set(mat, (lk = lookKey(mat)));
      if (lk === null) continue;
      let sk = shapes.get(m.geometry);
      if (sk === undefined) shapes.set(m.geometry, (sk = shapeKey(m.geometry)));
      if (sk === null) continue;
      if (m.matrixWorld.determinant() < 0 && mat.side !== THREE.DoubleSide) continue; // (mirrored: it would draw inside out)
      const me = m.matrixWorld.elements;
      const key = `${lk}#${sk}#${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}#${Math.floor(me[12] / CELL)},${Math.floor(me[14] / CELL)}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push(m);
    }
    const matW = new Map<THREE.Material, MatWatch>(this.mats.map((w) => [w.mat, w]));
    const geoW = new Map<THREE.BufferGeometry, GeoWatch>(this.geos.map((w) => [w.geo, w]));
    for (const members of groups.values()) {
      if (members.length < 2) continue; // (one on its own gains nothing)
      const geos = new Map<THREE.BufferGeometry, number>();
      let verts = 0, idx = 0;
      for (const m of members) {
        if (geos.has(m.geometry)) continue;
        geos.set(m.geometry, -1);
        verts += m.geometry.attributes.position.count;
        idx += m.geometry.index?.count ?? 0;
      }
      const look = (members[0].material as Look).clone() as Look;
      look.color.set(0xffffff); // (each copy brings its own colour)
      const b = new THREE.BatchedMesh(members.length, verts, Math.max(1, idx), look);
      b.name = "batch";
      b.castShadow = members[0].castShadow;
      b.receiveShadow = members[0].receiveShadow;
      b.perObjectFrustumCulled = false; // (the whole square is culled instead: no work each frame)
      b.sortObjects = false;
      for (const m of members) {
        let gid = geos.get(m.geometry)!;
        if (gid < 0) geos.set(m.geometry, (gid = b.addGeometry(m.geometry)));
        const id = b.addInstance(gid);
        const mat = m.material as Look;
        b.setMatrixAt(id, m.matrixWorld);
        b.setColorAt(id, mat.color);
        const vis = shown(m);
        if (!vis) b.setVisibleAt(id, false);
        const e: Entry = {
          mesh: m, batch: b, id, m: new Float64Array(m.matrixWorld.elements), vis, moves: 0,
          mat, geo: m.geometry, cast: m.castShadow, recv: m.receiveShadow,
        };
        (m as Tagged)[ENTRY] = e;
        m.layers.set(AWAY);
        this.entries.push(e);
        let w = matW.get(mat);
        if (!w) matW.set(mat, (w = this.snapMat(mat, looks.get(mat)!)));
        w.entries.push(e);
        let gw = geoW.get(m.geometry);
        if (!gw) geoW.set(m.geometry, (gw = this.snapGeo(m.geometry)));
        gw.entries.push(e);
      }
      b.computeBoundingSphere();
      this.group.add(b);
      this.batches.push(b);
    }
    this.mats = [...matW.values()];
    this.geos = [...geoW.values()];
    // things that arrived while watching get their own turn (a couple of rounds at most)
    if (late.length && this.rounds < 3) this.beginWatch(late);
  }

  private snapMat(mat: Look, key: string): MatWatch {
    const w: MatWatch = { mat, key, entries: [], dead: false, r: 0, g: 0, b: 0, er: 0, eg: 0, eb: 0, ei: 0, op: 0, tr: false, vi: true, map: null, side: 0, ro: 0, me: 0 };
    this.remember(w);
    return w;
  }

  private remember(w: MatWatch): void {
    const m = w.mat;
    w.r = m.color.r; w.g = m.color.g; w.b = m.color.b;
    w.er = m.emissive?.r ?? 0; w.eg = m.emissive?.g ?? 0; w.eb = m.emissive?.b ?? 0; w.ei = m.emissiveIntensity ?? 0;
    w.op = m.opacity; w.tr = m.transparent; w.vi = m.visible; w.map = m.map ?? null; w.side = m.side;
    w.ro = m.roughness ?? 0; w.me = m.metalness ?? 0;
  }

  private snapGeo(geo: THREE.BufferGeometry): GeoWatch {
    const p = geo.attributes.position, n = geo.attributes.normal;
    return {
      geo, entries: [], dead: false, p, pv: (p as THREE.BufferAttribute).version ?? 0, n, nv: (n as THREE.BufferAttribute | undefined)?.version ?? -1,
      i: geo.index, iv: geo.index?.version ?? -1, ds: geo.drawRange.start, dc: geo.drawRange.count,
    };
  }

  /** The batches follow the originals. */
  private sync(): void {
    const s = ++this.stamp;
    for (const e of this.entries) if (e.batch) this.check(e, s);
    for (const b of this.moved) b.computeBoundingSphere();
    this.moved.clear();
    for (const w of this.mats) {
      if (w.dead) continue;
      const m = w.mat, c = m.color, em = m.emissive;
      if (m.transparent !== w.tr || m.visible !== w.vi || m.opacity !== w.op || m.side !== w.side || (m.map ?? null) !== w.map
        || (m.emissiveIntensity ?? 0) !== w.ei || (em && (em.r !== w.er || em.g !== w.eg || em.b !== w.eb))
        || (m.roughness ?? 0) !== w.ro || (m.metalness ?? 0) !== w.me) {
        this.drop(w);
      } else if (c.r !== w.r || c.g !== w.g || c.b !== w.b) {
        w.r = c.r; w.g = c.g; w.b = c.b;
        for (const e of w.entries) if (e.batch) e.batch.setColorAt(e.id, c);
      }
    }
    // and, a few each frame, a full look at everything else about each material
    for (let k = 0; k < 4 && this.mats.length; k++) {
      const w = this.mats[this.matTurn++ % this.mats.length];
      if (!w.dead && lookKey(w.mat) !== w.key) this.drop(w);
    }
    for (const w of this.geos) {
      if (w.dead) continue;
      const g = w.geo, p = g.attributes.position, n = g.attributes.normal;
      if (p !== w.p || (p as THREE.BufferAttribute).version !== w.pv || n !== w.n || ((n as THREE.BufferAttribute | undefined)?.version ?? -1) !== w.nv
        || g.index !== w.i || (g.index?.version ?? -1) !== w.iv || g.drawRange.start !== w.ds || g.drawRange.count !== w.dc) {
        w.dead = true;
        for (const e of w.entries) this.release(e);
      }
    }
  }

  private drop(w: MatWatch): void {
    w.dead = true;
    for (const e of w.entries) this.release(e);
  }

  /** Each batched original: still in the world? shown? moved? (its parents are worked out once a frame) */
  private check(e: Entry, s: number): void {
    const mesh = e.mesh;
    const up = this.state(mesh.parent, s);
    if (up === 2 || mesh.material !== e.mat || mesh.geometry !== e.geo || mesh.castShadow !== e.cast || mesh.receiveShadow !== e.recv) {
      this.release(e); // (taken out of the world, or changed)
      return;
    }
    const vis = up === 1 && mesh.visible;
    if (vis !== e.vis) {
      e.vis = vis;
      e.batch!.setVisibleAt(e.id, vis);
    }
    const a = mesh.matrixWorld.elements, b = e.m;
    if (a[12] !== b[12] || a[13] !== b[13] || a[14] !== b[14] || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]
      || a[4] !== b[4] || a[5] !== b[5] || a[6] !== b[6] || a[8] !== b[8] || a[9] !== b[9] || a[10] !== b[10]) {
      // a nudge is followed; something that keeps moving is drawn by itself (no lag behind its riders)
      if (++e.moves > 2) this.release(e);
      else {
        b.set(a);
        e.batch!.setMatrixAt(e.id, mesh.matrixWorld);
        this.moved.add(e.batch!);
      }
    }
  }

  /** 1: shown, 0: hidden, 2: not in the world any more (each object worked out once a frame). */
  private state(o: THREE.Object3D | null, s: number): number {
    if (!o) return 2;
    const m = o as Marked;
    if (m[SEEN] === s) return m[STATE]!;
    let v: number;
    if (this.rootSet.has(o)) v = o.visible ? 1 : 0;
    else {
      const up = this.state(o.parent, s);
      v = up === 2 ? 2 : up === 1 && o.visible ? 1 : 0;
    }
    m[SEEN] = s;
    m[STATE] = v;
    return v;
  }

  /** Back to being drawn by itself. */
  private release(e: Entry): void {
    if (!e.batch) return;
    e.batch.setVisibleAt(e.id, false);
    this.unhook(e);
    this.released++;
  }

  private unhook(e: Entry): void {
    e.batch = null;
    e.mesh.layers.set(0);
    delete (e.mesh as Tagged)[ENTRY];
  }
}
