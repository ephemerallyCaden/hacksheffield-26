import { cellToBoundary, cellToLatLng } from "h3-js";
import type { PublicArea } from "../../../contracts/public-profile";
import coastJson from "../../assets/map/coast.json";
import type { ScreenBox } from "../map/labels";

/** A point on the area map's canvas, in dp from its top-left corner. */
export type CanvasPoint = { x: number; y: number };

/** A res-7 area on the canvas: its hex outline, its centre (for its labels), its name when it has one, and its finds. */
export type MapArea = { h3: string; name?: string; finds: number; outline: CanvasPoint[]; centre: CanvasPoint };

/** A player's explored areas on a canvas, over the coast of the UK, Ireland and Western Europe. */
export type AreaMap = { areas: MapArea[]; coast: CanvasPoint[][] };

/** Where the map looks and how close (dp per km), on an equirectangular projection true at 54° N (#451). */
export type Camera = { lat: number; lng: number; scale: number };

type Size = { width: number; height: number };
type Bounds = { south: number; west: number; north: number; east: number };

const KM_PER_DEGREE = 111.2;
/** True to scale east-west at 54° N, the middle of the UK and Ireland. */
const COS = Math.cos((54 * Math.PI) / 180);
/** The UK and Ireland, which the map opens on, and Western Europe, which it can be dragged over. */
const UK: Bounds = { south: 49.8, west: -10.7, north: 60.9, east: 1.9 };
const WESTERN_EUROPE: Bounds = { south: 36, west: -14, north: 66, east: 25 };
/** The map zooms from about this many km across (a city's streets) out to this many (Western Europe). */
const CLOSEST_KM = 25;
const WIDEST_KM = 3000;
/** Room round the UK when the map opens, and round a far area when the map can go to it (dp, degrees). */
const MARGIN = 12;
const AREA_PAD = 1;
/** However far out the map is, an area's hex is drawn at least this wide, so it never vanishes. */
const MIN_HEX = 9;
/** An area's name label: a box this wide, centred over or under its hex, wrapping to two lines. */
export const NAME_WIDTH = 136;
export const NAME_HEIGHT = 40;
/** A hex is named once it's this wide (dp). */
const NAMED_FROM = 14;
/** Room between a label and the canvas edge. */
const EDGE = 4;

/** The coast's rings, [lng, lat], from Natural Earth (public domain; see ATTRIBUTION.md). */
const COAST: [number, number][][] = coastJson.rings.map(({ ring }) => ring as [number, number][]);

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const overlaps = (a: ScreenBox, b: ScreenBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/** How wide a hex's outline is on the canvas (dp). */
export const widthOf = (outline: CanvasPoint[]) => Math.max(...outline.map(({ x }) => x)) - Math.min(...outline.map(({ x }) => x));
/** Whether a point is on a `width` by `height` canvas. */
export const onCanvas = ({ x, y }: CanvasPoint, width: number, height: number) => x >= 0 && x <= width && y >= 0 && y <= height;

/** Where `lat`, `lng` lands on a `size` canvas through `camera`. */
export function project(lat: number, lng: number, camera: Camera, size: Size): CanvasPoint {
  const east = (lng - camera.lng) * COS * KM_PER_DEGREE;
  const north = (lat - camera.lat) * KM_PER_DEGREE;
  return { x: size.width / 2 + east * camera.scale, y: size.height / 2 - north * camera.scale };
}

/** The camera that frames the UK and Ireland on a `size` canvas. */
export function ukCamera(size: Size): Camera {
  const across = (UK.east - UK.west) * COS * KM_PER_DEGREE;
  const tall = (UK.north - UK.south) * KM_PER_DEGREE;
  const scale = Math.min((size.width - 2 * MARGIN) / across, (size.height - 2 * MARGIN) / tall);
  return { lat: (UK.south + UK.north) / 2, lng: (UK.west + UK.east) / 2, scale };
}

/** `camera` held between a city's streets and Western Europe, over Western Europe and the player's own `areas`. */
export function clampCamera(camera: Camera, size: Size, areas: readonly PublicArea[]): Camera {
  const centres = areas.map(({ h3 }) => cellToLatLng(h3));
  const bounds = {
    south: Math.min(WESTERN_EUROPE.south, ...centres.map(([lat]) => lat - AREA_PAD)),
    north: Math.max(WESTERN_EUROPE.north, ...centres.map(([lat]) => lat + AREA_PAD)),
    west: Math.min(WESTERN_EUROPE.west, ...centres.map(([, lng]) => lng - AREA_PAD)),
    east: Math.max(WESTERN_EUROPE.east, ...centres.map(([, lng]) => lng + AREA_PAD)),
  };
  return {
    lat: clamp(camera.lat, bounds.south, bounds.north),
    lng: clamp(camera.lng, bounds.west, bounds.east),
    scale: clamp(camera.scale, size.width / WIDEST_KM, size.width / CLOSEST_KM),
  };
}

/** `camera` after a drag of `dx`, `dy` dp: the map moves with the finger. */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return {
    ...camera,
    lng: camera.lng - dx / (camera.scale * COS * KM_PER_DEGREE),
    lat: camera.lat + dy / (camera.scale * KM_PER_DEGREE),
  };
}

