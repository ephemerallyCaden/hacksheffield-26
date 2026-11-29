// Seeded clusters of res-7 areas round UK cities and a few abroad (#451), so the demo players' maps read as national.
// Deterministic: the same key always gets the same clusters. Res-7 only, as everyone else sees an area (P1).

/** The cities a demo player's clusters gather round: [name, lat, lng]. */
export const UK_CITIES = [];
export const ABROAD = [];

/** `count` clusters for the player named by `key`: each a city and the res-7 cells round it. */
export function demoClusters(key, count) {
  void key;
  void count;
  throw new Error("not implemented");
}
