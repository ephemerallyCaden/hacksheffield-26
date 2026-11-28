export const meta = {
  id: "cat",
  name: "Mochi",
  object: "a cat (a street or garden cat)",
  family: "wildlife",
  notes:
    "Shy, curious and cuddly: a chunky ginger cat sitting tight, its big round chubby-cheeked head most of the creature and tilted in curiosity, with blunt triangular ears with pink insides, three bold tabby stripes over its crown, small low dot eyes, cream whisker pads with a pink nose, a shy pink blush, a cream bib, cream sock paws and a short curled tail with a cream tip.",
};

const HEAD = { r: 0.15, scale: [1.14, 0.93, 1], y: 0.318, z: 0.03, cheeks: 0.1, plate: 0.78, tuck: 0.06, turn: 0.1, roll: 0.08 };
const BODY = { r: 0.12, deep: 0.95, hips: 0.12, y: 0.14, z: -0.01, bib: 0.5, bibLow: -0.45 };
const HAUNCH = { r: 0.072, scale: [0.78, 0.95, 1.15], x: 0.1, y: 0.085, z: -0.02 };
const PAW = { r: 0.043, scale: [1, 0.62, 1.25], x: 0.046, z: 0.095, yaw: 0.08 };
const FOOT = { r: 0.046, scale: [1.05, 0.6, 1.3], x: 0.118, z: 0.025, yaw: 0.3 };
const FACE = { y: -0.012, spacing: 0.104, size: 0.032 };
const PADS = { r: 0.036, scale: [1.12, 0.82, 0.6], x: 0.027, y: -0.052 };
const NOSE = { r: 0.015, scale: [1.35, 0.85, 0.8], y: -0.03 };
const BLUSH = { r: 0.021, scale: [1.3, 0.8, 0.3], x: 0.097, drop: 0.032 };
/** Ears: three-sided frustums, a flat front facet and a ridge behind, with a blunt flat tip. */
const EARS = { x: 0.092, z: -0.01, rBottom: 0.056, rTop: 0.015, height: 0.115, flat: 0.6, sink: 0.028, out: 0.3, back: 0.1, yaw: 0.25 };
const INNER = { rBottom: 0.034, rTop: 0.008, height: 0.066, from: 0.03, flat: 0.3 };
/** Tabby stripes over the crown: [azimuth, outward drift, elevation span], each a raised band laid on the head. */
const STRIPES = [
  [0, 0, 0.5],
  [-0.3, -0.18, 0.4],
  [0.3, 0.18, 0.4],
];
const STRIPE = { from: 0.6, radius: 0.011, rise: 0.004, points: 4 };
/** The tail curls out of the back, round the right haunch and up, ending in a cream tip. */
const TAIL = {
  radius: 0.026,
  tip: 0.031,
  points: [
    [0.05, 0.07, -0.08],
    [0.11, 0.045, -0.14],
    [0.175, 0.06, -0.13],
    [0.21, 0.115, -0.085],
    [0.2, 0.18, -0.06],
    [0.16, 0.205, -0.065],
  ],
};
const COAT_TEXTURE = { colour: "orange-light", size: 0.032, density: 0.03, strength: 0.3 };

/** The head, from a point on the unit icosphere: chubby cheeks low down and a flat face plate at the front. */
function headShape(v) {
  const n = v.clone().normalize();
  v.x *= 1 + HEAD.cheeks * Math.max(0, 1 - ((n.y + 0.3) / 0.55) ** 2);
  if (v.z > HEAD.plate) v.z = HEAD.plate + (v.z - HEAD.plate) * 0.3;
  return v.set(v.x * HEAD.r * HEAD.scale[0], v.y * HEAD.r * HEAD.scale[1], v.z * HEAD.r * HEAD.scale[2]);
}

