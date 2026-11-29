import * as THREE from "three";
import { LIGHTING } from "./lighting.mjs";
import { encodePng, hexBytes } from "./png.mjs";

// A small software rasterizer: flat-shaded triangles (textured ones sampled per pixel, nearest, with repeat), a
// z-buffer and back-face culling, and an ink edge pass. It needs no GPU or browser, so builds stay offline,
// deterministic and runnable in CI.
const SUPERSAMPLE = 2;

const KEY = new THREE.Vector3(...LIGHTING.key.direction).normalize();
// Emissive faces render as bright as a face lit head-on, whichever way they face.
const GLOW = LIGHTING.ambient + LIGHTING.key.strength;
// The edge pass inks a crease where neighbouring faces turn more than 80° from each other.
const CREASE = Math.cos(THREE.MathUtils.degToRad(80));
// …and a depth step deeper than 5% of the model's radius, which is where one part passes in front of another.
const DEPTH_STEP = 0.05;

const toSrgb = (linear) => {
  const c = Math.min(1, Math.max(0, linear));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

/** The hero camera, shared with the gallery's live view so the two frame a creature the same way. */
export const HERO_VIEW = { fov: 30, azimuth: 35, elevation: 20, margin: 1.08 };

/**
 * Renders `model` (from inspect's readModel) through `camera` at `width` × `height`: RGB colour over `background`,
 * view-space depth (Infinity where empty), and which triangle each pixel shows, with each triangle's world normal.
 * The model holds no outline hull: the edge pass draws the outline instead.
 */
function rasterize(model, camera, width, height, background) {
  const colour = new Uint8Array(width * height * 3);
  colour.set(background);
  for (let filled = 3; filled < colour.length; filled *= 2) colour.copyWithin(filled, 0, filled);
  const depth = new Float32Array(width * height).fill(Infinity);
  const zbuffer = new Float32Array(width * height).fill(Infinity);
  const triangle = new Int32Array(width * height).fill(-1);
  const normals = new Float32Array(model.triangles * 3);

  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  const projection = camera.projectionMatrix;
  const ortho = camera.isOrthographicCamera;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const s = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const world = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normal = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const toCamera = new THREE.Vector3();

  for (let t = 0; t < model.triangles; t++) {
    for (let k = 0; k < 3; k++) {
      world[k].fromArray(model.positions, t * 9 + k * 3);
      v[k].copy(world[k]).applyMatrix4(view);
    }
    facing.subVectors(v[1], v[0]).cross(edge.subVectors(v[2], v[0]));
    if (ortho) toCamera.set(0, 0, 1);
    else toCamera.copy(v[0]).negate();
    THREE.Triangle.getNormal(world[0], world[1], world[2], normal);
    if (facing.dot(toCamera) <= 0) {
      if (!model.doubleSided[t]) continue;
      normal.negate();
    }
    normal.toArray(normals, t * 3);
    // An unlit material (KHR_materials_unlit) shows its base colour as it is, with no light and, as three.js's
    // GLTFLoader draws it, no emissive.
    const unshaded = model.unlit?.[t];
    const light = unshaded ? 1 : LIGHTING.ambient + LIGHTING.key.strength * Math.max(0, normal.dot(KEY));
    const shade = (c, texel = 1) => toSrgb(Math.max(model.colours[t * 3 + c] * texel * light, unshaded ? 0 : model.emissive[t * 3 + c] * GLOW));
    const flat = [shade(0), shade(1), shade(2)];
    const image = model.textureOf[t];
    // Perspective-correct UVs and depth: interpolate u / depth, v / depth and 1 / depth across the triangle, then divide.
    const iz = v.map((corner) => (ortho ? 1 : 1 / -corner.z));
    const uz = image ? iz.map((d, k) => model.uvs[t * 6 + k * 2] * d) : null;
    const vz = image ? iz.map((d, k) => model.uvs[t * 6 + k * 2 + 1] * d) : null;
    const texelAt = (value, length) => Math.min(length - 1, Math.floor((value - Math.floor(value)) * length));

    let behind = false;
    for (let k = 0; k < 3; k++) {
      s[k].copy(v[k]).applyMatrix4(projection);
      if (s[k].z < -1 || s[k].z > 1) behind = true;
      s[k].set(((s[k].x + 1) / 2) * width, ((1 - s[k].y) / 2) * height, s[k].z);
    }
    if (behind) continue;
    const area = (s[1].x - s[0].x) * (s[2].y - s[0].y) - (s[1].y - s[0].y) * (s[2].x - s[0].x);
    if (Math.abs(area) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(s[0].x, s[1].x, s[2].x)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(s[0].x, s[1].x, s[2].x)));
    const minY = Math.max(0, Math.floor(Math.min(s[0].y, s[1].y, s[2].y)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(s[0].y, s[1].y, s[2].y)));
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((s[2].x - s[1].x) * (py - s[1].y) - (s[2].y - s[1].y) * (px - s[1].x)) / area;
        const w1 = ((s[0].x - s[2].x) * (py - s[2].y) - (s[0].y - s[2].y) * (px - s[2].x)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * s[0].z + w1 * s[1].z + w2 * s[2].z;
        const at = y * width + x;
        if (z >= zbuffer[at]) continue;
        zbuffer[at] = z;
        const sum = w0 * iz[0] + w1 * iz[1] + w2 * iz[2];
        depth[at] = ortho ? -(w0 * v[0].z + w1 * v[1].z + w2 * v[2].z) : 1 / sum;
        triangle[at] = t;
        let texel = -1;
        if (image) {
          const u = (w0 * uz[0] + w1 * uz[1] + w2 * uz[2]) / sum;
          const tv = (w0 * vz[0] + w1 * vz[1] + w2 * vz[2]) / sum;
          texel = (texelAt(tv, image.height) * image.width + texelAt(u, image.width)) * 3;
        }
        for (let c = 0; c < 3; c++) colour[at * 3 + c] = image ? shade(c, image.linear[texel + c]) : flat[c];
      }
    }
  }
  return { width, height, colour, depth, triangle, normals };
}

