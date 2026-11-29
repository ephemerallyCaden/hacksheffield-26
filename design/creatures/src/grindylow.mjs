export const meta = {
  id: "grindylow",
  name: "Grindylow",
  object: "a river or brook",
  family: "water",
  notes: "Mischievous, curious and splashy, the legendary river find: a round, soft, slightly squat light-blue body, part axolotl and part octopus, with pink gill frills, a lily pad draped on its head, big glossy eyes with a cat-like \"w\" mouth and cheek freckles, standing on eight chunky tentacles whose tips curl up to show a pale underside and a row of glowing suckers.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout", "happy"] };

/** The body's lathe profile, [radius, height]: a soft, slightly squat ball sitting on its tentacles. */
const BODY = [[0, 0.09], [0.083, 0.095], [0.137, 0.111], [0.172, 0.142], [0.191, 0.183], [0.198, 0.238], [0.194, 0.292], [0.178, 0.344], [0.152, 0.392], [0.112, 0.43], [0.06, 0.457], [0, 0.465]];
const SEGMENTS = 16;
/** Where the head part pivots: the base of the body, so its bob and squash keep it seated on the tentacles. */
const NECK = 0.09;
/**
 * One tentacle's centre line, [distance out from the middle, height, radius]: from its root deep inside the body,
 * down onto the ground (where its flattened underside just touches y = 0), out, then curling up and back at the tip.
 */
const PATH = [[0.035, 0.15, 0.04], [0.09, 0.105, 0.037], [0.142, 0.054, 0.033], [0.19, 0.0228, 0.029], [0.232, 0.0204, 0.026], [0.265, 0.035, 0.0235], [0.286, 0.064, 0.021], [0.279, 0.093, 0.018], [0.255, 0.102, 0.015]];
/** How far each point of the curl leans sideways, so alternate tips swirl left and right. */
const SWIRL = [0, 0, 0, 0, 0.003, 0.009, 0.016, 0.021, 0.023];
/** The cross-section: wider than tall, 8 facets, a flat one on top and below; the 3 lower facets are the pale underside. */
const SIDES = 8;
const ACROSS = 1.12;
const TALL = 0.85;
const TIP = 0.01;
/** Suckers on the underside of the curl, [path point, radius]: large painted dots, 1.2 cm across at the smallest (P3). */
const SUCKERS = [[5, 0.0105], [6, 0.0092], [7, 0.008]];
const SUCKER_HEIGHT = 0.0045;
/** Eight tentacles, none straight at the camera, the front ones longest so their curls show. */
const TENTACLES = Array.from({ length: 8 }, (_, k) => ({ angle: Math.PI / 8 + (k * Math.PI) / 4, length: [1, 0.96, 0.92, 0.9, 0.9, 0.92, 0.96, 1][k], swirl: k % 2 ? 1 : -1 }));
/** The face, in the plane facing +Z, centred on the eye line: big glossy eyes, a "w" mouth and two freckles. */
const FACE = { y: 0.215, eye: 0.043, spacing: 0.14, mouth: { y: -0.06, width: 0.022, depth: 0.011, radius: 0.004 }, freckle: { x: 0.1, y: -0.058, r: 0.0085 } };
/** Each eye as a low ink dome, [fraction of its radius, height off the body], from its buried rim up to its crown. */
const EYE = [[1, -0.003], [1, 0.0022], [0.78, 0.0037], [0.45, 0.0047], [0, 0.0052]];
/** Each freckle as a tiny dome, the same way: its rim buried, its crown 3 mm proud. */
const FRECKLE = [[1, -0.002], [1, 0.0022], [0.5, 0.0028], [0, 0.003]];
const DOME = EYE.slice(1).reverse();
/** Two white shines per eye, [x, y, radius] from its centre: a big one towards the key light and a small one opposite. */
const SHINES = [[0.013, 0.014, 0.016], [-0.016, -0.015, 0.0075]];
/** The gill frills on each side: pink leaf blades fanned out and swept back, [length, rise above the horizontal]. */
const FRILLS = { x: 0.165, y: 0.33, z: -0.025, width: 0.046, sweep: 0.35, curl: -0.35, blades: [[0.14, -0.1], [0.17, 0.45], [0.15, 1]] };
/** The lily pad, draped over the top of the head: centre (x, z), radius, the notch's width and where it points. */
const PAD = { x: 0.055, z: 0.035, radius: 0.08, notch: 0.7, turn: 0.5, proud: 0.006, sunk: 0.006 };
const JITTER = 0.0004;
/** Soft painted patches, half-strength so the solid aqua-light freckles still stand out from them. */
const SPOTS = { colour: "aqua-light", size: 0.05, density: 0.25, strength: 0.35 };

