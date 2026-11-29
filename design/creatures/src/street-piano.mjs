export const meta = {
  id: "street-piano",
  name: "Plinkle",
  object: "a painted public street piano",
  family: "street piano",
  notes: "Playful, show-off and a bit out of tune: a stubby, rounded sky-blue upright piano, community-painted with big cream and yellow daisies and soft cream blobs, a small dot face with a smile on its upper panel above the music rail, a keyboard with four keys that play a tune, the lid tipped up like a little hat, on chunky cream boots with brass pedals for toes.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/** The cabinet's side profile, [z, y, corner radius], before its bevel rounds it out by BEVEL.size on every side. */
const PROFILE = [
  [-0.098, 0.087, 0.012],
  [0.073, 0.087, 0.01],
  [0.073, 0.187, 0],
  [0.153, 0.187, 0.005],
  [0.153, 0.198, 0.004],
  [0.083, 0.198, 0],
  [0.083, 0.418, 0.032],
  [-0.098, 0.418, 0.008],
];
const BEVEL = { size: 0.012, thickness: 0.02, segments: 2 };
/** Half the cabinet's flat width; its rounded sides reach BEVEL.thickness further out. */
const HALF = 0.15;
/** The finished cabinet's faces, after the bevel: the back, the knee board, the shelf, the upper panel and the top. */
const BACK = -0.11;
const BOTTOM = 0.075;
const KNEE = 0.085;
const SHELF = { front: 0.165, top: 0.21 };
const UPPER = 0.095;
const TOP = 0.43;
const KEYS = { count: 12, width: 0.0205, gap: 0.0016, height: 0.016, back: 0.098, front: 0.168, sunk: 0.002 };
/** White keys with a black key after them (C D, D E, F G, G A, A B, …), and the four that play (E, G, C, E). */
const SHARPS = [0, 1, 3, 4, 5, 7, 8, 10];
const PLAYING = [2, 4, 7, 9];
/** The music rail: a ledge across the upper panel just above the keys. */
const RAIL = { width: 0.23, y: 0.243 };
/**
 * The lid, tipped up and a little askew like a hat, on a brass barrel hinge sunk into the flat of the top just in from
 * the back: its back edge is set into the barrel, which is `barrel` thick, so the two join with no gap.
 */
const LID = { width: 0.35, depth: 0.21, thickness: 0.02, corner: 0.035, hinge: -0.082, barrel: 0.016, sunk: 0.002, tip: -0.12, askew: 0.06 };
const HINGE_Y = TOP + LID.barrel - LID.sunk;
const FACE = { y: 0.322, roll: 0.05 };
const BOOT = {
  x: 0.085,
  segments: 12,
  profile: [[0, 0], [0.04, 0], [0.047, 0.007], [0.048, 0.018], [0.04, 0.034], [0.031, 0.046], [0.028, 0.06], [0.031, 0.071], [0.036, 0.079], [0, 0.079]],
  toe: 0.035,
};
const SIDE = HALF + BEVEL.thickness;
/**
 * Painted yellow daisies with cream middles, [x, y, z, radius, turn about y]: a big and a small one on each side, a big
 * one on the back, and one each on the knee board and the upper panel, inside their flat areas.
 */
const DAISIES = [
  [SIDE, 0.32, -0.025, 0.065, Math.PI / 2],
  [SIDE, 0.15, 0.03, 0.035, Math.PI / 2],
  [-SIDE, 0.205, -0.03, 0.065, -Math.PI / 2],
  [-SIDE, 0.36, 0.04, 0.035, -Math.PI / 2],
  [-0.01, 0.29, BACK, 0.07, Math.PI],
  [-0.085, 0.136, KNEE, 0.038, 0],
  [0.112, 0.35, UPPER, 0.032, 0],
];
/** The daisy painted on the lid, [x, z, radius] on its top. */
const LID_DAISY = [0.06, 0.125, 0.06];
const JITTER = 0.0005;

const keyX = (k) => (k - (KEYS.count - 1) / 2) * (KEYS.width + KEYS.gap);

/** `points` ([x, y, radius]) as a closed outline with each corner rounded to its radius, `steps` segments an arc. */
function rounded(THREE, points, steps = 4) {
  const out = [];
  points.forEach(([x, y, r], i) => {
    const corner = new THREE.Vector2(x, y);
    if (!r) return out.push(corner);
    const [px, py] = points[(i + points.length - 1) % points.length];
    const [nx, ny] = points[(i + 1) % points.length];
    const u = new THREE.Vector2(px - x, py - y).normalize();
    const v = new THREE.Vector2(nx - x, ny - y).normalize();
    const half = Math.acos(THREE.MathUtils.clamp(u.dot(v), -1, 1)) / 2;
    const centre = corner.clone().add(u.clone().add(v).normalize().multiplyScalar(r / Math.sin(half)));
    const from = corner.clone().add(u.clone().multiplyScalar(r / Math.tan(half))).sub(centre);
    const to = corner.clone().add(v.clone().multiplyScalar(r / Math.tan(half))).sub(centre);
    let sweep = Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x);
    sweep -= Math.round(sweep / (2 * Math.PI)) * 2 * Math.PI;
    for (let s = 0; s <= steps; s++) out.push(from.clone().rotateAround(new THREE.Vector2(), (sweep * s) / steps).add(centre));
  });
  return out;
}

