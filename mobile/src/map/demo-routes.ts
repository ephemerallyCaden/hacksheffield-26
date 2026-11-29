import bartolomeWalk from "../../../fixtures/tracks/bartolome-walk.json";
import cathedralWalk from "../../../fixtures/tracks/cathedral-walk.json";
import riverWalk from "../../../fixtures/tracks/river-walk.json";
import winterGardenWalk from "../../../fixtures/tracks/winter-garden-walk.json";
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
 * track under `fixtures/tracks/` and an entry here. Bartolomé House is the default walk's first stop, the stage's hex, so
 * Go to brings the player back there after a relaunch (#466). The Winter Garden is where the demo video finds a flower
 * Local (#493).
 */
const CATHEDRAL: DemoRoute = { id: "cathedral", name: "the Cathedral", destination: "8919420c973ffff", track: cathedralWalk };

export const DEMO_ROUTES: readonly DemoRoute[] = [
  { id: "bartolome", name: "Bartolomé House", destination: "8919420cbbbffff", track: bartolomeWalk },
  CATHEDRAL,
  { id: "river", name: "the river", destination: "8919420c903ffff", track: riverWalk },
  { id: "winter-garden", name: "the Winter Garden", destination: "8919420c977ffff", track: winterGardenWalk },
];

/** The walk "Simulate walk" follows until Debug picks a demo route (#492): the Cathedral route, from the Diamond. */
export const DEFAULT_WALK: DemoRoute = CATHEDRAL;
