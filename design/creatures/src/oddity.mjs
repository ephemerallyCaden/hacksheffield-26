export const meta = {
  id: "oddity",
  name: "Oddling",
  object: "anything odd or quirky without its own species",
  family: "oddity",
  notes: "Curious, giggly and wobbly: a chunky, lopsided peach with a dimple at the stalk and a suture line down one side, painted from a pale peach-pink crown down to a deep red bottom, with a few large warm painted spots and a shine spot, a green stalk with one jaunty leaf, a small face and sky-blue boots, wobbling to one side.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/**
 * The peach, on the unit sphere: `detail` is the icosphere's, `cleft` and `dimple` are depths as a share of the radius,
 * and below `floor` the bottom is squashed to `squash` of its depth, level once the peach wobbles, so it sits flat.
 */
const PEACH = {
  radius: 0.185,
  stretch: 1.15,
  detail: 6,
  cleft: 0.17,
  cleftWidth: 0.3,
  dimple: 0.07,
  dimpleWidth: 0.42,
  lobe: 0.07,
  floor: -0.72,
  squash: 0.22,
  face: 0.9,
};
/** Below this height on the unit sphere the peach is painted red: the bottom of the gradient. */
const RED_BELOW = -0.36;
const WOBBLE = 0.12;
/** `proud`: how far the eyes and the middle of the mouth stand out of the flesh, in metres. */
const FACE = { y: 0.012, spacing: 0.08, size: 0.03, roll: -0.075, eyesProud: 0.0045, mouthProud: 0.003 };
/** The stalk grows `rise` metres out of the dimple's floor, leaning by `lean` [x, z] at its tip. */
const STALK = { x: 0.004, z: -0.006, radius: 0.012, rise: 0.08, lean: [0.016, 0.01], segments: 10 };
/**
 * The suture: a pink-shade groove down the front-right, `azimuth` from +Z towards +X, from `from` to `to` radians below
 * the top. It is a lens of the peach's own facets, `width` radians either side of the arc about its chord, so it
 * tapers to nothing at both ends, and `depth` deep (a share of the radius) in the middle.
 */
const SUTURE = { azimuth: 1.05, from: 0.12, to: 1.85, width: 0.1, depth: 0.027 };
/** The shine: a round cap of the peach's own facets, `angle` radians across from its centre, painted white-light. */
const SHINE = { at: [-0.42, 0.55, 0.72], angle: 0.18 };
/**
 * Boots: lathed, then stretched forward into a toe below the waist, `x` either side of the middle of the peach's
 * level floor. The body clears every boot by `gap`.
 */
const BOOT = { x: 0.09, forward: [0, 0.02], splay: 0.14, toe: 1.32, heel: 1.08, segments: 12, gap: 0.01 };
/** A boot's outline, [radius, height] from the middle of its flat sole: a round dome, a waist and a rolled cuff. */
const BOOT_PROFILE = [
  [0, 0],
  [0.034, 0],
  [0.048, 0.003],
  [0.056, 0.011],
  [0.058, 0.022],
  [0.055, 0.035],
  [0.047, 0.047],
  [0.037, 0.056],
  [0.031, 0.061],
  [0.034, 0.067],
  [0.027, 0.074],
];
/**
 * The ankle above the cuff, [radius, height] from the body's underside right above each ring point: a short shaft that
 * flares out along the skin, its last ring hidden inside the body, so the leg melts into the body like the stalk into
 * its dimple.
 */
const ANKLE = [
  [0.026, -0.0075],
  [0.0268, -0.0047],
  [0.0285, -0.0027],
  [0.0308, -0.0014],
  [0.0328, -0.0007],
  [0.036, 0.004],
];
/**
 * The leaf grows from `at` (a share of the stalk's rise) up the stalk's axis, drooping `out` radians from upright
 * towards `yaw`, turned `roll` about its length so its face tips up to the sky, and bent back by `curl`. It droops
 * less, if it must, until every point of it clears the skin straight below it by `gap`.
 */
const LEAF = { out: 1.2, yaw: -0.5, roll: -0.4, curl: -0.5, at: 0.55, gap: 0.004 };
/**
 * The leaf's rows, base to tip: [distance along it, half-width, half-thickness] in metres. A round petiole starts on
 * the stalk's axis, swells a little where it leaves the stalk and flares into a broad blade that ends in a blunt tip.
 */
const LEAF_ROWS = [
  [0, 0.006, 0.006],
  [0.012, 0.0062, 0.0062],
  [0.02, 0.0046, 0.0046],
  [0.027, 0.0048, 0.0048],
  [0.034, 0.011, 0.0056],
  [0.045, 0.024, 0.0062],
  [0.063, 0.034, 0.0066],
  [0.08, 0.032, 0.0064],
  [0.097, 0.025, 0.0058],
  [0.112, 0.016, 0.005],
  [0.122, 0.008, 0.004],
  [0.129, 0, 0],
];
const LEAF_SIDES = 8;

/** 0 below `from`, 1 above `to`, and an S-curve between. */
const smooth = (x, from, to) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 0 below -band, x above band, and a quadratic between: a clamp that eases in, so it leaves no crease. */
const ramp = (x, band) => (x <= -band ? 0 : x >= band ? x : (x + band) ** 2 / (4 * band));

/** Straight up once the peach wobbles, in the unit sphere's space (before it is stretched). */
const UP = [Math.sin(WOBBLE), PEACH.stretch * Math.cos(WOBBLE)];
const LEVEL = UP.map((c) => c / Math.hypot(...UP));

/**
 * A point on the peach, from a point on the unit sphere: a cleft over the top and down the back, a dimple at the
 * stalk, the suture's `groove`, a bigger left lobe, a flat base and a flat front for the face, all blended smoothly.
 */
function peach(v, groove) {
  const n = v.clone().normalize();
  const where = smooth(n.y, -0.2, 0.4) * smooth(-n.z, -0.55, -0.15);
  const cleft = PEACH.cleft * Math.exp(-((n.x / PEACH.cleftWidth) ** 2)) * where;
  const dimple = PEACH.dimple * Math.exp(-((Math.acos(Math.min(1, n.y)) / PEACH.dimpleWidth) ** 2));
  v.multiplyScalar(1 - cleft - dimple - groove(n));
  const lobe = smooth(-n.x, -0.3, 0.3);
  v.x *= 1 + PEACH.lobe * lobe;
  v.y *= 1 + (PEACH.lobe / 2) * lobe;
  const squash = (1 - PEACH.squash) * ramp(PEACH.floor - (v.x * LEVEL[0] + v.y * LEVEL[1]), 0.1);
  v.x += LEVEL[0] * squash;
  v.y += LEVEL[1] * squash;
  v.z -= 0.8 * ramp(v.z - PEACH.face, 0.1);
  return v.set(v.x * PEACH.radius, v.y * PEACH.radius * PEACH.stretch, v.z * PEACH.radius);
}

/**
 * `triangles` ([a, b, c] Vector3s) with every one that `plane` crosses split into pieces on either side, where `keep`
 * allows a cut at that point. Each edge is cut at the same point from both of its triangles, and a triangle with only
 * one of its two crossings kept is split from that cut to its opposite corner, so the mesh stays watertight.
 */
function cut(triangles, { normal, offset }, keep = () => true) {
  const before = (a, b) => a.x < b.x || (a.x === b.x && (a.y < b.y || (a.y === b.y && a.z < b.z)));
  const crossing = (a, b, da, db) => (before(a, b) ? a.clone().lerp(b, da / (da - db)) : b.clone().lerp(a, db / (db - da)));
  const out = [];
  for (const triangle of triangles) {
    const d = triangle.map((p) => {
      const distance = p.dot(normal) - offset;
      return Math.abs(distance) < 1e-6 ? 0 : distance;
    });
    const crosses = [0, 1, 2].filter((i) => d[i] * d[(i + 1) % 3] < 0);
    const points = [null, null, null];
    for (const i of crosses) {
      const point = crossing(triangle[i], triangle[(i + 1) % 3], d[i], d[(i + 1) % 3]);
      if (keep(point)) points[i] = point;
    }
    const kept = crosses.filter((i) => points[i]);
    if (!kept.length) {
      out.push(triangle);
      continue;
    }
    if (kept.length < crosses.length) {
      const [i] = kept;
      const [j, k] = [(i + 1) % 3, (i + 2) % 3];
      out.push([triangle[i], points[i], triangle[k]], [points[i], triangle[j], triangle[k]]);
      continue;
    }
    const sides = [[], []];
    for (let i = 0; i < 3; i++) {
      if (d[i] >= 0) sides[0].push(triangle[i]);
      if (d[i] <= 0) sides[1].push(triangle[i]);
      if (points[i]) for (const polygon of sides) polygon.push(points[i]);
    }
    for (const polygon of sides) for (let i = 1; i + 1 < polygon.length; i++) out.push([polygon[0], polygon[i], polygon[i + 1]]);
  }
  return out;
}

/**
 * The peach as one watertight surface: a fine icosphere cut along the red line, round the shine and along the suture's
 * lens, so each painted area is a set of the body's own facets with a crisp edge, then shaped by `peach`.
 */
function peachBody(THREE, kit) {
  const along = (polar) =>
    new THREE.Vector3(Math.sin(polar) * Math.sin(SUTURE.azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(SUTURE.azimuth));
  const start = along(SUTURE.from);
  const end = along(SUTURE.to);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  const axis = end.clone().sub(start).normalize();
  const out = mid.clone().normalize();
  const side = new THREE.Vector3().crossVectors(axis, out);
  const half = start.distanceTo(end) / 2;
  /** The plane through the suture's chord, turned `angle` about it from the arc. */
  const edge = (angle) => {
    const normal = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(out, -Math.sin(angle));
    return { normal, offset: normal.dot(mid) };
  };
  const lens = [edge(-SUTURE.width), edge(SUTURE.width)];
  const shine = { normal: new THREE.Vector3(...SHINE.at).normalize(), offset: Math.cos(SHINE.angle) };
  const red = { normal: new THREE.Vector3(0, 1, 0), offset: RED_BELOW };
  const beyond = ({ normal, offset }, p) => p.dot(normal) - offset;

  const sphere = new THREE.IcosahedronGeometry(1, PEACH.detail).getAttribute("position");
  let triangles = [];
  for (let i = 0; i < sphere.count; i += 3) triangles.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(sphere, i + k)));
  const minor = (p) => p.clone().sub(mid).dot(out) > 0;
  triangles = cut(cut(triangles, red), shine);
  for (const plane of [lens[0], edge(0), lens[1]]) triangles = cut(triangles, plane, minor);

  const paint = (centre) => {
    if (beyond(red, centre) < 0) return "red";
    if (beyond(shine, centre) > 0) return "white-light";
    if (minor(centre) && beyond(lens[0], centre) > 0 && beyond(lens[1], centre) < 0) return "pink-shade";
    return "pink";
  };
  const buckets = { pink: [], red: [], "pink-shade": [], "white-light": [] };
  for (const triangle of triangles) {
    const centre = triangle[0].clone().add(triangle[1]).add(triangle[2]).divideScalar(3);
    buckets[paint(centre)].push(...triangle.flatMap((p) => [p.x, p.y, p.z]));
  }
  const part = (colour) =>
    kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(buckets[colour], 3)), colour);

  const bump = (x) => (Math.abs(x) < 1 ? (1 - x * x) ** 2 : 0);
  const groove = (n) => {
    const q = n.clone().sub(mid);
    const t = q.dot(axis) / half;
    if (q.dot(out) <= 0 || Math.abs(t) >= 1) return 0;
    return SUTURE.depth * (1 - t * t) * bump(Math.atan2(q.dot(side), q.dot(out)) / (1.6 * SUTURE.width));
  };

  const flesh = new THREE.Group().add(part("pink"), part("red"), part("pink-shade"));
  const body = new THREE.Group().add(flesh, part("white-light"));
  kit.deform(body, (v) => peach(v, groove));
  body.traverse((node) => node.isMesh && node.geometry.computeBoundingSphere());
  return { body, flesh };
}

