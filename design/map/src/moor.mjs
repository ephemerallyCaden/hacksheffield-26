// Starter tile: dusty pink-brown moor with heather clumps.
export const meta = { id: "moor", name: "Moor", variants: 2 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("moor", { relief: 0.016 });
  kit.texture(ground, "patches", { colour: "moor-light", size: 0.05 });
  root.add(ground);
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 3))) {
    const heather = kit.sphere(0.035, "moor", { detail: 0 });
    heather.scale.y = 0.6;
    heather.position.set(x, 0.01, z);
    root.add(kit.tone(heather));
  }
  return root;
}
