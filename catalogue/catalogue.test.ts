import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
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

  test("each family entry's model and sprite are its own id (the family id), not a shared family-fallback", () => {
    const families = parseCatalogue(raw).filter((entry) => entry.kind === "family");
    expect(families.map((entry) => entry.family).sort()).toEqual(["flower-plant", "oddity", "street-furniture"]);
    for (const entry of families) {
      expect(entry.id, `${entry.id} id`).toBe(entry.family);
      expect(entry.model, `${entry.id} model`).toBe(entry.id);
      expect(entry.sprite, `${entry.id} sprite`).toBe(entry.id);
    }
  });

  test("no two family entries share a model", () => {
    const models = parseCatalogue(raw)
      .filter((entry) => entry.kind === "family")
      .map((entry) => entry.model);
    expect(models.length).toBeGreaterThan(1);
    expect(new Set(models).size, `family models: ${models.join(", ")}`).toBe(models.length);
  });
});
