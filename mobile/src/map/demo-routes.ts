import cathedralWalk from "../../../fixtures/tracks/cathedral-walk.json";
import riverWalk from "../../../fixtures/tracks/river-walk.json";
import type { WalkPosition } from "./walk";

/**
 * A demo route (#435): a track "Simulate walk" can follow instead of the default walk, from where the default walk
 * ends (the Diamond) along the streets to a destination hex, which stirs every time the player arrives in it.
 */
export interface DemoRoute {
  id: string;
  /** How Debug names it: "Walk to the Cathedral", "Go to the Cathedral". */
  name: string;
  /** The res-9 hex the route ends on. */
  destination: string;
  track: readonly WalkPosition[];
}

/**
 * The demo routes, Debug's choices besides the default walk (design/map/DEMO-AREA.md → Demo routes). A new one is a
 * track under `fixtures/tracks/` and an entry here.
 */
export const DEMO_ROUTES: readonly DemoRoute[] = [
  { id: "cathedral", name: "the Cathedral", destination: "8919420c973ffff", track: cathedralWalk },
  { id: "river", name: "the river", destination: "8919420c903ffff", track: riverWalk },
];
