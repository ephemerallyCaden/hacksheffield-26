import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { size } from "./theme";
import { walkKey } from "./walk-key";

const ICONS = path.join(import.meta.dirname, "..", "..", "assets", "ui", "icons");

describe("the map sheet's Walk key beside the AR disc (#505)", () => {
  it("at rest, the sheet's end key is a small Walk key: the kit's walk icon, labelled Walk, read out as Simulate walk, at least 48 dp", () => {
    const key = walkKey(false);
    expect(key).toMatchObject({ icon: "walk", label: "Walk", accessibilityLabel: "Simulate walk", disabled: false });
    for (const scale of ["", "@2x", "@3x"]) expect(existsSync(path.join(ICONS, `walk${scale}.png`)), `walk${scale}.png`).toBe(true);
    // A labelled key's ring is size.key across, and the whole column is its touch target.
    expect(size.key).toBeGreaterThanOrEqual(48);
  });

  it("while a walk runs it's disabled, so a second tap can't start another", () => {
    expect(walkKey(true)).toMatchObject({ icon: "walk", label: "Walk", accessibilityLabel: "Simulate walk", disabled: true });
  });
});
