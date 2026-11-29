// Starter tile: dusty pink-brown moor with heather clumps.
export const meta = { id: "moor", name: "Moor", variants: 2 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("moor", { relief: 0.016 });
  kit.texture(ground, "patches", { colour: "moor-light", size: 0.05 });
  root.add(ground);
  // A hex of its own (tile.plan) carries its real streets (#332), above the ground's bumps.
  root.add(tile.paths({ lift: 0.018 }));
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 3), { inset: 0.5 })) {
    const heather = new THREE.Group();
    for (let ball = 0; ball < 2; ball++) {
      const puff = kit.sphere(0.04 + kit.random() * 0.015, "moor", { detail: 0 });
      puff.scale.y = 0.7;
      puff.position.set((ball - 0.5) * 0.045, 0.025, kit.random() * 0.02);
      heather.add(puff);
    }
    heather.position.set(x, 0, z);
    root.add(kit.tone(heather));
  }
  return root;
}
