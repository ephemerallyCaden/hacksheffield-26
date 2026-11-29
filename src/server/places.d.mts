import "server-only";

/** A named place: a city or neighbourhood, its centre, and its UK region (or "Abroad"). */
export type Place = readonly [name: string, lat: number, lng: number, region: string];

/** UK cities, in the regions a demo player's clusters spread across. */
export const UK_CITIES: readonly Place[];
/** #451's cities abroad. */
export const ABROAD: readonly Place[];
/** London's neighbourhoods, each in a res-7 area of its own. */
export const LONDON: readonly Place[];
/** Other cities' neighbourhoods, each in a res-7 area apart from its city's centre. */
export const NEIGHBOURHOODS: readonly Place[];
/** Mainland European cities beyond #451's. */
export const EUROPE: readonly Place[];
/** Every named place. */
export const PLACES: readonly Place[];

/** The name of the place whose centre is in the res-7 area `h3`, if one's is. */
export function placeOfArea(h3: string): string | undefined;
