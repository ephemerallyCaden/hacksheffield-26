import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { PART } from "./animate.mjs";

/** True when `node` sits inside a subtree called `name` (such as kit.face's "face"), below `root`. */
export function inPart(node, root, name) {
  for (let at = node; at && at !== root; at = at.parent) if (at.name === name) return true;
  return false;
}

/** True when `node` sits inside a subtree named "face" (made by `kit.face`), below `root`. */
export const inFace = (node, root) => inPart(node, root, "face");

/**
 * A mesh's triangles as non-indexed, position-only geometry transformed by `matrix`. Mirrored transforms get their
 * winding flipped back, so front faces stay front faces; zero-area triangles are dropped. Without `tone` that is one
 * geometry; with kit.tone's settings it is three, [<hue>, <hue>-light, <hue>-shade], by how each face meets the key.
 */
function triangles(geometry, matrix, tone) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const input = source.getAttribute("position");
  const flip = matrix.determinant() < 0;
  const key = tone ? new THREE.Vector3().fromArray(tone.key).multiplyScalar(flip ? -1 : 1) : null;
  const out = tone ? [[], [], []] : [[]];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (let i = 0; i + 2 < input.count; i += 3) {
    a.fromBufferAttribute(input, i).applyMatrix4(matrix);
    b.fromBufferAttribute(input, i + 1).applyMatrix4(matrix);
    c.fromBufferAttribute(input, i + 2).applyMatrix4(matrix);
    if (ab.subVectors(b, a).cross(ac.subVectors(c, a)).lengthSq() < 1e-18) continue;
    let step = 0;
    if (key) {
      const facing = ab.normalize().dot(key);
      step = facing >= tone.light ? 1 : facing <= tone.shade ? 2 : 0;
    }
    const [second, third] = flip ? [c, b] : [b, c];
    out[step].push(a.x, a.y, a.z, second.x, second.y, second.z, third.x, third.y, third.z);
  }
  return out.map((positions) => {
    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return result;
  });
}

/**
 * A mesh as [material, root-space triangles, userData to keep] triples; the userData carries kit.texture's layers. A
 * mesh painted by `kit.tone` gives one triple per tone, or, unless `paint`, one triple that keeps its tone materials
 * and settings for a later bake.
 */
function parts(node, matrix, paint) {
  const { material, userData } = node;
  const textures = userData.textures ? { textures: userData.textures } : null;
  if (!Array.isArray(material)) return [[material, triangles(node.geometry, matrix)[0], textures]];
  if (!userData.tone || material.length !== 3) {
    throw new Error(`mesh "${node.name || node.geometry.type}" has several materials; give each part one kit colour`);
  }
  if (!paint) return [[material, triangles(node.geometry, matrix)[0], { tone: userData.tone, ...textures }]];
  return triangles(node.geometry, matrix, userData.tone).map((geometry, i) => [material[i], geometry, textures]);
}

/**
 * An inverted hull round `geometry`: its surface with shared vertices welded, pushed out along the smoothed normals
 * by `thickness` and wound inside out, so only its inside shows, as an ink rim behind the edges.
 */
export function hull(geometry, thickness) {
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
  return smooth;
}

const IDENTITY = new THREE.Matrix4();

const glowing = (material) => {
  const emissive = (Array.isArray(material) ? material[0] : material).emissive;
  return Boolean(emissive && (emissive.r || emissive.g || emissive.b));
};

/**
 * Each group's parts merged into one geometry per material, flat-shaded; or, with `smooth` (the ink outline, whose
 * shading never shows), welded by position with smooth normals, so it stores each corner once.
 */
function merged(groups, { smooth = false } = {}) {
  return [...groups].map(([key, parts]) => {
    const { material, userData } = key.isMaterial ? { material: key, userData: null } : key;
    const joined = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    const geometry = smooth ? mergeVertices(joined, 1e-6) : joined;
    geometry.computeVertexNormals();
    return { material, geometry, userData };
  });
}

