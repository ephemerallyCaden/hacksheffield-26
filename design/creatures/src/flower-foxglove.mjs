export const meta = {
  id: "flower-foxglove",
  name: "Foxy",
  object: "a foxglove flower",
  family: "flower/plant",
  notes: "Graceful and curious: a tall, gently nodding spire of pink tubular bells that get smaller towards a tip of closed buds, the bigger bells' dark throats holding two big pale dots. Foxy peeks out of the biggest bell at the bottom, face tipped up, one leaf arm reaching up beside it, on a short thick stem that splits into two leaf feet.",
};

const LEG_TOP = 0.095;
const LEAN = 0.05;
const STEM = { radius: 0.034, points: [[0, 0.08, 0], [0, 0.13, -0.012], [0, 0.19, -0.03]] };
const LEGS = { radius: 0.025, top: [0, 0.1, 0], knee: [0.026, 0.056, -0.004], foot: [0.048, 0.02, 0.002] };
const FEET = { length: 0.13, width: 0.09, curl: -0.35, yaw: 0.5, x: 0.048, z: -0.008 };
const ARMS = [
  { side: 1, raise: 0.85, swing: -0.15, length: 0.11, width: 0.066, curl: 0.6 },
  { side: -1, raise: -0.25, swing: 0.3, length: 0.098, width: 0.062, curl: 0.45 },
];
const ARM_ROOT = { y: 0.14, x: 0.026, z: -0.02 };
/** The spire's own stem, bottom to top, nodding towards +X at the tip. */
const SPIRE = { radius: 0.012, points: [[0, 0.17, -0.035], [0, 0.3, -0.036], [0.003, 0.39, -0.032], [0.012, 0.45, -0.027], [0.022, 0.485, -0.022]] };
const NOD = { from: 0.28, bend: 0.35 };
/** A bell's outside, back to lip, as [radius, length] fractions; the lip turns in to the throat. */
const BELL = [
  [0, 0],
  [0.55, 0.1],
  [0.78, 0.7],
  [1, 1],
  [0.84, 0.99],
];
const THROAT = [
  [0.84, 0.99],
  [0.58, 0.75],
  [0, 0.62],
];
/** The face bell: its throat stops at a flat pale plate set just inside the lip. */
const PLATE = 0.74;
const PLATE_DEPTH = 0.9;
const FACE_BELL = { y: 0.235, z: -0.04, r: 0.085, length: 0.122, yaw: 0.12, droop: -0.07 };
/** The spire's other bells: [height on the stem, yaw, droop, mouth radius, length, dotted]. */
const BELLS = [
  [0.3, -1.0, 0.4, 0.047, 0.105, true],
  [0.305, 1.05, 0.4, 0.047, 0.105, true],
  [0.3, Math.PI, 0.4, 0.047, 0.105, false],
  [0.355, -2.1, 0.42, 0.042, 0.095, false],
  [0.36, 2.05, 0.42, 0.042, 0.095, false],
  [0.37, 0.05, 0.35, 0.042, 0.095, true],
  [0.405, -1.0, 0.45, 0.036, 0.08, true],
  [0.41, 1.1, 0.45, 0.036, 0.08, true],
  [0.405, Math.PI, 0.45, 0.036, 0.08, false],
  [0.44, -2.0, 0.5, 0.03, 0.065, false],
  [0.445, 2.0, 0.5, 0.03, 0.065, false],
];
/** Closed buds at the tip: [height, yaw, tilt from upright, radius, length, colour]. */
const BUDS = [
  [0.455, 0.3, 0.75, 0.018, 0.042, "pink"],
  [0.465, -2.6, 0.65, 0.016, 0.038, "pink"],
  [0.478, 0.9, 0.3, 0.014, 0.034, "green"],
];
/** Two pale dots on the lower inside of a throat: [angle from straight down, depth along the bell, radius fraction]. */
const DOTS = [
  [0.3, 0.95, 0.22],
  [-0.25, 0.84, 0.19],
];
const DOT_MINIMUM = 0.008;
const FACE = { y: -0.008, spacing: 0.068, size: 0.028 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const lathe = (profile, radius, length, segments, colour) =>
    kit.mesh(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r * radius, h * length)), segments, Math.PI / segments), colour);
  const curve = (points, count) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints(count);

  /** Lays a lathe part along its group's +Z, so a bell's back is at the group's origin and its mouth faces +Z. */
  const along = (part, group) => {
    part.rotation.x = Math.PI / 2;
    group.add(part);
    return part;
  };
  const stemPoint = (y) => {
    const points = SPIRE.points;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i], points[i + 1]];
      if (y <= b[1] || i + 2 === points.length) {
        const t = (y - a[1]) / (b[1] - a[1]);
        return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
      }
    }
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
  body.add(kit.tube(curve(STEM.points, 3), STEM.radius, "green"));

  for (const { side, raise, swing, length, width, curl } of ARMS) {
    const arm = kit.leaf(length, width, "green", { curl });
    arm.position.set(side * ARM_ROOT.x, ARM_ROOT.y, ARM_ROOT.z);
    arm.rotation.set(0, -side * swing, -side * (Math.PI / 2 - raise));
    body.add(arm);
  }

  const spire = new THREE.Group();
  body.add(spire);
  spire.add(kit.tube(curve(SPIRE.points, 5), SPIRE.radius, "green", { segments: 6 }));

  const faceBell = new THREE.Group();
  faceBell.position.set(0, FACE_BELL.y, FACE_BELL.z);
  faceBell.rotation.set(FACE_BELL.droop, FACE_BELL.yaw, 0, "YXZ");
  along(lathe(BELL, FACE_BELL.r, FACE_BELL.length, 8, "pink"), faceBell);
  along(lathe([[0.84, 0.99], [PLATE, PLATE_DEPTH]], FACE_BELL.r, FACE_BELL.length, 8, "pink-shade"), faceBell);
  along(lathe([[PLATE, PLATE_DEPTH], [0, PLATE_DEPTH]], FACE_BELL.r, FACE_BELL.length, 8, "pink-light"), faceBell);
  faceBell.add(kit.face({ y: FACE.y, z: PLATE_DEPTH * FACE_BELL.length + 0.0015, spacing: FACE.spacing, size: FACE.size }));
  spire.add(faceBell);

  for (const [y, yaw, droop, radius, length, dotted] of BELLS) {
    const group = new THREE.Group();
    group.position.set(...stemPoint(y));
    group.rotation.set(droop, yaw, 0, "YXZ");
    along(lathe(BELL, radius, length, 6, "pink"), group);
    along(lathe(THROAT, radius, length, 6, "pink-shade"), group);
    if (dotted) {
      for (const [angle, depth, size] of DOTS) {
        const dot = kit.sphere(Math.max(DOT_MINIMUM, size * radius), "pink-light", { detail: 0 });
        const across = (0.6 + 0.5 * (depth - 0.75)) * radius;
        dot.position.set(across * Math.sin(angle), -across * Math.cos(angle), depth * length);
        dot.scale.set(1, 0.7, 1);
        group.add(dot);
      }
    }
    spire.add(group);
  }

  for (const [y, yaw, tilt, radius, length, colour] of BUDS) {
    const bud = lathe([[0, 0], [0.7, 0.2], [1, 0.55], [0.6, 0.88], [0, 1]], radius, length, 6, colour);
    const group = new THREE.Group();
    group.position.set(...stemPoint(y));
    group.rotation.set(0, yaw, tilt, "YXZ");
    group.add(bud);
    spire.add(group);
  }

  kit.deform(spire, (v) => {
    const above = Math.max(0, v.y - NOD.from);
    v.x += NOD.bend * above * above;
  });

  kit.jitter(root);
  kit.tone(root);
  kit.tone(spire, { light: 0.7 });
  return root;
}
