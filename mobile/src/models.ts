/**
 * Every published creature model in `assets/models/`, by catalogue `model` id. Metro bundles a `.glb` only
 * through a static `require` of its path, so each file has its own line here.
 */
const MODELS = new Map<string, number>([
  ["cat", require("../assets/models/cat.glb")],
  ["cathedral-angel", require("../assets/models/cathedral-angel.glb")],
  ["cathedral-golem", require("../assets/models/cathedral-golem.glb")],
  ["christmas-lights", require("../assets/models/christmas-lights.glb")],
  ["flower-bluebell", require("../assets/models/flower-bluebell.glb")],
  ["flower-daffodil", require("../assets/models/flower-daffodil.glb")],
  ["flower-dandelion", require("../assets/models/flower-dandelion.glb")],
  ["flower-foxglove", require("../assets/models/flower-foxglove.glb")],
  ["flower-plant", require("../assets/models/flower-plant.glb")],
  ["flower-poppy", require("../assets/models/flower-poppy.glb")],
  ["grindylow", require("../assets/models/grindylow.glb")],
  ["oddity", require("../assets/models/oddity.glb")],
  ["potted-plant", require("../assets/models/potted-plant.glb")],
  ["rubber-duck", require("../assets/models/rubber-duck.glb")],
  ["street-furniture", require("../assets/models/street-furniture.glb")],
  ["street-piano", require("../assets/models/street-piano.glb")],
  ["traffic-cone", require("../assets/models/traffic-cone.glb")],
]);

/**
 * The bundled GLB for a catalogue `model` id, as `<Viro3DObject type="GLB" source={…} />` takes it, or
 * undefined when it has none (`family-fallback`, or an unknown id), so the caller draws its stand-in shape.
 */
export function modelSource(id: string): number | undefined {
  return MODELS.get(id);
}

/**
 * The bundled GLBs with no clips: unrigged creatures (design/creatures/README.md → Animation). Every other one carries
 * the clip library, `idle` and `happy` among them; models.test.ts checks this list against the files.
 */
const UNRIGGED = new Set<string>();

const WITH_CLIPS = new Set([...MODELS].filter(([id]) => !UNRIGGED.has(id)).map(([, source]) => source));

/** Whether a bundled GLB (`modelSource`'s value) has the `happy` clip AR plays at random, and the `idle` it returns to (#496). */
export function hasHappy(source: number): boolean {
  return WITH_CLIPS.has(source);
}
