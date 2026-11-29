import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import demoLayers from "../../../fixtures/map-layers/demo.v1.json";
import { MapLayers } from "../../../contracts/map-layers";
import type { ApiClient } from "../api/client";
import type { KeyValueStore } from "../identity";
import { cellToLatLng } from "h3-js";
import boardJson from "../../assets/map/demo-board.json";
import { boardBounds, DEMO_BOUNDS, type Board, type Bounds } from "./board";
import { loadHints } from "./hints";

const BASE = "http://127.0.0.1:3000";
const LAYERS = MapLayers.parse(demoLayers);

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

  const WIDE: Bounds = [-1.55, 53.36, -1.4, 53.4]; // about 10 km east to west
  const ANSWERS = [
    { hints: ["891a1110003ffff"], deadZones: [] },
    { hints: [], deadZones: ["891a1110007ffff"] },
  ];
  const bboxOf = (call: unknown[]): Bounds => String(call[0]).split("bbox=")[1].split(",").map(Number) as Bounds;

  test("The bbox the map requests for the shipped board contains every board hex centre", () => {
    const board = boardJson as unknown as Board;
    const [w, s, e, n] = boardBounds(board);
    for (const hex of board.hexes) {
      const [lat, lng] = cellToLatLng(hex.h3);
      expect(lng).toBeGreaterThanOrEqual(w);
      expect(lng).toBeLessThanOrEqual(e);
      expect(lat).toBeGreaterThanOrEqual(s);
      expect(lat).toBeLessThanOrEqual(n);
    }
  });

  test("A board wider than 5 km is requested in several bboxes of at most 5 km that cover it, and the answers are merged", async () => {
    let call = 0;
    const { client, fetch } = clientWith(memoryStore(), async () => Response.json(ANSWERS[Math.min(call++, 1)]));
    const merged = await loadHints(client, WIDE);

    expect(fetch.mock.calls.length).toBeGreaterThan(1);
    const boxes = fetch.mock.calls.map(bboxOf);
    const kmEast = (b: Bounds) => (b[2] - b[0]) * 111.32 * Math.cos((53.38 * Math.PI) / 180);
    for (const b of boxes) expect(kmEast(b)).toBeLessThanOrEqual(5);
    expect(Math.min(...boxes.map((b) => b[0]))).toBeLessThanOrEqual(WIDE[0]);
    expect(Math.max(...boxes.map((b) => b[2]))).toBeGreaterThanOrEqual(WIDE[2]);
    expect(merged.hints).toContain("891a1110003ffff");
    expect(merged.deadZones).toContain("891a1110007ffff");
  });

  test("The hints cached for no signal cover the merged set from every request", async () => {
    const store = memoryStore();
    let call = 0;
    await loadHints(clientWith(store, async () => Response.json(ANSWERS[Math.min(call++, 1)])).client, WIDE);
    const cached = await loadHints(clientWith(store, offline).client, WIDE);
    expect(cached.hints).toContain("891a1110003ffff");
    expect(cached.deadZones).toContain("891a1110007ffff");
  });
});
