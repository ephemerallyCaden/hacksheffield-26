import type { Feature, FeatureCollection, MultiLineString, Polygon, Position } from "geojson";
import { cellToBoundary } from "h3-js";
import { MapLayers } from "../../../contracts/map-layers";
import type { ApiClient } from "../api/client";
import type { KeyValueStore } from "../identity";
import type { Bounds } from "./board";

/** A hint hex, a dead-zone hex, or the hatch strokes drawn across a dead-zone hex. */
export type HintKind = "hint" | "deadZone" | "hatch";

export type HintOverlay = FeatureCollection<Polygon | MultiLineString, { kind: HintKind }>;

export const NO_HINTS: MapLayers = { hints: [], deadZones: [] };

/** The store key the last good `MapLayers` lives under. */
const HINTS_KEY = "map.hints";
const HINTS_TIMEOUT_MS = 5_000;
const HATCH_STROKES = 5;

function feature<G extends Polygon | MultiLineString>(geometry: G, kind: HintKind): Feature<G, { kind: HintKind }> {
  return { type: "Feature", geometry, properties: { kind } };
}

/** Evenly spaced diagonal strokes across a closed convex ring, each clipped to it. */
function hatch(ring: Position[]): Position[][] {
  const along = ring.map(([lng, lat]) => lat - lng);
  const min = Math.min(...along);
  const max = Math.max(...along);
  const strokes: Position[][] = [];
  for (let k = 1; k <= HATCH_STROKES; k++) {
    const level = min + ((max - min) * k) / (HATCH_STROKES + 1);
    const ends: Position[] = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = along[i] - level;
      const b = along[i + 1] - level;
      if (a <= 0 === b <= 0) continue;
      const t = a / (a - b);
      const [lng1, lat1] = ring[i];
      const [lng2, lat2] = ring[i + 1];
      ends.push([lng1 + t * (lng2 - lng1), lat1 + t * (lat2 - lat1)]);
    }
    if (ends.length === 2) strokes.push(ends);
  }
  return strokes;
}

/** A closed hex polygon per hint and per dead-zone cell, plus hatch strokes over each dead zone. Only the kind is kept. */
export function hintOverlay({ hints, deadZones }: MapLayers): HintOverlay {
  return {
    type: "FeatureCollection",
    features: [
      ...hints.map((cell) => feature({ type: "Polygon", coordinates: [cellToBoundary(cell, true)] }, "hint")),
      ...deadZones.flatMap((cell) => {
        const ring = cellToBoundary(cell, true);
        return [
          feature({ type: "Polygon", coordinates: [ring] }, "deadZone"),
          feature({ type: "MultiLineString", coordinates: hatch(ring) }, "hatch"),
        ];
      }),
    ],
  };
}

async function fetchHints(client: ApiClient, bounds: Bounds): Promise<MapLayers> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`no answer within ${HINTS_TIMEOUT_MS / 1000} s`));
    }, HINTS_TIMEOUT_MS);
  });
  const request = (async () => {
    const res = await client.fetch(`${client.baseUrl}/api/map?bbox=${bounds.join(",")}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const parsed = MapLayers.safeParse(await res.json());
    if (!parsed.success) throw new Error("the answer failed MapLayers validation");
    return parsed.data;
  })();
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The last good `MapLayers` from `store`; a missing, unreadable or invalid cache is null. */
export async function cachedHints(store: KeyValueStore): Promise<MapLayers | null> {
  try {
    const raw = await store.getItem(HINTS_KEY);
    if (raw === null) return null;
    const parsed = MapLayers.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The hint and dead-zone hexes in `bounds`, from `GET /api/map?bbox=w,s,e,n`: the request carries the bbox and nothing
 * else (P1). A good answer is cached in `client.store`. When the fetch fails or takes over 5 s, returns the cached hints,
 * or none, with a log line saying which (C2).
 */
export async function loadHints(client: ApiClient, bounds: Bounds): Promise<MapLayers> {
  let layers: MapLayers;
  try {
    layers = await fetchHints(client, bounds);
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    const cached = await cachedHints(client.store);
    console.warn(`map: could not load the hints (${cause}); ${cached ? "using cached hints" : "none cached, drawing none"}`);
    return cached ?? NO_HINTS;
  }
  try {
    await client.store.setItem(HINTS_KEY, JSON.stringify(layers));
  } catch (error) {
    console.warn(`map: could not cache the hints: ${String(error)}`);
  }
  return layers;
}
