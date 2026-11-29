import { cellToParent, gridDistance, latLngToCell } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { HexInfoSample } from "../../../contracts/hex-info";
import { StreetPack } from "../../../contracts/streets";
import { DemoTrack } from "../../../contracts/track";
import rarityJson from "../../../fixtures/rarity/sample.v1.json";
import streetsJson from "../../../fixtures/streets/demo.v1.json";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import exploredSeed from "../../assets/map/explored-seed.json";
import type { ApiClient } from "../api/client";
import { uploadFind } from "../api/finds";
import { initialRoute, routeReducer } from "../route";
import { mapChrome } from "../ui/map-chrome";
import type { Board } from "./board";
import { SHEFFIELD, cityCompletion } from "./city";
import { DEFAULT_WALK, DEMO_ROUTES, type DemoRoute } from "./demo-routes";
import { DEMO_DISTRICTS, DISTRICT_RESOLUTION } from "./districts";
import type { KeyValueStore, LatLng } from "./reveal";
import { createMapSession, type LocationSource, type MapSession } from "./session";
import type { Clock } from "./walk";

/** Sheffield Cathedral's hex (design/map/DEMO-AREA.md → Places). */
const CATHEDRAL_HEX = "8919420c973ffff";
/** The River Don's hex at Lady's Bridge (design/map/DEMO-AREA.md → Demo routes). */
const RIVER_HEX = "8919420c903ffff";
/** The Diamond's hex, where the default walk ends. */
const DIAMOND_HEX = "8919420cbb7ffff";
/** Bartolomé House's hex: the default walk's first stir, the stage's first stop (DEMO.md, step 1). */
const BARTOLOME_HEX = "8919420cbbbffff";
/** The Winter Garden's hex, beside the Peace Gardens: the glasshouse itself, at about 53.3806, -1.4692 (#493). */
const WINTER_GARDEN_HEX = "8919420c977ffff";

/** What each destination's place badge is named for, in the rarity data the server reads (`src/server/hexes.ts`). */
const PLACES: Record<string, string> = { cathedral: "Sheffield Cathedral", river: "Nursery Street Pocket Park" };
/** The Local the detector finds at each destination (#327): Gargle at the Cathedral, the Grindylow at the river. */
const MARKERS: Record<string, string> = { cathedral: "church-chapel", river: "grindylow" };

const BOARD = new Set((boardJson as Board).hexes.map((hex) => hex.h3));
const RARITY = new Map(HexInfoSample.parse(rarityJson).map((hex) => [hex.h3, hex]));
const SEED: string[] = exploredSeed;

const cellOf = ({ lat, lng }: LatLng) => latLngToCell(lat, lng, 9);
const samePlace = (a: LatLng, b: LatLng) => a.lat === b.lat && a.lng === b.lng;
const pathOf = (positions: readonly LatLng[]) => positions.map(({ lat, lng }) => ({ lat, lng }));

/** A position in metres on a local equirectangular projection, good to a few cm across the board. */
const toXY = ([lat, lng]: readonly [number, number]) => [lng * 111_320 * Math.cos((53.382 * Math.PI) / 180), lat * 110_574];
const metres = (a: LatLng, b: LatLng) => {
  const [[ax, ay], [bx, by]] = [toXY([a.lat, a.lng]), toXY([b.lat, b.lng])];
  return Math.hypot(bx - ax, by - ay);
};

/** Every street segment of the board's OpenStreetMap streets (`pipeline/map-streets.mjs`), in projected metres. */
const STREET_SEGMENTS = StreetPack.parse(streetsJson).ways.flatMap(({ points }) =>
  points.slice(1).map((point, i) => [toXY(points[i]), toXY(point)]),
);

