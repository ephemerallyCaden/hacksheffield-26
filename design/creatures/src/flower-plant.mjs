export const meta = {
  id: "flower-plant",
  name: "Dottie",
  object: "a daisy flower",
  family: "flower/plant",
  notes: "Sweet and simple: a classic common daisy with a ring of fat white petals blushing pink at the tips around a big domed yellow centre, where a small happy face sits. A short thick stem splits into two leaf feet, and two little spoon-leaf arms wave, one up, one down, with a gentle head tilt.",
};

const HEAD = { y: 0.345, z: 0.014, roll: 0.14, lookUp: 0.08 };
const LEG_TOP = 0.095;
const LEAN = -0.06;
/** The domed centre, back to front, as [radius, height along the head's +Z]; it ends in a near-flat face cap. */
const DOME = [
  [0, -0.016],
  [0.084, -0.012],
  [0.083, 0.016],
  [0.071, 0.036],
  [0.056, 0.046],
  [0, 0.048],
];
const PETALS = { count: 16, start: 0.052, length: 0.102, width: 0.066, back: [0.06, 0.16], depth: [-0.004, -0.016] };
/** The petal outline, base to blunt tip, as [distance along it, half-width fraction]; rows from TIP on are pink. */
const PETAL_ROWS = [
  [0, 0.4],
  [0.4, 0.95],
  [0.78, 1],
  [0.93, 0.62],
  [1, 0],
];
const TIP = 2;
const STEM = { radius: 0.034, points: [[0, 0.08, 0], [0, 0.16, -0.008], [0, 0.24, -0.02], [0, 0.31, -0.03]] };
const LEGS = { radius: 0.025, top: [0, 0.1, 0], knee: [0.026, 0.056, -0.004], foot: [0.048, 0.02, 0.002] };
const FEET = { length: 0.13, width: 0.09, curl: -0.35, yaw: 0.5, x: 0.048, z: -0.008 };
const ARMS = [
  { side: 1, raise: 0.6, swing: 0.3, length: 0.105, width: 0.068, curl: 0.6 },
  { side: -1, raise: -0.2, swing: 0.35, length: 0.098, width: 0.064, curl: 0.5 },
];
const ARM_ROOT = { y: 0.175, x: 0.026, z: -0.012 };
const FACE = { y: -0.008, spacing: 0.068, size: 0.028 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

  /** One stretch of a petal, rows `from`..`to` of PETAL_ROWS, with kit.leaf's hexagonal section; capped at the base. */
  const petalPart = (length, width, from, to, colour) => {
    const depth = (width * 0.1) / Math.sin(Math.PI / 3);
    const rings = PETAL_ROWS.slice(from, to + 1).map(([t, w]) =>
      Array.from({ length: 6 }, (_, j) => {
        const angle = Math.PI / 2 + Math.PI / 6 + (Math.PI * j) / 3;
        const across = (width / 2) * w;
        return new THREE.Vector3(-across * Math.cos(angle), length * t, (w === 0 ? 0 : depth) * Math.sin(angle));
      }),
    );
    const positions = [];
    const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < 6; j++) {
        const k = (j + 1) % 6;
        triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
        triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
      }
    }
    if (from === 0) for (let j = 1; j + 1 < 6; j++) triangle(rings[0][0], rings[0][j + 1], rings[0][j]);
    const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return kit.mesh(geometry, colour);
  };

  for (const side of [-1, 1]) {
    const foot = new THREE.Group();
    const blade = kit.leaf(FEET.length, FEET.width, "green", { curl: FEET.curl });
    blade.rotation.x = Math.PI / 2;
    foot.add(blade);
    foot.position.set(side * FEET.x, FEET.width * 0.1, FEET.z);
    foot.rotation.y = side * FEET.yaw;
    root.add(foot);
    const leg = [LEGS.top, LEGS.knee, LEGS.foot].map(([x, y, z]) => [side * x, y, z]);
    root.add(kit.tube(leg, LEGS.radius, "green"));
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  const body = new THREE.Group();
  body.position.y = -LEG_TOP;
  lean.add(body);
  root.add(lean);
  body.add(kit.tube(new THREE.CatmullRomCurve3(STEM.points.map((p) => new THREE.Vector3(...p))).getPoints(5), STEM.radius, "green"));

  for (const { side, raise, swing, length, width, curl } of ARMS) {
    const arm = kit.leaf(length, width, "green", { curl });
    arm.position.set(side * ARM_ROOT.x, ARM_ROOT.y, ARM_ROOT.z);
    arm.rotation.set(0, -side * swing, -side * (Math.PI / 2 - raise));
    body.add(arm);
  }

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(-HEAD.lookUp, 0, HEAD.roll);
  body.add(head);

  const dome = kit.mesh(new THREE.LatheGeometry(DOME.map(([r, h]) => new THREE.Vector2(r, h)), 8, Math.PI / 8), "yellow");
  dome.rotation.x = Math.PI / 2;
  head.add(dome);

  const calyx = kit.cylinder(0.082, 0.048, 0.02, "green");
  calyx.rotation.x = Math.PI / 2;
  calyx.position.z = -0.034;
  head.add(calyx);

  for (let i = 0; i < PETALS.count; i++) {
    const layer = i % 2;
    const length = PETALS.length * (0.96 + kit.random() * 0.08);
    const pivot = new THREE.Group();
    pivot.rotation.z = (2 * Math.PI * i) / PETALS.count + (kit.random() - 0.5) * 0.06;
    pivot.position.z = PETALS.depth[layer];
    const petal = new THREE.Group();
    petal.position.y = PETALS.start;
    petal.rotation.x = -PETALS.back[layer];
    petal.add(petalPart(length, PETALS.width, 0, TIP, "white"), petalPart(length, PETALS.width, TIP, PETAL_ROWS.length - 1, "pink"));
    pivot.add(petal);
    head.add(pivot);
  }

  head.add(kit.face({ y: FACE.y, z: DOME.at(-1)[1] + 0.0015, spacing: FACE.spacing, size: FACE.size }));

  kit.jitter(root);
  kit.tone(root);
  return root;
}
