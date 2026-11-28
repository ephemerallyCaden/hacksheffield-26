export const meta = {
  id: "cathedral-angel",
  name: "Seraphine",
  object: "carved stone angel statue",
  family: "statue/monument",
  notes: "Serene, kind and dozy: a chunky stone angel in a bell-shaped robe that hides its arms, blunt blocky wings, a thick yellow halo slipping to one side, stone boots peeking out under the hem.",
};

/** The robe as stacked frustums, bottom to top: a flared hem, the bell, and rounded shoulders. */
const ROBE = [
  { low: 0, high: 0.06, bottom: 0.152, top: 0.12 },
  { low: 0.06, high: 0.22, bottom: 0.12, top: 0.092 },
  { low: 0.22, high: 0.28, bottom: 0.092, top: 0.062 },
];
const HEAD = { y: 0.35, radius: 0.1, roll: 0.1 };
const FACE = { y: -0.008, z: 0.087, tilt: -0.12, spacing: 0.082, roll: 0.06 };
const HALO = { radius: 0.07, tube: 0.018, tilt: 0.35, z: -0.01 };
const WING_TIERS = [
  { w: 0.12, h: 0.066, y: 0.03 },
  { w: 0.098, h: 0.056, y: -0.026 },
  { w: 0.072, h: 0.05, y: -0.074 },
];

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  const body = new THREE.Group();
  for (const { low, high, bottom, top } of ROBE) {
    const part = kit.cylinder(top, bottom, high - low, "stone");
    part.position.y = (low + high) / 2;
    body.add(part);
  }

  for (const side of [-1, 1]) {
    const boot = kit.sphere(0.052, "stone");
    boot.scale.set(1, 0.6, 1.3);
    boot.position.set(side * 0.062, 0.052 * 0.6, 0.105);
    body.add(boot);

    const wing = new THREE.Group();
    for (const { w, h, y } of WING_TIERS) {
      const tier = kit.box(w, h, 0.05, "white");
      tier.position.set((side * w) / 2, y, 0);
      wing.add(tier);
    }
    wing.position.set(side * 0.05, 0.225, -0.06);
    wing.rotation.set(0, side * 0.3, side * 0.3);
    body.add(wing);
  }
  root.add(kit.jitter(body));

  const head = new THREE.Group();
  head.position.y = HEAD.y;
  head.rotation.z = HEAD.roll;
  root.add(head);
  head.add(kit.jitter(kit.sphere(HEAD.radius, "stone")));

  const halo = kit.mesh(new THREE.TorusGeometry(HALO.radius, HALO.tube, 4, style.segments.radial), "yellow");
  const reach = HEAD.radius + HALO.tube - 0.006;
  const rearZ = HALO.z - HALO.radius * Math.cos(HALO.tilt);
  const rearY = Math.sqrt(reach * reach - rearZ * rearZ);
  halo.position.set(0, rearY + HALO.radius * Math.sin(HALO.tilt), HALO.z);
  halo.rotation.x = -Math.PI / 2 - HALO.tilt;
  head.add(kit.jitter(halo));

  const face = kit.face({ y: FACE.y, z: FACE.z, tilt: FACE.tilt, spacing: FACE.spacing });
  face.rotation.z = FACE.roll;
  head.add(face);

  return root;
}
