import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { ClassifyResult } from "./classify-result";
import { FindResult } from "./find-result";
import { HexInfo } from "./hex-info";
import { ItemCategory } from "./item-category";
import { PlayerProfile } from "./player-profile";
import { Progression } from "./progression";
import { FIXTURE_CONTRACTS } from "./registry";
import { CATEGORY_ROLE, Role } from "./role";
import { Tier } from "./tier";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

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

function issuesOf(schema: z.ZodType, value: unknown): unknown[] {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues;
}

/** SPEC.md → Item categories and Local families. */
const SPEC_ROLES: Record<string, string[]> = {
  Architect: ["buildings", "heritage-building", "church-chapel", "statue-monument", "signposts", "plaque"],
  Artist: ["street-art-mural", "public-sculpture-mosaic", "ornate-door-window", "independent-shopfront", "street-piano"],
  Naturalist: ["tree", "flower-plant", "wildlife", "water"],
  Engineer: ["bridge", "industrial-relic", "old-transport", "street-furniture"],
  Wanderer: ["viewpoint", "hidden-path", "oddity"],
};

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

const findResultFixture = () =>
  readJson(path.join(FIXTURES_DIR, "find-result", "local-cone.v1.json")) as {
    status: string;
    local: Record<string, unknown>;
  };

const PHASE_3_LOCAL = {
  placeLore: "Nobody has written about this place yet.",
  xpGained: 40,
  totalXp: 340,
  level: 3,
  levelUp: true,
  role: "Engineer",
  roleCount: 4,
  title: "Engineer-Naturalist",
  titleChanged: true,
};

const hexFixture = () => readJson(path.join(FIXTURES_DIR, "hexinfo", "sample.v1.json")) as Record<string, unknown>;
const classifyFixture = () => readJson(path.join(FIXTURES_DIR, "classify-result", "cone.v1.json")) as Record<string, unknown>;

