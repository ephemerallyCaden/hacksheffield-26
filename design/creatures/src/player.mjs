export const meta = {
  id: "player",
  name: "Adventurer",
  object: "the player",
  family: "player",
  notes:
    "The player on the hex map, after the art owner's runner GIF: a big rounded orange hood that is almost the whole head, a tiny peach face with two dot eyes, a puffy pink jumper, orange mittens, khaki trousers and chunky navy boots, and a striped red backpack with a rolled parchment map poking out of the top. Clips: run, idle and cheer.",
};

/** The character's left is +X: it faces +Z. */
const SIDES = [
  ["l", 1],
  ["r", -1],
];
const HIP_X = 0.046;
const TORSO = { y: 0.19, z: 0.012, r: 0.108, scale: [1, 0.84, 0.94] };
const SHOULDER = { x: 0.106, y: 0.252, z: 0.01, out: 0.26 };
const NECK = { y: 0.262, z: 0.006, tilt: -0.06 };
/** The hood: a rounded box (a superellipsoid of `power`), a little narrower at the chin. */
const HOOD = { y: 0.118, z: 0.006, radii: [0.156, 0.122, 0.128], power: 2.7, taper: 0.07, flat: 0.86 };
const FACE = { y: 0.088, w: 0.064, h: 0.068, spacing: 0.06, size: 0.027 };
const PACK = { pivot: [0, 0.315, -0.082], centre: [0, -0.046, -0.062], r: 0.112, scale: [0.9, 1, 0.56] };

/** The hood's frontmost z (in its own space) over the face area: `dy` up from its centre, `halfWidth` either side. */
function frontOf(mesh, dy, halfWidth) {
  const position = mesh.geometry.getAttribute("position");
  let front = -Infinity;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i)) < halfWidth && Math.abs(position.getY(i) - dy) < halfWidth) front = Math.max(front, position.getZ(i));
  }
  return front;
}