/**
 * `frame` scaled down by `factor`. "box" averages each block's colour and keeps its nearest sample's depth and
 * triangle; "nearest" keeps each block's centre sample whole, for crisp pixel art.
 */
function downsample(frame, factor, mode) {
  const [width, height] = [frame.width / factor, frame.height / factor];
  const [first, span] = mode === "nearest" ? [Math.floor(factor / 2), 1] : [0, factor];
  const colour = new Uint8Array(width * height * 3);
  const depth = new Float32Array(width * height).fill(Infinity);
  const triangle = new Int32Array(width * height).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const sum = [0, 0, 0];
      for (let dy = first; dy < first + span; dy++) {
        for (let dx = first; dx < first + span; dx++) {
          const from = (y * factor + dy) * frame.width + x * factor + dx;
          for (let c = 0; c < 3; c++) sum[c] += frame.colour[from * 3 + c];
          if (frame.depth[from] < depth[at]) [depth[at], triangle[at]] = [frame.depth[from], frame.triangle[from]];
        }
      }
      for (let c = 0; c < 3; c++) colour[at * 3 + c] = Math.round(sum[c] / (span * span));
    }
  }
  return { width, height, colour, depth, triangle, normals: frame.normals };
}

/** RGBA from a `factor`-times supersampled frame: covered samples' mean colour, and coverage as alpha (straight). */
function smoothSprite(frame, factor) {
  const [width, height] = [frame.width / factor, frame.height / factor];
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const from = (y * factor + dy) * frame.width + x * factor + dx;
          if (frame.triangle[from] < 0) continue;
          covered++;
          for (let c = 0; c < 3; c++) sum[c] += frame.colour[from * 3 + c];
        }
      }
      if (!covered) continue;
      const at = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) rgba[at + c] = Math.round(sum[c] / covered);
      rgba[at + 3] = Math.round((255 * covered) / (factor * factor));
    }
  }
  return rgba;
}

/**
 * A model of the visible meshes under `root` for renderIds, with no colour: their triangles in root space, wound as
 * bake winds them (a mirrored transform's faces turned back), "outline" hulls left out, and each triangle's object ID,
 * `idOf(mesh)`, in `ids`.
 */
