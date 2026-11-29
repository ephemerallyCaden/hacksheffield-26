// Town: a dense storybook village. Six to eleven tall, narrow houses with cream walls and big overhanging hat roofs are
// packed together at varied heights and depths, some up on terraces, their roofs overlapping, with bushes and orange
// shrubs in the narrow gaps and a path winding through; one variant has a church with a tower and spire. Sparser
// variants set a few cottages among gardens and round trees, round a leafy square, or along a straight high street,
// so a board can follow how built-up each hex really is. The houses
// are cosy background props: one builder, seeded in size, height and roof, a few large shapes each with small dark
// window and door slots. Every building faces south (+Z), towards the camera, and rises above the tile.
export const meta = {
  id: "town",
  name: "Town",
  variants: 8,
  landmarks: { church: 3 },
  // What each variant is, for a map to pick by a hex's ground cover (design/map/README.md → A tile module).
  kinds: ["dense", "mid", "mid", "church", "sparse", "square", "street", "sparse"],
};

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


/**
 * A pitched roof over walls `width` × `depth` and `height` tall: two slopes up to a ridge along the width, `rise` above
 * the eaves, overhanging the walls by `overhang`, with gable ends.
 */
function gable(THREE, kit, { width, depth, height, roofing, overhang = 0.016, rise = 0.03 }) {
  const [x, z, top] = [width / 2 + overhang * 0.6, depth / 2 + overhang, height + rise * 1.15];
  const eave = height - 0.004;
  const corners = { a: [-x, eave, z], b: [x, eave, z], c: [x, eave, -z], d: [-x, eave, -z], e: [-x, top, 0], f: [x, top, 0] };
  const { a, b, c, d, e, f } = corners;
  const roof = convex(THREE, kit, [[a, b, f], [a, f, e], [d, e, f], [d, f, c], [a, e, d], [b, c, f], [a, d, c], [a, c, b]], roofing);
  roof.name = "roof";
  return roof;
}

/** A hipped roof: four slopes rising from eaves overhanging by `overhang` to a short ridge `rise` above them. */
function hip(THREE, kit, { width, depth, height, roofing, overhang = 0.016, rise = 0.03 }) {
  const [x, z] = [width / 2 + overhang * 0.8, depth / 2 + overhang * 0.8];
  const roof = stack(THREE, kit, [
    { y: height - 0.005, x, z },
    { y: height + 0.002, x, z },
    { y: height + rise * 1.05, x: x * 0.4, z: 0.003 },
  ], roofing, 0.08);
  roof.name = "roof";
  return roof;
}

/**
 * A small dark slot (a window or a door) `w` × `h`, centred at `y`, `along` the wall at `wall`: a flat pane just
 * proud of the front (`axis` "z") or the west side ("x").
 */
function slot(THREE, kit, { w, h, y, along, wall, axis = "z" }) {
  const pane = kit.mesh(new THREE.PlaneGeometry(w, h), "window");
  pane.name = "window";
  if (axis === "x") pane.rotation.y = -Math.PI / 2;
  return axis === "z" ? place(pane, along, y, wall) : place(pane, wall, y, along);
}

const STOREY = 0.038;

/**
 * A tall, narrow house of `storeys` (2 or 3, or seeded when not given), seeded in width, depth, roof colour (mostly
 * brown, sometimes terracotta), chimney and which hand its door is on: cream walls under a big hat roof, a door slot
 * and a window or two a storey on the front, and one window high up the shaded west side.
 */
