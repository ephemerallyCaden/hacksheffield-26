export const meta = {
  id: "flower-bluebell",
  name: "Belle",
  object: "a bluebell flower",
  family: "flower/plant",
  notes: "Shy and nodding: a chubby violet bell for a head, hem curled up into six tips, peeking down with blushing cheeks; its stem sprouts from the bell's crown and arches over to one side, dangling three smaller bells and a bud like a real woodland bluebell. Leaf hands clasped in front, pigeon-toed leaf feet.",
};

const HEAD = { pivot: [0, 0.452, 0.004], nod: 0.12, roll: 0.06 };
/** The head bell's outline, [radius, y below the crown], from the closed underside up to the crown. */
const HEAD_BELL = [
  [0, -0.17],
  [0.11, -0.2],
  [0.152, -0.212],
  [0.136, -0.186],
  [0.122, -0.14],
  [0.116, -0.09],
  [0.102, -0.045],
  [0.07, -0.012],
  [0, 0],
];
/** A small bell's outline in units of its length (radius scaled by its hem): underside, curled hem, waist, crown. */
const SMALL_BELL = [
  [0, -0.8],
  [0.7, -0.98],
  [1.05, -0.84],
  [0.72, -0.8],
  [0.6, -0.5],
  [0.5, -0.12],
  [0, 0],
];
const BUD = [
  [0, -1],
  [0.55, -0.82],
  [0.62, -0.4],
  [0, 0],
];
const FACE = { y: -0.088, spacing: 0.064, size: 0.029 };
const ARCH = [
  [0, 0.44, -0.004],
  [-0.022, 0.486, -0.01],
  [-0.082, 0.508, -0.018],
  [-0.142, 0.494, -0.024],
  [-0.188, 0.452, -0.024],
  [-0.207, 0.4, -0.02],
  [-0.21, 0.368, -0.016],
];
/** [where it hangs from the arch, length, hem radius, z offset, swing outwards]. */
const BELLS = [
  [[-0.112, 0.503, -0.018], 0.096, 0.05, 0.012, 0.16],
  [[-0.17, 0.472, -0.024], 0.082, 0.043, -0.03, 0.26],
  [[-0.2, 0.42, -0.022], 0.066, 0.036, 0.014, 0.38],
];
const CROTCH = [0, 0.066, 0];
const LEGS = [
  { side: -1, foot: [-0.05, 0.02, -0.004], yaw: 0.32 },
  { side: 1, foot: [0.05, 0.02, -0.004], yaw: -0.32 },
];

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const curve = (points, n) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints(n);
  const lathe = (outline, segments, colour, radius = 1, length = 1) =>
    kit.mesh(
      new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r * radius, y * length)), segments, Math.PI / segments),
      colour,
    );

  for (const { side, foot, yaw } of LEGS) {
    root.add(kit.tube(curve([[side * 0.012, 0.09, 0], [side * 0.03, 0.05, 0], foot], 3), 0.025, "green"));
    const pivot = new THREE.Group();
    pivot.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
    pivot.position.set(foot[0] - Math.sin(yaw) * 0.04, 0.0074, -0.038);
    pivot.add(kit.leaf(0.11, 0.074, "green", { curl: -0.6 }));
    root.add(pivot);
  }

  root.add(kit.tube(curve([CROTCH, [0.018, 0.16, -0.008], [0.01, 0.276, -0.02]], 6), 0.031, "green"));

  for (const side of [-1, 1]) {
    const arm = kit.leaf(0.092, 0.062, "green", { curl: 0.7 });
    arm.rotation.set(0, -side * 0.5, -side * 2.0, "YXZ");
    arm.position.set(side * 0.03 + 0.014, 0.16, 0.008);
    root.add(arm);
  }

  root.add(kit.tube(curve(ARCH, 8), 0.013, "green"));
  BELLS.forEach(([[x, y, z], length, hem, dz, swing]) => {
    const top = [x - swing * 0.04, y - 0.024, z + dz];
    root.add(kit.tube([[x, y, z], top], 0.006, "green", { segments: 6 }));
    const bell = lathe(SMALL_BELL, 6, "purple", hem, length);
    bell.position.set(...top);
    bell.rotation.set(dz * 2, 0, swing);
    root.add(bell);
  });
  const bud = lathe(BUD, 6, "purple", 0.03, 0.046);
  bud.position.set(...ARCH[ARCH.length - 1]);
  bud.rotation.z = 0.2;
  root.add(bud);

  const head = new THREE.Group();
  head.position.set(...HEAD.pivot);
  head.rotation.set(HEAD.nod, 0, HEAD.roll);
  root.add(head);
  head.add(lathe(HEAD_BELL, 8, "purple"));
  for (let i = 0; i < 6; i++) {
    const around = new THREE.Group();
    around.rotation.y = Math.PI / 6 + (i * Math.PI) / 3;
    const tip = kit.leaf(0.07, 0.07, "purple", { curl: -2.6 });
    tip.rotation.x = Math.PI - 0.55;
    tip.position.set(0, -0.2, 0.14);
    around.add(tip);
    head.add(around);
  }
  for (const side of [-1, 1]) {
    const blush = kit.sphere(0.017, "pink-light", { detail: 0 });
    blush.scale.set(1.25, 0.8, 0.4);
    blush.position.set(side * 0.064, FACE.y - 0.026, radiusAt(FACE.y - 0.026) * 0.86);
    blush.rotation.y = side * 0.55;
    head.add(blush);
  }
  const slope = Math.atan((radiusAt(FACE.y - 0.02) - radiusAt(FACE.y + 0.02)) / 0.04);
  const z = radiusAt(FACE.y) * Math.cos(Math.PI / 8) + 0.002;
  head.add(kit.face({ y: FACE.y, z, tilt: slope, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);
  kit.tone(head, { light: 0.55, shade: -0.6 });
  return root;
}

/** The head bell's radius at `y` below its crown, between the outline's rows. */
function radiusAt(y) {
  for (let i = 1; i < HEAD_BELL.length; i++) {
    const [r0, y0] = HEAD_BELL[i - 1];
    const [r1, y1] = HEAD_BELL[i];
    if (y >= y0 && y <= y1) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return 0;
}
