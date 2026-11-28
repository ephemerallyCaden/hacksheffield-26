import type { ItemCategory } from "../../contracts/item-category";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";

export type RollLootInput = {
  catalogue: LocalCatalogue;
  /** The family of the newly met Local. */
  family: ItemCategory;
  /** Families the player had already met a Local of, before this one. */
  metFamilies: readonly ItemCategory[];
  /** Injected seed: the same seed and inputs always give the same loot. */
  seed: number;
};

/** Rolls the loot a newly met Local drops: its family's badge on a first meeting, plus 1–2 family items. */
export function rollLoot(input: RollLootInput): Loot[] {
  void input;
  throw new Error("not implemented");
}
