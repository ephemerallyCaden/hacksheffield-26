export const meta = {
  id: "oddity",
  name: "Wonk",
  object: "anything odd or quirky without its own species",
  family: "oddity",
  notes: "Curious, giggly and wobbly: a squashy pink jelly-sweet lump with one curly leaf-green sprout, a big friendly face and sky-blue boots, wobbling to one side.",
};

const LEG_TOP = 0.068;
const BODY = { radius: 0.165, stretch: 1.25, taper: 0.22, depth: 0.92, floor: 0.4, squish: 0.4, shear: 0.08, sink: 0.015 };
const WOBBLE = 0.12;
const FACE = { lift: 0.035, spacing: 0.092, size: 0.04, tilt: 0.18, roll: -0.05, sink: 0.003 };
const SPROUT = { sink: 0.012, rise: 0.06, curl: 0.03, shrink: 0.016, turn: Math.PI * 1.6, tube: 0.012 };

/** A point on the jelly-sweet lump: a sphere tapered to the top, flattened underneath and sheared a little. */
function lump(x, y, z) {
  const t = y / BODY.radius;
  const spread = 1 - BODY.taper * t;
  const floor = -BODY.floor * BODY.radius * BODY.stretch;
  let height = y * BODY.stretch;
  if (height < floor) height = floor + (height - floor) * BODY.squish;
  return [x * spread + (BODY.shear * BODY.radius * (t + 1)) / 2, height, z * spread * BODY.depth];
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

  for (const [side, forward] of [
    [-1, 0],
    [1, 0.03],
  ]) {
    const boot = kit.sphere(0.056, "sky");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.078, 0.056 * 0.55, forward);
    const leg = kit.cylinder(0.031, 0.034, LEG_TOP - 0.045, "sky");
    leg.position.set(side * 0.074, 0.045 + (LEG_TOP - 0.045) / 2, forward * 0.5);
    root.add(boot, leg);
  }

  const wobble = new THREE.Group();
  wobble.position.y = LEG_TOP;
  wobble.rotation.z = WOBBLE;
  root.add(wobble);

  const shell = new THREE.Group();
  const body = kit.sphere(BODY.radius, "pink");
  const position = body.geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, ...lump(position.getX(i), position.getY(i), position.getZ(i)));
  }
  body.geometry.computeVertexNormals();
  const [, bottom] = lump(0, -BODY.radius, 0);
  const [topX, top] = lump(0, BODY.radius, 0);
  body.position.y = -bottom - BODY.sink;
  shell.add(body);

  const sproutBase = body.position.y + top - SPROUT.sink;
  const stemTop = sproutBase + SPROUT.rise;
  const points = [new THREE.Vector3(topX, sproutBase - 0.01, 0), new THREE.Vector3(topX, sproutBase + SPROUT.rise / 2, 0)];
  const steps = 10;
  for (let k = 0; k <= steps; k++) {
    const angle = (k / steps) * SPROUT.turn;
    const r = SPROUT.curl - SPROUT.shrink * (k / steps);
    points.push(new THREE.Vector3(topX + SPROUT.curl - r * Math.cos(angle), stemTop + r * Math.sin(angle), 0));
  }
  const sprout = kit.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, SPROUT.tube, 6, false), "leaf");
  const tip = kit.sphere(SPROUT.tube * 1.25, "leaf");
  tip.position.copy(points[points.length - 1]);
  shell.add(sprout, tip);
  wobble.add(kit.jitter(shell));

  const sphereY = FACE.lift / BODY.stretch;
  const [faceX, , faceZ] = lump(0, sphereY, Math.sqrt(BODY.radius ** 2 - sphereY ** 2));
  const face = kit.face({
    x: faceX,
    y: body.position.y + FACE.lift,
    z: faceZ - FACE.sink,
    tilt: FACE.tilt,
    spacing: FACE.spacing,
    size: FACE.size,
  });
  face.rotation.z = FACE.roll;
  wobble.add(face);

  return root;
}
