import * as THREE from "three";
import { encodePng, hexBytes } from "./png.mjs";

// A small software rasterizer: flat-shaded triangles (textured ones sampled per pixel, nearest, with repeat), a
// z-buffer and back-face culling, rendered at 2x and box-filtered down. It needs no GPU or browser, so builds stay offline, deterministic and runnable in CI.
const SUPERSAMPLE = 2;
const AMBIENT = 0.42;
const LIGHTS = [
  { direction: new THREE.Vector3(-0.45, 0.75, 0.5).normalize(), strength: 0.75 },
  { direction: new THREE.Vector3(0.7, 0.15, 0.35).normalize(), strength: 0.25 },
];

// Emissive faces render as bright as a face lit head-on by every light, whichever way they face.
const GLOW = AMBIENT + LIGHTS.reduce((sum, { strength }) => sum + strength, 0);

const toSrgb = (linear) => {
  const c = Math.min(1, Math.max(0, linear));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

/** The hero camera, shared with the gallery's live view so the two frame a creature the same way. */
export const HERO_VIEW = { fov: 30, azimuth: 35, elevation: 20, margin: 1.08 };

/** Renders `model` (from inspectGlb) through `camera` into a square RGB image, `size` pixels a side. */
function rasterize(model, camera, size, background) {
  const w = size * SUPERSAMPLE;
  const h = size * SUPERSAMPLE;
  const colour = new Uint8Array(w * h * 3);
  colour.set(background);
  for (let filled = 3; filled < colour.length; filled *= 2) colour.copyWithin(filled, 0, filled);
  const depth = new Float32Array(w * h).fill(Infinity);

  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  const projection = camera.projectionMatrix;
  const ortho = camera.isOrthographicCamera;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const s = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normal = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const toCamera = new THREE.Vector3();

  for (let t = 0; t < model.triangles; t++) {
    for (let k = 0; k < 3; k++) v[k].fromArray(model.positions, t * 9 + k * 3).applyMatrix4(view);
    normal.subVectors(v[1], v[0]).cross(edge.subVectors(v[2], v[0])).normalize();
    if (ortho) toCamera.set(0, 0, 1);
    else toCamera.copy(v[0]).negate();
    if (normal.dot(toCamera) <= 0) {
      if (!model.doubleSided[t]) continue;
      normal.negate();
    }
    let light = AMBIENT;
    for (const { direction, strength } of LIGHTS) light += strength * Math.max(0, normal.dot(direction));
    const shade = (c, texel = 1) => toSrgb(Math.max(model.colours[t * 3 + c] * texel * light, model.emissive[t * 3 + c] * GLOW));
    const flat = [shade(0), shade(1), shade(2)];
    const image = model.textureOf[t];
    // Perspective-correct UVs: interpolate u / depth, v / depth and 1 / depth across the triangle, then divide.
    const iz = image ? v.map((corner) => (ortho ? 1 : 1 / -corner.z)) : null;
    const uz = image ? iz.map((d, k) => model.uvs[t * 6 + k * 2] * d) : null;
    const vz = image ? iz.map((d, k) => model.uvs[t * 6 + k * 2 + 1] * d) : null;
    const texelAt = (value, length) => Math.min(length - 1, Math.floor((value - Math.floor(value)) * length));

    let behind = false;
    for (let k = 0; k < 3; k++) {
      s[k].copy(v[k]).applyMatrix4(projection);
      if (s[k].z < -1 || s[k].z > 1) behind = true;
      s[k].set(((s[k].x + 1) / 2) * w, ((1 - s[k].y) / 2) * h, s[k].z);
    }
    if (behind) continue;
    const area = (s[1].x - s[0].x) * (s[2].y - s[0].y) - (s[1].y - s[0].y) * (s[2].x - s[0].x);
    if (Math.abs(area) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(s[0].x, s[1].x, s[2].x)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(s[0].x, s[1].x, s[2].x)));
    const minY = Math.max(0, Math.floor(Math.min(s[0].y, s[1].y, s[2].y)));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(s[0].y, s[1].y, s[2].y)));
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((s[2].x - s[1].x) * (py - s[1].y) - (s[2].y - s[1].y) * (px - s[1].x)) / area;
        const w1 = ((s[0].x - s[2].x) * (py - s[2].y) - (s[0].y - s[2].y) * (px - s[2].x)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * s[0].z + w1 * s[1].z + w2 * s[2].z;
        const at = y * w + x;
        if (z >= depth[at]) continue;
        depth[at] = z;
        let texel = -1;
        if (image) {
          const sum = w0 * iz[0] + w1 * iz[1] + w2 * iz[2];
          const u = (w0 * uz[0] + w1 * uz[1] + w2 * uz[2]) / sum;
          const tv = (w0 * vz[0] + w1 * vz[1] + w2 * vz[2]) / sum;
          texel = (texelAt(tv, image.height) * image.width + texelAt(u, image.width)) * 3;
        }
        for (let c = 0; c < 3; c++) colour[at * 3 + c] = image ? shade(c, image.linear[texel + c]) : flat[c];
      }
    }
  }

  const out = new Uint8Array(size * size * 3);
  const samples = SUPERSAMPLE * SUPERSAMPLE;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = 0; dy < SUPERSAMPLE; dy++) {
          for (let dx = 0; dx < SUPERSAMPLE; dx++) sum += colour[((y * SUPERSAMPLE + dy) * w + x * SUPERSAMPLE + dx) * 3 + c];
        }
        out[(y * size + x) * 3 + c] = Math.round(sum / samples);
      }
    }
  }
  return out;
}

function bounds(model) {
  const sphere = model.box.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), 0.1) : model.box.getBoundingSphere(new THREE.Sphere());
  return { centre: sphere.center, radius: Math.max(sphere.radius, 0.01) };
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
  return encodePng(size, size, rasterize(model, camera, size, hexBytes(style.render.background)));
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
  const background = hexBytes(style.render.background);
  const divider = background.map((c) => Math.round(c * 0.8));
  const { centre, radius } = bounds(model);
  const half = radius * 1.05;
  const sheet = new Uint8Array(tile * 4 * tile * 3);
  SHEET_VIEWS.forEach(({ direction, up }, i) => {
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, radius, radius * 5);
    camera.up.fromArray(up);
    camera.position.fromArray(direction).multiplyScalar(radius * 3).add(centre);
    camera.lookAt(centre);
    const image = rasterize(model, camera, tile, background);
    for (let y = 0; y < tile; y++) {
      sheet.set(image.subarray(y * tile * 3, (y + 1) * tile * 3), (y * tile * 4 + i * tile) * 3);
      if (i > 0) sheet.set(divider, (y * tile * 4 + i * tile) * 3);
    }
  });
  return encodePng(tile * 4, tile, sheet);
}
