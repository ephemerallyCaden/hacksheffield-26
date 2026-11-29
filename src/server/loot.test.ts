import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { LocalCatalogue } from "../../contracts/local-catalogue";
import { rollLoot } from "@/server/loot";

const catalogue = LocalCatalogue.parse(
  JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "catalogue", "locals.v1.json"), "utf8")),
);

describe("rollLoot", () => {
  test("Given a player's first Local of a family, when loot is rolled, then the drop is that family's badge", () => {
    const loot = rollLoot({ catalogue, family: "street-furniture", metFamilies: ["oddity"] });
    expect(loot).toEqual([{ kind: "badge", id: "street-furniture-badge", name: "Kerbkin Badge" }]);
  });

  test("Given a second Local of the same family, then nothing drops", () => {
    expect(rollLoot({ catalogue, family: "street-furniture", metFamilies: ["street-furniture"] })).toEqual([]);
  });
});
