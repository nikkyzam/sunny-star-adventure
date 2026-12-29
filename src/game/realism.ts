/**
 * realism.ts — small touches that make people look less like plastic toys:
 *  - fabric: clothes get a fine woven texture (threads you can see up close, a soft bump in the
 *    light) and a velvety sheen at the edges, like real cotton and wool.
 *  - skin: a soft, warm sheen at the edges (light passing through, like real skin), not shiny.
 *  - hair: the hairstyle's own strand texture is kept, turned grey and tinted, so hair has strands
 *    and shine instead of being one flat color.
 * Everything here is made once and shared.
 */
import * as THREE from "three";

let weave: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;

/** A fine cloth weave: crossing threads with a little unevenness, light around 1 so it barely tints. */
function weaveTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (weave) return weave;
  const N = 64;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d")!;
  const img = x.createImageData(N, N);
  const b = document.createElement("canvas");
  b.width = b.height = N;
  const bx = b.getContext("2d")!;
  const bimg = bx.createImageData(N, N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      // over-under: threads along i on even cells, along j on odd ones
      const cell = ((i >> 2) + (j >> 2)) & 1;
      const u = (i % 4) / 3, v = (j % 4) / 3;
      const thread = cell ? Math.sin(v * Math.PI) : Math.sin(u * Math.PI);
      const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      const noise = n - Math.floor(n);
      const h = 0.55 + thread * 0.4 + (noise - 0.5) * 0.12;
      const k = (i + j * N) * 4;
      const l = Math.round(255 * (0.95 + thread * 0.05 + (noise - 0.5) * 0.03));
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.min(255, l);
      img.data[k + 3] = 255;
      bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = Math.round(255 * Math.min(1, h));
      bimg.data[k + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  bx.putImageData(bimg, 0, 0);
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(28, 28);
    t.anisotropy = 8;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  weave = { map, bump };
  return weave;
}

/** Cloth of a color: woven, matte, with a soft sheen at the edges. `rough` < 0.6 is for shoes (no weave). */
export function fabric(color: number, rough = 0.85, extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial {
  const shoes = rough < 0.6;
  const w = weaveTextures();
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: shoes ? rough : 0.92,
    map: shoes ? null : w.map,
    bumpMap: shoes ? null : w.bump,
    bumpScale: 0.28, // (a hint of weave: more than this shimmered as grain on every shirt)
    sheen: shoes ? 0 : 0.8,
    sheenRoughness: 0.55,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    ...extra,
  });
}

/** A standard material turned physical with the same settings (maps, colors and all). */
function physicalFrom(m: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  (p as unknown as { defines: Record<string, string> }).defines = { STANDARD: "", PHYSICAL: "" };
  return p;
}

/**
 * Light from all around (the sky and the ground) without most of its colour. In a cap's shade a face
 * is lit only by the blue sky and the green grass, which turned peach skin olive-green, and the
 * undersides of eyebrows and the whites of eyes green. Real skin scatters light inside it and comes
 * out warm, and our eyes see a face's own colour even in the shade. Sunlight is left as it is.
 * `warm`: a touch warmer too (skin).
 */
export function neutralShade(m: THREE.Material, warm = false): void {
  const tint = warm ? "vec3(1.1, 0.99, 0.92)" : "vec3(1.0)";
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>",
      `#if defined( RE_IndirectDiffuse )\n  irradiance = mix(vec3(dot(irradiance, vec3(0.3, 0.59, 0.11))), irradiance, 0.25) * ${tint};\n#endif\n` +
      `#if defined( RE_IndirectSpecular )\n  radiance = mix(vec3(dot(radiance, vec3(0.3, 0.59, 0.11))), radiance, 0.25) * 0.8;\n` +
      `  iblIrradiance = mix(vec3(dot(iblIrradiance, vec3(0.3, 0.59, 0.11))), iblIrradiance, 0.25) * ${tint};\n#endif\n` +
      "#include <lights_fragment_end>");
  };
  m.customProgramCacheKey = () => (warm ? "neutral-shade-warm" : "neutral-shade");
}

/** Skin: the same painted skin, with a soft warm glow at the edges like light through skin. */
export function softSkin(m: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const p = physicalFrom(m);
  p.roughness = Math.max(0.55, p.roughness);
  p.sheen = 0.5;
  p.sheenRoughness = 0.6;
  p.sheenColor = new THREE.Color(0xff9a80);
  neutralShade(p, true);
  return p;
}

const greyHair = new WeakMap<THREE.Texture, { tex: THREE.Texture; avg: number } | null>();

/**
 * The hairstyle's own texture, made grey (so it takes any hair color) and kept for its strands.
 * Null if the picture can't be read (then the hair is flat-colored as before).
 */
