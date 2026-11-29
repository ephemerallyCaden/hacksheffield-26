import { describe, expect, it } from "vitest";
import { artLayer, artPixelSize, colourId, gridOrigin, idColour, POST_DEFAULTS, snapToArtPixel } from "./post";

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

// The world layer at art-pixel resolution, for the map's memory (APK 4: about 151 MB of GL on a cold map): a phone at
// 1080 × 2340, 360 × 780 dp at 3 device pixels per dp.
const PHONE = { width: 360, height: 780 };

/** Where the full-resolution pass put device pixel `d` (one axis): its block, and where it sampled the world for it. */
function fullPass(d: number, origin: number, pixel: number) {
  const block = Math.floor((d - origin) / pixel);
  return { block, sample: Math.floor(origin + (block + 0.5) * pixel) + 0.5 };
}

describe("the world layer at art-pixel resolution", () => {
  it("covers the screen at one layer pixel per art pixel: at 3 device pixels an art pixel a 1080 × 2340 screen is a 360 × 780 layer, 361 × 781 with the grid off its corner, about a ninth of the pixels", () => {
    expect(artLayer(PHONE, { x: 0, y: 0 }, 1, RATIO)).toMatchObject({ pixel: 3, size: [360, 780] });
    const offset = artLayer(PHONE, { x: 1 / RATIO, y: 2 / RATIO }, 1, RATIO);
    expect(offset.size).toEqual([361, 781]);
    expect((offset.size[0] * offset.size[1]) / (1080 * 2340)).toBeLessThan(1 / 9 + 0.002);
    // A board pixel 2 device pixels wide: about a quarter.
    expect(artLayer(PHONE, { x: 0, y: 0 }, 2 / RATIO, RATIO).size).toEqual([540, 1170]);
  });

  it("shows each device pixel the block the full-resolution pass put it in, sampled where that pass sampled it, for odd and even art pixels and wherever the board has panned", () => {
    for (const devicePixels of [2, 3]) {
      const pixelSize = devicePixels / RATIO;
      for (const pan of [0, 1, 2, 5, -4]) {
        const anchor = { x: pan / RATIO, y: (7 - pan) / RATIO };
        const [ox, oy] = gridOrigin(anchor, pixelSize, RATIO);
        const { pixel, size, toLayer, toScreen } = artLayer(PHONE, anchor, pixelSize, RATIO);
        expect(pixel).toBe(devicePixels);
        for (const [axis, origin, screen] of [
          [0, ox, PHONE.width * RATIO],
          [1, oy, PHONE.height * RATIO],
        ] as const) {
          for (let d = 0; d < screen; d++) {
            // The layer pixel over device pixel d, and the world point (in device pixels) its centre samples.
            const u = Math.floor((d + 0.5 - toScreen.translate[axis]) / toScreen.scale);
            const sampled = ((u + 0.5 - toLayer.translate[axis]) / toLayer.scale) * RATIO;
            const full = fullPass(d, origin, devicePixels);
            expect(u, `device pixel ${d}`).toBeGreaterThanOrEqual(0);
            expect(u, `device pixel ${d}`).toBeLessThan(size[axis]);
            expect(toScreen.translate[axis] + u * toScreen.scale, `device pixel ${d}'s block`).toBe(origin + full.block * devicePixels);
            expect(sampled, `device pixel ${d}'s sample`).toBeCloseTo(full.sample, 9);
          }
        }
      }
    }
  });

  it("keeps the fog's noise on the board: a block's place from the board's origin is the full-resolution pass's", () => {
    const pixelSize = 1;
    for (const pan of [0, 1, 2, 31, -10]) {
      const anchor = { x: (40 + pan) / RATIO, y: (-7 - pan) / RATIO };
      const [ox, oy] = gridOrigin(anchor, pixelSize, RATIO);
      const { boardCell, toScreen } = artLayer(PHONE, anchor, pixelSize, RATIO);
      // PixelInk's full-resolution boardCell: the board's origin in blocks from the grid's corner.
      const fullCell = [Math.round((anchor.x * RATIO - ox) / 3), Math.round((anchor.y * RATIO - oy) / 3)];
      for (const [axis, origin] of [
        [0, ox],
        [1, oy],
      ] as const) {
        for (const d of [0, 1, 2, 3, 100, 1079]) {
          const u = Math.floor((d + 0.5 - toScreen.translate[axis]) / toScreen.scale);
          expect(u - boardCell[axis], `device pixel ${d}`).toBe(fullPass(d, origin, 3).block - fullCell[axis]);
        }
      }
    }
  });
});
