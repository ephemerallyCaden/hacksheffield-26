export const meta = {
  id: "flower-foxglove",
  name: "Foxy",
  object: "a foxglove flower",
  family: "flower/plant",
  notes: "Graceful and curious: a tall, gently nodding spire of pink tubular bells that get smaller towards a tip of closed buds, the bigger bells' dark throats holding two big pale dots. Foxy peeks out of the biggest bell at the bottom, face tipped up, one leaf arm reaching up beside it, on a short thick stem that splits into two leaf feet.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/** The hips, which the body leans from. */
const LEG_TOP = 0.095;
const LEAN = 0.05;
/** The one stem, root to tip, in the body: a thick trunk that narrows into the spire and nods towards +X at the top. */
const SPINE = [[0, 0.064, 0.002], [0, 0.1, -0.001], [0, 0.15, -0.016], [0, 0.2, -0.034], [0, 0.26, -0.038], [0, 0.33, -0.036], [0.003, 0.39, -0.032], [0.012, 0.45, -0.027], [0.022, 0.51, -0.022]];
/**
 * The stem's [height, radius] rings, bottom to top: a rounded crotch, the trunk, the node the arms grow from, the
 * taper into the spire, and the closed green bud the spire ends in.
 */
const GIRTH = [
  [0.064, 0], [0.0672, 0.0144], [0.074, 0.024], [0.0836, 0.0308], [0.0921, 0.0335], [0.1, 0.034],
  [0.126, 0.034], [0.134, 0.0378], [0.146, 0.0378], [0.154, 0.034],
  [0.172, 0.03], [0.19, 0.023], [0.21, 0.017], [0.235, 0.0135],
  [0.29, 0.0125], [0.35, 0.0115], [0.41, 0.0105], [0.455, 0.0102],
  [0.47, 0.0128], [0.484, 0.0136], [0.497, 0.0108], [0.506, 0.0062], [0.51, 0],
];
const STEM_SIDES = 12;
/** The GIRTH ring where the stem is cut in two: the trunk below is the body, and the spire above nods and sways as the head. */
const NECK = 11;
/**
 * Each leg (the +X one; the other mirrors it) as [point, radius] rings: closed off inside the trunk (in the body's
 * space), bending smoothly through the knee, then flaring into the foot leaf and closed off inside it.
 */
const LEG = {
  top: [[[0.011, 0.132, -0.01], 0], [[0.012, 0.124, -0.008], 0.019]],
  bend: [[[0.017, 0.097, -0.002], 0.023], [[0.033, 0.06, 0.006], 0.0215], [[0.051, 0.032, 0.008], 0.021], [[0.058, 0.02, 0.008], 0.022]],
  ankle: [[[0.058, 0.012, 0.008], 0.026], [[0.058, 0.008, 0.008], 0.0265], [[0.058, 0.004, 0.008], 0]],
};
const LEG_SIDES = 8;
/** The foot leaves, grown forward from the heel so the ankle stands on the widest part, 35% along. */
const FEET = { length: 0.13, width: 0.09, curl: -0.35, yaw: 0.5, ankle: 0.35 };
const ARMS = [
  { side: 1, raise: 0.78, swing: -0.15, length: 0.11, width: 0.066, curl: 0.6 },
  { side: -1, raise: -0.25, swing: 0.3, length: 0.098, width: 0.062, curl: 0.45 },
];
/** The node the arms grow from: its height on the stem, and how far out from the stem's middle each leaf starts. */
const NODE = { y: 0.14, inset: 0.026 };
/** The spire nods: everything above `from` leans towards +X. */
const NOD = { from: 0.28, bend: 0.35 };
/** A bell's outside after its neck, as [radius, length] fractions: a narrow back, a swollen belly, a flared lip that turns in to the throat. */
const BELL = [
  [0.5, 0.12],
  [0.72, 0.4],
  [0.8, 0.7],
  [0.93, 0.9],
  [1, 1],
  [0.86, 0.99],
];
const THROAT = [
  [0.86, 0.99],
  [0.6, 0.78],
  [0, 0.64],
];
/** The face bell: its throat stops at a flat pale plate set just inside the lip. */
const PLATE = 0.76;
const PLATE_DEPTH = 0.9;
const FACE_BELL = { y: 0.235, z: -0.04, r: 0.085, length: 0.122, yaw: 0.12, droop: -0.07, neck: 0.12, segments: 12 };
/** The green cup round the face bell's back: its rim, as fractions of the bell's length, is cut into rounded sepals lying on the bell. */
const CALYX = { sepals: 5, tip: 0.3, valley: 0.17, thickness: 0.0025, back: 0.007, rows: [0.12] };
/** The side bells and buds hang from short pedicels: a bell's back is `reach` out from the spire's middle, its neck `neck` × the pedicel's radius. */
const PEDICEL = { radius: 0.0045, reach: 0.024, sides: 6, neck: 1.15 };
const BELL_SEGMENTS = 8;
/**
 * The spire's other bells, [height on the stem, yaw, droop, mouth radius, length, dotted], each the next step up
 * one 137.5° spiral that starts at the face bell, so bells close in height are far apart round the stem.
 */
const BELLS = [
  [0.275, 2.52, 0.42, 0.048, 0.104, false],
  [0.298, -1.363, 0.4, 0.045, 0.097, true],
  [0.327, 1.037, 0.26, 0.042, 0.09, true],
  [0.348, -2.846, 0.38, 0.045, 0.098, false],
  [0.37, -0.446, 0.24, 0.041, 0.088, true],
  [0.391, 1.954, 0.32, 0.041, 0.089, true],
  [0.412, -1.93, 0.3, 0.038, 0.083, false],
  [0.433, 0.47, 0.24, 0.035, 0.077, true],
  [0.452, 2.87, 0.26, 0.031, 0.068, false],
];
/** Closed pink buds by the tip, the spiral's next two steps, on shorter pedicels: [height, yaw, tilt from upright, radius, length]. */
const BUDS = [
  [0.468, -1.013, 1.0, 0.017, 0.04],
  [0.471, 1.387, 1.1, 0.015, 0.036],
];
const BUD = [[0.7, 0.2], [1, 0.55], [0.6, 0.88], [0, 1]];
const BUD_REACH = 0.016;
/** Two pale dots on the lower inside of a throat: [facet, counted round from the bottom one; depth along the bell; radius as a fraction of the mouth]. */
const DOTS = [
  [0, 0.86, 0.17],
  [1, 0.89, 0.15],
];
const FACE = { y: -0.008, spacing: 0.068, size: 0.028 };

/**
 * Graceful and curious: slow, soft moves, the whole spire swaying on the trunk and every bell swinging after it. The
 * raised arm reaches up by the face bell, so each arm is named for the side its library swing opens away from it.
 */
export const motion = { amplitude: 0.85, tempo: 0.9, wobble: 0.5, weight: 1.15 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const v3 = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));
  const lathe = (profile, radius, length, segments, colour) =>
    kit.mesh(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r * radius, h * length)), segments, Math.PI / segments), colour);
  const curve = (points, count) => new THREE.CatmullRomCurve3(points.map(v3)).getPoints(count);

  /** A mesh from a grid of points, `grid[ring][column]`, wound like THREE.LatheGeometry so a lathe-like surface faces out. */
  const surface = (grid, colour) => {
    const positions = [];
    const triangle = (...corners) => corners.forEach((c) => positions.push(c.x, c.y, c.z));
    for (let i = 0; i + 1 < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        const k = (j + 1) % grid[i].length;
        const [a, b, c, d] = [grid[i][j], grid[i][k], grid[i + 1][k], grid[i + 1][j]];
        triangle(a, b, d);
        triangle(c, d, b);
      }
    }
    return kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour);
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

  /**
   * A faceted tube through `rings` ([centre, radius] pairs), `sides` facets round, carried along the path without
   * twisting. A ring of radius 0 closes it to a point, so a tube that starts and ends at 0 has no flat ends. With
   * `cut`, it comes as two tubes, [below, above], cut at that ring, each closed off to a point halfway to the next
   * ring of the other, inside it.
   */
  const taper = (rings, sides, colour, cut) => {
    const centres = rings.map(([p]) => v3(p));
    const last = centres.length - 1;
    const tangents = centres.map((_, i) => centres[Math.min(last, i + 1)].clone().sub(centres[Math.max(0, i - 1)]).normalize());
    const normal = new THREE.Vector3(0, 0, 1);
    if (Math.abs(normal.dot(tangents[0])) > 0.9) normal.set(1, 0, 0);
    const turn = new THREE.Quaternion();
    const grid = centres.map((centre, i) => {
      if (i > 0) normal.applyQuaternion(turn.setFromUnitVectors(tangents[i - 1], tangents[i]));
      normal.addScaledVector(tangents[i], -normal.dot(tangents[i])).normalize();
      const binormal = new THREE.Vector3().crossVectors(tangents[i], normal);
      const radius = rings[i][1];
      return Array.from({ length: sides }, (_, j) => {
        const angle = (2 * Math.PI * (j + 0.5)) / sides;
        return centre.clone().addScaledVector(normal, radius * Math.cos(angle)).addScaledVector(binormal, radius * Math.sin(angle));
      });
    });
    if (cut === undefined) return surface(grid, colour);
    const plug = (towards) => Array.from({ length: sides }, () => centres[cut].clone().lerp(centres[towards], 0.5));
    return [surface([...grid.slice(0, cut + 1), plug(cut + 1)], colour), surface([plug(cut - 1), ...grid.slice(cut)], colour)];
  };

  /** `rings` ([point, radius] pairs) smoothed along a Catmull-Rom curve, `per` rings to each span, radii eased linearly between. */
  const smooth = (rings, per) => {
    const path = new THREE.CatmullRomCurve3(rings.map(([p]) => v3(p)));
    const spans = rings.length - 1;
    return Array.from({ length: spans * per + 1 }, (_, i) => {
      const k = Math.min(spans - 1, Math.floor(i / per));
      const w = i / per - k;
      return [path.getPoint(i / (spans * per)), rings[k][1] + (rings[k + 1][1] - rings[k][1]) * w];
    });
  };

  const spine = curve(SPINE, 160);
  const stemPoint = (y) => {
    const above = spine.findIndex((p) => p.y >= y);
    const i = above < 0 ? spine.length - 2 : Math.max(0, above - 1);
    const [a, b] = [spine[i], spine[i + 1]];
    return a.clone().lerp(b, (y - a.y) / (b.y - a.y));
  };

  /** Lays a lathe part along its group's +Z, so a bell's back is at the group's origin and its mouth faces +Z. */
  const along = (part, group) => {
    part.rotation.x = Math.PI / 2;
    group.add(part);
    return part;
  };
  /** A bell's outside: its neck, sized to wrap its pedicel, then BELL. */
  const bellOutline = (neck) => [[neck, 0], ...BELL];
  /** The outside radius of a bell outline at a fraction `h` of its length. */
  const radiusAt = (outline, h) => {
    for (let i = 0; i + 1 < outline.length; i++) {
      const [[r0, h0], [r1, h1]] = [outline[i], outline[i + 1]];
      if (h <= h1) return r0 + ((r1 - r0) * (h - h0)) / (h1 - h0);
    }
    return outline[outline.length - 1][0];
  };

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  const body = new THREE.Group();
  body.position.y = -LEG_TOP;
  lean.add(body);
  root.add(lean);
  root.updateMatrixWorld(true);

  const legs = [];
  for (const side of [-1, 1]) {
    const mirror = ([[x, y, z], r]) => [new THREE.Vector3(side * x, y, z), r];
    const top = LEG.top.map(mirror).map(([point, r]) => [body.localToWorld(point), r]);
    const shin = taper([...top, ...smooth(LEG.bend.map(mirror), 2), ...LEG.ankle.map(mirror)], LEG_SIDES, "green");
    root.add(shin);
    const yaw = side * FEET.yaw;
    const [x, , z] = LEG.ankle[0][0];
    const foot = new THREE.Group();
    const blade = kit.leaf(FEET.length, FEET.width, "green", { curl: FEET.curl });
    blade.rotation.x = Math.PI / 2;
    foot.add(blade);
    const back = FEET.ankle * FEET.length;
    foot.position.set(side * x - back * Math.sin(yaw), FEET.width * 0.1, z - back * Math.cos(yaw));
    foot.rotation.y = yaw;
    root.add(foot);
    legs.push([side, top[1][0], [shin, foot]]);
  }

  const stalk = new THREE.Group();
  body.add(stalk);
  const [trunk, spire] = taper(GIRTH.map(([y, r]) => [stemPoint(y), r]), STEM_SIDES, "green", NECK);
  stalk.add(trunk, spire);

  const arms = [];
  for (const { side, raise, swing, length, width, curl } of ARMS) {
    const arm = kit.leaf(length, width, "green", { curl });
    arm.position.copy(stemPoint(NODE.y)).add(new THREE.Vector3(side * NODE.inset, 0, 0));
    arm.rotation.set(0, -side * swing, -side * (Math.PI / 2 - raise));
    body.add(arm);
    arms.push([side, arm]);
  }

  const flowers = new THREE.Group();
  body.add(flowers);

  const faceBell = new THREE.Group();
  faceBell.position.set(0, FACE_BELL.y, FACE_BELL.z);
  faceBell.rotation.set(FACE_BELL.droop, FACE_BELL.yaw, 0, "YXZ");
  const faceOutline = bellOutline(FACE_BELL.neck);
  along(lathe(faceOutline, FACE_BELL.r, FACE_BELL.length, FACE_BELL.segments, "pink"), faceBell);
  along(lathe([[0.86, 0.99], [PLATE, PLATE_DEPTH]], FACE_BELL.r, FACE_BELL.length, FACE_BELL.segments, "pink-shade"), faceBell);
  along(lathe([[PLATE, PLATE_DEPTH], [0, PLATE_DEPTH]], FACE_BELL.r, FACE_BELL.length, FACE_BELL.segments, "pink-light"), faceBell);
  faceBell.add(kit.face({ y: FACE.y, z: PLATE_DEPTH * FACE_BELL.length + 0.0015, spacing: FACE.spacing, size: FACE.size }));
  flowers.add(faceBell);

  const cup = new THREE.Group();
  cup.position.copy(faceBell.position);
  cup.rotation.copy(faceBell.rotation);
  {
    const { r, length, segments } = FACE_BELL;
    const columns = CALYX.sepals * 4;
    const inside = Math.cos(Math.PI / segments);
    const at = (rho, h, phi) => new THREE.Vector3(rho * Math.sin(phi), h, rho * Math.cos(phi));
    const ring = (fn) => Array.from({ length: columns }, (_, j) => fn((2 * Math.PI * j) / columns));
    const rim = (phi) => CALYX.valley + (CALYX.tip - CALYX.valley) * Math.abs(Math.cos((CALYX.sepals * phi) / 2)) ** 1.5;
    const out = (h) => radiusAt(faceOutline, h) * r + CALYX.thickness;
    const grid = [
      ring((phi) => at(0, -CALYX.back, phi)),
      ...CALYX.rows.map((h) => ring((phi) => at(out(h), h * length, phi))),
      ring((phi) => at(out(rim(phi)), rim(phi) * length, phi)),
      ring((phi) => at(radiusAt(faceOutline, rim(phi)) * r * inside - 0.0012, rim(phi) * length, phi)),
    ];
    along(surface(grid, "green"), cup);
  }
  stalk.add(cup);

  /**
   * A straight pedicel for a bell or bud whose neck is at `neck`, `reach` out from the spire's middle: it carries on
   * the flower's `axis` back past the spire's middle, so it meets the neck square and its ends stay hidden.
   */
  const pedicel = (neck, axis, reach) => {
    const into = (reach + 0.003) / Math.hypot(axis.x, axis.z);
    const ends = [neck.clone().addScaledVector(axis, -into), neck.clone().addScaledVector(axis, 0.004)];
    return kit.tube(ends, PEDICEL.radius, "green", { segments: PEDICEL.sides });
  };

  const swinging = [];
  for (const [y, yaw, droop, radius, length, dotted] of BELLS) {
    const start = stemPoint(y);
    const out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const axis = new THREE.Vector3(Math.cos(droop) * Math.sin(yaw), -Math.sin(droop), Math.cos(droop) * Math.cos(yaw));
    const back = start.clone().addScaledVector(out, PEDICEL.reach);
    const stalklet = pedicel(back, axis, PEDICEL.reach);
    stalk.add(stalklet);
    const group = new THREE.Group();
    group.position.copy(back);
    group.rotation.set(droop, yaw, 0, "YXZ");
    along(lathe(bellOutline((PEDICEL.radius * PEDICEL.neck) / radius), radius, length, BELL_SEGMENTS, "pink"), group);
    along(lathe(THROAT, radius, length, BELL_SEGMENTS, "pink-shade"), group);
    if (dotted) {
      const [[r1, h1], [r2, h2]] = THROAT;
      const inset = Math.cos(Math.PI / BELL_SEGMENTS);
      const inward = new THREE.Vector2((h2 - h1) * length, -(r2 - r1) * radius * inset).normalize();
      for (const [facet, depth, size] of DOTS) {
        const phi = (2 * Math.PI * facet) / BELL_SEGMENTS;
        const rho = (r1 + ((r2 - r1) * (h1 - depth)) / (h1 - h2)) * radius * inset;
        const normal = new THREE.Vector3(inward.x * Math.sin(phi), inward.y, inward.x * Math.cos(phi));
        const spot = kit.mesh(new THREE.CircleGeometry(Math.min(size * radius, 0.85 * rho * Math.tan(Math.PI / BELL_SEGMENTS)), 8), "pink-light");
        spot.position.set(rho * Math.sin(phi), depth * length, rho * Math.cos(phi)).addScaledVector(normal, 0.0006);
        spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        along(new THREE.Group().add(spot), group);
      }
    }
    flowers.add(group);
    swinging.push([start, [stalklet, group]]);
  }

  for (const [y, yaw, tilt, radius, length] of BUDS) {
    const start = stemPoint(y);
    const out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const axis = new THREE.Vector3(Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw));
    const back = start.clone().addScaledVector(out, BUD_REACH);
    const stalklet = pedicel(back, axis, BUD_REACH);
    stalk.add(stalklet);
    const bud = lathe([[(PEDICEL.radius * PEDICEL.neck) / radius, 0], ...BUD], radius, length, BELL_SEGMENTS, "pink");
    bud.position.copy(back);
    bud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    flowers.add(bud);
    swinging.push([start, [stalklet, bud]]);
  }

  const nod = (v) => {
    const above = Math.max(0, v.y - NOD.from);
    v.x += NOD.bend * above * above;
  };
  kit.deform(stalk, nod);
  kit.deform(flowers, nod);

  kit.tone(root);
  kit.tone(flowers, { light: 0.7 });

  root.updateMatrixWorld(true);
  const onStem = (point) => {
    const bent = point.clone();
    nod(bent);
    return body.localToWorld(bent);
  };
  const trunkTop = onStem(stemPoint(GIRTH[NECK][0]));
  const swings = swinging.map(([start, parts]) => [onStem(start), parts]);
  const rigged = rig("body", root, new THREE.Vector3(), [...root.children]);
  for (const [side, hip, parts] of legs) rig(side < 0 ? "leg-l" : "leg-r", rigged, hip, parts);
  for (const [side, arm] of arms) rig(side < 0 ? "arm-r" : "arm-l", rigged, onStem(arm.position), [arm]);
  const head = rig("head", rigged, trunkTop, [spire, cup, faceBell]);
  swings.forEach(([pivot, parts], i) => rig(i < BELLS.length ? `extra-bell-${i + 1}` : `extra-bud-${i - BELLS.length + 1}`, head, pivot, parts));
  return root;
}
