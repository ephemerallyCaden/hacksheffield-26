import { cellToBoundary, latLngToCell } from "h3-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import demoLayers from "../../../fixtures/map-layers/demo.v1.json";
import { MapLayers } from "../../../contracts/map-layers";
import type { ApiClient } from "../api/client";
import type { KeyValueStore } from "../identity";
import { DEMO_BOUNDS } from "./board";
import { hintOverlay, loadHints } from "./hints";

const BASE = "http://127.0.0.1:3000";
const LAYERS = MapLayers.parse(demoLayers);
const [HINT] = LAYERS.hints;
const [DEAD_ZONE] = LAYERS.deadZones;

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
}

function clientWith(store: KeyValueStore, fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = { baseUrl: BASE, fetch: fetch as unknown as typeof globalThis.fetch, store };
  return { client, fetch };
}

const offline: FetchFn = async () => {
  throw new TypeError("Network request failed");
};

const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let spies: ReturnType<typeof vi.spyOn>[] = [];

function logLines(): string[] {
  return spies.flatMap((spy) => spy.mock.calls.map((args: unknown[]) => args.map(String).join(" ")));
}

beforeEach(() => {
  spies = LOG_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("hintOverlay", () => {
  test("Turning a MapLayers response into GeoJSON polygons: one closed hex per hint and per dead-zone cell, the dead zones hatched, and no property but the kind", () => {
    const overlay = hintOverlay(LAYERS);

    const polygons = overlay.features.filter((feature) => feature.geometry.type === "Polygon");
    expect(polygons).toEqual([
      {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [cellToBoundary(HINT, true)] },
        properties: { kind: "hint" },
      },
      {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [cellToBoundary(DEAD_ZONE, true)] },
        properties: { kind: "deadZone" },
      },
    ]);

    const hatching = overlay.features.filter((feature) => feature.properties.kind === "hatch");
    expect(hatching).toHaveLength(1);
    const [hatch] = hatching;
    expect(hatch.properties).toEqual({ kind: "hatch" });
    if (hatch.geometry.type !== "MultiLineString") throw new Error(`hatch is a ${hatch.geometry.type}`);
    const strokes = hatch.geometry.coordinates;
    expect(strokes.length).toBeGreaterThanOrEqual(3);
    for (const stroke of strokes) {
      expect(stroke).toHaveLength(2);
      const [[lng1, lat1], [lng2, lat2]] = stroke;
      expect(latLngToCell((lat1 + lat2) / 2, (lng1 + lng2) / 2, 9)).toBe(DEAD_ZONE);
    }
  });
});

describe("loadHints", () => {
  test("With no signal, the last hints fetched still show: loadHints returns the fresh MapLayers for the bbox, then the cached ones when the fetch fails, with one log line", async () => {
    const store = memoryStore();

    const online = clientWith(store, async () => Response.json(demoLayers));
    await expect(loadHints(online.client, DEMO_BOUNDS)).resolves.toEqual(LAYERS);
    expect(online.fetch).toHaveBeenCalledOnce();
    expect(String(online.fetch.mock.calls[0][0])).toBe(`${BASE}/api/map?bbox=${DEMO_BOUNDS.join(",")}`);
    expect(logLines()).toEqual([]);

    const noSignal = clientWith(store, offline);
    await expect(loadHints(noSignal.client, DEMO_BOUNDS)).resolves.toEqual(LAYERS);
    const lines = logLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/cached hints/);
  });

  test("With no signal and nothing cached, loadHints returns no hints and no dead zones", async () => {
    const { client } = clientWith(memoryStore(), async () => new Response("Service Unavailable", { status: 503 }));

    await expect(loadHints(client, DEMO_BOUNDS)).resolves.toEqual({ hints: [], deadZones: [] });
  });

  test("A GET /api/map that never answers times out after 5 s and falls back to the cached hints", async () => {
    const store = memoryStore();
    await loadHints(clientWith(store, async () => Response.json(demoLayers)).client, DEMO_BOUNDS);

    vi.useFakeTimers();
    const hung = clientWith(store, () => new Promise<Response>(() => {}));
    let settled: MapLayers | undefined;
    void loadHints(hung.client, DEMO_BOUNDS).then((layers) => {
      settled = layers;
    });

    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toEqual(LAYERS);
  });
});
