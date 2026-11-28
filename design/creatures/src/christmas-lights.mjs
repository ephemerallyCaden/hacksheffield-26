export const meta = {
  id: "christmas-lights",
  name: "Twinkle",
  object: "a string of Christmas lights (street decorations)",
  family: "street furniture",
  notes: "Excitable, festive and flickery: a big yellow Christmas bulb with a dark green screw cap and cable loop, a garland of pink and cream mini bulbs round its middle, dark green boots. The glow is faked with the brightest palette colours until there is an emissive material.",
};

const LEG_TOP = 0.07;
const GLASS = { radius: 0.15, centre: 0.205, stretch: 1.6, taper: 0.15 };
const CAP = { bottom: 0.4, radius: 0.085, height: 0.055, thread: 0.093 };
const LOOP = { radius: 0.03, tube: 0.009 };
const GARLAND = { y: 0.15, radius: 0.145, height: 0.012, bulbs: ["pink", "cream", "pink", "cream", "pink"] };
const BULB = { radiusTop: 0.022, radiusTip: 0.015, length: 0.04, droop: 0.35 };
const FACE = { y: 0.252, spacing: 0.086, size: 0.036, tilt: 0.15, roll: 0.04 };

/** A point on the glass: a sphere whose upper half is drawn up and narrowed into a teardrop bulb. */
function glass(x, y, z) {
  if (y <= 0) return [x, y, z];
  const spread = 1 - (GLASS.taper * y) / GLASS.radius;
  return [x * spread, y * GLASS.stretch, z * spread];
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

  for (const [side, forward] of [
    [-1, 0.028],
    [1, 0],
  ]) {
    const boot = kit.sphere(0.056, "shadow");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * 0.076, 0.056 * 0.55, forward);
    const leg = kit.cylinder(0.031, 0.034, LEG_TOP - 0.045, "shadow");
    leg.position.set(side * 0.072, 0.045 + (LEG_TOP - 0.045) / 2, forward * 0.5);
    root.add(boot, leg);
  }

  const shell = new THREE.Group();
  const add = (object, y) => {
    object.position.y = y;
    shell.add(object);
  };
  const globe = kit.sphere(GLASS.radius, "yellow");
  const position = globe.geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, ...glass(position.getX(i), position.getY(i), position.getZ(i)));
  }
  globe.geometry.computeVertexNormals();
  add(globe, GLASS.centre);
  add(kit.cylinder(CAP.radius, CAP.radius, CAP.height, "shadow"), CAP.bottom + CAP.height / 2);
  add(kit.cylinder(CAP.thread, CAP.thread, 0.012, "shadow"), CAP.bottom + CAP.height * 0.45);
  const capTop = CAP.bottom + CAP.height;
  add(kit.mesh(new THREE.TorusGeometry(LOOP.radius, LOOP.tube, 6, 6, Math.PI), "shadow"), capTop - 0.004);
  add(kit.cylinder(GARLAND.radius, GARLAND.radius, GARLAND.height, "shadow"), GARLAND.y);
  root.add(kit.jitter(shell));

  GARLAND.bulbs.forEach((colour, i) => {
    const turn = new THREE.Group();
    turn.rotation.y = Math.PI / GARLAND.bulbs.length + (i * 2 * Math.PI) / GARLAND.bulbs.length;
    const bulb = kit.cylinder(BULB.radiusTop, BULB.radiusTip, BULB.length, colour);
    const half = BULB.length / 2;
    bulb.position.set(0, GARLAND.y - 0.004 - half * Math.cos(BULB.droop), GARLAND.radius + half * Math.sin(BULB.droop));
    bulb.rotation.x = -BULB.droop;
    turn.add(bulb);
    root.add(turn);
  });

  const sphereY = (FACE.y - GLASS.centre) / GLASS.stretch;
  const [, , depth] = glass(0, sphereY, Math.sqrt(GLASS.radius ** 2 - sphereY ** 2));
  const face = kit.face({ y: FACE.y, z: depth, tilt: FACE.tilt, spacing: FACE.spacing, size: FACE.size });
  face.rotation.z = FACE.roll;
  root.add(face);

  return root;
}
