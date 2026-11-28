export const meta = {
  id: "traffic-cone",
  name: "Coney",
  object: "traffic cone",
  family: "street furniture",
  notes: "Clumsy and cheery: a stubby rounded cone leaning as if about to trip, white boots, a slightly lopsided face on the lower band.",
};

const LEG_TOP = 0.075;
const SKIRT = { radius: 0.148, height: 0.032 };
const BODY = { bottom: LEG_TOP + SKIRT.height, height: 0.35, radiusBottom: 0.135, radiusTop: 0.038 };
const BANDS = [
  { low: 0.155, high: 0.258 },
  { low: 0.335, high: 0.37 },
];
const FACE = { y: 0.218, spacing: 0.078, roll: 0.085 };
const LEAN = -0.14;

/** The body's radius at height y (a straight frustum). */
const radiusAt = (y) =>
  BODY.radiusBottom - ((y - BODY.bottom) / BODY.height) * (BODY.radiusBottom - BODY.radiusTop);

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  for (const [side, forward] of [
    [-1, 0.034],
    [1, 0],
  ]) {
    const boot = kit.sphere(0.054, "white");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.074, 0.054 * 0.55, forward);
    const leg = kit.cylinder(0.031, 0.034, LEG_TOP - 0.045, "white");
    leg.position.set(side * 0.07, 0.045 + (LEG_TOP - 0.045) / 2, forward * 0.5);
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
  shell.add(at(kit.cylinder(SKIRT.radius, SKIRT.radius + 0.004, SKIRT.height, "orange"), LEG_TOP + SKIRT.height / 2));
  shell.add(at(kit.cylinder(BODY.radiusTop, BODY.radiusBottom, BODY.height, "orange"), BODY.bottom + BODY.height / 2));
  shell.add(at(kit.sphere(BODY.radiusTop + 0.002, "orange"), BODY.bottom + BODY.height));
  for (const { low, high } of BANDS) {
    const band = kit.cylinder(radiusAt(high) + 0.003, radiusAt(low) + 0.003, high - low, "cream");
    shell.add(at(band, (low + high) / 2));
  }
  lean.add(kit.jitter(shell));

  const facetDepth = (radiusAt(FACE.y) + 0.003) * Math.cos(Math.PI / style.segments.radial);
  const slope = Math.atan((BODY.radiusBottom - BODY.radiusTop) / BODY.height);
  const face = kit.face({ y: FACE.y - LEG_TOP, z: facetDepth + 0.002, tilt: slope, spacing: FACE.spacing });
  face.rotation.z = FACE.roll;
  lean.add(face);

  return root;
}
