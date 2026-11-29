// Starter tile: still deep-teal water (the shoreline pieces go over it where it meets land).
export const meta = { id: "water", name: "Water", variants: 1 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("water", { relief: 0 });
  kit.texture(ground, "patches", { colour: "water-shallow", density: 0.2 });
  root.add(ground);
  return root;
}
