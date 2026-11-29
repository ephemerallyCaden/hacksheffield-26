import { Accessor, Document, NodeIO, TextureInfo } from "@gltf-transform/core";
import { KHRMaterialsUnlit } from "@gltf-transform/extensions";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { rig, span } from "./animate.mjs";
import { bake, FACE_PARTS, isRigged, rigParts } from "./bake.mjs";
import { paintTextures } from "./texture.mjs";

/**
 * The creature as GLB bytes, for ViroReact: glTF 2.0, PBR metallic-roughness, colour only through each material's
 * baseColorFactor, plus the core emissiveFactor for glowing parts, or, for parts kit.texture painted, a white
 * baseColorFactor and one embedded PNG baseColorTexture over TEXCOORD_0, its layers (pattern, colour, size) in the
 * material's extras
 * (no vertex colours, and no extensions but, with `unlit`, KHR_materials_unlit on every material, the outline's
 * ink too, which Viro renders with Constant lighting). An "outline" node holds `kit.outline`'s meshes and, with `outline`
 * ({ thickness, material }), an inverted-hull ink rim round the body.
 * One root node named `id` with a "body" child and, when the creature has one, a "face" child; each holds one mesh
 * with a primitive per material. The root node's extras carry `meta` (name, object, family, notes), so everything
 * downstream reads the GLB alone.
 */
export async function toGlb(root, meta, { outline, clips, unlit = false } = {}) {
  root.updateWorldMatrix(true, true);
  const found = rigParts(root);
  const rigged = isRigged(found);
  const { body, face, outline: rim } = rigged ? { body: [], face: [], outline: [] } : bake(root, { outline });
  const parts = rigged ? rigTree(root, found, outline) : [];
  const images = paintTextures([...body, ...face, ...parts.flatMap((part) => part.body)]);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const materials = new Map();
  const flat = unlit ? doc.createExtension(KHRMaterialsUnlit).createUnlit() : null;

  /** The glTF material for a part: shared per three.js material, or the part's own when it is textured. */
  function material(part) {
    const { material: source } = part;
    const image = images.get(part);
    const key = image ?? source;
    if (!materials.has(key)) {
      const color = image ? new THREE.Color(1, 1, 1) : (source.color ?? new THREE.Color(1, 1, 1));
      const name = image?.name ?? (source.name || `material-${materials.size}`);
      const created = doc
        .createMaterial(name)
        .setBaseColorFactor([color.r, color.g, color.b, 1])
        .setEmissiveFactor(source.emissive?.toArray() ?? [0, 0, 0])
        .setMetallicFactor(source.metalness ?? 0)
        .setRoughnessFactor(source.roughness ?? 1)
        .setDoubleSided(source.side === THREE.DoubleSide);
      if (flat) created.setExtension(KHRMaterialsUnlit.EXTENSION_NAME, flat);
      if (image) {
        created.setBaseColorTexture(doc.createTexture(name).setImage(image.png).setMimeType("image/png"));
        created
          .getBaseColorTextureInfo()
          .setMagFilter(TextureInfo.MagFilter.NEAREST)
          .setMinFilter(TextureInfo.MinFilter.NEAREST)
          .setWrapS(TextureInfo.WrapMode.REPEAT)
          .setWrapT(TextureInfo.WrapMode.REPEAT);
        created.setExtras({ textures: part.userData.textures.map(({ pattern, colour, size }) => ({ pattern, colour, size })) });
      }
      materials.set(key, created);
    }
    return materials.get(key);
  }

  function node(name, parts) {
    const mesh = doc.createMesh(name);
    for (const part of parts) {
      const shared = mergeVertices(part.geometry, 1e-6);
      const accessor = (attribute, type) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(attribute.array);
      const primitive = doc
        .createPrimitive()
        .setAttribute("POSITION", accessor(shared.getAttribute("position"), Accessor.Type.VEC3))
        .setAttribute("NORMAL", accessor(shared.getAttribute("normal"), Accessor.Type.VEC3))
        .setIndices(accessor(shared.getIndex(), Accessor.Type.SCALAR))
        .setMaterial(material(part));
      if (images.has(part)) primitive.setAttribute("TEXCOORD_0", accessor(shared.getAttribute("uv"), Accessor.Type.VEC2));
      mesh.addPrimitive(primitive);
    }
    return doc.createNode(name).setMesh(mesh);
  }

  const { id, ...extras } = meta;
  const top = doc.createNode(id).setExtras(extras);
  if (body.length) top.addChild(node("body", body));
  if (face.length) top.addChild(node("face", face));
  if (rim.length) top.addChild(node("outline", rim));
  const nodes = new Map();
  for (const part of parts) {
    const created = part.body.length ? node(part.name, part.body) : doc.createNode(part.name);
    const [t, r, s] = part.trs;
    created.setTranslation(t).setRotation(r).setScale(s);
    if (part.outline.length) created.addChild(node("outline", part.outline));
    (part.parent ? nodes.get(part.parent) : top).addChild(created);
    nodes.set(part, created);
  }
  if (rigged && clips) animate(doc, buffer, root, clips, parts, nodes);
  doc.getRoot().setDefaultScene(doc.createScene(id).addChild(top));
  return new NodeIO().registerExtensions([KHRMaterialsUnlit]).writeBinary(doc);
}

