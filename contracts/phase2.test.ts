import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { FindRequest } from "./find-request";
import { FindResult } from "./find-result";
import { HexInfo } from "./hex-info";
import { Loot } from "./loot";
import { MapLayers } from "./map-layers";
import { Progression } from "./progression";
import { FIXTURE_CONTRACTS } from "./registry";
import { Tier } from "./tier";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

const PHASE_1_DIRS = [
  "tier",
  "item-category",
  "local-catalogue",
  "marker",
  "loot",
  "find-request",
  "find-result",
  "classify-result",
  "player-profile",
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

const VALID_HEX = {
  h3: "89195da49b7ffff",
  rarity: 72,
  tier: "rare",
  items: ["street-furniture", "plaque", "tree"],
  placeName: "Kelham Island",
  gem: true,
  deadZoneHint: false,
};

describe("phase-2 contracts", () => {
  test("HexInfo, MapLayers and Progression are exported Zod schemas with the phase-2 fields from SPEC.md, each with a fixtures/<dir>/*.v1.json registered in contracts/registry.ts, and Tier reuses contracts/tier.ts", () => {
    const contracts = [
      { name: "HexInfo", schema: HexInfo, fields: ["h3", "rarity", "tier", "items", "placeName", "gem", "deadZoneHint"] },
      { name: "MapLayers", schema: MapLayers, fields: ["hints", "deadZones"] },
      { name: "Progression", schema: Progression, fields: [] },
    ];
    for (const { name, schema, fields } of contracts) {
      expect(schema, name).toBeInstanceOf(z.ZodType);
      const entry = FIXTURE_CONTRACTS.find((contract) => contract.schema === schema);
      expect(entry, `${name} is registered in contracts/registry.ts`).toBeDefined();
      const files = v1Fixtures(entry!.dir);
      expect(files.length, `fixtures/${entry!.dir}/*.v1.json`).toBeGreaterThan(0);
      for (const file of files) {
        const result = schema.safeParse(readJson(file));
        expect(result.success ? [] : result.error.issues, `${name}: ${path.basename(file)}`).toEqual([]);
      }
      if (fields.length > 0) expect(keysOf(schema), `${name} fields`).toEqual(expect.arrayContaining(fields));
    }
    expect((HexInfo as z.ZodObject).shape.tier, "HexInfo.tier is Tier from contracts/tier.ts").toBe(Tier);
  });

  test("Loot gains tier, FindResult.local gains tier and stamp.place, and FindRequest gains offline (default false), while every phase-1 fixture still validates", () => {
    for (const dir of PHASE_1_DIRS) {
      const entry = FIXTURE_CONTRACTS.find((contract) => contract.dir === dir);
      expect(entry, `${dir} is still registered`).toBeDefined();
      for (const file of v1Fixtures(dir)) {
        const result = entry!.schema.safeParse(readJson(file));
        expect(result.success ? [] : result.error.issues, `${dir}/${path.basename(file)}`).toEqual([]);
      }
    }

    const badge = { kind: "badge", id: "street-furniture-badge", name: "Kerbkin Badge" };
    const loot = Loot.safeParse({ ...badge, tier: "rare" });
    expect(loot.success ? [] : loot.error.issues, "Loot with a tier").toEqual([]);
    expect(loot.data).toMatchObject({ tier: "rare" });
    expect(Loot.safeParse({ ...badge, tier: "epic" }).success, "Loot tier is a Tier").toBe(false);

    const findResult = readJson(path.join(FIXTURES_DIR, "find-result", "local-cone.v1.json")) as {
      status: string;
      local: { stamp: Record<string, unknown> } & Record<string, unknown>;
    };
    const withPhase2 = {
      ...findResult,
      local: { ...findResult.local, tier: "legendary", stamp: { ...findResult.local.stamp, place: "Kelham Island" } },
    };
    const parsedResult = FindResult.safeParse(withPhase2);
    expect(parsedResult.success ? [] : parsedResult.error.issues, "FindResult.local with tier and stamp.place").toEqual([]);
    expect(parsedResult.data?.local).toMatchObject({ tier: "legendary", stamp: { place: "Kelham Island" } });
    expect(
      FindResult.safeParse({ ...withPhase2, local: { ...withPhase2.local, tier: "epic" } }).success,
      "FindResult.local.tier is a Tier",
    ).toBe(false);

    const request = readJson(path.join(FIXTURES_DIR, "find-request", "cone.v1.json")) as Record<string, unknown>;
    const defaulted = FindRequest.safeParse(request);
    expect(defaulted.success ? [] : defaulted.error.issues).toEqual([]);
    expect(defaulted.data, "offline defaults to false").toMatchObject({ offline: false });
    expect(FindRequest.safeParse({ ...request, offline: true }).data, "offline: true is kept").toMatchObject({ offline: true });
  });

  test("MapLayers has no rarity, items, gem or uniques key, and FindRequest still has no latitude or longitude key", () => {
    const mapKeys = keysOf(MapLayers);
    expect(mapKeys).toEqual(expect.arrayContaining(["hints", "deadZones"]));
    for (const forbidden of ["rarity", "items", "gem", "uniques"]) expect(mapKeys, `MapLayers.${forbidden}`).not.toContain(forbidden);

    const requestKeys = keysOf(FindRequest);
    expect(requestKeys).toEqual(expect.arrayContaining(["clientId", "h3", "takenAt", "simulated", "marker", "offline"]));
    expect(requestKeys.filter((key) => /^(lat|lng|lon|long)$|lat$|lng$|latitude|longitude|location|coord/i.test(key))).toEqual([]);
  });

  test("a HexInfo with items outside 2–6 ItemCategory values, or a rarity outside 0–100, fails validation", () => {
    expect(HexInfo.safeParse(VALID_HEX).success, "the valid baseline").toBe(true);
    expect(HexInfo.safeParse({ ...VALID_HEX, rarity: 0 }).success, "rarity 0").toBe(true);
    expect(HexInfo.safeParse({ ...VALID_HEX, rarity: 100 }).success, "rarity 100").toBe(true);

    expect(HexInfo.safeParse({ ...VALID_HEX, items: ["tree"] }).success, "1 item").toBe(false);
    expect(
      HexInfo.safeParse({ ...VALID_HEX, items: ["tree", "plaque", "water", "bridge", "oddity", "viewpoint", "wildlife"] }).success,
      "7 items",
    ).toBe(false);
    expect(HexInfo.safeParse({ ...VALID_HEX, items: ["tree", "spaceship"] }).success, "an unknown category").toBe(false);
    expect(HexInfo.safeParse({ ...VALID_HEX, rarity: -1 }).success, "rarity -1").toBe(false);
    expect(HexInfo.safeParse({ ...VALID_HEX, rarity: 101 }).success, "rarity 101").toBe(false);
  });
});