/** The stalk as one lathe: a flare that sits in the dimple, a shaft tapering to a rounded tip, bent by `STALK.lean`. */
function stalkGeometry(THREE) {
  const { radius: r, rise } = STALK;
  const outline = [
    [0, -0.024],
    [1.9 * r, -0.022],
    [1.6 * r, -0.009],
    [1.35 * r, 0],
    [1.1 * r, 0.008],
    [r, 0.02],
    [0.95 * r, 0.6 * rise],
    [0.78 * r, 0.84 * rise],
    [0.7 * r, 0.9 * rise],
    [0.58 * r, 0.95 * rise],
    [0.34 * r, 0.985 * rise],
    [0, rise],
  ];
  const geometry = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), STALK.segments, Math.PI / STALK.segments);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const t = Math.max(0, position.getY(i)) / rise;
    position.setX(i, position.getX(i) + STALK.lean[0] * t * t);
    position.setZ(i, position.getZ(i) + STALK.lean[1] * t * t);
  }
  return geometry;
}

/** A boot lathed from `outline`, stretched forward into a toe (and a little back into a heel) below its waist. */
function bootGeometry(THREE, outline) {
  const geometry = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), BOOT.segments, Math.PI / BOOT.segments);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    const stretch = (z > 0 ? BOOT.toe : BOOT.heel) - 1;
    position.setZ(i, z * (1 + stretch * (1 - smooth(position.getY(i), 0.035, 0.058))));
  }
  return geometry;
}

