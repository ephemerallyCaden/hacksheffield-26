import { cellToLatLng, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { PublicProfile } from "../../../contracts/public-profile";
import strollerJson from "../../../fixtures/public-profile/4e555430-6c8b-4956-a8ba-2ec87b3e2e33.v1.json";
import { areaMap, CITY_CENTRE, type CanvasPoint } from "./area-map";

/** SteelCityStroller: 13 res-7 areas, two of them named districts, one of which (The Cathedral) holds the city centre. */
const STROLLER = PublicProfile.parse(strollerJson);
const SIZE = { width: 320, height: 240 };
const CENTRE_CELL = latLngToCell(CITY_CENTRE.lat, CITY_CENTRE.lng, 7);

const distance = (a: CanvasPoint, b: CanvasPoint) => Math.hypot(a.x - b.x, a.y - b.y);

describe("a player's area map (#371)", () => {
  it("projects each res-7 area to a hex outline of canvas points around the city centre, north up, over the Sheffield outline, with each area's finds and the named districts' names", () => {
    const map = areaMap(STROLLER.areas, SIZE);

    expect(map.areas.map((area) => [area.h3, area.finds, area.name])).toEqual(STROLLER.areas.map((area) => [area.h3, area.finds, area.name]));
    expect(map.areas.flatMap((area) => (area.name ? [area.name] : []))).toEqual(["Weston Park and the Diamond", "The Cathedral"]);

    for (const area of map.areas) {
      expect(area.outline).toHaveLength(6);
      for (const point of [...area.outline, area.centre]) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(SIZE.width);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(SIZE.height);
      }
    }

    // The city centre is the middle of the canvas: inside the hex of the area that holds it.
    const middle = { x: SIZE.width / 2, y: SIZE.height / 2 };
    const central = map.areas.find((area) => area.h3 === CENTRE_CELL);
    if (!central) throw new Error(`no area holds the city centre (${CENTRE_CELL})`);
    const radius = Math.min(...central.outline.map((point) => distance(point, central.centre)));
    expect(distance(central.centre, middle)).toBeLessThan(radius);

    // North is up and east is right.
    for (const [i, a] of map.areas.entries()) {
      for (const b of map.areas.slice(i + 1)) {
        const [latA, lngA] = cellToLatLng(a.h3);
        const [latB, lngB] = cellToLatLng(b.h3);
        expect(Math.sign(b.centre.y - a.centre.y)).toBe(-Math.sign(latB - latA));
        expect(Math.sign(b.centre.x - a.centre.x)).toBe(Math.sign(lngB - lngA));
      }
    }

    // The Sheffield outline is drawn on the same projection, round every area.
    const city = map.city.flat();
    expect(map.city.length).toBeGreaterThan(0);
    expect(city.length).toBeGreaterThan(100);
    const centres = map.areas.map((area) => area.centre);
    expect(Math.min(...city.map((p) => p.x))).toBeLessThan(Math.min(...centres.map((p) => p.x)));
    expect(Math.max(...city.map((p) => p.x))).toBeGreaterThan(Math.max(...centres.map((p) => p.x)));
    expect(Math.min(...city.map((p) => p.y))).toBeLessThan(Math.min(...centres.map((p) => p.y)));
    expect(Math.max(...city.map((p) => p.y))).toBeGreaterThan(Math.max(...centres.map((p) => p.y)));
  });
});
