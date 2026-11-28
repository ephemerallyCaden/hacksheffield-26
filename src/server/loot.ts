import "server-only";
import type { ItemCategory } from "../../contracts/item-category";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";
import type { Progression } from "../../contracts/progression";
import { rollTier, seededRandom } from "./progression";

export type RollLootInput = {
  catalogue: LocalCatalogue;
  /** The family of the newly met Local. */
  family: ItemCategory;
  /** Families the player had already met a Local of, before this one. */
  metFamilies: readonly ItemCategory[];
  /** Injected seed: the same seed and inputs always give the same loot. */
  seed: number;
  /** When given, each item's tier is rolled with `rollTier()` from these rules (phase 2). */
  tiering?: { progression: Progression; rarity: number; offline: boolean };
};

/** Rolls the loot a newly met Local drops: its family's badge on a first meeting, plus 1–2 family items. */
export function rollLoot({ catalogue, family, metFamilies, seed, tiering }: RollLootInput): Loot[] {
  const entry = catalogue.find((candidate) => candidate.kind === "family" && candidate.family === family);
  if (!entry || entry.kind !== "family") throw new Error(`No family entry for ${family} in the catalogue`);

  const random = seededRandom(seed);
  const pool = [...entry.loot];
  const count = Math.min(pool.length, 1 + Math.floor(random() * 2));
  const items: Loot[] = [];
  for (let i = 0; i < count; i++) {
    const [item] = pool.splice(Math.floor(random() * pool.length), 1);
    const drop: Loot = { kind: "item", id: item.id, name: item.name };
    if (tiering) {
      // A separate seed stream per item, so tiering never changes which items drop.
      drop.tier = rollTier({ ...tiering, seed: ((seed ^ 0x9e3779b9) + i) >>> 0, category: family });
    }
    items.push(drop);
  }

  if (metFamilies.includes(family)) return items;
  return [{ kind: "badge", id: `${family}-badge`, name: `${entry.name} Badge` }, ...items];
}
