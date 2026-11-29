import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { PlayerProfile } from "../../../contracts/player-profile";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { cachedProfile, loadProfile } from "./profile-cache";

const BASE = "http://127.0.0.1:3000";
const PROFILE = PlayerProfile.parse(demoProfile);

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const DEVICE_ID = "5b0e3c2a-7f41-4d8e-a6b9-2c4d6e8f0a1b";

/** A phone's store that already has its device id, as `GET /api/me` sends it. */
function memoryStore(): KeyValueStore {
  const data = new Map<string, string>([["locals.deviceId", DEVICE_ID]]);
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
}

const client = (store: KeyValueStore, fetch: FetchFn): ApiClient => ({ baseUrl: BASE, fetch: fetch as typeof globalThis.fetch, store });

const offline: FetchFn = async () => {
  throw new TypeError("Network request failed");
};

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the HUD's profile with no signal (#311)", () => {
  test("shows the last profile at once and offline: it is saved when it arrives, then served from the phone when the fetch fails, with a log line", async () => {
    const store = memoryStore();
    expect(await cachedProfile(store)).toBeNull();

    await expect(loadProfile(client(store, async () => Response.json(demoProfile)))).resolves.toEqual({ profile: PROFILE });
    expect(await cachedProfile(store)).toEqual(PROFILE);

    warn.mockClear();
    await expect(loadProfile(client(store, offline))).resolves.toEqual({ profile: PROFILE });
    expect(warn.mock.calls.map((args: unknown[]) => args.map(String).join(" ")).some((line: string) => /saved profile/.test(line))).toBe(true);
  });

  test("reports the failure only when nothing is saved, so the map shows Can't reach the server", async () => {
    await expect(loadProfile(client(memoryStore(), offline))).resolves.toEqual({ error: { kind: "network" } });
  });
});
