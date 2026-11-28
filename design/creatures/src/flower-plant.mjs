export const meta = {
  id: "flower-plant",
  name: "Bloom",
  object: "flower or plant",
  family: "flower/plant",
  notes: "Sunny, shy and bouncy: one big chunky flower with five fat pink petals around a cream centre where the face sits, its head tipped shyly, on a short thick stem with two leaves and white boots.",
};

const LEG_TOP = 0.075;
const STEM = { bottom: LEG_TOP, top: 0.25, radiusBottom: 0.055, radiusTop: 0.038 };
const HEAD = { y: 0.322, roll: 0.08 };
const PETAL = { r: 0.078, scale: [0.8, 1, 0.5], distance: 0.1, z: -0.012 };
const CENTRE = { front: 0.08, back: 0.09, depth: 0.045, z: 0.018 };
const LEAVES = [
  { side: -1, y: 0.085, tilt: 0.8, yaw: 0.6 },
  { side: 1, y: 0.095, tilt: 0.7, yaw: 0.6 },
];

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

  for (const [side, forward] of [
    [-1, 0.03],
    [1, 0],
  ]) {
    const boot = kit.sphere(0.054, "white");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.058, 0.054 * 0.55, forward);
    const legHeight = LEG_TOP + 0.005 - 0.045;
    const leg = kit.mesh(new THREE.CylinderGeometry(0.024, 0.027, legHeight, 8, 1, true), "white");
    leg.position.set(side * 0.026, 0.045 + legHeight / 2, forward * 0.5);
    root.add(boot, leg);
  }

  const plant = new THREE.Group();
  const stem = kit.cylinder(STEM.radiusTop, STEM.radiusBottom, STEM.top - STEM.bottom, "leaf");
  stem.position.y = (STEM.bottom + STEM.top) / 2;
  plant.add(stem);

  for (const { side, y, tilt, yaw } of LEAVES) {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    pivot.rotation.set(0, yaw, -side * tilt, "YXZ");
    const leaf = kit.cylinder(0.018, 0.052, 0.15, "leaf");
    leaf.scale.z = 0.32;
    leaf.rotation.y = -side * 0.6;
    leaf.position.y = 0.075;
    pivot.add(leaf);
    plant.add(pivot);
  }

  const head = new THREE.Group();
  head.position.y = HEAD.y;
  head.rotation.z = HEAD.roll;
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const petal = kit.sphere(PETAL.r, "pink");
    petal.scale.set(...PETAL.scale);
    petal.rotation.z = angle - Math.PI / 2;
    petal.position.set(Math.cos(angle) * PETAL.distance, Math.sin(angle) * PETAL.distance, PETAL.z);
    head.add(petal);
  }
  const centre = kit.cylinder(CENTRE.front, CENTRE.back, CENTRE.depth, "cream");
  centre.rotation.x = Math.PI / 2;
  centre.position.z = CENTRE.z;
  head.add(centre);
  plant.add(head);
  root.add(kit.jitter(plant));

  const face = kit.face({ y: 0.012, z: CENTRE.z + CENTRE.depth / 2 + 0.002, spacing: 0.08 });
  head.add(face);

  return root;
}