/**
 * The leaf as one swept form up +Y from its base at the origin: a ring of `LEAF_SIDES` facets per row of `LEAF_ROWS`,
 * ridged down the middle of its front and back like a midrib and thinning to its edges, bent back by `LEAF.curl`,
 * with a flat cap at the base (inside the stalk), closing at the blunt tip.
 */
function leafGeometry(THREE) {
  const length = LEAF_ROWS.at(-1)[0];
  const rings = LEAF_ROWS.map(([along, half, thick]) => {
    const angle = (LEAF.curl * along) / length;
    const centre = new THREE.Vector3(0, (length / LEAF.curl) * Math.sin(angle), (length / LEAF.curl) * (1 - Math.cos(angle)));
    const tangent = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle));
    const front = new THREE.Vector3(0, -Math.sin(angle), Math.cos(angle));
    const across = new THREE.Vector3().crossVectors(front, tangent);
    return Array.from({ length: LEAF_SIDES }, (_, j) => {
      const turn = (2 * Math.PI * j) / LEAF_SIDES;
      return centre.clone().addScaledVector(across, half * Math.cos(turn)).addScaledVector(front, thick * Math.sin(turn));
    });
  });
  const positions = [];
  const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
  for (let i = 0; i + 1 < rings.length; i++) {
    const [here, next] = [rings[i], rings[i + 1]];
    for (let j = 0; j < LEAF_SIDES; j++) {
      const k = (j + 1) % LEAF_SIDES;
      triangle(here[j], here[k], next[k]);
      if (i + 2 < rings.length) triangle(here[j], next[k], next[j]);
    }
  }
  for (let j = 1; j + 1 < LEAF_SIDES; j++) triangle(rings[0][0], rings[0][j + 1], rings[0][j]);
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/** Every vertex under `object`, in world space. */
function worldPoints(THREE, object) {
  object.updateMatrixWorld(true);
  const points = [];
  object.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
  });
  return points;
}

