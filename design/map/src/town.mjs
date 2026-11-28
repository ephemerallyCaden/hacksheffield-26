// Starter tile: warm stone with houses whose roofs rise above the tile; the second variant has a church spire.
export const meta = { id: "town", name: "Town", variants: 2 };

/** A house: stone walls under a pitched red roof. */
function house(THREE, kit, width, height) {
  const group = new THREE.Group();
  const walls = kit.box(width, height, width * 0.8, "town");
  walls.position.y = height / 2;
  const roof = kit.cone(width * 0.78, width * 0.75, "town-roof", { segments: 4 });
  roof.position.y = height + width * 0.375;
  roof.rotation.y = Math.PI / 4;
  group.add(walls, roof);
  return group;
}

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("town", { relief: 0.004 });
  kit.texture(ground, "patches", { colour: "town-light", size: 0.07, density: 0.2 });
  root.add(ground);
  const spots = tile.spots(3, { inset: 0.15 });
  spots.forEach(([x, z], i) => {
    const building = tile.variant === 1 && i === 0 ? spire(THREE, kit) : house(THREE, kit, 0.08 + kit.random() * 0.03, 0.07 + kit.random() * 0.05);
    building.position.set(x, 0, z);
    building.rotation.y = kit.random() * 0.4 - 0.2;
    root.add(kit.tone(building));
  });
  return root;
}

/** A church tower with a tall spire, a landmark that rises well above the tile. */
function spire(THREE, kit) {
  const group = new THREE.Group();
  const tower = kit.box(0.07, 0.2, 0.07, "town");
  tower.position.y = 0.1;
  const cap = kit.cone(0.06, 0.16, "town-roof", { segments: 4 });
  cap.position.y = 0.28;
  cap.rotation.y = Math.PI / 4;
  group.add(tower, cap);
  return group;
}
