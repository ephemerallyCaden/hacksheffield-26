import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Leaderboard } from "../../../contracts/leaderboard";
import { PublicProfile } from "../../../contracts/public-profile";
import leaderboardJson from "../../../fixtures/leaderboard/demo.v1.json";
import moJson from "../../../fixtures/public-profile/caf89017-d083-48b0-8031-405e1839499f.v1.json";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { fetchLeaderboard, fetchPlayer } from "./social";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const SECRET = "test-app-secret-9c41";
const BOARD = Leaderboard.parse(leaderboardJson);
const MO = PublicProfile.parse(moJson);

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function storeWithDevice(): KeyValueStore {
  const backing = new Map([["locals.deviceId", DEVICE_ID]]);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function clientWith(fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = { baseUrl: BASE, fetch: fetch as unknown as typeof globalThis.fetch, store: storeWithDevice() };
  return { client, fetch };
}

function answer(body: unknown, status = 200): FetchFn {
  return async () => Response.json(body, { status });
}

function sent(fetch: ReturnType<typeof clientWith>["fetch"]): Request {
  const [url, init] = fetch.mock.calls[0] as [RequestInfo | URL, RequestInit];
  return new Request(url, init);
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
  for (const method of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, method).mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the social API client (#371)", () => {
  it("fetchLeaderboard GETs /api/leaderboard?limit=50 with the device's identity headers and returns the ranked entries; no answer within 10 s is a timeout", async () => {
    const { client, fetch } = clientWith(answer(BOARD));
    expect(await fetchLeaderboard(client)).toEqual({ kind: "leaderboard", entries: BOARD.entries });
    const request = sent(fetch);
    expect(request.method).toBe("GET");
    expect(request.url).toBe(`${BASE}/api/leaderboard?limit=50`);
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);

    expect(await fetchLeaderboard(clientWith(answer({ error: "boom" }, 500)).client)).toEqual({ kind: "server", status: 500 });

    vi.useFakeTimers();
    const hanging = clientWith((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
      });
    });
    let settled: unknown;
    const pending = fetchLeaderboard(hanging.client).then((result) => (settled = result));
    await vi.advanceTimersByTimeAsync(9_000);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    await pending;
    expect(settled).toEqual({ kind: "timeout" });
  });

  it("fetchPlayer GETs /api/players/:playerId and returns the validated PublicProfile; 404 is missing, and an answer with more than the contract gives (a res-9 hex, a position) is invalid (P1)", async () => {
    const { client, fetch } = clientWith(answer(MO));
    expect(await fetchPlayer(client, MO.playerId)).toEqual({ kind: "player", profile: MO });
    const request = sent(fetch);
    expect(request.method).toBe("GET");
    expect(request.url).toBe(`${BASE}/api/players/${MO.playerId}`);
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);

    expect(await fetchPlayer(clientWith(answer({ error: "No such player" }, 404)).client, "nobody")).toEqual({ kind: "missing" });

    const res9 = { ...MO, areas: [{ h3: "8919420cb03ffff", finds: 1 }] };
    expect(await fetchPlayer(clientWith(answer(res9)).client, MO.playerId)).toEqual({ kind: "invalid" });
    const located = { ...MO, lat: 53.38, lng: -1.47 };
    expect(await fetchPlayer(clientWith(answer(located)).client, MO.playerId)).toEqual({ kind: "invalid" });
  });
});
