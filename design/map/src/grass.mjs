// Starter tile: olive grass with soft patches and a few bold tufts. A template for the art owner to refine.
export const meta = { id: "grass", name: "Grass", variants: 3, edge: "log" };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("grass");
  kit.texture(ground, "patches", { colour: "grass-light" });
  root.add(ground);
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 4), { inset: 0.5 })) {
    const tuft = new THREE.Group();
    for (let blade = 0; blade < 3; blade++) {
      const leaf = kit.leaf(0.11, 0.045, "grass", { curl: 0.5 });
      leaf.rotation.set(-0.3, (blade * 2 * Math.PI) / 3, 0.35);
      tuft.add(leaf);
    }
    tuft.position.set(x, 0, z);
    root.add(kit.tone(tuft));
  }
  return root;
}
