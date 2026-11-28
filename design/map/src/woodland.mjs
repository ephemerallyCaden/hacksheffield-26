// Starter tile: olive ground under a clump of round trees.
export const meta = { id: "woodland", name: "Woodland", variants: 3, edge: "log" };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("woodland");
  kit.texture(ground, "patches", { colour: "woodland-light" });
  root.add(ground);
  for (const [x, z] of tile.spots(2 + Math.floor(kit.random() * 3), { inset: 0.1 })) {
    const tree = new THREE.Group();
    const trunk = kit.cylinder(0.012, 0.016, 0.05, "cliff", { segments: 5 });
    trunk.position.y = 0.025;
    const crown = kit.sphere(0.045 + kit.random() * 0.02, "woodland-canopy");
    crown.position.y = 0.08;
    tree.add(trunk, crown);
    tree.position.set(x, 0, z);
    root.add(kit.tone(tree));
  }
  return root;
}
