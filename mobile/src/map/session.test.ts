import { latLngToCell } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import type { ApiClient } from "../api/client";
import { uploadFind } from "../api/finds";
import type { Board } from "./board";
import type { KeyValueStore, LatLng } from "./reveal";
import { createMapSession, type LocationSource, type MapSession } from "./session";
import type { Clock, WalkPosition } from "./walk";

/** The Diamond's hex, where the demo walk ends (design/map/DEMO-AREA.md). */
const DEMO_HEX = "8919420cbb7ffff";

const track: WalkPosition[] = demoWalk;

function memoryStore(data = new Map<string, string>()): KeyValueStore {
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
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

/** Every distinct value `pick` takes, the first included, as the session changes. */
function record<T>(session: MapSession, pick: (s: ReturnType<MapSession["state"]>) => T, same: (a: T, b: T) => boolean): T[] {
  const seen = [pick(session.state())];
  session.subscribe(() => {
    const value = pick(session.state());
    if (!same(seen[seen.length - 1], value)) seen.push(value);
  });
  return seen;
}

const samePlace = (a: LatLng, b: LatLng) => a.lat === b.lat && a.lng === b.lng;

/** The res-9 cells the track enters, in order of first entry. */
const walkedCells = [...new Set(track.map(({ lat, lng }) => latLngToCell(lat, lng, 9)))];

const route = track.map(({ lat, lng }) => ({ lat, lng }));

/** Taps "Simulate walk" until the player reaches the end of the track: the walk pauses at each stir (#291). */
async function walkToTheEnd(session: MapSession) {
  for (let tap = 0; tap < track.length; tap++) {
    await session.simulateWalk();
    if (samePlace(session.state().player, route[route.length - 1])) return;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the map session (#16)", () => {
  test("Tapping \"Simulate walk\" moves the player along fixtures/tracks/demo-walk.json using #45's simulateWalk, and the log shows \"simulated position\"", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const session = createMapSession({ store: memoryStore(), clock: fakeClock(), track });
    const places = record(session, (s) => s.player, samePlace);

    await walkToTheEnd(session);

    expect(places).toEqual(route);
    expect(session.state().walking).toBe(false);
    const simulatedLines = log.mock.calls.filter((args) => args.some((a) => String(a).includes("simulated position")));
    expect(simulatedLines).toHaveLength(track.length);
  });

  test("Entering a hex reveals it on the map and says \"Something stirs here\" for it, ending on the demo hex", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const session = createMapSession({ store: memoryStore(), clock: fakeClock(), track });
    const stirs = record(session, (s) => s.stirring, (a, b) => a === b);

    await walkToTheEnd(session);

    // The hex the walk starts in is revealed but doesn't stir: a stir is walking into a never-entered hex (#291).
    expect(stirs.filter((cell) => cell !== null)).toEqual(walkedCells.slice(1));
    expect(session.state().stirring).toBe(DEMO_HEX);
    expect([...session.state().revealed].sort()).toEqual([...walkedCells].sort());
    session.answerStir();
    expect(session.state().stirring).toBeNull();
  });

  test("Revealed hexes are still there after an app restart, and walking through them again stirs nothing", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const data = new Map<string, string>();
    await walkToTheEnd(createMapSession({ store: memoryStore(data), clock: fakeClock(), track }));

    const restarted = createMapSession({ store: memoryStore(data), clock: fakeClock(), track });
    await restarted.load();
    expect([...restarted.state().revealed].sort()).toEqual([...walkedCells].sort());

    const stirs = record(restarted, (s) => s.stirring, (a, b) => a === b);
    await restarted.simulateWalk();
    expect(stirs).toEqual([null]);
  });
});