function house(THREE, kit, { storeys = kit.random() < 0.35 ? 3 : 2, width: given, roof, shape = "hat", form }) {
  const width = given ?? 0.042 + kit.random() * 0.012;
  const depth = form === "cottage" ? 0.046 + kit.random() * 0.006 : form === "tall" ? 0.038 + kit.random() * 0.004 : 0.04 + kit.random() * 0.008;
  const roofing = roof ?? (kit.random() < 0.3 ? "terracotta" : "town-roof");
  const hand = kit.random() < 0.5 ? -1 : 1;
  const chimney = kit.random() < 0.3;
  const group = new THREE.Group();
  const height = 0.01 + storeys * STOREY;
  group.add(place(kit.box(width, height, depth, "render"), 0, height / 2, 0));
  const ROOF = { hat, gable, hip };
  group.add(ROOF[shape](THREE, kit, { width, depth, height, roofing, overhang: 0.016, rise: 0.03 }));
  const front = depth / 2 + 0.0008;
  group.add(slot(THREE, kit, { w: 0.011, h: 0.02, y: 0.01, along: hand * width * 0.2, wall: front }));
  for (let storey = 1; storey < storeys; storey++) {
    const y = 0.01 + storey * STOREY + 0.004;
    const pair = width >= 0.048 && storey === storeys - 1;
    for (const along of pair ? [-0.24, 0.24] : [-0.18 * hand]) group.add(slot(THREE, kit, { w: 0.008, h: 0.012, y, along: along * width, wall: front }));
    if (storey === storeys - 1) group.add(slot(THREE, kit, { w: 0.008, h: 0.012, y, along: 0, wall: -width / 2 - 0.0008, axis: "x" }));
  }
  if (chimney) group.add(place(kit.box(0.013, 0.03, 0.013, "terracotta"), -hand * width * 0.3, height + 0.024, -depth * 0.15));
  return group;
}

/** A small round bush in `colour` (`woodland-canopy` green or `shrub` orange), sitting on the ground. */
function bush(THREE, kit, colour, size) {
  const ball = kit.sphere(size, colour);
  ball.scale.y = 0.8;
  return place(ball, 0, size * 0.7, 0);
}

/**
 * A terrace the back of a hillside stands on: a low retaining wall in `cliff`, as the map's height edges are, round a
 * rounded footprint of half-sizes `x` and `z`, `height` tall, capped with the town ground and its grass patches.
 */
function terrace(THREE, kit, { x, z, height }) {
  const group = new THREE.Group();
  group.add(stack(THREE, kit, [{ y: 0, x, z }, { y: height, x, z }], "cliff", 0.55));
  const cap = stack(THREE, kit, [{ y: height, x: x + 0.003, z: z + 0.003 }, { y: height + TERRACE_CAP, x: x + 0.003, z: z + 0.003 }], "town", 0.55);
  cap.name = "cap";
  kit.texture(cap, "patches", { colour: "grass", size: 0.08, density: 0.35 });
  return group.add(cap);
}
const TERRACE_CAP = 0.004;

/**
 * The landmark, Sheffield Cathedral: a stone Gothic nave under a slate hat roof, buttressed along its side, with tall
 * arched window slots, and a strong west tower with a rose window, corner pinnacles and a short slate spire.
 */
function church(THREE, kit) {
  const group = new THREE.Group();
  const nave = { width: 0.13, depth: 0.07, height: 0.085 };
  const hall = new THREE.Group().add(place(kit.box(nave.width, nave.height, nave.depth, "town"), 0, nave.height / 2, 0));
  hall.add(hat(THREE, kit, { ...nave, roofing: "slate", overhang: 0.01, rise: 0.04 }));
  for (const x of [-0.045, -0.015, 0.015, 0.045]) {
    hall.add(slot(THREE, kit, { w: 0.009, h: 0.03, y: 0.036, along: x, wall: nave.depth / 2 + 0.0008 }));
    hall.add(place(kit.box(0.008, 0.07, 0.012, "town"), x + 0.015, 0.035, nave.depth / 2 + 0.006));
  }
  group.add(place(hall, 0.045, 0, -0.012));

  const [side, tall, tx, tz] = [0.058, 0.175, -0.05, 0.004];
  const tower = new THREE.Group();
  tower.add(place(kit.box(side, tall, side, "town"), tx, tall / 2, tz));
  tower.add(place(kit.box(side + 0.01, 0.009, side + 0.01, "slate"), tx, tall + 0.0045, tz));
  tower.add(place(kit.box(side + 0.005, 0.006, side + 0.005, "town"), tx, 0.105, tz));
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const pinnacle = stack(THREE, kit, [
      { y: tall + 0.009, x: 0.007, z: 0.007 },
      { y: tall + 0.03, x: 0.004, z: 0.004 },
      { y: tall + 0.048, x: 0, z: 0 },
    ], "town");
    tower.add(place(pinnacle, tx + (dx * side) / 2, 0, tz + (dz * side) / 2));
  }
  const spire = stack(THREE, kit, [
    { y: tall + 0.009, x: side * 0.34, z: side * 0.34 },
    { y: tall + 0.075, x: 0, z: 0 },
  ], "slate");
  spire.name = "roof";
  tower.add(place(spire, tx, 0, tz));
  const face = tz + side / 2 + 0.0008;
  const rose = kit.cylinder(0.012, 0.012, 0.002, "window", { segments: 10 });
  rose.rotation.x = Math.PI / 2;
  tower.add(place(rose, tx, 0.075, face));
  tower.add(slot(THREE, kit, { w: 0.016, h: 0.032, y: 0.016, along: tx, wall: face }));
  for (const along of [-0.011, 0.011]) tower.add(slot(THREE, kit, { w: 0.008, h: 0.026, y: tall - 0.03, along: tx + along, wall: face }));
  tower.add(slot(THREE, kit, { w: 0.008, h: 0.026, y: tall - 0.03, along: tz, wall: tx - side / 2 - 0.0008, axis: "x" }));
  group.add(tower);
  group.scale.setScalar(1.3);
  return group;
}

