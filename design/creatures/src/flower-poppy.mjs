export const meta = {
  id: "flower-poppy",
  name: "Pip",
  object: "a poppy flower",
  family: "flower/plant",
  notes: "Bold and bouncy: four big round crinkled red petals in a deep cup, a deep violet centre ringed with pale stamen dots, and the grin on the lilac seed pod in the middle, chin up and head cocked; leaf arms flung out in a ta-da on a short thick stem, feet planted wide.",
};

const HEAD = { y: 0.325, tilt: 0.1, roll: 0.1, turn: 0.2 };
/** [angle round the centre, petal radius, distance out, depth]: the side pair sits behind, the top and bottom pair in front. */
const PETALS = [
  [0, 0.095, 0.074, -0.032],
  [Math.PI, 0.095, 0.074, -0.032],
  [Math.PI / 2, 0.09, 0.068, -0.02],
  [-Math.PI / 2, 0.09, 0.068, -0.02],
];
const CUP = 2.2;
const CENTRE = { ring: 0.083, pod: 0.056, stamens: 10 };
const FACE = { y: -0.006, spacing: 0.064, size: 0.027 };
const CROTCH = [0, 0.07, 0];
const LEGS = [
  { side: -1, foot: [-0.064, 0.02, -0.004], yaw: -0.42 },
  { side: 1, foot: [0.064, 0.02, -0.004], yaw: 0.42 },
];

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const curve = (points, n) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints(n);

  for (const { side, foot, yaw } of LEGS) {
    root.add(kit.tube(curve([CROTCH, [side * 0.04, 0.048, 0], foot], 3), 0.025, "green"));
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
    pivot.position.set(foot[0] - Math.sin(yaw) * 0.04, 0.0076, -0.038);
    pivot.add(kit.leaf(0.115, 0.076, "green", { curl: -0.6 }));
    root.add(pivot);
  }
  root.add(at(kit.sphere(0.034, "green"), ...CROTCH));
  root.add(kit.tube(curve([CROTCH, [0.006, 0.2, -0.026], [0, HEAD.y - 0.02, -0.07]], 6), 0.033, "green"));

  for (const side of [-1, 1]) {
    const arm = kit.leaf(0.104, 0.07, "green", { curl: 0.5 });
    arm.rotation.set(0, -side * 0.35, -side * 0.95, "YXZ");
    arm.position.set(side * 0.026, 0.148, 0.01);
    root.add(arm);
  }

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, 0);
  head.rotation.set(-HEAD.tilt, 0, HEAD.roll);
  root.add(head);

  const calyx = kit.sphere(0.04, "green");
  calyx.scale.set(1, 1, 1.2);
  head.add(at(calyx, 0, 0, -0.064));

  const petals = new THREE.Group();
  for (const [angle, radius, out, depth] of PETALS) {
    const petal = kit.sphere(radius, "red");
    petal.scale.set(1, 1.1, 0.26);
    petal.rotation.z = angle + HEAD.turn;
    const a = angle + HEAD.turn;
    petal.position.set(Math.cos(a) * out, Math.sin(a) * out, depth);
    petals.add(petal);
  }
  kit.deform(petals, (v) => {
    const r = Math.hypot(v.x, v.y);
    v.z += CUP * r * r + 0.003 * Math.sin(7 * Math.atan2(v.y, v.x)) * (r / 0.16);
  });
  head.add(petals);

  const ring = kit.cylinder(CENTRE.ring, CENTRE.ring, 0.022, "purple-shade");
  ring.rotation.x = Math.PI / 2;
  head.add(at(ring, 0, 0, 0.008));
  for (let i = 0; i < CENTRE.stamens; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / CENTRE.stamens;
    const dot = kit.sphere(0.0095, "cream-light", { detail: 0 });
    dot.scale.z = 0.5;
    head.add(at(dot, Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.02));
  }

  const pod = kit.cylinder(CENTRE.pod, CENTRE.pod + 0.006, 0.042, "purple");
  pod.rotation.x = Math.PI / 2;
  head.add(at(pod, 0, 0, 0.02));
  head.add(kit.face({ y: FACE.y, z: 0.0435, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);
  kit.tone(petals, { light: 0.75 });
  return root;
}

function at(object, x, y, z) {
  object.position.set(x, y, z);
  return object;
}