describe("phase-3 contracts", () => {
  test("ItemCategory has a map to the 5 Roles (Architect, Artist, Naturalist, Engineer, Wanderer) that covers every category exactly once", () => {
    expect(Role.options).toEqual(["Architect", "Artist", "Naturalist", "Engineer", "Wanderer"]);

    const mapped = Object.keys(CATEGORY_ROLE).sort();
    const unmapped = ItemCategory.options.filter((category) => !(category in CATEGORY_ROLE));
    expect(unmapped, "unmapped categories").toEqual([]);
    expect(mapped, "each category mapped exactly once, and nothing else").toEqual([...ItemCategory.options].sort());

    for (const [category, role] of Object.entries(CATEGORY_ROLE)) {
      expect(Role.safeParse(role).success, `${category} → ${role} is a Role`).toBe(true);
    }
    for (const [role, categories] of Object.entries(SPEC_ROLES)) {
      for (const category of categories) {
        expect(CATEGORY_ROLE[category as ItemCategory], `${category} is ${role} (SPEC.md)`).toBe(role);
      }
    }
  });

  test("FindResult gains placeLore, xpGained, totalXp, level, levelUp, role, roleCount, title and titleChanged; PlayerProfile gains xp, level, title and roleCounts; ClassifyResult gains placeLore; HexInfo gains placeFacts; every phase-1 and phase-2 fixture still validates", () => {
    for (const { dir, schema } of FIXTURE_CONTRACTS) {
      for (const file of v1Fixtures(dir)) {
        expect(issuesOf(schema, readJson(file)), `${dir}/${path.basename(file)}`).toEqual([]);
      }
    }

    const find = findResultFixture();
    const withPhase3 = { ...find, local: { ...find.local, ...PHASE_3_LOCAL } };
    expect(issuesOf(FindResult, withPhase3), "FindResult.local with the phase-3 fields").toEqual([]);
    expect(FindResult.parse(withPhase3).local).toMatchObject(PHASE_3_LOCAL);
    expect(
      FindResult.safeParse({ ...withPhase3, local: { ...withPhase3.local, role: "Wizard" } }).success,
      "FindResult role is a Role",
    ).toBe(false);

    const profile = readJson(path.join(FIXTURES_DIR, "player-profile", "demo.v1.json")) as Record<string, unknown>;
    const profilePhase3 = {
      ...profile,
      xp: 340,
      level: 3,
      title: "Engineer-Naturalist",
      roleCounts: { Architect: 0, Artist: 1, Naturalist: 2, Engineer: 4, Wanderer: 0 },
    };
    expect(issuesOf(PlayerProfile, profilePhase3), "PlayerProfile with xp, level, title and roleCounts").toEqual([]);
    expect(PlayerProfile.parse(profilePhase3)).toMatchObject({ xp: 340, level: 3, title: "Engineer-Naturalist", roleCounts: { Engineer: 4 } });
    expect(
      PlayerProfile.safeParse({ ...profilePhase3, roleCounts: { Wizard: 1 } }).success,
      "roleCounts are keyed by Role",
    ).toBe(false);

    const classify = { ...classifyFixture(), placeLore: "Kelham Island was once a busy hub of Sheffield's cutlery and steel trade." };
    expect(issuesOf(ClassifyResult, classify), "ClassifyResult with placeLore").toEqual([]);
    expect(ClassifyResult.parse(classify)).toMatchObject({ placeLore: classify.placeLore });

    const facts = [
      { text: "Kelham Island is a man-made island on the River Don.", source: "wikipedia" },
      { text: "The island was created by a goit for a water wheel.", source: "osm" },
    ];
    const hex = { ...hexFixture(), placeFacts: facts };
    expect(issuesOf(HexInfo, hex), "HexInfo with placeFacts").toEqual([]);
    expect(HexInfo.parse(hex)).toMatchObject({ placeFacts: facts });
  });

  test("ClassifyResult.placeLore is at most 20 words", () => {
    expect(issuesOf(ClassifyResult, { ...classifyFixture(), placeLore: words(20) }), "20 words").toEqual([]);
    expect(ClassifyResult.safeParse({ ...classifyFixture(), placeLore: words(21) }).success, "21 words").toBe(false);
  });

  test("HexInfo.placeFacts holds 0–3 {text, source} facts", () => {
    const fact = { text: "A fact about the place.", source: "wikipedia" };
    expect(issuesOf(HexInfo, { ...hexFixture(), placeFacts: [] }), "0 facts").toEqual([]);
    expect(issuesOf(HexInfo, { ...hexFixture(), placeFacts: [fact, fact, fact] }), "3 facts").toEqual([]);
    expect(HexInfo.safeParse({ ...hexFixture(), placeFacts: [fact, fact, fact, fact] }).success, "4 facts").toBe(false);
    expect(HexInfo.safeParse({ ...hexFixture(), placeFacts: [{ text: "No source." }] }).success, "a fact without a source").toBe(false);
  });

  test("Progression gains XP per tier, repeat decay and level thresholds, and its fixture has them", () => {
    const raw = readJson(path.join(FIXTURES_DIR, "progression", "default.v1.json")) as Record<string, unknown>;
    expect(Object.keys(raw), "the progression fixture").toEqual(expect.arrayContaining(["xpPerTier", "repeatDecay", "levelThresholds"]));

    const parsed = Progression.safeParse(raw);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    const progression = parsed.data as Record<string, unknown>;

    const xpPerTier = progression.xpPerTier as Record<string, number>;
    expect(Object.keys(xpPerTier).sort(), "XP for every tier").toEqual([...Tier.options].sort());
    for (const tier of Tier.options) expect(xpPerTier[tier], `xpPerTier.${tier}`).toBeGreaterThan(0);

    expect(typeof progression.repeatDecay, "repeatDecay").toBe("number");

    const thresholds = progression.levelThresholds as number[];
    expect(Array.isArray(thresholds) && thresholds.length > 1, "levelThresholds is a list of levels").toBe(true);
    expect(
      thresholds.every((xp, i) => i === 0 || xp > thresholds[i - 1]!),
      "level thresholds ascend",
    ).toBe(true);

    const withoutXp: Record<string, unknown> = { ...raw };
    delete withoutXp.xpPerTier;
    expect(Progression.safeParse(withoutXp).success, "a Progression without xpPerTier").toBe(false);
  });

  test("Progression gets newFamilyBonus and newAreaBonus, and its contract test validates default.v1.json", () => {
    const raw = readJson(path.join(FIXTURES_DIR, "progression", "default.v1.json")) as Record<string, unknown>;
    expect(Object.keys(raw), "the progression fixture").toEqual(expect.arrayContaining(["newFamilyBonus", "newAreaBonus"]));

    const parsed = Progression.safeParse(raw);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    const progression = parsed.data as Record<string, unknown>;
    expect(typeof progression.newFamilyBonus, "newFamilyBonus").toBe("number");
    expect(typeof progression.newAreaBonus, "newAreaBonus").toBe("number");

    for (const key of ["newFamilyBonus", "newAreaBonus"]) {
      const without: Record<string, unknown> = { ...raw };
      delete without[key];
      expect(Progression.safeParse(without).success, `a Progression without ${key}`).toBe(false);
    }
  });
});