export function idModel(root, idOf) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const [positions, ids, doubleSided] = [[], [], []];
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const walk = (node) => {
    if (!node.visible || node.name === "outline") return;
    if (node.isMesh) {
      const matrix = inverse.clone().multiply(node.matrixWorld);
      const order = matrix.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
      const input = (node.geometry.index ? node.geometry.toNonIndexed() : node.geometry).getAttribute("position");
      const sided = (Array.isArray(node.material) ? node.material[0] : node.material).side === THREE.DoubleSide;
      const id = idOf(node);
      for (let i = 0; i + 2 < input.count; i += 3) {
        corners.forEach((corner, k) => corner.fromBufferAttribute(input, i + k).applyMatrix4(matrix));
        for (const k of order) positions.push(corners[k].x, corners[k].y, corners[k].z);
        ids.push(id);
        doubleSided.push(sided);
      }
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  const triangles = ids.length;
  return {
    triangles,
    positions: Float32Array.from(positions),
    ids: Int32Array.from(ids),
    doubleSided,
    colours: new Float32Array(triangles * 3),
    emissive: new Float32Array(triangles * 3),
    textureOf: new Array(triangles).fill(null),
    uvs: new Float32Array(triangles * 6),
  };
}

/**
 * A frame's object IDs as RGBA, `width` × `height`, for the post-process's ink (#241): `model` (from idModel) through
 * `camera`, rendered `supersample` times larger. A pixel at least half covered takes the ID of the object covering
 * most of its samples, as 24-bit RGB, opaque, or is clear if that ID is negative; the rest are clear. So it covers what
 * renderSprite's `smooth` frame of the same meshes covers at alpha 128 or more, and IDs never blend.
 */
export function renderIds(model, camera, { width, height, supersample }) {
  const frame = rasterize(model, camera, width * supersample, height * supersample, [0, 0, 0]);
  const samples = supersample * supersample;
  const rgba = new Uint8Array(width * height * 4);
  const counts = new Map();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      counts.clear();
      let covered = 0;
      for (let dy = 0; dy < supersample; dy++) {
        for (let dx = 0; dx < supersample; dx++) {
          const t = frame.triangle[(y * supersample + dy) * frame.width + x * supersample + dx];
          if (t < 0) continue;
          covered++;
          counts.set(model.ids[t], (counts.get(model.ids[t]) ?? 0) + 1);
        }
      }
      if (covered * 2 < samples) continue;
      let [best, most] = [0, 0];
      for (const [id, count] of counts) if (count > most) [best, most] = [id, count];
      if (best < 0) continue;
      rgba.set([(best >> 16) & 255, (best >> 8) & 255, best & 255, 255], (y * width + x) * 4);
    }
  }
  return rgba;
}

/**
 * The edge pass: which pixels of `frame` take the ink outline.
 * - Silhouettes: an empty pixel within `thickness` pixels of the model.
 * - Overlaps: a pixel where one part passes in front of another, `step` or more nearer. This is found by depth's
 *   second difference across the pixel, which stays near zero on any plane, however steeply it slopes away. The
 *   line is drawn on the far side and widened to `thickness`.
 * - Creases: a pixel on a crease sharper than 80° against its left or upper neighbour.
 */
function inkMask({ width, height, depth, triangle, normals }, thickness, step) {
  const mask = new Uint8Array(width * height);
  const behind = new Uint8Array(width * height);
  const filled = (x, y) => x >= 0 && y >= 0 && x < width && y < height && depth[y * width + x] < Infinity;
  const dot = (p, q) => normals[triangle[p] * 3] * normals[triangle[q] * 3] + normals[triangle[p] * 3 + 1] * normals[triangle[q] * 3 + 1] + normals[triangle[p] * 3 + 2] * normals[triangle[q] * 3 + 2];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!filled(x, y)) continue;
      const at = y * width + x;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (!filled(x - dx, y - dy)) continue;
        const before = at - dy * width - dx;
        if (Math.abs(depth[before] - depth[at]) <= step && dot(before, at) < CREASE) mask[at] = 1;
        if (filled(x + dx, y + dy) && depth[before] + depth[at + dy * width + dx] - 2 * depth[at] < -step) behind[at] = 1;
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const empty = !filled(x, y);
      for (let dy = -thickness; dy <= thickness && !mask[at]; dy++) {
        for (let dx = -thickness; dx <= thickness && !mask[at]; dx++) {
          const reach = dx * dx + dy * dy;
          if (reach > thickness * thickness || !filled(x + dx, y + dy)) continue;
          if (empty || (behind[(y + dy) * width + x + dx] && reach < thickness * thickness)) mask[at] = 1;
        }
      }
    }
  }
  return mask;
}

function bounds(model) {
  const sphere = model.box.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), 0.1) : model.box.getBoundingSphere(new THREE.Sphere());
  return { centre: sphere.center, radius: Math.max(sphere.radius, 0.01) };
}

/**
 * An RGB picture of `model` through `camera`, `size` pixels square, box-filtered, inked when the style outlines
 * (`radius` is the model's, for the edge pass's depth step).
 */
