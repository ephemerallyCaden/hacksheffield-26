import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

it("lists exactly the catalogue card sprites with PNGs, in catalogue order", () => {
  const directory = new URL("../../mobile/assets/sprites/", import.meta.url);
  const catalogue: { sprite: string }[] = JSON.parse(
    readFileSync(new URL("../../catalogue/locals.v1.json", import.meta.url), "utf8"),
  );
  const files = new Set(readdirSync(directory));
  const expected = [...new Set(catalogue.map(({ sprite }) => sprite))]
    .filter((sprite) => files.has(`${sprite}.png`))
    .map((sprite) => [sprite, `./${sprite}.png`]);

  const index = readFileSync(new URL("index.ts", directory), "utf8");
  const imports = [...index.matchAll(/"([^"]+)": require\("([^"]+)"\)/g)];
  expect(imports.map(([, sprite, source]) => [sprite, source])).toEqual(expected);
  expect(index.match(/\brequire\(/g)).toHaveLength(expected.length);
});
