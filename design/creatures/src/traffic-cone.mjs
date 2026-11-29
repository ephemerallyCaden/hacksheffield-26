export const meta = {
  id: "traffic-cone",
  name: "Conekin",
  object: "traffic cone",
  family: "street furniture",
  notes: "Clumsy and cheery: a stubby, softly bulging cone on a rounded square skirt, leaning as if about to trip, in chunky cream boots, with a slightly lopsided smile on its lower band and warm a few large painted spots and sparkles on the orange.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout", "happy"] };

/** Radial segments of the moulded shell: the skirt, the body and its dome all share them, so their rims line up. */
const N = 32;
const LEG_TOP = 0.116;
const LEAN = -0.14;
const BODY = { bottom: LEG_TOP + 0.04, top: 0.472, rBottom: 0.13, rTop: 0.04, bulge: 0.013 };
/** The body, bottom to top, as [from, to] fractions of its height: orange with two proud cream bands. */
const SECTIONS = [
  [0, 0.15, "orange"],
  [0.15, 0.42, "cream"],
  [0.42, 0.59, "orange"],
  [0.59, 0.74, "cream"],
  [0.74, 1, "orange"],
];
const BAND_PROUD = 0.004;
/** Height of the 45-degree step at each cream band edge. */
const CHAMFER = 0.003;
/** The rounded-over top, as [radius, height above BODY.top], after the cone's last ring 8 mm below the top. */
const DOME = { below: 0.008, profile: [[0.0385, 0], [0.03, 0.007], [0.017, 0.0115], [0, 0.0125]] };
/**
 * The moulded skirt, as [radius, height above LEG_TOP]: a flat underside, a rounded rim, a sloped bevel and a
 * concave fillet into the body's bottom ring. Its rim is pushed out to a soft square, blending to round at `round`.
 */
const SKIRT = {
  profile: [[0, 0], [0.163, 0], [0.1665, 0.007], [0.1645, 0.016], [0.158, 0.0215], [0.143, 0.029], [0.1375, 0.0315], [0.1338, 0.0345], [0.1315, 0.0375]],
  round: 0.132,
  square: 0.166,
};
/** A light hand-made wobble: enough to soften the lathe rings, small enough that facets keep clean tone bands. */
const JITTER = 0.0004;
const FACE = { t: 0.335, spacing: 0.074, size: 0.032, roll: 0.085, smileShift: 0.009 };
/** Each eye as a low painted dome, [fraction of its radius, height off the band]: buried at the back, 2 mm proud. */
const EYE = { segments: 12, profile: [[0, -0.0012], [1, -0.0012], [1, 0.0005], [0.8, 0.0013], [0.45, 0.0018], [0, 0.002]] };
/**
 * The smile as one pixel-U outline in eye sizes, [x, y] round its centre: a bar with a raised corner at each end.
 * It is extruded `depth` deep, `buried` of it below the band.
 */
const MOUTH = {
  outline: [[-0.45, -0.175], [0.45, -0.175], [0.45, 0.125], [0.9, 0.125], [0.9, 0.475], [0.4, 0.475], [0.4, 0.175], [-0.4, 0.175], [-0.4, 0.475], [-0.9, 0.475], [-0.9, 0.125], [-0.45, 0.125]],
  depth: 0.003,
  buried: 0.0012,
};
const BOOTS = [
  { side: -1, forward: 0.024, yaw: 0.22 },
  { side: 1, forward: -0.01, yaw: -0.15 },
];
/**
 * One boot as a lathe profile [radius, height]: a flat sole with a rounded edge, the instep, the shaft and a rolled
 * cuff lip that flares out into a collar on the skirt's underside, ending 3 mm above LEG_TOP inside the skirt. Below
 * `toe` it is pushed forward into a toe.
 */
const BOOT = {
  segments: 16,
  profile: [[0, 0], [0.048, 0], [0.055, 0.008], [0.056, 0.02], [0.046, 0.04], [0.036, 0.055], [0.032, 0.07], [0.032, 0.1], [0.0375, 0.106], [0.038, 0.111], [0.041, LEG_TOP - 0.002], [0.045, LEG_TOP + 0.003], [0, LEG_TOP + 0.003]],
  toe: 0.05,
};

/** The outer edge of each boot's sole, metres either side of the middle: Conekin rocks about it, so that boot stays planted. */
const EDGE = 0.124;

/** A rig part (design/ANIMATION.md): a group named `name` under the part `parent`, world-aligned, pivoting at `at`. */
function rigPart(THREE, name, parent, at = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(new THREE.Vector3(...at)));
  parent.add(group);
  return group;
}

