// Seeded clusters of res-7 areas round UK cities and a few abroad (#451), so the demo players' maps read as national.
// Deterministic: the same key always gets the same clusters. Res-7 only, as everyone else sees an area (P1).
import { gridDisk, latLngToCell } from "h3-js";
import { hashString, seededRandom } from "../creatures/seed.mjs";

const AREA_RESOLUTION = 7;
/** A cluster holds this many areas or one more, up to `SIZE.most`. */
const SIZE = { least: 3, most: 6 };
/** About one cluster in this many goes abroad. */
const ABROAD_ONE_IN = 5;

/** The cities a demo player's clusters gather round: [name, lat, lng]. */
export const UK_CITIES = [
  ["London", 51.5072, -0.1276],
  ["Manchester", 53.4808, -2.2426],
  ["Leeds", 53.8008, -1.5491],
  ["Edinburgh", 55.9533, -3.1883],
  ["Glasgow", 55.8642, -4.2518],
  ["Bristol", 51.4545, -2.5879],
  ["Cardiff", 51.4816, -3.1791],
  ["Belfast", 54.5973, -5.9301],
  ["Newcastle", 54.9783, -1.6178],
  ["York", 53.96, -1.0873],
  ["Liverpool", 53.4084, -2.9916],
  ["Birmingham", 52.4862, -1.8904],
  ["Nottingham", 52.9548, -1.1581],
  ["Brighton", 50.8225, -0.1372],
  ["Inverness", 57.4778, -4.2247],
];
export const ABROAD = [
  ["Dublin", 53.3498, -6.2603],
  ["Paris", 48.8566, 2.3522],
  ["Amsterdam", 52.3676, 4.9041],
  ["Berlin", 52.52, 13.405],
  ["New York", 40.7128, -74.006],
];

/** A joined-up cluster of `size` res-7 cells grown out from `city`'s centre cell. */
function grow([, lat, lng], size, random) {
  const cells = [latLngToCell(lat, lng, AREA_RESOLUTION)];
  while (cells.length < size) {
    const frontier = [...new Set(cells.flatMap((cell) => gridDisk(cell, 1)))].filter((cell) => !cells.includes(cell)).sort();
    cells.push(frontier[Math.floor(random() * frontier.length)]);
  }
  return cells;
}

/** `count` clusters for the player named by `key`: each a different city and the res-7 cells round it. */
export function demoClusters(key, count) {
  const random = seededRandom(hashString(`clusters:${key}`));
  const clusters = [];
  const taken = new Set();
  while (clusters.length < count) {
    const pool = random() * ABROAD_ONE_IN < 1 ? ABROAD : UK_CITIES;
    const open = pool.filter(([name]) => !taken.has(name));
    if (open.length === 0) continue;
    const city = open[Math.floor(random() * open.length)];
    taken.add(city[0]);
    const size = SIZE.least + Math.floor(random() * (SIZE.most - SIZE.least + 1));
    clusters.push({ city: city[0], cells: grow(city, size, random) });
  }
  return clusters;
}
