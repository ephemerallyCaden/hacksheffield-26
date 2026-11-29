import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ItemCategory } from "../../contracts/item-category";
import { Progression } from "../../contracts/progression";
import { Tier } from "../../contracts/tier";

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

/** mulberry32: a small deterministic PRNG returning floats in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TOP = Tier.options.length - 1;
const clamp = (rank: number) => Math.max(0, Math.min(TOP, rank));

/** Rolls the tier of a new Local (or loot item) from its hex's rarity band, category nudge and offline bonus. */
export function rollTier({ progression, seed, rarity, category, offline }: RollTierInput): Tier {
  const band = progression.bands.filter((candidate) => candidate.minRarity <= rarity).at(-1) ?? progression.bands[0]!;

  const roll = seededRandom(seed)();
  let rank = TOP;
  let cumulative = 0;
  for (let i = 0; i < Tier.options.length; i++) {
    cumulative += band.odds[Tier.options[i]!] ?? 0;
    if (roll < cumulative) {
      rank = i;
      break;
    }
  }

  rank = clamp(rank + (progression.categoryNudge[category] ?? 0));
  if (offline) rank = clamp(rank + progression.offlineBonus);
  return Tier.options[rank]!;
}

let loaded: Promise<Progression> | undefined;

/** Loads and validates the tier-roll rules from `fixtures/progression/default.v1.json`. */
export function loadProgression(): Promise<Progression> {
  loaded ??= readFile(path.join(process.cwd(), "fixtures", "progression", "default.v1.json"), "utf8").then((text) =>
    Progression.parse(JSON.parse(text)),
  );
  loaded.catch(() => {
    loaded = undefined;
  });
  return loaded;
}
