export const meta = {
  id: "flower-daffodil",
  name: "Daffy",
  object: "a daffodil flower",
  family: "flower/plant",
  notes: "Cheerful and bright: a big six-petal daffodil head of fat pale-yellow petals around a forward-facing orange trumpet with a frilly rim, beaming out of the trumpet with its chin up, on a short thick green stem that splits into two leaf feet, one leaf arm waving hello.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const HEAD = { y: 0.325, z: 0.04, tilt: 0.12, roll: 0.07 };
const PETAL = { base: 0.03, length: 0.124, width: 0.12, curl: -0.18 };
/** The corona as one lathe, [radius, z] in head space: up the cup from inside the receptacle, round the rolled lip and down into the face recess. */
const CORONA = [
  [0.044, -0.03],
  [0.05, 0.02],
  [0.058, 0.05],
  [0.07, 0.078],
  [0.08, 0.088],
  [0.0875, 0.095],
  [0.09, 0.1005],
  [0.087, 0.105],
  [0.079, 0.1055],
  [0.072, 0.102],
  [0.067, 0.095],
  [0.064, 0.086],
];
/** The lip's frill: lobes round the rim, how far each waves out (a share of the radius) and forwards (m), faded in between two radii. */
const FRILL = { lobes: 6, segments: 24, out: 0.07, forward: 0.005, from: 0.07, to: 0.086 };
/** The face sits on a yellow plate at the recess floor, `front` its front in head space, the dots `proud` of it. */
const FACE = { y: 0.008, spacing: 0.074, size: 0.031, plate: 0.07, front: 0.089, proud: 0.004 };
/**
 * The stem, hip and receptacle are one tube: it swells into the hip at the bottom, rises leaning `lean` radians back,
 * bends forward over an arc of radius `bend` and runs along the head's axis into the back of the flower, in `points`
 * evenly spaced rings.
 */
const STEM = { radius: 0.034, sides: 12, bend: 0.052, lean: -0.12, points: 24 };
/** The node where the leaf arms sprout: the stem swells by `swell` between heights `from` and `to`. */
const NODE = { from: 0.112, to: 0.168, swell: 0.003 };
/**
 * The hip, the stem's foot that the legs grow out of: [y, half-width, half-depth] from its closed bottom up into the
 * stem. Below `square.until` it is a squared-off oval round both shins (its diagonals pushed out by `square.by`), so its
 * sides run straight on into the outsides of the shins and its front into theirs; it is round again by `square.round`.
 */
const HIP = {
  z: -0.045,
  square: { by: 0.12, until: 0.07, round: 0.104 },
  rings: [
    [0.045, 0, 0],
    [0.049, 0.024, 0.009],
    [0.053, 0.038, 0.0175],
    [0.058, 0.0465, 0.0235],
    [0.065, 0.0475, 0.0275],
    [0.074, 0.0465, 0.0315],
    [0.084, 0.044, 0.0335],
    [0.095, 0.039, 0.035],
    [0.106, 0.035, 0.035],
  ],
};
/** The receptacle, where the stem swells behind the flower to hold the petals and the corona: [head-space z, radius]. Its cap sits behind every petal. */
const RECEPTACLE = [
  [-0.062, STEM.radius],
  [-0.048, 0.04],
  [-0.034, 0.046],
  [-0.022, 0.052],
];
/** The right leg (the left mirrors it), relative to the hip: from deep inside the hip down out of its underside, round the heel and along the ground to a toe that curls up. */
const LEG_PATH = [
  [0.005, 0.086, 0],
  [0.023, 0.05, 0],
  [0.042, 0.026, 0],
  [0.05, 0.012, 0.008],
  [0.058, 0.0068, 0.038],
  [0.068, 0.0068, 0.078],
  [0.08, 0.014, 0.118],
];
/** The leg's cross-section along it, [share of its length, half-width, half-thickness]: a round shin, tapered where it is hidden in the hip, that flattens into a leaf blade with a blunt tip. */
const LEG_SECTION = [
  [0, 0.019, 0.019],
  [0.2, 0.024, 0.024],
  [0.31, 0.021, 0.021],
  [0.42, 0.023, 0.015],
  [0.51, 0.03, 0.009],
  [0.63, 0.036, 0.0072],
  [0.76, 0.032, 0.0064],
  [0.89, 0.019, 0.0052],
  [0.96, 0.009, 0.0042],
  [1, 0, 0],
];
/** Each leg is one tube from inside the hip to the toe, swept from the toe so its leaf blade lies flat on the ground. */
const LEG = { rings: 18, sides: 10 };
/** [side, height up the stem, angle from straight up, length, width, curl]: the left arm hangs, the right one waves. */
const ARMS = [
  [-1, 0.13, 2.0, 0.104, 0.07, 0.45],
  [1, 0.14, 0.95, 0.108, 0.072, 0.5],
];
/** How far out from the stem's centre line each arm's root sits, just inside the stem's surface. */
const ARM_ROOT = 0.031;
/**
 * Each leaf arm is one tube: a round stalk from deep in the stem that flares into a curled blade. [share of the arm's
 * length from its root (negative inside the stem), half-width as a share of half the width, half-thickness in m].
 */
const ARM_SECTION = [
  [-0.2, 0.26, 0.009],
  [0.1, 0.26, 0.009],
  [0.18, 0.5, 0.0078],
  [0.27, 0.8, 0.0072],
  [0.37, 1, 0.007],
  [0.47, 0.98, 0.0068],
  [0.56, 0.93, 0.0066],
  [0.65, 0.86, 0.0064],
  [0.73, 0.78, 0.0062],
  [0.82, 0.62, 0.0058],
  [0.9, 0.42, 0.0052],
  [0.96, 0.22, 0.0044],
  [1, 0, 0],
];
/** Facets round each arm, so its stalk reads round. */
const ARM = { sides: 8 };

/** Cheerful: a big chin-up bounce with a waggle to the trumpet. */
export const motion = { amplitude: 1.15, tempo: 1.05, wobble: 0.5, weight: 1.05 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const v3 = (p) => new THREE.Vector3(...p);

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

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(-HEAD.tilt, 0, HEAD.roll);
  root.add(head);

  const axis = new THREE.Vector3(0, 0, 1).applyEuler(head.rotation);
  const onAxis = (s) => head.position.clone().addScaledVector(axis, s);
  const neckStart = onAxis(RECEPTACLE[0][0]);
  const bendCentre = neckStart.clone().addScaledVector(new THREE.Vector3(0, -axis.z, axis.y), STEM.bend);
  const bend = [STEM.lean, 0.25, 0.7, 1.15].map((a) => bendCentre.clone().add(new THREE.Vector3(0, Math.sin(a), -Math.cos(a)).multiplyScalar(STEM.bend)));
  const hipTop = v3([0, HIP.rings[HIP.rings.length - 1][0], HIP.z]);
  const stemCurve = new THREE.CatmullRomCurve3([
    hipTop,
    v3([0, 0.16, HIP.z - 0.004]),
    v3([0, 0.215, (HIP.z + bend[0].z) / 2 - 0.004]),
    ...bend,
    neckStart,
    onAxis(RECEPTACLE[1][0]),
  ]);
  const stemPoints = stemCurve.getSpacedPoints(STEM.points);
  const sAt = (p) => p.clone().sub(head.position).dot(axis);
  const stemPath = [
    ...HIP.rings.slice(0, -1).map(([y]) => v3([0, y, HIP.z])),
    ...stemPoints,
    ...RECEPTACLE.slice(2).map(([s]) => onAxis(s)),
  ];
  const square = (y) => HIP.square.by * (1 - smoothstep(HIP.square.until, HIP.square.round, y));
  const node = (y) => NODE.swell * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - NODE.from) / (NODE.to - NODE.from)))) ** 2;
  const stemSizes = [
    ...HIP.rings.slice(0, -1).map(([y, across, front]) => [across, front, square(y)]),
    ...stemPoints.map((p, i) => {
      const r = i === 0 ? HIP.rings[HIP.rings.length - 1][1] : sAt(p) > RECEPTACLE[0][0] ? lerpRows(RECEPTACLE, sAt(p), 1) : STEM.radius + node(p.y);
      return [r, r];
    }),
    ...RECEPTACLE.slice(2).map(([, r]) => [r, r]),
  ];
  const neck = stemPath.findLastIndex((p) => sAt(p) <= RECEPTACLE[0][0]);
  root.add(kit.mesh(sweep(THREE, stemPath, stemSizes, STEM.sides, undefined, 0, neck), "green"));
  const receptacle = kit.mesh(sweep(THREE, stemPath, stemSizes, STEM.sides, undefined, neck), "green");
  root.add(receptacle);

  const legs = [];
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(LEG_PATH.map(([x, y, z]) => v3([side * x, y, HIP.z + z])));
    const points = curve.getSpacedPoints(LEG.rings).reverse();
    const sizes = points.map((_, i) => {
      const u = 1 - i / LEG.rings;
      return [lerpRows(LEG_SECTION, u, 1), lerpRows(LEG_SECTION, u, 2)];
    });
    const geometry = sweep(THREE, points, sizes, LEG.sides, new THREE.Vector3(0, 1, 0));
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) if (position.getY(i) < 0) position.setY(i, 0);
    const leg = kit.mesh(geometry, "green");
    root.add(leg);
    legs.push([side, leg]);
  }

  const arms = [];
  for (const [side, y, angle, length, width, curl] of ARMS) {
    const along = (t) =>
      t <= 0 ? v3([0, length * t, 0]) : v3([0, (length / curl) * Math.sin(curl * t), (length / curl) * (1 - Math.cos(curl * t))]);
    const geometry = sweep(
      THREE,
      ARM_SECTION.map(([t]) => along(t)),
      ARM_SECTION.map(([, w, f]) => [(width / 2) * w, f]),
      ARM.sides,
    );
    const arm = kit.mesh(geometry, "green");
    arm.rotation.set(0, -side * 0.35, -side * angle, "YXZ");
    const stem = stemAt(stemPoints, y);
    arm.position.set(side * ARM_ROOT, y, stem.z);
    root.add(arm);
    arms.push([side, arm]);
  }

  const petals = [];
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    const petal = kit.leaf(PETAL.length * (inner ? 0.94 : 1), PETAL.width * (inner ? 0.92 : 1), "yellow", { curl: PETAL.curl });
    const pivot = new THREE.Group();
    pivot.rotation.z = (i * Math.PI) / 3;
    petal.position.set(0, PETAL.base, inner ? -0.001 : -0.016);
    pivot.add(petal);
    head.add(pivot);
    petals.push(pivot);
  }

  const corona = kit.mesh(new THREE.LatheGeometry(CORONA.map(([r, z]) => new THREE.Vector2(r, z)), FRILL.segments).rotateX(Math.PI / 2), "orange");
  kit.deform(corona, (v) => {
    const lobe = Math.cos(FRILL.lobes * (Math.atan2(v.y, v.x) - Math.PI / 2)) * smoothstep(FRILL.from, FRILL.to, Math.hypot(v.x, v.y));
    v.x *= 1 + FRILL.out * lobe;
    v.y *= 1 + FRILL.out * lobe;
    v.z += FRILL.forward * lobe;
  });
  head.add(corona);

  const plate = kit.cylinder(FACE.plate, FACE.plate, 0.006, "yellow", { segments: FRILL.segments });
  plate.rotation.x = Math.PI / 2;
  plate.position.z = FACE.front - 0.003;
  head.add(plate);

  // kit.face's eyes are detail-0 icosahedra at half depth, whose front vertex sits 0.851 of the radius out.
  const eyeDepth = (FACE.size / 2) * 0.5 * 0.851;
  head.add(kit.face({ y: FACE.y, z: FACE.front + FACE.proud - eyeDepth, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);

  const body = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, leg] of legs) rig(side < 0 ? "leg-l" : "leg-r", body, v3([side * LEG_PATH[0][0], LEG_PATH[0][1], HIP.z]), [leg]);
  for (const [side, arm] of arms) rig(side < 0 ? "arm-l" : "arm-r", body, arm.position.clone(), [arm]);
  const flower = rig("head", body, stemPath[neck], [head, receptacle]);
  rig("extra-petals", flower, head.getWorldPosition(new THREE.Vector3()), petals);
  return root;
}

