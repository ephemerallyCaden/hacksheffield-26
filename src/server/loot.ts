import "server-only";
import type { ItemCategory } from "../../contracts/item-category";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";
import type { Progression } from "../../contracts/progression";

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

/** mulberry32: a small deterministic PRNG returning floats in [0, 1). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rolls the loot a newly met Local drops: its family's badge on a first meeting, plus 1–2 family items. */
export function rollLoot({ catalogue, family, metFamilies, seed }: RollLootInput): Loot[] {
  const entry = catalogue.find((candidate) => candidate.kind === "family" && candidate.family === family);
  if (!entry || entry.kind !== "family") throw new Error(`No family entry for ${family} in the catalogue`);

  const random = seededRandom(seed);
  const pool = [...entry.loot];
  const count = Math.min(pool.length, 1 + Math.floor(random() * 2));
  const items: Loot[] = [];
  for (let i = 0; i < count; i++) {
    const [item] = pool.splice(Math.floor(random() * pool.length), 1);
    items.push({ kind: "item", id: item.id, name: item.name });
  }

  if (metFamilies.includes(family)) return items;
  return [{ kind: "badge", id: `${family}-badge`, name: `${entry.name} Badge` }, ...items];
}
