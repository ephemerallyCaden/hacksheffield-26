export const meta = {
  id: "cat",
  name: "Mochi",
  object: "a cat (a street or garden cat)",
  family: "wildlife",
  notes: "Shy, curious and cuddly: a soft pale bean of a blob cat, head and body in one, with two small rounded-pointed ears, tiny dot eyes set wide and low, one curved paw tucked against its front with a warm red line inside the curve, stubby round feet, a slight forward lean and a crayon grain.",
};

const BODY = { width: 0.172, height: 0.245, depth: 0.155, flare: 0.07, crown: 0.14, floor: -0.2, front: 0.9 };
const LEAN = 0.1;
const TONE = { light: 0.6, shade: -0.3 };
const GRAIN = { colour: "white-light", size: 0.004, density: 0.35, strength: 0.55 };
const EAR = { x: 0.098, height: 0.064, base: 0.045, tip: 0.014, splay: 0.3, forward: 0.01 };
const FEET = { radius: 0.042, x: 0.07, z: 0.085 };
const FACE = { y: 0.004, spacing: 0.082, size: 0.026, roll: 0.06 };
/** The paw: a round nub tucked against the front, (x, y) from the body's middle, with a red curve on its front. */
const PAW = { x: 0.045, y: -0.088, radius: 0.034, scale: [0.85, 1.1, 0.6], sink: 0.009 };
const ACCENT = { radius: 0.017, from: -1.1, to: 1.1, tube: 0.0055, points: 5, proud: 0.002 };

/** A point on the bean, from a point on the unit icosphere: a broad crown, a little wider towards the bottom, a flat base and a flat front for the face. */
function bean(v) {
  const n = v.clone().normalize();
  const flare = 1 + BODY.flare * Math.max(0, -n.y) + BODY.crown * Math.max(0, n.y) * (1 - n.y);
  const front = n.z > BODY.front ? BODY.front + (n.z - BODY.front) * 0.2 : n.z;
  let y = n.y * BODY.height;
  if (y < BODY.floor) y = BODY.floor + (y - BODY.floor) * 0.25;
  return v.set(n.x * BODY.width * flare, y, front * BODY.depth * flare);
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
  const mochi = new THREE.Group();
  root.add(mochi);

  const body = kit.deform(kit.sphere(1, "white"), bean);
  const blob = new THREE.Group();
  blob.add(body);
  kit.jitter(blob);
  blob.updateMatrixWorld(true);
  body.geometry.computeBoundingSphere();
  const ray = new THREE.Raycaster();
  const front = (x, y) => {
    ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    return ray.intersectObject(body)[0].point.z;
  };
  const topAt = (x) => {
    ray.set(new THREE.Vector3(x, 1, EAR.forward), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(body)[0].point.y;
  };

  const skin = new THREE.Group();
  for (const side of [-1, 1]) {
    const ear = kit.cylinder(EAR.tip, EAR.base, EAR.height, "white", { segments: 6 });
    const pivot = new THREE.Group();
    pivot.position.set(side * EAR.x, topAt(side * EAR.x) - 0.012, EAR.forward);
    pivot.rotation.z = -side * EAR.splay;
    ear.position.y = EAR.height / 2;
    pivot.add(ear);
    skin.add(pivot);
  }
  const paw = kit.sphere(PAW.radius, "white");
  paw.scale.set(...PAW.scale);
  paw.position.set(PAW.x, PAW.y, front(PAW.x, PAW.y) + PAW.radius * PAW.scale[2] - PAW.sink);
  skin.add(paw);
  blob.add(skin);
  blob.updateMatrixWorld(true);
  paw.geometry.computeBoundingSphere();
  const curve = Array.from({ length: ACCENT.points }, (_, i) => {
    const angle = ACCENT.from + ((ACCENT.to - ACCENT.from) * i) / (ACCENT.points - 1);
    const x = PAW.x - ACCENT.radius * 0.5 + ACCENT.radius * Math.cos(angle);
    const y = PAW.y + ACCENT.radius * Math.sin(angle);
    ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    return new THREE.Vector3(x, y, ray.intersectObject(paw)[0].point.z + ACCENT.proud);
  });
  const accent = kit.tube(curve, ACCENT.tube, "red", { segments: 6 });
  const eyeZ = Math.max(front(-FACE.spacing / 2, FACE.y), front(FACE.spacing / 2, FACE.y));
  const face = kit.face({ y: FACE.y, z: eyeZ + 0.002, spacing: FACE.spacing, size: FACE.size, mouth: "none" });
  face.rotation.z = FACE.roll;
  kit.tone(blob, TONE);
  kit.texture(blob, "grain", GRAIN);

  const lean = new THREE.Group();
  lean.rotation.x = LEAN;
  lean.position.y = -BODY.floor;
  lean.add(blob, accent, face);
  mochi.add(lean);

  const feet = new THREE.Group();
  for (const side of [-1, 1]) {
    const foot = kit.sphere(FEET.radius, "white");
    foot.scale.set(1, 0.6, 1.2);
    foot.position.set(side * FEET.x, FEET.radius * 0.6, FEET.z);
    feet.add(foot);
  }
  kit.jitter(feet);
  kit.tone(feet, TONE);
  kit.texture(feet, "grain", GRAIN);
  mochi.add(feet);

  ground(THREE, mochi);
  return root;
}