/** Metres from `position` to the nearest street. */
function metresFromStreet({ lat, lng }: LatLng): number {
  const [px, py] = toXY([lat, lng]);
  let best = Infinity;
  for (const [[ax, ay], [bx, by]] of STREET_SEGMENTS) {
    const [dx, dy] = [bx - ax, by - ay];
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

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

/** A phone whose location the test drives: `fix` reports a position to whatever is watching it. */
function fakePhone() {
  const watchers = new Set<(position: LatLng) => void>();
  const location: LocationSource = {
    requestPermission: async () => true,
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
    watching: () => watchers.size > 0,
  };
}

/** The map's session as `current.ts` makes it: the default walk and the demo routes, and on a fresh install the explored seed. */
function demoSession({ seeded = false, location }: { seeded?: boolean; location?: LocationSource } = {}) {
  return createMapSession({
    store: memoryStore(),
    clock: fakeClock(),
    track: demoWalk,
    routes: DEMO_ROUTES,
    location,
    ...(seeded ? { seed: SEED } : {}),
  });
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

function routeOf(id: string): DemoRoute {
  const route = DEMO_ROUTES.find((candidate) => candidate.id === id);
  expect(route, `the ${id} route`).toBeDefined();
  return route!;
}

/** Taps "Simulate walk" until `destination` stirs, answering "Not now" to any stir on the way (the walk pauses at each). */
async function walkToTheStir(session: MapSession, destination: string, taps = 80) {
  for (let tap = 0; tap < taps && session.state().stirring !== destination; tap++) {
    session.answerStir();
    await session.simulateWalk();
  }
  expect(session.state().stirring, `${destination} stirs`).toBe(destination);
}

/** The map shows "Something stirs here" for the session's stir, with or without the server's data, and its Open AR opens AR. */
function expectStirOpensAr(session: MapSession) {
  const stirring = session.state().stirring !== null;
  for (const server of ["ok", "unreachable"] as const) {
    expect(mapChrome({ walking: false, stirring, server, offlineReady: false }).sheet, `the stirs sheet, server ${server}`).toBe("stirs");
  }
  expect(routeReducer(initialRoute, { type: "openAr" })).toEqual({ screen: "ar" });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("demo routes to the Cathedral and the river (#435)", () => {
  test("Besides the default walk there are the demo routes Bartolomé House (#466), Cathedral, River and the Winter Garden (#493); each is connected along the streets, ends on its destination hex (Bartolomé House's, the Cathedral's, one on the River Don, and the Winter Garden's) and stays on the board", () => {
    expect(DEMO_ROUTES.map(({ id, name, destination }) => [id, name, destination])).toEqual([
      ["bartolome", "Bartolomé House", BARTOLOME_HEX],
      ["cathedral", "the Cathedral", CATHEDRAL_HEX],
      ["river", "the river", RIVER_HEX],
      ["winter-garden", "the Winter Garden", WINTER_GARDEN_HEX],
    ]);
    expect(RARITY.get(RIVER_HEX)?.items, "the river's hex has water in it").toContain("water");
    const diamond = demoWalk[demoWalk.length - 1];
    for (const route of DEMO_ROUTES) {
      const track = DemoTrack.parse(route.track);
      expect(pathOf(track.slice(0, 1)), `${route.id} sets off where the default walk ends, at the Diamond`).toEqual(pathOf([diamond]));
      track.forEach((position, i) => {
        expect(BOARD.has(cellOf(position)), `${route.id} position ${i} is on the board`).toBe(true);
        expect(metresFromStreet(position), `${route.id} position ${i} is on a street`).toBeLessThan(15);
        if (i === 0) return;
        const before = track[i - 1];
        expect(metres(before, position), `${route.id} step ${i} is a short one`).toBeLessThanOrEqual(50);
        expect(gridDistance(cellOf(before), cellOf(position)), `${route.id} step ${i} stays in or next to its hex`).toBeLessThanOrEqual(1);
      });
      expect(cellOf(track[track.length - 1]), `${route.id} ends on its destination`).toBe(route.destination);
      expect(BOARD.has(route.destination)).toBe(true);
    }
  });

  test("Choosing a route makes Simulate walk glide the character along the streets to its destination's hex, revealing hexes on the way as the default walk does", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    for (const id of ["cathedral", "river"]) {
      const route = routeOf(id);
      const session = demoSession();
      await session.chooseRoute(id);
      expect(session.state().demoRoute).toBe(id);
      const places = record(session, (s) => s.player, samePlace);
      const stirs = record(session, (s) => s.stirring, (a, b) => a === b);

      await walkToTheStir(session, route.destination);

      expect(places, `${id}: the walk follows the route's positions in order`).toEqual(pathOf(route.track).slice(0, places.length));
      expect(cellOf(session.state().player)).toBe(route.destination);
      const walked = [...new Set(places.map(cellOf))];
      expect(walked[walked.length - 1]).toBe(route.destination);
      expect(stirs.filter((cell) => cell !== null), `${id}: each never-entered hex on the way stirs`).toEqual(walked.slice(1));
      expect([...session.state().revealed].sort()).toEqual([...walked].sort());
    }
  });

  test("At each destination hex \"Something stirs here\" always shows and its AR button opens AR, whatever the rarity data, after an earlier find there, and arriving by simulated walk or by real location", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    for (const id of ["cathedral", "river"]) {
      const route = routeOf(id);
      // A fresh install: the explored seed has already revealed the river's destination (#396), and leaves the
      // Cathedral's fogged for the walk to reveal (#492).
      const walker = demoSession({ seeded: true });
      await walker.load();
      expect(walker.state().revealed.has(route.destination), `${id} is revealed from the start`).toBe(id === "river");
      await walker.chooseRoute(id);
      await walkToTheStir(walker, route.destination);
      expectStirOpensAr(walker);
      walker.answerStir();
      // A find was made there; walking the route again (it starts over from the Diamond) stirs again.
      await walkToTheStir(walker, route.destination);
      expectStirOpensAr(walker);

      const phone = fakePhone();
      const real = demoSession({ seeded: true, location: phone.location });
      await real.setRealLocation(true);
      const inside = route.track.filter((position) => cellOf(position) === route.destination);
      const outside = [...route.track].reverse().find((position) => cellOf(position) !== route.destination)!;
      phone.fix(outside);
      real.answerStir();
      phone.fix(inside[0]);
      expect(real.state().stirring, `${id}: arriving by real location stirs`).toBe(route.destination);
      expectStirOpensAr(real);
      real.answerStir();
      phone.fix(inside[inside.length - 1]);
      expect(real.state().stirring, `${id}: a step within the hex doesn't stir it again`).toBeNull();
      phone.fix(outside);
      phone.fix(inside[0]);
      expect(real.state().stirring, `${id}: coming back by real location stirs again`).toBe(route.destination);
    }
  });

  test("A find made in AR there is sent with that destination's res-9 hex (P1), so its district and place badge are the Cathedral's or the river's", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    for (const id of ["cathedral", "river"]) {
      const route = routeOf(id);
      const session = demoSession({ seeded: true });
      await session.chooseRoute(id);
      await walkToTheStir(session, route.destination);
      session.answerStir();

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
          marker: MARKERS[id],
          takenAt: "2026-11-29T10:00:00Z",
          ...session.place(),
        },
        client,
      );

      const [url, init] = fetch.mock.calls[0];
      const request = new Request(url, init);
      const body = await request.clone().text();
      // The mobile tsconfig types FormData as React Native's, which has no `get`; Vitest runs on Node's.
      const form = (await request.formData()) as unknown as { get(name: string): unknown };
      expect(form.get("h3"), `${id}: the destination's hex`).toBe(route.destination);
      expect(form.get("simulated")).toBe("true");
      for (const { lat, lng } of route.track) {
        expect(body).not.toContain(lat.toFixed(4));
        expect(body).not.toContain(Math.abs(lng).toFixed(4));
      }
      const district = DEMO_DISTRICTS.find((candidate) => candidate.cell === cellToParent(route.destination, DISTRICT_RESOLUTION));
      expect(district?.name).toBe("The Cathedral");
      expect(RARITY.get(route.destination)?.placeName, `${id}: the place badge's place`).toBe(PLACES[id]);
    }
  });

  test("Debug's Go to the Cathedral and Go to the river place the player on that hex, ready for AR, as a simulated position with real location off", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    for (const id of ["cathedral", "river"]) {
      const route = routeOf(id);
      const phone = fakePhone();
      const session = demoSession({ seeded: true, location: phone.location });
      await session.setRealLocation(true);
      phone.fix(demoWalk[0]);

      await session.goTo(id);

      expect(session.state().realLocation).toBe(false);
      expect(phone.watching(), "the phone's fixes no longer move the player").toBe(false);
      expect(cellOf(session.state().player)).toBe(route.destination);
      expect(session.place()).toEqual({ h3: route.destination, simulated: true });
      expect(session.state().revealed.has(route.destination)).toBe(true);
      expect(session.state().stirring, "AR opens directly, not the stirs sheet").toBeNull();
      expect(session.state().demoRoute).toBe(id);
    }
  });

  test("The default walk works unchanged beside the routes: it is the walk until a route is chosen, and choosing it again walks demo-walk.json from its start to the Diamond", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const session = demoSession();
    expect(session.state().demoRoute).toBeNull();
    await session.chooseRoute("cathedral");
    await session.chooseRoute(null);
    expect(session.state().demoRoute).toBeNull();
    expect(session.state().player).toEqual(pathOf(demoWalk)[0]);
    const places = record(session, (s) => s.player, samePlace);

    await walkToTheStir(session, DIAMOND_HEX);

    expect(places).toEqual(pathOf(demoWalk).slice(0, places.length));
    expect(cellOf(session.state().player)).toBe(DIAMOND_HEX);
  });
});