describe("cutting the demo's dead time (#291)", () => {
  test("Tapping \"Simulate walk\" reaches the first new hex and shows \"Something stirs here\" within 6 s", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const clock = fakeClock();
    const session = createMapSession({ store: memoryStore(), clock, track });
    const stirs: { cell: string; at: number }[] = [];
    session.subscribe(() => {
      const { stirring } = session.state();
      if (stirring !== null && stirring !== stirs[stirs.length - 1]?.cell) stirs.push({ cell: stirring, at: clock.now() });
    });

    await session.simulateWalk();

    const [first] = stirs;
    expect(first?.cell).toBe(walkedCells[1]);
    expect(first?.at).toBeLessThanOrEqual(6000);
  });

  test("The walk pauses when a hex stirs, and tapping \"Simulate walk\" again carries on along the same track, still ending at the Diamond", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const session = createMapSession({ store: memoryStore(), clock: fakeClock(), track });
    const places = record(session, (s) => s.player, samePlace);

    for (const cell of walkedCells.slice(1)) {
      await session.simulateWalk();

      const { player, stirring, walking } = session.state();
      expect(walking).toBe(false);
      expect(stirring).toBe(cell);
      expect(latLngToCell(player.lat, player.lng, 9), "the player stops in the hex that stirs").toBe(cell);
      expect(places, "the walk so far follows the track").toEqual(route.slice(0, places.length));
    }

    expect(places).toEqual(route);
    expect(session.state().stirring).toBe(DEMO_HEX);
  });
});

describe("debug: Reveal the board (#236)", () => {
  test("\"Reveal the board\" reveals every board cell without a stir, saved so it is still there after an app restart", async () => {
    const data = new Map<string, string>();
    const board = (boardJson as Board).hexes.map((hex) => hex.h3);
    const session = createMapSession({ store: memoryStore(data), clock: fakeClock(), track });

    await session.revealBoard(board);

    expect([...session.state().revealed].sort()).toEqual([...board].sort());
    expect(session.state().stirring).toBeNull();
    const restarted = createMapSession({ store: memoryStore(data), clock: fakeClock(), track });
    await restarted.load();
    expect([...restarted.state().revealed].sort()).toEqual([...board].sort());
  });
});

/** Sheffield Cathedral and its hex (design/map/DEMO-AREA.md), a step within that hex, and a step into the next hex. */
const CATHEDRAL = { lat: 53.38323, lng: -1.46927 };
const CATHEDRAL_HEX = "8919420c973ffff";
const BY_THE_CATHEDRAL = { lat: 53.38341, lng: -1.4689 };
const NEXT_DOOR = { lat: 53.3825, lng: -1.467 };
const NEXT_DOOR_HEX = latLngToCell(NEXT_DOOR.lat, NEXT_DOOR.lng, 9);

/** A phone whose location the test drives: `fix` reports a position to whatever is watching it. */
function fakePhone({ grants = true } = {}) {
  const watchers = new Set<(position: LatLng) => void>();
  let prompts = 0;
  const location: LocationSource = {
    requestPermission: async () => {
      prompts += 1;
      return grants;
    },
    watch: async (onFix) => {
      watchers.add(onFix);
      return () => {
        watchers.delete(onFix);
      };
    },
  };
  return {
    location,
    fix(position: LatLng) {
      for (const onFix of watchers) onFix(position);
    },
    prompts: () => prompts,
    watching: () => watchers.size > 0,
  };
}

