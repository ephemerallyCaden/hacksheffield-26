export const meta = {
  id: "cat",
  name: "Mochi",
  object: "a cat (a street or garden cat)",
  family: "wildlife",
  notes:
    "Shy, curious and cuddly: a minimalist pixel cat in a few chunky voxels. A pale bean that is head and body in one, two single-voxel pointed ears, two ink pixel eyes set wide and low, a one-voxel paw nub with a warm red pixel beside it, two stubby feet and a slight forward lean. No texture: the voxels are the pattern.",
};

/** Voxel edge in metres: 13 layers make her about 0.48 m tall. */
const SIZE = 0.037;
/** The forward lean, as a shear of z by height (about 6°), so her base stays flat on the ground. */
const LEAN = 0.1;
/** An ear voxel's top: shrunk towards its middle (x, z) and nudged outwards, for a blunt point. */
const EAR_TIP = { x: 0.35, z: 0.5, out: 0.2 };
const TONE = { key: [-0.3, 0.8, 0.55], light: 0.37, shade: -0.25 };

const EMPTY = "..........";
const FEET = [EMPTY, EMPTY, "..WW..WW..", "..WW..WW..", "..WW..WW..", "..WW..WW.."];
const BOTTOM = [EMPTY, ".WWWWWWWW.", ".WWWWWWWW.", ".WWWWWWWW.", ".WWWWWWWW.", EMPTY];
const FULL = [".WWWWWWWW.", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", EMPTY];
const PAW = [".WWWWWWWW.", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWRWW", "......W..."];
const EYES = [".WWWWWWWW.", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWEWWEWWW", EMPTY];
const SHOULDER = ["..WWWWWW..", ".WWWWWWWW.", ".WWWWWWWW.", ".WWWWWWWW.", ".WWWWWWWW.", EMPTY];
const TOP = [EMPTY, "..WWWWWW..", "..WWWWWW..", "..WWWWWW..", "..WWWWWW..", EMPTY];
const EARS = [EMPTY, EMPTY, EMPTY, "..W....W..", EMPTY, EMPTY];

/** Bottom to top; rows run back to front, characters left to right. */
const LAYERS = [FEET, BOTTOM, FULL, PAW, FULL, FULL, EYES, FULL, FULL, FULL, SHOULDER, TOP, EARS];
const LEGEND = { W: "white", R: "red", E: "ink" };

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
  const mochi = kit.voxels(LAYERS, LEGEND, { size: SIZE });
  const top = LAYERS.length * SIZE;
  const ear = { x: 2.5 * SIZE, z: 0.5 * SIZE };
  kit.deform(mochi, (v) => {
    if (v.y > top - SIZE / 2) {
      const x = Math.sign(v.x) * ear.x;
      v.x = x + (v.x - x) * EAR_TIP.x + Math.sign(v.x) * EAR_TIP.out * SIZE;
      v.z = ear.z + (v.z - ear.z) * EAR_TIP.z;
    }
    v.z += v.y * LEAN;
  });

  const part = (colour) => mochi.children.find((node) => node.material.name === colour);
  const eyes = part("ink");
  const face = new THREE.Group();
  face.name = "face";
  face.add(eyes);
  mochi.add(face);
  kit.tone(part("white"), TONE);

  root.add(mochi);
  ground(THREE, mochi);
  return root;
}