export default function build({ THREE, kit }) {
  const part = (name, children = [], [x, y, z] = [0, 0, 0]) => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    if (children.length) group.add(...children);
    return group;
  };
  const placed = (mesh, [x, y, z], [sx, sy, sz] = [1, 1, 1]) => {
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };

  const root = new THREE.Group();
  const body = part("body");
  root.add(body);
  const boots = [];

  for (const [side, sign] of SIDES) {
    const trousers = placed(kit.cylinder(0.034, 0.031, 0.072, "stone"), [0, -0.028, 0]);
    const shaft = placed(kit.cylinder(0.035, 0.037, 0.034, "navy"), [0, -0.072, 0]);
    const toe = placed(kit.sphere(0.047, "navy"), [0, -0.1, 0.014], [0.96, 0.6, 1.32]);
    const leg = part(`leg-${side}`, [trousers, shaft, toe]);
    leg.rotation.y = sign * 0.06;
    leg.updateMatrixWorld(true);
    const sole = new THREE.Box3().setFromObject(leg, true).min.y;
    leg.position.set(sign * HIP_X, -sole, 0);
    boots.push(shaft, toe);
    body.add(leg);
  }

  const torso = placed(kit.sphere(TORSO.r, "pink"), [0, TORSO.y, TORSO.z], TORSO.scale);
  body.add(torso);

  const sleeves = [];
  for (const [side, sign] of SIDES) {
    const sleeve = placed(kit.sphere(0.037, "pink"), [sign * 0.004, -0.03, 0], [0.9, 1.3, 0.9]);
    const mitten = placed(kit.sphere(0.03, "orange"), [sign * 0.006, -0.07, 0.006], [1, 0.95, 1]);
    sleeves.push(sleeve);
    const arm = part(`arm-${side}`, [sleeve, mitten], [sign * SHOULDER.x, SHOULDER.y, SHOULDER.z]);
    arm.rotation.z = sign * SHOULDER.out;
    body.add(arm);
  }

  const hood = kit.deform(kit.mesh(new THREE.BoxGeometry(2, 2, 2, 4, 4, 4), "orange"), (v) => {
    const d = v.clone().normalize();
    const [rx, ry, rz] = HOOD.radii;
    const n = (Math.abs(d.x) ** HOOD.power + Math.abs(d.y) ** HOOD.power + Math.abs(d.z) ** HOOD.power) ** (1 / HOOD.power);
    const point = new THREE.Vector3((d.x / n) * rx * (1 + HOOD.taper * d.y), (d.y / n) * ry, (d.z / n) * rz);
    const flat = rz * HOOD.flat;
    if (point.z > flat) point.z = flat + (point.z - flat) * 0.25;
    return point;
  });
  hood.position.set(0, HOOD.y, HOOD.z);
  const front = frontOf(hood, FACE.y - HOOD.y, FACE.w) + HOOD.z;
  const plate = kit.cylinder(1, 1, 0.012, "pink-light", { segments: 10 });
  plate.rotation.x = Math.PI / 2;
  placed(plate, [0, FACE.y, front - 0.003], [FACE.w, 1, FACE.h]);
  const face = kit.face({ y: FACE.y + 0.004, z: front + 0.004, spacing: FACE.spacing, size: FACE.size, mouth: "none" });
  const head = part("head", [hood, plate, face], [0, NECK.y, NECK.z]);
  head.rotation.x = NECK.tilt;
  body.add(head);

  const pack = placed(kit.sphere(PACK.r, "red"), PACK.centre, PACK.scale);
  const flap = placed(kit.sphere(0.07, "red"), [0, 0.04, -0.064], [1.25, 0.5, 0.9]);
  const pocket = placed(kit.sphere(0.056, "red"), [0, -0.085, -0.118], [1.1, 0.85, 0.5]);
  const scroll = placed(kit.cylinder(0.021, 0.021, 0.17, "stone-light", { segments: 6 }), [0, 0.05, 0]);
  const tie = kit.torus(0.022, 0.006, "navy", { segments: 6, sides: 3 });
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.075;
  const map = part("extra-map", [scroll, tie], [0.05, 0.05, -0.07]);
  map.rotation.set(-0.3, 0, -0.55);
  const backpack = part("extra-backpack", [pack, flap, pocket, map], PACK.pivot);
  body.add(backpack);

  kit.jitter(root);
  kit.tone(root, { light: 0.55 });
  for (const mesh of [...boots, tie]) kit.tone(mesh, { light: 0.8, shade: -1.01 });
  for (const mesh of [torso, ...sleeves]) kit.tone(mesh, { light: 0.75 });
  for (const mesh of [pack, flap, pocket]) kit.texture(mesh, "stripes", { colour: "red-light", size: 0.028, density: 0.3, strength: 0.85 });
  return root;
}

/** Keys at whole frames: [frame, key] pairs → { at: frame / frames, ...key }. */
const keyed = (frames, poses) => poses.map(([frame, key]) => ({ at: frame / frames, ...key }));
/** A loop of two mirrored steps: `step` poses over frames [0, frames / 2), repeated with sideways channels flipped. */
const twoSteps = (frames, step, last) => {
  const half = frames / 2;
  const flip = ({ rotation, position, ...key }) => ({
    ...key,
    ...(rotation && { rotation: [rotation[0], -rotation[1], -rotation[2]] }),
    ...(position && { position: [-position[0], position[1], position[2]] }),
  });
  return keyed(frames, [...step, ...step.map(([frame, key]) => [frame + half, flip(key)]), [frames, last]]);
};

