import { cellsToMultiPolygon, cellToBoundary, cellToLatLng, uncompactCells, type CoordPair } from "h3-js";
import type { City } from "../../../contracts/city";
import type { PublicArea } from "../../../contracts/public-profile";
import { SHEFFIELD } from "../map/city";
import { HEX_RESOLUTION } from "../map/reveal";

/** Sheffield's centre: the middle of a player's area map. */
export const CITY_CENTRE = { lat: 53.3811, lng: -1.4701 } as const;

/** A point on the area map's canvas, in dp from its top-left corner. */
export type CanvasPoint = { x: number; y: number };

/** A res-7 area on the canvas: its hex outline, its centre (for its labels), its name when it has one, and its finds. */
export type MapArea = { h3: string; name?: string; finds: number; outline: CanvasPoint[]; centre: CanvasPoint };

/** A player's explored areas on a canvas, over the city's outline (its rings, outer and holes). */
export type AreaMap = { areas: MapArea[]; city: CanvasPoint[][] };

const KM_PER_DEGREE = 111.2;
const COS_CENTRE = Math.cos((CITY_CENTRE.lat * Math.PI) / 180);
/** However few areas a player has, the map reaches at least this far from the centre, so one area isn't a giant hex. */
const MIN_REACH_KM = 4;
/** Room between the outermost area and the canvas edge, in dp. */
const MARGIN = 12;

type Offset = { east: number; north: number };

/** How far a point is east and north of the city centre, in km, on a flat map that's true this close to it. */
function offset([lat, lng]: CoordPair): Offset {
  return { east: (lng - CITY_CENTRE.lng) * COS_CENTRE * KM_PER_DEGREE, north: (lat - CITY_CENTRE.lat) * KM_PER_DEGREE };
}

/** Each city's outline, traced round its res-9 cells on its first use. */
const outlines = new WeakMap<City, Offset[][]>();

function cityOutline(city: City): Offset[][] {
  let rings = outlines.get(city);
  if (!rings) {
    rings = cellsToMultiPolygon(uncompactCells(city.cells, HEX_RESOLUTION))
      .flat()
      .map((ring) => ring.map(offset));
    outlines.set(city, rings);
  }
  return rings;
}

/**
 * The canvas points of `areas` and of `city`'s outline, north up, with the city centre in the middle of the canvas and
 * the scale set so every area fits. Only the res-7 areas the profile gives are drawn (P1).
 */
export function areaMap(areas: readonly PublicArea[], size: { width: number; height: number }, city: City = SHEFFIELD): AreaMap {
  const shapes = areas.map((area) => ({ area, outline: cellToBoundary(area.h3).map(offset), centre: offset(cellToLatLng(area.h3)) }));
  const corners = shapes.flatMap((shape) => shape.outline);
  const reachEast = Math.max(MIN_REACH_KM, ...corners.map((corner) => Math.abs(corner.east)));
  const reachNorth = Math.max(MIN_REACH_KM, ...corners.map((corner) => Math.abs(corner.north)));
  const scale = Math.max(0, Math.min((size.width / 2 - MARGIN) / reachEast, (size.height / 2 - MARGIN) / reachNorth));
  const toCanvas = ({ east, north }: Offset): CanvasPoint => ({ x: size.width / 2 + east * scale, y: size.height / 2 - north * scale });

  return {
    areas: shapes.map(({ area, outline, centre }) => ({
      h3: area.h3,
      name: area.name,
      finds: area.finds,
      outline: outline.map(toCanvas),
      centre: toCanvas(centre),
    })),
    city: cityOutline(city).map((ring) => ring.map(toCanvas)),
  };
}

/** Where the map looks and how close (dp per km), on an equirectangular projection true at 54° N (#451). */
export type Camera = { lat: number; lng: number; scale: number };

/** Where `lat`, `lng` lands on a `size` canvas through `camera`. */
export function project(lat: number, lng: number, camera: Camera, size: { width: number; height: number }): CanvasPoint {
  void lat;
  void lng;
  void camera;
  void size;
  throw new Error("not implemented");
}

/** The camera that frames the UK and Ireland on a `size` canvas. */
export function ukCamera(size: { width: number; height: number }): Camera {
  void size;
  throw new Error("not implemented");
}

/** `camera` held between a city's streets and Western Europe, over Western Europe and the player's own `areas`. */
export function clampCamera(camera: Camera, size: { width: number; height: number }, areas: readonly PublicArea[]): Camera {
  void camera;
  void size;
  void areas;
  throw new Error("not implemented");
}

/** `camera` after a drag of `dx`, `dy` dp: the map moves with the finger. */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  void camera;
  void dx;
  void dy;
  throw new Error("not implemented");
}

