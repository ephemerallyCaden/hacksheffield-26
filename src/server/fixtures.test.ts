import { describe, expect, test } from "vitest";
import { TierStyles } from "../../contracts/tier";
import { fixtureLabel, loadFixture } from "@/server/fixtures";

const DEMO = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };

describe("loadFixture", () => {
  test("serves the recorded fixture, validated, when DEMO_MODE=fixtures", async () => {
    const styles = await loadFixture("tier/styles.v1.json", TierStyles, DEMO);
    expect(styles?.map((style) => style.tier)).toEqual(["common", "uncommon", "rare", "legendary"]);
  });

  test("returns null when demo mode is off, so the caller uses the real service", async () => {
    expect(await loadFixture("tier/styles.v1.json", TierStyles, {})).toBeNull();
  });

  test("refuses a path outside fixtures/", async () => {
    await expect(loadFixture("../package.json", TierStyles, DEMO)).rejects.toThrow("Not a fixture path");
  });

  test("labels a fixture with forward slashes whatever the platform's separator is (#425)", () => {
    expect(fixtureLabel("leaderboard\\demo.v1.json", "\\")).toBe("fixtures/leaderboard/demo.v1.json");
    expect(fixtureLabel("leaderboard/demo.v1.json", "/")).toBe("fixtures/leaderboard/demo.v1.json");
  });
});
