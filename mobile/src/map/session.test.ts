import { latLngToCell } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import type { Board } from "./board";
import type { KeyValueStore, LatLng } from "./reveal";
import { createMapSession, type MapSession } from "./session";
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
