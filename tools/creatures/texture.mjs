// The texture pass (#85): procedural, seeded, stylised overlays that `kit.texture` asks for, painted at export onto
// one PNG per material, over box-projected UVs at a fixed scale in metres.
import * as THREE from "three";
import { encodeIndexedPng, hexBytes } from "./png.mjs";
import { hashPoint, hashString, seededRandom } from "./seed.mjs";

/** Texture resolution in texels per metre: the largest texture (256 px) spans 0.56 m; bigger parts repeat it. */
const TEXELS_PER_METRE = 460;
const SMALLEST = 16;
const LARGEST = 256;

const { clamp, euclideanModulo: wrap, lerp, smoothstep } = THREE.MathUtils;
/** The power of two nearest `x` (at least 1). */
const powerOfTwo = (x) => 2 ** Math.max(0, Math.round(Math.log2(Math.max(1, x))));

/** Sets every texel whose centre lies within `radius` of (x, y), wrapping round the tile. */
function disc(alpha, n, x, y, radius) {
  for (let ty = Math.floor(y - radius); ty <= Math.ceil(y + radius); ty++) {
    for (let tx = Math.floor(x - radius); tx <= Math.ceil(x + radius); tx++) {
      if ((tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 <= radius * radius) alpha[wrap(ty, n) * n + wrap(tx, n)] = 1;
    }
  }
}

/** Smooth, tileable value noise in [0, 1) with `cells` lattice cells across the tile. */
function valueNoise(n, cells, salt) {
  const lattice = Float32Array.from({ length: cells * cells }, (_, i) => hashPoint(i % cells, Math.floor(i / cells), 0, salt));
  const at = (x, y) => lattice[wrap(y, cells) * cells + wrap(x, cells)];
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = ((y + 0.5) * cells) / n;
    const iy = Math.floor(fy);
    const sy = smoothstep(fy - iy, 0, 1);
    for (let x = 0; x < n; x++) {
      const fx = ((x + 0.5) * cells) / n;
      const ix = Math.floor(fx);
      const sx = smoothstep(fx - ix, 0, 1);
      out[y * n + x] = lerp(lerp(at(ix, iy), at(ix + 1, iy), sx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), sx), sy);
    }
  }
  return out;
}

/** No single-pixel noise (STYLE rule 14): the palette check fails texture features smaller than this, in metres. */
export const SMALLEST_FEATURE = 0.012;

/**
 * The patterns: defaults (`size` the feature size in metres, `density` the share of the surface covered, `strength`
 * the opacity) and a painter that returns one layer's alpha map, n × n texels with values 0, 0.5 or 1. Texel (x, y)
 * sits (x, y) / TEXELS_PER_METRE metres from the part's lowest corner along its projection, so rows run up its sides.
 * The maps tile, except grime's, which follows the part. A pattern with `rejected` still paints, so old modules still
 * build, but fails the palette check (AGENTS.md P3) with that reason.
 */
