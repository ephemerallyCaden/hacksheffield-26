export const meta = {
  id: "flower-bluebell",
  name: "Belle",
  object: "a bluebell flower",
  family: "flower/plant",
  notes: "Shy and nodding: a chubby violet bell for a head, its hem curled up into six scalloped tips, peeking down; its stem sprouts from a green calyx on the bell's crown and arches over to one side, dangling three smaller bells and a bud like a real woodland bluebell. Leaf hands clasped in front, pigeon-toed leaf feet.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const HEAD = { pivot: [0, 0.452, 0.004], nod: 0.12, roll: 0.06, segments: 30 };
/**
 * The head bell's outline, [radius, y below the crown]: out from the hollow mouth's ceiling, down its inner wall,
 * round the hem and up the outside to the crown. One lathe, so the scalloped hem is part of the bell.
 */
const HEAD_BELL = [
  [0, -0.15],
  [0.09, -0.156],
  [0.122, -0.178],
  [0.128, -0.205],
  [0.139, -0.216],
  [0.146, -0.207],
  [0.137, -0.193],
  [0.128, -0.168],
  [0.124, -0.125],
  [0.119, -0.085],
  [0.112, -0.05],
  [0.099, -0.026],
  [0.077, -0.01],
  [0.042, -0.001],
  [0, 0.004],
];
/** The first row of HEAD_BELL on the bell's outside (the hem's edge). */
const HEAD_OUTSIDE = 5;
/**
 * The hem's six tips: how far they flare out (a share of the radius), and how far (radians) the lip below `pivot`
 * ([radius, y], on the hem's inner wall) turns up and out about it over `band` m, so the curled lip keeps its thickness.
 */
const SCALLOP = { lobes: 6, flare: 0.12, curl: 0.7, pivot: [0.108, -0.165], band: 0.04 };
/** The flat face plate: the front is cut back to the chord at this angle each side of +Z. */
const PLATE = Math.cos((25 * Math.PI) / 180);
const FACE = { y: -0.088, spacing: 0.064, size: 0.029 };
/**
 * The green calyx on the crown, as the arching stem's first rings: [distance along the stem from its start inside
 * the crown, radius]. It stands 4 mm proud of the crown, then narrows to the stem in one piece.
 */
const CALYX = [
  [0, 0.026],
  [0.017, 0.026],
  [0.024, 0.021],
  [0.031, 0.0155],
  [0.04, 0.013],
];

/** The arching stem after it leaves the calyx (it starts along the head's axis), ending at the bud. */
const ARCH = [
  [-0.025, 0.503, -0.002],
  [-0.082, 0.519, -0.013],
  [-0.145, 0.503, -0.022],
  [-0.19, 0.462, -0.025],
  [-0.215, 0.405, -0.021],
  [-0.224, 0.35, -0.016],
];
const ARCH_RADIUS = 0.013;
/** A small bell's outline in units of its length (radius scaled by its hem): hollow mouth, flared hem, waist, neck. */
const SMALL_BELL = [
  [0, -0.62],
  [0.5, -0.66],
  [0.74, -0.9],
  [0.92, -0.98],
  [1.0, -0.92],
  [0.8, -0.84],
  [0.64, -0.6],
  [0.56, -0.3],
  [0.42, -0.08],
];
const PEDICEL = 0.006;
/**
 * [how far along the arch it hangs (0–1), length, hem radius, where its pedicel ends relative to the arch: [x, y, z]].
 * They hang behind, in front of and behind the arch in turn, so they clear it, the head and each other.
 */
const BELLS = [
  [0.55, 0.08, 0.04, [-0.004, -0.032, -0.014]],
  [0.66, 0.07, 0.035, [0.004, -0.032, 0.055]],
  [0.86, 0.06, 0.03, [0.006, -0.028, -0.046]],
];
/** The bud's outline in units of its length (radius scaled by its width), from its tip up to the neck the arch ends in. */
const BUD = [
  [0, -1],
  [0.35, -0.95],
  [0.6, -0.75],
  [0.66, -0.45],
  [0.56, -0.12],
];
const BUD_SIZE = { radius: 0.03, length: 0.046, sink: 0.003 };

/** The stem, from the flat underside of its hip up into the head bell's hollow. */
const STEM = [
  [0, 0.125, -0.003],
  [0.002, 0.15, -0.004],
  [0.007, 0.185, -0.008],
  [0.012, 0.23, -0.013],
  [0.008, 0.322, -0.012],
];
const STEM_RADIUS = 0.031;
const STEM_FORK = 0.84;
/** The hip the legs leave through: its half-width and half-depth, full below `full` and gone into the stem by `top`. */
const HIP = { across: 0.056, front: 0.033, full: 0.137, top: 0.187 };
/** Where the stem flares into the head bell's ceiling, and by how much. */
const STEM_FLARE = { from: 0.284, to: 0.306, by: 0.3 };
const SHOULDER_Y = 0.198;
const LEG_RADIUS = 0.023;
/** Each leg starts inside the hip and ends inside its leaf foot. */
const LEGS = [
  { side: -1, foot: [-0.05, 0.02, -0.004], yaw: 0.32 },
  { side: 1, foot: [0.05, 0.02, -0.004], yaw: -0.32 },
];
/** A leaf arm, [share of its length, half-width, half-thickness]: a round petiole out of the stem, then the blade. */
const ARM_ROWS = [
  [0, 0.0055, 0.0055],
  [0.3, 0.006, 0.0055],
  [0.42, 0.019, 0.006],
  [0.58, 0.028, 0.0065],
  [0.78, 0.022, 0.0055],
  [0.92, 0.011, 0.004],
  [1, 0, 0],
];

/** Shy and nodding: small, slow moves, the bell swaying on its stem and the little bells swinging after it. */
export const motion = { amplitude: 0.85, tempo: 0.9, wobble: 0.3, weight: 1.15 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const vector = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));
  const curve = (points) => new THREE.CatmullRomCurve3(points.map(vector));
  const lathe = (outline, segments, colour, radius = 1, length = 1, phase = 0) =>
    kit.mesh(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r * radius, y * length)), segments, phase), colour);
  /** A tube along `points` whose ring at share t of the way is an ellipse with radii size(t) = [across, front]. */
  const sweep = (points, size, sides, colour) => kit.mesh(sweepGeometry(THREE, points, size, sides), colour);
  const down = new THREE.Vector3(0, -1, 0);
  /** Turns `object`, built hanging down -Y from its origin, to hang along `direction`. */
  const hang = (object, direction) => object.quaternion.setFromUnitVectors(down, direction.clone().normalize());
  /**
   * Regroups `objects` into the rig part `name` under `parent`, pivoting at `pivot` (in root space) with root's axes,
   * so every part bakes and tones as it did, and leaves each object where it was.
   */
  const rig = (name, parent, pivot, objects) => {
    root.updateMatrixWorld(true);
    const part = new THREE.Group();
    part.name = name;
    part.position.copy(pivot);
    root.add(part);
    parent.attach(part);
    for (const object of objects) part.attach(object);
    return part;
  };

  const stem = curve(STEM);
  const stemPoints = stem.getSpacedPoints(13);
  root.add(
    sweep(
      stemPoints,
      (t) => {
        const { y } = stemPoints[Math.round(t * 13)];
        const radius = STEM_RADIUS * (STEM_FORK + (1 - STEM_FORK) * smooth((y - 0.13) / 0.065)) * (1 + STEM_FLARE.by * smooth((y - STEM_FLARE.from) / (STEM_FLARE.to - STEM_FLARE.from)));
        const hip = 1 - smooth((y - HIP.full) / (HIP.top - HIP.full));
        return [radius + (HIP.across - radius) * hip, radius + (HIP.front - radius) * hip];
      },
      8,
      "green",
    ),
  );

  const legs = [];
  for (const { side, foot, yaw } of LEGS) {
    const toes = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const leg = [
      [side * 0.004, 0.172, -0.004],
      [side * 0.014, 0.15, -0.003],
      [side * 0.025, 0.125, -0.003],
      [side * 0.03, 0.09, -0.002],
      [side * 0.038, 0.055, -0.002],
      vector([foot[0] - side * 0.002, 0.028, -0.002]).addScaledVector(toes, -0.004),
      [foot[0], 0.0085, -0.002],
    ];
    const radius = (t) => LEG_RADIUS + 0.002 * (1 - smooth(t / 0.3)) + 0.004 * smooth((t - 0.75) / 0.25);
    const shin = sweep(curve(leg).getSpacedPoints(8), (t) => round(radius(t)), 8, "green");
    root.add(shin);
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
    pivot.position.set(foot[0] - Math.sin(yaw) * 0.04, 0.0074, -0.038);
    pivot.add(kit.leaf(0.11, 0.074, "green", { curl: -0.6 }));
    root.add(pivot);
    legs.push([side, vector(leg[0]), [shin, pivot]]);
  }

  const shoulder = stem.getPoints(200).reduce((best, p) => (Math.abs(p.y - SHOULDER_Y) < Math.abs(best.y - SHOULDER_Y) ? p : best));
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = [[0, 0, 0], [side * 0.03, -0.003, 0.004], [side * 0.05, -0.012, 0.012], [side * 0.07, -0.03, 0.022], [side * 0.08, -0.055, 0.034], [side * 0.076, -0.074, 0.048], [side * 0.064, -0.086, 0.064]];
    const path = curve(arm.map((p) => vector(p).add(shoulder))).getSpacedPoints(10);
    const leaf = sweep(path, (t) => [lerpRows(ARM_ROWS, t, 1), lerpRows(ARM_ROWS, t, 2)], 6, "green");
    root.add(leaf);
    arms.push([side, leaf]);
  }

  const head = new THREE.Group();
  head.position.set(...HEAD.pivot);
  head.rotation.set(HEAD.nod, 0, HEAD.roll);
  root.add(head);
  const bell = lathe(HEAD_BELL, HEAD.segments, "purple", 1, 1, Math.PI / HEAD.segments);
  kit.deform(bell, (v) => {
    const r = Math.hypot(v.x, v.z);
    const plate = r * PLATE;
    if (v.y > -0.17 && v.y < -0.02 && r > 0.095 && v.z > plate) v.z = plate;
    const [pivotR, pivotY] = SCALLOP.pivot;
    const rim = smooth((pivotY - v.y) / SCALLOP.band);
    if (rim > 0) {
      const angle = Math.atan2(v.x, v.z);
      const lobe = ((1 - Math.cos(SCALLOP.lobes * angle)) / 2) ** 1.2;
      const out = Math.hypot(v.x, v.z) * (1 + SCALLOP.flare * lobe * rim) - pivotR;
      const below = v.y - pivotY;
      const turn = SCALLOP.curl * lobe ** 1.5 * rim;
      const radius = pivotR + out * Math.cos(turn) - below * Math.sin(turn);
      v.set(radius * Math.sin(angle), pivotY + out * Math.sin(turn) + below * Math.cos(turn), radius * Math.cos(angle));
    }
  });
  head.add(bell);
  const slope = Math.atan((radiusAt(FACE.y - 0.02) - radiusAt(FACE.y + 0.02)) / 0.04);
  head.add(kit.face({ y: FACE.y, z: radiusAt(FACE.y) * PLATE + 0.002, tilt: slope, spacing: FACE.spacing, size: FACE.size }));

  head.updateMatrix();
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(head.quaternion);
  const crown = new THREE.Vector3(...HEAD.pivot);
  const rise = [-0.012, 0.008, 0.026].map((along) => crown.clone().addScaledVector(axis, along));
  const arch = curve([...rise, ...ARCH]);
  const archLength = arch.getLength();
  const calyxEnd = CALYX[CALYX.length - 1][0];
  const archSteps = Math.ceil((archLength - calyxEnd) / 0.021);
  const archRings = [...CALYX, ...Array.from({ length: archSteps }, (_, i) => [calyxEnd + ((i + 1) * (archLength - calyxEnd)) / archSteps, ARCH_RADIUS])];
  const archPoints = archRings.map(([along]) => arch.getPointAt(Math.min(1, along / archLength)));
  const archStem = sweep(archPoints, (t) => round(archRings[Math.round(t * (archRings.length - 1))][1]), 8, "green");
  root.add(archStem);

  const bells = [];
  BELLS.forEach(([along, length, hem, offset]) => {
    const from = arch.getPointAt(along);
    const [x, y, z] = offset;
    const top = from.clone().add(vector(offset));
    const stalk = curve([from, from.clone().add(vector([x * 0.7, y * 0.3, z * 0.7])), top]);
    const direction = stalk.getTangentAt(1);
    const pedicel = kit.tube([...stalk.getPoints(5), top.clone().addScaledVector(direction, 0.003)], PEDICEL, "green", { segments: 6 });
    root.add(pedicel);
    const neck = (PEDICEL + 0.0005) / hem;
    const small = lathe([...SMALL_BELL, [neck, 0], [0, 0]], 10, "purple", hem, length);
    small.position.copy(top);
    hang(small, direction);
    root.add(small);
    bells.push([from, [pedicel, small]]);
  });

  const end = arch.getPointAt(1);
  const tangent = arch.getTangentAt(1);
  const neck = (ARCH_RADIUS / Math.cos(Math.PI / 8) + 0.0005) / BUD_SIZE.radius;
  const bud = lathe([...BUD, [neck, 0], [0, 0]], 8, "purple", BUD_SIZE.radius, BUD_SIZE.length);
  bud.position.copy(end).addScaledVector(tangent, -BUD_SIZE.sink);
  hang(bud, tangent);
  root.add(bud);

  kit.tone(root);
  kit.tone(head, { light: 0.55, shade: -0.6 });

  const body = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, hip, parts] of legs) rig(side < 0 ? "leg-l" : "leg-r", body, hip, parts);
  for (const [side, leaf] of arms) rig(side < 0 ? "arm-l" : "arm-r", body, shoulder, [leaf]);
  const ceiling = head.localToWorld(new THREE.Vector3(0, HEAD_BELL[0][1], 0));
  const nodding = rig("head", body, ceiling, [head, archStem]);
  bells.forEach(([from, parts], i) => rig(`extra-bell-${i + 1}`, nodding, from, parts));
  rig("extra-bud", nodding, end, [bud]);
  return root;
}

