import { describe, expect, it } from "vitest";
import tiles from "../../assets/map/tiles.json";
import { defaultZoom, pinchZoom, zoomAbout } from "./camera";

const HEX = { column: tiles.board.column };
/** How many hexes span `width` dp at `zoom`. */
const across = (width: number, zoom: number) => width / (HEX.column * zoom);

describe("the map's camera (#344)", () => {
  it("opens zoomed so about 4 hexes span a 360 dp phone (#386), and a pinch zooms within bounds", () => {
    const zoom = defaultZoom(360, HEX);
    expect(across(360, zoom)).toBeGreaterThanOrEqual(3.5);
    expect(across(360, zoom)).toBeLessThanOrEqual(4.5);

    expect(pinchZoom(zoom, 100, 150, 360, HEX)).toBeCloseTo(zoom * 1.5);
    expect(across(360, pinchZoom(zoom, 100, 10_000, 360, HEX))).toBeGreaterThanOrEqual(2);
    expect(across(360, pinchZoom(zoom, 10_000, 100, 360, HEX))).toBeLessThanOrEqual(16);
  });

  it("zooms about the pinch's midpoint: the board point under the fingers stays put (#386)", () => {
    const camera = { x: 1000, y: 500 };
    const focus = { x: 60, y: -120 };
    const [from, to] = [0.25, 0.5];
    const under = (at: { x: number; y: number }, zoom: number) => ({ x: at.x + focus.x / zoom, y: at.y + focus.y / zoom });
    const after = zoomAbout(camera, focus, from, to);
    expect(under(after, to).x).toBeCloseTo(under(camera, from).x);
    expect(under(after, to).y).toBeCloseTo(under(camera, from).y);
  });
});
