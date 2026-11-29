export const meta = {
  id: "flower-poppy",
  name: "Pip",
  object: "a poppy flower",
  family: "flower/plant",
  notes: "Bold and bouncy: four big round crinkled red petals in a deep cup, a deep violet centre ringed with pale stamen dots, and the grin on the lilac seed pod in the middle, chin up and head cocked; leaf arms flung out in a ta-da on a short thick stem, feet planted wide.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const HEAD = { y: 0.325, tilt: 0.1, roll: 0.1, turn: 0.2 };
/**
 * The corolla is one continuous scalloped cup: four round lobes (petals) with a notch between each pair, cupped
 * forwards, crinkled, and the top and bottom lobes riding in front of the side pair.
 */
const COROLLA = { radius: 0.17, notch: 0.72, sides: 48, half: 0.006, back: -0.016, cup: 2.2, layer: 0.008, dip: 0.004, crinkle: 0.003 };
/**
 * The corolla's cross-section, back centre round the rim to the front centre: [radius in metres, plus a share of
 * the lobe's radius, share of the half-thickness]. The inner rings are round, hidden under the centre's lip.
 */
const COROLLA_PROFILE = [
  [0, 0, -1],
  [0.075, 0, -1],
  [0.0375, 0.36, -1],
  [0, 0.72, -1],
  [0, 0.92, -0.75],
  [0, 1, 0],
  [0, 0.92, 0.75],
  [0, 0.72, 1],
  [0.0375, 0.36, 1],
  [0.075, 0, 1],
  [0, 0, 1],
];
/** The turned centre as [radius, depth] profiles, back to front: a deep violet lip and stamen shelf, then the lilac pod on it. */
const RING = [
  [0, -0.0005],
  [0.083, -0.0005],
  [0.083, 0.014],
  [0.079, 0.019],
  [0.058, 0.019],
];
const POD = [
  [0.058, 0.019],
  [0.057, 0.034],
  [0.051, 0.041],
  [0, 0.041],
];
const CENTRE_SIDES = 16;
const STAMENS = { count: 10, radius: 0.068, size: 0.0085, z: 0.019 };
const FACE = { y: -0.006, spacing: 0.064, size: 0.027 };
/**
 * Both legs are one arch from foot to foot, and the stem rises out of its apex. Each leg lands square on its leaf
 * foot, ending inside the leaf's thickness where the leaf is widest. LEG_ARCH is the right half above the shin,
 * knee to hip; the left half mirrors it through the apex.
 */
const LEG_ARCH = [
  [0.048, 0.062, 0],
  [0.022, 0.079, 0],
];
const LEG_APEX = [0, 0.083, 0];
const LEG = { radius: 0.025, sides: 10, points: 20, shin: 0.03, phase: Math.PI / 10 };
const FOOT = { length: 0.12, width: 0.09, curl: -0.6, land: 0.35, x: 0.064, back: 0.038 };
const FEET = [
  { side: -1, yaw: -0.42 },
  { side: 1, yaw: 0.42 },
];
/** The stem: tapered where it splits into the legs, flared into a receptacle where it curves into the back of the head. */
const STEM = { radius: 0.033, base: 0.022, taper: 0.04, flare: 0.05, flareLength: 0.045, step: 0.022, sides: 12, phase: Math.PI / 36 };
const STEM_PATH = [
  LEG_APEX,
  [0.003, 0.14, -0.008],
  [0.006, 0.2, -0.03],
  [0.004, 0.25, -0.055],
];
/** The end of the stem in the head's space: up behind the corolla, then forwards into it, ending inside the centre. */
const STEM_NECK = [
  [0, -0.05, -0.05],
  [0, -0.018, -0.02],
  [0, -0.008, 0.008],
];
const ARM = { length: 0.098, width: 0.07, curl: 0.3, y: 0.148, lift: 1.0, sweep: 0.35, inset: 0.022 };

/**
 * Bold and bouncy: big, quick moves, the corolla whipping round after the head. The arms are flung up under the
 * corolla, so each is named for the side its library swing opens away from the head.
 */
export const motion = { amplitude: 1.4, tempo: 1.2, wobble: 0.2, weight: 1.2 };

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
  head.position.set(0, HEAD.y, 0);
  head.rotation.set(-HEAD.tilt, 0, HEAD.roll);
  head.updateMatrix();
  root.add(head);

  const ankles = {};
  const feet = [];
  for (const { side, yaw } of FEET) {
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
    pivot.position.set(side * FOOT.x - Math.sin(yaw) * FOOT.back, FOOT.width * 0.1, -FOOT.back);
    pivot.add(kit.leaf(FOOT.length, FOOT.width, "green", { curl: FOOT.curl }));
    root.add(pivot);
    feet.push([side, pivot]);
    pivot.updateMatrix();
    const bend = FOOT.curl * FOOT.land;
    const r = FOOT.length / FOOT.curl;
    const foot = v3([0, r * Math.sin(bend), r * (1 - Math.cos(bend))]).applyMatrix4(pivot.matrix);
    const up = v3([0, Math.sin(bend), -Math.cos(bend)]).transformDirection(pivot.matrix);
    ankles[side] = [foot, foot.clone().addScaledVector(up, LEG.shin)];
  }
  const arch = [
    ...ankles[-1],
    ...LEG_ARCH.map(([x, y, z]) => v3([-x, y, z])),
    v3(LEG_APEX),
    ...LEG_ARCH.toReversed().map(v3),
    ...ankles[1].toReversed(),
  ];
  const legs = new THREE.CatmullRomCurve3(arch);
  const steps = Array.from({ length: LEG.points + 1 }, (_, i) => i / LEG.points);
  root.add(
    kit.mesh(
      sweep(THREE, steps.map((t) => legs.getPoint(t)), steps.map((t) => legs.getTangent(t)), steps.map(() => LEG.radius), LEG.sides, LEG.phase),
      "green",
    ),
  );

  const stem = new THREE.CatmullRomCurve3(
    [...STEM_PATH.map(v3), ...STEM_NECK.map((p) => v3(p).applyMatrix4(head.matrix))],
    false,
    "centripetal",
  );
  root.add(kit.mesh(stemGeometry(THREE, stem), "green"));

  const centre = stemAt(stem, ARM.y);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = kit.leaf(ARM.length, ARM.width, "green", { curl: ARM.curl });
    arm.rotation.set(0, -side * ARM.sweep, -side * ARM.lift, "YXZ");
    arm.position.set(centre.x + side * ARM.inset, ARM.y, centre.z + 0.004);
    root.add(arm);
    arms.push([side, arm]);
  }

  const lobe = (angle) => COROLLA.notch + (1 - COROLLA.notch) * Math.abs(Math.cos(2 * (angle - HEAD.turn))) ** 0.6;
  const corolla = kit.mesh(
    revolve(
      THREE,
      COROLLA_PROFILE.map(([fixed, share, z]) => [fixed, z * COROLLA.half, share]),
      COROLLA.sides,
      HEAD.turn,
      (angle, fixed, share) => fixed + share * COROLLA.radius * lobe(angle),
    ),
    "red",
  );
  kit.deform(corolla, (v) => {
    const r = Math.hypot(v.x, v.y);
    const angle = Math.atan2(v.y, v.x);
    const out = (r / COROLLA.radius) ** 2;
    const notch = 1 - Math.abs(Math.cos(2 * (angle - HEAD.turn)));
    v.z +=
      COROLLA.back +
      COROLLA.cup * r * r +
      COROLLA.crinkle * Math.sin(7 * angle) * out +
      COROLLA.layer * Math.sin(angle - HEAD.turn) ** 2 * out -
      COROLLA.dip * notch * out;
  });
  head.add(corolla);

  head.add(kit.mesh(revolve(THREE, RING, CENTRE_SIDES, Math.PI / CENTRE_SIDES), "purple-shade"));
  head.add(kit.mesh(revolve(THREE, POD, CENTRE_SIDES, Math.PI / CENTRE_SIDES), "purple"));
  for (let i = 0; i < STAMENS.count; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / STAMENS.count;
    const dot = kit.sphere(STAMENS.size, "cream-light", { detail: 0 });
    dot.scale.z = 0.5;
    dot.position.set(Math.cos(a) * STAMENS.radius, Math.sin(a) * STAMENS.radius, STAMENS.z);
    head.add(dot);
  }
  head.add(kit.face({ y: FACE.y, z: 0.0435, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);
  kit.tone(corolla, { light: 0.75 });

  const middle = head.position.clone();
  const neck = v3(STEM_NECK[1]).applyMatrix4(head.matrix);
  const body = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, foot] of feet) rig(side < 0 ? "leg-l" : "leg-r", body, ankles[side][1], [foot]);
  for (const [side, arm] of arms) rig(side < 0 ? "arm-r" : "arm-l", body, arm.position.clone(), [arm]);
  const flower = rig("head", body, neck, [head]);
  rig("extra-petals", flower, middle, [corolla]);
  return root;
}