/** A flat diamond pane `across` × `tall`, facing +Z, centred on the origin. */
function pane(THREE, kit, across, tall, colour) {
  const corners = [[-across / 2, 0], [0, -tall / 2], [across / 2, 0], [0, tall / 2]];
  return kit.mesh(new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y)))), colour);
}

// The Diamond's lattice: cells CELL wide and CELL_HIGH tall (wide, flat diamonds, as on the building), ROWS of them
// over the ground floor, the fins FIN wide and PROUD of the panels.
const [CELL, CELL_HIGH, ROWS, FIN, PROUD] = [0.06, 0.037, 4, 0.007, 0.005];
// Per wall, round from the front (see diamond()): its warm-lit cells, by their centres, and its big diamond, four
// cells round a node with the fins inside left out; each [i, j] in half cells along the wall from its first corner and
// half rows up from the ground floor.
const GLAZING = [
  { lit: [[5, 2], [6, 1], [6, 3], [7, 2], [5, 6], [6, 5], [6, 7]], big: [3, 5] },
  { lit: [] },
  { lit: [] },
  { lit: [[2, 4], [3, 5]] },
];

/**
 * The landmark at the Diamond, the University of Sheffield's, after its photo: a flat-topped box wrapped above its
 * ground floor in a lattice of wide, flat diamonds. Light silver fins stand proud of pale cool-blue panels, meeting in
 * nodes that serrate the corners, under a flat silver roof whose edge runs straight over them. One big diamond spans
 * four cells, a few clusters of cells are warm-lit glazing, and the ground floor is a band of warm-lit glass set back
 * under the lattice, on slim posts.
 */
