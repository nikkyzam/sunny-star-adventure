/**
 * titlestage.ts — the place the title screen shows: a flowery hill by the sea. The kid who is playing stands
 * on it with two friends, their pet, some lambs and a bunny. A path winds down to the water, and across the
 * bay are a little village and the Lighthouse of the story.
 *
 * Nine lamps stand along the path: each one the child has brought home is burning (story.ts), so the title
 * screen shows how far they have come. When all nine are home the Lighthouse shines too.
 *
 * It is its own small world, high above the first level (which is hidden meanwhile), with its own sky and
 * fog. Nothing here is walked on: boot.ts puts the kid on `stand` and films them (heroCamera).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makePet } from "./pets";
import { Player } from "./player";
import { neutralShade } from "./realism";
import { lookOf, safeLook } from "./profile";

/** How high above the first level the hill is, and how far below the kid's feet the sea lies. */
const Y = 70, SEA = -3.6;
export const TITLE_LAMPS = 9;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A small steady random number for thing number i (the same hill every time). */
const rnd = (i: number, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453; return v - Math.floor(v); };

/** The way down to the water: points (x, z) from beside the kid's feet to the landing stage. */
const PATH = new THREE.CatmullRomCurve3([[-0.2, 1.5], [0.5, -0.4], [2.3, -3], [2.5, -6], [0.9, -8.8], [1.6, -11.6], [4.4, -13.9], [6.6, -16.6]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
const PATH_PTS = PATH.getSpacedPoints(90);
const pathFar = (x: number, z: number) => { let m = 1e9; for (const p of PATH_PTS) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(m); };

/** The height of the hill (its top, where the kid stands, is 0). */
function hillAt(x: number, z: number): number {
  const d = Math.hypot(x * 0.8, z > 0 ? z * 0.75 : z);
  const roll = 0.16 * Math.sin(x * 0.55 + 1.2) * Math.cos(z * 0.42) + 0.07 * Math.sin(x * 1.3 - z * 0.9);
  return -0.0145 * d * d + roll * smooth(1.6, 5, d) - 0.05 * smooth(0.95, 0.2, pathFar(x, z));
}

export class TitleStage {
  readonly group = new THREE.Group();
  /** Where the kid stands. */
  readonly stand = new THREE.Vector3(0, Y + hillAt(0, 0), 0);
  readonly fog: THREE.Fog;
  private friends: { p: Player; at: THREE.Vector3; face: number; waveT: number }[] = [];
  private owned: { dispose(): void }[] = [];
  private lamps: { glass: THREE.MeshStandardMaterial; glow: THREE.Sprite }[] = [];
  private beams: THREE.Group;
  private beaconGlow: THREE.Sprite;
  private star: THREE.Group;
  private clouds: THREE.Mesh[] = [];
  private boats: THREE.Group[] = [];
  private gulls: { g: THREE.Group; wings: THREE.Mesh[]; k: number }[] = [];
  private flutters: { g: THREE.Group; wings: THREE.Mesh[]; k: number }[] = [];
  private animals: { g: THREE.Group; hop: number; k: number; face: number }[] = [];
  private foam: THREE.Mesh;
  private lit = -1;

  constructor(scene: THREE.Scene, readonly dusk: boolean, rich: boolean, plain: boolean, shade: { geo: THREE.BufferGeometry; mat: THREE.Material }) {
    const g = new THREE.Group();
    g.position.y = Y;
    this.group.add(g);
    const own = <T extends { dispose(): void }>(o: T): T => { this.owned.push(o); return o; };
    const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true, to: THREE.Object3D = g) => {
      const mesh = new THREE.Mesh(own(geo), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast; mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    /** One colour all over a geometry (so many small things can be one mesh). */
    const paint = (geo: THREE.BufferGeometry, hex: number, top?: number) => {
      const c = new THREE.Color(hex), t = new THREE.Color(top ?? hex), p = geo.getAttribute("position");
      geo.computeBoundingBox();
      const y0 = geo.boundingBox!.min.y, h = Math.max(1e-6, geo.boundingBox!.max.y - y0), a = new Float32Array(p.count * 3), v = new THREE.Color();
      for (let i = 0; i < p.count; i++) { v.copy(c).lerp(t, (p.getY(i) - y0) / h); a.set([v.r, v.g, v.b], i * 3); }
      geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
      return geo;
    };
    const join = (parts: THREE.BufferGeometry[]) => {
      const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p));
      for (const p of flat) p.deleteAttribute("uv");
      const m = mergeGeometries(flat)!;
      for (const p of [...parts, ...flat]) p.dispose();
      return m;
    };
    const tinted = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));

    // ── the sky: a clear blue morning, or a golden evening ──
    const stops = dusk
      ? [[0, "#7a6fc9"], [0.24, "#a98ad6"], [0.38, "#f0a3b4"], [0.46, "#ffc59a"], [0.5, "#ffe0b0"], [1, "#ffe0b0"]] as const
      : [[0, "#2f86e6"], [0.22, "#4fa6f2"], [0.36, "#86c9fb"], [0.46, "#c4e8ff"], [0.5, "#eaf8ff"], [1, "#eaf8ff"]] as const;
    const sc = document.createElement("canvas"); sc.width = 4; sc.height = 512;
    const sx = sc.getContext("2d")!, sg = sx.createLinearGradient(0, 0, 0, 512);
    for (const [at, c] of stops) sg.addColorStop(at, c);
    sx.fillStyle = sg; sx.fillRect(0, 0, 4, 512);
    const skyTex = own(new THREE.CanvasTexture(sc)); skyTex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(own(new THREE.SphereGeometry(420, 32, 24)), own(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })));
    dome.renderOrder = -2;
    g.add(dome);
    this.fog = new THREE.Fog(dusk ? 0xffd9ae : 0xdff3ff, 55, 330);

    // ── a rainbow over the bay ──
    {
      const bands = [0xff5a5f, 0xff9f43, 0xffe066, 0x7ed957, 0x5cb8ff, 0x7a7cf0, 0xb197fc], n = 64, pos: number[] = [], col: number[] = [], idx: number[] = [];
      bands.forEach((hex, b) => {
        const c = new THREE.Color(hex), r0 = 74 - b * 1.7, r1 = r0 - 1.7, base = pos.length / 3;
        for (let i = 0; i <= n; i++) {
          const a = Math.PI * (i / n), soft = Math.sin(a) * 0.3 + 0.12;
          for (const r of [r0, r1]) { pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); col.push(c.r, c.g, c.b, soft); }
          if (i < n) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
        }
      });
      const rg = own(new THREE.BufferGeometry());
      rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      rg.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
      rg.setIndex(idx);
      const bow = new THREE.Mesh(rg, own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false, toneMapped: false })));
      bow.position.set(-16, SEA - 26, -190); bow.renderOrder = -1;
      g.add(bow);
    }

    // ── the sea: pale and clear by the shore, deep blue farther out ──
    {
      const sea = new THREE.RingGeometry(0.5, 330, 72, 40), p = sea.getAttribute("position"), c = new Float32Array(p.count * 3);
      const near = new THREE.Color(dusk ? 0x7fc3c9 : 0x74e0dd), mid = new THREE.Color(dusk ? 0x5b8fc4 : 0x2fb2e6), far = new THREE.Color(dusk ? 0x8a86c4 : 0x2b86d8), v = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const r0 = Math.hypot(p.getX(i), p.getY(i)), r = Math.pow(r0 / 330, 2) * 330; // (more rings near the shore)
        if (r0 > 0) p.setXY(i, (p.getX(i) / r0) * r, (p.getY(i) / r0) * r);
        v.copy(near).lerp(mid, smooth(16, 34, r)).lerp(far, smooth(36, 120, r));
        c.set([v.r, v.g, v.b], i * 3);
      }
      sea.setAttribute("color", new THREE.BufferAttribute(c, 3));
      sea.rotateX(-Math.PI / 2);
      sea.computeVertexNormals();
      add(sea, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 })), 0, SEA, -2, false);
    }

    // ── the hill: green, sandy at the shore, with the path worn into it ──
    {
      const hill = new THREE.PlaneGeometry(46, 40, 184, 160).rotateX(-Math.PI / 2).translate(0, 0, -4), p = hill.getAttribute("position"), c = new Float32Array(p.count * 3), v = new THREE.Color();
      const lush = new THREE.Color(0x63c53f), light = new THREE.Color(0xa4e05a), sand = new THREE.Color(0xf6e2ae), way = new THREE.Color(0xf0d39a);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), h = hillAt(x, z);
        p.setY(i, h);
        const patch = 0.5 + 0.5 * Math.sin(x * 0.7 + Math.sin(z * 0.5) * 1.6) * Math.cos(z * 0.6 - x * 0.2);
        v.copy(lush).lerp(light, patch * 0.75);
        v.lerp(way, smooth(0.62, 0.4, pathFar(x, z)));
        v.lerp(sand, smooth(SEA + 1.05, SEA + 0.55, h));
        c.set([v.r, v.g, v.b], i * 3);
      }
      hill.setAttribute("color", new THREE.BufferAttribute(c, 3));
      hill.computeVertexNormals();
      add(hill, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), 0, 0, 0, false);
    }
    // a soft white edge where the water meets the sand
    {
      const pos: number[] = [], idx: number[] = [], n = 120;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        let r = 4; while (r < 40 && hillAt(dx * r, dz * r) > SEA) r += 0.1;
        for (const o of [-0.25, 0.3]) pos.push(dx * (r + o), 0, dz * (r + o));
        if (i < n) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      const f = own(new THREE.BufferGeometry());
      f.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); f.setIndex(idx); f.computeVertexNormals();
      this.foam = new THREE.Mesh(f, own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })));
      this.foam.position.y = SEA + 0.03;
      g.add(this.foam);
    }

    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3();
    const many = (geo: THREE.BufferGeometry, m: THREE.Material, list: { x: number; z: number; s: number; ry: number; tilt?: number; color?: number; y?: number }[], cast: boolean) => {
      const im = new THREE.InstancedMesh(own(geo), m, list.length), col = new THREE.Color();
      list.forEach((o, i) => {
        q4.setFromEuler(e4.set(o.tilt ?? 0, o.ry, 0, "YXZ"));
        im.setMatrixAt(i, m4.compose(p4.set(o.x, (o.y ?? hillAt(o.x, o.z)), o.z), q4, s4.setScalar(o.s)));
        if (o.color !== undefined) im.setColorAt(i, col.setHex(o.color));
      });
      im.castShadow = cast; im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
      this.owned.push(im);
      return im;
    };

    // ── grass: soft light blades, all with the hill's own light on them, so none turn dark ──
    {
      const blade = new THREE.BufferGeometry();
      const w = 0.026, P = [-w, 0, 0, w, 0, 0, -w * 0.82, 0.1, 0.012, w * 0.82, 0.1, 0.012, 0, 0.21, 0.055];
      blade.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 2, 1, 0, 2, 3, 1, 4, 3, 2]); // (drawn from both sides as a front: the back of a leaf turned dark)
      blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      const base = new THREE.Color(0xdcf2b8), tip = new THREE.Color(0xffffff);
      blade.setAttribute("color", new THREE.Float32BufferAttribute([base, base, base, base, tip].flatMap((c) => [c.r, c.g, c.b]), 3));
      const list: { x: number; z: number; s: number; ry: number; tilt: number; color: number }[] = [], greens = [0x86d94e, 0x9de35c, 0xb8ec70, 0x79cf49];
      const want = rich ? 5200 : plain ? 400 : 1500;
      for (let i = 0; list.length < want && i < want * 3; i++) {
        const a = rnd(i, 1) * Math.PI * 2, r = Math.pow(rnd(i, 2), 0.7) * 11, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 - 1.5;
        if (z > 4.6 || pathFar(x, z) < 0.55 || Math.hypot(x, z) < 0.45) continue;
        list.push({ x, z, s: 0.5 + rnd(i, 3) * 0.6, ry: rnd(i, 4) * 6.28, tilt: (rnd(i, 5) - 0.5) * 0.5, color: greens[i % 4] });
      }
      many(blade, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })), list, false);
    }

    // ── flowers: daisies, tulips and bluebells, in drifts ──
    {
      const stem = (h: number) => paint(new THREE.CylinderGeometry(0.009, 0.012, h, 5).translate(0, h / 2, 0), 0x4fa536);
      const leaf = (h: number, ry: number) => paint(new THREE.SphereGeometry(0.05, 6, 5).scale(0.35, 1.5, 0.9).translate(0.045, h, 0).rotateY(ry), 0x5cb83e);
      const daisy = [stem(0.26), leaf(0.08, 0.4)];
      for (let k = 0; k < 9; k++) daisy.push(paint(new THREE.SphereGeometry(0.036, 6, 5).scale(1.35, 0.3, 0.62).translate(0.062, 0, 0).rotateY((k / 9) * 6.283).rotateX(0.35).translate(0, 0.265, 0), 0xffffff));
      daisy.push(paint(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.6, 1).translate(0, 0.275, 0.006), 0xffc21a));
      const tulip = [stem(0.3), leaf(0.1, 0.2), leaf(0.13, 2.6)];
      const bell = [stem(0.24), leaf(0.07, 1.1)];
      const white = 0xffffff;
      for (let k = 0; k < 5; k++) tulip.push(paint(new THREE.SphereGeometry(0.05, 9, 8).scale(0.78, 1.25, 0.5).rotateX(-0.14).translate(0, 0.35, 0.024).rotateY((k / 5) * 6.283), white));
      for (let k = 0; k < 4; k++) bell.push(paint(new THREE.SphereGeometry(0.026, 7, 6).scale(1, 1.15, 1).translate(0.034, 0.15 + k * 0.034, 0).rotateY(k * 2.1), white));
      const kinds: [THREE.BufferGeometry[], number[], number][] = [
        [daisy, [0xffffff], 0], [tulip, [0xff4d6d, 0xff8fb8, 0xffb02e, 0xffd93d, 0xc77dff], 1], [bell, [0x5b8cff, 0x8f7bff, 0x4fb7ff], 2],
      ];
      // where the drifts are (x, z, how wide): round the kid's feet but never in front of them
      const drifts = [[-1.5, 2.0, 0.8], [1.7, 1.9, 0.8], [-2.7, 0.3, 0.9], [2.9, 0.4, 0.9], [-3.6, -2.6, 1.5], [4.6, -2.2, 1.5], [-1.1, -3.6, 1.1], [0.2, -6.4, 1.6], [5.4, -6.2, 1.8], [-5.8, -6.4, 2.2], [-2.4, 3.2, 0.7], [2.6, 3.1, 0.7]];
      kinds.forEach(([parts, hues, k]) => {
        // (the stalk keeps its green: the flower's colour is put on the white parts by hand, one geometry a hue)
        for (let h = 0; h < hues.length; h++) {
          const geo = join(parts.map((p) => p.clone()));
          const col = geo.getAttribute("color") as THREE.BufferAttribute, c = new THREE.Color(hues[h]);
          for (let i = 0; i < col.count; i++) if (col.getX(i) > 0.98 && col.getY(i) > 0.98 && col.getZ(i) > 0.98) col.setXYZ(i, c.r, c.g, c.b);
          const list: { x: number; z: number; s: number; ry: number; tilt: number }[] = [], n = Math.round((rich ? 1 : 0.55) * (k === 0 ? 120 : k === 1 ? 26 : 34));
          for (let i = 0; i < n; i++) {
            const id = i + k * 1000 + h * 97, d = drifts[Math.floor(rnd(id, 6) * drifts.length)], a = rnd(id, 7) * 6.283, r = Math.sqrt(rnd(id, 8)) * d[2];
            const x = d[0] + Math.cos(a) * r, z = d[1] + Math.sin(a) * r;
            if (pathFar(x, z) < 0.6) continue;
            list.push({ x, z, s: 0.75 + rnd(id, 9) * 0.55, ry: rnd(id, 10) * 6.283, tilt: 0.1 + rnd(id, 11) * 0.15 });
          }
          many(geo, tinted, list, rich);
        }
        for (const p of parts) p.dispose();
      });
    }

    // ── round leafy bushes, and a blossom tree at the left of the picture ──
    const puffs = (list: number[][], low: number, high: number) => join(list.map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 3).translate(x, y, z), low, high)));
    for (const [x, z, s] of [[4.3, -0.4, 0.8], [-4.4, 0.9, 0.7], [6.4, -4.4, 1.3], [-6.4, -9.2, 1.5], [8.2, -9.4, 1.4]]) {
      add(puffs([[0, 0.42, 0, 0.62], [0.55, 0.3, 0.16, 0.46], [-0.52, 0.28, 0.1, 0.44], [0.16, 0.26, 0.5, 0.4]], 0x3f9e3a, 0x8ad655).scale(s, s, s), tinted, x, hillAt(x, z), z);
    }
    {
      const tx = -4.1, tz = -3.3, ty = hillAt(tx, tz), bark = mat(0x8a5f43);
      const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.2, 0], [0.1, 1, 0.05], [-0.05, 2, 0], [0.12, 2.9, -0.05]].map(([a, b, c]) => new THREE.Vector3(a, b, c))), 14, 0.2, 10);
      add(trunk, bark, tx, ty, tz);
      for (const [ax, ay] of [[1.1, 3.5], [-1, 3.4]]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(ax * 0.5, 2.7, 0.1), new THREE.Vector3(ax, ay, 0.15)]), 10, 0.09, 8), bark, tx, ty, tz);
      const lumps = [[0, 3.95, 0, 1.0], [1.1, 3.6, 0.2, 0.78], [-1.05, 3.55, 0.1, 0.8], [0.45, 3.2, 0.7, 0.6], [-0.5, 3.15, 0.65, 0.58], [0.55, 4.55, -0.1, 0.7], [-0.6, 4.5, -0.2, 0.7], [1.75, 3.15, 0.3, 0.46], [-1.65, 3.1, 0.3, 0.48]];
      const crown: number[][] = [], bloom: { x: number; y: number; z: number; s: number; ry: number; tilt: number; color: number }[] = [];
      lumps.forEach(([x, y, z, r], k) => {
        crown.push([x, y, z, r * 0.86]);
        for (let i = 0; i < 16; i++) {
          // (points spread evenly over a ball)
          const h = 1 - (2 * (i + 0.5)) / 16, a = i * 2.39996 + k, w = Math.sqrt(1 - h * h);
          const dx = Math.cos(a) * w, dz = Math.sin(a) * w, q = r * (0.8 + rnd(i, 70 + k) * 0.14);
          crown.push([x + dx * q, y + h * q, z + dz * q, r * (0.3 + rnd(i, 80 + k) * 0.13)]);
          for (let n = 0; n < (rich ? 3 : 1); n++) {
            const t = r * (1.1 + rnd(i + n * 20, 90 + k) * 0.14), ja = a + (rnd(i + n * 20, 91 + k) - 0.5) * 0.9, jh = Math.max(-1, Math.min(1, h + (rnd(i + n * 20, 92 + k) - 0.5) * 0.35)), jw = Math.sqrt(1 - jh * jh);
            bloom.push({ x: tx + x + Math.cos(ja) * jw * t, y: ty + y + jh * t, z: tz + z + Math.sin(ja) * jw * t, s: 0.8 + rnd(i, 93 + n) * 0.6, ry: Math.PI / 2 - ja, tilt: 1.2 - jh * 1.1, color: [0xffffff, 0xffe9f2, 0xffd0e4][(i + n) % 3] });
          }
        }
      });
      const pinks = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: 0xff9cc4, emissiveIntensity: 0.22 }));
      neutralShade(pinks);
      add(join(crown.map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 2).translate(x, y, z), 0xf78fbb, 0xffc4dc))), pinks, tx, ty, tz);
      const five: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 5; k++) five.push(paint(new THREE.SphereGeometry(0.036, 6, 4).scale(1, 0.3, 0.8).translate(0.04, 0, 0).rotateY((k / 5) * 6.283), 0xffffff));
      five.push(paint(new THREE.SphereGeometry(0.018, 6, 4).translate(0, 0.012, 0), 0xffd23d));
      const petals = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xffd8e8, emissiveIntensity: 0.25 }));
      many(join(five), petals, bloom, false);
      const fallen = Array.from({ length: rich ? 60 : 24 }, (_, i) => { const a = rnd(i, 20) * 6.283, r = Math.sqrt(rnd(i, 21)) * 2.3, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r; return { x, z, y: hillAt(x, z) + 0.05, s: 0.7 + rnd(i, 22) * 0.6, ry: rnd(i, 23) * 6.28 }; });
      many(new THREE.CircleGeometry(0.04, 6).rotateX(-Math.PI / 2), mat(0xffb7d5, { side: THREE.DoubleSide }), fallen, false);
    }

    // ── the nine lamps along the path ──
    const halo = own(new THREE.CanvasTexture((() => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const x = c.getContext("2d")!, r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, "rgba(255,240,190,1)"); r.addColorStop(0.3, "rgba(255,214,110,0.55)"); r.addColorStop(1, "rgba(255,200,80,0)");
      x.fillStyle = r; x.fillRect(0, 0, 128, 128);
      return c;
    })()));
    const glowAt = (x: number, y: number, z: number, size: number, to: THREE.Object3D = g, fog = true) => {
      const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog, opacity: 0.85 })));
      s.position.set(x, y, z); s.scale.setScalar(size); s.renderOrder = 2;
      to.add(s);
      return s;
    };
    const post = own(join([
      paint(new THREE.CylinderGeometry(0.035, 0.05, 1.1, 10).translate(0, 0.55, 0), 0x6b4a34), paint(new THREE.CylinderGeometry(0.09, 0.06, 0.06, 12).translate(0, 1.1, 0), 0x4b3526),
      paint(new THREE.ConeGeometry(0.15, 0.12, 12).translate(0, 1.44, 0), 0x4b3526), paint(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 1.52, 0), 0xe2b23a),
    ])), glassGeo = own(new THREE.CylinderGeometry(0.1, 0.075, 0.25, 12));
    for (let i = 0; i < TITLE_LAMPS; i++) {
      const u = 0.25 + (i / (TITLE_LAMPS - 1)) * 0.65, p = PATH.getPointAt(u), t = PATH.getTangentAt(u), side = i % 2 ? 0.72 : -0.72;
      const x = p.x - t.z * side, z = p.z + t.x * side, y = hillAt(x, z);
      const l = new THREE.Group();
      l.position.set(x, y - 0.03, z);
      const a = new THREE.Mesh(post, tinted); a.castShadow = true;
      const glass = own(new THREE.MeshStandardMaterial({ color: 0xcfdbe6, emissive: 0xffb52e, emissiveIntensity: 0, roughness: 0.25 }));
      const b = new THREE.Mesh(glassGeo, glass); b.position.y = 1.26;
      l.add(a, b);
      g.add(l);
      const glow = glowAt(x, y + 1.24, z + 0.05, 1.25);
      glow.visible = false;
      this.lamps.push({ glass, glow });
    }
    // the landing stage at the end of the path, with a rowing boat
    {
      const wood = mat(0xb98a5c), planks: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 9; i++) planks.push(new THREE.BoxGeometry(1.3, 0.09, 0.34).translate(0, 0, -i * 0.4));
      for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, -3], [0.6, -3]]) planks.push(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8).translate(x, -0.35, z));
      const stage = add(join(planks), wood, 6.9, SEA + 0.4, -16.6);
      stage.rotation.y = -0.45;
    }

    // ── across the bay: the village on its green hills ──
    {
      const far = new THREE.Group();
      far.position.set(-15, SEA, -62);
      g.add(far);
      const mound = (x: number, z: number, r: number, h: number, c: number, t: number) => { const s = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h, r * 0.8); add(paint(s, c, t), tinted, x, -0.2, z, false, far); };
      mound(0, 0, 21, 0.9, 0xf6e2ae, 0xf6e2ae);
      mound(-5, -4, 13, 7.6, 0x63bd45, 0xa4dd62);
      mound(8, -5, 11, 5.4, 0x58b340, 0x96d65a);
      mound(-1, 3, 12, 3.4, 0x6cc64a, 0xaee468);
      const house = (x: number, y: number, z: number, wall: number, roof: number, s = 1, ry = 0) => {
        const parts = [paint(new THREE.BoxGeometry(2, 1.6, 1.8).translate(0, 0.8, 0), wall), paint(new THREE.CylinderGeometry(0.02, 1.62, 1.1, 4, 1).rotateY(Math.PI / 4).translate(0, 2.15, 0), roof),
          paint(new THREE.BoxGeometry(0.4, 0.8, 0.06).translate(0, 0.4, 0.92), 0x8a5a33)];
        for (const wx of [-0.62, 0.62]) parts.push(paint(new THREE.BoxGeometry(0.36, 0.4, 0.06).translate(wx, 0.95, 0.92), 0xfff3b0));
        const h = add(join(parts), tinted, x, y, z, true, far); h.scale.setScalar(s); h.rotation.y = ry;
      };
      house(-6.5, 2.2, 6.4, 0xfff4dc, 0xe8604c, 1, 0.2); house(-2.6, 2.7, 6.2, 0xd6ecff, 0x4a78d6, 1, -0.1); house(1.6, 2.6, 6.4, 0xffe1ec, 0xf08a3c, 1, 0.1);
      house(5.4, 1.9, 6, 0xf3f7d8, 0x3fa66b, 1, -0.25); house(-9.4, 4.9, 2.4, 0xffffff, 0xe8a33c, 1, 0.3); house(9.6, 4, 0.6, 0xfff4dc, 0xd1495b, 1, -0.2);
      // the church, with its steeple and cross
      add(join([
        paint(new THREE.BoxGeometry(2.6, 2.2, 3.4).translate(0, 1.1, 0), 0xffffff), paint(new THREE.CylinderGeometry(0.02, 2.2, 1.6, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.25).translate(0, 3, 0), 0x5a6fae),
        paint(new THREE.BoxGeometry(1.2, 4.2, 1.2).translate(0, 2.1, 1.9), 0xffffff), paint(new THREE.CylinderGeometry(0.01, 0.95, 2.1, 4, 1).rotateY(Math.PI / 4).translate(0, 5.25, 1.9), 0x5a6fae),
        paint(new THREE.BoxGeometry(0.1, 0.9, 0.1).translate(0, 6.6, 1.9), 0xe2b23a), paint(new THREE.BoxGeometry(0.5, 0.1, 0.1).translate(0, 6.75, 1.9), 0xe2b23a), paint(new THREE.BoxGeometry(0.6, 1.1, 0.06).translate(0, 0.55, 2.53), 0x8a5a33),
      ]), tinted, -3.4, 6.1, 1.4, true, far).scale.setScalar(1.1);
      const trees: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 26; i++) {
        const a = rnd(i, 30) * 6.283, r = 4 + rnd(i, 31) * 9, x = Math.cos(a) * r - 1, z = 4 + Math.sin(a) * 3.5, y = 1.4 + rnd(i, 32) * 1.2, s = 0.55 + rnd(i, 33) * 0.5;
        trees.push(paint(new THREE.IcosahedronGeometry(s, 2).translate(x, y + s, z), 0x3f9a3c, 0x83cf55));
      }
      add(join(trees), tinted, 0, 0.6, 0, true, far);
    }

    // ── the Lighthouse on its rock ──
    {
      const rock = new THREE.Group();
      rock.position.set(8.4, SEA, -52);
      rock.scale.setScalar(1.25);
      g.add(rock);
      add(puffs([[0, 0.1, 0, 3], [2.6, -0.2, 0.9, 1.9], [-2.7, -0.2, 0.5, 2.1], [0.6, -0.2, 2.3, 1.8], [-1, -0.3, -2, 2]], 0x9a8f86, 0xc9beb0).scale(1, 0.55, 1), tinted, 0, 0, 0, true, rock);
      add(new THREE.SphereGeometry(2.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1), mat(0x7bcb4e), 0, 1.05, 0, false, rock);
      const H = 9.4, r0 = 1.35, r1 = 0.88, at = (y: number) => r0 + (r1 - r0) * (y / H), parts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 5; k++) { const y0 = (k / 5) * H, y1 = ((k + 1) / 5) * H; parts.push(paint(new THREE.CylinderGeometry(at(y1), at(y0), y1 - y0, 32).translate(0, (y0 + y1) / 2, 0), k % 2 ? 0xd83a34 : 0xfffaf0)); }
      parts.push(paint(new THREE.CylinderGeometry(1.4, 1.1, 0.26, 32).translate(0, H + 0.1, 0), 0x2f3a46), paint(new THREE.TorusGeometry(1.34, 0.035, 6, 40).rotateX(Math.PI / 2).translate(0, H + 0.85, 0), 0x2f3a46));
      for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5).translate(Math.cos(a) * 1.34, H + 0.5, Math.sin(a) * 1.34), 0x2f3a46)); }
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; parts.push(paint(new THREE.BoxGeometry(0.06, 1.25, 0.06).translate(Math.cos(a) * 0.62, H + 0.85, Math.sin(a) * 0.62), 0x2f3a46)); }
      parts.push(paint(new THREE.SphereGeometry(0.78, 24, 12, 0, 6.283, 0, Math.PI / 2).translate(0, H + 1.45, 0), 0xd83a34), paint(new THREE.SphereGeometry(0.12, 10, 8).translate(0, H + 2.3, 0), 0xe2b23a));
      for (const [y, a] of [[2.6, 0.1], [4.7, 0.5], [6.8, 0]]) parts.push(paint(new THREE.BoxGeometry(0.34, 0.6, 0.12).translate(0, y, at(y)).rotateY(a), 0x4a78a6));
      parts.push(paint(new THREE.BoxGeometry(0.8, 1.5, 0.16).translate(0, 0.75, r0 - 0.02).rotateY(-0.2), 0x2f5d7c));
      add(join(parts), tinted, 0, 1.6, 0, true, rock);
      add(new THREE.SphereGeometry(0.34, 16, 12), own(new THREE.MeshBasicMaterial({ color: 0xfff1b0, toneMapped: false })), 0, 1.6 + H + 0.85, 0, false, rock);
      this.beaconGlow = glowAt(0, 1.6 + H + 0.85, 0.8, 5.5, rock, false);
      // its light goes slowly round once every lamp is home
      this.beams = new THREE.Group();
      this.beams.position.y = 1.6 + H + 0.85;
      const fade = document.createElement("canvas"); fade.width = 4; fade.height = 64;
      const fx = fade.getContext("2d")!, fgr = fx.createLinearGradient(0, 0, 0, 64); fgr.addColorStop(0, "#fff"); fgr.addColorStop(1, "#000"); fx.fillStyle = fgr; fx.fillRect(0, 0, 4, 64);
      const bm = own(new THREE.MeshBasicMaterial({ color: 0xffeeb0, alphaMap: own(new THREE.CanvasTexture(fade)), transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }));
      for (const s of [0, Math.PI]) { const b = new THREE.Mesh(own(new THREE.ConeGeometry(2.6, 26, 24, 1, true).translate(0, -13, 0).rotateZ(Math.PI / 2)), bm); b.rotation.y = s; this.beams.add(b); }
      rock.add(this.beams);
    }

    // ── clouds, two sailing boats, seagulls, butterflies ──
    const fluff = own(new THREE.MeshStandardMaterial({ color: dusk ? 0xffe3d2 : 0xffffff, emissive: dusk ? 0xf0a890 : 0xdcebfa, emissiveIntensity: 0.5, roughness: 1, fog: false }));
    neutralShade(fluff);
    [[-70, 40, -170, 1.5], [-22, 52, -190, 1.9], [44, 46, -180, 1.7], [92, 34, -165, 1.3], [16, 27, -200, 1.1], [-116, 30, -180, 1.6], [130, 52, -190, 1.8]].forEach(([x, y, z, s], k) => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) parts.push(new THREE.IcosahedronGeometry(3.2 + rnd(i, 40 + k) * 2.6 - Math.abs(i - 3) * 0.55, 3).scale(1.15, 0.8, 0.8).translate((i - 3) * 4, rnd(i, 50 + k) * 1.8, rnd(i, 60 + k) * 2));
      const c = add(join(parts), fluff, x, y, z, false); c.scale.setScalar(s); c.receiveShadow = false;
      this.clouds.push(c);
    });
    for (const [x, z, sail, s] of [[-6, -37, 0xffffff, 1.2], [17, -46, 0xffd166, 1.2]]) {
      const b = new THREE.Group();
      b.position.set(x, SEA, z); b.scale.setScalar(s); b.rotation.y = 0.5;
      const hull = new THREE.SphereGeometry(1, 20, 10, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(1.5, 0.62, 0.6);
      add(join([paint(hull, 0xd1493f), paint(new THREE.CylinderGeometry(1, 1, 0.08, 24).scale(1.5, 1, 0.6), 0xf3ddb3), paint(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 8).translate(0, 1.6, 0), 0x8a5a33)]), tinted, 0, 0.3, 0, true, b);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(1.25, 0.6, 0.1, 2.7); sh.lineTo(0, 2.7); sh.closePath();
      add(new THREE.ShapeGeometry(sh, 10), mat(sail, { side: THREE.DoubleSide }), 0.06, 0.65, 0, true, b);
      const jb = new THREE.Shape(); jb.moveTo(0, 0); jb.lineTo(-1.1, 0); jb.lineTo(0, 2.2); jb.closePath();
      add(new THREE.ShapeGeometry(jb), mat(sail, { side: THREE.DoubleSide }), -0.06, 0.65, 0, true, b);
      g.add(b);
      this.boats.push(b);
    }
    const flyer = (hex: number, w: number, h: number, body: number, into: { g: THREE.Group; wings: THREE.Mesh[]; k: number }[], k: number) => {
      // a gull's wing is long, narrow and bent back at the wrist; a butterfly's is round
      const wing = (s: number) => {
        if (into !== this.gulls) return new THREE.SphereGeometry(1, 10, 6).scale(w, 0.02, h).translate(s * w, 0, 0);
        const g2 = new THREE.BufferGeometry(), P = [0, 0, -0.16, 0, 0, 0.16, 0.5, 0.14, -0.2, 0.5, 0.14, 0.08, 1.15, 0.05, 0.12];
        g2.setAttribute("position", new THREE.Float32BufferAttribute(P.map((v, i) => (i % 3 ? v : v * s)), 3));
        g2.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
        g2.computeVertexNormals();
        return g2;
      };
      const f = new THREE.Group(), m = own(into === this.gulls ? new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, fog: false }) : new THREE.MeshStandardMaterial({ color: hex, side: THREE.DoubleSide, roughness: 0.8, emissive: hex, emissiveIntensity: 0.2 })), wings: THREE.Mesh[] = [];
      for (const s of [-1, 1]) { wings.push(add(wing(s), m, 0, 0, 0, false, f)); }
      add(new THREE.CapsuleGeometry(body, body * 4, 3, 8).rotateX(Math.PI / 2), into === this.gulls ? m : mat(0x4a3b2b), 0, 0, 0, false, f);
      g.add(f);
      into.push({ g: f, wings, k });
    };
    for (let k = 0; k < 5; k++) flyer(0xffffff, 0.62, 0.17, 0.075, this.gulls, k);
    for (const [k, hex] of [0xffa63d, 0x6fb7ff, 0xff86b6].entries()) flyer(hex, 0.055, 0.05, 0.01, this.flutters, k);

    // ── the little golden star that floats beside the kid ──
    {
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.075 : 0.155; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      sh.closePath();
      this.star = new THREE.Group();
      add(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3 }).translate(0, 0, -0.02), mat(0xffd23d, { emissive: 0xffa800, emissiveIntensity: 0.75, roughness: 0.35 }), 0, 0, 0, false, this.star);
      { const h = glowAt(0, 0, -0.06, 0.62, this.star); (h.material as THREE.SpriteMaterial).opacity = 0.5; this.star.scale.setScalar(0.72); }
      g.add(this.star);
    }

    // ── friends and animals ──
    const cast = (x: number, z: number, look: Parameters<typeof safeLook>[0], hat: number, face: number, waveT: number, size = 1) => {
      const p = new Player(lookOf(safeLook(look)));
      p.setHat(hat);
      const at = new THREE.Vector3(x, Y + hillAt(x, z), z);
      p.pos.copy(at); p.facing = face; p.group.rotation.y = face;
      p.group.scale.multiplyScalar(size);
      this.group.add(p.group);
      this.friends.push({ p, at, face, waveT });
      shadeAt(x, z, 1);
    };
    const shadeAt = (x: number, z: number, s: number) => { const b = new THREE.Mesh(shade.geo, shade.mat); b.rotation.x = -Math.PI / 2; b.position.set(x, hillAt(x, z) + 0.03, z); b.scale.setScalar(s); g.add(b); };
    // (`plain`: no graphics chip at all. Two more children cost such a computer seconds)
    if (!plain) cast(-1.45, -1.15, { body: 0, outfit: 5, skin: 4, hair: 2, hairColor: 1, clothes: 1 }, 13, 0.42, 2.6);
    if (!plain) cast(1.78, -1.3, { body: 1, outfit: 3, skin: 0, hair: 4, hairColor: 3, clothes: 3 }, 13, -0.38, 5.2);
    for (const [kind, x, z, s, hop, face] of [[6, -2.45, 0.35, 1.05, 0, 0.9], [6, -2.95, -0.75, 0.8, 0, 0.3], [8, 2.15, 0.55, 1.05, 1, -0.7], [6, 3.4, -4.2, 1.05, 0, -1.2], [6, -2.4, -6, 1, 0, 1.5], [3, 1.62, 1.05, 0.85, 1, -0.5]]) {
      const a = makePet(kind);
      if (!a) continue;
      a.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; this.owned.push(m.geometry, m.material as THREE.Material); } });
      a.position.set(x, hillAt(x, z), z); a.scale.setScalar(s); a.rotation.y = face;
      g.add(a);
      this.animals.push({ g: a, hop, k: this.animals.length, face });
      shadeAt(x, z, 0.6 * s);
    }
    shadeAt(0, 0, 1);
    this.setLamps(0, false);
    scene.add(this.group);
  }

  /** How many lamps are home (story.ts), and whether the Lighthouse shines again. */
  setLamps(n: number, shining: boolean): void {
    const key = n + (shining ? 100 : 0);
    if (key === this.lit) return;
    this.lit = key;
    this.lamps.forEach((l, i) => { const on = i < n; l.glow.visible = on; l.glass.emissiveIntensity = on ? 1.5 : 0; l.glass.color.setHex(on ? 0xffe9a8 : 0xcfdbe6); });
    this.beams.visible = shining;
    this.beaconGlow.visible = shining || this.dusk;
  }

  /** The friends dance along (a new outfit in the wardrobe). */
  cheer(): void { for (const f of this.friends) f.p.dance(); }

  /** `near`: the wardrobe is open and the camera is close (the star would float over a friend's face: away with it). */
  update(dt: number, t: number, near = false): void {
    for (const f of this.friends) {
      f.p.applyRemote(dt, f.at.x, f.at.y, f.at.z, 0, 0, 0, true, false, false, f.face, false);
      if ((f.waveT -= dt) <= 0) { f.waveT = 7 + Math.random() * 6; f.p.reach(null, "wave"); f.p.feel("happy", 3); }
    }
    for (const a of this.animals) {
      const s = Math.sin(t * 0.5 + a.k * 2.1);
      a.g.rotation.y = a.face + s * 0.22;
      const lift = a.hop ? Math.max(0, Math.sin(t * 5 + a.k)) * (Math.sin(t * 0.7 + a.k * 1.7) > 0.55 ? 0.12 : 0) : 0;
      a.g.position.y = hillAt(a.g.position.x, a.g.position.z) + lift;
      a.g.rotation.x = a.hop ? 0 : Math.max(0, Math.sin(t * 0.33 + a.k * 1.9)) * 0.1; // (a lamb has a nibble)
    }
    this.star.visible = !near;
    this.star.position.set(Math.cos(t * 0.6) * 0.1 - 0.62, 1.6 + Math.sin(t * 1.1) * 0.06, 0.25 + Math.sin(t * 0.6) * 0.12);
    this.star.rotation.y = Math.sin(t * 0.8) * 0.5;
    this.clouds.forEach((c, i) => { c.position.x += dt * (0.35 + i * 0.05); if (c.position.x > 190) c.position.x = -190; });
    this.boats.forEach((b, i) => { b.position.y = SEA + Math.sin(t * 0.9 + i * 2) * 0.09; b.rotation.z = Math.sin(t * 0.8 + i) * 0.05; b.position.x += dt * (i ? -0.12 : 0.14); });
    for (const f of this.gulls) {
      const a = t * 0.16 + f.k * 1.25, r = 16 + f.k * 2.5;
      f.g.position.set(8 + Math.cos(a) * r, 6.5 + f.k * 0.9 + Math.sin(t * 0.5 + f.k) * 0.6, -38 + Math.sin(a) * r * 0.5);
      f.g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.5);
      const flap = Math.sin(t * 5 + f.k) * (Math.sin(t * 0.6 + f.k * 2) > 0 ? 0.45 : 0.08);
      f.wings[0].rotation.z = flap + 0.12; f.wings[1].rotation.z = -flap - 0.12;
    }
    for (const f of this.flutters) {
      const a = t * 0.5 + f.k * 2.2, x = [-1.9, 1.9, 0.7][f.k] + Math.sin(a) * 0.7, z = [0.7, 0.8, -2][f.k] + Math.cos(a * 0.8) * 0.6;
      f.g.position.set(x, hillAt(x, z) + 0.62 + Math.sin(a * 2.3) * 0.18, z);
      f.g.rotation.set(-0.35, a + 1.2, 0);
      const flap = 0.25 + Math.abs(Math.sin(t * 8 + f.k)) * 0.95;
      f.wings[0].rotation.z = -flap; f.wings[1].rotation.z = flap;
    }
    const wash = 1 + Math.sin(t * 0.7) * 0.012;
    this.foam.scale.set(wash, 1, wash);
    this.beams.rotation.y = t * 0.35;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
  }
}
