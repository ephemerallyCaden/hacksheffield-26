export const meta = {
  id: "cathedral-angel",
  name: "Seraphine",
  object: "carved stone angel statue",
  family: "statue/monument",
  notes: "Serene, kind and dozy: a stone angel in a round bell robe with deep folds, wide sleeves meeting over praying hands, a rolled collar, carved curls, two wings of stacked scalloped feather rows, a pale-gold halo slipping to one side, a carved trim band round the hem and two stone toes peeking out.",
};

const HEM = { radius: 0.156, height: 0.032, dentils: 12 };
/** The bell robe's profile from hem to shoulders, as [radius, y]: round-bellied, not a cone. */
const ROBE = [
  [0.156, 0.03],
  [0.162, 0.085],
  [0.148, 0.15],
  [0.122, 0.212],
  [0.09, 0.258],
  [0.05, 0.292],
];
/** Folds: the robe is turned on 2 × `count` segments and every other one pushed out, for straight vertical pleats. */
const FOLDS = { count: 8, depth: 0.1 };
const SLEEVE = { shoulder: [0.085, 0.235, 0.07], cuff: [0.036, 0.18, 0.152], top: 0.036, bottom: 0.05 };
const HEAD = { y: 0.376, radius: 0.092, flat: 0.074, roll: 0.08 };
const FACE = { y: -0.008, spacing: 0.074, size: 0.03 };
const CURLS = [
  [0, 1, -0.25],
  [0.62, 0.68, -0.3],
  [-0.62, 0.68, -0.3],
  [0.85, 0.2, -0.45],
  [-0.85, 0.2, -0.45],
  [0, 0.5, -0.85],
];
const HALO = { radius: 0.06, tube: 0.013, y: 0.118, z: -0.02, slip: 0.22, tilt: -0.18 };
/** Feather rows per wing, top to bottom: each wider, lower and further back, with a scalloped lower edge. */
const ROWS = [
  { width: 0.15, height: 0.08, y: 0.15, scallops: 3, tilt: -0.2 },
  { width: 0.19, height: 0.09, y: 0.08, scallops: 3, tilt: 0.12 },
  { width: 0.22, height: 0.09, y: 0, scallops: 4, tilt: 0.3 },
];
const WING = { root: [0.06, 0.15, -0.075], sweep: 0.38, lift: 0.3, depth: 0.018, step: 0.014 };

/** A feather row's outline: a flat top from the root, a rounded outer end, and `scallops` feather tips below. */
function rowShape(THREE, { width, height, scallops }) {
  const shape = new THREE.Shape();
  shape.moveTo(0, height);
  shape.lineTo(width * 0.72, height);
  shape.quadraticCurveTo(width, height, width, height * 0.35);
  const r = width / (2 * scallops);
  for (let k = 0; k < scallops; k++) {
    const cx = width - r * (2 * k + 1);
    for (const t of [1 / 3, 2 / 3, 1]) shape.lineTo(cx + r * Math.cos(t * Math.PI), -r * Math.sin(t * Math.PI));
  }
  shape.lineTo(0, height);
  return shape;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const stone = new THREE.Group();
  root.add(stone);

  const hem = kit.cylinder(HEM.radius, HEM.radius + 0.004, HEM.height, "stone");
  hem.position.y = HEM.height / 2;
  stone.add(hem);
  for (let k = 0; k < HEM.dentils; k++) {
    const turn = new THREE.Group();
    turn.rotation.y = ((k + 0.5) * 2 * Math.PI) / HEM.dentils;
    const dentil = kit.box(0.026, 0.016, 0.012, "stone");
    dentil.position.set(0, HEM.height * 0.5, HEM.radius + 0.005);
    turn.add(dentil);
    stone.add(turn);
  }

  const robe = kit.mesh(new THREE.LatheGeometry(ROBE.map(([r, y]) => new THREE.Vector2(r, y)), 2 * FOLDS.count), "stone");
  kit.deform(robe, (v) => {
    const k = 1 + FOLDS.depth * Math.cos(FOLDS.count * Math.atan2(v.x, v.z));
    v.x *= k;
    v.z *= k;
  });
  stone.add(robe);

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * SLEEVE.shoulder[0], SLEEVE.shoulder[1], SLEEVE.shoulder[2]);
    const cuff = new THREE.Vector3(side * SLEEVE.cuff[0], SLEEVE.cuff[1], SLEEVE.cuff[2]);
    const along = shoulder.clone().sub(cuff);
    const sleeve = kit.cylinder(SLEEVE.top, SLEEVE.bottom, along.length(), "stone");
    sleeve.position.copy(cuff).add(shoulder).multiplyScalar(0.5);
    sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize());
    const band = kit.cylinder(SLEEVE.bottom + 0.005, SLEEVE.bottom + 0.005, 0.014, "stone");
    band.position.copy(cuff).addScaledVector(along.normalize(), 0.012);
    band.quaternion.copy(sleeve.quaternion);
    stone.add(sleeve, band);

    const boot = kit.sphere(0.036, "stone");
    boot.scale.set(1, 0.6, 1.3);
    boot.position.set(side * 0.058, 0.036 * 0.6, HEM.radius - 0.008);
    stone.add(boot);
  }
  const hands = kit.leaf(0.068, 0.046, "stone");
  hands.position.set(0, SLEEVE.cuff[1] - 0.01, SLEEVE.cuff[2] + 0.03);
  hands.rotation.x = -0.2;
  stone.add(hands);

  const collar = kit.torus(0.062, 0.02, "stone", { segments: 12, sides: 6 });
  collar.position.y = ROBE[ROBE.length - 1][1];
  collar.rotation.x = Math.PI / 2;
  stone.add(collar);

  const head = new THREE.Group();
  head.position.y = HEAD.y;
  head.rotation.z = HEAD.roll;
  stone.add(head);
  const skull = kit.sphere(HEAD.radius, "stone");
  kit.deform(skull, (v) => {
    v.z = Math.min(v.z, HEAD.flat);
  });
  head.add(skull);
  for (const direction of CURLS) {
    const curl = kit.sphere(0.034, "stone", { detail: 0 });
    curl.position.set(...direction).normalize().multiplyScalar(HEAD.radius - 0.008);
    head.add(curl);
  }

  const wings = new THREE.Group();
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * WING.root[0], WING.root[1], WING.root[2]);
    wing.scale.x = side;
    wing.rotation.set(0, side * WING.sweep, side * WING.lift);
    ROWS.forEach((row, i) => {
      const geometry = new THREE.ExtrudeGeometry(rowShape(THREE, row), { depth: WING.depth, bevelEnabled: false, curveSegments: 2 });
      const feathers = kit.mesh(geometry, "white");
      feathers.position.set(0, row.y, -i * WING.step - WING.depth);
      feathers.rotation.x = row.tilt;
      wing.add(feathers);
    });
    wings.add(wing);
  }
  root.add(kit.jitter(wings));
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
  kit.texture(stone, "grain", { colour: "cream-shade", size: 0.012, density: 0.25, strength: 0.25 });
  kit.texture(stone, "grain", { colour: "stone-light", density: 0.3, strength: 0.25 });
  kit.texture(wings, "grain", { colour: "white-light", density: 0.3, strength: 0.35 });
  kit.texture(halo, "specks", { colour: "yellow-light", density: 0.06, size: 0.008, strength: 1 });
  return root;
}