const radiusAt = (t) => BODY.rBottom + (BODY.rTop - BODY.rBottom) * t + BODY.bulge * Math.sin(Math.PI * t);
const heightAt = (t) => BODY.bottom + (BODY.top - BODY.bottom) * t;
/** The skirt's underside, in root space: the lean group's y = 0 plane. */
const plateUnder = (x) => LEG_TOP + x * Math.tan(LEAN);

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();
  const lathe = (points, colour, segments = N) =>
    kit.mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, Math.PI / segments), colour);

  const legs = new THREE.Group();
  const boots = [];
  for (const { side, forward, yaw } of BOOTS) {
    const boot = kit.deform(lathe(BOOT.profile, "cream", BOOT.segments), (v) => {
      if (v.y >= BOOT.toe) return;
      const f = 1 - v.y / BOOT.toe;
      v.z = v.z * (1 + 0.35 * f) + 0.02 * f;
    });
    boot.position.set(side * 0.076, 0, forward);
    boot.rotation.y = yaw;
    legs.add(boot);
    boots.push(boot);
  }
  root.add(legs);
  kit.deform(legs, (v) => {
    if (v.y <= BOOT.toe) return;
    const under = plateUnder(v.x);
    v.y = v.y > LEG_TOP ? under + (v.y - LEG_TOP) : BOOT.toe + ((v.y - BOOT.toe) * (under - BOOT.toe)) / (LEG_TOP - BOOT.toe);
  });

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  root.add(lean);

  const span = BODY.top - BODY.bottom;
  const ring = (t, proud = 0, dy = 0) => [radiusAt(t + dy / span) + proud, heightAt(t + dy / span) - LEG_TOP];
  const orange = [];

  const skirt = kit.deform(lathe([...SKIRT.profile, ring(0)], "orange"), (v) => {
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-9) return;
    const w = Math.min(1, Math.max(0, (r - SKIRT.round) / (SKIRT.square - SKIRT.round)));
    const square = 1 / ((Math.abs(v.x) / r) ** 4 + (Math.abs(v.z) / r) ** 4) ** 0.25;
    v.x *= 1 + w * (square - 1);
    v.z *= 1 + w * (square - 1);
  });
  lean.add(skirt);
  orange.push(skirt);

  const domeFrom = 1 - DOME.below / span;
  let band;
  for (const [from, to, colour] of SECTIONS) {
    const last = to === 1;
    const end = last ? domeFrom : to;
    const steps = Math.max(1, Math.round((end - from) / 0.09));
    const proud = colour === "cream" ? BAND_PROUD : 0;
    const points = [ring(from)];
    if (proud) points.push(ring(from, proud, CHAMFER));
    for (let k = 1; k < steps; k++) points.push(ring(from + ((end - from) * k) / steps, proud));
    if (proud) points.push(ring(to, proud, -CHAMFER));
    points.push(ring(end));
    if (last) points.push(...DOME.profile.map(([r, dy]) => [r, BODY.top + dy - LEG_TOP]));
    if (from <= FACE.t && FACE.t < to) band = points;
    const section = lathe(points, colour);
    lean.add(section);
    if (colour === "orange") orange.push(section);
  }

  const yFace = heightAt(FACE.t) - LEG_TOP;
  const tilt = Math.atan(-(BODY.rTop - BODY.rBottom + BODY.bulge * Math.PI * Math.cos(Math.PI * FACE.t)) / span);
  const face = kit.face({
    y: yFace,
    z: (radiusAt(FACE.t) + BAND_PROUD) * Math.cos(Math.PI / N),
    tilt,
    spacing: FACE.spacing,
    size: FACE.size,
    mouth: "none",
  });
  face.rotation.z = FACE.roll;
  const eyes = face.getObjectByName("eyes");
  eyes.clear();
  face.updateMatrix();
  const toFace = face.matrix.clone().invert();
  const facet = (2 * Math.PI) / N;

  /** The face band's lathe radius and outward lean (-dr/dy) at height `h` in the lean group. */
  const bandAt = (h) => {
    let i = 1;
    while (i < band.length - 1 && band[i][1] < h) i++;
    const [[r0, y0], [r1, y1]] = [band[i - 1], band[i]];
    return { r: r0 + ((r1 - r0) * (h - y0)) / (y1 - y0), lean: (r0 - r1) / (y1 - y0) };
  };
  /**
   * `geometry`, drawn flat facing +Z with z as its height off the band, laid on the band with its origin at (x0, y0)
   * on the face: each vertex is wrapped round the faceted band and lifted along its normal, so the part sits flush.
   * With `split`, every triangle is first cut in four, so long faces bend with the band instead of cutting into it.
   */
  const seat = (geometry, x0, y0, { split = false } = {}) => {
    let position = (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute("position");
    if (split) {
      const corners = [];
      for (let i = 0; i < position.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, i + k));
        const [ab, bc, ca] = [[a, b], [b, c], [c, a]].map(([p, q]) => p.clone().add(q).multiplyScalar(0.5));
        corners.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      }
      position = new THREE.Float32BufferAttribute(corners.flatMap((v) => [v.x, v.y, v.z]), 3);
    }
    const point = new THREE.Vector3();
    const out = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + x0;
      const y = position.getY(i) + y0;
      const u = x * Math.cos(FACE.roll) - y * Math.sin(FACE.roll);
      const v = x * Math.sin(FACE.roll) + y * Math.cos(FACE.roll);
      const h = yFace + v * Math.cos(tilt);
      const { r, lean } = bandAt(h);
      const turn = u / r;
      const reach = (r * Math.cos(Math.PI / N)) / Math.cos(turn - Math.round(turn / facet) * facet);
      const normal = Math.atan(lean);
      const away = reach + position.getZ(i) * Math.cos(normal);
      point.set(away * Math.sin(turn), h + position.getZ(i) * Math.sin(normal), away * Math.cos(turn)).applyMatrix4(toFace);
      out.push(point.x, point.y, point.z);
    }
    const seated = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    seated.computeVertexNormals();
    return seated;
  };

  const eyeRadius = FACE.size / 2;
  const dome = new THREE.LatheGeometry(
    EYE.profile.map(([f, z]) => new THREE.Vector2(f * eyeRadius, z)),
    EYE.segments,
  ).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) eyes.add(kit.mesh(seat(dome, (side * FACE.spacing) / 2, 0), style.face.color));
  const smile = new THREE.ExtrudeGeometry(
    new THREE.Shape(MOUTH.outline.map(([x, y]) => new THREE.Vector2(x * FACE.size, y * FACE.size))),
    { depth: MOUTH.depth, bevelEnabled: false },
  ).translate(0, 0, -MOUTH.buried);
  face.add(kit.mesh(seat(smile, FACE.smileShift, -FACE.spacing * 0.55, { split: true }), style.face.color));
  lean.add(face);

  kit.jitter(root, JITTER);
  kit.tone(root, { light: 0.6 });
  for (const part of orange) kit.texture(part, "specks", { colour: "orange-light", density: 0.08, size: 0.028, strength: 0.8 });

  // The rig: the body at the base centre holds everything, and each boot is a leg pivoting at its hip, under the skirt.
  const body = rigPart(THREE, "body", root);
  body.add(legs, lean);
  BOOTS.forEach(({ side, forward }, i) => {
    const leg = rigPart(THREE, side < 0 ? "leg-l" : "leg-r", body, [side * 0.076, plateUnder(side * 0.076), forward]);
    leg.attach(boots[i]);
  });
  return root;
}