function diamond(THREE, kit) {
  const group = new THREE.Group();
  const [w, d, ground, inset] = [0.24, 0.15, 0.03, 0.008];
  const top = ground + ROWS * CELL_HIGH;
  // The corners' nodes stand out past both walls, by about two art pixels.
  const node = 0.02;
  const [eave, lip] = [2 * PROUD + 0.002, 0.004];
  group.add(place(kit.box(w - 2 * inset, ground, d - 2 * inset, "lit"), 0, ground / 2, 0));
  group.add(place(kit.box(w, top - ground, d, "glass"), 0, (ground + top) / 2, 0));
  // The roof reaches over the fins, so the roofline runs straight over their ends, with a low parapet round it and a
  // plant room on it.
  const roof = place(kit.box(w + eave, 0.007, d + eave, "silver"), 0, top + 0.0015, 0);
  roof.name = "roof";
  group.add(roof);
  const [rx, rz] = [(w + eave) / 2, (d + eave) / 2];
  for (const side of [-1, 1]) {
    group.add(place(kit.box(2 * rx, 0.004, lip, "silver"), 0, top + 0.007, side * (rz - lip / 2)));
    group.add(place(kit.box(lip, 0.004, 2 * rz, "silver"), side * (rx - lip / 2), top + 0.007, 0));
  }
  group.add(place(kit.box(0.09, 0.014, 0.05, "silver"), 0.025, top + 0.012, -0.022));
  const half = CELL / 2;
  const levels = 2 * ROWS;
  // Round from the front: each wall's length, middle and turn (its +X along the wall, +Z out), and its first corner's
  // parity: the nodes along a wall are the half-cell points [i, j] with i + j + parity even.
  let parity = 0;
  const walls = [[w, [0, d / 2], 0], [d, [w / 2, 0], Math.PI / 2], [w, [0, -d / 2], Math.PI], [d, [-w / 2, 0], -Math.PI / 2]];
  walls.forEach(([length, [mx, mz], turn], k) => {
    const cells = Math.round(length / half);
    const wall = place(new THREE.Group(), mx, 0, mz);
    wall.rotation.y = turn;
    const at = (i, j) => [-length / 2 + i * half, ground + (j * CELL_HIGH) / 2];
    const isNode = (i, j) => (i + j + parity) % 2 === 0;
    const { lit, big } = GLAZING[k];
    // A strut inside the big diamond: its middle within the big diamond's four cells.
    const inside = (i, j) => big && Math.abs(i - big[0]) + Math.abs(j - big[1]) < 2;
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j <= levels; j++) {
        if (!isNode(i, j)) continue;
        for (const rise of [1, -1]) {
          if (j + rise < 0 || j + rise > levels || inside(i + 0.5, j + rise / 2)) continue;
          const [[x0, y0], [x1, y1]] = [at(i, j), at(i + 1, j + rise)];
          const strut = kit.box(Math.hypot(x1 - x0, y1 - y0) + FIN * 0.6, FIN, PROUD, "silver");
          strut.rotation.z = Math.atan2(y1 - y0, x1 - x0);
          wall.add(place(strut, (x0 + x1) / 2, (y0 + y1) / 2, PROUD / 2));
        }
      }
    }
    for (const [i, j] of lit) wall.add(place(pane(THREE, kit, CELL, CELL_HIGH, "lit"), ...at(i, j), 0.0006));
    for (let i = 1; i < cells; i++) if (isNode(i, 0)) wall.add(place(kit.box(0.005, ground, 0.005, "silver"), at(i, 0)[0], ground / 2, 0.0025 - inset));
    // The first corner's nodes, standing out past both walls.
    for (let j = 0; j <= levels; j++) if (isNode(0, j)) wall.add(place(kit.box(node, FIN * 1.25, node, "silver"), -length / 2, at(0, j)[1], 0));
    group.add(wall);
    parity = (parity + cells) % 2;
  });
  return group;
}

/** A round garden tree, `size` its crown's radius: a short trunk under two or three canopy balls. */
export function tree(THREE, kit, size) {
  const group = new THREE.Group();
  group.add(place(kit.cylinder(size * 0.22, size * 0.3, size * 1.3, "cliff", { segments: 5 }), 0, size * 0.65, 0));
  for (let crown = 0; crown < 3; crown++) {
    const angle = (crown * 2 * Math.PI) / 3 + kit.random();
    const ball = kit.sphere(size * (0.75 + kit.random() * 0.25), "woodland-canopy");
    group.add(place(ball, Math.cos(angle) * size * 0.45, size * (1.7 + crown * 0.35), Math.sin(angle) * size * 0.45));
  }
  return group;
}

/** A lawn of half-sizes `x` and `z` at `at`, turned by `turn`: a rounded patch of grass laid on the ground layer. */
function lawn(THREE, kit, [px, pz], x, z, turn) {
  const patch = stack(THREE, kit, [{ y: 0, x, z }, { y: 0.0058, x, z }], "grass", 0.7);
  const ground = new THREE.Group().add(patch);
  ground.name = "ground";
  ground.rotation.y = turn;
  return place(ground, px, 0, pz);
}

/** A paved square of half-sizes `x` and `z`: a rounded slab of warm paving laid on the ground layer, as a path is. */
function plaza(THREE, kit, { at: [px, pz], x, z }) {
  const slab = stack(THREE, kit, [{ y: 0, x, z }, { y: 0.006, x, z }], "plaza", 0.5);
  const ground = new THREE.Group().add(slab);
  ground.name = "ground";
  return place(ground, px, 0, pz);
}

