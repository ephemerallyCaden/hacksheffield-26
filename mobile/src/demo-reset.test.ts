import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerProfile } from "../../contracts/player-profile";
import seeded from "../../fixtures/demo-reset/seeded.v1.json";
import profileJson from "../../fixtures/player-profile/demo.v1.json";
import type { ApiClient } from "./api/client";
import { cachedProfile, loadProfile } from "./api/profile-cache";
import { resetToDemoStart, type DemoResetDeps } from "./demo-reset";
import { readDeviceId, type KeyValueStore } from "./identity";
import { loadRevealed } from "./map/reveal";
import { createMapSession, type MapSession } from "./map/session";
import type { Clock, WalkPosition } from "./map/walk";
import { clearSavedPrints } from "./queue/clear";
import type { QueuedSnapshot } from "./queue/queue";
import { createCardStore, type CardStore } from "./queue/store";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const APP_SECRET = "test-app-secret-9c41";
const PROFILE = PlayerProfile.parse(profileJson);
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
/** The explored hexes a fresh install starts with (#396): Weston Park's and the Cathedral's. */
const SEED = ["8919420cbabffff", "8919420c973ffff"];
/** Hexes the demo walk revealed since: Bartolomé House's and the Diamond's. */
const WALKED = ["8919420cbbbffff", "8919420cbb7ffff"];
const TRACK: WalkPosition[] = [
  { offsetMs: 0, lat: 53.3809, lng: -1.4879 },
  { offsetMs: 2000, lat: 53.3812, lng: -1.4866 },
];

/** How the server answers POST /api/demo/reset, or `unreachable` when no answer comes. */
type ResetAnswer = () => Response | "unreachable";

const uriOf = (clientId: string) => `file:///data/saved-snapshots/find-${clientId}.jpg`;
const sorted = (cells: Iterable<string>) => [...cells].sort();

/** expo-sqlite's kv-store, in memory. */
function memoryKv(entries: [string, string][] = []): KeyValueStore {
  const backing = new Map(entries);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

/** A clock that only moves when the code under test sleeps on it. */
function fakeClock(): Clock {
  let now = 0;
  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  };
}

/** A print saved off the grid (#60). */
function print(clientId: string, marker: string): QueuedSnapshot {
  return { clientId, snapshotUri: uriOf(clientId), marker, h3: WALKED[1]!, takenAt: "2026-11-29T14:05:00Z", simulated: true, offline: true };
}

type Phone = {
  kv: KeyValueStore;
  map: MapSession;
  cards: CardStore;
  /** The snapshot files deleted. */
  deleted: string[];
  /** Every request the app sent, with its init. */
  requests: { path: string; init?: RequestInit }[];
  deps: DemoResetDeps;
};

/**
 * The demo phone after a rehearsal: its device id, the profile the map cached from GET /api/me, the walk's hexes
 * revealed beyond the explored seed, and two saved prints, wired to Debug's real Clear saved prints and Forget revealed
 * hexes.
 */
async function phoneAfterARun(resetAnswer: ResetAnswer): Promise<Phone> {
  const kv = memoryKv([["locals.deviceId", DEVICE_ID]]);
  const requests: Phone["requests"] = [];
  const client: ApiClient = {
    baseUrl: BASE,
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      requests.push({ path: pathname, init });
      if (pathname === "/api/me") return Response.json(PROFILE);
      if (pathname !== "/api/demo/reset") return new Response(null, { status: 404 });
      const answer = resetAnswer();
      if (answer === "unreachable") throw new TypeError("Network request failed");
      return answer;
    }) as typeof fetch,
    store: kv,
  };
  expect(await loadProfile(client)).toEqual({ profile: PROFILE });

  const map = createMapSession({ store: kv, clock: fakeClock(), track: TRACK, seed: SEED });
  await map.load();
  await map.revealBoard(WALKED);

  const cards = createCardStore(kv);
  await cards.save({ ...print(CONE_ID, "traffic-cone"), state: "undeveloped" });
  await cards.save({ ...print(DUCK_ID, "rubber-duck"), state: "failed" });

  const deleted: string[] = [];
  const deps: DemoResetDeps = {
    client,
    clearPrints: () =>
      clearSavedPrints(cards, (uri) => {
        deleted.push(uri);
      }),
    forgetRevealed: () => map.forgetRevealed(),
  };
  return { kv, map, cards, deleted, requests, deps };
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", APP_SECRET);
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Debug → Reset to demo start (#510)", () => {
  it("On confirm, the server resets this phone's own player (POST /api/demo/reset with its device id and the app's secret, and no body naming a player), then the phone clears its saved prints, puts the revealed hexes back to the explored seed and drops the cached profile; the device id stays", async () => {
    const phone = await phoneAfterARun(() => Response.json(seeded));

    expect(await resetToDemoStart(phone.deps)).toEqual({ kind: "reset", seeded });

    const resets = phone.requests.filter(({ path }) => path === "/api/demo/reset");
    expect(resets).toHaveLength(1);
    expect(resets[0]!.init).toMatchObject({ method: "POST", headers: { "X-Device-Id": DEVICE_ID, "X-App-Secret": APP_SECRET } });
    expect(resets[0]!.init?.body, "no body: the server resets the caller's own player").toBeUndefined();

    expect(await phone.cards.list(), "no saved prints").toEqual([]);
    expect(sorted(phone.deleted), "nor their snapshots").toEqual(sorted([CONE_ID, DUCK_ID].map(uriOf)));
    expect(sorted(phone.map.state().revealed), "the map is back to the explored seed").toEqual(sorted(SEED));
    expect(sorted(await loadRevealed(phone.kv)), "and stays so after a relaunch").toEqual(sorted(SEED));
    expect(await cachedProfile(phone.kv), "the cached profile is dropped").toBeNull();
    expect(await readDeviceId(phone.kv), "the same device, so the same player").toBe(DEVICE_ID);
  });

  it("When the server doesn't reset (off: 404, not on DEMO_RESET_DEVICES: 403, a wrong secret: 401, or no answer), the phone keeps its saved prints, revealed hexes and cached profile, and the confirm sheet says why", async () => {
    const refusals: [ResetAnswer, RegExp][] = [
      [() => Response.json({ error: "Not found" }, { status: 404 }), /DEMO_RESET_ENABLED/],
      [() => Response.json({ error: "This device can't reset to the demo start" }, { status: 403 }), /DEMO_RESET_DEVICES/],
      [() => Response.json({ error: "Missing or invalid X-App-Secret header" }, { status: 401 }), /secret/i],
      [() => "unreachable", /reach the server/i],
    ];
    for (const [answer, why] of refusals) {
      const phone = await phoneAfterARun(answer);

      expect(await resetToDemoStart(phone.deps)).toEqual({ kind: "failed", message: expect.stringMatching(why) });

      expect((await phone.cards.list()).map(({ clientId }) => clientId), `${why}: the saved prints stay`).toEqual([CONE_ID, DUCK_ID]);
      expect(phone.deleted, `${why}: and their snapshots`).toEqual([]);
      expect(sorted(phone.map.state().revealed), `${why}: the revealed hexes stay`).toEqual(sorted([...SEED, ...WALKED]));
      expect(await cachedProfile(phone.kv), `${why}: the cached profile stays`).toEqual(PROFILE);
    }
  });
});
