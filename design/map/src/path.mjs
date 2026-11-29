// Starter tile: terracotta earth path with a few stones.
export const meta = { id: "path", name: "Path", variants: 2 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("path", { relief: 0.006 });
  kit.texture(ground, "patches", { colour: "path-light", size: 0.08, density: 0.25 });
  root.add(ground);
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 2), { inset: 0.5 })) {
    const stone = kit.sphere(0.042, "cliff", { detail: 0 });
    stone.scale.y = 0.5;
    stone.position.set(x, 0.005, z);
    root.add(kit.tone(stone));
  }
  return root;
}
