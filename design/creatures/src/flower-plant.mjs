export const meta = {
  id: "flower-plant",
  name: "Bloom",
  object: "flower or plant",
  family: "flower/plant",
  notes: "Sunny, shy and bouncy: one big chunky red flower, two layers of fat rounded petals around a stepped cream centre where the face sits, its head tipped shyly, on a short thick bouncy stem that splits into three leaf feet and sprouts two leaf arms.",
};

const STEM = { radius: 0.03, top: 0.3, back: -0.035 };
const HEAD = { y: 0.34, z: 0.0, roll: 0.09, lift: -0.08 };
const OUTER = { r: 0.066, scale: [0.84, 1.05, 0.48], distance: 0.094, z: -0.022 };
const INNER = { r: 0.048, scale: [0.85, 1, 0.5], distance: 0.074, z: -0.004 };
const CENTRE = { back: 0.085, front: 0.078, depth: 0.03, z: 0.006 };
const BOSS = { back: 0.07, front: 0.06, depth: 0.012 };
const FACE = { y: 0.012, spacing: 0.072, size: 0.03, roll: -0.04 };
/** Soft painterly grain, in a lighter tone of each part's own hue. */
const grain = (colour) => ({ colour, size: 0.004, density: 0.3, strength: 0.3 });
const FEET = [-0.95, 0.95, Math.PI].map((yaw) => ({ yaw, length: 0.13, width: 0.095, curl: -0.9 }));
const ARMS = [
  { side: -1, y: 0.105, out: 1.3, curl: 0.6 },
  { side: 1, y: 0.125, out: 1.05, curl: 0.75 },
];

/** Moves `object` so its lowest point sits on y = 0 and whatever touches the ground is centred on X/Z. */
function ground(THREE, object) {
  object.updateMatrixWorld(true);
  const points = [];
  object.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
  });
  const low = Math.min(...points.map((p) => p.y));
  const footprint = new THREE.Box3();
  for (const p of points) if (p.y <= low + 0.004) footprint.expandByPoint(p);
  const centre = footprint.getCenter(new THREE.Vector3());
  object.position.set(object.position.x - centre.x, object.position.y - low, object.position.z - centre.z);
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const plant = new THREE.Group();
  root.add(plant);

  for (const { yaw, length, width, curl } of FEET) {
    const pivot = new THREE.Group();
    pivot.position.y = 0.012;
    pivot.rotation.y = yaw;
    const foot = kit.leaf(length * (yaw === Math.PI ? 0.8 : 1), width, "green", { curl });
    foot.rotation.x = Math.PI / 2;
    pivot.add(foot);
    plant.add(pivot);
  }

  const spine = [
    [0, 0.005, 0],
    [0.01, 0.1, 0.006],
    [-0.006, 0.2, -0.008],
    [0, STEM.top, STEM.back],
  ].map((p) => new THREE.Vector3(...p));
  plant.add(kit.tube(new THREE.CatmullRomCurve3(spine).getPoints(6), STEM.radius, "green"));

  for (const { side, y, out, curl } of ARMS) {
    const pivot = new THREE.Group();
    pivot.position.set(side * STEM.radius * 0.6, y, 0.004);
    pivot.rotation.set(0, side * 0.35, -side * out, "YXZ");
    pivot.add(kit.leaf(0.135, 0.074, "green", { curl }));
    plant.add(pivot);
  }

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(HEAD.lift, 0, HEAD.roll);
  const petal = ({ r, scale, distance, z }, angle, wobble) => {
    const pivot = new THREE.Group();
    pivot.rotation.z = angle;
    const part = kit.sphere(r * wobble, "red");
    part.scale.set(...scale);
    part.position.set(0, distance, z);
    pivot.add(part);
    head.add(pivot);
  };
  for (let i = 0; i < 5; i++) {
    petal(OUTER, (i * 2 * Math.PI) / 5, 0.95 + 0.1 * kit.random());
    petal(INNER, ((i + 0.5) * 2 * Math.PI) / 5, 0.95 + 0.1 * kit.random());
  }
  const centre = new THREE.Group();
  const disc = kit.cylinder(CENTRE.front, CENTRE.back, CENTRE.depth, "cream");
  disc.position.y = CENTRE.z;
  const boss = kit.cylinder(BOSS.front, BOSS.back, BOSS.depth, "cream");
  boss.position.y = CENTRE.z + CENTRE.depth / 2 + BOSS.depth / 2;
  centre.add(disc, boss);
  centre.rotation.x = Math.PI / 2;
  kit.texture(plant, "grain", grain("green-light"));
  kit.texture(head, "grain", grain("red-light"));
  kit.texture(centre, "grain", grain("yellow-light"));
  head.add(centre);
  plant.add(head);

  kit.jitter(plant);
  kit.tone(plant, { light: 0.6 });

  const front = CENTRE.z + CENTRE.depth / 2 + BOSS.depth;
  const face = kit.face({ y: FACE.y, z: front + 0.002, spacing: FACE.spacing, size: FACE.size });
  face.rotation.z = FACE.roll;
  head.add(face);

  ground(THREE, plant);
  return root;
}
