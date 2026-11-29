// Starter tile: an ochre field with furrows.
export const meta = { id: "field", name: "Field", variants: 2, edge: "rise" };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("field", { relief: 0.008 });
  kit.texture(ground, "stripes", { colour: "field-shade", size: 0.014, density: 0.35 });
  root.add(ground);
  // A hex of its own (tile.plan) carries its real streets (#332), above the ground's bumps.
  root.add(tile.paths({ lift: 0.014 }));
  for (const [x, z] of tile.spots(Math.floor(kit.random() * 2), { inset: 0.5 })) {
    const stook = kit.cone(0.04, 0.1, "field", { segments: 5 });
    stook.position.set(x, 0.05, z);
    root.add(kit.tone(stook));
  }
  return root;
}