describe("Go to Bartolomé House, the demo walk's first stop (#466)", () => {
  test("Debug has Go to Bartolomé House (a demo route, as in #435), so after an AR crash and relaunch the player is back on the stage hex in one tap and the next find carries that hex", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const saved = new Map<string, string>();
    /** The app's map session as `current.ts` makes it, over the phone's store, which outlives a relaunch. */
    const launch = () =>
      createMapSession({ store: memoryStore(saved), clock: fakeClock(), track: demoWalk, routes: DEMO_ROUTES, seed: SEED });

    // On stage: Walk stops at the first new hex, and AR opens from its stir.
    const stage = launch();
    await stage.simulateWalk();
    expect(stage.state().stirring, "the demo walk's first stop").toBe(BARTOLOME_HEX);
    stage.answerStir();

    // AR closes by itself, and the app is relaunched.
    const relaunched = launch();
    await relaunched.load();
    await relaunched.goTo(routeOf("bartolome").id);

    expect(relaunched.place(), "the next find carries the stage hex").toEqual({ h3: BARTOLOME_HEX, simulated: true });
    expect(relaunched.state().stirring, "AR opens directly, not the stirs sheet").toBeNull();
    expect(RARITY.get(BARTOLOME_HEX)?.placeName, "so the find's place line is Bartolomé House's").toBe("Bartolomé House");

    // Without Debug, the relaunched default walk stops there again too, though it is revealed now: a destination always stirs.
    const walked = launch();
    await walked.simulateWalk();
    expect(walked.state().revealed.has(BARTOLOME_HEX)).toBe(true);
    expect(walked.state().stirring).toBe(BARTOLOME_HEX);
  });
});

