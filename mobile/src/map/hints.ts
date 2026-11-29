import { MapLayers } from "../../../contracts/map-layers";
import type { ApiClient } from "../api/client";
import type { KeyValueStore } from "../identity";
import type { Bounds } from "./board";

export const NO_HINTS: MapLayers = { hints: [], deadZones: [] };

/** The store key the last good `MapLayers` lives under. */
const HINTS_KEY = "map.hints";
const HINTS_TIMEOUT_MS = 5_000;

/** `GET /api/map` refuses a box over 5 km across; ask in pieces of at most this. */
const MAX_PIECE_KM = 4.8;
const KM_PER_DEGREE = 111.32;

/** `bounds` cut into a grid of boxes each at most MAX_PIECE_KM across, together covering it. */
function pieces([west, south, east, north]: Bounds): Bounds[] {
  const km = Math.cos((((south + north) / 2) * Math.PI) / 180) * KM_PER_DEGREE;
  const columns = Math.max(1, Math.ceil(((east - west) * km) / MAX_PIECE_KM));
  const rows = Math.max(1, Math.ceil(((north - south) * KM_PER_DEGREE) / MAX_PIECE_KM));
  const out: Bounds[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      out.push([
        column === 0 ? west : west + ((east - west) * column) / columns,
        row === 0 ? south : south + ((north - south) * row) / rows,
        column === columns - 1 ? east : west + ((east - west) * (column + 1)) / columns,
        row === rows - 1 ? north : south + ((north - south) * (row + 1)) / rows,
      ]);
    }
  }
  return out;
}

async function fetchAll(client: ApiClient, bounds: Bounds): Promise<MapLayers> {
  const answers = await Promise.all(pieces(bounds).map((piece) => fetchHints(client, piece)));
  return {
    hints: [...new Set(answers.flatMap((answer) => answer.hints))],
    deadZones: [...new Set(answers.flatMap((answer) => answer.deadZones))],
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
    layers = await fetchAll(client, bounds);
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
