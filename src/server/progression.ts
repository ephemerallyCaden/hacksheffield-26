import "server-only";
import type { ItemCategory } from "../../contracts/item-category";
import type { Progression } from "../../contracts/progression";
import type { Tier } from "../../contracts/tier";

export type RollTierInput = {
  /** The tier-roll rules (the `Progression` fixture). */
  progression: Progression;
  /** Injected seed: the same seed and inputs always give the same tier. */
  seed: number;
  /** The hex's rarity, 0–100 (how undocumented it is). */
  rarity: number;
  /** The find's category; its nudge moves the tier by at most one. */
  category: ItemCategory;
  /** An offline find gets +1 tier, capped at legendary. */
  offline: boolean;
};

/** Rolls the tier of a new Local (or loot item) from its hex's rarity band, category nudge and offline bonus. */
export function rollTier(_input: RollTierInput): Tier {
  throw new Error("not implemented");
}
