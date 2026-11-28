export const meta = {
  id: "cathedral-golem",
  name: "Gargle",
  object: "church or chapel stonework",
  family: "church/chapel",
  notes: "Gentle, slow and protective: a rounded golem of stacked cathedral stone courses, a blunt pointed-arch window on its chest, moss cushions on its ledges, short block arms and stubby stone boots.",
};

const LEG_TOP = 0.075;
/** Stone courses, bottom to top; `turn` twists a course off the grid so the joints look hand-laid. */
const COURSES = [
  { low: LEG_TOP, high: 0.16, bottom: 0.138, top: 0.15, turn: 0.09 },
  { low: 0.16, high: 0.3, bottom: 0.163, top: 0.163, turn: 0 },
  { low: 0.3, high: 0.41, bottom: 0.152, top: 0.13, turn: 0 },
  { low: 0.41, high: 0.465, bottom: 0.12, top: 0.075, turn: 0.2 },
];
const FACE = { y: 0.372, spacing: 0.088, roll: 0.05 };
const WINDOW = { halfWidth: 0.04, spring: 0.036, bottom: 0.19, depth: 0.008 };

/** A blunt pointed (equilateral) arch outline: two arcs from the springing line, their tip cut off flat. */
function archShape(THREE, w, spring) {
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  const angles = [0, 20, 40, 54].map((deg) => (deg * Math.PI) / 180);
  for (const t of angles) shape.lineTo(-w + 2 * w * Math.cos(t), spring + 2 * w * Math.sin(t));
  for (const t of angles.reverse()) shape.lineTo(w - 2 * w * Math.cos(t), spring + 2 * w * Math.sin(t));
  return shape;
}

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();
  const facet = (r) => r * Math.cos(Math.PI / style.segments.radial);

  const moss = (r, x, y, z) => {
    const cushion = kit.cylinder(r, r * 1.1, 0.016, "moss");
    cushion.position.set(x, y, z);
    return cushion;
  };

  const body = new THREE.Group();
  for (const side of [-1, 1]) {
    const boot = kit.sphere(0.06, "stone");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.075, 0.06 * 0.55, 0.012);
    const leg = kit.cylinder(0.036, 0.04, LEG_TOP - 0.05, "stone");
    leg.position.set(side * 0.072, 0.05 + (LEG_TOP - 0.05) / 2, 0.006);
    body.add(boot, leg);

    const arm = new THREE.Group();
    const shoulder = kit.box(0.07, 0.1, 0.085, "stone");
    shoulder.position.set(0, -0.045, 0);
    const fist = kit.box(0.085, 0.068, 0.095, "stone");
    fist.position.set(side * 0.006, -0.12, 0.008);
    fist.rotation.y = side * 0.12;
    arm.add(shoulder, fist);
    if (side < 0) arm.add(moss(0.03, 0, 0.012, 0));
    arm.position.set(side * 0.178, 0.29, 0.01);
    arm.rotation.z = side * 0.22;
    body.add(arm);
  }

  for (const { low, high, bottom, top, turn } of COURSES) {
    const course = kit.cylinder(top, bottom, high - low, "stone");
    course.position.y = (low + high) / 2;
    course.rotation.y = turn;
    body.add(course);
  }

  const crown = COURSES[3];
  body.add(moss(0.05, 0.015, crown.high + 0.006, -0.005));
  const hips = COURSES[0];
  const patch = new THREE.Group();
  patch.rotation.y = (-3 * Math.PI) / 4 + hips.turn;
  const lichen = moss(0.034, 0, 0.115, facet((hips.bottom + hips.top) / 2) + 0.004);
  lichen.rotation.x = Math.PI / 2;
  patch.add(lichen);
  body.add(patch);

  const chest = facet(COURSES[1].bottom);
  const glass = kit.mesh(
    new THREE.ExtrudeGeometry(archShape(THREE, WINDOW.halfWidth, WINDOW.spring), { depth: WINDOW.depth, bevelEnabled: false }),
    "sky",
  );
  glass.position.set(0, WINDOW.bottom, chest - WINDOW.depth / 2);
  body.add(glass);
  const archHeight = WINDOW.spring + WINDOW.halfWidth * 2 * Math.sin((54 * Math.PI) / 180);
  const sill = kit.box(WINDOW.halfWidth * 2 + 0.026, 0.016, 0.022, "stone");
  sill.position.set(0, WINDOW.bottom - 0.004, chest);
  body.add(sill);
  const mullion = kit.box(0.014, archHeight - 0.006, 0.012, "stone");
  mullion.position.set(0, WINDOW.bottom + (archHeight - 0.006) / 2, chest + WINDOW.depth / 2);
  body.add(mullion);
  root.add(kit.jitter(body));

  const { low, high, bottom, top } = COURSES[2];
  const radiusAt = bottom - ((FACE.y - low) / (high - low)) * (bottom - top);
  const slope = Math.atan((bottom - top) / (high - low));
  const face = kit.face({ y: FACE.y, z: facet(radiusAt) + 0.002, tilt: slope, spacing: FACE.spacing });
  face.rotation.z = FACE.roll;
  root.add(face);

  return root;
}