const RUN = 12;
const LEAN = 0.1;
/** One leg over a whole run cycle, from its contact: x rotation (negative swings forward) and its length (knee fold). */
const RUN_LEG = keyed(RUN, [
  [0, { rotation: [-0.6, 0, 0], scale: [1, 1, 1], ease: "out" }],
  [1, { rotation: [-0.26, 0, 0], scale: [1, 1, 1] }],
  [2, { rotation: [0.05, 0, 0], scale: [1, 1, 1] }],
  [3.5, { rotation: [0.42, 0, 0], scale: [1, 1, 1], ease: "out" }],
  [5, { rotation: [0.62, 0, 0], scale: [1, 0.8, 1] }],
  [7, { rotation: [0.05, 0, 0], scale: [1, 0.72, 1] }],
  [9, { rotation: [-0.72, 0, 0], scale: [1, 0.84, 1] }],
  [11, { rotation: [-0.7, 0, 0], scale: [1, 1, 1], ease: "in" }],
  [12, { rotation: [-0.6, 0, 0], scale: [1, 1, 1] }],
]);
/** One arm over a run cycle, swinging with the opposite leg: forward at the other leg's contact. */
const runArm = (sign) =>
  keyed(RUN, [
    [0, { rotation: [-0.85, 0, sign * 0.38] }],
    [6, { rotation: [0.65, 0, sign * 0.18] }],
    [12, { rotation: [-0.85, 0, sign * 0.38] }],
  ]);

const IDLE = 24;
const CHEER = 20;
const at = (frame) => frame / (CHEER - 1);
const cheerArm = (sign) =>
  [
    [0, [0, 0, 0]],
    [3, [0.55, 0, -sign * 0.12]],
    [5, [-0.45, 0, sign * 1.5]],
    [7, [-0.3, 0, sign * 2.15]],
    [10, [-0.15, 0, sign * 1.75]],
    [12, [-0.25, 0, sign * 2.05]],
    [15, [-0.05, 0, sign * 0.9]],
    [19, [0, 0, 0]],
  ].map(([frame, rotation]) => ({ at: at(frame), rotation }));

