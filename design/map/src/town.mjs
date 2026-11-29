// Town: a storybook village. Tall, narrow houses with cream walls and big overhanging hat roofs stand in clusters of
// three to six, with round bushes and orange shrubs between them; one variant has a church with a tower and spire.
// The houses are background props, so they are a few large shapes each, with small dark window and door slots. Every
// building faces south (+Z), towards the camera, and rises above the tile.
export const meta = { id: "town", name: "Town", variants: 4 };

/** A mesh from `triangles` (arrays of three [x, y, z] corners) of a convex solid, each wound to face outwards. */
function convex(THREE, kit, triangles, colour) {
  const centre = new THREE.Vector3();
  for (const triangle of triangles) for (const corner of triangle) centre.add(new THREE.Vector3(...corner));
  centre.divideScalar(triangles.length * 3);
  const positions = [];
  for (const triangle of triangles) {
    const [a, b, c] = triangle.map((corner) => new THREE.Vector3(...corner));
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const out = a.clone().add(b).add(c).divideScalar(3).sub(centre);
    positions.push(...(normal.dot(out) < 0 ? [a, c, b] : [a, b, c]).flatMap((v) => v.toArray()));
  }
  return kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour);
}

/**
 * A convex solid stacked from `rings`, bottom to top: each an octagon (a rectangle with its corners cut by `chamfer`
 * of its shorter half) of half-sizes `x` and `z` at height `y`, with both ends capped. A ring of size 0 is a point.
 */
function stack(THREE, kit, rings, colour, chamfer = 0.35) {
  const loops = rings.map(({ y, x, z }) => {
    const c = chamfer * Math.min(x, z);
    const corners = [[x, z - c], [x - c, z], [c - x, z], [-x, z - c], [-x, c - z], [c - x, -z], [x - c, -z], [x, c - z]];
    return corners.map(([px, pz]) => [px, y, pz]);
  });
  const triangles = [];
  for (let r = 0; r + 1 < loops.length; r++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      triangles.push([loops[r][i], loops[r][j], loops[r + 1][j]], [loops[r][i], loops[r + 1][j], loops[r + 1][i]]);
    }
  }
  for (const loop of [loops[0], loops.at(-1)]) for (let i = 1; i + 1 < 8; i++) triangles.push([loop[0], loop[i], loop[i + 1]]);
  return convex(THREE, kit, triangles, colour);
}

const place = (object, x, y, z) => {
  object.position.set(x, y, z);
  return object;
};

/**
 * A hat roof over walls `width` × `depth` and `height` tall: a thick brim overhanging the walls by `overhang` all
 * round, rising in a rounded, flared cap `rise` above the eaves.
 */
function hat(THREE, kit, { width, depth, height, roofing, overhang = 0.019, rise = 0.032 }) {
  const [x, z] = [width / 2 + overhang, depth / 2 + overhang];
  const roof = stack(THREE, kit, [
    { y: height - 0.006, x, z },
    { y: height + 0.003, x, z },
    { y: height + rise * 0.55, x: x * 0.64, z: z * 0.64 },
    { y: height + rise, x: x * 0.24, z: z * 0.24 },
  ], roofing);
  roof.name = "roof";
  return roof;
}

/** A small dark slot (a window or a door) `w` × `h`, centred at `y` on the wall at `wall` along `axis`, almost flush. */
function slot(THREE, kit, { w, h, y, along, wall, axis = "z" }) {
  const pane = axis === "z" ? kit.box(w, h, 0.002, "window") : kit.box(0.002, h, w, "window");
  pane.name = "window";
  return axis === "z" ? place(pane, along, y, wall) : place(pane, wall, y, along);
}

const STOREY = 0.04;

/**
 * A tall, narrow house of `storeys` (2 or 3): cream walls, a big hat roof in `roofing`, a door slot and small window
 * slots on the front, one window a storey up the shaded west side, and maybe a chimney. `hand` (±1) mirrors the door.
 */
function house(THREE, kit, { width = 0.054, depth = 0.05, storeys = 2, roofing = "town-roof", chimney = false, hand = 1 }) {
  const group = new THREE.Group();
  const height = 0.012 + storeys * STOREY;
  group.add(place(kit.box(width, height, depth, "render"), 0, height / 2, 0));
  group.add(hat(THREE, kit, { width, depth, height, roofing }));
  const front = depth / 2 + 0.0005;
  group.add(slot(THREE, kit, { w: 0.012, h: 0.021, y: 0.0105, along: hand * width * 0.2, wall: front }));
  if (width >= 0.05) group.add(slot(THREE, kit, { w: 0.008, h: 0.012, y: 0.02, along: -hand * width * 0.24, wall: front }));
  for (let storey = 1; storey < storeys; storey++) {
    const y = 0.012 + storey * STOREY + 0.004;
    for (const along of width >= 0.05 ? [-0.24, 0.24] : [0]) group.add(slot(THREE, kit, { w: 0.008, h: 0.012, y, along: along * width, wall: front }));
    group.add(slot(THREE, kit, { w: 0.008, h: 0.012, y, along: 0, wall: -width / 2 - 0.0005, axis: "x" }));
  }
  if (chimney) {
    const flue = kit.box(0.014, 0.034, 0.014, "terracotta");
    group.add(place(flue, -hand * width * 0.3, height + 0.026, -depth * 0.15));
  }
  return group;
}

