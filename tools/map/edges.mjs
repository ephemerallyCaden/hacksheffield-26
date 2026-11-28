// Edge pieces (#99): what the app lays over a tile along one of its six sides, in the tile's own frame.
import * as THREE from "three";
import { createKit } from "../creatures/kit.mjs";
import { hashString } from "../creatures/seed.mjs";
import { GROUND, side } from "./hex.mjs";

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
  /**
   * A shoreline on a water hex's side where it meets land: a ring of shallow water with a wobbly inner edge in
   * `water-shallow` if the map has it, else `water-foam`, with a big patch or two of lapping foam on it (both ground,
   * so no ink rim), and an inked foam line along the waterline.
   */
  shore: {
    height: false,
    ramps: ["water-foam"],
    build(kit, edge, radius, step, palette) {
      const group = new THREE.Group();
      const shallows = band(kit, edge, radius, [
        { inset: radius * 0.34, wobble: radius * 0.1, y: 0.001 },
        { inset: 0, y: 0.001 },
      ], palette["water-shallow"] ? "water-shallow" : "water-foam");
      shallows.name = GROUND;
      group.add(kit.tone(shallows));
      const foam = band(kit, edge, radius, [
        { inset: radius * 0.075, wobble: radius * 0.045, y: 0.003 },
        { inset: -0.004, y: 0.003 },
      ], "water-foam");
      group.add(kit.tone(foam));
      const along = kit.random() < 0.5 ? [-0.22, 0.24] : [0.02];
      for (const u of along) {
        const patch = kit.cylinder(1, 1, 0.002, "water-foam", { segments: 7 });
        patch.name = GROUND;
        patch.scale.set(radius * (0.09 + kit.random() * 0.03), 1, radius * (0.06 + kit.random() * 0.02));
        patch.rotation.y = Math.atan2(-edge.tangent.z, edge.tangent.x);
        patch.position.copy(edge.middle).addScaledVector(edge.tangent, (u + (kit.random() * 2 - 1) * 0.05) * radius);
        patch.position.addScaledVector(edge.normal, -radius * (0.2 + kit.random() * 0.06)).setY(0.002);
        group.add(kit.tone(patch));
      }
      return group;
    },
  },
};

/** The edge piece styles every map has, in atlas order. */
export const EDGE_STYLES = Object.keys(EDGES);
/** The styles a tile can drop to a lower hex with (its `meta.edge`). */
export const HEIGHT_EDGES = EDGE_STYLES.filter((style) => EDGES[style].height);
/** The style laid over water beside land. */
export const SHORE = "shore";
/** The bank a land tile slopes down to water with, in its own ground: `bank-<tile id>`. */
export const bankStyle = (tile) => `bank-${tile}`;
/** Names a tile can't take, because edge pieces use them. */
export const RESERVED = [...EDGE_STYLES, "bank"];
/** The map ramps the edge pieces need. */
export const EDGE_RAMPS = [...new Set(EDGE_STYLES.flatMap((style) => EDGES[style].ramps))];

/**
 * A strip along `edge`, the side of a hex of circumradius `radius`, in `COLUMNS` columns. Each of `rows` (inwards to
 * outwards) lies `inset` metres in from the side, plus up to `wobble` either way, at height `y`. A row runs from one
 * neighbouring side to the other, so strips on two sides that meet in a corner share the line along the side between
 * them, and the end columns never wobble, so the strips beside them line up exactly. The strip faces up.
 */
function band(kit, { middle, normal, tangent }, radius, rows, colour) {
  const reach = Math.tan(Math.PI / 6);
  const grid = rows.map(({ inset, wobble = 0, y }) =>
    Array.from({ length: COLUMNS + 1 }, (_, i) => {
      const end = i === 0 || i === COLUMNS;
      const d = inset + (end ? 0 : (kit.random() * 2 - 1) * wobble);
      const along = (i / COLUMNS - 0.5) * (radius + 2 * inset * reach);
      return middle.clone().addScaledVector(tangent, along).addScaledVector(normal, -d).setY(y);
    }),
  );
  const positions = [];
  for (let j = 0; j + 1 < grid.length; j++) {
    for (let i = 0; i < COLUMNS; i++) {
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      positions.push(...[a, b, c, a, c, d].flatMap((v) => v.toArray()));
    }
  }
  return kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour);
}
const COLUMNS = 6;

/** The `style` edge piece for side number `k`, built with a kit seeded from the map seed, the style and the side. */
export function buildEdge(style, k, kitStyle, radius, step) {
  const kit = createKit(kitStyle, hashString(`${kitStyle.seed}:edge:${style}:${k}`));
  return EDGES[style].build(kit, side(k, radius), radius, step, kitStyle.palette);
}

/**
 * The bank for side number `k` of a land tile beside water: the tile's own ground (`ground`, its ground mesh, whose
 * colour, tone and texture it takes) sloping gently down a whole `step`, from a wobbly line well inside the side to
 * the side itself at the water's level. Along a neighbouring side it meets the bank of the land next door. It is all ground, so it has no ink rim: the shoreline's foam inks the
 * waterline.
 */
export function buildBank(tile, ground, k, kitStyle, radius, step) {
  const kit = createKit(kitStyle, hashString(`${kitStyle.seed}:edge:${bankStyle(tile)}:${k}`));
  const { hue, ...tone } = ground.userData.tone;
  const run = radius * 0.42;
  const profile = [0, 0.22, 0.55, 0.85, 1];
  const rows = profile.map((t, j) => ({
    inset: run * (1 - t),
    wobble: j === profile.length - 1 ? 0 : radius * (j ? 0.03 : 0.07),
    y: -step * THREE.MathUtils.smoothstep(t, 0, 1),
  }));
  const slope = band(kit, side(k, radius), radius, rows, hue);
  slope.name = GROUND;
  slope.userData.textures = ground.userData.textures;
  return new THREE.Group().add(kit.tone(slope, tone));
}
