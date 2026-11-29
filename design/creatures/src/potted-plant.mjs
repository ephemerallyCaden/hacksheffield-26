export const meta = {
  id: "potted-plant",
  name: "Pottle",
  object: "potted plant",
  family: "flower/plant",
  notes: "Sleepy, gentle and content: a stubby terracotta pot with a dotted, rolled rim and a drowsy smile on its front, four fat leaves flopping on top of mossy soil like a messy hairdo, two leaf arms draped over the rim, dozing with a slight sideways lean on rounded clay pot feet.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const LEG_TOP = 0.056;
const LEAN = -0.09;
const SEGMENTS = 16;
/** The pot's turned profile, [radius, height above its base], split where the colour or the texture changes. */
const POT = {
  body: [[0, 0], [0.1, 0], [0.109, 0.003], [0.113, 0.01], [0.1195, 0.07], [0.126, 0.13], [0.13, 0.166], [0.136, 0.17], [0.144, 0.173]],
  band: [[0.144, 0.173], [0.15, 0.214]],
  lip: [[0.15, 0.214], [0.1555, 0.219], [0.158, 0.226], [0.1555, 0.232], [0.149, 0.235], [0.141, 0.235], [0.1365, 0.231], [0.135, 0.226]],
  soil: [[0.135, 0.226], [0.11, 0.2255], [0.08, 0.2265], [0.05, 0.229]],
  crown: [[0.05, 0.229], [0.04, 0.234], [0.025, 0.239], [0, 0.241]],
};
/** The straight clay wall between the base's rounded edge and the collar, [radius, height] at each end. */
const WALL = { low: [0.113, 0.01], high: [0.13, 0.166] };
/**
 * Half the angle of the wall's one wide front facet, a flat panel for the face; the other facets share the rest. The
 * collar, rim and soil above the wall are evenly faceted, and the twist between the two sits under the collar.
 */
const FRONT = 0.471;
const FACE = { h: 0.093, spacing: 0.074, size: 0.032, droop: 0.7, roll: -0.06 };
/** A fat leaf's outline: [distance along the blade, half-width as a fraction of the widest], base to blunt tip. */
const BLADE = [[0, 0.3], [0.12, 0.68], [0.26, 0.95], [0.38, 1], [0.52, 0.92], [0.66, 0.76], [0.79, 0.56], [0.9, 0.34], [1, 0]];
/** The hairdo: [yaw, tilt from upright, length, width, curl] per leaf, growing out of the crown. */
const LEAVES = [
  [-0.55, 0.6, 0.23, 0.13, 0.55],
  [1.05, 0.7, 0.22, 0.125, 0.65],
  [2.65, 0.5, 0.235, 0.13, 0.45],
  [-2.2, 0.3, 0.25, 0.125, 0.35],
];
const SPROUT = { h: 0.218, out: 0.03 };
/** A leaf arm, from the soil over the lip and down the outside, as [x, h] on the +X side; its width runs round the pot. */
const ARM = {
  path: [[0.098, 0.214], [0.118, 0.234], [0.14, 0.248], [0.16, 0.2445], [0.1725, 0.227], [0.17, 0.2], [0.166, 0.17], [0.161, 0.14]],
  z: 0.01,
  width: 0.075,
  yaw: 0.3,
  rows: [[0, 0.3], [0.1, 0.5], [0.2, 0.72], [0.3, 0.9], [0.4, 1], [0.5, 0.98], [0.6, 0.9], [0.7, 0.76], [0.8, 0.56], [0.9, 0.34], [1, 0]],
};
/** A rounded clay bun with a flat sole, [radius, height]. */
const FOOT = [[0, 0], [0.044, 0], [0.056, 0.01], [0.06, 0.026], [0.056, 0.042], [0.046, 0.055], [0.032, 0.064], [0.016, 0.069], [0, 0.071]];
const FEET = [
  { side: -1, forward: 0.012, yaw: -0.2 },
  { side: 1, forward: -0.006, yaw: 0.25 },
];

/**
 * A fat leaf blade swept through `centres` (Vector3s on a plane whose normal is `normal`): a hexagonal section
 * `width × rows` across, thinning towards the edges of the outline, with its flat front facet facing `normal × tangent`.
 */
function blade(THREE, centres, rows, width, normal) {
  const sides = 6;
  const depth = width * 0.1;
  const last = centres.length - 1;
  const rings = centres.map((centre, i) => {
    const tangent = centres[Math.min(last, i + 1)].clone().sub(centres[Math.max(0, i - 1)]).normalize();
    const front = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    const across = new THREE.Vector3().crossVectors(front, tangent);
    const share = rows[i][1];
    const half = (width / 2) * share;
    const thick = share === 0 ? 0 : (depth * (0.55 + 0.45 * share)) / Math.sin(Math.PI / 3);
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
      return centre.clone().addScaledVector(across, half * Math.cos(angle)).addScaledVector(front, thick * Math.sin(angle));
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
  for (let j = 1; j + 1 < sides; j++) triangle(rings[0][0], rings[0][j + 1], rings[0][j]);
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/**
 * A turned surface like THREE.LatheGeometry, with each profile point's ring of columns at `anglesFor(point)` (radians
 * from +Z towards +X, ascending, one full turn without repeating the first, the same count on every ring), so the
 * facets need not be equal.
 */
function turned(THREE, profile, anglesFor) {
  const rings = profile.map((point) => anglesFor(point));
  const count = rings[0].length;
  const columns = Array.from({ length: count + 1 }, (_, i) =>
    profile.map(([r, h], j) => {
      const angle = rings[j][i % count] + (i === count ? 2 * Math.PI : 0);
      return new THREE.Vector3(r * Math.sin(angle), h, r * Math.cos(angle));
    }),
  );
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i < count; i++) {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [a, b, c, d] = [columns[i][j], columns[i + 1][j], columns[i + 1][j + 1], columns[i][j + 1]];
      triangle(a, b, d);
      triangle(c, d, b);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/** The pot wall's radius at height `h`. */
const wallRadius = (h) => WALL.low[0] + ((h - WALL.low[1]) / (WALL.high[1] - WALL.low[1])) * (WALL.high[0] - WALL.low[0]);

/** A rig part (design/ANIMATION.md): a group named `name` under the part `parent`, world-aligned, pivoting at `at`. */
function rigPart(THREE, name, parent, at = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(new THREE.Vector3(...at)));
  parent.add(group);
  return group;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const feet = [];
  const leaves = [];
  const arms = [];
  const lathe = (profile, colour, segments = SEGMENTS) =>
    kit.mesh(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments, Math.PI / segments), colour);

  for (const { side, forward, yaw } of FEET) {
    const foot = new THREE.Group();
    const bun = lathe(FOOT, "terracotta", 14);
    bun.scale.z = 1.2;
    bun.position.z = 0.012;
    foot.add(bun);
    foot.position.set(side * 0.07, 0, forward);
    foot.rotation.y = yaw;
    root.add(foot);
    feet.push({ side, forward, foot });
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  root.add(lean);

  const panel = Array.from({ length: SEGMENTS }, (_, i) => FRONT + (i * (2 * Math.PI - 2 * FRONT)) / (SEGMENTS - 1));
  const even = Array.from({ length: SEGMENTS }, (_, i) => ((i + 0.5) * 2 * Math.PI) / SEGMENTS);
  const part = (profile, colour) => kit.mesh(turned(THREE, profile, ([, h]) => (h <= WALL.high[1] ? panel : even)), colour);
  const band = part(POT.band, "terracotta");
  const pot = new THREE.Group();
  pot.add(part(POT.body, "terracotta"), band, part(POT.lip, "terracotta"), part(POT.soil, "green-shade"), part(POT.crown, "green"));
  lean.add(kit.jitter(pot, 0.0015));

  const plant = new THREE.Group();
  LEAVES.forEach(([yaw, tilt, length, width, curl], i) => {
    const centres = BLADE.map(([t]) => {
      const angle = curl * t;
      return new THREE.Vector3(0, (length / curl) * Math.sin(angle), (length / curl) * (1 - Math.cos(angle)));
    });
    const pivot = new THREE.Group();
    pivot.rotation.set(tilt, yaw, 0, "YXZ");
    pivot.add(kit.mesh(blade(THREE, centres, BLADE, width, new THREE.Vector3(1, 0, 0)), "green"));
    pivot.position.set(Math.sin(yaw) * SPROUT.out, SPROUT.h, Math.cos(yaw) * SPROUT.out - (i === 3 ? 0.01 : 0));
    plant.add(pivot);
    leaves.push(pivot);
  });
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(ARM.path.map(([x, h]) => new THREE.Vector3(side * x, h, ARM.z)));
    const centres = ARM.rows.map(([t]) => curve.getPointAt(t));
    const arm = kit.mesh(blade(THREE, centres, ARM.rows, ARM.width, new THREE.Vector3(0, 0, side)), "green");
    arm.rotation.y = -side * ARM.yaw;
    plant.add(arm);
    arms.push({ side, arm });
  }
  lean.add(plant);

  const slope = Math.atan(Math.cos(FRONT) * ((WALL.high[0] - WALL.low[0]) / (WALL.high[1] - WALL.low[1])));
  const face = kit.face({
    y: FACE.h,
    z: wallRadius(FACE.h) * Math.cos(FRONT) + 0.002,
    tilt: -slope,
    spacing: FACE.spacing,
    size: FACE.size,
  });
  face.rotation.z = FACE.roll;
  for (const eye of face.getObjectByName("eyes").children) eye.scale.y = FACE.droop;
  lean.add(face);

  kit.tone(root, { light: 0.6 });
  kit.texture(band, "dots", { colour: "cream", size: 0.015, density: 0.17, strength: 0.9 });

  // The rig: feet at the hips under the pot, leaf arms at their roots in the soil, and each leaf of the hairdo at its
  // base. The parts are world-aligned, so the rest pose and its tones are unchanged.
  root.updateMatrixWorld(true);
  const rig = rigPart(THREE, "body", root);
  rig.add(...root.children.filter((child) => child !== rig));
  for (const { side, forward, foot } of feet) rigPart(THREE, side < 0 ? "leg-l" : "leg-r", rig, [side * 0.07, LEG_TOP, forward]).attach(foot);
  for (const { side, arm } of arms) {
    const shoulder = arm.localToWorld(new THREE.Vector3(side * ARM.path[0][0], ARM.path[0][1], ARM.z));
    rigPart(THREE, side < 0 ? "arm-l" : "arm-r", rig, shoulder.toArray()).attach(arm);
  }
  leaves.forEach((pivot, i) => rigPart(THREE, `extra-leaf-${i + 1}`, rig, pivot.getWorldPosition(new THREE.Vector3()).toArray()).attach(pivot));
  return root;
}

export const motion = { amplitude: 0.8, tempo: 0.8 };

const IDLE = 90;
/** A loop that sways a part about z by `amount`, `phase` of the loop behind. */
const sway = (amount, phase) => ({
  offset: phase,
  keys: [
    { at: 0, rotation: [0, 0, 0] },
    { at: 0.25, rotation: [amount * 0.4, 0, amount] },
    { at: 0.75, rotation: [-amount * 0.4, 0, -amount] },
    { at: 1, rotation: [0, 0, 0] },
  ],
});

/** Pottle's idle: a slow, deep, sleepy breath, the hairdo swaying lazily leaf after leaf, and a long drowsy blink. */
export const clips = {
  idle: {
    fps: 30,
    frames: IDLE,
    loop: true,
    tracks: {
      body: [
        { at: 0, squash: 1 },
        { at: 0.5, squash: 1.035 },
        { at: 1, squash: 1 },
      ],
      "extra-leaf-1": sway(0.07, 4 / IDLE),
      "extra-leaf-2": sway(0.06, 8 / IDLE),
      "extra-leaf-3": sway(0.07, 12 / IDLE),
      "extra-leaf-4": sway(0.05, 16 / IDLE),
      "arm-l": sway(-0.03, 6 / IDLE),
      "arm-r": sway(0.03, 6 / IDLE),
      eyes: [
        { at: 0.55, scale: [1, 1, 1] },
        { at: 0.62, scale: [1, 0.2, 1] },
        { at: 0.72, scale: [1, 0.2, 1] },
        { at: 0.8, scale: [1, 1, 1] },
      ],
    },
  },
};