export function greyStrands(tex: THREE.Texture | null): { tex: THREE.Texture; avg: number } | null {
  if (!tex) return null;
  if (greyHair.has(tex)) return greyHair.get(tex)!;
  const img = tex.image as CanvasImageSource & { width: number; height: number } | undefined;
  let out: { tex: THREE.Texture; avg: number } | null = null;
  try {
    if (img && img.width && img.height) {
      const W = Math.min(256, img.width), H = Math.min(256, img.height);
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(img, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H);
      let sum = 0;
      for (let i = 0; i < d.data.length; i += 4) sum += 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2];
      const avg = sum / (d.data.length / 4) / 255;
      // stretch the light and dark of the strands about the average, so the tint stays true
      for (let i = 0; i < d.data.length; i += 4) {
        const l = (0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255;
        const v = Math.max(0, Math.min(1, 0.8 + (l - avg) * 1.6));
        d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(v * 255);
      }
      x.putImageData(d, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = tex.flipY;
      t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
      t.anisotropy = 8;
      out = { tex: t, avg };
    }
  } catch { out = null; }
  greyHair.set(tex, out);
  return out;
}

const greySkinCache = new WeakMap<THREE.Texture, { tex: THREE.Texture; lin: number } | null>();

/**
 * The body's skin texture with its own colour taken out, keeping only its light and shade (pores,
 * creases, the shape of the lips and eyelids). Tinting this gives one even skin tone everywhere;
 * tinting the original made some faces come out greenish, because its face is painted a different
 * colour from its arms. `lin` is its average brightness in linear light, to scale the tint by.
 */
export function greySkin(tex: THREE.Texture | null, conceal: { u: number; v: number; r: number }[] = []): { tex: THREE.Texture; lin: number } | null {
  if (!tex) return null;
  if (greySkinCache.has(tex)) return greySkinCache.get(tex)!;
  const img = tex.image as CanvasImageSource & { width: number; height: number } | undefined;
  let out: { tex: THREE.Texture; lin: number } | null = null;
  try {
    if (img && img.width && img.height) {
      const W = Math.min(1024, img.width), H = Math.min(1024, img.height);
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(img, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H);
      const lum = (i: number) => (0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255;
      let sum = 0, n = 0;
      for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] > 0) { sum += lum(i); n++; }
      const avg = n ? sum / n : 0.5;
      let lin = 0;
      for (let i = 0; i < d.data.length; i += 4) {
        const v = Math.max(0, Math.min(1, 0.75 * lum(i) / avg));
        d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(v * 255);
      }
      // a child's eyes have no make-up: lift the painted grown-up eye shadow round each eye up to
      // the skin around it (only ever lighter), softly, so a gentle lid crease stays
      for (const e of conceal) {
        const cx = e.u * W, cy = e.v * H, R = e.r * Math.max(W, H);
        if (!(R > 2)) continue;
        const around: number[] = [];
        for (let y = Math.floor(cy - R * 1.5); y <= cy + R * 1.5; y++) for (let x = Math.floor(cx - R * 1.5); x <= cx + R * 1.5; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const dd = Math.hypot(x - cx, y - cy) / R;
          if (dd > 1.15 && dd < 1.5) around.push(d.data[(y * W + x) * 4]);
        }
        if (!around.length) continue;
        around.sort((a, b) => a - b);
        const ref = around[Math.floor(around.length / 2)];
        for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const t = Math.hypot(x - cx, y - cy) / R;
          if (t >= 1) continue;
          const i = (y * W + x) * 4, val = d.data[i];
          if (val >= ref) continue;
          const w = 0.82 * (1 - THREE.MathUtils.smoothstep(t, 0.7, 1));
          d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(val + (ref - val) * w);
        }
      }
      for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] > 0) lin += Math.pow(d.data[i] / 255, 2.2);
      x.putImageData(d, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = tex.flipY;
      t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
      t.anisotropy = 8;
      out = { tex: t, lin: n ? lin / n : 0.5 };
    }
  } catch { out = null; }
  greySkinCache.set(tex, out);
  return out;
}

/** Hair of a color: its strands, a little shine along them. */
export function hairMaterial(base: THREE.MeshStandardMaterial, color: THREE.Color): THREE.MeshPhysicalMaterial {
  const p = physicalFrom(base);
  p.vertexColors = false; // (some files' brows carry a colour mask from the tools they were made in)
  neutralShade(p);
  const strands = greyStrands(base.map);
  p.map = strands ? strands.tex : null;
  p.color.copy(color).multiplyScalar(strands ? 1.15 : 1);
  p.roughness = 0.55;
  p.sheen = 0.6;
  p.sheenRoughness = 0.35;
  p.sheenColor = color.clone().lerp(new THREE.Color(0xffffff), 0.5);
  return p;
}
