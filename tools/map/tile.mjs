// The helpers a tile module builds with, and loading and building tile modules (#99).
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import { z } from "zod";
import { createKit } from "../creatures/kit.mjs";
import { hashString, seededRandom, withSeededRandom } from "../creatures/seed.mjs";
import { HEIGHT_EDGES, RESERVED } from "./edges.mjs";
import { GROUND, corners, insideHex } from "./hex.mjs";

// Ground tones: up-facing facets take the base tone, facets tipped towards the key light the light one, facets
// tipped away the shade, so a little relief paints the fill in three tones.
const GROUND_TONE = { light: 0.84, shade: 0.74 };
const RINGS = 3;

/**
 * The helpers handed to a tile module as `tile`:
 * - `radius`: the hex's circumradius in metres.
 * - `variant`: this build's variant number.
 * - `plan`: for a piece made for one hex (renderAtlas's `plans`), that hex's layout, else undefined.
 * - `ground(colour, { relief })`: a flat-top hex ground in a map ramp colour, top at y = 0. It is subdivided, bumped
 *   by up to `relief` metres (default 0.012, edges kept flat so neighbours meet) and toned, so the fill paints in
 *   light, base and shade. Texture it with `kit.texture`.
 * - `spots(count, { inset })`: up to `count` seeded [x, z] spots inside the hex, kept `inset` (a share of the apothem,
 *   default 0.3) off its edges and apart, for decor. Props aren't clipped to the hex: a lower inset lets tree canopies
 *   and roofs overhang the neighbours, as on the reference map.
 */
function tileHelpers(kit, radius, variant, plan) {
  function ground(colour, { relief = 0.012 } = {}) {
    const hex = corners(radius);
    const at = (i, a, b) => {
      const [c0, c1] = [hex[i], hex[(i + 1) % 6]];
      return [(c0.x * a + c1.x * b) / RINGS, 0, (c0.z * a + c1.z * b) / RINGS];
    };
    const positions = [];
    for (let i = 0; i < 6; i++) {
      for (let a = 0; a < RINGS; a++) {
        for (let b = 0; a + b < RINGS; b++) {
          positions.push(...at(i, a, b), ...at(i, a, b + 1), ...at(i, a + 1, b));
          if (a + b + 1 < RINGS) positions.push(...at(i, a + 1, b), ...at(i, a, b + 1), ...at(i, a + 1, b + 1));
        }
      }
    }
    const mesh = kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour);
    if (relief > 0) {
      kit.deform(mesh, (vertex) => {
        if (insideHex(vertex.x, vertex.z, radius, 0.05)) vertex.y += (kit.random() * 2 - 1) * relief;
      });
    }
    mesh.name = GROUND;
    return kit.tone(mesh, GROUND_TONE);
  }
  function spots(count, { inset = 0.3 } = {}) {
    const found = [];
    for (let tries = 0; found.length < count && tries < count * 20; tries++) {
      const [x, z] = [(kit.random() * 2 - 1) * radius, (kit.random() * 2 - 1) * radius];
      if (!insideHex(x, z, radius, inset)) continue;
      if (found.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < radius * 0.3)) continue;
      found.push([x, z]);
    }
    return found;
  }
  return { radius, variant, plan, ground, spots };
}

const Meta = z.object({
  id: z
    .string()
    .regex(/^[a-z][a-z0-9-]*$/, "tile ids are lower-case words joined by hyphens")
    .refine((id) => !RESERVED.includes(id), `a tile can't be called ${RESERVED.join(", ")}: those are edge pieces`),
  name: z.string().min(1),
  variants: z.number().int().min(1).max(16).default(1),
  edge: z.enum(HEIGHT_EDGES).default(HEIGHT_EDGES[0]),
  // The variant that shows a landmark (contracts/terrain.ts → LandmarkType), by type: a map shows it only in the
  // hexes it names, and picks the other hexes' variants from the rest.
  landmarks: z.record(z.string(), z.number().int().min(0)).optional(),
  // Each variant's kind ("dense", "sparse", …), which a map picks per hex from its ground cover (mobile/src/map/layout.ts).
  kinds: z.array(z.string().min(1)).optional(),
})
  .refine((meta) => Object.values(meta.landmarks ?? {}).every((variant) => variant < meta.variants), {
    message: "a landmark's variant must be one of the tile's variants",
    path: ["landmarks"],
  })
  .refine((meta) => !meta.kinds || meta.kinds.length === meta.variants, { message: "kinds needs one kind per variant", path: ["kinds"] });

/**
 * Every tile module in `dir`, sorted: { meta, build }. Each is imported with `Math.random` seeded from `seed` and its
 * file name, so even top-level code in a module is deterministic.
 */
export async function loadTiles(dir, seed) {
  const files = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".mjs")).sort() : [];
  if (!files.length) throw new Error(`no tile modules in ${dir}`);
  const tiles = [];
  for (const file of files) {
    const random = seededRandom(hashString(`${seed}:${file}`));
    const source = await withSeededRandom(random, () => import(pathToFileURL(path.join(dir, file)).href));
    const meta = Meta.safeParse(source.meta);
    if (!meta.success) throw new Error(`${file}: export const meta is invalid: ${z.prettifyError(meta.error)}`);
    if (`${meta.data.id}.mjs` !== file) throw new Error(`${file}: meta.id is "${meta.data.id}", want the file name`);
    if (typeof source.default !== "function") throw new Error(`${file}: needs export default function build({ THREE, kit, tile })`);
    tiles.push({ meta: meta.data, build: source.default });
  }
  return tiles;
}

/**
 * Builds variant `variant` of `tile` (from `plan`, for a hex's own piece) with a kit seeded from the map's seed, the
 * tile id and the variant, so a hex
 * always looks the same. `Math.random` is that kit's generator while it builds.
 */
export async function buildTile(tile, variant, kitStyle, radius, plan) {
  const kit = createKit(kitStyle, hashString(`${kitStyle.seed}:${tile.meta.id}:${variant}`));
  const object = await withSeededRandom(kit.random, () => tile.build({ THREE, kit, tile: tileHelpers(kit, radius, variant, plan) }));
  if (!object?.isObject3D) throw new Error(`${tile.meta.id}: build() must return a THREE.Group`);
  return object;
}
