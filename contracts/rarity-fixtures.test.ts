import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FIXTURE_CONTRACTS } from "./registry";

const ROOT = path.join(import.meta.dirname, "..");
const SAMPLE = "rarity/sample.v1.json";

function sample(): Array<Record<string, unknown>> {
  return JSON.parse(readFileSync(path.join(ROOT, "fixtures", SAMPLE), "utf8"));
}

function contractFor(fixture: string) {
  return FIXTURE_CONTRACTS.find(({ dir }) => fixture.startsWith(`${dir}/`));
}

describe("the demo-area rarity sample", () => {
  test("Given a fixtures/rarity/sample.v1.json holding an array of valid HexInfo entries, when contracts/contracts.test.ts runs, then it validates against a registered contract (an array of HexInfo) instead of failing as a fixture without a contract", () => {
    const entries = sample();
    expect(Array.isArray(entries) && entries.length > 1, "the sample is an array of several hexes").toBe(true);
    const contract = contractFor(SAMPLE);
    expect(contract, `fixtures/${SAMPLE} has a contract in contracts/registry.ts`).toBeDefined();
    const result = contract!.schema.safeParse(entries);
    expect(result.success ? [] : result.error.issues).toEqual([]);
    expect(contract!.schema.safeParse(entries[0]).success, "a single HexInfo object is not the sample's shape").toBe(false);
  });

  test("Given that file with one entry whose rarity is outside 0–100, the contract test fails and names the entry", () => {
    const contract = contractFor(SAMPLE);
    expect(contract, `fixtures/${SAMPLE} has a contract in contracts/registry.ts`).toBeDefined();
    for (const rarity of [101, -1]) {
      const entries = sample();
      entries[1] = { ...entries[1], rarity };
      const result = contract!.schema.safeParse(entries);
      expect(result.success, `rarity ${rarity} fails`).toBe(false);
      const paths = result.success ? [] : result.error.issues.map((issue) => issue.path);
      expect(paths, `rarity ${rarity}: the issue names entry 1`).toEqual([[1, "rarity"]]);
    }
  });

  test("SPEC.md → \"Fixtures to record first\" and the registry name the same directory for the demo-area rarity sample", () => {
    const spec = readFileSync(path.join(ROOT, "SPEC.md"), "utf8");
    const section = spec.split("**Fixtures to record first**")[1]?.split("\n## ")[0] ?? "";
    const line = section.split("\n").find((text) => /demo area/i.test(text) && /hexes/i.test(text));
    expect(line, "SPEC.md lists the demo-area rarity sample under Fixtures to record first").toBeDefined();
    const specPath = line!.match(/`([^`]+\.json)`/)?.[1];
    expect(specPath, "the SPEC line names a fixture path").toBeDefined();
    const specDir = path.posix.dirname(specPath!);
    const contract = FIXTURE_CONTRACTS.find(({ dir }) => dir === specDir);
    expect(contract, `contracts/registry.ts registers fixtures/${specDir}/`).toBeDefined();
    const result = contract!.schema.safeParse(sample());
    expect(result.success ? [] : result.error.issues, `fixtures/${specDir}/ validates the demo-area sample`).toEqual([]);
  });
});