/** A rig part (design/ANIMATION.md): a group named `name` in `parent`, pivoting at `pivot` (root space), taking in `children` where they are. */
function part(THREE, parent, name, pivot, children) {
  const group = new THREE.Group();
  group.name = name;
  parent.add(group);
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(pivot.clone()));
  for (const child of children) group.attach(child);
  return group;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);

  const cabinet = new THREE.ExtrudeGeometry(new THREE.Shape(rounded(THREE, PROFILE)), {
    depth: 2 * HALF,
    bevelEnabled: true,
    bevelSize: BEVEL.size,
    bevelThickness: BEVEL.thickness,
    bevelSegments: BEVEL.segments,
    curveSegments: 3,
  });
  cabinet.clearGroups();
  shell.add(kit.mesh(cabinet.rotateY(-Math.PI / 2).translate(HALF, 0, 0), "sky"));

  for (const side of [-1, 1]) {
    const cheek = kit.box(0.018, 0.03, 0.058, "sky");
    cheek.position.set(side * 0.144, SHELF.top + 0.012, UPPER + 0.031);
    const batten = kit.box(0.028, 0.29, 0.012, "sky");
    batten.position.set(side * 0.1, 0.255, BACK - 0.004);
    shell.add(cheek, batten);
  }
  const rail = kit.box(RAIL.width, 0.008, 0.018, "sky");
  rail.position.set(0, RAIL.y, UPPER + 0.006);
  shell.add(rail);

  const brass = new THREE.Group();
  for (const side of [-1, 1]) {
    const pedal = kit.box(0.016, 0.009, 0.03, "yellow");
    pedal.position.set(side * 0.022, 0.105, KNEE + 0.012);
    brass.add(pedal);
  }
  const hinge = kit.cylinder(LID.barrel, LID.barrel, 0.3, "yellow", { segments: 10 });
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, HINGE_Y, LID.hinge);
  brass.add(hinge);

  const lidShape = new THREE.Shape(
    rounded(THREE, [[-LID.width / 2, 0, LID.corner], [LID.width / 2, 0, LID.corner], [LID.width / 2, LID.depth, LID.corner], [-LID.width / 2, LID.depth, LID.corner]]),
  );
  const lidGeometry = new THREE.ExtrudeGeometry(lidShape, { depth: LID.thickness, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 3 });
  lidGeometry.clearGroups();
  const lid = kit.mesh(lidGeometry.rotateX(Math.PI / 2).translate(0, LID.thickness / 2, 0.004), "sky");
  const hat = new THREE.Group().add(lid);
  hat.rotation.set(LID.tip, LID.askew, 0, "YXZ");
  hat.position.set(0, HINGE_Y, LID.hinge);

  /** A painted yellow daisy facing +Z: eight petals (4 facets each, tip and valleys on the outline) round a cream middle, 3.5 mm proud, 1 mm sunk. */
  const daisy = (r) => {
    const outline = Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * 2 * Math.PI;
      const reach = r * (0.5 + 0.5 * Math.abs(Math.cos(4 * a)));
      return new THREE.Vector2(Math.cos(a) * reach, Math.sin(a) * reach);
    });
    const petals = kit.mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.0035, bevelEnabled: false }).translate(0, 0, -0.001), "yellow");
    const heart = kit.cylinder(r * 0.3, r * 0.3, 0.005, "cream", { segments: 8 });
    heart.rotation.x = Math.PI / 2;
    heart.position.z = 0.002;
    return new THREE.Group().add(petals, heart);
  };
  for (const [x, y, z, r, turn] of DAISIES) {
    const flower = daisy(r);
    flower.position.set(x, y, z);
    flower.rotation.y = turn;
    brass.add(flower);
  }
  const [dx, dz, dr] = LID_DAISY;
  const crown = daisy(dr);
  crown.position.set(dx, LID.thickness / 2 + 0.004, dz);
  crown.rotation.x = -Math.PI / 2;
  hat.add(crown);

  const keys = [];
  const ivory = new THREE.Group();
  for (let k = 0; k < KEYS.count; k++) {
    const key = kit.box(KEYS.width, KEYS.height, KEYS.front - KEYS.back, "cream");
    key.position.set(keyX(k), SHELF.top + KEYS.height / 2 - KEYS.sunk, (KEYS.front + KEYS.back) / 2);
    ivory.add(key);
    keys.push(key);
  }
  const ebony = new THREE.Group();
  for (const k of SHARPS) {
    const sharp = kit.box(0.0115, 0.012, 0.042, "wire");
    sharp.position.set((keyX(k) + keyX(k + 1)) / 2, SHELF.top + KEYS.height - KEYS.sunk + 0.003, KEYS.back + 0.021);
    ebony.add(sharp);
  }

  const legs = [-1, 1].map((side) => {
    const boot = kit.deform(
      kit.mesh(new THREE.LatheGeometry(BOOT.profile.map(([r, y]) => new THREE.Vector2(r, y)), BOOT.segments, Math.PI / BOOT.segments), "cream"),
      (v) => {
        if (v.y >= BOOT.toe) return;
        const f = 1 - v.y / BOOT.toe;
        v.z = v.z * (1 + 0.35 * f) + 0.018 * f;
      },
    );
    boot.position.set(side * BOOT.x, 0, 0);
    boot.rotation.y = side * 0.12;
    return boot;
  });
  root.add(brass, ivory, ebony, hat, ...legs);

  const face = kit.face({ y: FACE.y, z: UPPER + 0.001 });
  face.rotation.z = FACE.roll;
  root.add(face);

  kit.jitter(root, JITTER);
  kit.tone(root, { light: 0.6 });
  kit.texture(shell, "patches", { colour: "cream", size: 0.08, density: 0.22, strength: 0.45 });
  kit.texture(lid, "patches", { colour: "cream", size: 0.08, density: 0.22, strength: 0.45 });

  root.updateWorldMatrix(true, true);
  const body = part(THREE, root, "body", new THREE.Vector3(), [shell, brass, ivory, ebony, face]);
  legs.forEach((boot, i) => part(THREE, body, i ? "leg-r" : "leg-l", new THREE.Vector3((i ? 1 : -1) * BOOT.x, BOTTOM, 0), [boot]));
  part(THREE, body, "extra-lid", new THREE.Vector3(0, HINGE_Y, LID.hinge), [hat]);
  PLAYING.forEach((k, i) => part(THREE, body, `extra-key-${i + 1}`, new THREE.Vector3(keyX(k), SHELF.top + KEYS.height - KEYS.sunk, KEYS.back), [keys[k]]));
  return root;
}

