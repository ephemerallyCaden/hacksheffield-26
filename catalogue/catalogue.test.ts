import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { ItemCategory } from "../contracts/item-category";
import { LocalCatalogue } from "../contracts/local-catalogue";
import { parseCatalogue } from "@/server/catalogue";

const raw: unknown = JSON.parse(readFileSync(path.join(process.cwd(), "catalogue", "locals.v1.json"), "utf8"));

describe("shipped catalogue", () => {
  test("validates against LocalCatalogue, every id is unique, and every species' family has a family entry", () => {
    expect(LocalCatalogue.safeParse(raw).success).toBe(true);
    const catalogue = parseCatalogue(raw);

    const ids = catalogue.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);

    const families = catalogue.filter((entry) => entry.kind === "family").map((entry) => entry.family);
    const species = catalogue.filter((entry) => entry.kind === "species");
    expect(species.length).toBeGreaterThan(0);
    for (const entry of species) expect(families, `${entry.id} names family ${entry.family}`).toContain(entry.family);
  });

  test("has exactly one family entry for each of the 22 ItemCategory values, each with 2–3 loot items, and families without their own model use the shared fallback model", () => {
    const catalogue = parseCatalogue(raw);
    const families = catalogue.filter((entry) => entry.kind === "family");
    for (const category of ItemCategory.options) {
      expect(families.filter((entry) => entry.family === category), category).toHaveLength(1);
    }
    expect(families).toHaveLength(ItemCategory.options.length);

    const lootIds = families.flatMap((entry) => entry.loot.map((item) => item.id));
    expect(new Set(lootIds).size, "loot ids are unique").toBe(lootIds.length);
    for (const entry of families) {
      expect(entry.loot.length, `${entry.id} loot`).toBeGreaterThanOrEqual(2);
      expect(entry.loot.length, `${entry.id} loot`).toBeLessThanOrEqual(3);
      expect(entry.model, `${entry.id} model`).toBe("family-fallback");
      for (const item of entry.loot) expect(item.icon, `${item.id} icon`).toBe(`icons/${item.id}.png`);
    }
  });
});