/** A village well: a round stone kerb under a little terracotta roof on two posts. */
function well(THREE, kit) {
  const group = new THREE.Group();
  group.add(stack(THREE, kit, [{ y: 0, x: 0.022, z: 0.022 }, { y: 0.02, x: 0.022, z: 0.022 }], "render", 0.45));
  group.add(stack(THREE, kit, [{ y: 0.02, x: 0.016, z: 0.016 }, { y: 0.021, x: 0.016, z: 0.016 }], "water-shallow", 0.45));
  for (const x of [-0.018, 0.018]) group.add(place(kit.box(0.005, 0.04, 0.005, "cliff"), x, 0.04, 0));
  const roof = stack(THREE, kit, [{ y: 0.058, x: 0.03, z: 0.02 }, { y: 0.062, x: 0.03, z: 0.02 }, { y: 0.078, x: 0.012, z: 0.004 }], "terracotta", 0.2);
  roof.name = "roof";
  return group.add(roof);
}

/** A round stone fountain: a cream basin of water with a spout in the middle. */
function fountain(THREE, kit) {
  const group = new THREE.Group();
  group.add(stack(THREE, kit, [{ y: 0, x: 0.03, z: 0.03 }, { y: 0.016, x: 0.03, z: 0.03 }], "render", 0.45));
  group.add(stack(THREE, kit, [{ y: 0.016, x: 0.023, z: 0.023 }, { y: 0.0175, x: 0.023, z: 0.023 }], "water-shallow", 0.45));
  group.add(place(kit.cylinder(0.005, 0.007, 0.03, "render", { segments: 6 }), 0, 0.03, 0));
  return group;
}

/** A clipped garden hedge from [x, z] `from` to `to`: a low rounded bank of green. */
function hedge(THREE, kit, from, to) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const bank = stack(THREE, kit, [{ y: 0, x: length / 2, z: 0.009 }, { y: 0.018, x: length / 2, z: 0.009 }, { y: 0.024, x: length / 2 - 0.004, z: 0.005 }], "woodland-canopy", 0.6);
  const holder = new THREE.Group().add(bank);
  holder.rotation.y = -Math.atan2(to[1] - from[1], to[0] - from[0]);
  return holder;
}

const GREEN = "woodland-canopy";
const ORANGE = "shrub";
const PINK = "flower";

// Walls: the front, towards the key light, takes the light tone, the east side the base and the west side the pale
// blue shade. Roofs: the slopes facing the light take the light tone, the far and west ones the shade.
const WALL_TONE = { light: 0.45, shade: 0 };
const ROOF_TONE = { light: 0.9, shade: 0.5 };
// Window and door slots stay one flat colour (a cosine is never above 1 or below -1).
const SLOT_TONE = { light: 1.01, shade: -1.01 };
// A terrace's cap keeps the base tone on top, like the ground.
const CAP_TONE = { light: 0.84, shade: 0.74 };

/**
 * Per variant, at [x, z] on the ground or up on `level` (an index into its `terraces`):
 * - `terraces`: { at, x, z, height }, from the back;
 * - `houses`: { at, level, storeys }, seeded in everything else and turned 0.2-0.4 radians, so their pale blue west
 *   sides show;
 * - `bushes`: { at, colour, size }, and `trees`: { at, size };
 * - `path`: the points it winds through, `width` wide (a lane's, if not given);
 * - `plaza`: { at, x, z }, a paved square, and `fountain`: where one stands on it;
 * - `church`: { at, turn }; `diamond`: { at, turn }, the Diamond's landmark.
 * Every house centre stays within about half the apothem of the middle, clear of any bank.
 */
