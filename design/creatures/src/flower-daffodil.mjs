export const meta = {
  id: "flower-daffodil",
  name: "Daffy",
  object: "a daffodil flower",
  family: "flower/plant",
  notes: "Cheerful and bright: a big six-petal daffodil head of fat pale-yellow petals around a forward-facing orange trumpet with a frilly rim, beaming out of the trumpet with its chin up, on a short thick green stem that splits into two leaf feet, one leaf arm waving hello.",
};

const HEAD = { y: 0.325, tilt: 0.12, roll: 0.07 };
const PETAL = { base: 0.03, length: 0.124, width: 0.11, curl: -0.18 };
const TRUMPET = { back: 0.046, front: 0.074, depth: 0.1, rim: 0.016, frill: 6 };
const FACE = { y: 0.008, spacing: 0.074, size: 0.031 };
const CROTCH = [0, 0.072, 0];
const LEGS = [
  { side: -1, foot: [-0.052, 0.02, -0.004], yaw: -0.3 },
  { side: 1, foot: [0.052, 0.02, -0.004], yaw: 0.3 },
];
/** [side, height up the stem, angle from straight up, length, width, curl]: the left arm hangs, the right one waves. */
const ARMS = [
  [-1, 0.13, 2.0, 0.104, 0.07, 0.45],
  [1, 0.14, 0.95, 0.108, 0.072, 0.5],
];

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const curve = (points, n) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints(n);

  for (const { side, foot, yaw } of LEGS) {
    const leg = kit.tube(curve([CROTCH, [side * 0.032, 0.045, 0], foot], 4), 0.026, "green");
    root.add(leg);
    const blade = kit.leaf(0.115, 0.076, "green", { curl: -0.6 });
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
    pivot.position.set(foot[0] - Math.sin(yaw) * 0.04, 0.0076, -0.038);
    pivot.add(blade);
    root.add(pivot);
  }

  const neck = [0, HEAD.y - 0.012, -0.062];
  root.add(kit.tube(curve([CROTCH, [0, 0.19, -0.012], [0, 0.27, -0.042], neck], 7), 0.034, "green"));
  root.add(at(kit.sphere(0.036, "green"), ...CROTCH));

  for (const [side, y, angle, length, width, curl] of ARMS) {
    const arm = kit.leaf(length, width, "green", { curl });
    arm.rotation.set(0, -side * 0.35, -side * angle, "YXZ");
    arm.position.set(side * 0.028, y, 0.008);
    root.add(arm);
  }

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, 0);
  head.rotation.set(-HEAD.tilt, 0, HEAD.roll);
  root.add(head);

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const inner = i % 2 === 1;
    const petal = kit.leaf(PETAL.length * (inner ? 0.94 : 1), PETAL.width * (inner ? 0.92 : 1), "yellow", { curl: PETAL.curl });
    const pivot = new THREE.Group();
    pivot.rotation.z = angle;
    petal.position.set(0, PETAL.base, inner ? -0.004 : -0.016);
    pivot.add(petal);
    head.add(pivot);
  }

  const ovary = kit.sphere(0.036, "green");
  ovary.scale.set(0.9, 0.9, 1.25);
  head.add(at(ovary, 0, 0, -0.05));

  const trumpet = kit.cylinder(TRUMPET.front, TRUMPET.back, TRUMPET.depth, "orange");
  trumpet.rotation.x = Math.PI / 2;
  head.add(at(trumpet, 0, 0, TRUMPET.depth / 2 - 0.01));
  const front = TRUMPET.depth - 0.01;
  const plate = kit.cylinder(TRUMPET.front - 0.006, TRUMPET.front - 0.006, 0.006, "yellow");
  plate.rotation.x = Math.PI / 2;
  head.add(at(plate, 0, 0, front + 0.003));

  const rim = kit.torus(TRUMPET.front + 0.002, TRUMPET.rim, "orange", { segments: 18, sides: 6 });
  kit.deform(rim, (v) => {
    const wave = Math.cos(Math.atan2(v.y, v.x) * TRUMPET.frill);
    v.x *= 1 + 0.08 * wave;
    v.y *= 1 + 0.08 * wave;
    v.z += 0.008 * wave;
  });
  head.add(at(rim, 0, 0, front));

  head.add(kit.face({ y: FACE.y, z: front + 0.007, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);
  return root;
}

function at(object, x, y, z) {
  object.position.set(x, y, z);
  return object;
}
