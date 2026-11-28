import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { bake, inFace } from "./bake.mjs";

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

const QUANTUM = 1e5; // jitter treats vertices within 0.01 mm as the same vertex

/**
 * The creature kit handed to every module as `build({ THREE, kit, style })`. Everything reads `style.json`:
 * palette colours, segment counts, jitter, face type, voxel size and outline. All randomness is seeded.
 */
export function createKit(style, seed) {
  const materials = new Map();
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

  /** An emissive material in palette colour `colour` (#85). */
  function glow(colour) {
    throw new Error(`kit.glow(${colour}): not implemented`);
  }

  const mesh = (geometry, colour, _options) => new THREE.Mesh(geometry, mat(colour));
  const radial = (options) => options?.segments ?? style.segments.radial;

  /**
   * Moves every vertex under `object` by up to `amount` metres per axis, measured in `object`'s space, so vertices
   * that meet get the same offset, even across meshes (no cracks). Seeded; a "face" inside `object` is left alone.
   */
  function jitter(object, amount = style.mode === "voxel" ? 0 : style.jitter) {
    const salt = hashString(`${seed}:jitter:${jitterCalls++}`);
    if (amount <= 0) return object;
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
        const qx = Math.round(point.x * QUANTUM);
        const qy = Math.round(point.y * QUANTUM);
        const qz = Math.round(point.z * QUANTUM);
        point.x += (hashPoint(qx, qy, qz, salt) * 2 - 1) * amount;
        point.y += (hashPoint(qx, qy, qz, salt + 1) * 2 - 1) * amount;
        point.z += (hashPoint(qx, qy, qz, salt + 2) * 2 - 1) * amount;
        point.applyMatrix4(back);
        position.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = true;
    });
    return object;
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

  /** One mesh per material for everything under `object` (in its local space); a "face" subtree stays separate. */
  function mergeByMaterial(object) {
    const { body, face: faceParts } = bake(object);
    const group = new THREE.Group();
    for (const { material, geometry } of body) group.add(new THREE.Mesh(geometry, material));
    if (faceParts.length) {
      const faceGroup = new THREE.Group();
      faceGroup.name = "face";
      for (const { material, geometry } of faceParts) faceGroup.add(new THREE.Mesh(geometry, material));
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
    for (const { geometry } of bake(object).body) {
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

  /** Repaints every mesh under `object` per face, in its colour's ramp (#85). */
  function tone(_object, _options) {
    throw new Error("kit.tone: not implemented");
  }

  /** Moves every vertex under `object` to `fn(vertex)` (#85). */
  function deform(_object, _fn) {
    throw new Error("kit.deform: not implemented");
  }

  return {
    mat,
    mesh,
    glow,
    tone,
    deform,
    leaf: () => {
      throw new Error("kit.leaf: not implemented");
    },
    torus: () => {
      throw new Error("kit.torus: not implemented");
    },
    tube: () => {
      throw new Error("kit.tube: not implemented");
    },
    random,
    jitter,
    face,
    voxels,
    mergeByMaterial,
    outline,
    /**
     * Primitives are centred on their origin, like three.js's; segment counts come from style.json. Cylinders and
     * cones are turned half a segment so a flat facet, not an edge, faces +Z where the face goes.
     */
    box: (w, h, d, colour) => mesh(new THREE.BoxGeometry(w, h, d), colour),
    cylinder: (radiusTop, radiusBottom, height, colour, options) => {
      const n = radial(options);
      return mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, n, style.segments.height, false, Math.PI / n), colour);
    },
    cone: (radius, height, colour, options) => {
      const n = radial(options);
      return mesh(new THREE.ConeGeometry(radius, height, n, style.segments.height, false, Math.PI / n), colour);
    },
    sphere: (radius, colour, options) =>
      mesh(new THREE.IcosahedronGeometry(radius, options?.detail ?? style.segments.sphereDetail), colour),
  };
}