/** A small round bush in `colour` (`woodland-canopy` green or `shrub` orange), sitting on the ground. */
function bush(THREE, kit, colour, size) {
  const ball = kit.sphere(size, colour);
  ball.scale.y = 0.8;
  return place(ball, 0, size * 0.7, 0);
}

/**
 * The landmark church: a cream nave under a terracotta hat roof with tall window slots, and a chunky west tower with
 * a terracotta band, belfry slots, a cornice and a tall, flared terracotta spire.
 */
function church(THREE, kit) {
  const group = new THREE.Group();
  const nave = { width: 0.1, depth: 0.06, height: 0.08 };
  const hall = new THREE.Group().add(place(kit.box(nave.width, nave.height, nave.depth, "render"), 0, nave.height / 2, 0));
  hall.add(hat(THREE, kit, { ...nave, roofing: "terracotta", overhang: 0.012, rise: 0.034 }));
  for (const x of [-0.022, 0.022]) hall.add(slot(THREE, kit, { w: 0.009, h: 0.026, y: 0.034, along: x, wall: nave.depth / 2 + 0.0005 }));
  group.add(place(hall, 0.035, 0, -0.012));

  const [side, tall, tx, tz] = [0.05, 0.16, -0.05, 0.004];
  const tower = new THREE.Group();
  tower.add(place(kit.box(side, tall, side, "render"), tx, tall / 2, tz));
  tower.add(place(kit.box(side + 0.012, 0.01, side + 0.012, "terracotta"), tx, tall + 0.005, tz));
  tower.add(place(kit.box(side + 0.006, 0.007, side + 0.006, "terracotta"), tx, 0.098, tz));
  const spire = stack(THREE, kit, [
    { y: tall + 0.01, x: side / 2 + 0.008, z: side / 2 + 0.008 },
    { y: tall + 0.04, x: side * 0.27, z: side * 0.27 },
    { y: tall + 0.12, x: 0, z: 0 },
  ], "terracotta");
  spire.name = "roof";
  tower.add(place(spire, tx, 0, tz));
  const face = tz + side / 2 + 0.0005;
  tower.add(slot(THREE, kit, { w: 0.014, h: 0.026, y: 0.013, along: tx, wall: face }));
  tower.add(slot(THREE, kit, { w: 0.008, h: 0.014, y: 0.07, along: tx, wall: face }));
  for (const along of [-0.009, 0.009]) tower.add(slot(THREE, kit, { w: 0.007, h: 0.022, y: tall - 0.024, along: tx + along, wall: face }));
  tower.add(slot(THREE, kit, { w: 0.007, h: 0.022, y: tall - 0.024, along: tz, wall: tx - side / 2 - 0.0005, axis: "x" }));
  group.add(tower);
  return group;
}

const GREEN = "woodland-canopy";
const ORANGE = "shrub";

// Walls: the front, towards the key light, takes the light tone, the east side the base and the west side the pale
// blue shade. Roofs: the slopes facing the light take the light tone, the far and west ones the shade.
const WALL_TONE = { light: 0.45, shade: 0 };
const ROOF_TONE = { light: 0.9, shade: 0.5 };
// Window and door slots stay one flat colour (a cosine is never above 1 or below -1).
const SLOT_TONE = { light: 1.01, shade: -1.01 };

/**
 * Per variant: what stands where, at [x, z]. Houses ({ at, turn, ...house options }), bushes ({ bush: colour, size,
 * at }), the church ({ make, at, turn }), and a path ({ path: { at, along, length } }). A building turns by `turn`
 * radians, or by a seeded 0.35-0.55 if not given, so its pale blue west side shows. Every centre stays within half the
 * apothem of the middle, clear of any bank.
 */