/** The stem's centre where it passes height `y` on its way up. */
function stemAt(curve, y) {
  let [lo, hi] = [0, 0.6];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (curve.getPointAt(mid).y < y) lo = mid;
    else hi = mid;
  }
  return curve.getPointAt((lo + hi) / 2);
}

/** The stem as one tube: stations close together where it tapers and flares, its radius eased between them. */
function stemGeometry(THREE, curve) {
  const length = curve.getLength();
  const neck = length - STEM.flareLength;
  const stations = [0, STEM.taper / 2, STEM.taper];
  const steps = Math.ceil((neck - STEM.taper) / STEM.step);
  for (let i = 1; i <= steps; i++) stations.push(STEM.taper + ((neck - STEM.taper) * i) / steps);
  for (let i = 1; i <= 5; i++) stations.push(neck + (STEM.flareLength * i) / 5);
  const ease = (t) => t * t * (3 - 2 * t);
  const radius = (s) => {
    if (s < STEM.taper) return STEM.base + (STEM.radius - STEM.base) * ease(s / STEM.taper);
    if (s > neck) return STEM.radius + (STEM.flare - STEM.radius) * ((s - neck) / STEM.flareLength) ** 2;
    return STEM.radius;
  };
  const u = stations.map((s) => Math.min(1, s / length));
  return sweep(
    THREE,
    u.map((t) => curve.getPointAt(t)),
    u.map((t) => curve.getTangentAt(t)),
    stations.map(radius),
    STEM.sides,
    STEM.phase,
  );
}

