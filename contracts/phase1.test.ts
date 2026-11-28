import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { ClassifyResult } from "./classify-result";
import { FindRequest } from "./find-request";
import { FindResult } from "./find-result";
import { ItemCategory } from "./item-category";
import { LocalCatalogue } from "./local-catalogue";
import { Loot } from "./loot";
import { Marker } from "./marker";
import { PlayerProfile } from "./player-profile";
import { FIXTURE_CONTRACTS } from "./registry";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

const PHASE_1: ReadonlyArray<{ name: string; dir: string; schema: z.ZodType; fields: string[] }> = [
  { name: "ItemCategory", dir: "item-category", schema: ItemCategory, fields: [] },
  { name: "LocalCatalogue", dir: "local-catalogue", schema: LocalCatalogue, fields: [] },
  { name: "Marker", dir: "marker", schema: Marker, fields: ["label", "confidence", "anchor", "source"] },
  { name: "Loot", dir: "loot", schema: Loot, fields: ["kind", "id", "name"] },
  { name: "FindRequest", dir: "find-request", schema: FindRequest, fields: ["clientId", "h3", "takenAt", "simulated", "marker"] },
  { name: "FindResult", dir: "find-result", schema: FindResult, fields: ["status", "local"] },
  {
    name: "ClassifyResult",
    dir: "classify-result",
    schema: ClassifyResult,
    fields: ["object", "speciesId", "family", "confidence", "evidence", "provider", "isScreen", "contentFlag"],
  },
  { name: "PlayerProfile", dir: "player-profile", schema: PlayerProfile, fields: ["id", "displayName", "locals", "loot"] },
];

function v1Fixtures(dir: string): string[] {
  const full = path.join(FIXTURES_DIR, dir);
  let names: string[];
  try {
    names = readdirSync(full);
  } catch {
    return [];
  }
  return names.filter((name) => name.endsWith(".v1.json")).map((name) => path.join(full, name));
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function keysOf(schema: z.ZodType): string[] {
  return schema instanceof z.ZodObject ? Object.keys(schema.shape) : [];
}

describe("phase-1 contracts", () => {
  test("ItemCategory, LocalCatalogue, Marker, Loot, FindRequest, FindResult, ClassifyResult and PlayerProfile are exported Zod schemas with the phase-1 fields, each registered in contracts/registry.ts", () => {
    for (const { name, dir, schema, fields } of PHASE_1) {
      expect(schema, name).toBeInstanceOf(z.ZodType);
      expect(
        FIXTURE_CONTRACTS.some((entry) => entry.dir === dir && entry.schema === schema),
        `${name} is registered for fixtures/${dir}/`,
      ).toBe(true);
      if (fields.length > 0) expect(keysOf(schema), `${name} fields`).toEqual(expect.arrayContaining(fields));
    }
  });

  test("ItemCategory has exactly the 22 categories from SPEC.md", () => {
    expect(ItemCategory.options).toHaveLength(22);
    expect(new Set(ItemCategory.options).size).toBe(22);
  });

  test("a LocalCatalogue with at most one family entry per category and no location fields validates; two family entries for one category or a lat/lng/location field fails", () => {
    const [file] = v1Fixtures("local-catalogue");
    expect(file, "fixtures/local-catalogue/*.v1.json exists").toBeDefined();
    const catalogue = readJson(file!) as Array<Record<string, unknown>>;

    expect(LocalCatalogue.safeParse(catalogue).success, "the fixture validates").toBe(true);

    const family = catalogue.find((entry) => entry.kind === "family");
    expect(family, "the fixture has a family entry").toBeDefined();
    const duplicateFamily = [...catalogue, { ...family!, id: `${String(family!.id)}-twin` }];
    expect(LocalCatalogue.safeParse(duplicateFamily).success, "two family entries for one category").toBe(false);

    const [first, ...rest] = catalogue;
    expect(LocalCatalogue.safeParse([{ ...first, lat: 53.38, lng: -1.47 }, ...rest]).success, "lat/lng").toBe(false);
    expect(LocalCatalogue.safeParse([{ ...first, location: { lat: 53.38, lng: -1.47 } }, ...rest]).success, "location").toBe(false);
  });

  test("FindRequest has no latitude or longitude keys", () => {
    const keys = keysOf(FindRequest);
    expect(keys).toEqual(expect.arrayContaining(["clientId", "h3", "takenAt", "simulated", "marker"]));
    expect(keys.filter((key) => /^(lat|lng|lon|long)$|lat$|lng$|latitude|longitude|location|coord/i.test(key))).toEqual([]);
  });

  test.each(PHASE_1.map(({ name, dir, schema }) => [name, dir, schema] as const))(
    "each schema has a fixture under fixtures/<contract>/*.v1.json that validates: %s",
    (_name, dir, schema) => {
      const files = v1Fixtures(dir);
      expect(files.length, `fixtures/${dir}/*.v1.json`).toBeGreaterThan(0);
      for (const file of files) {
        const result = schema.safeParse(readJson(file));
        expect(result.success ? [] : result.error.issues, path.basename(file)).toEqual([]);
      }
    },
  );
});