const LAYOUTS = [
  // A cottage cluster.
  [
    { at: [-0.062, -0.07], storeys: 3, width: 0.052, chimney: true },
    { at: [0.04, -0.085], storeys: 2, width: 0.06, hand: -1 },
    { at: [-0.018, 0.03], storeys: 2, width: 0.056, roofing: "terracotta" },
    { at: [0.088, 0.012], storeys: 2, width: 0.046, hand: -1, chimney: true },
    { bush: GREEN, size: 0.022, at: [0.045, 0.075] },
    { bush: ORANGE, size: 0.018, at: [-0.098, 0.03] },
    { bush: ORANGE, size: 0.016, at: [0.11, -0.045] },
    { bush: GREEN, size: 0.018, at: [-0.118, -0.03] },
    { bush: ORANGE, size: 0.014, at: [0.028, -0.018] },
  ],
  // A hill cluster: packed tight, the tallest at the back, stepping down to the smallest in front.
  [
    { at: [-0.075, -0.1], storeys: 3, width: 0.05, chimney: true },
    { at: [0.012, -0.112], storeys: 3, width: 0.054, roofing: "terracotta", hand: -1 },
    { at: [0.088, -0.085], storeys: 3, width: 0.048 },
    { at: [-0.04, -0.012], storeys: 2, width: 0.056, hand: -1 },
    { at: [0.058, -0.008], storeys: 2, width: 0.05, chimney: true },
    { at: [0.004, 0.068], storeys: 2, width: 0.046, roofing: "terracotta" },
    { bush: ORANGE, size: 0.017, at: [-0.105, 0.03] },
    { bush: GREEN, size: 0.02, at: [0.1, 0.05] },
    { bush: ORANGE, size: 0.015, at: [0.01, -0.035] },
    { bush: GREEN, size: 0.016, at: [-0.068, 0.07] },
  ],
  // A row along a path from the west to the south-east.
  [
    { path: { at: [-0.025, 0.05], along: [1, 0.452], length: 0.24 } },
    { at: [-0.105, -0.05], storeys: 3, width: 0.05 },
    { at: [-0.035, -0.02], storeys: 2, width: 0.054, chimney: true, hand: -1 },
    { at: [0.035, 0.012], storeys: 3, width: 0.05, roofing: "terracotta" },
    { at: [0.105, 0.045], storeys: 2, width: 0.048, hand: -1 },
    { bush: ORANGE, size: 0.017, at: [0.02, 0.118] },
    { bush: GREEN, size: 0.02, at: [-0.085, 0.075] },
    { bush: ORANGE, size: 0.017, at: [-0.07, -0.105] },
    { bush: GREEN, size: 0.018, at: [0.075, -0.06] },
  ],
  // The landmark: the church, with two houses to the east and bushes in front.
  [
    { make: church, at: [-0.03, -0.035], turn: 0.3 },
    { at: [0.088, -0.075], storeys: 3, width: 0.048, chimney: true },
    { at: [0.1, 0.035], storeys: 2, width: 0.048, hand: -1, roofing: "terracotta" },
    { bush: GREEN, size: 0.02, at: [-0.1, 0.05] },
    { bush: ORANGE, size: 0.016, at: [-0.058, 0.078] },
    { bush: GREEN, size: 0.018, at: [0.03, 0.07] },
    { bush: ORANGE, size: 0.017, at: [-0.112, -0.03] },
  ],
];

/**
 * A path `length` long through `at`, running `along` [x, z]: a broad strip of path earth just above the bumps of the
 * ground, laid on the ground layer, so it takes no ink.
 */
function path(THREE, kit, { at: [x, z], along: [ax, az], length }) {
  const strip = kit.mesh(new THREE.PlaneGeometry(0.07, length).rotateX(-Math.PI / 2), "path-light");
  strip.rotation.y = Math.atan2(ax, az);
  const ground = new THREE.Group().add(strip);
  ground.name = "ground";
  return place(ground, x, 0.0055, z);
}

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("town", { relief: 0.004 });
  kit.texture(ground, "patches", { colour: "grass", size: 0.08, density: 0.35 });
  root.add(ground);
  for (const { make, bush: colour, size, path: laid, at = [0, 0], turn, ...options } of LAYOUTS[tile.variant]) {
    if (laid) {
      root.add(path(THREE, kit, laid));
      continue;
    }
    const piece = colour ? bush(THREE, kit, colour, size) : make ? make(THREE, kit) : house(THREE, kit, options);
    const holder = place(new THREE.Group().add(piece), at[0], 0, at[1]);
    if (!colour) holder.rotation.y = turn ?? 0.35 + kit.random() * 0.2;
    kit.tone(holder, colour ? undefined : WALL_TONE);
    holder.traverse((node) => node.name === "roof" && kit.tone(node, ROOF_TONE));
    holder.traverse((node) => node.name === "window" && kit.tone(node, SLOT_TONE));
    root.add(holder);
  }
  return root;
}