const ONE = new THREE.Vector3(1, 1, 1);

/**
 * Where `part` sits relative to its nearest rig-part ancestor `parent` (or `root`), as glTF [translation, rotation,
 * scale]: the groups between them times the part's own position and rotation, with its scale multiplied in apart, so
 * a part scaled to nothing (the start of popout) still has a rotation. Reads the matrices of the last world update.
 */
function local(part, parent, root) {
  const matrix = new THREE.Matrix4().compose(part.position, part.quaternion, ONE);
  for (let at = part.parent; at && at !== (parent ?? root); at = at.parent) matrix.premultiply(at.matrix);
  const [t, r, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  matrix.decompose(t, r, s);
  return [t.toArray(), r.toArray(), s.multiply(part.scale).toArray()];
}

/**
 * A rigged creature's `found` rig parts as a tree, parents first: each part's own meshes baked in its own space (the
 * parts inside it left out), its parent's entry, its TRS relative to its parent part, and its outline. Meshes outside
 * every part go into the body: the "body" part if there is one at the top (and with it, they vanish when it is scaled
 * to nothing), else a "body" entry (with no source) at the root.
 */
function rigTree(root, found, outline) {
  const isPart = (node) => found.includes(node);
  const parentOf = (node) => {
    for (let at = node.parent; at && at !== root; at = at.parent) if (isPart(at)) return at;
    return null;
  };
  const entries = new Map();
  for (const source of found) {
    const parent = parentOf(source);
    const rim = FACE_PARTS.has(source.name) ? undefined : outline;
    const baked = bake(source, { outline: rim, skip: isPart });
    entries.set(source, { name: source.name, source, parent: parent && entries.get(parent), trs: local(source, parent, root), ...baked });
  }
  const tree = [...entries.values()];
  const loose = bake(root, { outline, skip: isPart });
  if (loose.body.length || loose.outline.length) {
    const body = tree.find((part) => part.name === "body" && !part.parent);
    if (body) {
      const [t, r, s] = body.trs;
      const placed = new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...r), new THREE.Vector3(...s));
      if (placed.determinant() !== 0) {
        const into = placed.invert();
        for (const entry of [...loose.body, ...loose.outline]) entry.geometry.applyMatrix4(into);
        body.body.push(...loose.body);
        body.outline.push(...loose.outline);
      }
    } else {
      tree.unshift({ name: "body", source: null, parent: null, trs: [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]], ...loose });
    }
  }
  return tree;
}

const FPS = 30;

/**
 * Writes `clips` as glTF animations: for every part of the rig tree `parts` a clip moves, its translation, rotation and
 * scale relative to its parent part (each that the clip changes from rest), on its glTF node in `nodes`, sampled at
 * 30 fps and interpolated linearly. Each animation's extras say whether it loops and when the feet may leave the ground
 * (`jumps`, in seconds). The creature is put back at rest afterwards.
 */
function animate(doc, buffer, root, clips, parts, nodes) {
  const { pose, apply, reset } = rig(root, clips);
  for (const [name, clip] of Object.entries(clips)) {
    const duration = span(clip) / clip.fps;
    const steps = Math.max(1, Math.round(duration * FPS));
    const times = Array.from({ length: steps + 1 }, (_, k) => k / FPS);
    const animated = parts.filter((part) => part.source && part.name in clip.tracks);
    const samples = new Map(animated.map((part) => [part, { translation: [], rotation: [], scale: [] }]));
    for (let k = 0; k <= steps; k++) {
      apply(pose(name, k / steps));
      root.updateWorldMatrix(true, true);
      for (const part of animated) {
        const [t, r, s] = local(part.source, part.parent?.source ?? null, root);
        const track = samples.get(part);
        const previous = track.rotation.at(-1);
        // Keep each quaternion on the same side as the last, so linear interpolation turns the short way.
        const flip = previous && new THREE.Quaternion(...previous).dot(new THREE.Quaternion(...r)) < 0;
        track.translation.push(t);
        track.rotation.push(flip ? r.map((value) => -value) : r);
        track.scale.push(s);
      }
    }
    const animation = doc.createAnimation(name).setExtras({ loop: clip.loop, jumps: clip.jumps.map(([from, to]) => [from * duration, to * duration]) });
    const input = doc.createAccessor().setBuffer(buffer).setType(Accessor.Type.SCALAR).setArray(new Float32Array(times));
    for (const [part, track] of samples) {
      const node = nodes.get(part);
      const rest = { translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale() };
      for (const [path, values] of Object.entries(track)) {
        const at = (value, sign = 1) => value.every((v, i) => Math.abs(v - sign * rest[path][i]) < 1e-6);
        if (values.every((value) => at(value) || (path === "rotation" && at(value, -1)))) continue;
        const output = doc
          .createAccessor()
          .setBuffer(buffer)
          .setType(path === "rotation" ? Accessor.Type.VEC4 : Accessor.Type.VEC3)
          .setArray(new Float32Array(values.flat()));
        const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation("LINEAR");
        animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler));
      }
    }
  }
  reset();
  root.updateWorldMatrix(true, true);
}
