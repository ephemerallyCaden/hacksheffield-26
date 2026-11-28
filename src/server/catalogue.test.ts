import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { LocalCatalogue } from "../../contracts/local-catalogue";
import { loadCatalogue, parseCatalogue } from "@/server/catalogue";

const raw: unknown = JSON.parse(readFileSync(path.join(process.cwd(), "catalogue", "locals.v1.json"), "utf8"));

const family = (id: "street-furniture" | "oddity" | "flower-plant") => ({
  id,
  kind: "family",
  name: `${id} family`,
  family: id,
  model: "family-fallback",
  sprite: id,
  lore: "A short bit of lore.",
  matchHint: "things of this kind",
  loot: [{ id: `${id}-loot`, name: "Loot", icon: "icons/loot.png" }],
});

const species = (id: string, familyId: "street-furniture" | "oddity" | "flower-plant") => ({
  id,
  kind: "species",
  name: `${id} species`,
  family: familyId,
  model: id,
  sprite: id,
  lore: "A short bit of lore.",
  matchHint: "a specific thing",
});

describe("loadCatalogue", () => {
  test("returns the parsed catalogue/locals.v1.json, typed as LocalCatalogue", async () => {
    const catalogue: LocalCatalogue = await loadCatalogue();
    expect(catalogue).toEqual(LocalCatalogue.parse(raw));
    expect(catalogue.map((entry) => entry.id)).toContain("traffic-cone");
  });
});

describe("parseCatalogue", () => {
  test("throws naming the id when a species names a family with no entry, or two entries share an id", () => {
    const orphan = [family("street-furniture"), species("lonely-fern", "flower-plant")];
    expect(() => parseCatalogue(orphan)).toThrow(/lonely-fern/);

    const duplicate = [family("street-furniture"), species("twin-cone", "street-furniture"), species("twin-cone", "street-furniture")];
    expect(() => parseCatalogue(duplicate)).toThrow(/twin-cone/);
  });
});
