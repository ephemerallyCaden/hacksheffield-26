import { Accessor, Document, NodeIO } from "@gltf-transform/core";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { bake } from "./bake.mjs";

/**
 * The creature as GLB bytes, for ViroReact: glTF 2.0, PBR metallic-roughness, colour only through each material's
 * baseColorFactor, plus the core emissiveFactor for glowing parts (no textures, no vertex colours, no extensions).
 * One root node named `id` with a "body" child and, when the creature has one, a "face" child; each holds one mesh
 * with a primitive per material. The root node's extras carry `meta` (name, object, family, notes), so everything
 * downstream reads the GLB alone.
 */
export async function toGlb(root, meta) {
  const { body, face } = bake(root);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const materials = new Map();

  function material(source) {
    if (!materials.has(source)) {
      const color = source.color ?? new THREE.Color(1, 1, 1);
      materials.set(
        source,
        doc
          .createMaterial(source.name || `material-${materials.size}`)
          .setBaseColorFactor([color.r, color.g, color.b, 1])
          .setEmissiveFactor(source.emissive?.toArray() ?? [0, 0, 0])
          .setMetallicFactor(source.metalness ?? 0)
          .setRoughnessFactor(source.roughness ?? 1)
          .setDoubleSided(source.side === THREE.DoubleSide),
      );
    }
    return materials.get(source);
  }

  function node(name, parts) {
    const mesh = doc.createMesh(name);
    for (const part of parts) {
      const shared = mergeVertices(part.geometry, 1e-6);
      const accessor = (attribute, type) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(attribute.array);
      mesh.addPrimitive(
        doc
          .createPrimitive()
          .setAttribute("POSITION", accessor(shared.getAttribute("position"), Accessor.Type.VEC3))
          .setAttribute("NORMAL", accessor(shared.getAttribute("normal"), Accessor.Type.VEC3))
          .setIndices(accessor(shared.getIndex(), Accessor.Type.SCALAR))
          .setMaterial(material(part.material)),
      );
    }
    return doc.createNode(name).setMesh(mesh);
  }

  const { id, ...extras } = meta;
  const top = doc.createNode(id).setExtras(extras);
  if (body.length) top.addChild(node("body", body));
  if (face.length) top.addChild(node("face", face));
  doc.getRoot().setDefaultScene(doc.createScene(id).addChild(top));
  return new NodeIO().writeBinary(doc);
}
