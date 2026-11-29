export const meta = {
  id: "street-furniture",
  name: "Kerbkin",
  object: "any street furniture (post box, lamp, bench) without its own species",
  family: "street furniture",
  notes: "Steady, helpful and nosy: a stubby navy-blue bollard with a stepped flared plinth, gold collars, a domed cap with a gold knob, one cream band for the face, stone boots, a curious tilt of the face, a soft a few large painted spots and sparkles on the gold.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/** The bollard is turned as an octagon, with a flat facet facing +Z for the face. */
const SIDES = 8;
/**
 * The bollard's turned profile, bottom to top, as [radius, height] runs, one per colour. Each run starts on the
 * last point of the run below, so neighbouring rings share their vertices and stay welded; overhangs are zero-height
 * steps, never overlapping caps. The fluted drum sits between the lower and middle collars, on their flat ledges.
 */
const PLINTH = [
  [0, 0.072],
  [0.146, 0.072],
  [0.153, 0.077],
  [0.154, 0.089],
  [0.15, 0.094],
  [0.144, 0.094],
  [0.135, 0.0986],
  [0.1284, 0.111],
  [0.126, 0.128],
];
const COLLAR_LOW = [
  [0.126, 0.128],
  [0.13, 0.128],
  [0.133, 0.131],
  [0.133, 0.137],
  [0.13, 0.14],
  [0.1, 0.14],
];
const DRUM = { radius: 0.121, bottom: 0.14, top: 0.184, groove: 0.006 };
/** One flute across each drum facet: [fraction along the facet, groove depth as a fraction of DRUM.groove]. */
const FLUTE = [
  [0, 0],
  [0.25, 0],
  [0.34, 0.75],
  [0.5, 1],
  [0.66, 0.75],
  [0.75, 0],
];
const COLLAR_MID = [
  [0.1, 0.184],
  [0.128, 0.184],
  [0.131, 0.187],
  [0.131, 0.191],
  [0.128, 0.194],
  [0.124, 0.194],
];
const BAND = [
  [0.124, 0.194],
  [0.124, 0.294],
];
const COLLAR_TOP = [
  [0.124, 0.294],
  [0.128, 0.294],
  [0.131, 0.297],
  [0.131, 0.301],
  [0.128, 0.304],
  [0.12, 0.304],
];
/** The cap: a drum, a rounded rim, then a quarter-ellipse dome (0.122 wide, 0.085 high) up to the finial's neck. */
const CAP = [
  [0.12, 0.304],
  [0.12, 0.344],
  [0.134, 0.344],
  [0.138, 0.348],
  [0.138, 0.358],
  [0.134, 0.362],
  [0.122, 0.362],
  [0.1146, 0.3911],
  [0.0935, 0.4166],
  [0.0647, 0.4341],
  [0.0377, 0.4428],
  [0.017, 0.4462],
];
const FINIAL = [
  CAP[CAP.length - 1],
  [0.012, 0.45],
  [0.01, 0.456],
  [0.014, 0.462],
  [0.021, 0.469],
  [0.024, 0.477],
  [0.022, 0.485],
  [0.016, 0.4915],
  [0.008, 0.4955],
  [0, 0.4965],
];
/** A boot and its leg in one piece: a flat sole, a rounded toe up to the ankle, then a collar 3 mm into the plinth. */
const BOOT_PROFILE = [
  [0, 0],
  [0.044, 0],
  [0.05, 0.005],
  [0.052, 0.013],
  [0.049, 0.024],
  [0.042, 0.034],
  [0.034, 0.042],
  [0.03, 0.05],
  [0.03, 0.061],
  [0.034, 0.068],
  [0.039, 0.072],
  [0.041, 0.075],
  [0, 0.075],
];
const BOOT = { sides: 12, x: 0.08, z: 0.03, ankle: 0.05, toe: 1.1, heel: 0.12, splay: 0.15 };
/**
 * The turned body's hand-made wobble, as a fraction of the radius. It varies with the angle round the axis only, so
 * every facet stays flat (one tone, no split quads), every seam stays welded and the collars keep an even thickness.
 */
const WOBBLE = 0.012;
const FACE = { lift: 0.056, spacing: 0.064, size: 0.028, roll: 0.09 };

/** Moves `object` so its lowest point sits on y = 0 and whatever touches the ground is centred on X/Z. */
function ground(THREE, object) {
  object.updateMatrixWorld(true);
  const points = [];
  object.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
  });
  const low = Math.min(...points.map((p) => p.y));
  const footprint = new THREE.Box3();
  for (const p of points) if (p.y <= low + 0.004) footprint.expandByPoint(p);
  const centre = footprint.getCenter(new THREE.Vector3());
  object.position.set(object.position.x - centre.x, object.position.y - low, object.position.z - centre.z);
}

