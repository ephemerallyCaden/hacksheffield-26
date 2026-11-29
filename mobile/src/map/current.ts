import Storage from "expo-sqlite/kv-store";
import { latLngToCell } from "h3-js";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { HEX_RESOLUTION } from "./reveal";
import { createMapSession } from "./session";

/**
 * The player's walk and reveal state, shared by the map and AR mode. Module scope, not component state: the shell
 * unmounts the map when it opens AR, and the walk must survive that.
 */
export const mapSession = createMapSession({
  store: Storage,
  clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
  track: demoWalk,
});
void mapSession.load();

/** The res-9 cell the player stands in: the hex a find is made in (P1: the cell leaves the phone, the position doesn't). */
export function currentHex(): string {
  const { lat, lng } = mapSession.state().player;
  return latLngToCell(lat, lng, HEX_RESOLUTION);
}
