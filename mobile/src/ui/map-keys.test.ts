import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mapKeys } from "./map-keys";

const ICONS = path.join(import.meta.dirname, "..", "..", "assets", "ui", "icons");

describe("the map's Shop and Leaderboard keys (#418)", () => {
  it("shows the Leaderboard always and the Shop only where there's a shop, each labelled for accessibility", () => {
    expect(mapKeys(false).map(({ id }) => id)).toEqual(["leaderboard"]);
    expect(mapKeys(true).map(({ id }) => id).sort()).toEqual(["leaderboard", "shop"]);
    for (const key of mapKeys(true)) {
      expect(key.label.length, key.id).toBeGreaterThan(0);
      expect(key.hint.length, key.id).toBeGreaterThan(0);
    }
  });

  it("draws each with a hand-inked icon from the kit's masks", () => {
    for (const { icon } of mapKeys(true)) {
      for (const scale of ["", "@2x", "@3x"]) expect(existsSync(path.join(ICONS, `${icon}${scale}.png`)), `${icon}${scale}.png`).toBe(true);
    }
  });
});
