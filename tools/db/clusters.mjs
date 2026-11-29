// Seeded clusters of res-7 areas round UK cities and a few abroad (#451), so the demo players' maps read as national,
// and further for the leaderboard's top players: London's neighbourhoods and mainland Europe (#494). The places are in
// src/server/places.mjs, which names each cluster's centre area on a public profile.
// Deterministic: the same key always gets the same clusters. Res-7 only, as everyone else sees an area (P1).
import { gridDisk, latLngToCell } from "h3-js";
import { ABROAD, LONDON, NEIGHBOURHOODS, PLACES, placeOfArea, UK_CITIES } from "../../src/server/places.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";

export { ABROAD, UK_CITIES };

const AREA_RESOLUTION = 7;
/** A cluster holds this many areas or one more, up to `SIZE.most`. */
const SIZE = { least: 3, most: 6 };
/** About one cluster in this many goes abroad. */
const ABROAD_ONE_IN = 5;

/** The UK's regions, so a player's clusters spread across the country rather than bunching. */
const REGIONS = ["Scotland", "North", "Midlands", "South", "Wales", "Ireland"];
/** A player with this many clusters or more always has one abroad. */
const ABROAD_FROM = 4;

/** How many clusters a top player has (#494), how many of them are London neighbourhoods, and a neighbourhood's size. */
const TRAVELLED = { least: 10, most: 14 };
const LONDON_VISITS = 3;
const NEIGHBOURHOOD_SIZE = { least: 2, most: 3 };
/** The cities abroad a top player picks one of each from, the last only from `ONE_MORE_ABROAD_FROM` clusters. */
const TRAVELLED_ABROAD = [["Madrid", "Barcelona"], ["Berlin", "Munich"], ["Dublin", "Paris", "Amsterdam"]];
const ONE_MORE_ABROAD_FROM = 12;

/** `list` in an order drawn from `random`. */
export function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A whole number from `least` to `most`. */
const between = ({ least, most }, random) => least + Math.floor(random() * (most - least + 1));

/**
 * A joined-up cluster of `size` res-7 cells grown out from `place`'s centre cell, clear of the player's other clusters
 * (`covered`, which it adds to) and of every other place's centre, so the only area it names is its own centre.
 */
function grow([, lat, lng], size, random, covered) {
  const cells = [latLngToCell(lat, lng, AREA_RESOLUTION)];
  covered.add(cells[0]);
  while (cells.length < size) {
    const frontier = [...new Set(cells.flatMap((cell) => gridDisk(cell, 1)))]
      .filter((cell) => !covered.has(cell) && placeOfArea(cell) === undefined)
      .sort();
    if (frontier.length === 0) break;
    const cell = frontier[Math.floor(random() * frontier.length)];
    cells.push(cell);
    covered.add(cell);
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
  const regions = shuffled(REGIONS, random);
  const least = Math.min(SIZE.least, most);
  const clusters = [];
  const visited = new Set();
  const covered = new Set();
  for (let i = 0; clusters.length < count && i < 100; i++) {
    const abroad = count >= ABROAD_FROM ? clusters.length === count - 1 : random() * ABROAD_ONE_IN < 1;
    const region = regions[clusters.length % regions.length];
    const pool = abroad ? ABROAD : UK_CITIES.filter((city) => city[3] === region);
    const open = pool.filter(([name]) => !visited.has(name));
    if (open.length === 0) continue;
    const city = open[Math.floor(random() * open.length)];
    visited.add(city[0]);
    const size = between({ least, most }, random);
    clusters.push({ city: city[0], cells: grow(city, size, random, covered) });
  }
  return clusters;
}

/**
 * The 10 to 14 clusters of a top player named by `key` (#494): three London neighbourhoods, each a cluster of its own;
 * Spain, Germany and, from `ONE_MORE_ABROAD_FROM` clusters, one more city abroad; and the rest round the UK's other
 * cities and neighbourhoods, one region after another (in an order of their own), so they cover every region or all
 * but one. A city's cluster holds 3 to 6 areas, or up to `most`; a neighbourhood's, 2 or 3.
 */
export function travelledClusters(key, { most = SIZE.most } = {}) {
  const random = seededRandom(hashString(`travels:${key}`));
  const pick = (list) => list[Math.floor(random() * list.length)];
  const count = between(TRAVELLED, random);
  const abroad = TRAVELLED_ABROAD.slice(0, count >= ONE_MORE_ABROAD_FROM ? 3 : 2).map((names) => {
    const name = pick(names);
    return PLACES.find(([place]) => place === name);
  });
  const london = shuffled(LONDON, random).slice(0, LONDON_VISITS);
  const regions = shuffled(REGIONS, random);
  const elsewhere = [...UK_CITIES.filter(([name]) => name !== "London"), ...NEIGHBOURHOODS];
  const uk = [];
  while (uk.length < count - london.length - abroad.length) {
    uk.push(pick(elsewhere.filter((place) => place[3] === regions[uk.length % regions.length] && !uk.includes(place))));
  }
  const covered = new Set();
  return [...uk, ...london, ...abroad].map((place) => {
    const neighbourhood = LONDON.includes(place) || NEIGHBOURHOODS.includes(place);
    const size = between(neighbourhood ? NEIGHBOURHOOD_SIZE : { least: SIZE.least, most }, random);
    return { city: place[0], cells: grow(place, size, random, covered) };
  });
}
