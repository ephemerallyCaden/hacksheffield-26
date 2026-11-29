import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { Progression } from "../../contracts/progression";
import { Tier } from "../../contracts/tier";
import { levelFor, titleFor, xpFor } from "@/server/xp";

const root = path.join(import.meta.dirname, "..", "..");
const progression = Progression.parse(
  JSON.parse(readFileSync(path.join(root, "fixtures", "progression", "default.v1.json"), "utf8")),
);

const base = { progression, isNewFamily: false, isNewArea: false, repeatsOfSpecies: 0 };

describe("xp", () => {
  test("xpFor({ tier, isNewFamily, isNewArea, repeatsOfSpecies }) follows Progression: higher tiers give more, each repeat of a species gives less, and new families and new areas give the most", () => {
    const byTier = Tier.options.map((tier) => xpFor({ ...base, tier }));
    for (let i = 0; i < Tier.options.length; i++) {
      expect(byTier[i], Tier.options[i]).toBe(progression.xpPerTier[Tier.options[i]!]);
      if (i > 0) expect(byTier[i]!).toBeGreaterThan(byTier[i - 1]!);
    }

    for (const tier of Tier.options) {
      const repeats = [0, 1, 2, 3].map((repeatsOfSpecies) => xpFor({ ...base, tier, repeatsOfSpecies }));
      for (let i = 1; i < repeats.length; i++) {
        expect(repeats[i]!, `${tier} repeat ${i}`).toBeLessThan(repeats[i - 1]!);
        expect(repeats[i]!).toBeGreaterThanOrEqual(0);
      }

      const plain = xpFor({ ...base, tier });
      const newFamily = xpFor({ ...base, tier, isNewFamily: true });
      const newArea = xpFor({ ...base, tier, isNewArea: true });
      const both = xpFor({ ...base, tier, isNewFamily: true, isNewArea: true });
      expect(newFamily, `${tier} new family`).toBeGreaterThan(plain);
      expect(newArea, `${tier} new area`).toBeGreaterThan(plain);
      expect(both).toBeGreaterThanOrEqual(Math.max(newFamily, newArea));
      expect(both).toBeGreaterThan(xpFor({ ...base, tier, repeatsOfSpecies: 1 }));
    }
  });

  test("xpFor reads both bonuses from progression", () => {
    const tuned = { ...progression, xpPerTier: { ...progression.xpPerTier, common: 10 }, newFamilyBonus: 2, newAreaBonus: 0.5 } as Progression;
    const at = (isNewFamily: boolean, isNewArea: boolean) =>
      xpFor({ ...base, progression: tuned, tier: "common", isNewFamily, isNewArea });
    expect(at(false, false), "no bonus").toBe(10);
    expect(at(true, false), "newFamilyBonus 2").toBe(30);
    expect(at(false, true), "newAreaBonus 0.5").toBe(15);
    expect(at(true, true), "both").toBe(35);

    const none = { ...tuned, newFamilyBonus: 0, newAreaBonus: 0 } as Progression;
    expect(xpFor({ ...base, progression: none, tier: "common", isNewFamily: true, isNewArea: true }), "zero bonuses").toBe(10);
  });

  test("levelFor(totalXp) uses the thresholds, and levelUp is true exactly when a find crosses one", () => {
    const level = (totalXp: number) => levelFor({ progression, totalXp, xpGained: 0 }).level;
    expect(level(0)).toBe(1);
    expect(level(49)).toBe(1);
    expect(level(50)).toBe(2);
    expect(level(149)).toBe(2);
    expect(level(150)).toBe(3);
    expect(level(2999)).toBe(9);
    expect(level(3000)).toBe(10);
    expect(level(99_999)).toBe(10);

    const cases = [
      { totalXp: 50, xpGained: 10, levelUp: true },
      { totalXp: 49, xpGained: 10, levelUp: false },
      { totalXp: 160, xpGained: 120, levelUp: true },
      { totalXp: 10, xpGained: 10, levelUp: false },
      { totalXp: 3100, xpGained: 200, levelUp: true },
      { totalXp: 3500, xpGained: 200, levelUp: false },
      { totalXp: 150, xpGained: 0, levelUp: false },
    ];
    for (const { totalXp, xpGained, levelUp } of cases) {
      const result = levelFor({ progression, totalXp, xpGained });
      expect(result.levelUp, `${totalXp - xpGained} → ${totalXp}`).toBe(levelUp);
      expect(result.level).toBe(level(totalXp));
    }
  });

  test('titleFor(roleCounts) joins the two strongest roles ("Naturalist-Architect") with a fixed tie-break order, and a player with one role gets just that role', () => {
    expect(titleFor({ Architect: 3, Naturalist: 5, Artist: 1 })).toBe("Naturalist-Architect");
    expect(titleFor({ Wanderer: 1, Engineer: 7, Artist: 2, Naturalist: 0 })).toBe("Engineer-Artist");

    const tieA = titleFor({ Engineer: 2, Artist: 2, Wanderer: 2 });
    const tieB = titleFor({ Wanderer: 2, Artist: 2, Engineer: 2 });
    expect(tieA).toBe(tieB);
    expect(tieA).toBe("Artist-Engineer");
    expect(titleFor({ Wanderer: 4, Naturalist: 4 })).toBe(titleFor({ Naturalist: 4, Wanderer: 4 }));

    expect(titleFor({ Naturalist: 4 })).toBe("Naturalist");
    expect(titleFor({ Naturalist: 4, Artist: 0, Architect: 0 })).toBe("Naturalist");
  });
});
