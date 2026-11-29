// A town tree drawn on its own so it sways in the wind (#403): the town's own tree (src/town.mjs), its trunk's base at
// the origin, which is the pivot the app leans it about, built at REFERENCE size and scaled to each tree's. The
// variants differ only in how the seeded crown sits.
import { tree } from "../src/town.mjs";

export const meta = { id: "tree", name: "Tree", variants: 3 };

/** The size (metres) a variant is built at; the board scales each tree from it. */
export const REFERENCE = 0.03;

export default function build({ THREE, kit }) {
  return kit.tone(new THREE.Group().add(tree(THREE, kit, REFERENCE)));
}
