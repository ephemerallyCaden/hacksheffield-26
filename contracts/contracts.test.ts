import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FIXTURE_CONTRACTS } from "./registry";
import { Tier, TierStyle } from "./tier";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

function jsonFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => path.relative(FIXTURES_DIR, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
}

function contractFor(fixture: string) {
  return FIXTURE_CONTRACTS.find(({ dir }) => fixture.startsWith(`${dir}/`));
}

const fixtures = jsonFiles(FIXTURES_DIR);

describe("every fixture matches its contract", () => {
  test.each(fixtures)("%s", (fixture) => {
    const contract = contractFor(fixture);
    expect(contract, `fixtures/${fixture} has no contract: add its pair to contracts/registry.ts`).toBeDefined();
    const result = contract!.schema.safeParse(JSON.parse(readFileSync(path.join(FIXTURES_DIR, fixture), "utf8")));
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });

  test.each(FIXTURE_CONTRACTS.map(({ dir }) => dir))("fixtures/%s/ has at least one fixture", (dir) => {
    expect(fixtures.some((fixture) => fixture.startsWith(`${dir}/`))).toBe(true);
  });
});

describe("Tier", () => {
  test("accepts the four tiers and rejects anything else", () => {
    expect(Tier.options).toEqual(["common", "uncommon", "rare", "legendary"]);
    expect(Tier.safeParse("epic").success).toBe(false);
  });

  test("a tier style needs a #rrggbb border", () => {
    expect(TierStyle.safeParse({ tier: "rare", border: "purple" }).success).toBe(false);
  });
});