/** Moves `object` so its lowest point sits on y = 0 and whatever touches the ground is centred on X/Z. */
function ground(THREE, object) {
  const points = worldPoints(THREE, object);
  const low = Math.min(...points.map((p) => p.y));
  const footprint = new THREE.Box3();
  for (const p of points) if (p.y <= low + 0.004) footprint.expandByPoint(p);
  const centre = footprint.getCenter(new THREE.Vector3());
  object.position.set(object.position.x - centre.x, object.position.y - low, object.position.z - centre.z);
}

/** The outer edge of each boot's sole, metres either side of the middle: Oddling wobbles over onto it. */
const EDGE = 0.142;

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
  const wonk = new THREE.Group();
  root.add(wonk);

  const shell = new THREE.Group();
  const { body, flesh } = peachBody(THREE, kit);
  const centre = -Math.min(...worldPoints(THREE, body).map((p) => p.y));
  body.position.y = centre;
  shell.add(body);
  shell.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const hit = (origin, direction) => {
    ray.set(origin, direction);
    return ray.intersectObject(body, true)[0];
  };

  const base = hit(new THREE.Vector3(STALK.x, 1, STALK.z), new THREE.Vector3(0, -1, 0)).point.y;
  const stalk = kit.mesh(stalkGeometry(THREE), "green");
  stalk.position.set(STALK.x, base, STALK.z);
  const leafPivot = new THREE.Group();
  const up = LEAF.at * LEAF.at;
  leafPivot.position.set(STALK.x + STALK.lean[0] * up, base + STALK.rise * LEAF.at, STALK.z + STALK.lean[1] * up);
  leafPivot.rotation.set(0, LEAF.yaw, -LEAF.out, "YXZ");
  const blade = kit.mesh(leafGeometry(THREE), "green");
  blade.rotation.y = LEAF.roll;
  leafPivot.add(blade);
  shell.add(stalk, leafPivot);

  const surface = (x, y) => hit(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).point.z;
  const eyeY = centre + FACE.y;
  const drop = FACE.spacing * 0.55;
  const eyes = Math.max(surface(-FACE.spacing / 2, eyeY), surface(FACE.spacing / 2, eyeY)) + FACE.eyesProud - FACE.size / 4;
  const mouth = surface(0, eyeY - drop) + FACE.mouthProud - FACE.size * 0.2;
  const face = kit.face({ y: eyeY, z: eyes, tilt: Math.atan2(mouth - eyes, drop), spacing: FACE.spacing, size: FACE.size });
  face.rotation.z = FACE.roll;
  shell.add(face);

  const wobble = new THREE.Group();
  wobble.rotation.z = WOBBLE;
  wobble.add(shell);
  wonk.add(wobble);

  wonk.updateMatrixWorld(true);
  const fall = new THREE.Vector3(0, -1, 0);
  const leafGap = () =>
    Math.min(
      ...worldPoints(THREE, leafPivot).map((p) => {
        const skin = hit(new THREE.Vector3(p.x, 1, p.z), fall);
        return skin ? p.y - skin.point.y : Infinity;
      }),
    );
  let droop = LEAF.out;
  while (leafGap() < LEAF.gap) {
    droop -= 0.02;
    if (droop <= 0) throw new Error("the leaf can't clear the peach");
    leafPivot.rotation.z = -droop;
  }

  const middle = body.getWorldPosition(new THREE.Vector3()).x;
  const boots = new THREE.Group();
  const places = [-1, 1].map((side, i) => {
    const place = new THREE.Group();
    place.position.set(middle + side * BOOT.x, 0, BOOT.forward[i]);
    place.rotation.y = side * BOOT.splay;
    boots.add(place);
    return place;
  });
  wonk.add(boots);

  const rise = new THREE.Vector3(0, 1, 0);
  const underside = (x, z) => hit(new THREE.Vector3(x, -1, z), rise)?.point.y;
  wonk.updateMatrixWorld(true);
  const sample = bootGeometry(THREE, BOOT_PROFILE).getAttribute("position");
  let clearance = Infinity;
  for (const place of places) {
    for (let i = 0; i < sample.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(sample, i).applyMatrix4(place.matrixWorld);
      const above = underside(p.x, p.z);
      if (above !== undefined) clearance = Math.min(clearance, above - p.y);
    }
  }
  wobble.position.y = BOOT.gap - clearance;
  wonk.updateMatrixWorld(true);
  const cuff = BOOT_PROFILE.at(-1)[1];
  for (const place of places) {
    const skin = underside(place.position.x, place.position.z);
    const tail = ANKLE.map(([r, y]) => [r, skin + y]);
    const boot = kit.mesh(bootGeometry(THREE, [...BOOT_PROFILE, ...tail, [0, tail.at(-1)[1]]]), "sky");
    place.add(boot);
    place.updateMatrixWorld(true);
    const flare = tail[0][1];
    kit.deform(boot, (v) => {
      if (v.y <= cuff) return;
      const at = place.localToWorld(v.clone());
      v.y += ((underside(at.x, at.z) ?? skin) - skin) * smooth(v.y, cuff, flare);
    });
  }

  kit.tone(flesh, { key: [0.15, 1, 0.3], light: 0.55, shade: -0.3 });
  for (const part of [boots, stalk, leafPivot]) kit.tone(part, { light: 0.6 });
  kit.texture(flesh, "specks", { colour: "red-light", size: 0.035, density: 0.02, strength: 0.35 });

  ground(THREE, wonk);

  // The rig: the body at the base centre holds everything; each boot is a leg pivoting at its cuff, and the stalk
  // pivots in its dimple, carrying the leaf at its stem.
  root.updateMatrixWorld(true);
  const rig = rigPart(THREE, "body", root);
  rig.add(wonk);
  places.forEach((place, i) => {
    rigPart(THREE, i === 0 ? "leg-l" : "leg-r", rig, place.localToWorld(new THREE.Vector3(0, cuff, 0)).toArray()).attach(place);
  });
  const stem = rigPart(THREE, "extra-stalk", rig, stalk.getWorldPosition(new THREE.Vector3()).toArray()).attach(stalk);
  rigPart(THREE, "extra-leaf", stem, leafPivot.getWorldPosition(new THREE.Vector3()).toArray()).attach(leafPivot);
  return root;
}

