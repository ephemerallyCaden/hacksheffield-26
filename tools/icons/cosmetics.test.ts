import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import economy from "../../catalogue/economy.v1.json";
import player from "../../mobile/assets/sprites/player-sprites.json";

const directory = new URL("../../mobile/assets/sprites/cosmetics/", import.meta.url);

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(file: URL): number[] {
  const bytes = readFileSync(file);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

it("ships a PNG for every cosmetic in the catalogue, at the player sprite's frame size", () => {
  const shipped = economy.cosmetics.map(({ sprite }) => {
    const file = new URL(`${sprite}.png`, directory);
    return [sprite, existsSync(file) ? pngSize(file) : "missing"];
  });
  expect(shipped).toEqual(economy.cosmetics.map(({ sprite }) => [sprite, player.size]));
});

it("maps every cosmetic's sprite to its PNG with a static require, for the shop", () => {
  const index = readFileSync(new URL("index.ts", directory), "utf8");
  const requires = [...index.matchAll(/"([^"]+)": \{ source: require\("([^"]+)"\)/g)].map(([, sprite, source]) => [sprite, source]);
  expect(requires).toEqual(economy.cosmetics.map(({ sprite }) => [sprite, `./${sprite}.png`]));
  expect(index.match(/\brequire\(/g)).toHaveLength(economy.cosmetics.length);
});
