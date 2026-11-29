import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import economy from "../../catalogue/economy.v1.json";
import player from "../../mobile/assets/sprites/player-sprites.json";

type Palette = Record<string, string>;
type Design = (canvas: unknown) => void;

const require = createRequire(import.meta.url);
const { ITEM_ICON_SIZE, cosmeticPalette, itemIconPng } = require("./items.mjs") as {
  ITEM_ICON_SIZE: number;
  cosmeticPalette: (style: unknown, mapStyle: unknown) => Palette;
  itemIconPng: (palette: Palette, design: Design, options: { frame: number; supersample: number }) => Buffer;
};
const { COSMETICS } = require("./cosmetics.mjs") as { COSMETICS: Record<string, Design> };
const { loadStyle } = require("../creatures/style.mjs") as { loadStyle: (file: string) => { sprites: { supersample: number } } };
const { loadMapStyle } = require("../map/style.mjs") as { loadMapStyle: (file: string) => unknown };

const directory = new URL("../../mobile/assets/icons/cosmetics/", import.meta.url);
const asset = (sprite: string) => new URL(`${sprite}.png`, directory);

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(file: URL): number[] {
  const bytes = readFileSync(file);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("the shop's item icons (#440)", () => {
  it("maps every catalogue cosmetic to its own item icon, a square PNG framed for the shop row", () => {
    const indexFile = new URL("index.ts", directory);
    const index = existsSync(indexFile) ? readFileSync(indexFile, "utf8") : "";
    const requires = [...index.matchAll(/"([^"]+)": require\("([^"]+)"\)/g)].map(([, sprite, source]) => [sprite, source]);
    expect(requires).toEqual(economy.cosmetics.map(({ sprite }) => [sprite, `./${sprite}.png`]));
    expect(index.match(/\brequire\(/g)?.length).toBe(economy.cosmetics.length);

    const shipped = economy.cosmetics.map(({ sprite }) => [sprite, existsSync(asset(sprite)) ? pngSize(asset(sprite)) : "missing"]);
    expect(shipped).toEqual(economy.cosmetics.map(({ sprite }) => [sprite, [ITEM_ICON_SIZE, ITEM_ICON_SIZE]]));
  });

  it.each(economy.cosmetics.map(({ sprite }) => sprite))("rebuilds the %s icon byte-identically from its worn sprite's art", (sprite) => {
    const style = loadStyle(fileURLToPath(new URL("../../design/creatures/style.json", import.meta.url)));
    const palette = cosmeticPalette(style, loadMapStyle(fileURLToPath(new URL("../../design/map/map-style.json", import.meta.url))));
    const design = COSMETICS[sprite];
    expect(design, `tools/icons/cosmetics.mjs has a design for ${sprite}`).toBeDefined();
    const png = itemIconPng(palette, design!, { frame: player.size[0]!, supersample: style.sprites.supersample });
    expect(existsSync(asset(sprite)) && Buffer.compare(png, readFileSync(asset(sprite))) === 0).toBe(true);
  });
});