export const motion = { amplitude: 1.1, wobble: 0.9 };

/**
 * Body keys at `at` that rock Conekin by `angle` about z, round the sole edge of the boot it tips towards, so that boot
 * stays planted and the other lifts.
 */
const rock = (at, angle, key = {}) => {
  const edge = -Math.sign(angle) * EDGE;
  return { at, rotation: [0, 0, angle], position: [edge * (1 - Math.cos(angle)), -edge * Math.sin(angle), 0], ...key };
};
const IDLE = 78;
const blink = (frame) => [frame, frame + 1, frame + 2, frame + 3].map((f, i) => ({ at: f / IDLE, scale: [1, i === 1 || i === 2 ? 0.1 : 1, 1], ease: "linear" }));

/** Conekin's idle: a breath, then it nearly trips over its own lean onto one boot, teeters, catches itself and wobbles. */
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
          rock(0.2, 0, { squash: 1.04 }),
          rock(0.36, 0, { squash: 1, ease: "in" }),
          rock(0.45, -0.12, { squash: 1.03, ease: "out" }),
          rock(0.52, -0.095),
          rock(0.57, -0.115, { ease: "in" }),
          rock(0.66, 0, { squash: 0.94, ease: "out" }),
          rock(0.72, 0.04, { squash: 1.02 }),
          rock(0.79, 0, { squash: 0.99 }),
          rock(0.85, -0.012),
          rock(0.9, 0, { squash: 1 }),
          rock(1, 0, { squash: 1 }),
        ],
      },
      "leg-l": [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.38, rotation: [0, 0, 0] },
        { at: 0.48, rotation: [-0.28, 0, 0.1] },
        { at: 0.55, rotation: [-0.12, 0, 0.04] },
        { at: 0.6, rotation: [-0.25, 0, 0.08] },
        { at: 0.66, rotation: [0, 0, 0] },
      ],
      eyes: [...blink(22), ...blink(54)],
    },
  },
};