const LAYOUTS = [
  // A village: houses packed either side of a path that winds north through the middle.
  {
    path: [[0.0, 0.135], [-0.013, 0.07], [0.017, 0.0], [-0.006, -0.07], [0.015, -0.135]],
    houses: [
      { at: [-0.067, -0.121], storeys: 3 },
      { at: [0.073, -0.112], storeys: 3 },
      { at: [-0.113, -0.059] },
      { at: [0.121, -0.038] },
      { at: [-0.065, -0.005] },
      { at: [0.069, 0.032] },
      { at: [-0.119, 0.049] },
      { at: [-0.059, 0.092] },
      { at: [0.106, 0.095] },
    ],
    bushes: [
      { at: [0.035, 0.125], colour: ORANGE, size: 0.014 },
      { at: [-0.032, 0.134], colour: GREEN, size: 0.016 },
      { at: [0.054, -0.054], colour: ORANGE, size: 0.013 },
      { at: [-0.14, 0.0], colour: GREEN, size: 0.014 },
      { at: [0.138, 0.035], colour: ORANGE, size: 0.013 },
    ],
  },
  // A hillside: two terraces climbing to the back, a row of houses on each, a lane along the foot.
  {
    terraces: [
      { at: [0.0, -0.097], x: 0.13, z: 0.054, height: 0.036 },
      { at: [0.0, -0.065], x: 0.152, z: 0.081, height: 0.018 },
    ],
    path: [[-0.14, 0.108], [-0.054, 0.092], [0.022, 0.114], [0.086, 0.097], [0.14, 0.108]],
    houses: [
      { at: [-0.097, -0.112], level: 0, storeys: 3 },
      { at: [-0.032, -0.121], level: 0, storeys: 3 },
      { at: [0.035, -0.114], level: 0, storeys: 3 },
      { at: [0.099, -0.106], level: 0, storeys: 2 },
      { at: [-0.124, -0.032], level: 1 },
      { at: [-0.054, -0.027], level: 1 },
      { at: [0.013, -0.035], level: 1 },
      { at: [0.086, -0.024], level: 1 },
      { at: [-0.081, 0.052], storeys: 2 },
      { at: [-0.009, 0.056], storeys: 2 },
      { at: [0.065, 0.048], storeys: 2 },
    ],
    bushes: [
      { at: [0.127, 0.043], colour: ORANGE, size: 0.014 },
      { at: [-0.132, 0.054], colour: GREEN, size: 0.015 },
      { at: [0.03, 0.081], colour: ORANGE, size: 0.012 },
      { at: [-0.043, 0.084], colour: GREEN, size: 0.012 },
    ],
  },
  // A lane: a street winding up from the south-west to the north-east, houses packed along both sides.
  {
    path: [[-0.08, 0.135], [-0.04, 0.082], [0.0, 0.03], [0.04, -0.035], [0.09, -0.09], [0.11, -0.13]],
    houses: [
      { at: [-0.11, -0.03], storeys: 3 },
      { at: [-0.045, -0.068], storeys: 3 },
      { at: [0.012, -0.122], storeys: 3 },
      { at: [-0.06, 0.005] },
      { at: [-0.126, 0.046] },
      { at: [0.032, 0.102] },
      { at: [0.096, 0.062] },
      { at: [0.126, 0.002], storeys: 3 },
      { at: [0.098, -0.058] },
    ],
    bushes: [
      { at: [0.0, 0.125], colour: ORANGE, size: 0.014 },
      { at: [-0.086, 0.068], colour: GREEN, size: 0.014 },
      { at: [0.064, 0.128], colour: GREEN, size: 0.015 },
      { at: [0.056, 0.012], colour: ORANGE, size: 0.013 },
      { at: [-0.012, -0.03], colour: GREEN, size: 0.012 },
    ],
  },
  // The landmark: the church at the back, houses close round it, and a path up to the tower door.
  {
    church: { at: [-0.022, -0.07], turn: 0.3 },
    path: [[0.032, 0.138], [0.0, 0.076], [-0.032, 0.022], [-0.065, -0.022]],
    houses: [
      { at: [0.106, -0.095], storeys: 3 },
      { at: [0.127, -0.022] },
      { at: [0.073, 0.05] },
      { at: [-0.127, 0.004] },
      { at: [-0.08, 0.076] },
      { at: [0.117, 0.095] },
    ],
    bushes: [
      { at: [0.035, 0.0], colour: ORANGE, size: 0.013 },
      { at: [-0.038, 0.119], colour: GREEN, size: 0.015 },
      { at: [0.07, 0.119], colour: ORANGE, size: 0.013 },
      { at: [-0.14, -0.065], colour: GREEN, size: 0.014 },
    ],
  },
  // Cottages: a few two-storey houses among gardens and round trees, along a lane up to the north-east.
  {
    path: [[-0.03, 0.14], [-0.012, 0.06], [0.03, -0.02], [0.085, -0.1], [0.11, -0.135]],
    houses: [
      { at: [-0.09, -0.075], storeys: 2 },
      { at: [0.07, 0.045], storeys: 2 },
      { at: [-0.08, 0.075], storeys: 2 },
    ],
    trees: [
      { at: [0.11, -0.04], size: 0.034 },
      { at: [-0.135, 0.0], size: 0.03 },
      { at: [0.0, -0.115], size: 0.032 },
      { at: [0.125, 0.1], size: 0.026 },
    ],
    bushes: [
      { at: [-0.035, -0.06], colour: PINK, size: 0.012 },
      { at: [0.04, 0.1], colour: ORANGE, size: 0.013 },
      { at: [-0.125, 0.105], colour: PINK, size: 0.012 },
      { at: [0.105, 0.02], colour: GREEN, size: 0.014 },
      { at: [-0.045, 0.12], colour: GREEN, size: 0.013 },
    ],
  },
  // A leafy square: a broad paved square with a fountain, two trees at its back, and houses round its back and sides,
  // open to the south.
  {
    plaza: { at: [0.0, 0.04], x: 0.1, z: 0.075 },
    fountain: [0.005, 0.05],
    houses: [
      { at: [-0.085, -0.12], storeys: 3 },
      { at: [-0.01, -0.13], storeys: 3 },
      { at: [0.07, -0.115], storeys: 3 },
      { at: [-0.14, -0.04], storeys: 2 },
      { at: [0.14, -0.045], storeys: 2 },
    ],
    trees: [
      { at: [-0.07, -0.025], size: 0.028 },
      { at: [0.075, -0.02], size: 0.026 },
    ],
    bushes: [
      { at: [-0.12, 0.1], colour: GREEN, size: 0.013 },
      { at: [0.12, 0.095], colour: PINK, size: 0.011 },
    ],
  },
  // A high street: a broad straight street west to east across the front, tall houses lined along its north side and
  // a lower row behind them.
  {
    path: [[-0.175, 0.07], [0.0, 0.058], [0.175, 0.046]],
    width: 0.062,
    houses: [
      { at: [-0.12, 0.0], storeys: 3 },
      { at: [-0.062, -0.006], storeys: 3 },
      { at: [-0.004, -0.012], storeys: 3 },
      { at: [0.054, -0.018], storeys: 3 },
      { at: [0.11, -0.024], storeys: 3 },
      { at: [-0.09, -0.1], storeys: 2 },
      { at: [0.0, -0.11], storeys: 2 },
      { at: [0.085, -0.115], storeys: 2 },
    ],
    bushes: [
      { at: [-0.1, 0.12], colour: GREEN, size: 0.012 },
      { at: [0.02, 0.115], colour: ORANGE, size: 0.011 },
      { at: [0.12, 0.1], colour: PINK, size: 0.011 },
    ],
  },
  // Cottages round a green: houses with gardens set back round an open lawn, trees at its far side.
  {
    path: [[0.05, 0.14], [0.02, 0.07], [-0.03, 0.01], [-0.09, -0.06], [-0.12, -0.12]],
    houses: [
      { at: [0.085, -0.085], storeys: 2 },
      { at: [-0.07, 0.06], storeys: 2 },
      { at: [0.11, 0.055], storeys: 2 },
    ],
    trees: [
      { at: [-0.12, -0.02], size: 0.032 },
      { at: [0.0, -0.11], size: 0.034 },
      { at: [-0.13, 0.095], size: 0.026 },
      { at: [0.14, -0.02], size: 0.028 },
    ],
    bushes: [
      { at: [0.045, -0.05], colour: PINK, size: 0.012 },
      { at: [0.07, 0.1], colour: GREEN, size: 0.014 },
      { at: [-0.03, 0.1], colour: ORANGE, size: 0.012 },
      { at: [0.13, 0.1], colour: PINK, size: 0.011 },
    ],
  },
];

