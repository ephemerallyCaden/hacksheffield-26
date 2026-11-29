import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { cellToChildren, getResolution, isValidCell } from "h3-js";
import { describe, expect, test } from "vitest";
import type { z } from "zod";
import { Cosmetic } from "./cosmetic";
import { District } from "./district";
import { FindResult } from "./find-result";
import { Loot } from "./loot";
import { PlayerProfile } from "./player-profile";
import { Progression } from "./progression";
import { PurchaseRequest, PurchaseResult } from "./purchase";
import { FIXTURE_CONTRACTS } from "./registry";
import { Tier } from "./tier";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

/** The demo districts (SPEC.md): Weston Park and the Diamond, and the Cathedral. */
const WESTON_PARK = "8719420cbffffff";
const CATHEDRAL = "8719420c9ffffff";
const RES9_IN_WESTON_PARK = cellToChildren(WESTON_PARK, 9)[0]!;

type Json = Record<string, unknown>;

function readJson(file: string): Json {
  return JSON.parse(readFileSync(file, "utf8")) as Json;
}

function issuesOf(schema: z.ZodType, value: unknown): unknown[] {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues;
}

/** The `*.v1.json` fixtures of the registry entry whose schema is `schema`. */
function registeredFixtures(schema: z.ZodType, name: string): Json[] {
  const entry = FIXTURE_CONTRACTS.find((contract) => contract.schema === schema);
  expect(entry, `${name} is registered in contracts/registry.ts`).toBeDefined();
  const dir = path.join(FIXTURES_DIR, entry!.dir);
  const files = readdirSync(dir).filter((file) => file.endsWith(".v1.json"));
  expect(files.length, `fixtures/${entry!.dir}/ has a *.v1.json fixture`).toBeGreaterThan(0);
  return files.map((file) => {
    const value = readJson(path.join(dir, file));
    expect(issuesOf(schema, value), `fixtures/${entry!.dir}/${file}`).toEqual([]);
    return value;
  });
}

function isCell(value: unknown, resolution: number): boolean {
  return typeof value === "string" && isValidCell(value) && getResolution(value) === resolution;
}

