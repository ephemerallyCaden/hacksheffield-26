import type { City } from "../../../contracts/city";
import type { PublicArea } from "../../../contracts/public-profile";
import { SHEFFIELD } from "../map/city";

/** Sheffield's centre: the middle of a player's area map. */
export const CITY_CENTRE = { lat: 53.3811, lng: -1.4701 } as const;

/** A point on the area map's canvas, in dp from its top-left corner. */
export type CanvasPoint = { x: number; y: number };

/** A res-7 area on the canvas: its hex outline, its centre (for its labels), its name when it has one, and its finds. */
export type MapArea = { h3: string; name?: string; finds: number; outline: CanvasPoint[]; centre: CanvasPoint };

/** A player's explored areas on a canvas, over the city's outline (its rings, outer and holes). */
export type AreaMap = { areas: MapArea[]; city: CanvasPoint[][] };

/** The canvas points of `areas` and of `city`'s outline, north up, with the city centre in the middle of the canvas. */
export function areaMap(areas: readonly PublicArea[], size: { width: number; height: number }, city: City = SHEFFIELD): AreaMap {
  void areas;
  void size;
  void city;
  throw new Error("not implemented");
}
