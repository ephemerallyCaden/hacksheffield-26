export const meta = {
  id: "cathedral-golem",
  name: "Gargle",
  object: "church or chapel stonework",
  family: "church/chapel",
  notes: "Gentle, slow and protective: a walking piece of gothic cathedral wall, stacked stone courses with toothed, crumbling edges and two pinnacles on top, one big pointed-arch window with stone tracery and a glint for its single friendly eye, a carved smile below, block arms and feet, moss and a little rubble at its base.",
};

const WALL = { half: 0.18, depth: 0.12, core: 0.03, joint: 0.004 };
/** Stone courses, bottom to top: where each starts and how far its ends stick out (+) or crumble back (-). */
const COURSES = [
  { y: 0.08, h: 0.05, left: 0.006, right: 0.004, depth: 0.14 },
  { y: 0.13, h: 0.05, left: -0.008, right: 0.012 },
  { y: 0.18, h: 0.05, left: 0.012, right: -0.006 },
  { y: 0.23, h: 0.05, left: -0.004, right: 0.01 },
  { y: 0.28, h: 0.05, left: 0.01, right: -0.01 },
  { y: 0.33, h: 0.045, left: -0.01, right: 0.006 },
];
/** The ragged top course: [x from, x to, height]; the gaps are fallen blocks. */
const TOP = { y: 0.375, blocks: [[-0.185, -0.11, 0.05], [-0.108, -0.04, 0.034], [-0.038, 0.03, 0.026], [0.07, 0.11, 0.018], [0.112, 0.184, 0.05]] };
const WINDOW = { half: 0.065, sill: 0.13, spring: 0.225, frame: 0.011, z: 0.031 };
const HOOD = { offset: 0.024, tube: 0.01 };
/** The tracery ring in the arch head, its round pane the window-eye's glint. */
const ROSE = { radius: 0.021, tube: 0.005, y: 0.05 };
const SMILE = { size: 0.038, drop: 0.042, z: 0.082 };
const PINNACLE = { x: 0.146, shaft: 0.05, spire: 0.058, finial: 0.011 };
const MOSS = [
  [-0.002, 0.401, 0.01, 0.036],
  [0.09, 0.393, 0.0, 0.022],
  [0.15, 0.012, 0.075, 0.03],
  [-0.13, 0.08, 0.072, 0.022],
];
const RUBBLE = [
  [-0.175, 0.016, 0.07, 0.024],
  [0.2, 0.014, 0.03, 0.02],
  [-0.04, 0.01, 0.1, 0.014],
];

