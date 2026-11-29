import { latLngToCell } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import exploredSeed from "../../assets/map/explored-seed.json";
import { SHEFFIELD, cityCompletion } from "./city";
import { DEFAULT_WALK } from "./demo-routes";
import type { KeyValueStore } from "./reveal";
import { createMapSession } from "./session";
import type { Clock } from "./walk";

const SEED: string[] = exploredSeed;
/** The res-9 cells the walk (#492) enters, in order of first entry. */
const walkedCells = [...new Set(DEFAULT_WALK.track.map(({ lat, lng }) => latLngToCell(lat, lng, 9)))];
/** Sheffield Cathedral's hex, where the walk ends in a stir (#492). */
const CATHEDRAL_HEX = "8919420c973ffff";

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

/** The map's session as `current.ts` makes it: the walk to the Cathedral (#492), with the bundled seed. */
const seededSession = (store: KeyValueStore) =>
  createMapSession({ store, clock: fakeClock(), track: DEFAULT_WALK.track, destination: DEFAULT_WALK.destination, seed: SEED });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a fresh install starts with much of Sheffield explored (#396)", () => {
  test("Given no map.revealedHexes is stored, when the map opens, then the revealed set is the bundled seed of Sheffield res-9 cells and \"Sheffield · N% explored\" reads 20–25% (#484)", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const session = seededSession(memoryStore());

    await session.load();

    const { revealed } = session.state();
    expect([...revealed].sort()).toEqual([...SEED].sort());
    const city = cityCompletion(revealed, SHEFFIELD);
    expect(city.revealed, "every seeded hex is one of Sheffield's res-9 cells").toBe(SEED.length);
    expect(city.label).toMatch(/^2[0-5]%$/);
  });

  test("A stored set is used as it is, and \"Forget revealed hexes\" resets it to the explored seed, not to an empty set (#466): the map never reads \"0% explored\" and Walk still ends in the Cathedral's stir (#492)", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const forgotten = new Map<string, string>();
    const before = seededSession(memoryStore(forgotten));
    await before.load();
    await before.simulateWalk();
    await before.forgetRevealed();

    expect([...before.state().revealed].sort(), "back to the seed").toEqual([...SEED].sort());
    expect(cityCompletion(before.state().revealed, SHEFFIELD).label).toMatch(/^2[0-5]%$/);

    const restarted = seededSession(memoryStore(forgotten));
    await restarted.load();
    expect([...restarted.state().revealed].sort(), "still the seed after a restart").toEqual([...SEED].sort());
    await restarted.simulateWalk();
    expect(restarted.state().stirring, "Walk ends at the Cathedral").toBe(CATHEDRAL_HEX);

    const walked = seededSession(memoryStore(new Map([["map.revealedHexes", JSON.stringify(walkedCells)]])));
    await walked.load();
    expect([...walked.state().revealed].sort()).toEqual([...walkedCells].sort());
  });

  test("A fresh session reveals the seed, and \"Simulate walk\" still walks into a new hex: \"Something stirs here\"", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const session = seededSession(memoryStore());
    await session.load();
    expect(session.state().revealed.size).toBe(SEED.length);

    await session.simulateWalk();

    expect(session.state().stirring).toBe(CATHEDRAL_HEX);
    expect([...session.state().revealed].sort()).toEqual([...new Set([...SEED, ...walkedCells])].sort());
  });

  test("Applying the seed logs one line, `map: seeded N explored hexes`, and the seed never leaves the phone", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, "fetch");
    const session = seededSession(memoryStore());

    await session.load();
    await session.simulateWalk();

    const seededLines = log.mock.calls.map((args) => args.join(" ")).filter((line) => line.includes("seeded"));
    expect(seededLines).toEqual([`map: seeded ${SEED.length} explored hexes`]);
    expect(fetch, "the session makes no request").not.toHaveBeenCalled();
    const { player } = session.state();
    expect(session.place(), "a find carries the player's hex only").toEqual({
      h3: latLngToCell(player.lat, player.lng, 9),
      simulated: true,
    });
  });
});
