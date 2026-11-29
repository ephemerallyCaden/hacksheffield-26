import "server-only";
import type { ItemCategory } from "../../contracts/item-category";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";

export type RollLootInput = {
  catalogue: LocalCatalogue;
  /** The family of the newly met Local. */
  family: ItemCategory;
  /** Families the player had already met a Local of, before this one. */
  metFamilies: readonly ItemCategory[];
};

/** The loot a newly met Local drops: its family's badge on a first meeting of that family, otherwise nothing. */
export function rollLoot({ catalogue, family, metFamilies }: RollLootInput): Loot[] {
  const entry = catalogue.find((candidate) => candidate.kind === "family" && candidate.family === family);
  if (!entry || entry.kind !== "family") throw new Error(`No family entry for ${family} in the catalogue`);
  if (metFamilies.includes(family)) return [];
  return [{ kind: "badge", id: `${family}-badge`, name: `${entry.name} Badge` }];
}
