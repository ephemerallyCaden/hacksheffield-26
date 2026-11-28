export const meta = {
  id: "potted-plant",
  name: "Sprout",
  object: "potted plant",
  family: "flower/plant",
  notes: "Sleepy, gentle and content: a stubby terracotta pot with a drowsy face on its front, four fat leaves on top like a messy hairdo, dozing with a slight sideways lean on white boots.",
};

const LEG_TOP = 0.075;
const LEAN = -0.09;
const POT = { bottom: LEG_TOP, height: 0.185, radiusBottom: 0.115, radiusTop: 0.14 };
const RIM = { low: 0.245, high: 0.3, radius: 0.156 };
const FACE = { y: 0.195, spacing: 0.075, size: 0.036, droop: 0.65 };
const LEAVES = [
  { yaw: -0.6, tilt: 0.9, length: 0.95, colour: "leaf" },
  { yaw: 1.5, tilt: 0.85, length: 1.0, colour: "leaf" },
  { yaw: -2.2, tilt: 0.7, length: 1.05, colour: "leaf" },
  { yaw: 2.6, tilt: 0.3, length: 1.15, colour: "moss" },
];

/** The pot's radius at height y (a straight frustum, wider at the top). */
const radiusAt = (y) =>
  POT.radiusBottom + ((y - POT.bottom) / POT.height) * (POT.radiusTop - POT.radiusBottom);

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  for (const side of [-1, 1]) {
    const boot = kit.sphere(0.054, "white");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.074, 0.054 * 0.55, 0);
    const leg = kit.cylinder(0.031, 0.034, LEG_TOP - 0.045, "white");
    leg.position.set(side * 0.07, 0.045 + (LEG_TOP - 0.045) / 2, 0);
    root.add(boot, leg);
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  root.add(lean);
  const at = (object, y) => {
    object.position.y = y - LEG_TOP;
    return object;
  };

  const shell = new THREE.Group();
  shell.add(at(kit.cylinder(POT.radiusTop, POT.radiusBottom, POT.height, "terracotta"), POT.bottom + POT.height / 2));
  shell.add(at(kit.cylinder(RIM.radius, RIM.radius - 0.005, RIM.high - RIM.low, "terracotta"), (RIM.low + RIM.high) / 2));
  shell.add(at(kit.cylinder(RIM.radius - 0.022, RIM.radius - 0.016, 0.012, "moss"), RIM.high + 0.002));

  for (const { yaw, tilt, length, colour } of LEAVES) {
    const pivot = new THREE.Group();
    pivot.rotation.set(tilt, yaw, 0, "YXZ");
    const leaf = kit.sphere(0.1, colour);
    leaf.scale.set(0.8, length, 0.3);
    leaf.position.y = 0.09 * length;
    pivot.add(leaf);
    pivot.position.set(Math.sin(yaw) * 0.035, 0, Math.cos(yaw) * 0.035);
    shell.add(at(pivot, RIM.high));
  }
  lean.add(kit.jitter(shell));

  const slope = Math.atan((POT.radiusTop - POT.radiusBottom) / POT.height);
  const facetDepth = radiusAt(FACE.y) * Math.cos(Math.PI / style.segments.radial);
  const face = kit.face({ y: FACE.y - LEG_TOP, z: facetDepth + 0.002, tilt: -slope, spacing: FACE.spacing, size: FACE.size });
  for (const eye of face.children.slice(0, 2)) eye.scale.y = FACE.droop;
  lean.add(face);

  return root;
}
