import { ImageUtils, NodeIO, Primitive } from "@gltf-transform/core";
import validator from "gltf-validator";
import * as THREE from "three";
import { decodePng } from "./png.mjs";

/** Size in KB with one decimal: the same string in every table and card. */
export const formatKb = (kb) => kb.toFixed(1);

const CHECKS = ["validator", "viro", "triangles", "materials", "kb", "height", "origin", "facing"];
const m = (value) => `${(Math.abs(value) < 0.0005 ? 0 : value).toFixed(3)} m`;
const LINEAR = Float32Array.from({ length: 256 }, (_, byte) => new THREE.Color().setRGB(byte / 255, 0, 0, THREE.SRGBColorSpace).r);

/** A texture holds a real, embedded PNG. */
const isPng = (texture) => !texture.getURI() && ImageUtils.getMimeType(texture.getImage() ?? new Uint8Array()) === "image/png";

/** What the Viro check has against a document's textures: each allowed only as one embedded PNG baseColorTexture. */
function textureProblems(root) {
  const problems = [];
  const seen = new Set();
  for (const material of root.listMaterials()) {
    const name = `material "${material.getName()}"`;
    const others = [
      ["normal", material.getNormalTexture()],
      ["occlusion", material.getOcclusionTexture()],
      ["emissive", material.getEmissiveTexture()],
      ["metallic-roughness", material.getMetallicRoughnessTexture()],
    ];
    for (const [slot, texture] of others) {
      if (!texture) continue;
      seen.add(texture);
      problems.push(`${slot} texture on ${name}`);
    }
    const base = material.getBaseColorTexture();
    if (!base) continue;
    seen.add(base);
    if (!isPng(base)) problems.push(`baseColorTexture on ${name} is not an embedded PNG`);
    if (material.getBaseColorTextureInfo().getTexCoord() !== 0) problems.push(`baseColorTexture not on TEXCOORD_0 on ${name}`);
  }
  const stray = root.listTextures().filter((texture) => !seen.has(texture)).length;
  if (stray) problems.push(`${stray} texture(s) no material uses`);
  return problems;
}

/**
 * What a GLB contains, in world space: its triangles (with linear colour, emissive colour, double-sidedness and, when
 * textured, UVs and the decoded texture, for the renderer), bounding boxes of the whole model and of its
 * "face" node, the root node's meta, and the facts the Viro check needs.
 */
async function readModel(bytes) {
  const io = new NodeIO();
  const json = await io.binaryToJSON(bytes);
  // NodeIO drops extensions it has no handler for, so read them from the raw JSON first.
  const extensions = json.json.extensionsUsed ?? [];
  const root = (await io.readJSON(json)).getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0] ?? null;
  const roots = scene ? scene.listChildren() : [];
  const box = new THREE.Box3();
  const faceBox = new THREE.Box3();
  const used = new Set();
  const positions = [];
  const colours = [];
  const emissive = [];
  const doubleSided = [];
  const uvs = [];
  const textureOf = [];
  const images = new Map();
  let vertexColours = false;
  let otherModes = false;
  const point = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const element = [0, 0, 0];
  const uv = [0, 0];

  /** A texture decoded to linear RGB, once. */
  const image = (texture) => {
    if (!images.has(texture)) {
      const { width, height, rgb } = decodePng(texture.getImage());
      const linear = new Float32Array(rgb.length);
      for (let i = 0; i < rgb.length; i++) linear[i] = LINEAR[rgb[i]];
      images.set(texture, { width, height, linear });
    }
    return images.get(texture);
  };

  const visit = (node, face) => {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      if (primitive.getMode() !== Primitive.Mode.TRIANGLES) {
        otherModes = true;
        continue;
      }
      if (primitive.listSemantics().some((semantic) => semantic.startsWith("COLOR_"))) vertexColours = true;
      const material = primitive.getMaterial();
      used.add(material);
      const [r, g, b] = material ? material.getBaseColorFactor() : [1, 1, 1];
      const glow = material ? material.getEmissiveFactor() : [0, 0, 0];
      const sided = material ? material.getDoubleSided() : false;
      const position = primitive.getAttribute("POSITION");
      if (!position) continue;
      const texcoord = primitive.getAttribute("TEXCOORD_0");
      const base = material?.getBaseColorTexture();
      const texture = base && texcoord && isPng(base) ? image(base) : null;
      matrix.fromArray(node.getWorldMatrix());
      const indices = primitive.getIndices();
      const count = indices ? indices.getCount() : position.getCount();
      for (let i = 0; i + 2 < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const at = indices ? indices.getScalar(i + k) : i + k;
          position.getElement(at, element);
          point.fromArray(element).applyMatrix4(matrix);
          positions.push(point.x, point.y, point.z);
          box.expandByPoint(point);
          if (face) faceBox.expandByPoint(point);
          if (texture) uvs.push(...texcoord.getElement(at, uv));
          else uvs.push(0, 0);
        }
        colours.push(r, g, b);
        textureOf.push(texture);
        emissive.push(...glow);
        doubleSided.push(sided);
      }
    }
    for (const child of node.listChildren()) visit(child, face || child.getName() === "face");
  };
  roots.forEach((node) => visit(node, node.getName() === "face"));

  return {
    roots: roots.map((node) => node.getName()),
    meta: roots.length === 1 ? roots[0].getExtras() : {},
    triangles: positions.length / 9,
    positions: new Float32Array(positions),
    colours: new Float32Array(colours),
    emissive: new Float32Array(emissive),
    doubleSided,
    materials: used.size,
    box,
    faceBox,
    uvs: new Float32Array(uvs),
    textureOf,
    textureProblems: textureProblems(root),
    vertexColours,
    otherModes,
    extensions,
  };
}

