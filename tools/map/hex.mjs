// Flat-top hex geometry for the map tiles (#99): a corner at east and west, flat sides north and south.
import * as THREE from "three";

/** The six sides of a flat-top hex, clockwise from north (−Z) seen from above. */
export const SIDES = ["n", "ne", "se", "s", "sw", "nw"];

/**
 * The name of a ground mesh. The atlas renders a tile's or an edge piece's ground (what `tile.ground` makes, and the
 * banks and shallows of a shoreline) as its own layer, with no solid ink rim, and everything else as props.
 */
export const GROUND = "ground";

/** The tile id of water: land beside it gets a bank and the water a shoreline, never a height edge. */
export const WATER = "water";

const apothemOf = (radius) => (radius * Math.sqrt(3)) / 2;

/** The corners of a flat-top hex of circumradius `radius`, anticlockwise from +X seen from above. */
export const corners = (radius) =>
  Array.from({ length: 6 }, (_, i) => new THREE.Vector3(radius * Math.cos((i * Math.PI) / 3), 0, radius * Math.sin((i * Math.PI) / 3)));

/** Side number `k` (see SIDES) of a hex of circumradius `radius`: its outward normal, its direction and its middle. */
export function side(k, radius) {
  const angle = (k * Math.PI) / 3;
  const normal = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
  return { normal, tangent: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), middle: normal.clone().multiplyScalar(apothemOf(radius)) };
}

/**
 * How far (x, z) lies outside a hex of circumradius `radius`, as a share of its apothem (negative inside), and across
 * which side.
 */
export function outside(x, z, radius) {
  let [nearest, beyond] = [0, -Infinity];
  for (let k = 0; k < 6; k++) {
    const angle = (k * Math.PI) / 3;
    const distance = (x * Math.sin(angle) - z * Math.cos(angle)) / apothemOf(radius) - 1;
    if (distance > beyond) [nearest, beyond] = [k, distance];
  }
  return { side: nearest, beyond };
}

/** Whether (x, z) lies inside a hex of circumradius `radius`, shrunk by `inset` (a share of its apothem). */
export const insideHex = (x, z, radius, inset = 0) => outside(x, z, radius).beyond <= -inset;