export const clips = {
  run: {
    fps: 20,
    frames: RUN,
    loop: true,
    tracks: {
      body: twoSteps(
        RUN,
        [
          [0, { position: [0, -0.002, 0], squash: 0.95, rotation: [LEAN, 0, 0], ease: "out" }],
          [1, { position: [0, 0.005, 0], squash: 0.86, rotation: [LEAN + 0.03, 0, 0.045] }],
          [2, { position: [0, 0.016, 0], squash: 1.0, rotation: [LEAN, 0, 0.025], ease: "out" }],
          [3.5, { position: [0, 0.038, 0], squash: 1.08, rotation: [LEAN - 0.02, 0, 0], ease: "in" }],
          [5, { position: [0, 0.026, 0], squash: 1.02, rotation: [LEAN, 0, 0], ease: "in" }],
        ],
        { position: [0, -0.002, 0], squash: 0.95, rotation: [LEAN, 0, 0] },
      ),
      "leg-r": { offset: 0, keys: RUN_LEG },
      "leg-l": { offset: 0.5, keys: RUN_LEG },
      "arm-l": { offset: 1 / RUN, keys: runArm(1) },
      "arm-r": { offset: 0.5 + 1 / RUN, keys: runArm(-1) },
      head: {
        offset: 2 / RUN,
        keys: twoSteps(
          RUN,
          [
            [0, { squash: 0.99, rotation: [0.02 - LEAN, 0, 0] }],
            [1, { squash: 0.93, rotation: [0.08 - LEAN, 0, -0.03] }],
            [3.5, { squash: 1.05, rotation: [-0.05 - LEAN, 0, 0] }],
          ],
          { squash: 0.99, rotation: [0.02 - LEAN, 0, 0] },
        ),
      },
      "extra-backpack": {
        offset: 3 / RUN,
        keys: twoSteps(
          RUN,
          [
            [0, { position: [0, 0, 0], squash: 1, rotation: [0, 0, 0] }],
            [1, { position: [0, -0.012, 0], squash: 0.93, rotation: [0.12, 0, -0.04] }],
            [3.5, { position: [0, 0.01, 0], squash: 1.04, rotation: [-0.05, 0, 0] }],
          ],
          { position: [0, 0, 0], squash: 1, rotation: [0, 0, 0] },
        ),
      },
      "extra-map": {
        offset: 4 / RUN,
        keys: twoSteps(
          RUN,
          [
            [0, { rotation: [0, 0, 0] }],
            [1, { rotation: [0.18, 0, -0.12] }],
            [3.5, { rotation: [-0.12, 0, 0.06] }],
          ],
          { rotation: [0, 0, 0] },
        ),
      },
    },
  },
  idle: {
    fps: 12,
    frames: IDLE,
    loop: true,
    tracks: {
      body: keyed(IDLE, [
        [0, { squash: 0.96, rotation: [0, 0, 0] }],
        [6, { rotation: [0, 0, 0.02] }],
        [12, { squash: 1.04, rotation: [0, 0, 0] }],
        [18, { rotation: [0, 0, -0.02] }],
        [24, { squash: 0.96, rotation: [0, 0, 0] }],
      ]),
      head: {
        offset: 3 / IDLE,
        keys: keyed(IDLE, [
          [0, { squash: 0.98, rotation: [0.04, 0, 0] }],
          [6, { rotation: [0.01, 0, -0.03] }],
          [12, { squash: 1.02, rotation: [-0.02, 0, 0] }],
          [18, { rotation: [0.01, 0, 0.03] }],
          [24, { squash: 0.98, rotation: [0.04, 0, 0] }],
        ]),
      },
      "arm-l": {
        offset: 2 / IDLE,
        keys: keyed(IDLE, [
          [0, { rotation: [0, 0, -0.03] }],
          [12, { rotation: [-0.06, 0, 0.07] }],
          [24, { rotation: [0, 0, -0.03] }],
        ]),
      },
      "arm-r": {
        offset: 2 / IDLE,
        keys: keyed(IDLE, [
          [0, { rotation: [0, 0, 0.03] }],
          [12, { rotation: [-0.06, 0, -0.07] }],
          [24, { rotation: [0, 0, 0.03] }],
        ]),
      },
      "extra-backpack": {
        offset: 4 / IDLE,
        keys: keyed(IDLE, [
          [0, { rotation: [-0.03, 0, 0] }],
          [12, { rotation: [0.04, 0, 0] }],
          [24, { rotation: [-0.03, 0, 0] }],
        ]),
      },
      "extra-map": {
        offset: 6 / IDLE,
        keys: keyed(IDLE, [
          [0, { rotation: [0, 0, 0.04] }],
          [12, { rotation: [0, 0, -0.04] }],
          [24, { rotation: [0, 0, 0.04] }],
        ]),
      },
      face: keyed(IDLE, [
        [15, { scale: [1, 1, 1], ease: "linear" }],
        [16, { scale: [1, 0.1, 1] }],
        [17, { scale: [1, 0.1, 1], ease: "linear" }],
        [18, { scale: [1, 1, 1] }],
      ]),
    },
  },
  cheer: {
    fps: 15,
    frames: CHEER,
    loop: false,
    tracks: {
      body: [
        { at: at(0), position: [0, 0, 0], squash: 1, rotation: [0, 0, 0] },
        { at: at(3), position: [0, 0, 0], squash: 0.78, rotation: [0.06, 0, 0], ease: "out" },
        { at: at(5), position: [0, 0.045, 0], squash: 1.22, rotation: [-0.04, 0, 0], ease: "out" },
        { at: at(7), position: [0, 0.075, 0], squash: 1.06, rotation: [-0.1, 0, 0] },
        { at: at(8), position: [0, 0.07, 0], squash: 1.02, rotation: [-0.1, 0, 0], ease: "in" },
        { at: at(10), position: [0, 0, 0], squash: 0.8, rotation: [0.04, 0, 0], ease: "out" },
        { at: at(12), position: [0, 0.034, 0], squash: 1.07, rotation: [-0.04, 0, 0], ease: "in" },
        { at: at(13.5), position: [0, 0, 0], squash: 0.9, rotation: [0.02, 0, 0], ease: "out" },
        { at: at(15), position: [0, 0.015, 0], squash: 1.03, rotation: [0, 0, 0], ease: "in" },
        { at: at(16.5), position: [0, 0, 0], squash: 0.96, rotation: [0, 0, 0] },
        { at: at(19), position: [0, 0, 0], squash: 1, rotation: [0, 0, 0] },
      ],
      "arm-l": { offset: 1 / (CHEER - 1), keys: cheerArm(1) },
      "arm-r": { offset: 1 / (CHEER - 1), keys: cheerArm(-1) },
      "leg-l": [
        { at: at(0), rotation: [0, 0, 0], scale: [1, 1, 1] },
        { at: at(3), rotation: [-0.06, 0, 0], scale: [1, 1, 1] },
        { at: at(5), rotation: [0.15, 0, 0.05], scale: [1, 1, 1] },
        { at: at(7), rotation: [-0.35, 0, 0.1], scale: [1, 0.86, 1] },
        { at: at(9), rotation: [-0.05, 0, 0], scale: [1, 1, 1] },
        { at: at(10), rotation: [0, 0, 0], scale: [1, 1, 1] },
      ],
      "leg-r": [
        { at: at(0), rotation: [0, 0, 0], scale: [1, 1, 1] },
        { at: at(3), rotation: [-0.06, 0, 0], scale: [1, 1, 1] },
        { at: at(5), rotation: [0.25, 0, -0.05], scale: [1, 1, 1] },
        { at: at(7), rotation: [0.45, 0, -0.1], scale: [1, 0.8, 1] },
        { at: at(9), rotation: [0.05, 0, 0], scale: [1, 1, 1] },
        { at: at(10), rotation: [0, 0, 0], scale: [1, 1, 1] },
      ],
      head: {
        offset: 2 / (CHEER - 1),
        keys: [
          { at: at(0), squash: 1, rotation: [0, 0, 0] },
          { at: at(3), squash: 0.9, rotation: [0.1, 0, 0] },
          { at: at(5), squash: 1.08, rotation: [-0.08, 0, 0] },
          { at: at(7), squash: 1.03, rotation: [-0.16, 0, 0.04] },
          { at: at(10), squash: 0.9, rotation: [0.08, 0, 0] },
          { at: at(12), squash: 1.04, rotation: [-0.06, 0, -0.03] },
          { at: at(14), squash: 0.97, rotation: [0.02, 0, 0] },
          { at: at(17), squash: 1, rotation: [0, 0, 0] },
        ],
      },
      "extra-backpack": {
        offset: 3 / (CHEER - 1),
        keys: [
          { at: at(0), rotation: [0, 0, 0] },
          { at: at(3), rotation: [0.04, 0, 0] },
          { at: at(5), rotation: [-0.08, 0, 0] },
          { at: at(7), rotation: [0.26, 0, 0] },
          { at: at(10), rotation: [-0.06, 0, 0] },
          { at: at(12), rotation: [0.12, 0, 0] },
          { at: at(14), rotation: [-0.02, 0, 0] },
          { at: at(16), rotation: [0.03, 0, 0] },
          { at: at(18), rotation: [0, 0, 0] },
        ],
      },
      "extra-map": {
        offset: 4 / (CHEER - 1),
        keys: [
          { at: at(0), rotation: [0, 0, 0] },
          { at: at(5), rotation: [-0.12, 0, 0.1] },
          { at: at(7), rotation: [0.25, 0, -0.18] },
          { at: at(10), rotation: [-0.1, 0, 0.08] },
          { at: at(12), rotation: [0.1, 0, -0.06] },
          { at: at(15), rotation: [-0.03, 0, 0.02] },
          { at: at(18), rotation: [0, 0, 0] },
        ],
      },
      face: [
        { at: at(5), scale: [1, 1, 1] },
        { at: at(6), scale: [1, 0.4, 1] },
        { at: at(9), scale: [1, 0.4, 1] },
        { at: at(10), scale: [1, 1, 1] },
      ],
    },
  },
};
