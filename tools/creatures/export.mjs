import { Accessor, Document, NodeIO, TextureInfo } from "@gltf-transform/core";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { bake } from "./bake.mjs";
import { paintTextures } from "./texture.mjs";

/**
 * The creature as GLB bytes, for ViroReact: glTF 2.0, PBR metallic-roughness, colour only through each material's
 * baseColorFactor, plus the core emissiveFactor for glowing parts, or, for parts kit.texture painted, a white
 * baseColorFactor and one embedded PNG baseColorTexture over TEXCOORD_0, its layers (pattern, colour, size) in the
 * material's extras
 * (no vertex colours, no extensions). An "outline" node holds `kit.outline`'s meshes and, with `outline`
 * ({ thickness, material }), an inverted-hull ink rim round the body.
 * One root node named `id` with a "body" child and, when the creature has one, a "face" child; each holds one mesh
 * with a primitive per material. The root node's extras carry `meta` (name, object, family, notes), so everything
 * downstream reads the GLB alone.
 */
export async function toGlb(root, meta, { outline } = {}) {
  const { body, face, outline: rim } = bake(root, { outline });
  const images = paintTextures([...body, ...face]);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const materials = new Map();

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
  doc.getRoot().setDefaultScene(doc.createScene(id).addChild(top));
  return new NodeIO().writeBinary(doc);
}
