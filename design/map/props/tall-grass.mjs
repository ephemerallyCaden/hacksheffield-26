// Tall grass that parts round the player (#241): one clump of broad, blunt blades splaying from a single root, its base
// at the origin, which is the pivot the app leans it about. Built for how it reads after the app's pixel and ink
// post-process: a few wide blades, none thinner than 2 art pixels, toned as one clump in one ramp, so the ink falls on
// the clump's silhouette, not on every blade. The variants vary the ramp (grass, moss, woodland), so the tone varies by
// clump, and the number and spread of the blades.
export const meta = { id: "tall-grass", name: "Tall grass", variants: 6 };

const RAMPS = ["grass", "moss", "woodland"];
// Each blade is toned by height, the same in every blade of the clump, so the clump reads as one: its hue-shifted shade
// at the root, its base, then its light at the tips (P3). Flat tones, not lit per face, so no blade stands out.
const BANDS = [
  { share: 0.35, tone: "-shade" },
  { share: 0.35, tone: "" },
  { share: 0.3, tone: "-light" },
];
const FLAT = { light: 1.01, shade: -1.01 };
const [ROOT, TIP] = [0.027, 0.019];

export default function build({ THREE, kit, tile }) {
  const colour = RAMPS[tile.variant % RAMPS.length];
  const clump = new THREE.Group();
  const blades = 4 + Math.floor(kit.random() * 2);
  for (let i = 0; i < blades; i++) {
    const tall = 0.065 + kit.random() * 0.03;
    const blade = new THREE.Group();
    let [y, radius] = [0, ROOT];
    for (const { share, tone } of BANDS) {
      const top = radius - (ROOT - TIP) * share;
      const band = kit.cylinder(top, radius, tall * share, `${colour}${tone}`, { segments: 6 });
      band.position.y = y + (tall * share) / 2;
      blade.add(band);
      [y, radius] = [y + tall * share, top];
    }
    blade.scale.z = 0.5;
    const splay = new THREE.Group().add(blade);
    splay.rotation.z = 0.25 + kit.random() * 0.3;
    const yaw = new THREE.Group().add(splay);
    yaw.rotation.y = (i / blades) * 2 * Math.PI + kit.random() * 0.7;
    yaw.position.set((kit.random() - 0.5) * 0.012, 0, (kit.random() - 0.5) * 0.012);
    clump.add(yaw);
  }
  return kit.tone(clump, FLAT);
}