/**
 * The fluted drum: an open octagonal prism from `bottom` to `top`, its corners on `radius` like the lathe rings, with
 * a rounded groove down the middle of every facet. Its open ends sit on the collars' ledges.
 */
function flutedDrum(THREE, { radius, bottom, top, groove }) {
  const ring = [];
  for (let k = 0; k < SIDES; k++) {
    const from = Math.PI / SIDES + (2 * Math.PI * k) / SIDES;
    const to = from + (2 * Math.PI) / SIDES;
    const mid = (from + to) / 2;
    for (const [along, depth] of FLUTE) {
      const x = radius * (Math.sin(from) + (Math.sin(to) - Math.sin(from)) * along) - Math.sin(mid) * groove * depth;
      const z = radius * (Math.cos(from) + (Math.cos(to) - Math.cos(from)) * along) - Math.cos(mid) * groove * depth;
      ring.push([x, z]);
    }
  }
  const positions = [];
  ring.forEach(([x0, z0], i) => {
    const [x1, z1] = ring[(i + 1) % ring.length];
    positions.push(x0, bottom, z0, x1, bottom, z1, x0, top, z0);
    positions.push(x1, top, z1, x0, top, z0, x1, bottom, z1);
  });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/** The outer edge of each boot's sole, metres either side of the middle: Kerbkin leans out on it to peek. */
const EDGE = 0.132;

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
  const bolly = new THREE.Group();
  const feet = [];
  root.add(bolly);
  const lathe = (profile, colour, sides = SIDES) =>
    kit.mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides, Math.PI / sides), colour);
  const smooth = (t) => {
    const s = Math.min(1, Math.max(0, t));
    return s * s * (3 - 2 * s);
  };

  const boots = new THREE.Group();
  for (const side of [-1, 1]) {
    const boot = lathe(BOOT_PROFILE, "stone", BOOT.sides);
    kit.deform(boot, (v) => {
      const toe = 1 - smooth(v.y / BOOT.ankle);
      if (toe <= 0) return;
      v.z *= 1 + (v.z > 0 ? BOOT.toe : BOOT.heel) * toe;
      v.x *= 1 + 0.08 * toe;
    });
    boot.position.set(side * BOOT.x, 0, BOOT.z);
    boot.rotation.y = side * BOOT.splay;
    boots.add(boot);
    feet.push({ side, boot });
  }
  bolly.add(boots);

  const shell = new THREE.Group();
  const gold = new THREE.Group();
  const cream = new THREE.Group();
  shell.add(lathe(PLINTH, "navy"), kit.mesh(flutedDrum(THREE, DRUM), "navy"), lathe(CAP, "navy"));
  gold.add(lathe(COLLAR_LOW, "yellow"), lathe(COLLAR_MID, "yellow"), lathe(COLLAR_TOP, "yellow"), lathe(FINIAL, "yellow"));
  cream.add(lathe(BAND, "cream"));
  const body = new THREE.Group();
  body.add(shell, gold, cream);
  kit.texture(shell, "specks", { colour: "navy-light", size: 0.025, density: 0.03, strength: 0.6 });
  kit.texture(gold, "specks", { colour: "yellow-light", size: 0.018, density: 0.12, strength: 0.9 });
  const phases = [kit.random(), kit.random()].map((r) => r * 2 * Math.PI);
  const wobble = (angle) => 1 + WOBBLE * (0.6 * Math.sin(2 * angle + phases[0]) + 0.4 * Math.sin(3 * angle + phases[1]));
  kit.deform(body, (v) => {
    const scale = wobble(Math.atan2(v.x, v.z));
    v.x *= scale;
    v.z *= scale;
  });
  bolly.add(body);
  kit.tone(bolly, { light: 0.6 });

  const [bandRadius, bandBottom] = BAND[0];
  const corner = Math.PI / SIDES;
  const face = kit.face({
    y: bandBottom + FACE.lift,
    z: bandRadius * Math.cos(corner) * ((wobble(corner) + wobble(-corner)) / 2),
    spacing: FACE.spacing,
    size: FACE.size,
  });
  face.rotation.z = FACE.roll;
  bolly.add(face);

  ground(THREE, bolly);

  // The rig: the body at the base centre holds everything, and each boot is a leg pivoting at its hip in the plinth.
  root.updateMatrixWorld(true);
  const rig = rigPart(THREE, "body", root);
  rig.add(bolly);
  for (const { side, boot } of feet) {
    const hip = bolly.localToWorld(new THREE.Vector3(side * BOOT.x, BOOT_PROFILE.at(-1)[1] - 0.003, BOOT.z));
    rigPart(THREE, side < 0 ? "leg-l" : "leg-r", rig, hip.toArray()).attach(boot);
  }
  return root;
}