// ---- Clips: a hum with a tune picked out on four keys, a two-hop flourish, and a show-off pop-out --------------------

const IDLE = 80;
const POPOUT = 36;
const HAPPY = 40;
const REACT = 12;
const DIP = 0.09;
const turn = (x) => ({ rotation: [x, 0, 0] });

/** A key dipping at each clip time in `times`: down in 2 frames, held 1, back up in 3, for a clip `steps` frames long. */
function dips(times, steps) {
  const keys = [{ at: 0, ...turn(0) }];
  for (const t of times) keys.push({ at: t, ...turn(0), ease: "in" }, { at: t + 2 / steps, ...turn(DIP) }, { at: t + 3 / steps, ...turn(DIP), ease: "out" }, { at: t + 6 / steps, ...turn(0) });
  return keys.filter((key, i) => i === 0 || key.at > 0);
}
/** The eyes squeezed shut for 2 frames from clip time `at`, the mouth left still. */
const blink = (at, steps) => [0, 1, 2, 3].map((f) => ({ at: at + f / steps, scale: [1, f === 1 || f === 2 ? 0.1 : 1, 1], ease: "linear" }));
/** Lid keys, `at` clip times, tipping it by `angles` (negative lifts it). */
const flaps = (times, angles) => times.map((at, i) => ({ at, ...turn(angles[i]) }));
const keyTracks = (times, steps) => Object.fromEntries(times.map((list, i) => [`extra-key-${i + 1}`, dips(list, steps)]));

/** A beat of the hum at clip time `b`: a dip and a lift of the body, held to 3% either way. */
const beat = (b) => [{ at: b + 0.06, squash: 0.965, ease: "out" }, { at: b + 0.14, squash: 1.03 }, { at: b + 0.24, squash: 1 }];