function picture(model, camera, size, style, radius) {
  const frame = downsample(rasterize(model, camera, size * SUPERSAMPLE, size * SUPERSAMPLE, hexBytes(style.render.background)), SUPERSAMPLE, "box");
  if (!style.outline.enabled) return frame.colour;
  const ink = hexBytes(style.palette[style.outline.color]);
  const mask = inkMask(frame, style.outline.pixels, DEPTH_STEP * radius);
  for (let at = 0; at < mask.length; at++) if (mask[at]) frame.colour.set(ink, at * 3);
  return frame.colour;
}

/** The hero shot: a 3/4 view from the front-right, slightly above, as a square PNG. */
export function renderHero(model, style) {
  const size = style.render.hero;
  const { centre, radius } = bounds(model);
  const { fov, azimuth, elevation, margin } = HERO_VIEW;
  const distance = (radius / Math.sin(THREE.MathUtils.degToRad(fov / 2))) * margin;
  const camera = new THREE.PerspectiveCamera(fov, 1, Math.max(0.001, distance - radius * 2), distance + radius * 2);
  camera.position
    .setFromSphericalCoords(distance, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth))
    .add(centre);
  camera.lookAt(centre);
  return encodePng(size, size, picture(model, camera, size, style, radius));
}

// Front, side, back, top: where each camera sits relative to the model, and its up vector.
const SHEET_VIEWS = [
  { direction: [0, 0, 1], up: [0, 1, 0] },
  { direction: [1, 0, 0], up: [0, 1, 0] },
  { direction: [0, 0, -1], up: [0, 1, 0] },
  { direction: [0, 1, 0], up: [0, 0, -1] },
];

/** The turnaround sheet: front, side (from +X), back and top (front facing down), left to right, orthographic. */
export function renderSheet(model, style) {
  const tile = style.render.tile;
  const divider = hexBytes(style.render.background).map((c) => Math.round(c * 0.8));
  const { centre, radius } = bounds(model);
  const half = radius * 1.05;
  const sheet = new Uint8Array(tile * 4 * tile * 3);
  SHEET_VIEWS.forEach(({ direction, up }, i) => {
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, radius, radius * 5);
    camera.up.fromArray(up);
    camera.position.fromArray(direction).multiplyScalar(radius * 3).add(centre);
    camera.lookAt(centre);
    const image = picture(model, camera, tile, style, radius);
    for (let y = 0; y < tile; y++) {
      sheet.set(image.subarray(y * tile * 3, (y + 1) * tile * 3), (y * tile * 4 + i * tile) * 3);
      if (i > 0) sheet.set(divider, (y * tile * 4 + i * tile) * 3);
    }
  });
  return encodePng(tile * 4, tile, sheet);
}

/**
 * One sprite frame as RGBA, `width` × `height`: `model` through the orthographic `camera`, rendered `supersample`
 * times larger. By default it is scaled down nearest and ringed with `outline` pixels of `ink` (#rrggbb), and empty
 * pixels are clear. `radius` sets the depth step for the edge pass, so every frame of a sheet inks the same way. With
 * `rim(x, y)`, the silhouette rim (ink on otherwise empty pixels) is drawn only where it returns true. With
 * `inner: false`, only the silhouette rim is inked: no overlap or crease lines inside the model.
 * With `smooth`, it is box-filtered instead, with no ink, for the app's live pixel-and-ink post-process (#241): each
 * pixel's alpha is the share of its samples the model covers, and its colour is their average.
 */
export function renderSprite(model, camera, { width, height, supersample, outline, rim, inner = true, smooth = false }, ink, radius) {
  if (smooth) return smoothSprite(rasterize(model, camera, width * supersample, height * supersample, [0, 0, 0]), supersample);
  const frame = downsample(rasterize(model, camera, width * supersample, height * supersample, [0, 0, 0]), supersample, "nearest");
  const mask = inkMask(frame, outline, DEPTH_STEP * radius);
  const inkBytes = hexBytes(ink);
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at++) {
    if (!mask[at] && frame.triangle[at] < 0) continue;
    if (rim && frame.triangle[at] < 0 && !rim(at % width, Math.floor(at / width))) continue;
    const inked = mask[at] && (inner || frame.triangle[at] < 0);
    rgba.set(inked ? inkBytes : frame.colour.subarray(at * 3, at * 3 + 3), at * 4);
    rgba[at * 4 + 3] = 255;
  }
  return rgba;
}
