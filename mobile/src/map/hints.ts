import type { FeatureCollection, MultiLineString, Polygon } from "geojson";
import type { MapLayers } from "../../../contracts/map-layers";
import type { ApiClient } from "../api/client";
import type { Bounds } from "./board";

/** A hint hex, a dead-zone hex, or the hatch strokes drawn across a dead-zone hex. */
export type HintKind = "hint" | "deadZone" | "hatch";

export type HintOverlay = FeatureCollection<Polygon | MultiLineString, { kind: HintKind }>;

export function hintOverlay(_layers: MapLayers): HintOverlay {
  throw new Error("not implemented");
}

export async function loadHints(_client: ApiClient, _bounds: Bounds): Promise<MapLayers> {
  throw new Error("not implemented");
}
