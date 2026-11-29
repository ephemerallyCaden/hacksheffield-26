export const meta = {
  id: "flower-dandelion",
  name: "Dandy",
  object: "a dandelion flower",
  family: "flower/plant",
  notes: "Sunny and fluffy: a big round dandelion puff of three stacked, scalloped rings of short yellow petal tips, with a wide grin on the front ring and green bracts curling back under it. A short thick stem splits into two toothed lion's-tooth leaf feet, one toothed leaf arm waves high and the head tips happily to one side.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const HEAD = { y: 0.35, z: 0.01, roll: 0.15, lookUp: 0.06 };
const LEG_TOP = 0.095;
const LEAN = -0.06;
/**
 * The puff's rings, back to front: radius, scallops, thickness, depth along +Z, top/bottom radius, notch depth,
 * how far the rim cups back, how far each petal tip ridges forward of its notches, and a twist about the axis.
 */
const RINGS = [
  { r: 0.145, scallops: 13, h: 0.032, z: -0.028, top: 0.82, notch: 0.24, cup: 0.035, ridge: 0.02, twist: 0 },
  { r: 0.118, scallops: 11, h: 0.032, z: 0.0, top: 0.82, notch: 0.24, cup: 0.025, ridge: 0.016, twist: 0.13 },
  { r: 0.09, scallops: 9, h: 0.034, z: 0.018, top: 0.88, notch: 0.2, cup: 0, ridge: 0, twist: 0.05 },
];
const CALYX = { front: 0.07, back: 0.04, h: 0.035, z: -0.075 };
const BRACTS = { count: 5, spread: 0.45, ring: 0.038, length: 0.062, width: 0.03, tilt: 1.0, curl: -0.5 };
/** A lion's-tooth leaf, base to blunt tip, as [distance along it, half-width fraction]: teeth leaning back to the base. */
const TOOTHED = [
  [0, 0.3],
  [0.12, 0.55],
  [0.2, 0.95],
  [0.25, 0.92],
  [0.36, 0.64],
  [0.44, 1],
  [0.49, 0.95],
  [0.6, 0.66],
  [0.68, 0.88],
  [0.73, 0.82],
  [0.84, 0.6],
  [0.93, 0.46],
  [1, 0],
];
const STEM = { radius: 0.034, points: [[0, 0.08, 0], [0, 0.16, -0.012], [0, 0.25, -0.042], [0, 0.315, -0.072]] };
const LEGS = { radius: 0.025, top: [0, 0.1, 0], knee: [0.026, 0.056, -0.004], foot: [0.048, 0.02, 0.002] };
const FEET = { length: 0.13, width: 0.085, curl: -0.35, yaw: 0.5, x: 0.048, z: -0.008 };
const ARMS = [
  { side: 1, raise: 0.95, swing: 0.25, length: 0.115, width: 0.064, curl: 0.5 },
  { side: -1, raise: 0.05, swing: 0.3, length: 0.105, width: 0.06, curl: 0.45 },
];
const ARM_ROOT = { y: 0.175, x: 0.026, z: -0.014 };
const FACE = { y: -0.01, spacing: 0.074, size: 0.03 };

/**
 * Sunny and fluffy: a bright bounce, the head swaying happily and the puff jiggling after it. The high arm reaches up
 * by the puff, so each arm is named for the side its library swing opens away from the head.
 */
export const motion = { amplitude: 1.05, tempo: 1, wobble: 0.4, weight: 0.95 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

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

  /** A toothed leaf like kit.leaf (base at the origin, up +Y, curling towards +Z), with a diamond section for a midrib. */
  const toothedLeaf = (length, width, curl) => {
    const front = width * 0.1;
    const back = width * 0.07;
    const rings = TOOTHED.map(([t, w]) => {
      const angle = curl * t;
      const centre =
        curl === 0
          ? new THREE.Vector3(0, length * t, 0)
          : new THREE.Vector3(0, (length / curl) * Math.sin(angle), (length / curl) * (1 - Math.cos(angle)));
      const normal = new THREE.Vector3(0, -Math.sin(angle), Math.cos(angle));
      const half = (width / 2) * w;
      const [f, b] = w === 0 ? [0, 0] : [front, back];
      return [
        centre.clone().add(new THREE.Vector3(-half, 0, 0)),
        centre.clone().addScaledVector(normal, f),
        centre.clone().add(new THREE.Vector3(half, 0, 0)),
        centre.clone().addScaledVector(normal, -b),
      ];
    });
    const positions = [];
    const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        triangle(rings[i][j], rings[i][k], rings[i + 1][k]);
        triangle(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
      }
    }
    triangle(rings[0][0], rings[0][2], rings[0][1]);
    triangle(rings[0][0], rings[0][3], rings[0][2]);
    return kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), "green");
  };

  /** One scalloped ring of petal tips: a frustum whose rim is pushed into rounded scallops, ridged and cupped back. */
  const ring = ({ r, scallops, h, top, notch, cup, ridge }) => {
    const segments = scallops * 4;
    const part = kit.cylinder(r * top, r, h, "yellow", { segments });
    return kit.deform(part, (v) => {
      const radius = Math.hypot(v.x, v.z);
      if (radius < 1e-9) return;
      const theta = Math.atan2(v.x, v.z) - Math.PI / segments;
      const hump = Math.abs(Math.sin((scallops * theta) / 2)) ** 0.75;
      const scale = 1 - notch * (1 - hump);
      v.x *= scale;
      v.z *= scale;
      v.y += ((radius * scale) / r) ** 2 * (ridge * (hump - 0.6) - cup);
    });
  };

  const legs = [];
  for (const side of [-1, 1]) {
    const foot = new THREE.Group();
    const blade = toothedLeaf(FEET.length, FEET.width, FEET.curl);
    blade.rotation.x = Math.PI / 2;
    foot.add(blade);
    foot.position.set(side * FEET.x, FEET.width * 0.1, FEET.z);
    foot.rotation.y = side * FEET.yaw;
    root.add(foot);
    const leg = [LEGS.top, LEGS.knee, LEGS.foot].map(([x, y, z]) => [side * x, y, z]);
    const shin = kit.tube(leg, LEGS.radius, "green");
    root.add(shin);
    legs.push([side, new THREE.Vector3(...leg[0]), [shin, foot]]);
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  const body = new THREE.Group();
  body.position.y = -LEG_TOP;
  lean.add(body);
  root.add(lean);
  const arms = [];
  body.add(kit.tube(new THREE.CatmullRomCurve3(STEM.points.map((p) => new THREE.Vector3(...p))).getPoints(5), STEM.radius, "green"));

  for (const { side, raise, swing, length, width, curl } of ARMS) {
    const arm = toothedLeaf(length, width, curl);
    arm.position.set(side * ARM_ROOT.x, ARM_ROOT.y, ARM_ROOT.z);
    arm.rotation.set(0, -side * swing, -side * (Math.PI / 2 - raise));
    body.add(arm);
    arms.push([side, arm]);
  }

  const head = new THREE.Group();
  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(-HEAD.lookUp, 0, HEAD.roll);
  body.add(head);

  const puff = new THREE.Group();
  for (const layer of RINGS) {
    const part = ring(layer);
    part.rotation.set(Math.PI / 2, layer.twist, 0);
    part.position.z = layer.z;
    puff.add(part);
  }

  const calyx = kit.cylinder(CALYX.front, CALYX.back, CALYX.h, "green");
  calyx.rotation.x = Math.PI / 2;
  calyx.position.z = CALYX.z;
  head.add(calyx);
  for (let i = 0; i < BRACTS.count; i++) {
    const angle = Math.PI + (i - (BRACTS.count - 1) / 2) * BRACTS.spread;
    const pivot = new THREE.Group();
    pivot.rotation.z = angle;
    pivot.position.z = CALYX.z - CALYX.h / 2;
    const bract = kit.leaf(BRACTS.length * (0.9 + kit.random() * 0.2), BRACTS.width, "green", { curl: BRACTS.curl });
    bract.position.y = BRACTS.ring;
    bract.rotation.x = -BRACTS.tilt;
    pivot.add(bract);
    head.add(pivot);
  }

  const front = RINGS.at(-1);
  head.add(kit.face({ y: FACE.y, z: front.z + front.h / 2 + 0.0015, spacing: FACE.spacing, size: FACE.size }));

  kit.jitter(root);
  head.add(puff);
  kit.tone(root);
  kit.tone(puff, { light: 0.6 });

  root.updateMatrixWorld(true);
  const world = (object, point) => object.localToWorld(new THREE.Vector3(...point));
  const neck = world(body, STEM.points.at(-1));
  const middle = world(head, [0, 0, 0]);
  const rigged = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, hip, parts] of legs) rig(side < 0 ? "leg-l" : "leg-r", rigged, hip, parts);
  for (const [side, arm] of arms) rig(side < 0 ? "arm-r" : "arm-l", rigged, world(body, arm.position.toArray()), [arm]);
  const flower = rig("head", rigged, neck, [head]);
  rig("extra-puff", flower, middle, [puff]);
  return root;
}
