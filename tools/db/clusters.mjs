// Seeded clusters of res-7 areas round UK cities and a few abroad (#451), so the demo players' maps read as national.
// Deterministic: the same key always gets the same clusters. Res-7 only, as everyone else sees an area (P1).
import { gridDisk, latLngToCell } from "h3-js";
import { hashString, seededRandom } from "../creatures/seed.mjs";

const AREA_RESOLUTION = 7;
/** A cluster holds this many areas or one more, up to `SIZE.most`. */
const SIZE = { least: 3, most: 6 };
/** About one cluster in this many goes abroad. */
const ABROAD_ONE_IN = 5;

/** The cities a demo player's clusters gather round: [name, lat, lng, region]. */
export const UK_CITIES = [
  ["Edinburgh", 55.9533, -3.1883, "Scotland"],
  ["Glasgow", 55.8642, -4.2518, "Scotland"],
  ["Aberdeen", 57.1497, -2.0943, "Scotland"],
  ["Inverness", 57.4778, -4.2247, "Scotland"],
  ["Newcastle", 54.9783, -1.6178, "North"],
  ["Leeds", 53.8008, -1.5491, "North"],
  ["York", 53.96, -1.0873, "North"],
  ["Manchester", 53.4808, -2.2426, "North"],
  ["Liverpool", 53.4084, -2.9916, "North"],
  ["Birmingham", 52.4862, -1.8904, "Midlands"],
  ["Nottingham", 52.9548, -1.1581, "Midlands"],
  ["Leicester", 52.6369, -1.1398, "Midlands"],
  ["London", 51.5072, -0.1276, "South"],
  ["Bristol", 51.4545, -2.5879, "South"],
  ["Brighton", 50.8225, -0.1372, "South"],
  ["Oxford", 51.752, -1.2577, "South"],
  ["Southampton", 50.9097, -1.4044, "South"],
  ["Cardiff", 51.4816, -3.1791, "Wales"],
  ["Swansea", 51.6214, -3.9436, "Wales"],
  ["Belfast", 54.5973, -5.9301, "Ireland"],
  ["Derry", 54.9966, -7.3086, "Ireland"],
];
export const ABROAD = [
  ["Dublin", 53.3498, -6.2603, "Abroad"],
  ["Paris", 48.8566, 2.3522, "Abroad"],
  ["Amsterdam", 52.3676, 4.9041, "Abroad"],
  ["Berlin", 52.52, 13.405, "Abroad"],
  ["New York", 40.7128, -74.006, "Abroad"],
];

/** The UK's regions, so a player's clusters spread across the country rather than bunching. */
const REGIONS = ["Scotland", "North", "Midlands", "South", "Wales", "Ireland"];
/** A player with this many clusters or more always has one abroad. */
const ABROAD_FROM = 4;

/** A joined-up cluster of `size` res-7 cells grown out from `city`'s centre cell. */
function grow([, lat, lng], size, random) {
  const cells = [latLngToCell(lat, lng, AREA_RESOLUTION)];
  while (cells.length < size) {
    const frontier = [...new Set(cells.flatMap((cell) => gridDisk(cell, 1)))].filter((cell) => !cells.includes(cell)).sort();
    cells.push(frontier[Math.floor(random() * frontier.length)]);
  }
  return cells;
}

/**
 * `count` clusters for the player named by `key`, each round a different city: one region of the UK after another (in
 * an order of their own), now and then abroad, and always once abroad from `ABROAD_FROM` clusters. Each holds 3 to 6
 * areas, or up to `most`.
 */
export function demoClusters(key, count, { most = SIZE.most } = {}) {
  const random = seededRandom(hashString(`clusters:${key}`));
  const regions = [...REGIONS];
  for (let i = regions.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [regions[i], regions[j]] = [regions[j], regions[i]];
  }
  const least = Math.min(SIZE.least, most);
  const clusters = [];
  const taken = new Set();
  for (let i = 0; clusters.length < count && i < 100; i++) {
    const abroad = count >= ABROAD_FROM ? clusters.length === count - 1 : random() * ABROAD_ONE_IN < 1;
    const region = regions[clusters.length % regions.length];
    const pool = abroad ? ABROAD : UK_CITIES.filter((city) => city[3] === region);
    const open = pool.filter(([name]) => !taken.has(name));
    if (open.length === 0) continue;
    const city = open[Math.floor(random() * open.length)];
    taken.add(city[0]);
    const size = least + Math.floor(random() * (most - least + 1));
    clusters.push({ city: city[0], cells: grow(city, size, random) });
  }
  return clusters;
}

/** The 10 to 14 clusters of a top player named by `key` (#494). */
export function travelledClusters(key) {
  throw new Error(`not implemented: travelledClusters(${key})`);
}