describe("debug: Use real location (#326)", () => {
  test("\"Use real location\" is off by default; on, it asks for location access, the phone's fixes move the player instead of the simulated walk, and it is still on after an app restart", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const data = new Map<string, string>();
    const phone = fakePhone();
    const session = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: phone.location });
    await session.load();
    expect(session.state().realLocation).toBe(false);
    expect(phone.prompts()).toBe(0);

    await session.setRealLocation(true);
    expect(session.state().realLocation).toBe(true);
    expect(phone.prompts()).toBe(1);
    phone.fix(CATHEDRAL);
    expect(session.state().player).toEqual(CATHEDRAL);
    await session.simulateWalk();
    expect(session.state().player, "the simulated walk no longer moves the player").toEqual(CATHEDRAL);
    expect(log.mock.calls.some((args) => args.some((a) => String(a).includes("simulated position")))).toBe(false);

    const restartedPhone = fakePhone();
    const restarted = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: restartedPhone.location });
    await restarted.load();
    expect(restarted.state().realLocation).toBe(true);
    restartedPhone.fix(NEXT_DOOR);
    expect(restarted.state().player).toEqual(NEXT_DOOR);

    await restarted.setRealLocation(false);
    expect(restartedPhone.watching()).toBe(false);
    await restarted.simulateWalk();
    expect(route, "off again, the simulated walk moves the player").toContainEqual(restarted.state().player);
  });

  test("If location access is refused, \"Use real location\" turns back off with a visible error, and the map keeps the simulated walk", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const data = new Map<string, string>();
    const phone = fakePhone({ grants: false });
    const session = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: phone.location });

    await session.setRealLocation(true);

    expect(phone.prompts()).toBe(1);
    expect(phone.watching()).toBe(false);
    expect(session.state().realLocation).toBe(false);
    expect(session.state().locationError).toMatch(/refused/i);
    await session.simulateWalk();
    expect(session.state().player, "the simulated walk still moves the player").not.toEqual(route[0]);
    const restarted = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: fakePhone().location });
    await restarted.load();
    expect(restarted.state().realLocation).toBe(false);
  });

  test("With real location on, each fix moves the player, and entering a never-entered res-9 hex reveals it and stirs, through the same session logic as the walk", async () => {
    const data = new Map<string, string>();
    const phone = fakePhone();
    const session = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: phone.location });
    await session.setRealLocation(true);
    const places = record(session, (s) => s.player, samePlace);

    phone.fix(CATHEDRAL);
    expect(session.state().stirring, "the first visit to the Cathedral's hex stirs").toBe(CATHEDRAL_HEX);
    session.answerStir();
    phone.fix(BY_THE_CATHEDRAL);
    expect(session.state().stirring, "a step within a revealed hex stirs nothing").toBeNull();
    phone.fix(NEXT_DOOR);
    expect(session.state().stirring).toBe(NEXT_DOOR_HEX);
    session.answerStir();
    phone.fix(CATHEDRAL);
    expect(session.state().stirring, "walking back into a revealed hex stirs nothing").toBeNull();

    expect(places.slice(1)).toEqual([CATHEDRAL, BY_THE_CATHEDRAL, NEXT_DOOR, CATHEDRAL]);
    expect([...session.state().revealed].sort()).toEqual([CATHEDRAL_HEX, NEXT_DOOR_HEX].sort());
    const restarted = createMapSession({ store: memoryStore(data), clock: fakeClock(), track, location: fakePhone().location });
    await restarted.load();
    expect([...restarted.state().revealed].sort(), "the revealed hexes are saved on the phone").toEqual([CATHEDRAL_HEX, NEXT_DOOR_HEX].sort());
  });

  test("Only H3 cells leave the phone: a find made with real location sends the player's hex as `h3`, and no latitude, longitude or trail", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const phone = fakePhone();
    const session = createMapSession({ store: memoryStore(), clock: fakeClock(), track, location: phone.location });
    await session.setRealLocation(true);
    const fixes = [CATHEDRAL, BY_THE_CATHEDRAL, NEXT_DOOR];
    for (const fix of fixes) phone.fix(fix);

    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => Response.json({ status: "developing" }));
    const client: ApiClient = {
      baseUrl: "http://127.0.0.1:3000",
      fetch: fetch as unknown as typeof globalThis.fetch,
      store: memoryStore(new Map([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]])),
    };
    await uploadFind(
      {
        clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
        snapshot: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }),
        marker: "traffic-cone",
        takenAt: "2026-11-29T10:00:00Z",
        ...session.place(),
      },
      client,
    );

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    const request = new Request(url, init);
    const body = await request.clone().text();
    // The mobile tsconfig types FormData as React Native's, which has no `get` or `keys`; Vitest runs on Node's.
    const form = (await request.formData()) as unknown as { keys(): Iterable<string>; get(name: string): unknown };
    expect(String(url)).toBe("http://127.0.0.1:3000/api/finds");
    expect([...form.keys()].sort()).toEqual(["clientId", "h3", "marker", "simulated", "snapshot", "takenAt"]);
    expect(form.get("h3"), "the hex the player stands in, and no other").toBe(NEXT_DOOR_HEX);
    expect(form.get("simulated")).toBe("false");
    const sent = [String(url), JSON.stringify(init?.headers), body].join("\n");
    for (const { lat, lng } of fixes) {
      expect(sent).not.toContain(lat.toFixed(3));
      expect(sent).not.toContain(Math.abs(lng).toFixed(3));
    }
  });
});
