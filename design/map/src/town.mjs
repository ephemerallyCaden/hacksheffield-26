// Town: a British village on cobbles. Three house types (a gritstone cottage, a Sheffield stone terrace and a
// rendered village house) and a little stone church with a spire, all low-poly with modelled roofs, chimneys,
// windows, doors and steps. Every building faces south (+Z), towards the camera, and rises above the tile.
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

/** A convex `profile` ([z, y] points in order) swept `length` along X, centred on x = 0, with both ends capped. */
function prism(THREE, kit, profile, length, colour) {
  const [left, right] = [-length / 2, length / 2];
  const triangles = [];
  for (let i = 1; i + 1 < profile.length; i++) {
    for (const x of [left, right]) triangles.push([profile[0], profile[i], profile[i + 1]].map(([z, y]) => [x, y, z]));
  }
  profile.forEach(([z0, y0], i) => {
    const [z1, y1] = profile[(i + 1) % profile.length];
    triangles.push([[left, y0, z0], [right, y0, z0], [right, y1, z1]], [[left, y0, z0], [right, y1, z1], [left, y1, z1]]);
  });
  return convex(THREE, kit, triangles, colour);
}

const place = (object, x, y, z) => {
  object.position.set(x, y, z);
  return object;
};

/**
 * Walls with gable ends, `width` along X, `depth` along Z and `height` to the eaves, the gables rising `rise` more to
 * the ridge, which runs along X. Stone walls get bold courses.
 */
function body(THREE, kit, { width, depth, height, rise, walls }) {
  const [front, back] = [depth / 2, -depth / 2];
  const mesh = prism(THREE, kit, [[front, 0], [front, height], [0, height + rise], [back, height], [back, 0]], width, walls);
  if (walls === "stone") kit.texture(mesh, "stripes", { colour: "stone-light", size: 0.014, density: 0.32, strength: 0.55 });
  return mesh;
}

/** A pitched roof on `body`'s walls: two slabs with eaves and verges overhanging by `overhang`, and a ridge cap. */
function roof(THREE, kit, { width, depth, height, rise, roofing, overhang = 0.01 }) {
  const group = new THREE.Group();
  group.name = "roof";
  const thickness = 0.009;
  const angle = Math.atan2(rise, depth / 2);
  const run = depth / 2 + overhang;
  const lift = thickness / 2 / Math.cos(angle);
  for (const side of [-1, 1]) {
    const slab = kit.box(width + 2 * overhang, thickness, run / Math.cos(angle), roofing);
    slab.rotation.x = side * angle;
    group.add(place(slab, 0, height + rise - (run / 2) * Math.tan(angle) + lift, (side * run) / 2));
  }
  group.add(place(kit.box(width + 2 * overhang + 0.002, 0.008, 0.012, roofing), 0, height + rise + lift + 0.002, 0));
  return group;
}

/** A chimney stack standing on the ridge at `x`, with a cap and `pots` terracotta pots. */
function chimney(THREE, kit, { x, ridge, walls, pots = 2, tall = 0.034 }) {
  const group = new THREE.Group();
  const [w, d] = [0.016 + pots * 0.008, 0.02];
  group.add(place(kit.box(w, tall + 0.02, d, walls), x, ridge + tall / 2 - 0.01, 0));
  group.add(place(kit.box(w + 0.006, 0.006, d + 0.006, walls), x, ridge + tall, 0));
  for (let p = 0; p < pots; p++) {
    const pot = kit.cylinder(0.006, 0.007, 0.018, "town-roof", { segments: 6 });
    group.add(place(pot, x + (p - (pots - 1) / 2) * 0.012, ridge + tall + 0.012, 0));
  }
  return group;
}

/**
 * A window on the front wall (at z = `wall`): a glass pane in a painted frame over a sill that stands proud of the
 * wall, and a glazing bar down the middle of a wide one.
 */
function window(THREE, kit, { x, y, w = 0.026, h = 0.024, wall, frame = "render", surround = "stone-light" }) {
  const group = new THREE.Group();
  group.add(place(kit.box(w + 0.006, h + 0.006, 0.004, frame), x, y, wall + 0.002));
  group.add(place(kit.box(w, h, 0.004, "window"), x, y, wall + 0.0035));
  if (w >= 0.018) group.add(place(kit.box(0.0035, h, 0.005, frame), x, y, wall + 0.004));
  group.add(place(kit.box(w + 0.012, 0.006, 0.009, surround), x, y - h / 2 - 0.005, wall + 0.0045));
  return group;
}

