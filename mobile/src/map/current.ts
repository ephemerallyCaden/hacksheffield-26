import Storage from "expo-sqlite/kv-store";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { phoneLocation } from "./location";
import { createMapSession } from "./session";

/**
 * The player's walk and reveal state, shared by the map and AR mode. Module scope, not component state: the shell
 * unmounts the map when it opens AR, and the walk must survive that.
 */
export const mapSession = createMapSession({
  store: Storage,
  clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
  track: demoWalk,
  location: phoneLocation,
});
void mapSession.load();