describe("Walk to and Go to the Winter Garden, the demo flower's spot (#493)", () => {
  test("Debug's Walk to the Winter Garden follows a demo route from the Diamond into the Winter Garden's hex on the board, where it stays, and the hex always stirs and opens AR; Go to the Winter Garden puts the player there ready for AR", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const route = routeOf("winter-garden");
    expect([`Walk to ${route.name}`, `Go to ${route.name}`], "Debug's buttons").toEqual(["Walk to the Winter Garden", "Go to the Winter Garden"]);
    expect(route.destination, "the hex of the Winter Garden's glasshouse").toBe(latLngToCell(53.3806, -1.4692, 9));
    expect(BOARD.has(route.destination), "on the board").toBe(true);
    expect(RARITY.get(route.destination)?.placeName, "the find's place line").toBe("Winter Garden");

    const track = DemoTrack.parse(route.track);
    const arrival = track.findIndex((position) => cellOf(position) === route.destination);
    expect(arrival, "it reaches the Winter Garden").toBeGreaterThan(0);
    expect(track.slice(arrival).map(cellOf), "and stays there, so one walk stirs it once").toEqual(track.slice(arrival).map(() => route.destination));

    // Walk to: a fresh install (the explored seed revealed), then again after a find there.
    const walker = demoSession({ seeded: true });
    await walker.load();
    await walker.chooseRoute(route.id);
    await walkToTheStir(walker, route.destination);
    expectStirOpensAr(walker);
    walker.answerStir();
    await walkToTheStir(walker, route.destination);
    expectStirOpensAr(walker);

    // Go to: a simulated position on the hex, with AR opening directly.
    const phone = fakePhone();
    const goer = demoSession({ seeded: true, location: phone.location });
    await goer.setRealLocation(true);
    phone.fix(demoWalk[0]);
    await goer.goTo(route.id);
    expect(goer.state().realLocation).toBe(false);
    expect(goer.place()).toEqual({ h3: route.destination, simulated: true });
    expect(goer.state().stirring, "AR opens directly, not the stirs sheet").toBeNull();
    expect(goer.state().demoRoute).toBe(route.id);
  });
});

/** The app's map session as `current.ts` makes it (#492): the walk to the Cathedral, the demo routes and the seed. */
function appSession({ store = memoryStore(), clock = fakeClock() }: { store?: KeyValueStore; clock?: Clock } = {}) {
  return createMapSession({
    store,
    clock,
    track: DEFAULT_WALK.track,
    destination: DEFAULT_WALK.destination,
    routes: DEMO_ROUTES,
    seed: SEED,
  });
}

