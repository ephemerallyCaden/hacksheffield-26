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
   * A soft grass bank (#378), for park and open country: the land's grass sloping down a step from the rim over a short
   * run, in `grass` if the map has it, else `cliff`, one large toned shape (P3), not a fence.
   */
  rise: {
    height: true,
    ramps: [],
    build(kit, edge, radius, step, palette) {
      const bank = band(kit, edge, radius, [
        { inset: 0, y: 0 },
        { inset: -step * 0.4, wobble: radius * 0.02, y: -step * 0.5 },
        { inset: -step * 0.75, wobble: radius * 0.015, y: -step },
      ], palette.grass ? "grass" : "cliff");
      return new THREE.Group().add(kit.tone(bank));
    },
  },
  /** A town's terrace edge: a bank of town earth down from the rim to a low stone retaining wall at its foot. */
  wall: {
    height: true,
    ramps: [],
    build(kit, edge, radius, step, palette) {
      return retainingWall(kit, edge, radius, step, palette, 0);
    },
  },
  /** The terrace edge with a flight of four cobbled steps down its middle, where a street or path crosses it. */
  steps: {
    height: true,
    ramps: [],
    build(kit, edge, radius, step, palette) {
      const group = retainingWall(kit, edge, radius, step, palette, 0.034);
      const stone = palette.cobble ? "cobble" : "cliff";
      const [treads, run] = [4, step * 0.9 + radius * 0.045];
      for (let i = 0; i < treads; i++) {
        const tall = (step * (treads - i)) / treads;
        const block = kit.box(0.062, tall, run / treads, stone);
        block.position.copy(edge.middle).addScaledVector(edge.normal, ((i + 0.5) * run) / treads);
        block.position.y = -step + tall / 2;
        group.add(kit.tone(alongSide(block, edge.tangent)));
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

/**
 * A town's terrace edge along `edge`: a bank of the town's own earth sloping down from the rim over the lower ground,
 * and at its foot a low retaining wall of cut stone under a pale coping, broken `gap` either side of its middle (for
 * steps). In `town`, `rock` and `cobble` if the map has them, else `cliff`.
 */
function retainingWall(kit, edge, radius, step, palette, gap) {
  const { middle, normal, tangent } = edge;
  const group = new THREE.Group();
  const [earth, stone, coping] = ["town", "rock", "cobble"].map((ramp) => (palette[ramp] ? ramp : "cliff"));
  const [run, foot, depth] = [step * 0.9, step * 0.38, radius * 0.045];
  const bank = band(kit, edge, radius, [
    { inset: 0, y: 0 },
    { inset: -run * 0.55, y: -(step - foot) * 0.62 },
    { inset: -run, y: -(step - foot) },
  ], earth);
  bank.name = GROUND;
  group.add(kit.tone(bank));
  const count = 6;
  const length = (radius * 0.98) / count;
  for (let b = 0; b < count; b++) {
    const along = (b + 0.5) * length - radius * 0.49;
    if (Math.abs(along) < gap + length * 0.3) continue;
    const block = kit.box(length * 0.94, foot * 0.92, depth, stone);
    block.position.copy(middle).addScaledVector(normal, run + depth / 2).addScaledVector(tangent, along);
    block.position.y = -step + foot / 2;
    group.add(kit.tone(alongSide(block, tangent)));
  }
  for (const hand of gap ? [-1, 1] : [0]) {
    const span = gap ? radius * 0.49 - gap : radius * 0.98;
    const cap = kit.box(span, step * 0.08, depth * 1.3, coping);
    cap.position.copy(middle).addScaledVector(normal, run + depth / 2).addScaledVector(tangent, hand * (gap + span / 2));
    cap.position.y = -step + foot;
    group.add(kit.tone(alongSide(cap, tangent)));
  }
  return group;
}

/** The edge piece styles every map has, in atlas order. */
export const EDGE_STYLES = Object.keys(EDGES);
/** The styles a tile can drop to a lower hex with (its `meta.edge`). */
export const HEIGHT_EDGES = EDGE_STYLES.filter((style) => EDGES[style].height);
/** The style laid over water beside land. */
export const SHORE = "shore";
/** The bank variant `variant` of a land tile slopes down to water with, in its own ground: `bank-<tile id>-<variant>`. */
export const bankStyle = (tile, variant) => `bank-${tile}-${variant}`;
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

// A bank's rows, from the crest (0) to the waterline (1): how far down the slope each lies, how far it has dropped (a
// share of the step), and how far it may wobble (a share of the radius). The drop eases in and out, and no face is
// steeper than 45° (a run of 0.42 radius for one step, the wobble included), so the texture pass projects every face
// from above, as it does the flat ground, and never down its side.
const BANK_RUN = 0.42;
const BANK_ROWS = [
  { t: 0, drop: 0, wobble: 0.03 },
  { t: 0.25, drop: 0.2, wobble: 0.01 },
  { t: 0.5, drop: 0.5, wobble: 0 },
  { t: 0.75, drop: 0.8, wobble: 0 },
  { t: 1, drop: 1, wobble: 0 },
];
// A slope keeps its ground's base tone, so its pattern shows the same all the way down to the water: it never takes
// the light tone (a cosine is at most 1), and takes the shade only where it turns well away from the key light.
const BANK_TONE = { light: 1.01, shade: 0.6 };

/**
 * The bank for side number `k` of variant `variant` of a land tile beside water: that variant's ground (`ground`, its
 * ground mesh, whose colour, tone and texture it takes) sloping gently down a whole `step`, from a wobbly line well
 * inside the side to the side itself at the water's level. Along a neighbouring side it meets the bank of the land
 * next door. It is all ground, so it has no ink rim: the shoreline's foam inks the waterline. It takes about the outer
 * half of the apothem, so decor spotted with `tile.spots(n, { inset: 0.5 })` stands on the flat top, clear of it.
 *
 * The texture pass lays a pattern out from the bounding box of the parts that carry it (texture.mjs), so the slope
 * also carries an underside as big as the ground, facing down and so never drawn: its pattern then lines up with the
 * flat ground's and runs on down the slope without a seam.
 */
export function buildBank(tile, variant, ground, k, kitStyle, radius, step) {
  const kit = createKit(kitStyle, hashString(`${kitStyle.seed}:edge:${bankStyle(tile, variant)}:${k}`));
  const { hue, ...tone } = ground.userData.tone;
  const run = radius * BANK_RUN;
  const rows = BANK_ROWS.map(({ t, drop, wobble }) => ({ inset: run * (1 - t), wobble: radius * wobble, y: -step * drop }));
  const slope = band(kit, side(k, radius), radius, rows, hue);
  const { min, max } = new THREE.Box3().setFromBufferAttribute(ground.geometry.getAttribute("position"));
  const underside = [min.x, -step, min.z, max.x, -step, min.z, min.x, -step, max.z];
  const positions = [...slope.geometry.getAttribute("position").array, ...underside];
  slope.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  slope.name = GROUND;
  slope.userData.textures = ground.userData.textures;
  return new THREE.Group().add(kit.tone(slope, { ...tone, ...BANK_TONE }));
}
