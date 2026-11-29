// Starter tile: olive ground under clumps of round trees whose canopies spill over the hex edges.
export const meta = { id: "woodland", name: "Woodland", variants: 3, edge: "rise" };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("woodland");
  kit.texture(ground, "patches", { colour: "woodland-light" });
  root.add(ground);
  // A hex of its own (tile.plan) carries the paths of the board's walk through it, above the ground's bumps.
  root.add(tile.paths({ lift: 0.014 }));
  for (const [x, z] of tile.spots(2 + Math.floor(kit.random() * 2), { inset: 0.35, clear: 0.1 })) {
    const clump = new THREE.Group();
    const trunk = kit.cylinder(0.018, 0.024, 0.09, "cliff", { segments: 5 });
    trunk.position.y = 0.045;
    clump.add(trunk);
    for (let crown = 0; crown < 3; crown++) {
      const ball = kit.sphere(0.07 + kit.random() * 0.03, "woodland-canopy");
      const angle = (crown * 2 * Math.PI) / 3 + kit.random();
      ball.position.set(Math.cos(angle) * 0.045, 0.13 + crown * 0.035, Math.sin(angle) * 0.045);
      clump.add(ball);
    }
    clump.position.set(x, 0, z);
    root.add(kit.tone(clump));
  }
  return root;
}