/** A front door at `x` on the wall at z = `wall`: a painted door under a lintel, with a stone step before it. */
function door(THREE, kit, { x, wall, paint, w = 0.024, h = 0.044 }) {
  const group = new THREE.Group();
  group.add(place(kit.box(w + 0.004, h + 0.002, 0.003, "stone-shade"), x, h / 2, wall + 0.0015));
  group.add(place(kit.box(w, h, 0.004, paint), x, h / 2, wall + 0.002));
  group.add(place(kit.box(w + 0.01, 0.007, 0.006, "stone-light"), x, h + 0.005, wall + 0.003));
  group.add(place(kit.box(w + 0.012, 0.008, 0.016, "stone-light"), x, 0.004, wall + 0.008));
  return group;
}

/** Big quoin stones up the two front corners of a stone house, alternately long and short. */
function quoins(THREE, kit, { width, depth, height }) {
  const group = new THREE.Group();
  const rows = Math.floor(height / 0.018);
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const long = row % 2 === 0;
      const stone = kit.box(long ? 0.026 : 0.016, 0.014, long ? 0.016 : 0.026, "stone-light");
      const x = side * (width / 2 - (long ? 0.013 : 0.008) + 0.002);
      group.add(place(stone, x, 0.008 + row * 0.018, depth / 2 - (long ? 0.008 : 0.013) + 0.002));
    }
  }
  return group;
}

const DOORS = ["door", "town-roof", "slate"];
const paint = (kit) => DOORS[Math.floor(kit.random() * DOORS.length)];

/** A gritstone cottage: chunky stone walls and quoins, a slate roof, a chimney at one end, two windows and a door. */
function cottage(THREE, kit) {
  const size = { width: 0.18, depth: 0.07, height: 0.076, rise: 0.034, walls: "stone", roofing: "slate" };
  const wall = size.depth / 2;
  const group = new THREE.Group().add(body(THREE, kit, size), roof(THREE, kit, size), quoins(THREE, kit, size));
  const end = kit.random() < 0.5 ? -1 : 1;
  const pots = 1 + Math.floor(kit.random() * 2);
  group.add(chimney(THREE, kit, { x: end * (size.width / 2 - 0.02), ridge: size.height + size.rise, walls: "stone", pots }));
  group.add(door(THREE, kit, { x: 0, wall, paint: paint(kit) }));
  for (const x of [-0.048, 0.048]) group.add(window(THREE, kit, { x, y: 0.036, wall }));
  return group;
}

/** A row of Sheffield stone terraces: two storeys, a door and a window below and a window above each, shared stacks. */
function terrace(THREE, kit, houses = 3) {
  const unit = 0.078;
  const size = { width: unit * houses, depth: 0.07, height: 0.104, rise: 0.03, walls: "stone", roofing: "slate", overhang: 0.008 };
  const wall = size.depth / 2;
  const group = new THREE.Group().add(body(THREE, kit, size), roof(THREE, kit, size));
  for (let h = 0; h < houses; h++) {
    const centre = (h - (houses - 1) / 2) * unit;
    const hand = h % 2 === 0 ? -1 : 1;
    group.add(door(THREE, kit, { x: centre + hand * 0.019, wall, paint: DOORS[(h + Math.floor(kit.random() * 3)) % DOORS.length] }));
    group.add(window(THREE, kit, { x: centre - hand * 0.015, y: 0.03, wall }));
    group.add(window(THREE, kit, { x: centre, y: 0.08, h: 0.022, wall }));
  }
  for (let h = 0; h <= houses; h++) {
    const inset = h === 0 ? 0.016 : h === houses ? -0.016 : 0;
    const pots = h === 0 || h === houses ? 1 : 2;
    group.add(chimney(THREE, kit, { x: (h - houses / 2) * unit + inset, ridge: size.height + size.rise, walls: "stone", pots }));
  }
  return group;
}