/** A pointed (equilateral) arch with `rise` of straight jamb below its springing line at y = 0, `w` either side. */
function archShape(THREE, w, rise) {
  const shape = new THREE.Shape();
  shape.moveTo(-w, -rise);
  shape.lineTo(w, -rise);
  for (const t of [0, 1, 2, 3]) shape.lineTo(-w + 2 * w * Math.cos((t * Math.PI) / 9), 2 * w * Math.sin((t * Math.PI) / 9));
  for (const t of [7, 8, 9]) shape.lineTo(w + 2 * w * Math.cos((t * Math.PI) / 9), 2 * w * Math.sin((t * Math.PI) / 9));
  return shape;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const stone = new THREE.Group();
  const moss = new THREE.Group();
  root.add(stone, moss);
  const { half: w, sill, spring } = WINDOW;
  const apex = spring + Math.sqrt(3) * w;

  /** Half the width the window and its frame take at height y, so the courses step round the arch. */
  const opening = (y) => {
    if (y < sill - 0.001 || y > apex + WINDOW.frame) return 0;
    const h = Math.max(0, y - spring);
    return Math.max(0, -w + Math.sqrt(Math.max(0, 4 * w * w - h * h))) + WINDOW.frame + 0.006;
  };

  const block = (x0, x1, y, h, depth = WALL.depth) => {
    const piece = kit.box(x1 - x0 - WALL.joint, h - WALL.joint, depth + (kit.random() - 0.4) * 0.008, "stone");
    piece.position.set((x0 + x1) / 2, y + h / 2, (kit.random() - 0.5) * 0.004);
    piece.rotation.z = (kit.random() - 0.5) * 0.03;
    stone.add(piece);
  };
  const run = (x0, x1, y, h, depth) => {
    let x = x0;
    let first = true;
    while (x1 - x > 0.03) {
      const length = (first ? 0.035 : 0.065) + kit.random() * 0.045;
      const end = x1 - (x + length) < 0.04 ? x1 : x + length;
      block(x, end, y, h, depth);
      x = end;
      first = false;
    }
  };

  const core = kit.box(2 * WALL.half - 0.02, TOP.y - COURSES[0].y, 2 * WALL.core, "stone");
  core.position.y = (COURSES[0].y + TOP.y) / 2;
  stone.add(core);
  COURSES.forEach(({ y, h, left, right, depth }) => {
    const x0 = -WALL.half - left;
    const x1 = WALL.half + right;
    const cut = opening(y);
    if (cut === 0) return run(x0, x1, y, h, depth);
    run(x0, -cut, y, h, depth);
    run(cut, x1, y, h, depth);
  });
  for (const [x0, x1, h] of TOP.blocks) block(x0, x1, TOP.y, h);

  for (const side of [-1, 1]) {
    const shaft = kit.box(PINNACLE.shaft, PINNACLE.shaft, PINNACLE.shaft, "stone");
    const base = TOP.y + 0.05 - WALL.joint;
    shaft.position.set(side * PINNACLE.x, base + PINNACLE.shaft / 2, 0);
    const spire = kit.cone(PINNACLE.shaft / Math.SQRT2, PINNACLE.spire, "stone", { segments: 4 });
    spire.position.set(side * PINNACLE.x, base + PINNACLE.shaft + PINNACLE.spire / 2 - 0.002, 0);
    const finial = kit.sphere(PINNACLE.finial, "stone", { detail: 0 });
    finial.position.set(side * PINNACLE.x, base + PINNACLE.shaft + PINNACLE.spire - 0.004, 0);
    stone.add(shaft, spire, finial);

    const frame = kit.torus(2 * w, WINDOW.frame, "stone", { arc: Math.PI / 3, sides: 4 });
    frame.position.set(-side * w, spring, WINDOW.z + 0.005);
    if (side < 0) frame.rotation.z = (2 * Math.PI) / 3;
    const jamb = kit.box(2 * WINDOW.frame, spring - sill, 2 * WINDOW.frame, "stone");
    jamb.position.set(side * w, (sill + spring) / 2, WINDOW.z + 0.005);
    const reach = 2 * w + HOOD.offset;
    const sweep = Math.acos(w / reach);
    const hood = kit.torus(reach, HOOD.tube, "stone", { arc: sweep, sides: 4 });
    hood.position.set(-side * w, spring, WALL.depth / 2);
    if (side < 0) hood.rotation.z = Math.PI - sweep;
    const stop = kit.box(0.022, 0.03, 0.024, "stone");
    stop.position.set(side * (w + reach - 2 * w), spring - 0.012, WALL.depth / 2);
    stone.add(frame, jamb, hood, stop);

    const arm = new THREE.Group();
    const upper = kit.box(0.062, 0.1, 0.078, "stone");
    upper.position.set(side * 0.03, -0.045, 0);
    const fist = kit.box(0.078, 0.07, 0.088, "stone");
    fist.position.set(side * 0.036, -0.122, 0.012);
    fist.rotation.y = side * 0.15;
    arm.add(upper, fist);
    arm.position.set(side * (WALL.half + 0.006), 0.345, 0.004);
    arm.rotation.set(-0.28, 0, side * 0.2);
    stone.add(arm);
    if (side < 0) {
      const perch = new THREE.Group();
      perch.position.copy(arm.position);
      perch.rotation.copy(arm.rotation);
      const tuft = kit.sphere(0.03, "moss", { detail: 0 });
      tuft.scale.y = 0.45;
      tuft.position.set(side * 0.03, 0.006, 0);
      moss.add(perch.add(tuft));
    }

    const leg = kit.box(0.07, 0.04, 0.076, "stone");
    leg.position.set(side * 0.084, 0.06, 0);
    const foot = kit.box(0.096, 0.05, 0.12, "stone");
    foot.position.set(side * 0.088, 0.025, 0.016);
    foot.rotation.y = side * 0.08;
    stone.add(leg, foot);
  }
  const transom = kit.box(2 * w, 0.014, 0.014, "stone");
  transom.position.set(0, spring, WINDOW.z + 0.005);
  const ledge = kit.box(2 * w + 0.05, 0.012, 0.03, "stone");
  ledge.position.set(0, sill - 0.003, WALL.depth / 2);
  const rose = kit.torus(ROSE.radius, ROSE.tube, "stone", { segments: 8, sides: 4 });
  rose.position.set(0, spring + ROSE.y, WINDOW.z + 0.005);
  stone.add(transom, ledge, rose);

  for (const [x, y, z, r] of RUBBLE) {
    const chunk = kit.sphere(r, "stone", { detail: 0 });
    chunk.scale.y = 0.7;
    chunk.position.set(x, y, z);
    stone.add(chunk);
  }
  for (const [x, y, z, r] of MOSS) {
    const cushion = kit.sphere(r, "moss", { detail: 0 });
    cushion.scale.y = 0.42;
    cushion.position.set(x, y, z);
    moss.add(cushion);
  }
  kit.jitter(stone);
  kit.jitter(moss);

  const face = new THREE.Group();
  face.name = "face";
  const glass = kit.mesh(new THREE.ExtrudeGeometry(archShape(THREE, w, spring - sill), { depth: 0.004, bevelEnabled: false }), "sky");
  glass.position.set(0, spring, WINDOW.z);
  const glint = kit.sphere(ROSE.radius - ROSE.tube, "white-light", { detail: 0 });
  glint.scale.z = 0.3;
  glint.position.set(0.004, spring + ROSE.y + 0.003, WINDOW.z + 0.004);
  face.add(glass, glint);
  const s = SMILE.size;
  for (const [bw, x, y] of [
    [0.9 * s, 0, 0],
    [0.5 * s, -0.65 * s, 0.3 * s],
    [0.5 * s, 0.65 * s, 0.3 * s],
  ]) {
    const bit = kit.box(bw, 0.35 * s, 0.4 * s, "ink");
    bit.position.set(x, sill - SMILE.drop + y, SMILE.z);
    face.add(bit);
  }
  root.add(face);

  kit.tone(root);
  kit.texture(stone, "grain", { colour: "cream-shade", size: 0.012, density: 0.25, strength: 0.28 });
  kit.texture(stone, "grain", { colour: "stone-light", density: 0.3, strength: 0.3 });
  return root;
}