/**
 * Bakes every visible mesh under `root` into root space, merged into one flat-shaded geometry per material.
 * Meshes inside a "face" subtree are kept apart, so the face survives as its own node. A mesh painted by `kit.tone`
 * has its faces sorted into its three tone materials, by where they face in root space; with `paint: false` it stays
 * unpainted instead, merged with others toned the same way. Parts with texture layers are kept apart from the same
 * material without them, and an entry's `userData` holds what to put back on a mesh (tone, textures) or null.
 * Meshes inside an "outline" subtree (from `kit.outline`) go to `outline`. With `outline: { thickness, material }`,
 * `outline` also gets an inverted hull `thickness` metres out round every body mesh but glowing ones, in `material`,
 * each hull made from its whole mesh so it stays closed across tone and texture seams. With `skip(node)`, the subtrees
 * of nodes it picks are left out (a rig part's own bake leaves out the parts inside it). A root scaled to nothing
 * bakes to nothing.
 * @returns {{ body: { material: THREE.Material | THREE.Material[], geometry: THREE.BufferGeometry, userData: object | null }[], face: typeof body, outline: typeof body }}
 */
export function bake(root, { paint = true, outline, skip } = {}) {
  root.updateWorldMatrix(true, true);
  if (root.matrixWorld.determinant() === 0) return { body: [], face: [], outline: [] };
  const inverse = root.matrixWorld.clone().invert();
  const body = new Map();
  const face = new Map();
  const rims = new Map();
  const keys = new Map();
  const keyFor = (material, userData) => {
    if (!userData) return material;
    const id = `${(Array.isArray(material) ? material[0] : material).uuid}:${JSON.stringify(userData)}`;
    if (!keys.has(id)) keys.set(id, { material, userData });
    return keys.get(id);
  };
  const add = (target, key, geometry) => {
    if (!target.has(key)) target.set(key, []);
    target.get(key).push(geometry);
  };
  const walk = (node, visit) => {
    if (!node.visible) return;
    visit(node);
    for (const child of node.children) if (!skip?.(child)) walk(child, visit);
  };
  walk(root, (node) => {
    if (!node.isMesh) return;
    const inside = inFace(node, root);
    const drawn = inPart(node, root, "outline");
    const target = inside ? face : drawn ? rims : body;
    const matrix = inverse.clone().multiply(node.matrixWorld);
    for (const [material, geometry, userData] of parts(node, matrix, paint)) {
      if (geometry.getAttribute("position").count) add(target, keyFor(material, userData), geometry);
    }
    if (outline && !inside && !drawn && !glowing(node.material)) {
      const surface = triangles(node.geometry, matrix)[0];
      if (surface.getAttribute("position").count) add(rims, outline.material, triangles(hull(surface, outline.thickness), IDENTITY)[0]);
    }
  });
  return { body: merged(body), face: merged(face), outline: merged(rims, { smooth: true }) };
}

/**
 * The rig parts under `root` (design/ANIMATION.md): visible nodes named by the rig convention, in traversal order.
 * Throws when two share a name, or a joint isn't inside its limb (`forearm-*` in `arm-*`, `shin-*` in `leg-*`).
 */
export function rigParts(root) {
  const found = [];
  root.traverseVisible((node) => {
    if (node !== root && PART.test(node.name)) found.push(node);
  });
  const names = new Set();
  for (const node of found) {
    if (names.has(node.name)) throw new Error(`two rig parts are named "${node.name}"; each part name is used once`);
    names.add(node.name);
    const joint = /^(forearm|shin)-([lr])$/.exec(node.name);
    if (joint) {
      const limb = `${joint[1] === "forearm" ? "arm" : "leg"}-${joint[2]}`;
      if (!inPart(node, root, limb)) throw new Error(`"${node.name}" must sit inside "${limb}": the ${joint[1] === "forearm" ? "elbow is in the arm" : "knee is in the leg"}`);
    }
  }
  return found;
}

/** The parts every creature has from kit.face: the face and the eyes inside it. */
export const FACE_PARTS = new Set(["face", "eyes"]);

/** Whether a creature with these rig parts (from rigParts) is rigged: it has one besides the face and its eyes. */
export const isRigged = (parts) => parts.some((node) => !FACE_PARTS.has(node.name));
