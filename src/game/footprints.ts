/**
 * footprints.ts — prints pressed into sand and dusty paths: a kid's shoe prints, one foot then the
 * other, and a pet's little paw prints. They slowly fade away, like sand smoothing over.
 * All the prints are one mesh (a quad each, from a pool), so they cost a single draw.
 */
import * as THREE from "three";

const MAX = 220;
const LIFE = 14;

function printTexture(): THREE.CanvasTexture {
  // left half: a shoe sole; right half: a paw
  const c = document.createElement("canvas");
  c.width = 128; c.height = 64;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  // shoe (pointing up the canvas): a rounded toe, a narrow waist and a heel
  x.beginPath(); x.ellipse(32, 20, 13, 17, 0, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.ellipse(32, 49, 10, 11, 0, 0, Math.PI * 2); x.fill();
  x.fillRect(24, 22, 16, 24);
  // paw: a pad and four toes
  x.beginPath(); x.ellipse(96, 42, 13, 11, 0, 0, Math.PI * 2); x.fill();
  for (const [tx, ty] of [[80, 24], [90, 16], [102, 16], [112, 24]]) { x.beginPath(); x.ellipse(tx, ty, 5.5, 7, 0, 0, Math.PI * 2); x.fill(); }
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export class Footprints {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private col: Float32Array;
  private born = new Float32Array(MAX).fill(-99);
  private next = 0;
  private time = 0;
  private colour = new THREE.Color();

  constructor() {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 4 * 3);
    this.col = new Float32Array(MAX * 4 * 4);
    const uv = new Float32Array(MAX * 4 * 2);
    const idx: number[] = [];
    for (let i = 0; i < MAX; i++) {
      const v = i * 4;
      idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      map: printTexture(), vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /**
   * Press a print at (x, y, z) facing `facing` (radians, 0 = +z). `ground` is the colour of the sand
   * there: the print is a darker, damp-looking shade of it. `paw` for an animal's print.
   */
  add(x: number, y: number, z: number, facing: number, ground: number, paw = false, size = 1): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.born[i] = this.time;
    const hw = (paw ? 0.08 : 0.09) * size, hl = (paw ? 0.08 : 0.17) * size;
    const s = Math.sin(facing), c = Math.cos(facing);
    // corners: back-left, back-right, front-right, front-left (front is toward the facing)
    const corners = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]];
    corners.forEach(([lx, lz], k) => {
      const o = (i * 4 + k) * 3;
      this.pos[o] = x + lx * c + lz * s;
      this.pos[o + 1] = y + 0.04;
      this.pos[o + 2] = z - lx * s + lz * c;
    });
    const uv = this.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
    const u0 = paw ? 0.5 : 0, u1 = paw ? 1 : 0.5;
    uv.setXY(i * 4, u0, 0); uv.setXY(i * 4 + 1, u1, 0); uv.setXY(i * 4 + 2, u1, 1); uv.setXY(i * 4 + 3, u0, 1);
    uv.needsUpdate = true;
    this.colour.setHex(ground).multiplyScalar(0.36);
    for (let k = 0; k < 4; k++) {
      const o = (i * 4 + k) * 4;
      this.col[o] = this.colour.r; this.col[o + 1] = this.colour.g; this.col[o + 2] = this.colour.b; this.col[o + 3] = 0.85;
    }
    (this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Fade the prints as the sand smooths over. */
  update(dt: number): void {
    this.time += dt;
    for (let i = 0; i < MAX; i++) {
      const age = this.time - this.born[i];
      const a = age < 0 || age > LIFE ? 0 : 0.85 * Math.min(1, (LIFE - age) / 4);
      for (let k = 0; k < 4; k++) this.col[(i * 4 + k) * 4 + 3] = a;
    }
    (this.mesh.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
  }

  /** How many prints can be seen now. */
  get count(): number {
    let n = 0;
    for (let i = 0; i < MAX; i++) { const age = this.time - this.born[i]; if (age >= 0 && age < LIFE) n++; }
    return n;
  }

  clear(): void {
    this.born.fill(-99);
  }
}
