import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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

function merged(groups) {
  return [...groups].map(([key, parts]) => {
    const { material, userData } = key.isMaterial ? { material: key, userData: null } : key;
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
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
 * @returns {{ body: { material: THREE.Material | THREE.Material[], geometry: THREE.BufferGeometry, userData: object | null }[], face: typeof body }}
 */
export function bake(root, { paint = true } = {}) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const body = new Map();
  const face = new Map();
  const keys = new Map();
  const keyFor = (material, userData) => {
    if (!userData) return material;
    const id = `${(Array.isArray(material) ? material[0] : material).uuid}:${JSON.stringify(userData)}`;
    if (!keys.has(id)) keys.set(id, { material, userData });
    return keys.get(id);
  };
  root.traverseVisible((node) => {
    if (!node.isMesh) return;
    const target = inFace(node, root) ? face : body;
    for (const [material, geometry, userData] of parts(node, inverse.clone().multiply(node.matrixWorld), paint)) {
      if (geometry.getAttribute("position").count === 0) continue;
      const key = keyFor(material, userData);
      if (!target.has(key)) target.set(key, []);
      target.get(key).push(geometry);
    }
  });
  return { body: merged(body), face: merged(face) };
}
