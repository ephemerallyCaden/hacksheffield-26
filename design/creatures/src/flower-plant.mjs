export const meta = {
  id: "flower-plant",
  name: "Sprigling",
  object: "a daisy flower",
  family: "flower/plant",
  notes: "Sweet and simple: a classic common daisy with a ring of fat white petals blushing pink at the tips around a big domed yellow centre, where a small happy face sits. A short thick stem splits into two leaf feet, and two little spoon-leaf arms wave, one up, one down, with a gentle head tilt.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const HEAD = { y: 0.345, z: 0.014, roll: 0.14, lookUp: 0.08 };
const LEG_TOP = 0.095;
const LEAN = -0.06;
/** The domed centre, back to front, as [radius, height along the head's +Z]: a lip the petal roots tuck under, a rounded shoulder and a flat cap for the face. */
const DOME = [
  [0, -0.012],
  [0.06, -0.011],
  [0.083, -0.004],
  [0.09, 0.004],
  [0.088, 0.015],
  [0.081, 0.028],
  [0.071, 0.039],
  [0.06, 0.0455],
  [0, 0.049],
];
const PETALS = { count: 16, start: 0.052, length: 0.102, width: 0.066, back: [0.06, 0.16], depth: [-0.004, -0.016] };
/** The petal outline, base to blunt tip, as [distance along it, half-width fraction]; rows from TIP on are pink. */
const PETAL_ROWS = [
  [0, 0.4],
  [0.4, 0.95],
  [0.78, 1],
  [0.93, 0.62],
  [1, 0],
];
const TIP = 2;
/**
 * The stem is one swept form: a rounded hip the legs come out of, a gooseneck that climbs behind the head and turns
 * forward along its axis, and a calyx cup that flares out behind the petals. `hip` is the hip's centre height and its
 * radii across and front to back; `neck` runs from the hip up behind the head, in body space, and joins the head's axis
 * at the `into` heights along its +Z; `cup` is the calyx, back to front, as [radius, height along the head's +Z].
 */
const STEM = {
  radius: 0.034,
  sides: 12,
  hip: { y: 0.085, height: 0.04, across: 0.042, front: 0.036 },
  neck: [
    [0, 0.085, 0],
    [0, 0.125, -0.012],
    [0, 0.18, -0.052],
    [0, 0.235, -0.082],
    [0, 0.285, -0.095],
    [0, 0.322, -0.09],
  ],
  into: [-0.095, -0.08],
  cup: [
    [0.035, -0.07],
    [0.038, -0.062],
    [0.047, -0.053],
    [0.062, -0.043],
    [0.072, -0.037],
    [0.077, -0.032],
    [0.068, -0.029],
  ],
};
/** Each leg, hip to ankle, tapering from `radius` to `ankle`, then flaring down into the foot as an ankle collar: `flare` is [height, radius] rings. */
const LEGS = {
  sides: 10,
  radius: 0.025,
  ankle: 0.021,
  points: [
    [0.016, 0.08, -0.002],
    [0.034, 0.052, 0],
    [0.047, 0.034, 0.002],
    [0.05, 0.022, 0.002],
  ],
  flare: [
    [0.016, 0.026],
    [0.008, 0.028],
  ],
};
/** The leaf feet; each blade's widest part (35% along) sits under its ankle. */
const FEET = { length: 0.13, width: 0.09, curl: -0.35, yaw: 0.5 };
const ARMS = [
  { side: 1, raise: 0.5, swing: 0.12, length: 0.105, width: 0.068, curl: 0.6 },
  { side: -1, raise: -0.2, swing: 0.35, length: 0.098, width: 0.064, curl: 0.5 },
];
const ARM_ROOT = { y: 0.14, x: 0.022 };
/** Jitter for the green parts: less than the style's, so the long smooth stem and legs don't break into blotchy facets. */
const GREEN_JITTER = 0.001;
const FACE = { y: -0.004, spacing: 0.068, size: 0.028 };

/** Sunny, shy and bouncy: light on her leaf feet, quick, with a small sway. */
export const motion = { amplitude: 0.95, tempo: 1.1, wobble: 0.2, weight: 0.85 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const greens = [];
  const v3 = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));

  /** A BufferGeometry from a flat list of triangle corners. */
  const geometryOf = (positions) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));

  /**
   * A faceted tube through `rings` (each `{ at, across, front }`: a centre and the ellipse's two radii), `sides` facets
   * round, carried along the path without twisting like kit.tube, from ring `from` to ring `to` (all of them by
   * default), with flat caps on both ends.
   */
  const sweep = (rings, sides, colour, from = 0, to = rings.length - 1) => {
    const last = rings.length - 1;
    const tangents = rings.map((_, i) => rings[Math.min(last, i + 1)].at.clone().sub(rings[Math.max(0, i - 1)].at).normalize());
    const front = new THREE.Vector3(0, 0, 1);
    if (Math.abs(front.dot(tangents[0])) > 0.999) front.set(0, 1, 0);
    const turn = new THREE.Quaternion();
    const loops = rings.map(({ at, across, front: deep }, i) => {
      if (i > 0) front.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
      front.addScaledVector(tangents[i], -front.dot(tangents[i])).normalize();
      const side = new THREE.Vector3().crossVectors(front, tangents[i]);
      return Array.from({ length: sides }, (_, j) => {
        const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
        return at.clone().addScaledVector(side, across * Math.cos(angle)).addScaledVector(front, deep * Math.sin(angle));
      });
    });
    const positions = [];
    const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
    for (let i = from; i < to; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        triangle(loops[i][j], loops[i][k], loops[i + 1][k]);
        triangle(loops[i][j], loops[i + 1][k], loops[i + 1][j]);
      }
    }
    for (let j = 1; j + 1 < sides; j++) {
      triangle(loops[from][0], loops[from][j + 1], loops[from][j]);
      triangle(loops[to][0], loops[to][j], loops[to][j + 1]);
    }
    return kit.mesh(geometryOf(positions), colour);
  };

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

  /** One stretch of a petal, rows `from`..`to` of PETAL_ROWS, with kit.leaf's hexagonal section; capped at the base. */
  const petalPart = (length, width, from, to, colour) => {
    const depth = (width * 0.1) / Math.sin(Math.PI / 3);
    const rings = PETAL_ROWS.slice(from, to + 1).map(([t, w]) =>
      Array.from({ length: 6 }, (_, j) => {
        const angle = Math.PI / 2 + Math.PI / 6 + (Math.PI * j) / 3;
        const across = (width / 2) * w;
        return new THREE.Vector3(-across * Math.cos(angle), length * t, (w === 0 ? 0 : depth) * Math.sin(angle));
      }),
    );
    const positions = [];
    const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < 6; j++) {
        const k = (j + 1) % 6;
        triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
        triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
      }
    }
    if (from === 0) for (let j = 1; j + 1 < 6; j++) triangle(rings[0][0], rings[0][j + 1], rings[0][j]);
    return kit.mesh(geometryOf(positions), colour);
  };

  const legs = [];
  for (const side of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3(LEGS.points.map(([x, y, z]) => new THREE.Vector3(side * x, y, z))).getPoints(6);
    const ankle = path.at(-1);
    const rings = path.map((at, i) => {
      const r = LEGS.radius + ((LEGS.ankle - LEGS.radius) * i) / (path.length - 1);
      return { at, across: r, front: r };
    });
    for (const [y, r] of LEGS.flare) rings.push({ at: new THREE.Vector3(ankle.x, y, ankle.z), across: r, front: r });
    const leg = sweep(rings, LEGS.sides, "green");
    root.add(leg);
    greens.push(leg);

    const foot = new THREE.Group();
    const blade = kit.leaf(FEET.length, FEET.width, "green", { curl: FEET.curl });
    blade.rotation.x = Math.PI / 2;
    foot.add(blade);
    const heel = 0.35 * FEET.length;
    foot.position.set(ankle.x - side * heel * Math.sin(FEET.yaw), FEET.width * 0.1, ankle.z - heel * Math.cos(FEET.yaw));
    foot.rotation.y = side * FEET.yaw;
    root.add(foot);
    greens.push(foot);
    legs.push([side, path[0], [leg, foot]]);
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  const body = new THREE.Group();
  body.position.y = -LEG_TOP;
  lean.add(body);
  root.add(lean);

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(-HEAD.lookUp, 0, HEAD.roll);
  head.updateMatrix();
  body.add(head);
  const onAxis = (z) => new THREE.Vector3(0, 0, z).applyMatrix4(head.matrix);

  const { hip } = STEM;
  const stemRings = [25, 50, 70].map((degrees) => {
    const angle = THREE.MathUtils.degToRad(degrees);
    return { at: new THREE.Vector3(0, hip.y - hip.height * Math.cos(angle), 0), across: hip.across * Math.sin(angle), front: hip.front * Math.sin(angle) };
  });
  const neck = new THREE.CatmullRomCurve3([...STEM.neck.map(v3), ...STEM.into.map(onAxis)]).getPoints(14);
  for (const at of neck.slice(0, -1)) {
    const k = THREE.MathUtils.smoothstep(at.y, hip.y, hip.y + 0.04);
    stemRings.push({ at, across: THREE.MathUtils.lerp(hip.across, STEM.radius, k), front: THREE.MathUtils.lerp(hip.front, STEM.radius, k) });
  }
  const cupFrom = stemRings.length;
  for (const [r, z] of STEM.cup) stemRings.push({ at: onAxis(z), across: r, front: r });
  const stem = sweep(stemRings, STEM.sides, "green", 0, cupFrom);
  body.add(stem);
  greens.push(stem);

  const arms = [];
  for (const { side, raise, swing, length, width, curl } of ARMS) {
    const at = neck.reduce((best, p) => (Math.abs(p.y - ARM_ROOT.y) < Math.abs(best.y - ARM_ROOT.y) ? p : best));
    const arm = kit.leaf(length, width, "green", { curl });
    arm.position.set(side * ARM_ROOT.x, ARM_ROOT.y, at.z);
    arm.rotation.set(0, -side * swing, -side * (Math.PI / 2 - raise));
    body.add(arm);
    greens.push(arm);
    arms.push([side, arm]);
  }

  const dome = kit.mesh(new THREE.LatheGeometry(DOME.map(([r, h]) => new THREE.Vector2(r, h)), 16, Math.PI / 16), "yellow");
  dome.rotation.x = Math.PI / 2;
  head.add(dome);

  const petals = [];
  for (let i = 0; i < PETALS.count; i++) {
    const layer = i % 2;
    const length = PETALS.length * (0.96 + kit.random() * 0.08);
    const pivot = new THREE.Group();
    pivot.rotation.z = (2 * Math.PI * i) / PETALS.count + (kit.random() - 0.5) * 0.06;
    pivot.position.z = PETALS.depth[layer];
    const petal = new THREE.Group();
    petal.position.y = PETALS.start;
    petal.rotation.x = -PETALS.back[layer];
    petal.add(petalPart(length, PETALS.width, 0, TIP, "white"), petalPart(length, PETALS.width, TIP, PETAL_ROWS.length - 1, "pink"));
    pivot.add(petal);
    head.add(pivot);
    petals.push(pivot);
  }

  head.add(kit.face({ y: FACE.y, z: DOME.at(-1)[1] + 0.0015, spacing: FACE.spacing, size: FACE.size }));

  const cup = sweep(stemRings, STEM.sides, "green", cupFrom);
  stem.add(cup);

  kit.jitter(head);
  for (const part of greens) kit.jitter(part, GREEN_JITTER);
  kit.tone(root);

  root.updateMatrixWorld(true);
  const world = (object, point) => object.localToWorld(point.clone());
  const rigged = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, hip, parts] of legs) rig(side < 0 ? "leg-l" : "leg-r", rigged, hip, parts);
  for (const [side, arm] of arms) rig(side < 0 ? "arm-l" : "arm-r", rigged, world(body, arm.position), [arm]);
  const flower = rig("head", rigged, world(body, stemRings[cupFrom].at), [head, cup]);
  rig("extra-petals", flower, world(head, new THREE.Vector3()), petals);
  return root;
}