/** A rendered village house: cream walls, a red-tile roof, framed windows on two floors and a porch over the door. */
function villageHouse(THREE, kit) {
  const size = { width: 0.15, depth: 0.07, height: 0.1, rise: 0.04, walls: "render", roofing: "town-roof" };
  const wall = size.depth / 2;
  const group = new THREE.Group().add(body(THREE, kit, size), roof(THREE, kit, size));
  const end = kit.random() < 0.5 ? -1 : 1;
  group.add(chimney(THREE, kit, { x: end * (size.width / 2 - 0.018), ridge: size.height + size.rise, walls: "render", pots: 2 }));
  group.add(door(THREE, kit, { x: 0, wall, paint: paint(kit) }));
  const porch = { width: 0.042, depth: 0.024, height: 0.052, rise: 0.014, roofing: "town-roof", overhang: 0.004 };
  group.add(place(roof(THREE, kit, porch), 0, 0, wall + 0.014));
  const framed = { wall, frame: "slate", surround: "render" };
  for (const x of [-0.045, 0.045]) {
    group.add(window(THREE, kit, { x, y: 0.032, ...framed }));
    group.add(window(THREE, kit, { x, y: 0.078, h: 0.022, ...framed }));
  }
  group.add(window(THREE, kit, { x: 0, y: 0.08, w: 0.016, h: 0.02, ...framed }));
  return group;
}

/** A little stone church: a slate-roofed nave with tall windows, and a west tower with a belfry and a spire. */
function church(THREE, kit) {
  const nave = { width: 0.18, depth: 0.075, height: 0.084, rise: 0.042, walls: "stone", roofing: "slate" };
  const wall = nave.depth / 2;
  const group = new THREE.Group();
  const hall = new THREE.Group().add(body(THREE, kit, nave), roof(THREE, kit, nave));
  for (const x of [-0.05, 0, 0.05]) hall.add(window(THREE, kit, { x, y: 0.046, w: 0.016, h: 0.04, wall, frame: "stone-light" }));
  group.add(place(hall, 0.04, 0, 0));
  const [side, tall, x, z] = [0.07, 0.17, -0.085, 0.004];
  const front = z + side / 2;
  const tower = new THREE.Group().add(place(kit.box(side, tall, side, "stone"), x, tall / 2, z));
  kit.texture(tower, "stripes", { colour: "stone-light", size: 0.014, density: 0.32, strength: 0.55 });
  tower.add(quoins(THREE, kit, { width: side, depth: side, height: tall }).translateX(x).translateZ(z));
  group.add(tower, place(kit.box(side + 0.01, 0.01, side + 0.01, "stone-light"), x, tall, z));
  group.add(place(kit.box(0.02, 0.028, 0.004, "slate"), x, tall - 0.03, front + 0.002));
  group.add(door(THREE, kit, { x, wall: front, paint: "door", w: 0.026, h: 0.048 }));
  group.add(window(THREE, kit, { x, y: 0.088, w: 0.014, h: 0.03, wall: front, frame: "stone-light" }));
  const spire = kit.cone(0.05, 0.12, "slate", { segments: 4 });
  spire.rotation.y = Math.PI / 4;
  group.add(place(spire, x, tall + 0.005 + 0.06, z));
  return group;
}

/** A round garden tree: a trunk under two crowns. */
function tree(THREE, kit) {
  const group = new THREE.Group();
  group.add(place(kit.cylinder(0.012, 0.016, 0.06, "cliff", { segments: 5 }), 0, 0.03, 0));
  group.add(place(kit.sphere(0.05, "woodland-canopy"), 0, 0.08, 0), place(kit.sphere(0.036, "woodland-canopy"), 0.03, 0.115, -0.01));
  return group;
}

/** Per variant: what stands where ([x, z]), turned by `turn` radians about the vertical. */
const LAYOUTS = [
  [
    { make: cottage, at: [-0.07, -0.085], turn: 0.28 },
    { make: villageHouse, at: [0.075, 0.07], turn: -0.22 },
    { make: tree, at: [-0.175, 0.05], turn: 0 },
  ],
  [{ make: terrace, at: [0, -0.02], turn: 0.1 }],
  [
    { make: church, at: [0.01, -0.035], turn: 0.26 },
    { make: tree, at: [0.17, -0.06], turn: 0 },
  ],
  [
    { make: villageHouse, at: [-0.085, -0.09], turn: -0.22 },
    { make: cottage, at: [0.08, 0.075], turn: 0.28 },
  ],
];

// Roofs keep their base tone on the slope facing the camera and take the shade on the far one.
const ROOF_TONE = { light: 0.99, shade: 0.5 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("town", { relief: 0.004 });
  kit.texture(ground, "patches", { colour: "town-light", size: 0.07, density: 0.2 });
  root.add(ground);
  for (const { make, at: [x, z], turn } of LAYOUTS[tile.variant]) {
    const building = make(THREE, kit);
    building.position.set(x, 0, z);
    building.rotation.y = turn;
    kit.tone(building);
    building.traverse((node) => node.name === "roof" && kit.tone(node, ROOF_TONE));
    root.add(building);
  }
  return root;
}
