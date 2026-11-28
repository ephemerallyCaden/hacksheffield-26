import { z } from "zod";
import { ItemCategory } from "./item-category";
import { Tier } from "./tier";

/** The chance of each tier, from 0 to 1, summing to 1. */
export const TierOdds = z
  .record(Tier, z.number().min(0).max(1))
  .refine((odds) => Math.abs(Object.values(odds).reduce((sum, p) => sum + p, 0) - 1) < 1e-9, "the odds sum to 1");

/** Tier odds for hexes whose rarity is at least `minRarity` (up to the next band's). */
export const RarityBand = z.strictObject({
  minRarity: z.number().min(0).max(100),
  odds: TierOdds,
});

/**
 * The tier-roll rules (phase 2): tier odds by rarity band, a −1/0/+1 tier nudge per category,
 * and +1 tier for an offline find, all capped at legendary.
 */
export const Progression = z.strictObject({
  bands: z
    .array(RarityBand)
    .min(1)
    .refine((bands) => bands[0]?.minRarity === 0, "the first band starts at rarity 0")
    .refine((bands) => bands.every((band, i) => i === 0 || band.minRarity > bands[i - 1]!.minRarity), "bands ascend by minRarity"),
  categoryNudge: z.record(ItemCategory, z.union([z.literal(-1), z.literal(0), z.literal(1)])),
  offlineBonus: z.literal(1),
});
export type Progression = z.infer<typeof Progression>;