/** The body, from a point on the unit icosphere: a bean that widens at the hips. */
function bodyShape(v) {
  const n = v.clone().normalize();
  const hips = 1 + BODY.hips * Math.max(0, -n.y);
  return v.set(v.x * BODY.r * hips, v.y * BODY.r, v.z * BODY.r * hips * BODY.deep);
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
  const cat = new THREE.Group();
  root.add(cat);

  const feet = new THREE.Group();
  for (const side of [-1, 1]) {
    const paw = kit.sphere(PAW.r, "cream");
    paw.scale.set(...PAW.scale);
    paw.position.set(side * PAW.x, PAW.r * PAW.scale[1], PAW.z);
    paw.rotation.y = side * PAW.yaw;
    const foot = kit.sphere(FOOT.r, "cream");
    foot.scale.set(...FOOT.scale);
    foot.position.set(side * FOOT.x, FOOT.r * FOOT.scale[1], FOOT.z);
    foot.rotation.y = side * FOOT.yaw;
    feet.add(paw, foot);
  }

  const body = new THREE.Group();
  const unit = kit.deform(kit.sphere(1, "orange"), bodyShape);
  const corners = unit.geometry.getAttribute("position").array;
  const coats = { orange: [], cream: [] };
  for (let i = 0; i < corners.length; i += 9) {
    const centre = new THREE.Vector3(corners[i] + corners[i + 3] + corners[i + 6], corners[i + 1] + corners[i + 4] + corners[i + 7], corners[i + 2] + corners[i + 5] + corners[i + 8]).normalize();
    coats[centre.z > BODY.bib && centre.y > BODY.bibLow ? "cream" : "orange"].push(...corners.slice(i, i + 9));
  }
  const parts = Object.fromEntries(
    Object.entries(coats).map(([colour, positions]) => [colour, kit.mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)), colour)]),
  );
  body.add(parts.orange, parts.cream);
  body.position.set(0, BODY.y, BODY.z);

  const haunches = new THREE.Group();
  for (const side of [-1, 1]) {
    const haunch = kit.sphere(HAUNCH.r, "orange");
    haunch.scale.set(...HAUNCH.scale);
    haunch.position.set(side * HAUNCH.x, HAUNCH.y, HAUNCH.z);
    haunches.add(haunch);
  }

  const tailPath = new THREE.CatmullRomCurve3(TAIL.points.map((p) => new THREE.Vector3(...p))).getPoints(10);
  const tail = kit.tube(tailPath, TAIL.radius, "orange");
  const tip = kit.sphere(TAIL.tip, "cream");
  tip.position.copy(tailPath[tailPath.length - 1]);

  const torso = new THREE.Group();
  torso.add(feet, body, haunches, tail, tip);
  kit.jitter(torso);

  const head = new THREE.Group();
  const skull = kit.deform(kit.sphere(1, "orange"), headShape);
  head.add(skull);
  const ray = new THREE.Raycaster();
  const hit = (targets, origin, direction) => {
    head.updateMatrixWorld(true);
    for (const target of targets) target.traverse((node) => node.isMesh && node.geometry.computeBoundingSphere());
    ray.set(origin, direction);
    return ray.intersectObjects(targets, true)[0];
  };
  const front = (targets, x, y) => hit(targets, new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));

  for (const side of [-1, 1]) {
    const pad = kit.sphere(PADS.r, "cream");
    pad.scale.set(...PADS.scale);
    pad.position.set(side * PADS.x, PADS.y, front([skull], side * PADS.x, PADS.y).point.z - PADS.r * PADS.scale[2] * 0.3);
    head.add(pad);
  }
  const pads = head.children.slice(1);

  const ears = new THREE.Group();
  for (const side of [-1, 1]) {
    const top = hit([skull], new THREE.Vector3(side * EARS.x, 1, EARS.z), new THREE.Vector3(0, -1, 0)).point.y;
    const pivot = new THREE.Group();
    pivot.position.set(side * EARS.x, top - EARS.sink, EARS.z);
    pivot.rotation.set(-EARS.back, side * EARS.yaw, -side * EARS.out, "YXZ");
    const outer = kit.cylinder(EARS.rTop, EARS.rBottom, EARS.height, "orange", { segments: 3 });
    outer.scale.z = EARS.flat;
    outer.position.y = EARS.height / 2;
    const facet = (y) => 0.5 * (EARS.rBottom + ((EARS.rTop - EARS.rBottom) * y) / EARS.height) * EARS.flat;
    const low = INNER.from;
    const high = INNER.from + INNER.height;
    const inner = kit.cylinder(INNER.rTop, INNER.rBottom, INNER.height, "pink", { segments: 3 });
    inner.scale.z = INNER.flat;
    inner.rotation.x = -Math.atan((facet(low) - facet(high)) / INNER.height);
    inner.position.set(0, (low + high) / 2, (facet(low) + facet(high)) / 2 + 0.001);
    pivot.add(outer, inner);
    ears.add(pivot);
  }
  head.add(ears);
  kit.jitter(head);

  const eyeY = FACE.y;
  const eyeZ = Math.max(front([skull], -FACE.spacing / 2, eyeY).point.z, front([skull], FACE.spacing / 2, eyeY).point.z);
  const drop = 0.03;
  const tilt = Math.atan2(front([skull], 0, eyeY - drop).point.z - front([skull], 0, eyeY).point.z, drop);
  const face = kit.face({ y: eyeY, z: eyeZ + 0.002, tilt, spacing: FACE.spacing, size: FACE.size, mouth: "none" });
  head.add(face);

  const marks = new THREE.Group();
  const nose = kit.sphere(NOSE.r, "pink", { detail: 0 });
  nose.scale.set(...NOSE.scale);
  nose.position.set(0, NOSE.y, front([skull, ...pads], 0, NOSE.y).point.z + 0.002);
  marks.add(nose);

  const zAxis = new THREE.Vector3(0, 0, 1);
  for (const side of [-1, 1]) {
    const spot = front([skull], side * BLUSH.x, eyeY - BLUSH.drop);
    const blush = kit.sphere(BLUSH.r, "pink", { detail: 0 });
    blush.scale.set(...BLUSH.scale);
    blush.quaternion.setFromUnitVectors(zAxis, spot.face.normal);
    blush.position.copy(spot.point).addScaledVector(spot.face.normal, -0.001);
    marks.add(blush);
  }

  for (const [azimuth, drift, span] of STRIPES) {
    const line = [];
    for (let i = 0; i < STRIPE.points; i++) {
      const t = i / (STRIPE.points - 1);
      const elevation = STRIPE.from + span * t;
      const around = azimuth + drift * t;
      const out = new THREE.Vector3(Math.sin(around) * Math.cos(elevation), Math.sin(elevation), Math.cos(around) * Math.cos(elevation));
      line.push(hit([skull], out.clone(), out.clone().negate()).point.addScaledVector(out, STRIPE.rise));
    }
    marks.add(kit.tube(line, STRIPE.radius, "orange", { segments: 6 }));
  }
  head.add(marks);

  head.position.set(0, HEAD.y, HEAD.z);
  head.rotation.set(HEAD.tuck, HEAD.turn, HEAD.roll, "YXZ");
  cat.add(torso, head);

  for (const part of [torso, skull, ...pads, ears]) kit.tone(part);
  for (const part of [skull, parts.orange, haunches, tail]) kit.texture(part, "specks", COAT_TEXTURE);

  ground(THREE, cat);
  return root;
}
