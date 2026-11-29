export const meta = {
  id: "cathedral-angel",
  name: "Seraphine",
  object: "carved stone angel statue",
  family: "statue/monument",
  notes: "Serene, kind and dozy: a stone angel in a round bell robe with deep folds, wide sleeves meeting over praying hands, a rolled collar, carved curls, two wings of stacked scalloped feather rows, a pale-gold halo slipping to one side, a carved trim band round the hem and two stone toes peeking out.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/** The body (robe, sleeves, hands, toes and collar) is narrowed in x and z by `width`; the head is not. */
const BODY = { width: 0.88 };
/** The rolled hem and its carved band, as [radius, y] from the closed base up: one surface with the robe above it. */
const HEM = [
  [0, 0],
  [0.148, 0],
  [0.165, 0.006],
  [0.171, 0.018],
  [0.168, 0.03],
  [0.158, 0.037],
];
/** The bell robe's profile from above the hem band to the shoulders, as [radius, y], smoothed by a spline. */
const ROBE = [
  [0.157, 0.044],
  [0.163, 0.085],
  [0.148, 0.15],
  [0.122, 0.212],
  [0.09, 0.258],
  [0.05, 0.292],
];
/** The robe's top, tucked inside the collar and closed. */
const NECK = [
  [0.03, 0.302],
  [0, 0.302],
];
/** Folds: the robe is turned on 2 × `count` segments and every other one pushed out, for straight vertical pleats. */
const FOLDS = { count: 8, depth: 0.1 };
/** The toes sit under the two front pleat troughs; the hem arches `lift` m over each, fading out by `top`. */
const TOE = { angle: Math.PI / 8, radius: 0.034, scale: [1, 0.72, 1.4], centre: 0.142, y: 0.004, lift: 0.024, top: 0.065 };
/**
 * Each sleeve is one swept form: from inside the robe at the shoulder, out through a soft elbow, to a bell cuff
 * with a rolled lip and a hollow opening. `path` and the cuff are for the right arm, in body space.
 */
const SLEEVE = {
  path: [
    [0.055, 0.255, 0.025],
    [0.09, 0.232, 0.068],
    [0.102, 0.198, 0.108],
    [0.075, 0.176, 0.15],
    [0.026, 0.182, 0.17],
  ],
  rings: 8,
  sides: 10,
  radius: [0.02, 0.044],
  /** The cuff past the path's end, as [distance along the sleeve, radius]: lip, rim, then a shallow opening. */
  cuff: [
    [0.003, 0.048],
    [0.006, 0.044],
    [0.005, 0.032],
    [-0.001, 0.024],
    [-0.002, 0],
  ],
};
const HANDS = { length: 0.095, width: 0.046, thick: 1.8, y: 0.15, z: 0.18, tilt: -0.15 };
const HEAD = { y: 0.376, radius: 0.092, flat: 0.074, roll: 0.08 };
const FACE = { y: -0.008, spacing: 0.074, size: 0.03 };
/**
 * Carved curls: rounded lumps raised out of the skull itself, round the back and sides and clear of the halo. Each
 * is a cosine dome `height` high and `spread` wide; where two meet, the higher wins, so a groove parts them.
 */
const CURLS = {
  height: 0.02,
  spread: (32 * Math.PI) / 180,
  directions: [
    [0, 0.75, -0.66],
    [0, 0.28, -0.96],
    [0.7, 0.5, -0.5],
    [-0.7, 0.5, -0.5],
    [0.45, 0.4, -0.8],
    [-0.45, 0.4, -0.8],
    [0.92, -0.05, -0.38],
    [-0.92, -0.05, -0.38],
  ],
};
const HALO = { radius: 0.06, tube: 0.013, y: 0.123, z: -0.02, slip: 0.22, tilt: -0.18 };
/** Feather rows per wing, top to bottom: each wider and lower, with a scalloped lower edge, fanned about its root. */
const ROWS = [
  { width: 0.15, height: 0.08, y: 0.15, scallops: 3, fan: 0.15 },
  { width: 0.19, height: 0.09, y: 0.08, scallops: 3, fan: 0.04 },
  { width: 0.22, height: 0.09, y: 0, scallops: 4, fan: -0.08 },
];
/**
 * A wing's root sits in the robe's back at shoulder-blade height (world space, right wing), behind the head. The
 * rows lie in parallel layers, the bottom row against the robe and each higher row a full `depth` further back, so
 * its feather tips rest on the row below without cutting into it. `taper` thins each row towards its feather tips;
 * `scallop` is how deep a feather tip is against its half-width. `cup` curls each row back towards its outer end, so
 * its face breaks into facets that tone; the narrower rows above curl more, so the layers part and never cross.
 */
const WING = { root: [0.074, 0.16, -0.097], sweep: 0.38, lift: 0.1, tilt: -0.1, depth: 0.012, taper: 0.45, scallop: 0.65, cup: 0.02 };
/** The head's pivot: the nape, just above the collar. The wings pivot together, at the spine between their roots. */
const NAPE = [0, 0.29, 0];
const SPINE = [0, WING.root[1], WING.root[2]];

/** Serene, kind and dozy: slow, soft and a little heavy, as stone should be. */
export const motion = { amplitude: 0.7, tempo: 0.7, weight: 1.1 };

const IDLE = 90;
/**
 * Seraphine's idle replaces the library's: a slow 3 s breath, the head swaying and nodding off as she dozes, eyes
 * closing for longer as it dips, and the wings and halo drifting after it with a gentle lag.
 */
export const clips = {
  idle: {
    fps: 30,
    frames: IDLE,
    loop: true,
    tracks: {
      body: [{ at: 0, squash: 1 }, { at: 0.5, squash: 1.025 }, { at: 1, squash: 1 }],
      head: {
        offset: 6 / IDLE,
        keys: [
          { at: 0, rotation: [0, 0, 0] },
          { at: 0.25, rotation: [0.04, 0, 0.05] },
          { at: 0.5, rotation: [0.08, 0, 0] },
          { at: 0.75, rotation: [0.03, 0, -0.05] },
          { at: 1, rotation: [0, 0, 0] },
        ],
      },
      eyes: [
        { at: 0.5, scale: [1, 1, 1] },
        { at: 0.53, scale: [1, 0.1, 1] },
        { at: 0.6, scale: [1, 0.1, 1] },
        { at: 0.64, scale: [1, 1, 1] },
      ],
      "extra-wings": {
        offset: 10 / IDLE,
        keys: [
          { at: 0, rotation: [0, 0, 0] },
          { at: 0.25, rotation: [0, 0, 0.03] },
          { at: 0.75, rotation: [0, 0, -0.03] },
          { at: 1, rotation: [0, 0, 0] },
        ],
      },
      "extra-halo": {
        offset: 12 / IDLE,
        keys: [
          { at: 0, rotation: [0, 0, 0], position: [0, 0, 0] },
          { at: 0.25, rotation: [0, 0, 0.07], position: [0, 0.003, 0] },
          { at: 0.5, position: [0, 0, 0] },
          { at: 0.75, rotation: [0, 0, -0.07], position: [0, 0.003, 0] },
          { at: 1, rotation: [0, 0, 0], position: [0, 0, 0] },
        ],
      },
    },
  },
};

/** A feather row's outline: a softly arched top from the root, a rounded outer end, and `scallops` rounded feather tips below. */
function rowShape(THREE, { width, height, scallops }) {
  const shape = new THREE.Shape();
  shape.moveTo(0, height * 0.8);
  shape.quadraticCurveTo(width * 0.35, height * 1.06, width * 0.7, height);
  shape.quadraticCurveTo(width, height * 0.95, width, height * 0.35);
  const r = width / (2 * scallops);
  for (let k = 0; k < scallops; k++) {
    const cx = width - r * (2 * k + 1);
    for (const t of [0.2, 0.4, 0.6, 0.8, 1]) {
      shape.lineTo(cx + r * Math.cos(t * Math.PI), -WING.scallop * r * Math.sin(t * Math.PI));
    }
  }
  return shape;
}

/**
 * A closed faceted tube through `rings` ({ centre, tangent, radius }), `sides` facets round. The rings are carried
 * along without twisting, as kit.tube does, so the winding faces outwards; a ring of radius 0 closes it to a point.
 */
function sweptTube(THREE, rings, sides) {
  const front = new THREE.Vector3(0, 0, 1);
  if (Math.abs(front.dot(rings[0].tangent)) > 0.999) front.set(0, 1, 0);
  const turn = new THREE.Quaternion();
  const loops = rings.map(({ centre, tangent, radius }, i) => {
    if (i > 0) front.applyQuaternion(turn.setFromUnitVectors(rings[i - 1].tangent, tangent));
    front.addScaledVector(tangent, -front.dot(tangent)).normalize();
    const across = new THREE.Vector3().crossVectors(front, tangent);
    return Array.from({ length: sides }, (_, j) => {
      const angle = Math.PI / 2 + Math.PI / sides + (2 * Math.PI * j) / sides;
      return centre.clone().addScaledVector(across, radius * Math.cos(angle)).addScaledVector(front, radius * Math.sin(angle));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i + 1 < loops.length; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      triangle(loops[i][j], loops[i][k], loops[i + 1][k]);
      triangle(loops[i][j], loops[i + 1][k], loops[i + 1][j]);
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/**
 * A rig part (design/ANIMATION.md): a group named `name` in `parent`, pivoting at `pivot` (root space), that takes
 * in `children` where they already are. It is never rotated at rest, because the pipeline tones each part's faces in
 * the part's own space.
 */
function part(THREE, parent, name, pivot, children) {
  const group = new THREE.Group();
  group.name = name;
  parent.add(group);
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(pivot.clone()));
  for (const child of children) group.attach(child);
  return group;
}

/** One sleeve's rings: a buried closed start, the path with a radius growing towards the cuff, then the cuff. */
function sleeveRings(THREE, side) {
  const curve = new THREE.CatmullRomCurve3(SLEEVE.path.map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
  const [start, end] = SLEEVE.radius;
  const rings = [];
  for (let i = 0; i <= SLEEVE.rings; i++) {
    const t = i / SLEEVE.rings;
    rings.push({ centre: curve.getPoint(t), tangent: curve.getTangent(t), radius: start + (end - start) * (0.85 * t + 0.15 * t ** 4) });
  }
  const first = rings[0];
  rings.unshift({ centre: first.centre.clone().addScaledVector(first.tangent, -0.004), tangent: first.tangent, radius: 0 });
  const last = rings[rings.length - 1];
  for (const [along, radius] of SLEEVE.cuff) {
    rings.push({ centre: last.centre.clone().addScaledVector(last.tangent, along), tangent: last.tangent, radius });
  }
  return rings;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const stone = new THREE.Group();
  root.add(stone);
  const body = new THREE.Group();
  body.scale.set(BODY.width, 1, BODY.width);
  stone.add(body);

  const smooth = new THREE.SplineCurve(ROBE.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(10);
  const profile = [...HEM.map(([r, y]) => new THREE.Vector2(r, y)), ...smooth, ...NECK.map(([r, y]) => new THREE.Vector2(r, y))];
  const robe = kit.mesh(new THREE.LatheGeometry(profile, 2 * FOLDS.count), "stone");
  kit.deform(robe, (v) => {
    const angle = Math.atan2(v.x, v.z);
    const k = 1 + FOLDS.depth * Math.cos(FOLDS.count * angle);
    v.x *= k;
    v.z *= k;
    const near = Math.max(0, 1 - Math.abs(Math.abs(angle) - TOE.angle) / TOE.angle);
    if (v.x * v.x + v.z * v.z > 1e-8 && v.y < TOE.top) v.y += TOE.lift * near * (1 - v.y / TOE.top);
  });
  body.add(robe);

  for (const side of [-1, 1]) {
    body.add(kit.mesh(sweptTube(THREE, sleeveRings(THREE, side), SLEEVE.sides), "stone"));

    const toe = kit.sphere(TOE.radius, "stone");
    kit.deform(toe, (v) => {
      v.y = Math.max(v.y, -TOE.y / TOE.scale[1]);
    });
    toe.scale.set(...TOE.scale);
    toe.rotation.y = side * TOE.angle;
    toe.position.set(side * Math.sin(TOE.angle) * TOE.centre, TOE.y, Math.cos(TOE.angle) * TOE.centre);
    body.add(toe);
  }
  const hands = kit.leaf(HANDS.length, HANDS.width, "stone");
  hands.scale.z = HANDS.thick;
  hands.position.set(0, HANDS.y, HANDS.z);
  hands.rotation.x = HANDS.tilt;
  body.add(hands);

  const collar = kit.torus(0.062, 0.02, "stone", { segments: 12, sides: 6 });
  collar.position.y = ROBE[ROBE.length - 1][1];
  collar.rotation.x = Math.PI / 2;
  body.add(collar);

  const head = new THREE.Group();
  head.position.y = HEAD.y;
  head.rotation.z = HEAD.roll;
  stone.add(head);
  const skull = kit.sphere(HEAD.radius, "stone", { detail: 3 });
  const curls = CURLS.directions.map((d) => new THREE.Vector3(...d).normalize());
  kit.deform(skull, (v) => {
    const n = v.clone().normalize();
    const dome = (d) => {
      const off = Math.acos(Math.min(1, n.dot(d)));
      return off < CURLS.spread ? 0.5 + 0.5 * Math.cos((Math.PI * off) / CURLS.spread) : 0;
    };
    v.addScaledVector(n, CURLS.height * Math.max(...curls.map(dome)));
    v.z = Math.min(v.z, HEAD.flat);
  });
  head.add(skull);

  const wings = new THREE.Group();
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * WING.root[0], WING.root[1], WING.root[2]);
    wing.scale.x = side;
    wing.rotation.set(WING.tilt, side * WING.sweep, side * WING.lift);
    ROWS.forEach((row, i) => {
      const geometry = new THREE.ExtrudeGeometry(rowShape(THREE, row), { depth: WING.depth, bevelEnabled: false, curveSegments: 4 });
      const feathers = kit.mesh(geometry, "stone");
      const bottom = -WING.scallop * (row.width / (2 * row.scallops));
      const top = row.height * 1.02;
      kit.deform(feathers, (v) => {
        if (v.z > WING.depth / 2) return;
        const up = Math.min(1, Math.max(0, (v.y - bottom) / (top - bottom)));
        v.z = WING.depth * (1 - WING.taper) * (1 - up);
      });
      kit.deform(feathers, (v) => {
        v.z -= WING.cup * (v.x / row.width) ** 2;
      });
      feathers.position.set(0, row.y, -(ROWS.length - i) * WING.depth);
      feathers.rotation.z = row.fan;
      wing.add(feathers);
    });
    wings.add(wing);
  }
  root.add(wings);
  kit.jitter(stone);

  const halo = new THREE.Group();
  halo.position.set(0, HALO.y, HALO.z);
  halo.rotation.set(HALO.tilt, 0, HALO.slip);
  const ring = kit.torus(HALO.radius, HALO.tube, "yellow", { segments: 12, sides: 6 });
  ring.rotation.x = Math.PI / 2;
  halo.add(ring);
  head.add(kit.jitter(halo));

  head.add(kit.face({ y: FACE.y, z: HEAD.flat + 0.0015, spacing: FACE.spacing, size: FACE.size }));

  kit.tone(root);
  kit.texture(body, "specks", { colour: "cream-shade", size: 0.04, density: 0.06, strength: 0.3 });

  root.updateWorldMatrix(true, true);
  const rig = part(THREE, root, "body", new THREE.Vector3(), [stone, wings]);
  part(THREE, rig, "extra-wings", new THREE.Vector3(...SPINE), [wings]);
  const neck = part(THREE, rig, "head", new THREE.Vector3(...NAPE), [head]);
  part(THREE, neck, "extra-halo", halo.getWorldPosition(new THREE.Vector3()), [halo]);
  return root;
}
