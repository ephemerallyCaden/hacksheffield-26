import "server-only";
import type { Progression } from "../../contracts/progression";
import type { Role } from "../../contracts/role";
import type { Tier } from "../../contracts/tier";

export type XpForInput = {
  /** The XP rules (the `Progression` fixture). */
  progression: Progression;
  /** The find's tier. */
  tier: Tier;
  /** The player had never met a Local of this family before. */
  isNewFamily: boolean;
  /** The player had never found anything in this area before. */
  isNewArea: boolean;
  /** How many times the player has already met this species. */
  repeatsOfSpecies: number;
};

/** The XP one find earns. */
export function xpFor(_input: XpForInput): number {
  throw new Error("not implemented");
}

export type LevelForInput = {
  /** The level rules (the `Progression` fixture). */
  progression: Progression;
  /** The player's total XP after the find. */
  totalXp: number;
  /** The XP the find just earned (0 when only reading a level). */
  xpGained: number;
};

/** The player's level for their total XP, and whether this find's XP crossed a threshold. */
export function levelFor(_input: LevelForInput): { level: number; levelUp: boolean } {
  throw new Error("not implemented");
}

/** The explorer title: the two strongest roles joined ("Naturalist-Architect"), or the only one. */
export function titleFor(_roleCounts: Partial<Record<Role, number>>): string {
  throw new Error("not implemented");
}