/**
 * Builds variant `tile.variant` from LAYOUTS, or, for a hex of its own, `tile.plan`: the same fields, with `paths`
 * ({ points, width } each) for its streets (in `cobble`), each house's `form` (tall, house or cottage), `turn`,
 * `width`, `roof` ramp and roof `shape` (hat, gable or hip), `lawns` ({ at, x, z, turn }), `hedges` ({ from, to }) and a
 * square's `centre` ({ at, kind }: a fountain, a well or a tree).
 */
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("town", { relief: 0.004 });
  // Garden grass breaks up the town floor in a few large patches, more on a hex of its own (P3: no specks).
  kit.texture(ground, "patches", { colour: "grass", size: tile.plan ? 0.1 : 0.08, density: tile.plan ? 0.5 : 0.35 });
  root.add(ground);
  const layout = tile.plan ?? LAYOUTS[tile.variant];
  const { terraces = [], plaza: square, fountain: spout, centre, houses, bushes, trees = [], hedges = [], lawns = [], church: landmark, diamond: gem } = layout;
  const lanes = layout.paths ?? (layout.path ? [{ points: layout.path, width: layout.width }] : []);
  const tops = terraces.map(({ height }) => height + TERRACE_CAP);
  const add = (piece, [x, z], { y = 0, turn = 0, tone } = {}) => {
    const holder = place(new THREE.Group().add(piece), x, y, z);
    holder.rotation.y = turn;
    kit.tone(holder, tone);
    holder.traverse((node) => node.name === "roof" && kit.tone(node, ROOF_TONE));
    holder.traverse((node) => node.name === "cap" && kit.tone(node, CAP_TONE));
    holder.traverse((node) => node.name === "window" && kit.tone(node, SLOT_TONE));
    root.add(holder);
  };
  if (square) root.add(plaza(THREE, kit, square));
  for (const { at, x, z, turn } of lawns) root.add(lawn(THREE, kit, at, x, z, turn));
  for (const { points, width } of lanes) root.add(tile.path(points, width, { colour: "cobble" }));
  if (spout) add(fountain(THREE, kit), spout, { tone: WALL_TONE });
  if (centre?.kind === "fountain") add(fountain(THREE, kit), centre.at, { tone: WALL_TONE });
  if (centre?.kind === "well") add(well(THREE, kit), centre.at, { tone: WALL_TONE });
  if (centre?.kind === "tree") add(tree(THREE, kit, 0.04), centre.at);
  for (const { at, ...size } of terraces) add(terrace(THREE, kit, size), at, { tone: WALL_TONE });
  if (landmark) add(church(THREE, kit), landmark.at, { turn: landmark.turn, tone: WALL_TONE });
  if (gem) add(diamond(THREE, kit), gem.at, { turn: gem.turn, tone: WALL_TONE });
  // The cathedral stands clear: no house, tree or bush of the plan on its footprint, a capsule along its nave and tower.
  const clear = ({ at: [x, z] }) => {
    if (!landmark) return true;
    const [cx, cz, t] = [landmark.at[0], landmark.at[1], landmark.turn];
    const along = Math.max(-0.1, Math.min(0.14, (x - cx) * Math.cos(t) - (z - cz) * Math.sin(t)));
    return Math.hypot(x - (cx + along * Math.cos(t)), z - (cz - along * Math.sin(t))) >= 0.075;
  };
  for (const { at, level, storeys, turn: given, width, roof, shape, form } of houses.filter(clear)) {
    const turn = given ?? 0.2 + kit.random() * 0.2;
    add(house(THREE, kit, { storeys, width, roof, shape, form }), at, { y: level === undefined ? 0 : tops[level], turn, tone: WALL_TONE });
  }
  for (const { from, to } of hedges) add(hedge(THREE, kit, from, to), [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
  for (const { at, size } of trees.filter(clear)) add(tree(THREE, kit, size), at);
  for (const { at, colour, size } of bushes.filter(clear)) add(bush(THREE, kit, colour, size), at);
  return root;
}