/** The body's height at `r` out from the middle on its upper half, along the profile. */
function domeAt(r) {
  const top = BODY.slice(BODY.findIndex(([, y]) => y >= 0.238));
  for (let i = 1; i < top.length; i++) {
    const [[r0, y0], [r1, y1]] = [top[i - 1], top[i]];
    if (r <= r0 && r >= r1) return y0 + ((y1 - y0) * (r0 - r)) / (r0 - r1);
  }
  return top[0][1];
}

/** Non-indexed geometry from flat [x, y, z, …] triangle corners, each turned to face away from `inside(point)` when given. */
function geometryOf(THREE, positions, outward) {
  if (outward) {
    for (let i = 0; i < positions.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3().fromArray(positions, i + k));
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      if (normal.dot(outward(a.clone().add(b).add(c).divideScalar(3))) < 0) for (let k = 0; k < 3; k++) [positions[i + 3 + k], positions[i + 6 + k]] = [positions[i + 6 + k], positions[i + 3 + k]];
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
}

/**
 * A tentacle in its own frame (x out from the middle, y up, z across), as a rig part pivoting at its root: a tapered,
 * flattened tube, aqua on top and aqua-light underneath, capped at a blunt tip, with glowing suckers under its curl.
 */
function tentacle(THREE, kit, { angle, length, swirl }, name) {
  const group = new THREE.Group();
  group.name = name;
  const [d0, y0] = PATH[0];
  group.position.set(Math.sin(angle) * d0, y0, Math.cos(angle) * d0);
  group.rotation.y = angle - Math.PI / 2;
  const centres = PATH.map(([d, y], i) => new THREE.Vector3((d - d0) * length, y - y0, swirl * SWIRL[i]));
  const last = centres.length - 1;
  const frames = centres.map((c, i) => {
    const t = centres[Math.min(last, i + 1)].clone().sub(centres[Math.max(0, i - 1)]).normalize();
    const n = new THREE.Vector3(0, 0, 1).cross(t).normalize();
    return { c, t, n, b: t.clone().cross(n), across: ACROSS * PATH[i][2], tall: TALL * PATH[i][2] };
  });
  const corner = ({ c, n, b, across, tall }, j) => {
    const phi = Math.PI / SIDES + (2 * Math.PI * j) / SIDES;
    return c.clone().addScaledVector(n, tall * Math.cos(phi)).addScaledVector(b, across * Math.sin(phi));
  };
  const top = [];
  const under = [];
  const facet = (j) => (Math.cos((2 * Math.PI * (j + 1)) / SIDES) < -0.5 ? under : top);
  const push = (list, ...points) => points.forEach((p) => list.push(p.x, p.y, p.z));
  for (let i = 0; i < last; i++) {
    for (let j = 0; j < SIDES; j++) {
      const [a, b, c, d] = [corner(frames[i], j), corner(frames[i], j + 1), corner(frames[i + 1], j + 1), corner(frames[i + 1], j)];
      push(facet(j), a, b, c, a, c, d);
    }
  }
  const apex = frames[last].c.clone().addScaledVector(frames[last].t, TIP);
  for (let j = 0; j < SIDES; j++) push(facet(j), corner(frames[last], j), corner(frames[last], j + 1), apex);
  group.add(kit.mesh(geometryOf(THREE, top), "aqua"), kit.mesh(geometryOf(THREE, under), "aqua-light"));

  const up = new THREE.Vector3(0, 1, 0);
  const profile = (r) => [[r, -SUCKER_HEIGHT / 2], [r, SUCKER_HEIGHT / 2], [0, SUCKER_HEIGHT / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  for (const [i, r] of SUCKERS) {
    const { c, n, tall } = frames[i];
    const sucker = kit.mesh(new THREE.LatheGeometry(profile(r), 8, Math.PI / 8), "pink", { glow: true });
    sucker.quaternion.setFromUnitVectors(up, n.clone().negate());
    sucker.position.copy(c).addScaledVector(n, -(tall * Math.cos(Math.PI / SIDES) + 0.00025));
    group.add(sucker);
  }
  return group;
}

/** The lily pad: a notched disc on rings, with a rim wall, built flat round (PAD.x, PAD.z) and then draped over the head. */
function lilyPad(THREE, kit) {
  const rings = [0, 0.4, 0.75, 1].map((f) => f * PAD.radius);
  const steps = 14;
  const spot = (r, i) => {
    const a = PAD.turn + PAD.notch / 2 + ((2 * Math.PI - PAD.notch) * i) / steps;
    return new THREE.Vector3(PAD.x + r * Math.cos(a), 0, PAD.z + r * Math.sin(a));
  };
  const top = [];
  const push = (...points) => points.forEach((p) => top.push(p.x, p.y, p.z));
  for (let l = 0; l + 1 < rings.length; l++) {
    for (let i = 0; i < steps; i++) push(spot(rings[l], i), spot(rings[l], i + 1), spot(rings[l + 1], i + 1), spot(rings[l], i), spot(rings[l + 1], i + 1), spot(rings[l + 1], i));
  }
  const edge = [...rings.map((r) => spot(r, 0)), ...Array.from({ length: steps }, (_, i) => spot(PAD.radius, i + 1)), ...rings.slice(0, -1).reverse().map((r) => spot(r, steps))];
  const down = new THREE.Vector3(0, -(PAD.proud + PAD.sunk), 0);
  for (let k = 0; k + 1 < edge.length; k++) push(edge[k], edge[k + 1], edge[k + 1].clone().add(down), edge[k], edge[k + 1].clone().add(down), edge[k].clone().add(down));
  const middle = new THREE.Vector3(PAD.x - 0.1 * PAD.radius * Math.cos(PAD.turn), 0, PAD.z - 0.1 * PAD.radius * Math.sin(PAD.turn));
  const outward = (p) => (Math.abs(p.y) < 1e-9 ? new THREE.Vector3(0, 1, 0) : p.clone().sub(middle).setY(0));
  const pad = kit.mesh(geometryOf(THREE, top, outward), "green");
  return kit.deform(pad, (v) => {
    v.y += domeAt(Math.hypot(v.x, v.z)) + PAD.proud;
  });
}

/** A rig part (design/ANIMATION.md): a group named `name` under `parent`, world-aligned, pivoting at `at`, holding `children`. */
function part(THREE, parent, name, at, children) {
  const group = new THREE.Group();
  group.name = name;
  parent.add(group);
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(new THREE.Vector3(...at)));
  for (const child of children) group.attach(child);
  return group;
}

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();
  const skin = kit.mesh(new THREE.LatheGeometry(BODY.map(([r, y]) => new THREE.Vector2(r, y)), SEGMENTS, Math.PI / SEGMENTS), "aqua");
  root.add(skin);
  root.updateWorldMatrix(true, true);

  // The face, seated on the body: each vertex is drawn in the face plane, with z as its height off the skin, and
  // dropped onto the skin straight along -Z, so it sits flush however the body curves.
  const ray = new THREE.Raycaster();
  const toward = new THREE.Vector3(0, 0, -1);
  const surface = (x, y) => {
    ray.set(new THREE.Vector3(x, FACE.y + y, 1), toward);
    const [hit] = ray.intersectObject(skin, false);
    if (!hit) throw new Error(`grindylow: the face runs off the body at (${x.toFixed(3)}, ${y.toFixed(3)})`);
    return hit;
  };
  const origin = surface(0, 0).point.clone();
  const face = kit.face({ y: origin.y, z: origin.z, mouth: "none" });
  const eyes = face.getObjectByName("eyes");
  eyes.clear();
  const seat = (geometry, ox, oy, colour, parent = face) => {
    const position = (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute("position");
    const out = [];
    for (let i = 0; i < position.count; i++) {
      const hit = surface(position.getX(i) + ox, position.getY(i) + oy);
      const at = hit.point.clone().addScaledVector(hit.face.normal, position.getZ(i)).sub(origin);
      out.push(at.x, at.y, at.z);
    }
    parent.add(kit.mesh(geometryOf(THREE, out), colour));
  };
  const domeHeight = (d) => {
    const f = Math.min(1, d / FACE.eye);
    const k = Math.max(1, DOME.findIndex(([g]) => g >= f));
    const [[f0, h0], [f1, h1]] = [DOME[k - 1], DOME[k]];
    return h0 + ((h1 - h0) * (f - f0)) / (f1 - f0);
  };
  /** A low dome facing +Z from a [fraction of `r`, height] profile, rim to crown, for `seat`. */
  const dome = (profile, r, segments) => new THREE.LatheGeometry(profile.map(([f, h]) => new THREE.Vector2(f * r, h)), segments).rotateX(Math.PI / 2);
  const disc = (r, height) => {
    const geometry = new THREE.CircleGeometry(r, 10).toNonIndexed();
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) position.setZ(i, height(position.getX(i), position.getY(i)));
    return geometry;
  };
  for (const side of [-1, 1]) {
    const ex = (side * FACE.spacing) / 2;
    seat(dome(EYE, FACE.eye, 14), ex, 0, style.face.color, eyes);
    for (const [sx, sy, r] of SHINES) seat(disc(r, (x, y) => domeHeight(Math.hypot(x + sx, y + sy)) + 0.0007), ex + sx, sy, "white-light", eyes);
    seat(dome(FRECKLE, FACE.freckle.r, 8), side * FACE.freckle.x, FACE.freckle.y, "aqua-light");
  }
  const { mouth } = FACE;
  const w = Array.from({ length: 11 }, (_, i) => {
    const u = -1 + i / 5;
    return [u * mouth.width, mouth.y - mouth.depth * Math.abs(Math.sin(Math.PI * u)), 0.0016];
  });
  seat(kit.tube(w, mouth.radius, style.face.color, { segments: 6 }).geometry, 0, 0, style.face.color);
  root.add(face);

  const frills = [-1, 1].map((side) => {
    const group = new THREE.Group();
    for (const [length, rise] of FRILLS.blades) {
      const blade = kit.leaf(length, FRILLS.width, "pink", { curl: FRILLS.curl });
      blade.rotation.set(0, side * FRILLS.sweep, -side * (Math.PI / 2 - rise));
      group.add(blade);
    }
    group.position.set(side * FRILLS.x, FRILLS.y, FRILLS.z);
    root.add(group);
    return group;
  });
  const pad = lilyPad(THREE, kit);
  const tentacles = TENTACLES.map((spec, k) => tentacle(THREE, kit, spec, `extra-tentacle-${k + 1}`));
  root.add(pad, ...tentacles);

  kit.jitter(root, JITTER);
  kit.tone(root, { light: 0.7 });
  for (const painted of [skin, ...tentacles]) kit.texture(painted, "patches", SPOTS);

  const body = part(THREE, root, "body", [0, 0, 0], tentacles);
  const head = part(THREE, body, "head", [0, NECK, 0], [skin, face, pad, ...frills]);
  frills.forEach((frill, i) => part(THREE, head, i ? "ear-r" : "ear-l", [(i ? 1 : -1) * FRILLS.x, FRILLS.y, FRILLS.z], [frill]));
  part(THREE, head, "extra-lily", [PAD.x, domeAt(Math.hypot(PAD.x, PAD.z)), PAD.z], [pad]);
  return root;
}

// ---- Clips: a buoyant tread-water idle with a travelling tentacle wave, a splashy pop-out and a whipping spin -------

const IDLE = 90;
const POPOUT = 36;
const HAPPY = 32;
const REACT = 12;
const TENTACLE_NAMES = TENTACLES.map((_, k) => `extra-tentacle-${k + 1}`);
const sideOf = (k) => (k % 2 ? 1 : -1);
/** Tentacle rotations: `lift` raises it about its root (never below rest, so it never sinks into the ground), `sway` turns it about the vertical. */
const reach = (at, lift = 0, sway = 0, ease) => ({ at, rotation: [0, sway, lift], ...(ease ? { ease } : {}) });
/** A track for every tentacle: `keys(k)` its keys, `offset(k)` its delay in clip time. */
const everyTentacle = (keys, offset) => Object.fromEntries(TENTACLE_NAMES.map((name, k) => [name, { offset: offset(k), keys: keys(k) }]));
/** The frills flapping out by `angles` (radians) at `times`, `lag` clip time behind. */
const flap = (times, angles, lag) => ({
  "ear-l": { offset: lag, keys: times.map((at, i) => ({ at, rotation: [0, 0, -angles[i]] })) },
  "ear-r": { offset: lag, keys: times.map((at, i) => ({ at, rotation: [0, 0, angles[i]] })) },
});
/** The eyes squeezed shut for 2 frames from clip time `at`, the mouth left still. */
const blink = (at, steps) => [0, 1, 2, 3].map((f) => ({ at: at + f / steps, scale: [1, f === 1 || f === 2 ? 0.1 : 1, 1], ease: "linear" }));
const TURN = 2 * Math.PI;

export const clips = {
  idle: {
    frames: IDLE,
    loop: true,
    tracks: {
      head: {
        arc: false,
        keys: [
          { at: 0, position: [0, 0, 0], squash: 0.98, rotation: [0, 0, 0] },
          { at: 0.25, position: [0, 0.008, 0], squash: 1.025, rotation: [0, 0, 0.03] },
          { at: 0.5, position: [0, 0, 0], squash: 0.98, rotation: [0, 0, 0] },
          { at: 0.75, position: [0, 0.008, 0], squash: 1.025, rotation: [0, 0, -0.03] },
          { at: 1, position: [0, 0, 0], squash: 0.98, rotation: [0, 0, 0] },
        ],
      },
      ...everyTentacle(() => [reach(0), reach(0.25, 0.1, 0.07), reach(0.5, 0.2), reach(0.75, 0.1, -0.07), reach(1)], (k) => k / TENTACLES.length),
      ...flap([0, 0.25, 0.5, 0.75, 1], [0, 0.12, 0, 0.12, 0], 4 / IDLE),
      "extra-lily": { offset: 6 / IDLE, keys: [0, 0.25, 0.5, 0.75, 1].map((at, i) => ({ at, rotation: [i % 2 ? 0.06 : 0, 0, 0] })) },
      eyes: [...blink(0.4, IDLE), ...blink(0.86, IDLE)],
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
          { at: 0.42, squash: 1.3, position: [0, 0.07, 0] },
          { at: 0.55, squash: 1.1, position: [0, 0.085, 0], ease: "in" },
          { at: 0.6, rotation: [0, 0.5, 0] },
          { at: 0.68, squash: 0.8, position: [0, 0, 0] },
          { at: 0.76, rotation: [0, -0.06, 0] },
          { at: 0.78, squash: 1.08 },
          { at: 0.88, squash: 0.96, rotation: [0, 0, 0] },
          { at: 1, squash: 1 },
        ],
      },
      head: { offset: 3 / (POPOUT - 1), keys: [{ at: 0.25, rotation: [0, 0, 0] }, { at: 0.42, rotation: [-0.15, 0, 0] }, { at: 0.68, rotation: [0.12, 0, 0] }, { at: 0.84, rotation: [-0.04, 0, 0] }, { at: 1, rotation: [0, 0, 0] }] },
      ...everyTentacle(
        (k) => [reach(0.25), reach(0.42, 0.6), reach(0.55, 0.45, 0, "in"), reach(0.68), reach(0.78, 0, 0.14 * sideOf(k)), reach(0.88, 0, -0.05 * sideOf(k)), reach(1)],
        (k) => (k % 4) * 0.012,
      ),
      ...flap([0.25, 0.42, 0.68, 0.8, 0.9, 1], [0, 0.4, -0.2, 0.08, -0.03, 0], 3 / (POPOUT - 1)),
      "extra-lily": { offset: 4 / (POPOUT - 1), keys: [{ at: 0.25, rotation: [0, 0, 0] }, { at: 0.45, rotation: [-0.45, 0, 0] }, { at: 0.7, rotation: [0.15, 0, 0] }, { at: 0.85, rotation: [-0.05, 0, 0] }, { at: 1, rotation: [0, 0, 0] }] },
      eyes: blink(0.74, POPOUT - 1),
    },
  },
  happy: {
    frames: HAPPY,
    loop: false,
    jumps: [[0.15, 0.72]],
    tracks: {
      body: {
        arc: false,
        keys: [
          { at: 0, squash: 1, position: [0, 0, 0], rotation: [0, 0, 0] },
          { at: 0.15, squash: 0.82, position: [0, 0, 0], rotation: [0, 0, 0], ease: "out" },
          { at: 0.3, squash: 1.15, position: [0, 0.05, 0] },
          { at: 0.45, squash: 1.04, position: [0, 0.07, 0] },
          { at: 0.6, position: [0, 0.045, 0], ease: "in" },
          { at: 0.72, squash: 0.84, position: [0, 0, 0], rotation: [0, TURN, 0] },
          { at: 0.84, squash: 1.05 },
          { at: 0.93, squash: 0.98 },
          { at: 1, squash: 1, position: [0, 0, 0], rotation: [0, TURN, 0] },
        ],
      },
      head: { offset: 2 / (HAPPY - 1), keys: [{ at: 0, rotation: [0, 0, 0] }, { at: 0.3, rotation: [-0.1, 0, 0] }, { at: 0.72, rotation: [0.1, 0, 0] }, { at: 0.86, rotation: [-0.03, 0, 0] }, { at: 1, rotation: [0, 0, 0] }] },
      ...everyTentacle(
        (k) => [reach(0.15), reach(0.35, 0.4, -0.25), reach(0.55, 0.45, -0.3, "in"), reach(0.72, 0, 0.15), reach(0.82, 0, -0.08 * sideOf(k)), reach(0.92, 0, 0.03), reach(1)],
        (k) => k * 0.008,
      ),
      ...flap([0, 0.15, 0.35, 0.72, 0.84, 1], [0, -0.1, 0.45, -0.15, 0.05, 0], 2 / (HAPPY - 1)),
      "extra-lily": { offset: 3 / (HAPPY - 1), keys: [{ at: 0.15, rotation: [0, 0, 0] }, { at: 0.4, rotation: [0, 0, 0.3] }, { at: 0.75, rotation: [0, 0, -0.12] }, { at: 1, rotation: [0, 0, 0] }] },
      eyes: [{ at: 0, scale: [1, 1, 1] }, { at: 0.25, scale: [1, 0.55, 1] }, { at: 0.6, scale: [1, 0.55, 1] }, { at: 0.8, scale: [1, 1, 1] }],
    },
  },
  react: {
    frames: REACT,
    loop: false,
    tracks: {
      body: [{ at: 0, squash: 1 }, { at: 0.2, squash: 0.82 }, { at: 0.45, squash: 1.15 }, { at: 0.7, squash: 0.95 }, { at: 1, squash: 1 }],
      head: { offset: 2 / (REACT - 1), keys: [{ at: 0, rotation: [0, 0, 0] }, { at: 0.45, rotation: [-0.12, 0, 0] }, { at: 0.8, rotation: [0.04, 0, 0] }, { at: 1, rotation: [0, 0, 0] }] },
      ...everyTentacle((k) => [reach(0), reach(0.35, 0, 0.12 * sideOf(k)), reach(0.7, 0, -0.05 * sideOf(k)), reach(1)], (k) => k * 0.02),
      ...flap([0, 0.45, 0.8, 1], [0, 0.25, -0.06, 0], 2 / (REACT - 1)),
      eyes: blink(0.45, REACT - 1),
    },
  },
};