export const motion = { amplitude: 0.8, weight: 1.2 };

/**
 * Body keys at `at` that lean Kerbkin by `angle` about z, round the sole edge of the boot it leans towards so that boot
 * stays planted, turned `yaw` about its axis.
 */
const lean = (at, angle, yaw, key = {}) => {
  const edge = -Math.sign(angle) * EDGE;
  return { at, rotation: [0, yaw, angle], position: [edge * (1 - Math.cos(angle)), -edge * Math.sin(angle), 0], ...key };
};
const REACT = 20;
const frame = (f) => f / (REACT - 1);

/** Kerbkin's react: a steady flinch, then it leans out on one boot to peek round at you, head tilted, and blinks. */
export const clips = {
  react: {
    fps: 30,
    frames: REACT,
    loop: false,
    tracks: {
      body: {
        arc: false,
        keys: [
          lean(0, 0, 0, { squash: 1 }),
          lean(0.15, 0, 0, { squash: 0.9, ease: "out" }),
          lean(0.35, -0.09, 0.15, { squash: 1.05 }),
          lean(0.6, -0.1, 0.18, { squash: 1 }),
          lean(0.8, 0, 0, { squash: 0.95 }),
          lean(0.9, 0, 0, { squash: 1.02 }),
          lean(1, 0, 0, { squash: 1 }),
        ],
      },
      "leg-l": [
        { at: 0.15, rotation: [0, 0, 0] },
        { at: 0.4, rotation: [0, 0, 0.08] },
        { at: 0.6, rotation: [0, 0, 0.06] },
        { at: 0.8, rotation: [0, 0, 0] },
      ],
      face: [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.35, rotation: [0, 0, 0.12] },
        { at: 0.68, rotation: [0, 0, 0.1] },
        { at: 0.85, rotation: [0, 0, 0] },
      ],
      eyes: [
        { at: frame(9), scale: [1, 1, 1], ease: "linear" },
        { at: frame(10), scale: [1, 0.1, 1] },
        { at: frame(11), scale: [1, 0.1, 1], ease: "linear" },
        { at: frame(12), scale: [1, 1, 1] },
      ],
    },
  },
};
