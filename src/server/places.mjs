// Named places across the UK and mainland Europe (#451, #494): the cities and neighbourhoods the demo players' clusters
// gather round (tools/db/clusters.mjs), and the names a public profile gives the res-7 areas at their centres. Only
// places' centres are here, never a player's position (AGENTS.md P1). Plain JavaScript so the seed can run it with
// Node alone; types in places.d.mts.
import "server-only";
import { latLngToCell } from "h3-js";

const AREA_RESOLUTION = 7;

/** UK cities, in the regions a demo player's clusters spread across: [name, lat, lng, region]. */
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
/** London's neighbourhoods, each in a res-7 area of its own. */
export const LONDON = [
  ["London Bridge", 51.5055, -0.0865, "South"],
  ["Bermondsey", 51.4979, -0.0637, "South"],
  ["Shoreditch", 51.5265, -0.078, "South"],
  ["Camden", 51.539, -0.1426, "South"],
  ["Brixton", 51.4613, -0.1156, "South"],
  ["Greenwich", 51.4826, -0.0077, "South"],
  ["Ilford", 51.559, 0.0741, "South"],
];
/**
 * Other cities' neighbourhoods, each in a res-7 area apart from its city's centre: Headingley (Leeds), Didsbury
 * (Manchester, whose Northern Quarter shares the city centre's area), Jesmond (Newcastle), Leith (Edinburgh), Clifton
 * (Bristol), Kemptown (Brighton) and Mumbles (Swansea).
 */
export const NEIGHBOURHOODS = [
  ["Headingley", 53.8193, -1.58, "North"],
  ["Didsbury", 53.4166, -2.231, "North"],
  ["Jesmond", 54.988, -1.606, "North"],
  ["Leith", 55.9756, -3.171, "Scotland"],
  ["Clifton", 51.456, -2.62, "South"],
  ["Kemptown", 50.8195, -0.1155, "South"],
  ["Mumbles", 51.571, -3.999, "Wales"],
];
/** Mainland European cities beyond #451's. */
export const EUROPE = [
  ["Madrid", 40.4168, -3.7038, "Abroad"],
  ["Barcelona", 41.3874, 2.1686, "Abroad"],
  ["Munich", 48.1351, 11.582, "Abroad"],
];
/** Every named place. */
export const PLACES = [...UK_CITIES, ...LONDON, ...NEIGHBOURHOODS, ...ABROAD, ...EUROPE];

const NAMES = new Map(PLACES.map(([name, lat, lng]) => [latLngToCell(lat, lng, AREA_RESOLUTION), name]));

/** The name of the place whose centre is in the res-7 area `h3`, if one's is. */
export function placeOfArea(h3) {
  throw new Error(`not implemented: placeOfArea(${h3}) of ${NAMES.size} places`);
}
