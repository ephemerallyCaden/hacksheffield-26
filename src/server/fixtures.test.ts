import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { TierStyles } from "../../contracts/tier";
import { loadFixture } from "@/server/fixtures";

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

  test("logs the fixture as fixtures/<dir>/<file>.json with forward slashes, even where path.relative returns backslashes (Windows, #420)", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const relative = vi.spyOn(path, "relative").mockReturnValueOnce("tier\\styles.v1.json");
    try {
      await loadFixture("tier/styles.v1.json", TierStyles, DEMO);
      expect(info).toHaveBeenCalledWith("[demo] using fixture data: fixtures/tier/styles.v1.json");
    } finally {
      info.mockRestore();
      relative.mockRestore();
    }
  });
});