/** The walk's res-9 cells, in order of first entry: the Diamond's first. */
const WALK_CELLS = [...new Set(DEFAULT_WALK.track.map(cellOf))];
/** A board hex the seed leaves fogged and the walk doesn't cross, for "anything else revealed". */
const ELSEWHERE = [...BOARD].sort().find((cell) => !SEED.includes(cell) && !WALK_CELLS.includes(cell));

describe("Walk goes from the Diamond to the Cathedral (#492)", () => {
  test("Given a fresh install, the player starts at the Diamond, and Walk follows the Diamond → Cathedral route (fixtures/tracks/cathedral-walk.json, #435) in about 30 s, ending in the Cathedral hex's stir, which opens AR", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const clock = fakeClock();
    const session = appSession({ clock });
    await session.load();
    expect(DEFAULT_WALK.id).toBe("cathedral");
    expect(cellOf(session.state().player), "the player starts at the Diamond").toBe(DIAMOND_HEX);
    expect(session.state().demoRoute).toBeNull();
    const places = record(session, (s) => s.player, samePlace);
    const stirs = record(session, (s) => s.stirring, (a, b) => a === b);

    await session.simulateWalk();

    expect(places, "one tap walks the whole route, in order").toEqual(pathOf(DEFAULT_WALK.track));
    expect(clock.now(), "about 30 s").toBeGreaterThanOrEqual(27_000);
    expect(clock.now(), "about 30 s").toBeLessThanOrEqual(33_000);
    expect(stirs, "the walk ends in the Cathedral's stir, and nothing stirs on the way").toEqual([null, CATHEDRAL_HEX]);
    expect(session.place()).toEqual({ h3: CATHEDRAL_HEX, simulated: true });
    expectStirOpensAr(session);
  });

  test("The explored seed (#396/#484) leaves every hex on that route fogged, except the Diamond start hex, so the walk reveals at least 4 new hexes one by one; the seed still reads 20–25% of Sheffield", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const [start, ...onTheWay] = WALK_CELLS;
    expect(start).toBe(DIAMOND_HEX);
    expect(SEED, "the Diamond is explored").toContain(start);
    expect(onTheWay.filter((cell) => SEED.includes(cell)), "every other hex on the route is fogged").toEqual([]);
    expect(onTheWay.length).toBeGreaterThanOrEqual(4);
    expect(cityCompletion(new Set(SEED), SHEFFIELD).label).toMatch(/^2[0-5]%$/);

    const session = appSession();
    await session.load();
    const revealed = record(session, (s) => s.revealed, (a, b) => a.size === b.size);
    await session.simulateWalk();

    const added = revealed.slice(1).map((cells, i) => [...cells].filter((cell) => !revealed[i].has(cell)));
    expect(added, "each step reveals one hex, in the route's order").toEqual(onTheWay.map((cell) => [cell]));
  });

  test("Debug has \"Reset the walk\": it re-fogs only the hexes the walk revealed and puts the player back at the Diamond, keeping the rest of the seed and anything else revealed, so the walk can run again without clearing the app", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const saved = new Map<string, string>();
    const session = appSession({ store: memoryStore(saved) });
    expect(ELSEWHERE, "a fogged board hex off the route").toBeDefined();
    await session.revealBoard([ELSEWHERE!]);
    await session.simulateWalk();
    expect(session.state().stirring).toBe(CATHEDRAL_HEX);
    session.answerStir();

    await session.resetWalk();

    const before = [...SEED, ELSEWHERE!].sort();
    expect([...session.state().revealed].sort(), "the seed and anything else revealed stay").toEqual(before);
    expect(session.state().player, "back at the Diamond").toEqual(pathOf(DEFAULT_WALK.track)[0]);
    expect(session.state().stirring).toBeNull();
    const relaunched = appSession({ store: memoryStore(saved) });
    await relaunched.load();
    expect([...relaunched.state().revealed].sort(), "saved on the phone").toEqual(before);

    await session.simulateWalk();
    expect(session.state().stirring, "the walk runs again to the Cathedral").toBe(CATHEDRAL_HEX);
    expect([...session.state().revealed].sort(), "revealing the route again").toEqual([...new Set([...before, ...WALK_CELLS])].sort());
  });
});
