export const meta = {
  id: "street-furniture",
  name: "Bolly",
  object: "any street furniture (post box, lamp, bench) without its own species",
  family: "street furniture",
  notes: "Steady, helpful and nosy: a stubby heritage-green bollard with a domed cap, one cream band for the face, stone boots, and a curious tilt of the face.",
};

const LEG_TOP = 0.075;
const PLINTH = { radius: 0.14, height: 0.028 };
const BODY = { bottom: LEG_TOP + PLINTH.height, height: 0.28, radiusBottom: 0.124, radiusTop: 0.118 };
const BAND = { low: 0.185, high: 0.29 };
const LIP = { radius: 0.13, height: 0.02 };
const DOME = { radius: 0.118, squash: 0.8 };
const BOOT = { radius: 0.058, x: 0.085, forward: 0.015 };
const FACE = { y: 0.238, spacing: 0.076, roll: 0.05 };

/** The body's radius at height y (a slight frustum). */
const radiusAt = (y) =>
  BODY.radiusBottom - ((y - BODY.bottom) / BODY.height) * (BODY.radiusBottom - BODY.radiusTop);

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  for (const side of [-1, 1]) {
    const boot = kit.sphere(BOOT.radius, "stone");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * BOOT.x, BOOT.radius * 0.55, BOOT.forward);
    const leg = kit.cylinder(0.032, 0.035, LEG_TOP - 0.045, "stone");
    leg.position.set(side * (BOOT.x - 0.005), 0.045 + (LEG_TOP - 0.045) / 2, BOOT.forward / 2);
    root.add(boot, leg);
  }

  const shell = new THREE.Group();
  const add = (object, y) => {
    object.position.y = y;
    shell.add(object);
  };
  const top = BODY.bottom + BODY.height;
  add(kit.cylinder(PLINTH.radius, PLINTH.radius + 0.004, PLINTH.height, "shadow"), LEG_TOP + PLINTH.height / 2);
  add(kit.cylinder(BODY.radiusTop, BODY.radiusBottom, BODY.height, "shadow"), BODY.bottom + BODY.height / 2);
  add(
    kit.cylinder(radiusAt(BAND.high) + 0.003, radiusAt(BAND.low) + 0.003, BAND.high - BAND.low, "cream"),
    (BAND.low + BAND.high) / 2,
  );
  add(kit.cylinder(LIP.radius, LIP.radius, LIP.height, "shadow"), top + LIP.height / 2);
  const dome = kit.sphere(DOME.radius, "shadow");
  dome.scale.y = DOME.squash;
  add(dome, top + LIP.height);
  root.add(kit.jitter(shell));

  const facetDepth = (radiusAt(FACE.y) + 0.003) * Math.cos(Math.PI / style.segments.radial);
  const slope = Math.atan((BODY.radiusBottom - BODY.radiusTop) / BODY.height);
  const face = kit.face({ y: FACE.y, z: facetDepth + 0.002, tilt: slope, spacing: FACE.spacing });
  face.rotation.z = FACE.roll;
  root.add(face);

  return root;
}