export const clips = {
  idle: {
    frames: IDLE,
    loop: true,
    tracks: {
      body: [
        { at: 0, squash: 1, rotation: [0, 0, 0] },
        ...beat(0),
        { at: 0.25, rotation: [0, 0.06, 0] },
        ...beat(0.25),
        { at: 0.5, rotation: [0, 0, 0] },
        ...beat(0.5),
        { at: 0.75, rotation: [0, -0.06, 0] },
        ...beat(0.75),
        { at: 1, squash: 1, rotation: [0, 0, 0] },
      ].sort((a, b) => a.at - b.at),
      "extra-lid": { offset: 3 / IDLE, keys: flaps([0, 0.1, 0.22, 0.35, 0.47, 0.6, 0.72, 0.85, 0.97], [0, -0.07, 0, -0.05, 0, -0.07, 0, -0.05, 0]) },
      ...keyTracks([[0.05, 0.55], [0.15, 0.68], [0.3, 0.8], [0.42]], IDLE),
      eyes: blink(0.4, IDLE),
    },
  },
  popout: {
    frames: POPOUT,
    loop: false,
    jumps: [[0.25, 0.68]],
    tracks: {
      body: {
        arc: false,
        keys: [
          { at: 0, scale: 0, ease: "out" },
          { at: 0.12, scale: 1, squash: 1, position: [0, 0, 0], rotation: [0, 0.5, 0] },
          { at: 0.25, squash: 0.7, position: [0, 0, 0], ease: "out" },
          { at: 0.42, squash: 1.3, position: [0, 0.06, 0] },
          { at: 0.55, squash: 1.1, position: [0, 0.075, 0], ease: "in" },
          { at: 0.6, rotation: [0, 0.5, 0] },
          { at: 0.68, squash: 0.8, position: [0, 0, 0] },
          { at: 0.76, rotation: [0, -0.06, 0] },
          { at: 0.78, squash: 1.08 },
          { at: 0.88, squash: 0.96, rotation: [0, 0, 0] },
          { at: 1, squash: 1 },
        ],
      },
      "extra-lid": { offset: 3 / (POPOUT - 1), keys: flaps([0, 0.25, 0.42, 0.6, 0.7, 0.8, 0.9], [0, 0, -0.45, -0.15, 0.06, -0.06, 0]) },
      ...keyTracks([[0.68], [0.72], [0.76], [0.8]], POPOUT - 1),
      eyes: blink(0.86, POPOUT - 1),
    },
  },
  happy: {
    frames: HAPPY,
    loop: false,
    jumps: [[0.1, 0.38], [0.46, 0.72]],
    tracks: {
      body: {
        arc: false,
        keys: [
          { at: 0, squash: 1, position: [0, 0, 0], rotation: [0, 0, 0] },
          { at: 0.1, squash: 0.82, position: [0, 0, 0], ease: "out" },
          { at: 0.18, squash: 1.18 },
          { at: 0.25, position: [0, 0.065, 0], rotation: [0, 0.35, 0], ease: "in" },
          { at: 0.38, squash: 0.86, position: [0, 0, 0] },
          { at: 0.46, squash: 0.84, position: [0, 0, 0], ease: "out" },
          { at: 0.54, squash: 1.15 },
          { at: 0.6, position: [0, 0.05, 0], rotation: [0, -0.2, 0], ease: "in" },
          { at: 0.72, squash: 0.88, position: [0, 0, 0] },
          { at: 0.8, squash: 1.04, rotation: [0, 0.05, 0] },
          { at: 0.9, squash: 0.99, rotation: [0, 0, 0] },
          { at: 1, squash: 1, position: [0, 0, 0] },
        ],
      },
      "extra-lid": { offset: 2 / (HAPPY - 1), keys: flaps([0, 0.25, 0.38, 0.6, 0.72, 0.82, 0.9], [0, -0.4, 0.05, -0.35, 0.04, -0.03, 0]) },
      ...keyTracks([[0.12, 0.65], [0.17, 0.6], [0.22, 0.55], [0.27, 0.5]], HAPPY - 1),
      eyes: [{ at: 0, scale: [1, 1, 1] }, { at: 0.2, scale: [1, 0.55, 1] }, { at: 0.4, scale: [1, 1, 1] }, { at: 0.55, scale: [1, 0.55, 1] }, { at: 0.75, scale: [1, 1, 1] }],
    },
  },
  react: {
    frames: REACT,
    loop: false,
    tracks: {
      body: [{ at: 0, squash: 1 }, { at: 0.2, squash: 0.82 }, { at: 0.45, squash: 1.15 }, { at: 0.7, squash: 0.95 }, { at: 1, squash: 1 }],
      "extra-lid": { offset: 1 / (REACT - 1), keys: flaps([0, 0.4, 0.7, 0.9], [0, -0.3, 0.04, 0]) },
      "extra-key-3": dips([0.2], REACT - 1),
      eyes: blink(0.45, REACT - 1),
    },
  },
};
