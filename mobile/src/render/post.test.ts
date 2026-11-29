import { describe, expect, it } from "vitest";
import { artPixelSize, colourId, gridOrigin, idColour, POST_DEFAULTS, snapToArtPixel } from "./post";

// A Galaxy S24: 360 dp across at 3 device pixels per dp, where the map draws a board pixel 2 device pixels wide and
// a hex is 128 board pixels across (MAP-STYLE.md rule 9).
const RATIO = 3;
const HEX = (128 * 2) / RATIO;

describe("post-process parameters (#241)", () => {
  it("by default a hex reads at 128 art pixels across, each a whole number of device pixels", () => {
    expect(POST_DEFAULTS.artPixelsPerHex).toBe(128);
    const pixel = artPixelSize(HEX, RATIO);
    expect(pixel * RATIO).toBeCloseTo(2, 9);
    expect(HEX / pixel).toBeCloseTo(128, 6);
    expect(artPixelSize(400 / 2.625, 2.625) * 2.625).toBeCloseTo(3, 9);
    expect(artPixelSize(10, RATIO) * RATIO).toBeCloseTo(1, 9);
  });

  it("anchors the art-pixel grid in the world: the board's origin stays on a grid corner however far it pans", () => {
    const pixel = artPixelSize(HEX, RATIO);
    for (const pan of [-17, -16, -15, -1, 0, 1, 2, 31, 32, 33, 1000]) {
      const anchor = { x: 40 / RATIO + pan / RATIO, y: -7 / RATIO - pan / RATIO };
      const [ox, oy] = gridOrigin(anchor, pixel, RATIO);
      for (const [origin, at] of [
        [ox, anchor.x],
        [oy, anchor.y],
      ]) {
        expect(origin).toBeGreaterThanOrEqual(0);
        expect(origin).toBeLessThan(2);
        expect((((Math.round(at * RATIO) - origin) % 2) + 2) % 2).toBe(0);
      }
    }
  });

  it("snaps the camera to whole art pixels, so the grid stays put while the board pans and the shader's uniforms don't change", () => {
    const pixel = artPixelSize(HEX, RATIO);
    for (const value of [-12.9, -0.2, 0, 0.4, 10.4, 99.99, 250.5]) {
      const snapped = snapToArtPixel(value, pixel, RATIO);
      expect(Math.abs(snapped - value)).toBeLessThanOrEqual(pixel / 2 + 1e-9);
      expect(gridOrigin({ x: snapped, y: snapped }, pixel, RATIO)).toEqual([0, 0]);
    }
  });

  it("packs an object's ID as its 24-bit RGB colour in the ID layer and back, the ground as 0", () => {
    expect(idColour(0)).toEqual([0, 0, 0]);
    expect(idColour(0x123456)).toEqual([0x12, 0x34, 0x56]);
    for (const id of [0, 1, 255, 256, 65_535, 0xabcdef, 0xffffff]) expect(colourId(idColour(id))).toBe(id);
    expect(() => idColour(0x1000000)).toThrow();
  });
});