describe("economy contracts", () => {
  test("District, Cosmetic, PurchaseRequest and PurchaseResult are exported Zod schemas, each with a fixture under fixtures/<dir>/*.v1.json registered in contracts/registry.ts", () => {
    const districts = registeredFixtures(District, "District");
    for (const district of districts) {
      expect(Object.keys(district).sort()).toEqual(["h3", "name", "shopId"]);
      expect(isCell(district.h3, 7), `district h3 ${String(district.h3)} is res-7`).toBe(true);
    }
    expect(issuesOf(District, { h3: WESTON_PARK, name: "Weston Park and the Diamond", shopId: "weston-park" })).toEqual([]);
    expect(District.safeParse({ h3: RES9_IN_WESTON_PARK, name: "Weston Park", shopId: "weston-park" }).success).toBe(false);

    const cosmetics = registeredFixtures(Cosmetic, "Cosmetic");
    for (const cosmetic of cosmetics) {
      expect(Object.keys(cosmetic).sort()).toEqual(["district", "id", "name", "price", "slot", "sprite"]);
      expect(["hat", "outfit", "accessory"]).toContain(cosmetic.slot);
      expect(isCell(cosmetic.district, 7), `cosmetic district ${String(cosmetic.district)} is res-7`).toBe(true);
    }
    const hat = { id: "cathedral-mitre", name: "Cathedral Mitre", slot: "hat", district: CATHEDRAL, price: 50, sprite: "cathedral-mitre" };
    expect(issuesOf(Cosmetic, hat)).toEqual([]);
    for (const slot of ["outfit", "accessory"]) expect(issuesOf(Cosmetic, { ...hat, slot }), slot).toEqual([]);
    expect(Cosmetic.safeParse({ ...hat, slot: "shoes" }).success).toBe(false);
    expect(Cosmetic.safeParse({ ...hat, district: RES9_IN_WESTON_PARK }).success).toBe(false);

    const requests = registeredFixtures(PurchaseRequest, "PurchaseRequest");
    for (const request of requests) {
      expect(Object.keys(request).sort()).toEqual(["clientId", "cosmeticId", "h3"]);
      expect(isCell(request.h3, 9), `purchase h3 ${String(request.h3)} is res-9`).toBe(true);
    }
    const request = { clientId: "3f2c8a4e-6b1d-4c7a-9e2f-5a8b7c6d4e3f", cosmeticId: "cathedral-mitre", h3: RES9_IN_WESTON_PARK };
    expect(issuesOf(PurchaseRequest, request)).toEqual([]);
    expect(PurchaseRequest.safeParse({ ...request, h3: WESTON_PARK }).success).toBe(false);

    const results = registeredFixtures(PurchaseResult, "PurchaseResult");
    for (const result of results) {
      expect(["bought", "owned", "too-poor", "wrong-district"]).toContain(result.status);
    }
    for (const status of ["bought", "owned", "too-poor", "wrong-district"]) {
      expect(issuesOf(PurchaseResult, { status, waypoints: 120, cosmetics: ["cathedral-mitre"] }), status).toEqual([]);
    }
    expect(PurchaseResult.safeParse({ status: "stolen", waypoints: 120, cosmetics: [] }).success).toBe(false);
    expect(PurchaseResult.safeParse({ status: "bought", waypoints: -1, cosmetics: [] }).success).toBe(false);
  });

  test("a PurchaseRequest with lat/lng keys fails (the server only sees H3 cells)", () => {
    const request = { clientId: "3f2c8a4e-6b1d-4c7a-9e2f-5a8b7c6d4e3f", cosmeticId: "cathedral-mitre", h3: RES9_IN_WESTON_PARK };
    expect(issuesOf(PurchaseRequest, request)).toEqual([]);
    expect(PurchaseRequest.safeParse({ ...request, lat: 53.38, lng: -1.49 }).success).toBe(false);
    expect(PurchaseRequest.safeParse({ ...request, latitude: 53.38, longitude: -1.49 }).success).toBe(false);
  });

  test("Loot.kind is badge only (an item fails), FindResult.local gains waypoints (non-negative integer), and PlayerProfile gains waypoints, cosmetics and equipped; every existing fixture is updated and still validates", () => {
    expect(issuesOf(Loot, { kind: "badge", id: "street-furniture-badge", name: "Street Furniture Badge" })).toEqual([]);
    expect(Loot.safeParse({ kind: "item", id: "hi-vis-sash", name: "Hi-Vis Sash" }).success).toBe(false);
    for (const file of readdirSync(path.join(FIXTURES_DIR, "loot")).filter((name) => name.endsWith(".json"))) {
      const loot = readJson(path.join(FIXTURES_DIR, "loot", file));
      expect(loot.kind, `fixtures/loot/${file}`).toBe("badge");
      expect(issuesOf(Loot, loot), `fixtures/loot/${file}`).toEqual([]);
    }

    const findResult = readJson(path.join(FIXTURES_DIR, "find-result", "local-cone.v1.json"));
    expect(issuesOf(FindResult, findResult)).toEqual([]);
    const local = findResult.local as Json;
    expect(Number.isInteger(local.waypoints) && (local.waypoints as number) >= 0, "local.waypoints").toBe(true);
    expect(FindResult.safeParse({ ...findResult, local: { ...local, waypoints: -1 } }).success).toBe(false);
    expect(FindResult.safeParse({ ...findResult, local: { ...local, waypoints: 2.5 } }).success).toBe(false);
    expect(issuesOf(FindResult, { ...findResult, local: { ...local, waypoints: 0 } })).toEqual([]);

    const profile = readJson(path.join(FIXTURES_DIR, "player-profile", "demo.v1.json"));
    expect(issuesOf(PlayerProfile, profile)).toEqual([]);
    expect(Number.isInteger(profile.waypoints) && (profile.waypoints as number) >= 0, "profile.waypoints").toBe(true);
    expect(Array.isArray(profile.cosmetics), "profile.cosmetics").toBe(true);
    expect(typeof profile.equipped, "profile.equipped").toBe("object");
    for (const loot of profile.loot as Json[]) expect(loot.kind).toBe("badge");

    const economy = { waypoints: 120, cosmetics: ["cathedral-mitre", "weston-scarf"], equipped: { hat: "cathedral-mitre" } };
    expect(issuesOf(PlayerProfile, { ...profile, ...economy })).toEqual([]);
    expect(issuesOf(PlayerProfile, { ...profile, ...economy, equipped: { hat: "cathedral-mitre", accessory: "weston-scarf" } })).toEqual([]);
    expect(PlayerProfile.safeParse({ ...profile, ...economy, waypoints: -5 }).success).toBe(false);
    expect(PlayerProfile.safeParse({ ...profile, ...economy, equipped: { shoes: "cathedral-mitre" } }).success).toBe(false);
  });

  test("Progression gains Waypoints per tier and the Off the Grid multiplier, and its fixture has them", () => {
    const progression = readJson(path.join(FIXTURES_DIR, "progression", "default.v1.json"));
    expect(issuesOf(Progression, progression)).toEqual([]);

    const perTier = progression.waypointsPerTier as Record<string, number>;
    expect(Object.keys(perTier ?? {}).sort()).toEqual([...Tier.options].sort());
    for (const tier of Tier.options) expect(Number.isInteger(perTier[tier]) && perTier[tier]! > 0, tier).toBe(true);
    const amounts = Tier.options.map((tier) => perTier[tier]!);
    expect(amounts.every((amount, i) => i === 0 || amount > amounts[i - 1]!), "rarer tiers earn more").toBe(true);
    expect(progression.offGridMultiplier, "Off the Grid finds earn double").toBe(2);

    for (const key of ["waypointsPerTier", "offGridMultiplier"]) {
      const without = Object.fromEntries(Object.entries(progression).filter(([name]) => name !== key));
      expect(Progression.safeParse(without).success, `Progression requires ${key}`).toBe(false);
    }
  });
});
