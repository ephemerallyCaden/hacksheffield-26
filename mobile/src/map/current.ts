import Storage from "expo-sqlite/kv-store";
import exploredSeed from "../../assets/map/explored-seed.json";
import { DEFAULT_WALK, DEMO_ROUTES } from "./demo-routes";
import { phoneLocation } from "./location";
import { createMapSession } from "./session";

/**
 * The player's walk and reveal state, shared by the map and AR mode. Module scope, not component state: the shell
 * unmounts the map when it opens AR, and the walk must survive that. A fresh install starts with the explored seed
 * (`npm run map:seed`, #396) revealed. Walk goes from the Diamond to the Cathedral (#492), and Debug can switch it
 * to a demo route (#435).
 */
export const mapSession = createMapSession({
  store: Storage,
  clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
  track: DEFAULT_WALK.track,
  destination: DEFAULT_WALK.destination,
  location: phoneLocation,
  seed: exploredSeed,
  routes: DEMO_ROUTES,
});
void mapSession.load();
