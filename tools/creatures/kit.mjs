import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { bake, inFace, inPart } from "./bake.mjs";

/** mulberry32: a small seeded PRNG returning floats in [0, 1). */
export function seededRandom(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over a string: the per-creature seed is `hashString(`${style.seed}:${id}`)`. */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** A float in [0, 1) from integer coordinates, so coincident vertices always get the same offset. */
function hashPoint(x, y, z, salt) {
  let h = salt | 0;
  for (const v of [x, y, z]) {
    h = Math.imul(h ^ v, 0x5bd1e995);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
}

const QUANTUM = 1e5; // jitter and deform treat vertices within 0.01 mm as the same vertex

/** kit.tone's defaults: a key light from the upper front-right, near the hero camera, and its two cosine cut-offs. */
const TONE = { key: [0.35, 0.8, 0.5], light: 0.45, shade: -0.45 };
const RAMP_STEP = /-(light|shade)$/;

/** Unit tangents along an open `path`: central differences, one-sided at the ends. */
function pathTangents(path) {
  const last = path.length - 1;
  return path.map((_, i) => {
    const before = path[Math.max(0, i - 1)];
    const after = path[Math.min(last, i + 1)];
    const tangent = after.clone().sub(before);
    if (tangent.lengthSq() === 0) throw new Error("kit.tube: the path doubles back on itself or repeats a point");
    return tangent.normalize();
  });
}

/**
 * A faceted tube along `path` (Vector3s with unit `tangents`), `sides` facets round. Ring i is an ellipse with radii
 * `size(i)` = [across, front]; a ring of radius 0 closes the tube to a point. The rings are carried along the path
 * without twisting, starting with a flat facet towards +Z (or +Y when the path starts along Z), and an open tube
 * gets flat end caps. Zero-area triangles at a closed-off end are dropped when the creature is baked.
 */
function sweep(path, tangents, sides, size, closed = false) {
  const front = new THREE.Vector3(0, 0, 1);
  if (Math.abs(front.dot(tangents[0])) > 0.999) front.set(0, 1, 0);
  const turn = new THREE.Quaternion();
  const rings = path.map((centre, i) => {
    if (i > 0) front.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
    front.addScaledVector(tangents[i], -front.dot(tangents[i])).normalize();
    const across = new THREE.Vector3().crossVectors(front, tangents[i]);
    const [a, f] = size(i);
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
      return centre.clone().addScaledVector(across, a * Math.cos(angle)).addScaledVector(front, f * Math.sin(angle));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i < (closed ? rings.length : rings.length - 1); i++) {
    const here = rings[i];
    const next = rings[(i + 1) % rings.length];
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      triangle(here[j], here[k], next[k]);
      triangle(here[j], next[k], next[j]);
    }
  }
  if (!closed) {
    const [first, end] = [rings[0], rings[rings.length - 1]];
    for (let j = 1; j + 1 < sides; j++) {
      triangle(first[0], first[j + 1], first[j]);
      triangle(end[0], end[j], end[j + 1]);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

// kit.leaf's outline: [distance along the blade, half-width as a fraction of the widest], base to blunt tip.
const LEAF_ROWS = [
  [0, 0.3],
  [0.35, 1],
  [0.72, 0.78],
  [0.9, 0.42],
  [1, 0],
];

/**
 * The creature kit handed to every module as `build({ THREE, kit, style })`. Everything reads `style.json`:
 * palette colours, segment counts, jitter, face type, voxel size and outline. All randomness is seeded.
 */
export function createKit(style, seed) {
  const materials = new Map();
  const glows = new Map();
  const random = seededRandom(seed);
  let jitterCalls = 0;

  /** The shared flat-shaded material for palette colour `name` (one material per colour keeps the count low). */
  function mat(name) {
    const hex = style.palette[name];
    if (!hex) {
      throw new Error(`unknown palette colour "${name}"; style.json has: ${Object.keys(style.palette).join(", ")}`);
    }
    if (!materials.has(name)) {
      const { roughness, metalness } = style.material;
      materials.set(name, new THREE.MeshStandardMaterial({ name, color: hex, roughness, metalness, flatShading: true }));
    }
    return materials.get(name);
  }

  /**
   * The shared emissive material for palette colour `colour`: lit like `mat(colour)` plus an emissive colour equal to
   * it, which the GLB stores as core glTF `emissiveFactor` (no extension). Named "<colour>-glow".
   */
  function glow(colour) {
    if (!glows.has(colour)) {
      const material = mat(colour).clone();
      material.name = `${colour}-glow`;
      material.emissive.copy(material.color);
      glows.set(colour, material);
    }
    return glows.get(colour);
  }

  const mesh = (geometry, colour, options) => new THREE.Mesh(geometry, options?.glow ? glow(colour) : mat(colour));
  const radial = (options) => options?.segments ?? style.segments.radial;

  /**
   * Calls `move(point)` for every vertex under `object` (a "face" left alone), with the point in `object`'s space,
   * and writes the moved point back into its mesh.
   */
  function moveVertices(object, move) {
    object.updateWorldMatrix(true, true);
    const toObject = object.matrixWorld.clone().invert();
    const point = new THREE.Vector3();
    object.traverse((node) => {
      if (!node.isMesh || inFace(node, object)) return;
      const there = toObject.clone().multiply(node.matrixWorld);
      const back = there.clone().invert();
      node.geometry = node.geometry.clone();
      const position = node.geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(there);
        move(point);
        point.applyMatrix4(back);
        position.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = true;
    });
    return object;
  }

  const quantised = (point) => [point.x, point.y, point.z].map((v) => Math.round(v * QUANTUM));

  /**
   * Moves every vertex under `object` by up to `amount` metres per axis, measured in `object`'s space, so vertices
   * that meet get the same offset, even across meshes (no cracks). Seeded; a "face" inside `object` is left alone.
   */
  function jitter(object, amount = style.mode === "voxel" ? 0 : style.jitter) {
    const salt = hashString(`${seed}:jitter:${jitterCalls++}`);
    if (amount <= 0) return object;
    return moveVertices(object, (point) => {
      const [qx, qy, qz] = quantised(point);
      point.x += (hashPoint(qx, qy, qz, salt) * 2 - 1) * amount;
      point.y += (hashPoint(qx, qy, qz, salt + 1) * 2 - 1) * amount;
      point.z += (hashPoint(qx, qy, qz, salt + 2) * 2 - 1) * amount;
    });
  }

  /**
   * Reshapes everything under `object` (a "face" left alone): `fn(vertex)` gets each vertex as a THREE.Vector3 in
   * `object`'s space and changes it in place, or returns a new Vector3. It runs once per distinct position, in a
   * fixed order, and vertices that meet share the result, even across meshes, so it stays crack-free and
   * deterministic when `fn` uses `kit.random()`.
   */
  function deform(object, fn) {
    if (typeof fn !== "function") throw new Error("kit.deform(object, fn) needs fn(vertex)");
    const moved = new Map();
    return moveVertices(object, (point) => {
      const key = quantised(point).join(",");
      if (!moved.has(key)) {
        const vertex = point.clone();
        const result = fn(vertex);
        moved.set(key, result?.isVector3 ? result.clone() : vertex);
      }
      point.copy(moved.get(key));
    });
  }

  /**
   * Paints every mesh under `object` in three tones of its colour, face by face: faces turned towards the `key`
   * light (cosine at least `light`) get "<hue>-light", faces turned away (at most `shade`) get "<hue>-shade", the
   * rest keep "<hue>". The faces are sorted when the creature is baked, by where they face in the finished model,
   * so posing, jitter and deform after tone are fine. A "face", an outline, glowing parts and parts already in a
   * "-light" or "-shade" colour are left alone; a colour without its two ramp entries in the palette is an error.
   */
  function tone(object, { key = TONE.key, light = TONE.light, shade = TONE.shade } = {}) {
    const direction = new THREE.Vector3(...key);
    if (!(direction.lengthSq() > 0)) throw new Error(`kit.tone: key must be a direction [x, y, z], got ${JSON.stringify(key)}`);
    if (!(light > shade)) throw new Error(`kit.tone: light (${light}) must be above shade (${shade})`);
    const settings = { key: direction.normalize().toArray(), light, shade };
    object.traverse((node) => {
      if (!node.isMesh || inFace(node, object) || inPart(node, object, "outline")) return;
      const hue = node.userData.tone?.hue ?? paletteName(node);
      if (hue === null || RAMP_STEP.test(hue)) return;
      for (const step of ["light", "shade"]) {
        if (!style.palette[`${hue}-${step}`]) {
          throw new Error(
            `kit.tone: the palette has no "${hue}-${step}"; toning "${hue}" needs the full ramp ${hue}, ${hue}-light, ${hue}-shade in style.json`,
          );
        }
      }
      node.material = [mat(hue), mat(`${hue}-light`), mat(`${hue}-shade`)];
      node.userData.tone = { hue, ...settings };
    });
    return object;
  }

  /** The palette colour of a kit mesh, or null for a glowing one. */
  function paletteName(node) {
    const { material } = node;
    if (materials.get(material.name) === material) return material.name;
    if ([...glows.values()].includes(material)) return null;
    throw new Error(`kit.tone: mesh "${node.name || node.geometry.type}" has no kit colour; build it with kit.mesh or a kit shape`);
  }

  /**
   * Eyes and a mouth centred on (x, y, z), facing +Z, in the style's face type ("dots": round eyes, "pixel":
   * square ones). `tilt` leans the face back by that many radians, to sit flat on a sloped surface such as a cone.
   * Returns a Group named "face": the pipeline keeps it as its own node and checks that it points at +Z.
   */
  function face({
    x = 0,
    y,
    z,
    tilt = 0,
    spacing = style.face.eyeSpacing,
    size = style.face.eyeSize,
    mouth = "smile",
    colour = style.face.color,
  } = {}) {
    if (typeof y !== "number" || typeof z !== "number") throw new Error("kit.face needs { y, z }: where the face sits");
    const group = new THREE.Group();
    group.name = "face";
    group.position.set(x, y, z);
    group.rotation.x = -tilt;
    const pixel = style.face.type === "pixel";
    const add = (part, px, py) => {
      part.position.set(px, py, 0);
      group.add(part);
    };
    for (const side of [-1, 1]) {
      const eye = pixel
        ? mesh(new THREE.BoxGeometry(size, size, size * 0.5), colour)
        : mesh(new THREE.IcosahedronGeometry(size / 2, 0), colour);
      if (!pixel) eye.scale.z = 0.5;
      add(eye, (side * spacing) / 2, 0);
    }
    const bit = (w, h, px, py) => add(mesh(new THREE.BoxGeometry(w, h, size * 0.4), colour), px, py);
    const mouthY = -spacing * 0.55;
    if (mouth === "smile") {
      bit(size * 0.9, size * 0.35, 0, mouthY);
      bit(size * 0.5, size * 0.35, -size * 0.65, mouthY + size * 0.3);
      bit(size * 0.5, size * 0.35, size * 0.65, mouthY + size * 0.3);
    } else if (mouth === "line") {
      bit(spacing * 0.5, size * 0.3, 0, mouthY);
    } else if (mouth === "o") {
      const o = pixel
        ? mesh(new THREE.BoxGeometry(size * 0.7, size * 0.7, size * 0.4), colour)
        : mesh(new THREE.CylinderGeometry(size * 0.35, size * 0.35, size * 0.4, 6), colour);
      if (!pixel) o.rotation.x = Math.PI / 2;
      add(o, 0, mouthY);
    } else if (mouth !== "none") {
      throw new Error(`kit.face mouth must be "smile", "line", "o" or "none", got "${mouth}"`);
    }
    return group;
  }

  /**
   * A voxel model from `layers` (bottom to top). Each layer is an array of strings, rows from back (-Z) to front
   * (+Z), characters from left (-X) to right (+X); `legend` maps a character to a palette colour, and "." or " "
   * is empty. Only faces between a voxel and empty space are kept. Centred on X/Z with its base at y = 0.
   */
  function voxels(layers, legend, { size = style.voxel.size } = {}) {
    const depth = Math.max(...layers.map((rows) => rows.length));
    const width = Math.max(...layers.flatMap((rows) => rows.map((row) => row.length)));
    const at = (x, y, z) => {
      const char = layers[y]?.[z]?.[x];
      return char && char !== "." && char !== " " ? char : null;
    };
    const faces = [
      { n: [1, 0, 0], quad: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
      { n: [-1, 0, 0], quad: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
      { n: [0, 1, 0], quad: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
      { n: [0, -1, 0], quad: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
      { n: [0, 0, 1], quad: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
      { n: [0, 0, -1], quad: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
    ];
    const byColour = new Map();
    for (let y = 0; y < layers.length; y++) {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const char = at(x, y, z);
          if (!char) continue;
          const colour = legend[char];
          if (!colour) throw new Error(`kit.voxels: no legend entry for "${char}"`);
          if (!byColour.has(colour)) byColour.set(colour, []);
          const out = byColour.get(colour);
          for (const { n, quad } of faces) {
            if (at(x + n[0], y + n[1], z + n[2])) continue;
            const corner = quad.map(([cx, cy, cz]) => [
              (x + cx - width / 2) * size,
              (y + cy) * size,
              (z + cz - depth / 2) * size,
            ]);
            for (const i of [0, 1, 2, 0, 2, 3]) out.push(...corner[i]);
          }
        }
      }
    }
    const group = new THREE.Group();
    for (const [colour, positions] of byColour) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      group.add(mesh(geometry, colour));
    }
    return group;
  }

  /**
   * One mesh per material for everything under `object` (in its local space); a "face" subtree stays separate, and
   * toned parts stay toned, to be sorted into their tones when the creature is baked.
   */
  function mergeByMaterial(object) {
    const { body, face: faceParts } = bake(object, { paint: false });
    const meshes = (parts) =>
      parts.map(({ material, geometry, userData }) => Object.assign(new THREE.Mesh(geometry, material), { userData: userData ?? {} }));
    const group = new THREE.Group();
    if (body.length) group.add(...meshes(body));
    if (faceParts.length) {
      const faceGroup = new THREE.Group();
      faceGroup.name = "face";
      faceGroup.add(...meshes(faceParts));
      group.add(faceGroup);
    }
    group.position.copy(object.position);
    group.quaternion.copy(object.quaternion);
    group.scale.copy(object.scale);
    return group;
  }

  /**
   * An inverted-hull outline around `object` (its face excluded): the surface pushed out by `thickness` with
   * flipped winding, so only its inside shows, as a rim. Add the result next to `object`, under the same parent.
   */
  function outline(object, { thickness = style.outline.thickness, colour = style.outline.color } = {}) {
    const group = new THREE.Group();
    group.name = "outline";
    for (const { geometry } of bake(object, { paint: false }).body) {
      const smooth = mergeVertices(new THREE.BufferGeometry().setAttribute("position", geometry.getAttribute("position")), 1e-5);
      smooth.computeVertexNormals();
      const position = smooth.getAttribute("position");
      const normal = smooth.getAttribute("normal");
      for (let i = 0; i < position.count; i++) {
        position.setXYZ(
          i,
          position.getX(i) + normal.getX(i) * thickness,
          position.getY(i) + normal.getY(i) * thickness,
          position.getZ(i) + normal.getZ(i) * thickness,
        );
      }
      const index = smooth.getIndex();
      for (let i = 0; i < index.count; i += 3) {
        const b = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, b);
      }
      group.add(mesh(smooth, colour));
    }
    group.position.copy(object.position);
    group.quaternion.copy(object.quaternion);
    group.scale.copy(object.scale);
    return group;
  }

  /**
   * A rounded leaf blade, `length` long from its base at the origin up +Y to a blunt tip, `width` across X at its
   * widest, with a flat front facet facing +Z. `curl` bends it forwards (towards +Z) by that many radians along its
   * length; a negative curl bends it back.
   */
  function leaf(length, width, colour, options = {}) {
    const { curl = 0 } = options;
    const depth = width * 0.1;
    const angles = LEAF_ROWS.map(([t]) => curl * t);
    const path = LEAF_ROWS.map(([t], i) =>
      curl === 0
        ? new THREE.Vector3(0, length * t, 0)
        : new THREE.Vector3(0, (length / curl) * Math.sin(angles[i]), (length / curl) * (1 - Math.cos(angles[i]))),
    );
    const tangents = angles.map((angle) => new THREE.Vector3(0, Math.cos(angle), Math.sin(angle)));
    const hexagon = Math.sin(Math.PI / 3);
    const size = (i) => {
      const half = (width / 2) * LEAF_ROWS[i][1];
      return half === 0 ? [0, 0] : [half, depth / hexagon];
    };
    return mesh(sweep(path, tangents, 6, size), colour, options);
  }

  /**
   * A ring of `radius` (to the middle of the tube) and `tube` thickness in the XY plane, around +Z, with a flat
   * facet facing +Z. `arc` (radians, default a full turn) runs anticlockwise from +X, so `Math.PI` makes an arch.
   */
  function torus(radius, tube, colour, options = {}) {
    const { arc = 2 * Math.PI, sides = style.segments.radial } = options;
    const full = arc >= 2 * Math.PI - 1e-9;
    const segments = options.segments ?? Math.max(full ? 3 : 1, Math.round((style.segments.radial * arc) / Math.PI));
    const angles = Array.from({ length: full ? segments : segments + 1 }, (_, i) => (arc * i) / segments);
    const path = angles.map((angle) => new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0));
    const tangents = angles.map((angle) => new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0));
    return mesh(sweep(path, tangents, sides, () => [tube, tube], full), colour, options);
  }

  /** A tube of `radius` through `points` ([x, y, z] arrays or Vector3s), `segments` facets round, with flat ends. */
  function tube(points, radius, colour, options = {}) {
    const path = points.map((point) => (point.isVector3 ? point.clone() : new THREE.Vector3(...point)));
    if (path.length < 2) throw new Error("kit.tube needs at least 2 points");
    return mesh(sweep(path, pathTangents(path), radial(options), () => [radius, radius]), colour, options);
  }

  /** Attaches a seeded procedural texture `pattern` to every mesh in `object` (#85). */
  function texture(_object, pattern) {
    throw new Error(`kit.texture(${pattern}): not implemented`);
  }

  return {
    mat,
    mesh,
    glow,
    texture,
    random,
    jitter,
    deform,
    tone,
    face,
    voxels,
    mergeByMaterial,
    outline,
    leaf,
    torus,
    tube,
    /**
     * Primitives are centred on their origin, like three.js's; segment counts come from style.json. Cylinders and
     * cones are turned half a segment so a flat facet, not an edge, faces +Z where the face goes. Every shape takes
     * `{ glow: true }` for an emissive material.
     */
    box: (w, h, d, colour, options) => mesh(new THREE.BoxGeometry(w, h, d), colour, options),
    cylinder: (radiusTop, radiusBottom, height, colour, options) => {
      const n = radial(options);
      return mesh(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, height, n, style.segments.height, false, Math.PI / n),
        colour,
        options,
      );
    },
    cone: (radius, height, colour, options) => {
      const n = radial(options);
      return mesh(new THREE.ConeGeometry(radius, height, n, style.segments.height, false, Math.PI / n), colour, options);
    },
    sphere: (radius, colour, options) =>
      mesh(new THREE.IcosahedronGeometry(radius, options?.detail ?? style.segments.sphereDetail), colour, options),
  };
}
