// Starter tile: warm stone with small outlined blocks.
export const meta = { id: "town", name: "Town", variants: 2 };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("town", { relief: 0.004 });
  kit.texture(ground, "patches", { colour: "town-light", size: 0.07, density: 0.2 });
  root.add(ground);
  for (const [x, z] of tile.spots(2 + Math.floor(kit.random() * 2))) {
    const house = new THREE.Group();
    const [w, h] = [0.05 + kit.random() * 0.03, 0.04 + kit.random() * 0.04];
    const walls = kit.box(w, h, w * 0.8, "town");
    walls.position.y = h / 2;
    const roof = kit.cone(w * 0.75, 0.035, "town-roof", { segments: 4 });
    roof.position.y = h + 0.0175;
    roof.rotation.y = Math.PI / 4;
    house.add(walls, roof);
    house.position.set(x, 0, z);
    house.rotation.y = kit.random() * 0.4 - 0.2;
    root.add(kit.tone(house));
  }
  return root;
}
