export const meta = {
  id: "potted-plant",
  name: "Sprout",
  object: "potted plant",
  family: "flower/plant",
  notes: "Sleepy, gentle and content: a stubby terracotta pot with a dotted, rolled rim and a drowsy smile on its front, four fat leaves flopping on top of mossy soil like a messy hairdo, two leaf arms draped over the rim, dozing with a slight sideways lean on rounded clay pot feet.",
};

const LEG_TOP = 0.07;
const LEAN = -0.09;
const POT = { bottom: LEG_TOP, middle: 0.17, top: 0.245, rBottom: 0.112, rMiddle: 0.124, rTop: 0.13 };
const RIM = { low: 0.24, high: 0.292, radius: 0.15, lip: 0.012 };
const FACE = { y: 0.163, spacing: 0.074, size: 0.032, droop: 0.7, roll: -0.06 };
/** The hairdo: [yaw, tilt from upright, length, width, curl] per leaf, sprouting from the soil. */
const LEAVES = [
  [-0.55, 0.6, 0.215, 0.13, 0.55],
  [1.05, 0.7, 0.205, 0.125, 0.65],
  [2.65, 0.5, 0.22, 0.13, 0.45],
  [-2.2, 0.3, 0.235, 0.125, 0.35],
];
const FEET = [
  { side: -1, forward: 0.012, yaw: -0.2 },
  { side: 1, forward: -0.006, yaw: 0.25 },
];

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  for (const { side, forward, yaw } of FEET) {
    const foot = new THREE.Group();
    const toe = kit.sphere(0.056, "terracotta");
    toe.scale.set(1.05, 0.56, 1.28);
    toe.position.set(0, 0.056 * 0.56, 0.018);
    const shaft = kit.cylinder(0.03, 0.036, 0.05, "terracotta");
    shaft.position.y = 0.058;
    foot.add(toe, shaft);
    foot.position.set(side * 0.07, 0, forward);
    foot.rotation.y = yaw;
    root.add(foot);
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  root.add(lean);
  const at = (object, x, y, z = 0) => {
    object.position.set(x, y - LEG_TOP, z);
    return object;
  };

  const pot = new THREE.Group();
  pot.add(at(kit.cylinder(POT.rMiddle, POT.rBottom, POT.middle - POT.bottom, "terracotta"), 0, (POT.bottom + POT.middle) / 2));
  pot.add(at(kit.cylinder(POT.rTop, POT.rMiddle, POT.top - POT.middle, "terracotta"), 0, (POT.middle + POT.top) / 2));
  const band = kit.cylinder(RIM.radius, RIM.radius - 0.006, RIM.high - RIM.low, "terracotta");
  lean.add(kit.jitter(at(band, 0, (RIM.low + RIM.high) / 2)));
  const lip = kit.torus(RIM.radius - 0.004, RIM.lip, "terracotta", { segments: 16, sides: 6 });
  lip.rotation.x = Math.PI / 2;
  pot.add(at(lip, 0, RIM.high));
  lean.add(at(kit.cylinder(RIM.radius - 0.016, RIM.radius - 0.016, 0.014, "green-shade"), 0, RIM.high - 0.002));
  lean.add(kit.jitter(pot));

  const plant = new THREE.Group();
  LEAVES.forEach(([yaw, tilt, length, width, curl], i) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(tilt, yaw, 0, "YXZ");
    pivot.add(kit.leaf(length, width, "green", { curl }));
    plant.add(at(pivot, Math.sin(yaw) * 0.03, RIM.high + 0.004, Math.cos(yaw) * 0.03 - (i === 3 ? 0.01 : 0)));
  });
  for (const side of [-1, 1]) {
    const arm = kit.leaf(0.12, 0.072, "green", { curl: 0.45 });
    arm.rotation.z = side * (Math.PI + 0.38);
    plant.add(at(arm, side * (RIM.radius - 0.012), RIM.high - 0.004, 0.01));
  }
  lean.add(plant);

  const slope = Math.atan((POT.rMiddle - POT.rBottom) / (POT.middle - POT.bottom));
  const radius = POT.rBottom + ((FACE.y - POT.bottom) / (POT.middle - POT.bottom)) * (POT.rMiddle - POT.rBottom);
  const face = kit.face({
    y: FACE.y - LEG_TOP,
    z: radius * Math.cos(Math.PI / style.segments.radial) + 0.002,
    tilt: -slope,
    spacing: FACE.spacing,
    size: FACE.size,
  });
  face.rotation.z = FACE.roll;
  for (const eye of face.children.slice(0, 2)) eye.scale.y = FACE.droop;
  lean.add(face);

  kit.tone(root, { light: 0.6 });
  const grain = { colour: "terracotta-light", density: 0.4, size: 0.005, strength: 0.3 };
  for (const part of [pot, ...root.children.slice(0, 2)]) kit.texture(part, "grain", grain);
  kit.texture(band, "dots", { colour: "cream", size: 0.011, density: 0.13, strength: 0.9 });
  return root;
}
