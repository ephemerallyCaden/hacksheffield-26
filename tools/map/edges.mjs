// Edge pieces (#99): what the app lays over a tile along one of its six sides, in the tile's own frame.
import * as THREE from "three";
import { createKit } from "../creatures/kit.mjs";
import { hashString } from "../creatures/seed.mjs";
import { side } from "./hex.mjs";

/** Turns an object lying along +X to lie along `tangent` (in the XZ plane). */
const alongSide = (object, tangent) => {
  object.rotation.y = Math.atan2(-tangent.z, tangent.x);
  return object;
};

/**
 * The edge pieces. `height` ones go on a raised hex where it drops to a lower neighbour (a tile's `meta.edge` picks
 * which); the others go on a water hex beside land. `ramps` lists the map ramps a piece needs.
 */
const EDGES = {
  /** A cliff face: three stone blocks hanging from the rim, `step` deep, just outside the side. */
  cliff: {
    height: true,
    ramps: ["cliff"],
    build(kit, { middle, normal, tangent }, radius, step) {
      const group = new THREE.Group();
      const depth = radius * 0.09;
      for (let b = 0; b < 3; b++) {
        const block = kit.box((radius / 3) * 0.96, step * (0.92 + 0.16 * kit.random()), depth, "cliff");
        block.position.copy(middle).addScaledVector(normal, depth / 2).addScaledVector(tangent, (b - 1) * (radius / 3));
        block.position.y = -step / 2;
        group.add(kit.tone(alongSide(block, tangent)));
      }
      return group;
    },
  },
  /** A log edge: two logs stacked along the rim, just outside the side, in `log` if the map has it, else `cliff`. */
  log: {
    height: true,
    ramps: [],
    build(kit, { middle, normal, tangent }, radius, step, palette) {
      const group = new THREE.Group();
      const thickness = Math.min(step / 4, radius * 0.06);
      for (let row = 0; row < 2; row++) {
        const log = kit.cylinder(thickness, thickness, radius * 0.98, palette.log ? "log" : "cliff", { segments: 6 });
        log.rotation.z = Math.PI / 2;
        const holder = alongSide(new THREE.Group(), tangent).add(log);
        holder.position.copy(middle).addScaledVector(normal, thickness);
        holder.position.y = -thickness * (1 + 2 * row);
        group.add(kit.tone(holder));
      }
      return group;
    },
  },
  /** A shoreline: a pale foam strip just inside a water hex's side, with a few foam blobs. */
  shore: {
    height: false,
    ramps: ["water-foam"],
    build(kit, { middle, normal, tangent }, radius) {
      const group = new THREE.Group();
      const strip = kit.box(radius * 0.95, radius * 0.02, radius * 0.1, "water-foam");
      strip.position.copy(middle).addScaledVector(normal, -radius * 0.05);
      strip.position.y = radius * 0.01;
      group.add(kit.tone(alongSide(strip, tangent)));
      for (let f = 0; f < 3; f++) {
        const foam = kit.sphere(radius * (0.04 + 0.02 * kit.random()), "water-foam", { detail: 0 });
        foam.scale.y = 0.4;
        foam.position.copy(middle).addScaledVector(normal, -radius * 0.12).addScaledVector(tangent, (f - 1) * radius * 0.3);
        foam.position.y = radius * 0.015;
        group.add(kit.tone(foam));
      }
      return group;
    },
  },
};

/** The edge piece styles, in atlas order. */
export const EDGE_STYLES = Object.keys(EDGES);
/** The styles a tile can drop to a lower hex with (its `meta.edge`). */
export const HEIGHT_EDGES = EDGE_STYLES.filter((style) => EDGES[style].height);
/** The style laid over water beside land. */
export const SHORE = EDGE_STYLES.find((style) => !EDGES[style].height);
/** The map ramps the edge pieces need. */
export const EDGE_RAMPS = [...new Set(EDGE_STYLES.flatMap((style) => EDGES[style].ramps))];

/** The `style` edge piece for side number `k`, built with a kit seeded from the map seed, the style and the side. */
export function buildEdge(style, k, kitStyle, radius, step) {
  const kit = createKit(kitStyle, hashString(`${kitStyle.seed}:edge:${style}:${k}`));
  return EDGES[style].build(kit, side(k, radius), radius, step, kitStyle.palette);
}
