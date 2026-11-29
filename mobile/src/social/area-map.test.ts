import { cellToLatLng, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { PublicProfile } from "../../../contracts/public-profile";
import strollerJson from "../../../fixtures/public-profile/4e555430-6c8b-4956-a8ba-2ec87b3e2e33.v1.json";
import { areaMap, clampCamera, panBy, project, ukCamera, type CanvasPoint } from "./area-map";

/** SteelCityStroller: res-7 areas round Sheffield, two of them named districts, and clusters round other cities. */
const STROLLER = PublicProfile.parse(strollerJson);
const SIZE = { width: 360, height: 420 };
const inside = ({ x, y }: CanvasPoint) => x >= 0 && x <= SIZE.width && y >= 0 && y <= SIZE.height;
const kmAcross = (scale: number) => SIZE.width / scale;
const NEW_YORK = { h3: latLngToCell(40.7128, -74.006, 7), finds: 1 };

describe("a player's area map (#371, #451)", () => {
  it("projects each res-7 area to a hex outline, north up and east right, with its finds and names, over the UK and Ireland's coast", () => {
    const camera = ukCamera(SIZE);
    const map = areaMap(STROLLER.areas, SIZE, camera);

    expect(map.areas.map((area) => [area.h3, area.finds, area.name])).toEqual(STROLLER.areas.map((area) => [area.h3, area.finds, area.name]));
    expect(map.areas.flatMap((area) => (area.name ? [area.name] : []))).toEqual(["Weston Park and the Diamond", "The Cathedral"]);
    for (const area of map.areas) expect(area.outline).toHaveLength(6);

    for (const [i, a] of map.areas.entries()) {
      for (const b of map.areas.slice(i + 1)) {
        const [latA, lngA] = cellToLatLng(a.h3);
        const [latB, lngB] = cellToLatLng(b.h3);
        expect(Math.sign(b.centre.y - a.centre.y)).toBe(-Math.sign(latB - latA));
        expect(Math.sign(b.centre.x - a.centre.x)).toBe(Math.sign(lngB - lngA));
      }
    }

    // The coast is drawn on the same projection, and the UK and Ireland's cities all fall on the canvas.
    expect(map.coast.length).toBeGreaterThan(10);
    for (const [lat, lng] of [
      [53.3811, -1.4701],
      [51.5072, -0.1276],
      [55.9533, -3.1883],
      [54.5973, -5.9301],
      [53.3498, -6.2603],
      [58.97, -2.96],
    ]) {
      expect(inside(project(lat!, lng!, camera, SIZE)), `${lat}, ${lng}`).toBe(true);
    }
  });

  it("drags and pinches within bounds, from a city's streets out to Western Europe, never off the map unless the player went there", () => {
    const camera = ukCamera(SIZE);
    const closest = clampCamera({ ...camera, scale: 1e6 }, SIZE, []);
    expect(kmAcross(closest.scale)).toBeGreaterThanOrEqual(15);
    expect(kmAcross(closest.scale)).toBeLessThanOrEqual(40);
    const widest = clampCamera({ ...camera, scale: 1e-6 }, SIZE, []);
    expect(kmAcross(widest.scale)).toBeGreaterThanOrEqual(2000);
    expect(kmAcross(widest.scale)).toBeLessThanOrEqual(4000);

    const lost = clampCamera({ lat: 0, lng: -100, scale: camera.scale }, SIZE, []);
    expect(lost.lat).toBeGreaterThan(35);
    expect(lost.lng).toBeGreaterThan(-15);
    const visiting = clampCamera({ lat: 40.7, lng: -74, scale: camera.scale }, SIZE, [NEW_YORK]);
    expect(visiting.lng).toBeCloseTo(-74, 0);

    expect(panBy(camera, 100, 0).lng).toBeLessThan(camera.lng);
    expect(panBy(camera, 0, 100).lat).toBeGreaterThan(camera.lat);
  });

  it("draws every area at least 6 dp across, even zoomed out to Western Europe", () => {
    const widest = clampCamera({ ...ukCamera(SIZE), scale: 1e-6 }, SIZE, []);
    for (const area of areaMap(STROLLER.areas, SIZE, widest).areas) {
      const xs = area.outline.map(({ x }) => x);
      expect(Math.max(...xs) - Math.min(...xs), area.h3).toBeGreaterThanOrEqual(6);
    }
  });
});
