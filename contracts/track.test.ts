import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { latLngToCell } from "h3-js";
import { describe, expect, test } from "vitest";
import { FIXTURE_CONTRACTS } from "./registry";
import { DemoTrack } from "./track";

const DEMO_WALK = path.join(import.meta.dirname, "..", "fixtures", "tracks", "demo-walk.json");

// design/map/DEMO-AREA.md → Simulated walk, waypoints 1–9 (Weston Park → the Diamond).
const WAYPOINTS: ReadonlyArray<[number, number]> = [
  [53.38264, -1.49],
  [53.38267, -1.48955],
  [53.38306, -1.48982],
  [53.38322, -1.4881],
  [53.38321, -1.48767],
  [53.38258, -1.48432],
  [53.38207, -1.48343],
  [53.38188, -1.48356],
  [53.38195, -1.48218],
];

function loadDemoWalk(): DemoTrack {
  expect(existsSync(DEMO_WALK), "fixtures/tracks/demo-walk.json").toBe(true);
  return DemoTrack.parse(JSON.parse(readFileSync(DEMO_WALK, "utf8")));
}

/** Metres from (lat, lng) to the nearest point of the waypoint polyline (local equirectangular projection). */
function metresFromRoute(lat: number, lng: number): number {
  const toXY = ([la, ln]: readonly [number, number]) => [
    ln * 111_320 * Math.cos((53.382 * Math.PI) / 180),
    la * 110_574,
  ];
  const [px, py] = toXY([lat, lng]);
  let best = Infinity;
  for (let i = 0; i < WAYPOINTS.length - 1; i++) {
    const [ax, ay] = toXY(WAYPOINTS[i]);
    const [bx, by] = toXY(WAYPOINTS[i + 1]);
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

describe("DemoTrack", () => {
  test("DemoTrack is a contract of positions (offset in ms, lat, lng; at least 2; offsets strictly increasing), registered in contracts/registry.ts with fixtures/tracks/demo-walk.json", () => {
    const a = { offsetMs: 0, lat: 53.38264, lng: -1.49 };
    const b = { offsetMs: 2000, lat: 53.38267, lng: -1.48955 };
    expect(DemoTrack.safeParse([a, b]).success).toBe(true);

    expect(DemoTrack.safeParse([a]).success, "one position").toBe(false);
    expect(DemoTrack.safeParse([]).success, "no positions").toBe(false);
    expect(DemoTrack.safeParse([a, { ...b, offsetMs: 0 }]).success, "equal offsets").toBe(false);
    expect(DemoTrack.safeParse([b, { ...a, offsetMs: 1000 }]).success, "decreasing offsets").toBe(false);
    expect(DemoTrack.safeParse([a, { ...b, lat: "53.38" }]).success, "non-numeric lat").toBe(false);

    expect(FIXTURE_CONTRACTS).toContainEqual({ dir: "tracks", schema: DemoTrack });
    expect(loadDemoWalk().length).toBeGreaterThanOrEqual(2);
  });

  test("fixtures/tracks/demo-walk.json follows waypoints 1–9 of DEMO-AREA.md, a position every ~2 s over ~30 s", () => {
    const track = loadDemoWalk();
    const first = track[0];
    const last = track[track.length - 1];

    expect(first.offsetMs).toBe(0);
    expect(last.offsetMs).toBeGreaterThanOrEqual(25_000);
    expect(last.offsetMs).toBeLessThanOrEqual(35_000);
    for (let i = 1; i < track.length; i++) {
      const gap = track[i].offsetMs - track[i - 1].offsetMs;
      expect(gap, `gap before position ${i}`).toBeGreaterThanOrEqual(1500);
      expect(gap, `gap before position ${i}`).toBeLessThanOrEqual(2500);
    }

    expect(first.lat).toBeCloseTo(WAYPOINTS[0][0], 5);
    expect(first.lng).toBeCloseTo(WAYPOINTS[0][1], 5);
    expect(last.lat).toBeCloseTo(WAYPOINTS[8][0], 5);
    expect(last.lng).toBeCloseTo(WAYPOINTS[8][1], 5);
    track.forEach(({ lat, lng }, i) => {
      expect(metresFromRoute(lat, lng), `position ${i} is off the waypoint route`).toBeLessThan(10);
    });
  });

  test("the demo walk starts in Weston Park's hex, passes through 8919420cbbbffff and 8919420cba3ffff, and ends in the Diamond's hex", () => {
    const cells = loadDemoWalk().map(({ lat, lng }) => latLngToCell(lat, lng, 9));

    expect(cells[0]).toBe("8919420cbabffff");
    expect(cells[cells.length - 1]).toBe("8919420cbb7ffff");
    expect(cells).toContain("8919420cbbbffff");
    expect(cells).toContain("8919420cba3ffff");
  });
});