/** The centre, on X/Z, of the vertices that touch the ground (within `tolerance` of the lowest one). */
function footprintCentre(model, tolerance) {
  const footprint = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let i = 0; i < model.positions.length; i += 3) {
    if (model.positions[i + 1] <= model.box.min.y + tolerance) footprint.expandByPoint(point.fromArray(model.positions, i));
  }
  return footprint.getCenter(point);
}

/**
 * Everything known about one GLB, checked against the style: { id, pass, meta, triangles, materials, kb, height,
 * checks: [{ name, pass, message }], model } (model is null when the GLB can't be read).
 */
export async function inspectGlb(glb, id, style) {
  const bytes = new Uint8Array(glb); // a copy: Node Buffers can be views into a shared pool
  const { budgets } = style;
  const checks = [];
  const add = (name, pass, message) => checks.push({ name, pass, message });
  const result = (model) => ({
    id,
    pass: checks.every((check) => check.pass),
    meta: model?.meta ?? {},
    triangles: model?.triangles ?? 0,
    materials: model?.materials ?? 0,
    kb: bytes.length / 1024,
    height: model && !model.box.isEmpty() ? model.box.max.y - model.box.min.y : 0,
    checks,
    model,
  });
  const failRest = (message) => CHECKS.slice(checks.length).forEach((name) => add(name, false, message));

  try {
    const { issues } = await validator.validateBytes(bytes, { maxIssues: 20 });
    const errors = issues.messages.filter((issue) => issue.severity === 0);
    const detail = errors.slice(0, 3).map((issue) => `${issue.code} at ${issue.pointer ?? "?"}`).join("; ");
    add("validator", issues.numErrors === 0, `${issues.numErrors} glTF-Validator error(s)${detail ? `: ${detail}` : ""}`);
  } catch (error) {
    add("validator", false, `glTF-Validator couldn't read it: ${error}`);
  }

  let model;
  try {
    model = await readModel(bytes);
  } catch (error) {
    failRest(`unreadable GLB: ${error.message}`);
    return result(null);
  }

  const viro = [];
  if (model.roots.length !== 1 || model.roots[0] !== id) viro.push(`root nodes ${JSON.stringify(model.roots)}, want ["${id}"]`);
  viro.push(...model.textureProblems);
  if (model.vertexColours) viro.push("vertex colours");
  if (model.otherModes) viro.push("non-triangle primitives");
  if (model.extensions.length) viro.push(`extensions ${model.extensions.join(", ")}`);
  add("viro", viro.length === 0, viro.join("; ") || `one root node "${id}", flat colours or one embedded PNG baseColorTexture per material`);

  add("triangles", model.triangles <= budgets.triangles, `${model.triangles} triangles (budget ${budgets.triangles})`);
  add("materials", model.materials <= budgets.materials, `${model.materials} materials (max ${budgets.materials})`);
  add("kb", bytes.length / 1024 <= budgets.kb, `${formatKb(bytes.length / 1024)} KB (max ${budgets.kb})`);

  if (model.box.isEmpty()) {
    failRest("no triangles");
    return result(model);
  }
  const size = model.box.getSize(new THREE.Vector3());
  const { min, max } = budgets.height;
  add("height", size.y >= min && size.y <= max, `${m(size.y)} tall (range ${min}–${max} m)`);

  const base = footprintCentre(model, budgets.baseTolerance);
  const allowed = budgets.centreTolerance * Math.max(size.x, size.z);
  const grounded = Math.abs(model.box.min.y) <= budgets.baseTolerance;
  const centred = Math.abs(base.x) <= allowed && Math.abs(base.z) <= allowed;
  add(
    "origin",
    grounded && centred,
    `base at y = ${m(model.box.min.y)} (within ±${budgets.baseTolerance} m), its centre at x = ${m(base.x)}, z = ${m(base.z)} (within ±${m(allowed)})`,
  );

  if (model.faceBox.isEmpty()) {
    add("facing", false, 'no "face" node: build the face with kit.face()');
  } else {
    const face = model.faceBox.getCenter(new THREE.Vector3());
    add("facing", face.z > 0 && face.z >= Math.abs(face.x), `face is ${m(face.z)} towards +Z and ${m(face.x)} along X from the origin`);
  }
  return result(model);
}
