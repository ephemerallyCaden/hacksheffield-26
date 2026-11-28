import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** True when `node` sits inside a subtree named "face" (made by `kit.face`), below `root`. */
export function inFace(node, root) {
  for (let at = node; at && at !== root; at = at.parent) if (at.name === "face") return true;
  return false;
}

/**
 * A mesh's triangles as a non-indexed, position-only geometry transformed by `matrix`. Mirrored transforms get
 * their winding flipped back, so front faces stay front faces; zero-area triangles are dropped.
 */
function triangles(geometry, matrix) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const input = source.getAttribute("position");
  const flip = matrix.determinant() < 0;
  const out = [];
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
    const [second, third] = flip ? [c, b] : [b, c];
    out.push(a.x, a.y, a.z, second.x, second.y, second.z, third.x, third.y, third.z);
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return result;
}

function merged(groups) {
  return [...groups].map(([material, parts]) => {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    geometry.computeVertexNormals();
    return { material, geometry };
  });
}

/**
 * Bakes every visible mesh under `root` into root space, merged into one flat-shaded geometry per material.
 * Meshes inside a "face" subtree are kept apart, so the face survives as its own node.
 * @returns {{ body: { material: THREE.Material, geometry: THREE.BufferGeometry }[], face: typeof body }}
 */
export function bake(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const body = new Map();
  const face = new Map();
  root.traverseVisible((node) => {
    if (!node.isMesh) return;
    if (Array.isArray(node.material)) {
      throw new Error(`mesh "${node.name || node.geometry.type}" has several materials; give each part one kit colour`);
    }
    const geometry = triangles(node.geometry, inverse.clone().multiply(node.matrixWorld));
    if (geometry.getAttribute("position").count === 0) return;
    const target = inFace(node, root) ? face : body;
    if (!target.has(node.material)) target.set(node.material, []);
    target.get(node.material).push(geometry);
  });
  return { body: merged(body), face: merged(face) };
}