export const PATTERNS = {
  specks: {
    density: 0.04,
    size: 0.006,
    strength: 0.8,
    paint({ density, size }, n, random) {
      const alpha = new Float32Array(n * n);
      const radius = Math.max(0.5, (size / 2) * TEXELS_PER_METRE);
      const count = Math.round((density * n * n) / (Math.PI * radius * radius));
      for (let i = 0; i < count; i++) disc(alpha, n, random() * n, random() * n, radius * (0.7 + 0.6 * random()));
      return alpha;
    },
  },
  /** Blotchy dirt, heaviest at the bottom of the part and along its outer edges. */
  grime: {
    rejected: "textures decorate, never dirt; use patches, dots, stripes or specks",
    density: 0.5,
    size: 0.025,
    strength: 0.45,
    paint({ density, size }, n, random, extent) {
      const alpha = new Float32Array(n * n);
      const cells = Math.max(1, powerOfTwo(n / (size * TEXELS_PER_METRE)));
      const coarse = valueNoise(n, cells, (random() * 2 ** 32) | 0);
      const fine = valueNoise(n, Math.min(n, cells * 2), (random() * 2 ** 32) | 0);
      const [width, height] = [Math.max(extent.x, extent.z), Math.max(extent.y, extent.z)];
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const [mx, my] = [(x + 0.5) / TEXELS_PER_METRE, (y + 0.5) / TEXELS_PER_METRE];
          if (mx > width || my > height) continue;
          const bottom = clamp(1 - my / (0.5 * extent.y), 0, 1);
          const edge = clamp(1 - Math.min(mx, width - mx, my, height - my) / size, 0, 1);
          const reach = density * Math.max(bottom, edge);
          const noise = 0.65 * coarse[y * n + x] + 0.35 * fine[y * n + x];
          alpha[y * n + x] = noise < reach * 0.6 ? 1 : noise < reach ? 0.5 : 0;
        }
      }
      return alpha;
    },
  },
  scuffs: {
    rejected: "textures decorate, never dirt; use patches, dots, stripes or specks",
    density: 0.03,
    size: 0.02,
    strength: 0.5,
    paint({ density, size }, n, random) {
      const alpha = new Float32Array(n * n);
      const length = Math.max(2, size * TEXELS_PER_METRE);
      const width = Math.max(1, length / 8);
      const count = Math.round((density * n * n) / (length * width));
      for (let i = 0; i < count; i++) {
        const [x, y, angle] = [random() * n, random() * n, random() * Math.PI];
        for (let t = 0; t <= length; t += 0.5) disc(alpha, n, x + t * Math.cos(angle), y + t * Math.sin(angle), width / 2);
      }
      return alpha;
    },
  },
  grain: {
    rejected: "it is single-pixel noise; use patches, dots or stripes",
    density: 0.3,
    size: 0.004,
    strength: 0.15,
    paint({ density, size }, n, random) {
      const alpha = new Float32Array(n * n);
      const cell = Math.min(n, powerOfTwo(size * TEXELS_PER_METRE));
      for (let cy = 0; cy < n; cy += cell) {
        for (let cx = 0; cx < n; cx += cell) {
          const r = random();
          const value = r < density / 2 ? 1 : r < density ? 0.5 : 0;
          for (let y = cy; y < cy + cell; y++) alpha.fill(value, y * n + cx, y * n + cx + cell);
        }
      }
      return alpha;
    },
  },
  dots: {
    density: 0.15,
    size: 0.012,
    strength: 1,
    paint({ density, size }, n) {
      const alpha = new Float32Array(n * n);
      const radius = Math.max(0.5, (size / 2) * TEXELS_PER_METRE);
      const across = Math.max(2, 2 * Math.round(n / (radius * Math.sqrt(Math.PI / density)) / 2));
      const spacing = n / across;
      for (let row = 0; row < across; row++) {
        for (let column = 0; column < across; column++) {
          disc(alpha, n, (column + 0.5 + (row % 2) / 2) * spacing, (row + 0.5) * spacing, radius);
        }
      }
      return alpha;
    },
  },
  stripes: {
    density: 0.3,
    size: 0.012,
    strength: 1,
    paint({ density, size }, n) {
      const alpha = new Float32Array(n * n);
      const width = Math.max(1, size * TEXELS_PER_METRE);
      const period = n / Math.max(1, Math.round((n * density) / width));
      for (let y = 0; y < n; y++) if ((y + 0.5) % period < width) alpha.fill(1, y * n, (y + 1) * n);
      return alpha;
    },
  },
  /**
   * A few large, soft, organic blobs of painted colour: each a wobbly round shape with a solid core and a half-strength
   * rim, both clean at texel scale (no dithering). Overlapping blobs merge.
   */
  patches: {
    density: 0.3,
    size: 0.06,
    strength: 0.6,
    paint({ density, size }, n, random) {
      const alpha = new Float32Array(n * n);
      const mean = Math.min(n * 0.3, (size / 2) * TEXELS_PER_METRE);
      const count = Math.max(1, Math.round((density * n * n) / (Math.PI * mean * mean)));
      for (let i = 0; i < count; i++) {
        const [cx, cy, radius] = [random() * n, random() * n, mean * (0.75 + 0.5 * random())];
        const wobble = [0.12 + 0.08 * random(), 0.06 + 0.06 * random(), random() * 2 * Math.PI, random() * 2 * Math.PI];
        const reach = Math.ceil(radius * 1.3);
        for (let dy = -reach; dy <= reach; dy++) {
          for (let dx = -reach; dx <= reach; dx++) {
            const [x, y] = [Math.floor(cx) + dx, Math.floor(cy) + dy];
            const [ox, oy] = [x + 0.5 - cx, y + 0.5 - cy];
            const angle = Math.atan2(oy, ox);
            const edge = radius * (1 + wobble[0] * Math.sin(2 * angle + wobble[2]) + wobble[1] * Math.sin(3 * angle + wobble[3]));
            const distance = Math.hypot(ox, oy);
            const value = distance <= edge * 0.75 ? 1 : distance <= edge ? 0.5 : 0;
            const at = wrap(y, n) * n + wrap(x, n);
            alpha[at] = Math.max(alpha[at], value);
          }
        }
      }
      return alpha;
    },
  },
};

