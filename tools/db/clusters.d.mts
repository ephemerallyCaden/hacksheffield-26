/** A city a demo cluster gathers round: [name, lat, lng, region]. */
export type City = readonly [name: string, lat: number, lng: number, region: string];
export const UK_CITIES: readonly City[];
export const ABROAD: readonly City[];
/** A demo cluster: its city and the res-7 cells round it. */
export type Cluster = { city: string; cells: string[] };
export function demoClusters(key: string, count: number, options?: { most?: number }): Cluster[];
/** A top player's 10 to 14 clusters across the UK, London's neighbourhoods and mainland Europe (#494). */
export function travelledClusters(key: string): Cluster[];