/**
 * A faceted tube through `path` with unit `tangents` and a radius per station, `sides` facets round, carried along
 * without twisting, with flat end caps: kit.tube's rings and winding, turned by `phase` from a flat facet towards
 * +Z. The phase keeps every facet clear of kit.tone's light and shade cut-offs, so a curving tube's tones change in
 * clean bands rather than flickering from one triangle to the next.
 */
function sweep(THREE, path, tangents, radii, sides, phase = 0) {
  const front = new THREE.Vector3(0, 0, 1);
  if (Math.abs(front.dot(tangents[0])) > 0.999) front.set(0, 1, 0);
  const turn = new THREE.Quaternion();
  const rings = path.map((centre, i) => {
    if (i > 0) front.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
    front.addScaledVector(tangents[i], -front.dot(tangents[i])).normalize();
    const across = new THREE.Vector3().crossVectors(front, tangents[i]);
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides + phase;
      return centre
        .clone()
        .addScaledVector(across, radii[i] * Math.cos(angle))
        .addScaledVector(front, radii[i] * Math.sin(angle));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
      triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
    }
  }
  const [first, end] = [rings[0], rings[rings.length - 1]];
  for (let j = 1; j + 1 < sides; j++) {
    triangle(first[0], first[j + 1], first[j]);
    triangle(end[0], end[j], end[j + 1]);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/**
 * A solid of revolution round +Z: `profile` runs [radius, z, …] from the back to the front, `sides` spokes from
 * `phase`, and `spoke(angle, radius, …rest)` gives each spoke's radius (the profile's own for a round turning). A
 * ring of radius 0 closes the surface to a point.
 */
function revolve(THREE, profile, sides, phase, spoke = (angle, r) => r) {
  const ring = profile.map(([r, z, ...rest]) =>
    Array.from({ length: sides }, (_, j) => {
      const angle = phase + (2 * Math.PI * j) / sides;
      const s = spoke(angle, r, ...rest);
      return new THREE.Vector3(s * Math.cos(angle), s * Math.sin(angle), z);
    }),
  );
  const closed = ring.map((points) => points[0].x === 0 && points[0].y === 0);
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i + 1 < ring.length; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      if (!closed[i]) triangle(ring[i][j], ring[i][k], ring[i + 1][k]);
      if (!closed[i + 1]) triangle(ring[i][j], ring[i + 1][k], ring[i + 1][j]);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}
