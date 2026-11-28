export const meta = {
  id: "oddity",
  name: "Wonk",
  object: "anything odd or quirky without its own species",
  family: "oddity",
  notes: "Curious, giggly and wobbly: a chunky, lopsided peach with a dimple at the stalk and a suture line down one side, painted from a pale peach-pink crown down to a deep red bottom, with a warm painterly grain and a shine spot, a green stalk with one jaunty leaf, a small face and sky-blue boots, wobbling to one side.",
};

const LEG_TOP = 0.058;
const PEACH = { radius: 0.185, stretch: 1.15, cleft: 0.2, cleftWidth: 0.24, lobe: 0.07, floor: -0.74, face: 0.9 };
/** Faces whose centre sits below this share of the radius are painted red: the bottom of the gradient. */
const RED_BELOW = -0.36;
const WOBBLE = 0.12;
const FACE = { y: 0.012, spacing: 0.08, size: 0.03, roll: -0.075 };
const STALK = { radius: 0.012, rise: 0.075 };
/** The peach's suture: a line down the front-right, `azimuth` from +Z towards +X, from the stalk to just below the middle. */
const SUTURE = { azimuth: 1.05, from: 0.12, to: 1.95, points: 10, radius: 0.0065 };
const SHINE = { at: [-0.5, 0.55, 0.7], radius: 0.026, flat: 0.28 };
const BOOT = { radius: 0.06, x: 0.09 };
const LEAF = { length: 0.12, width: 0.068, out: 1.05, yaw: -0.5, curl: -0.55 };

/** A point on the peach, from a point on the unit icosphere: a cleft over the top and down the back, a bigger left lobe, a flat base and a flat front for the face. */
function peach(v) {
  const n = v.clone().normalize();
  const where = Math.min(1, Math.max(0, (n.y + 0.2) / 0.6)) * Math.min(1, Math.max(0, (0.55 - n.z) / 0.4));
  v.multiplyScalar(1 - PEACH.cleft * Math.exp(-((n.x / PEACH.cleftWidth) ** 2)) * where);
  if (n.x < 0) v.x *= 1 + PEACH.lobe;
  if (n.x < 0) v.y *= 1 + PEACH.lobe / 2;
  if (v.y < PEACH.floor) v.y = PEACH.floor + (v.y - PEACH.floor) * 0.3;
  if (v.z > PEACH.face) v.z = PEACH.face + (v.z - PEACH.face) * 0.2;
  return v.set(v.x * PEACH.radius, v.y * PEACH.radius * PEACH.stretch, v.z * PEACH.radius);
}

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

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const wonk = new THREE.Group();
  root.add(wonk);

  const boots = new THREE.Group();
  for (const [side, forward] of [
    [-1, 0],
    [1, 0.03],
  ]) {
    const boot = kit.sphere(BOOT.radius, "sky");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * BOOT.x, BOOT.radius * 0.55, forward);
    const leg = kit.cylinder(0.032, 0.035, LEG_TOP - 0.04, "sky");
    leg.position.set(side * (BOOT.x - 0.006), 0.04 + (LEG_TOP - 0.04) / 2, forward * 0.5);
    boots.add(boot, leg);
  }
  kit.texture(boots, "grain", { colour: "sky-light", size: 0.004, density: 0.3, strength: 0.3 });
  wonk.add(boots);

  const shell = new THREE.Group();
  const unit = kit.deform(kit.sphere(1, "pink"), peach);
  const corners = unit.geometry.getAttribute("position").array;
  const halves = { pink: [], red: [] };
  for (let i = 0; i < corners.length; i += 9) {
    const centreY = (corners[i + 1] + corners[i + 4] + corners[i + 7]) / 3;
    halves[centreY < RED_BELOW * PEACH.radius * PEACH.stretch ? "red" : "pink"].push(...corners.slice(i, i + 9));
  }
  const flesh = new THREE.Group();
  for (const [colour, positions] of Object.entries(halves)) {
    flesh.add(kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour));
  }
  const bottom = PEACH.floor * PEACH.radius * PEACH.stretch;
  flesh.position.y = -bottom - 0.012;
  shell.add(flesh);

  const top = flesh.position.y + PEACH.radius * PEACH.stretch * (1 - PEACH.cleft);
  const stalk = kit.tube(
    [
      [0, top - 0.02, -0.01],
      [0.004, top + STALK.rise * 0.6, -0.008],
      [0.016, top + STALK.rise, 0],
    ],
    STALK.radius,
    "green",
  );
  const leafPivot = new THREE.Group();
  leafPivot.position.set(0.006, top + STALK.rise * 0.45, -0.008);
  leafPivot.rotation.set(0, LEAF.yaw, -LEAF.out, "YXZ");
  leafPivot.add(kit.leaf(LEAF.length, LEAF.width, "green", { curl: LEAF.curl }));
  shell.add(stalk, leafPivot);
  kit.jitter(shell);

  shell.updateMatrixWorld(true);
  flesh.traverse((node) => node.isMesh && node.geometry.computeBoundingSphere());
  const ray = new THREE.Raycaster();
  const hit = (origin, direction) => {
    ray.set(origin, direction);
    return ray.intersectObject(flesh, true)[0];
  };
  const surface = (x, y) => hit(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).point.z;
  const eyeY = flesh.position.y + FACE.y;
  const mouthDrop = FACE.spacing * 0.55;
  const eyeZ = Math.max(surface(-FACE.spacing / 2, eyeY), surface(FACE.spacing / 2, eyeY));
  const tilt = Math.atan2(surface(0, eyeY - mouthDrop) - surface(0, eyeY), mouthDrop);
  const face = kit.face({ y: eyeY, z: eyeZ + 0.002, tilt, spacing: FACE.spacing, size: FACE.size });
  face.rotation.z = FACE.roll;
  shell.add(face);

  const towards = new THREE.Vector3(...SHINE.at).normalize();
  const spot = hit(towards.clone().add(flesh.position), towards.clone().negate());
  const shine = kit.sphere(SHINE.radius, "white-light");
  shine.scale.set(1, 0.75, SHINE.flat);
  shine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), spot.face.normal);
  shine.position.copy(spot.point).addScaledVector(spot.face.normal, -0.002);
  shell.add(shine);

  const line = [];
  for (let i = 0; i < SUTURE.points; i++) {
    const polar = SUTURE.from + ((SUTURE.to - SUTURE.from) * i) / (SUTURE.points - 1);
    const out = new THREE.Vector3(Math.sin(polar) * Math.sin(SUTURE.azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(SUTURE.azimuth));
    line.push(hit(out.clone().add(flesh.position), out.clone().negate()).point.addScaledVector(out, -0.0015));
  }
  shell.add(kit.tube(line, SUTURE.radius, "pink-shade", { segments: 6 }));

  const wobble = new THREE.Group();
  wobble.position.y = LEG_TOP;
  wobble.rotation.z = WOBBLE;
  wobble.add(shell);
  wonk.add(wobble);

  kit.tone(flesh, { key: [0.15, 1, 0.3], light: 0.55, shade: -0.3 });
  for (const part of [boots, stalk, leafPivot]) kit.tone(part, { light: 0.6 });
  kit.texture(flesh, "grain", { colour: "red-light", size: 0.005, density: 0.35, strength: 0.35 });
  for (const part of [leafPivot, stalk]) kit.texture(part, "grain", { colour: "green-light", size: 0.004, density: 0.3, strength: 0.3 });

  ground(THREE, wonk);
  return root;
}
