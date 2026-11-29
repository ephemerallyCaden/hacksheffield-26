// Reading a GLB back into plain data: what the checks, the renderer and the sprite sheets work from.
import { ImageUtils, NodeIO, Primitive } from "@gltf-transform/core";
import { KHRMaterialsUnlit } from "@gltf-transform/extensions";
import * as THREE from "three";
import { decodePng } from "./png.mjs";

/** sRGB bytes to linear values, as three converts palette colours. */
export const LINEAR = Float32Array.from({ length: 256 }, (_, byte) => new THREE.Color().setRGB(byte / 255, 0, 0, THREE.SRGBColorSpace).r);

const PARTS = new Set(["face", "outline"]);
/** Which part a node's subtree is: "face" or "outline" by name, below the body, or else the part it sits in. */
const partOf = (node, part = "body") => (part === "body" && PARTS.has(node.getName()) ? node.getName() : part);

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
 * What a GLB contains, in world space:
 * - Its triangles, outline aside, for the renderer: linear colour, emissive colour, double-sidedness, whether the
 *   material is unlit (KHR_materials_unlit) and, when textured, UVs and the decoded texture.
 * - How many triangles the "outline" hull has.
 * - Bounding boxes of the model (outline aside) and of its "face" node.
 * - The root node's meta.
 * - Each primitive's material and part (body, face or outline), for the palette check.
 * - The facts the Viro check needs.
 * - The node tree for the motion check (`nodes`: name, parent index, rest TRS, part, and its mesh's vertices in its
 *   own space, outline aside) and the `animations` that move it: name, extras, and channels (node index, path,
 *   times, values).
 */
export async function readModel(bytes) {
  const io = new NodeIO().registerExtensions([KHRMaterialsUnlit]);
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
  const unlit = [];
  const paints = [];
  let outlineTriangles = 0;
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

  const nodes = [];
  const indexOf = new Map();
  const visit = (node, part, parent = null) => {
    const index = nodes.length;
    indexOf.set(node, index);
    const rest = { name: node.getName(), parent, translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale(), part };
    nodes.push(rest);
    const vertices = [];
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      if (primitive.getMode() !== Primitive.Mode.TRIANGLES) {
        otherModes = true;
        continue;
      }
      if (primitive.listSemantics().some((semantic) => semantic.startsWith("COLOR_"))) vertexColours = true;
      const material = primitive.getMaterial();
      used.add(material);
      if (material) paints.push({ part, name: material.getName(), textures: material.getExtras().textures ?? [] });
      const [r, g, b] = material ? material.getBaseColorFactor() : [1, 1, 1];
      const glow = material ? material.getEmissiveFactor() : [0, 0, 0];
      const sided = material ? material.getDoubleSided() : false;
      const flat = Boolean(material?.getExtension(KHRMaterialsUnlit.EXTENSION_NAME));
      const position = primitive.getAttribute("POSITION");
      if (!position) continue;
      const texcoord = primitive.getAttribute("TEXCOORD_0");
      const base = material?.getBaseColorTexture();
      const texture = base && texcoord && isPng(base) ? image(base) : null;
      matrix.fromArray(node.getWorldMatrix());
      const indices = primitive.getIndices();
      const count = indices ? indices.getCount() : position.getCount();
      if (part === "outline") {
        outlineTriangles += Math.floor(count / 3);
        continue;
      }
      for (let i = 0; i < position.getCount(); i++) vertices.push(...position.getElement(i, element));
      for (let i = 0; i + 2 < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const at = indices ? indices.getScalar(i + k) : i + k;
          position.getElement(at, element);
          point.fromArray(element).applyMatrix4(matrix);
          positions.push(point.x, point.y, point.z);
          box.expandByPoint(point);
          if (part === "face") faceBox.expandByPoint(point);
          if (texture) uvs.push(...texcoord.getElement(at, uv));
          else uvs.push(0, 0);
        }
        colours.push(r, g, b);
        textureOf.push(texture);
        emissive.push(...glow);
        doubleSided.push(sided);
        unlit.push(flat);
      }
    }
    rest.vertices = new Float32Array(vertices);
    for (const child of node.listChildren()) visit(child, partOf(child, part), index);
  };
  roots.forEach((node) => visit(node, partOf(node)));

  const accessorValues = (accessor) => Array.from({ length: accessor?.getCount() ?? 0 }, (_, i) => accessor.getElement(i, []));
  const animations = root.listAnimations().map((animation) => ({
    name: animation.getName(),
    extras: animation.getExtras(),
    channels: animation.listChannels().map((channel) => ({
      node: indexOf.get(channel.getTargetNode()) ?? -1,
      path: channel.getTargetPath(),
      times: accessorValues(channel.getSampler()?.getInput()).map(([t]) => t),
      values: accessorValues(channel.getSampler()?.getOutput()),
    })),
  }));

  return {
    roots: roots.map((node) => node.getName()),
    meta: roots.length === 1 ? roots[0].getExtras() : {},
    triangles: positions.length / 9,
    positions: new Float32Array(positions),
    colours: new Float32Array(colours),
    emissive: new Float32Array(emissive),
    doubleSided,
    unlit,
    outlineTriangles,
    paints,
    materials: used.size,
    box,
    faceBox,
    uvs: new Float32Array(uvs),
    textureOf,
    textureProblems: textureProblems(root),
    vertexColours,
    otherModes,
    extensions,
    nodes,
    animations,
    skins: root.listSkins().length,
    morphs: root.listMeshes().some((mesh) => mesh.listPrimitives().some((primitive) => primitive.listTargets().length)),
  };
}
