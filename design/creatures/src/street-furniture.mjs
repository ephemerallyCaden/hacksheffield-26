export const meta = {
  id: "street-furniture",
  name: "Bolly",
  object: "any street furniture (post box, lamp, bench) without its own species",
  family: "street furniture",
  notes: "Steady, helpful and nosy: a stubby navy-blue bollard with a stepped flared plinth, gold collars, a domed cap with a gold knob, one cream band for the face, stone boots, a curious tilt of the face, a soft painterly grain and sparkles on the gold.",
};

const LEG_TOP = 0.072;
/** The bollard, bottom to top: [radius at the top, radius at the bottom, height, colour]. */
const STACK = [
  [0.152, 0.155, 0.022, "navy"],
  [0.126, 0.146, 0.034, "navy"],
  [0.132, 0.132, 0.012, "yellow"],
  [0.12, 0.123, 0.044, "navy"],
  [0.128, 0.128, 0.01, "yellow"],
  [0.124, 0.124, 0.1, "cream"],
  [0.128, 0.128, 0.01, "yellow"],
  [0.12, 0.12, 0.04, "navy"],
  [0.137, 0.137, 0.018, "navy"],
];
const BAND = 5;
const FLUTES = { level: 3, count: 8, radius: 0.011 };
const DOME = { radius: 0.122, squash: 0.7 };
const KNOB = { neck: 0.013, height: 0.018, radius: 0.025 };
const BOOT = { radius: 0.058, x: 0.086, forward: 0.018 };
/** Soft painterly grain, in a lighter tone of each part's own hue. */
const grain = (colour) => ({ colour, size: 0.004, density: 0.3, strength: 0.22 });
const FACE = { lift: 0.058, spacing: 0.074, size: 0.03, roll: 0.09 };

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

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();
  const bolly = new THREE.Group();
  root.add(bolly);

  const boots = new THREE.Group();
  for (const side of [-1, 1]) {
    const boot = kit.sphere(BOOT.radius, "stone");
    boot.scale.set(1, 0.55, 1.3);
    boot.position.set(side * BOOT.x, BOOT.radius * 0.55, BOOT.forward);
    const leg = kit.cylinder(0.031, 0.034, LEG_TOP - 0.04, "stone");
    leg.position.set(side * (BOOT.x - 0.006), 0.04 + (LEG_TOP - 0.04) / 2, BOOT.forward / 2);
    boots.add(boot, leg);
  }
  kit.texture(boots, "grain", grain("stone-light"));
  bolly.add(boots);

  const shell = new THREE.Group();
  const cream = new THREE.Group();
  const gold = new THREE.Group();
  let y = LEG_TOP;
  let band;
  STACK.forEach(([top, bottom, height, colour], i) => {
    const part = kit.cylinder(top, bottom, height, colour);
    part.position.y = y + height / 2;
    if (i === BAND) band = { y, radius: top };
    ({ cream, yellow: gold }[colour] ?? shell).add(part);
    if (i === FLUTES.level) {
      for (let k = 0; k < FLUTES.count; k++) {
        const angle = ((k + 0.5) * 2 * Math.PI) / FLUTES.count;
        const flute = kit.cylinder(FLUTES.radius, FLUTES.radius, height, "navy", { segments: 6 });
        flute.position.set(Math.sin(angle) * top * 0.98, y + height / 2, Math.cos(angle) * top * 0.98);
        shell.add(flute);
      }
    }
    y += height;
  });
  const dome = kit.sphere(DOME.radius, "navy");
  dome.scale.y = DOME.squash;
  dome.position.y = y;
  const capTop = y + DOME.radius * DOME.squash;
  const neck = kit.cylinder(KNOB.neck, KNOB.neck * 1.3, KNOB.height, "yellow");
  neck.position.y = capTop + KNOB.height / 2 - 0.006;
  const knob = kit.sphere(KNOB.radius, "yellow");
  knob.scale.y = 0.85;
  knob.position.y = capTop + KNOB.height + KNOB.radius * 0.6;
  shell.add(dome);
  gold.add(neck, knob);
  kit.texture(shell, "grain", grain("navy-light"));
  kit.texture(cream, "grain", grain("cream-light"));
  kit.texture(gold, "specks", { colour: "yellow-light", size: 0.005, density: 0.06, strength: 0.9 });
  bolly.add(shell, cream, gold);

  kit.jitter(bolly);
  kit.tone(bolly, { light: 0.6 });

  const facetDepth = (band.radius + 0.002) * Math.cos(Math.PI / style.segments.radial);
  const face = kit.face({ y: band.y + FACE.lift, z: facetDepth + 0.002, spacing: FACE.spacing, size: FACE.size });
  face.rotation.z = FACE.roll;
  bolly.add(face);

  ground(THREE, bolly);
  return root;
}