export const motion = { amplitude: 1.2, wobble: 0.9 };

/**
 * Body keys at `at` that rock Oddling by `angle` about z, round the sole edge of the boot it tips towards, so that boot
 * stays planted.
 */
const rock = (at, angle, key = {}) => {
  const edge = -Math.sign(angle) * EDGE;
  return { at, rotation: [0, 0, angle], position: [edge * (1 - Math.cos(angle)), -edge * Math.sin(angle), 0], ...key };
};
/** Keys turning a part by `angles` ([x, z] radians) at `times`. */
const turns = (times, angles, by = 1) => times.map((at, i) => ({ at, rotation: [angles[i][0] * by, 0, angles[i][1] * by] }));
/** A blink from frame `from` of a clip `span` frame steps long. */
const blink = (from, span) => [0, 1, 2, 3].map((i) => ({ at: (from + i) / span, scale: [1, i === 1 || i === 2 ? 0.1 : 1, 1], ease: "linear" }));

const IDLE = 72;
const IDLE_STALK = [[0, 0], [0, -0.07], [0, 0.03], [0, 0.06], [0, -0.02], [0.03, 0.04], [-0.03, -0.03], [0, 0.01], [0, 0]];
const IDLE_TIMES = [0, 0.2, 0.35, 0.5, 0.62, 0.7, 0.8, 0.9, 1];
const REACT = 16;
const REACT_STALK = [[0, 0], [-0.15, 0.1], [0.1, -0.08], [-0.06, 0.05], [0.03, -0.02], [0, 0]];
const REACT_TIMES = [0, 0.3, 0.45, 0.6, 0.75, 1];

