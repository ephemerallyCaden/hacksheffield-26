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
  /** Phase 3: XP a find earns, by tier. */
  xpPerTier: z.record(Tier, z.number().int().positive()),
  /** Phase 3: the multiplier applied to XP for each repeat of the same species, in (0, 1]. */
  repeatDecay: z.number().gt(0).max(1),
  /** Phase 3: extra XP, as a multiple of the find's XP, for the player's first Local of a family. */
  newFamilyBonus: z.number().min(0),
  /** Phase 3: extra XP, as a multiple of the find's XP, for the player's first find in an area. */
  newAreaBonus: z.number().min(0),
  /** Phase 3: the total XP needed for each level, from level 1 (0 XP) up. */
  levelThresholds: z
    .array(z.number().int().min(0))
    .min(2)
    .refine((xp) => xp[0] === 0, "level 1 starts at 0 XP")
    .refine((xp) => xp.every((value, i) => i === 0 || value > xp[i - 1]!), "thresholds ascend"),
  /** Phase 3: Waypoints a new Local earns, by tier. */
  waypointsPerTier: z.record(Tier, z.number().int().positive()),
  /** Phase 3: the multiplier on Waypoints for an Off the Grid find. */
  offGridMultiplier: z.number().int().min(1),
  /**
   * Social (#370): a player's local status, from the res-7 areas they've met Locals in. Each label holds from its
   * `minAreas` up to the next one's, starting at 0 areas.
   */
  localStatus: z
    .array(z.strictObject({ minAreas: z.number().int().min(0), label: z.string().min(1) }))
    .min(1)
    .refine((statuses) => statuses[0]?.minAreas === 0, "the first status starts at 0 areas")
    .refine(
      (statuses) => statuses.every((status, i) => i === 0 || status.minAreas > statuses[i - 1]!.minAreas),
      "statuses ascend by minAreas",
    ),
});
export type Progression = z.infer<typeof Progression>;
