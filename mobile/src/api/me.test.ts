import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { fetchProfile } from "./me";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const SECRET = "test-app-secret-9c41";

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

const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let spies: ReturnType<typeof vi.spyOn>[] = [];

function logged(): string {
  return spies.flatMap((spy) => spy.mock.calls.map((args: unknown[]) => args.map(String).join(" "))).join("\n");
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
  spies = LOG_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("fetchProfile", () => {
  it("GETs <base>/api/me with the X-Device-Id and X-App-Secret headers and returns the validated PlayerProfile", async () => {
    const { client, fetch } = clientWith(answer(demoProfile));

    expect(await fetchProfile(client)).toEqual({ kind: "profile", profile: demoProfile });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as [RequestInfo | URL, RequestInit];
    const request = new Request(url, init);
    expect(String(url)).toBe(`${BASE}/api/me`);
    expect(request.method).toBe("GET");
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);
  });

  it("returns unauthorized on a 401 and server with the status on a 5xx, logging the status but not the secret", async () => {
    expect(await fetchProfile(clientWith(answer({ error: "Missing X-Device-Id" }, 401)).client)).toEqual({
      kind: "unauthorized",
    });
    expect(logged()).toContain("401");
    expect(logged()).not.toContain(SECRET);

    spies.forEach((spy) => spy.mockClear());
    expect(await fetchProfile(clientWith(answer({ error: "boom" }, 503)).client)).toEqual({ kind: "server", status: 503 });
    expect(logged()).toContain("503");
  });

  it("returns timeout when nothing answers within 10 s, and network on a fetch error, logging the cause", async () => {
    vi.useFakeTimers();
    const hanging = clientWith((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
      });
    });
    let settled: unknown;
    const pending = fetchProfile(hanging.client).then((result) => (settled = result));
    await vi.advanceTimersByTimeAsync(9_000);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    await pending;
    expect(settled).toEqual({ kind: "timeout" });
    expect(logged()).not.toBe("");
    vi.useRealTimers();

    spies.forEach((spy) => spy.mockClear());
    const offline = clientWith(async () => {
      throw new TypeError("Network request failed: ECONNREFUSED");
    });
    expect(await fetchProfile(offline.client)).toEqual({ kind: "network" });
    expect(logged()).toContain("ECONNREFUSED");
  });

  it("returns invalid instead of throwing when the body is not JSON or fails PlayerProfile validation", async () => {
    const garbage = clientWith(async () => new Response("<html>not json</html>", { status: 200 }));
    await expect(fetchProfile(garbage.client)).resolves.toEqual({ kind: "invalid" });

    const wrongShape = clientWith(answer({ ...demoProfile, locals: "none" }));
    await expect(fetchProfile(wrongShape.client)).resolves.toEqual({ kind: "invalid" });
  });
});
