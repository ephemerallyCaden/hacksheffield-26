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

  // The families whose creature models #10 builds; publish writes `<id>.glb` for each.
  const FAMILIES_WITH_OWN_MODEL = ["street-furniture", "oddity", "flower-plant"];

  test("each family entry's model and sprite are its own id (the family id), not a shared family-fallback", () => {
    const families = parseCatalogue(raw).filter((entry) => entry.kind === "family");
    for (const id of FAMILIES_WITH_OWN_MODEL) {
      const entry = families.find((family) => family.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.family, `${id} family`).toBe(id);
      expect(entry?.model, `${id} model`).toBe(id);
    }
    for (const entry of families) {
      expect(entry.id, `${entry.id} id`).toBe(entry.family);
      expect(entry.sprite, `${entry.id} sprite`).toBe(entry.id);
    }
  });

  test("no two family entries share a model", () => {
    const models = parseCatalogue(raw)
      .filter((entry) => entry.kind === "family")
      .map((entry) => entry.model)
      .filter((model) => model !== "family-fallback");
    expect(models.length).toBeGreaterThan(1);
    expect(new Set(models).size, `family models: ${models.join(", ")}`).toBe(models.length);
  });

  test("has exactly one family entry for each of the 22 ItemCategory values, and families without their own model use the shared fallback model", () => {
    const catalogue = parseCatalogue(raw);
    const families = catalogue.filter((entry) => entry.kind === "family");
    for (const category of ItemCategory.options) {
      expect(families.filter((entry) => entry.family === category), category).toHaveLength(1);
    }
    expect(families).toHaveLength(ItemCategory.options.length);

    for (const entry of families) {
      if (!FAMILIES_WITH_OWN_MODEL.includes(entry.id)) {
        expect(entry.model, `${entry.id} model`).toBe("family-fallback");
      }
    }
  });

  test("LocalCatalogue family entries no longer carry a loot list, and catalogue/locals.v1.json drops them", () => {
    const entries = raw as Array<Record<string, unknown>>;
    const families = entries.filter((entry) => entry.kind === "family");
    expect(families.length).toBeGreaterThan(0);
    for (const family of families) expect(Object.keys(family), `${String(family.id)} has no loot`).not.toContain("loot");

    const withLoot = entries.map((entry) =>
      entry.kind === "family" ? { ...entry, loot: [{ id: "hi-vis-sash", name: "Hi-Vis Sash", icon: "icons/hi-vis-sash.png" }] } : entry,
    );
    expect(LocalCatalogue.safeParse(withLoot).success, "a family entry with loot fails").toBe(false);
  });
});