/** `camera` zoomed by `factor` about `focus` (dp from the canvas's centre, a pinch's midpoint), which stays put. */
export function zoomAbout(camera: Camera, factor: number, focus: CanvasPoint): Camera {
  const scale = camera.scale * factor;
  const east = focus.x / (camera.scale * COS * KM_PER_DEGREE) - focus.x / (scale * COS * KM_PER_DEGREE);
  const north = focus.y / (camera.scale * KM_PER_DEGREE) - focus.y / (scale * KM_PER_DEGREE);
  return { lat: camera.lat - north, lng: camera.lng + east, scale };
}

/** `outline` grown about `centre` until it's at least `MIN_HEX` dp wide. */
function atLeastVisible(outline: CanvasPoint[], centre: CanvasPoint): CanvasPoint[] {
  const xs = outline.map(({ x }) => x);
  const wide = Math.max(...xs) - Math.min(...xs);
  if (wide >= MIN_HEX) return outline;
  const grow = MIN_HEX / Math.max(wide, 1e-6);
  return outline.map(({ x, y }) => ({ x: centre.x + (x - centre.x) * grow, y: centre.y + (y - centre.y) * grow }));
}

/**
 * The canvas points of `areas` and the coast through `camera`, north up. Only the res-7 areas the profile gives are
 * drawn (P1), each at least `MIN_HEX` dp wide however far out the map is.
 */
export function areaMap(areas: readonly PublicArea[], size: Size, camera: Camera): AreaMap {
  const at = ([lat, lng]: [number, number]) => project(lat, lng, camera, size);
  return {
    areas: areas.map((area) => {
      const centre = at(cellToLatLng(area.h3));
      return {
        h3: area.h3,
        name: area.name,
        finds: area.finds,
        outline: atLeastVisible(cellToBoundary(area.h3).map(at), centre),
        centre,
      };
    }),
    coast: COAST.map((ring) => ring.map(([lng, lat]) => at([lat, lng]))),
  };
}

/**
 * Each named area's label box, over its hex or, where that would cover another label, under it; kept on the canvas. A
 * name with no room either way, or on a hex too small to read, goes unlabelled (the map's accessibility label names it).
 */
export function nameBoxes(areas: readonly MapArea[], width: number, height: number): { area: MapArea; box: ScreenBox }[] {
  const placed: { area: MapArea; box: ScreenBox }[] = [];
  for (const area of areas) {
    if (!area.name || widthOf(area.outline) < NAMED_FROM || !onCanvas(area.centre, width, height)) continue;
    const ys = area.outline.map((point) => point.y);
    const left = Math.min(Math.max(EDGE, area.centre.x - NAME_WIDTH / 2), width - NAME_WIDTH - EDGE);
    const over = Math.max(EDGE, Math.min(...ys) - NAME_HEIGHT);
    const under = Math.min(height - NAME_HEIGHT - EDGE, Math.max(...ys));
    const boxAt = (top: number): ScreenBox => ({ left, top, right: left + NAME_WIDTH, bottom: top + NAME_HEIGHT });
    const box = [boxAt(over), boxAt(under)].find((candidate) => !placed.some((other) => overlaps(candidate, other.box)));
    if (box) placed.push({ area, box });
  }
  return placed;
}