/**
 * One texture layer for `kit.texture`, as plain data that survives three.js clones: the pattern, its options with
 * defaults filled in, its colour as #rrggbb, and a seed from the creature's `seed` and those options.
 */
export function textureLayer(pattern, options, { palette, colour: defaultColour, seed }) {
  const defaults = PATTERNS[pattern];
  if (!defaults) throw new Error(`kit.texture: unknown pattern "${pattern}"; use ${Object.keys(PATTERNS).join(", ")}`);
  const { density = defaults.density, size = defaults.size, strength = defaults.strength, colour = defaultColour } = options;
  for (const [name, value, ok] of [
    ["density", density, density >= 0 && density <= 1],
    ["size", size, size > 0],
    ["strength", strength, strength >= 0 && strength <= 1],
  ]) {
    if (!ok) throw new Error(`kit.texture: ${name} ${value} is out of range (density and strength 0–1, size > 0 m)`);
  }
  if (!palette[colour]) {
    throw new Error(`kit.texture: unknown palette colour "${colour}"; style.json has: ${Object.keys(palette).join(", ")}`);
  }
  const layer = { pattern, density, size, strength, colour: palette[colour] };
  return { ...layer, seed: hashString(`${seed}:texture:${JSON.stringify(layer)}`) };
}

/** Box-projected UVs for root-space triangles: each face takes the two axes across its normal, from `min`, in tiles. */
function projectUvs(geometry, min, n) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = new Float32Array(position.count * 2);
  const scale = TEXELS_PER_METRE / n;
  const corner = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const [u, v] = x >= y && x >= z ? ["z", "y"] : y >= z ? ["x", "z"] : ["x", "y"];
    corner.fromBufferAttribute(position, i);
    uv[i * 2] = (corner[u] - min[u]) * scale;
    uv[i * 2 + 1] = (corner[v] - min[v]) * scale;
  }
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}

/**
 * Paints the texture layers that ride on baked parts (`userData.textures`, from kit.texture). Parts with the same
 * layers share one overlay and one UV frame, so a mesh split into tone materials lines up across them. Adds UVs to
 * each textured part's geometry and returns a Map from part to { png, name }: its colour with the overlay painted on,
 * and a material name, its colour's name plus the patterns. Parts with the same layers and material (the same hue in
 * several rig parts) get the same { png, name } object, so they share one glTF material and texture.
 */
export function paintTextures(parts) {
  const groups = new Map();
  for (const part of parts) {
    const layers = part.userData?.textures;
    if (!layers) continue;
    const key = JSON.stringify(layers);
    if (!groups.has(key)) groups.set(key, { layers, parts: [] });
    groups.get(key).parts.push(part);
  }
  const images = new Map();
  for (const { layers, parts: members } of groups.values()) {
    const box = new THREE.Box3();
    for (const { geometry } of members) box.union(new THREE.Box3().setFromBufferAttribute(geometry.getAttribute("position")));
    const extent = box.getSize(new THREE.Vector3());
    const span = Math.max(extent.x, extent.y, extent.z) * TEXELS_PER_METRE;
    const n = clamp(THREE.MathUtils.ceilPowerOfTwo(Math.max(1, span)), SMALLEST, LARGEST);
    const overlays = layers.map((layer) => ({
      colour: hexBytes(layer.colour),
      strength: layer.strength,
      alpha: PATTERNS[layer.pattern].paint(layer, n, seededRandom(layer.seed), extent),
    }));
    /** One material's colour with the overlays painted on, and its name: its colour's name plus the patterns. */
    const paint = (material) => {
      const base = hexBytes(`#${material.color.getHexString()}`);
      const rgb = new Uint8Array(n * n * 3);
      for (let i = 0; i < n * n; i++) {
        rgb.set(base, i * 3);
        for (const { colour, strength, alpha } of overlays) {
          const a = alpha[i] * strength;
          if (a) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(rgb[i * 3 + c] + (colour[c] - rgb[i * 3 + c]) * a);
        }
      }
      return { png: encodeIndexedPng(n, n, rgb), name: [material.name, ...layers.map((layer) => layer.pattern)].join("+") };
    };
    const painted = new Map();
    for (const part of members) {
      projectUvs(part.geometry, box.min, n);
      if (!painted.has(part.material)) painted.set(part.material, paint(part.material));
      images.set(part, painted.get(part.material));
    }
  }
  return images;
}
