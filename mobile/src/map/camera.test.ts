import { describe, expect, it } from "vitest";
import tiles from "../../assets/map/tiles.json";
import { defaultZoom, pinchZoom } from "./camera";

const HEX = { column: tiles.board.column };
/** How many hexes span `width` dp at `zoom`. */
const across = (width: number, zoom: number) => width / (HEX.column * zoom);

describe("the map's camera (#344)", () => {
  it("opens zoomed so about 5 to 7 hexes span a 360 dp phone, and a pinch zooms within bounds", () => {
    const zoom = defaultZoom(360, HEX);
    expect(across(360, zoom)).toBeGreaterThanOrEqual(5);
    expect(across(360, zoom)).toBeLessThanOrEqual(7);

    expect(pinchZoom(zoom, 100, 150, 360, HEX)).toBeCloseTo(zoom * 1.5);
    expect(across(360, pinchZoom(zoom, 100, 10_000, 360, HEX))).toBeGreaterThanOrEqual(2);
    expect(across(360, pinchZoom(zoom, 10_000, 100, 360, HEX))).toBeLessThanOrEqual(16);
  });
});
