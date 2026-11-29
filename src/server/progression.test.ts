import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { ItemCategory } from "../../contracts/item-category";
import { Progression } from "../../contracts/progression";
import { Tier } from "../../contracts/tier";
import { rollTier } from "@/server/progression";

const root = path.join(import.meta.dirname, "..", "..");
const progression = Progression.parse(
  JSON.parse(readFileSync(path.join(root, "fixtures", "progression", "default.v1.json"), "utf8")),
);

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 3);
const RARITIES = [0, 25, 40, 55, 70, 85, 90, 100];
const NEUTRAL = ItemCategory.options.find((category) => progression.categoryNudge[category] === 0)!;
const rank = (tier: Tier) => Tier.options.indexOf(tier);

describe("rollTier", () => {
  test("Given a seed, a hex rarity, a category and offline, rollTier() returns a Tier, and the same inputs always give the same tier", () => {
    for (const seed of SEEDS) {
      for (const rarity of RARITIES) {
        for (const category of ["oddity", "tree", NEUTRAL] as const) {
          for (const offline of [false, true]) {
            const input = { progression, seed, rarity, category, offline };
            const tier = rollTier(input);
            expect(Tier.options).toContain(tier);
            expect(rollTier({ ...input })).toBe(tier);
          }
        }
      }
    }
  });

  test("Over 10,000 seeded rolls in each rarity band, the tier frequencies match Progression's odds to within 2 percentage points", () => {
    const ROLLS = 10_000;
    for (const band of progression.bands) {
      const counts: Record<Tier, number> = { common: 0, uncommon: 0, rare: 0, legendary: 0 };
      for (let seed = 0; seed < ROLLS; seed++) {
        counts[rollTier({ progression, seed, rarity: band.minRarity, category: NEUTRAL, offline: false })]++;
      }
      for (const tier of Tier.options) {
        expect(Math.abs(counts[tier] / ROLLS - (band.odds[tier] ?? 0)), `${tier} at rarity ${band.minRarity}`).toBeLessThanOrEqual(0.02);
      }
    }
  });

  test("The category nudge moves the result by at most one tier, and offline: true adds one tier, capped at legendary", () => {
    let nudged = 0;
    const offlineSeen = { lifted: 0, capped: 0 };
    for (const seed of SEEDS) {
      for (const rarity of RARITIES) {
        const base = rank(rollTier({ progression, seed, rarity, category: NEUTRAL, offline: false }));
        for (const category of ItemCategory.options) {
          const nudge = progression.categoryNudge[category] ?? 0;
          const online = rank(rollTier({ progression, seed, rarity, category, offline: false }));
          expect(Math.abs(online - base)).toBeLessThanOrEqual(1);
          if (nudge === 0) expect(online).toBe(base);
          if (nudge > 0) expect(online).toBeGreaterThanOrEqual(base);
          if (nudge < 0) expect(online).toBeLessThanOrEqual(base);
          if (online !== base) nudged++;

          const offline = rank(rollTier({ progression, seed, rarity, category, offline: true }));
          expect(offline).toBe(Math.min(online + 1, rank("legendary")));
          if (online === rank("legendary")) offlineSeen.capped++;
          else offlineSeen.lifted++;
        }
      }
    }
    expect(nudged).toBeGreaterThan(0);
    expect(offlineSeen.lifted).toBeGreaterThan(0);
    expect(offlineSeen.capped).toBeGreaterThan(0);
  });
});