const clamp = (x) => Math.min(1, Math.max(0, x));
/** 0 below 0, 1 above 1, eased between. */
const smooth = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const round = (r) => [r, r];

/** Column `k` of `rows` ([t, …] with t ascending), interpolated at `t`. */
function lerpRows(rows, t, k) {
  for (let i = 1; i < rows.length; i++) {
    if (t <= rows[i][0]) return rows[i - 1][k] + ((t - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])) * (rows[i][k] - rows[i - 1][k]);
  }
  return rows[rows.length - 1][k];
}

/**
 * A faceted tube along `points` (Vector3s), `sides` facets round, like kit.tube but with ring i an ellipse of radii
 * size(i / (n - 1)) = [across, front], so it can taper; a ring of radius 0 closes it to a point. Rings are carried
 * along without twisting from a flat facet towards +Z, and open ends get flat caps.
 */
function sweepGeometry(THREE, points, size, sides) {
  const last = points.length - 1;
  const tangents = points.map((_, i) => points[Math.min(last, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize());
  const front = new THREE.Vector3(0, 0, 1);
  if (Math.abs(front.dot(tangents[0])) > 0.999) front.set(0, 1, 0);
  const turn = new THREE.Quaternion();
  const rings = points.map((centre, i) => {
    if (i > 0) front.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
    front.addScaledVector(tangents[i], -front.dot(tangents[i])).normalize();
    const across = new THREE.Vector3().crossVectors(front, tangents[i]);
    const [a, f] = size(i / last);
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
      return centre.clone().addScaledVector(across, a * Math.cos(angle)).addScaledVector(front, f * Math.sin(angle));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i < last; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
      triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
    }
  }
  for (let j = 1; j + 1 < sides; j++) {
    triangle(rings[0][0], rings[0][j + 1], rings[0][j]);
    triangle(rings[last][0], rings[last][j], rings[last][j + 1]);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/** The outside of the head bell's radius at `y` below its crown, between the outline's rows. */
function radiusAt(y) {
  for (let i = HEAD_OUTSIDE + 1; i < HEAD_BELL.length; i++) {
    const [r0, y0] = HEAD_BELL[i - 1];
    const [r1, y1] = HEAD_BELL[i];
    if (y >= y0 && y <= y1) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return 0;
}