/**
 * Oddling's idle wobbles from boot to boot and breaks into a jelly giggle, its stalk and leaf flopping behind; its react
 * is a jelly boing that rings down in decaying bounces.
 */
export const clips = {
  idle: {
    fps: 30,
    frames: IDLE,
    loop: true,
    tracks: {
      body: {
        arc: false,
        keys: [
          rock(0, 0, { squash: 1 }),
          rock(0.15, -0.045, { squash: 1.03 }),
          rock(0.3, 0, { squash: 1 }),
          rock(0.45, 0.035, { squash: 0.98 }),
          rock(0.55, 0, { squash: 1 }),
          { at: 0.6, squash: 1.035 },
          { at: 0.65, squash: 0.97 },
          { at: 0.7, squash: 1.03 },
          { at: 0.75, squash: 0.975 },
          { at: 0.8, squash: 1.015 },
          { at: 0.88, squash: 1 },
          rock(1, 0, { squash: 1 }),
        ],
      },
      "extra-stalk": { offset: 4 / IDLE, keys: turns(IDLE_TIMES, IDLE_STALK) },
      "extra-leaf": { offset: 6 / IDLE, keys: turns(IDLE_TIMES, IDLE_STALK, 1.5) },
      eyes: blink(30, IDLE),
    },
  },
  react: {
    fps: 30,
    frames: REACT,
    loop: false,
    tracks: {
      body: [
        { at: 0, squash: 1 },
        { at: 0.12, squash: 0.8, ease: "out" },
        { at: 0.3, squash: 1.2 },
        { at: 0.45, squash: 0.9 },
        { at: 0.6, squash: 1.08 },
        { at: 0.75, squash: 0.96 },
        { at: 0.88, squash: 1.02 },
        { at: 1, squash: 1 },
      ],
      "extra-stalk": { offset: 2 / (REACT - 1), keys: turns(REACT_TIMES, REACT_STALK) },
      "extra-leaf": { offset: 3 / (REACT - 1), keys: turns(REACT_TIMES, REACT_STALK, 1.4) },
      eyes: blink(5, REACT - 1),
    },
  },
};
