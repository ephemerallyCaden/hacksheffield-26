export { ABROAD, UK_CITIES } from "../../src/server/places.mjs";
/** A demo cluster: its place (a city or neighbourhood) and the res-7 cells round it, its centre's first. */
export type Cluster = { city: string; cells: string[] };
export function demoClusters(key: string, count: number, options?: { most?: number }): Cluster[];
/** A top player's clusters across the UK, London's neighbourhoods and mainland Europe (#494). */
export function travelledClusters(key: string, options?: { most?: number }): Cluster[];