/** Column `k` of `rows` ([t, …] with t ascending), interpolated at `t` and held past either end. */
function lerpRows(rows, t, k) {
  if (t <= rows[0][0]) return rows[0][k];
  for (let i = 1; i < rows.length; i++) {
    if (t <= rows[i][0]) return rows[i - 1][k] + ((t - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])) * (rows[i][k] - rows[i - 1][k]);
  }
  return rows[rows.length - 1][k];
}

/** 0 below `from`, 1 above `to`, easing smoothly in between. */
function smoothstep(from, to, x) {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** The stem's centre where it passes height `y` on its way up (its lower part rises steadily). */
function stemAt(points, y) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].y >= y) return points[i - 1].clone().lerp(points[i], (y - points[i - 1].y) / (points[i].y - points[i - 1].y));
  }
  return points[points.length - 1].clone();
}

/**
 * A faceted tube through `points` (Vector3s), `sides` facets round, like kit.tube but with ring i an ellipse of radii
 * sizes[i] = [across, front], so it can swell, taper and flatten; a ring of size 0 closes it to a point. An optional
 * third entry squares the ring off, pushing its diagonals out by that share of the radius. The rings are
 * carried along without twisting from `front` (a direction across the first ring, default +Z), with a flat facet
 * towards it, and open ends get flat caps (the same winding as kit.tube). Only rings `from` to `to` are skinned (all
 * of them by default), so a tube can be cut in two along its rings.
 */
function sweep(THREE, points, sizes, sides, front = new THREE.Vector3(0, 0, 1), from = 0, to = points.length - 1) {
  const last = points.length - 1;
  const tangents = points.map((_, i) => points[Math.min(last, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize());
  const up = front.clone();
  const turn = new THREE.Quaternion();
  const rings = points.map((centre, i) => {
    if (i > 0) up.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
    up.addScaledVector(tangents[i], -up.dot(tangents[i])).normalize();
    const across = new THREE.Vector3().crossVectors(up, tangents[i]);
    const [a, f, square = 0] = sizes[i];
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
      const k = 1 + square * Math.sin(2 * angle) ** 2;
      return centre.clone().addScaledVector(across, a * k * Math.cos(angle)).addScaledVector(up, f * k * Math.sin(angle));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = from; i < to; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
      triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
    }
  }
  for (let j = 1; j + 1 < sides; j++) {
    triangle(rings[from][0], rings[from][j + 1], rings[from][j]);
    triangle(rings[to][0], rings[to][j], rings[to][j + 1]);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}
