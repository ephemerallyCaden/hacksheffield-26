import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { LocalCatalogue } from "../../contracts/local-catalogue";
import { rollLoot } from "@/server/loot";

const catalogue = LocalCatalogue.parse(
  JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "catalogue", "locals.v1.json"), "utf8")),
);
const KERBKIN_ITEMS = ["hi-vis-sash", "lamp-oil", "bollard-cap"];
const SEEDS = [0, 1, 2, 3, 7, 42, 1234, 99999];

describe("rollLoot", () => {
  test("Given a player's first Local of a family, when loot is rolled, then the drop includes that family's badge", () => {
    const loot = rollLoot({ catalogue, family: "street-furniture", metFamilies: ["oddity"], seed: 42 });
    expect(loot).toContainEqual({ kind: "badge", id: "street-furniture-badge", name: "Kerbkin Badge" });
  });

  test("Given a second Local of the same family, then no badge is dropped", () => {
    const loot = rollLoot({ catalogue, family: "street-furniture", metFamilies: ["street-furniture"], seed: 42 });
    expect(loot.filter((drop) => drop.kind === "badge")).toEqual([]);
    expect(loot.length).toBeGreaterThan(0);
  });

  test("Every new Local drops 1–2 items from its family's loot list", () => {
    for (const seed of SEEDS) {
      for (const metFamilies of [[], ["street-furniture" as const]]) {
        const items = rollLoot({ catalogue, family: "street-furniture", metFamilies, seed }).filter(
          (drop) => drop.kind === "item",
        );
        expect(items.length).toBeGreaterThanOrEqual(1);
        expect(items.length).toBeLessThanOrEqual(2);
        for (const item of items) expect(KERBKIN_ITEMS).toContain(item.id);
      }
    }
  });

  test("Given the same seed and inputs, the function returns the same loot", () => {
    for (const seed of SEEDS) {
      const input = { catalogue, family: "flower-plant" as const, metFamilies: [], seed };
      expect(rollLoot(input)).toEqual(rollLoot({ ...input }));
    }
  });
});
