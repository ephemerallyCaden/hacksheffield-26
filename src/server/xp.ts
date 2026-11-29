import "server-only";
import type { Progression } from "../../contracts/progression";
import { Role } from "../../contracts/role";
import type { Tier } from "../../contracts/tier";

/** Extra XP, as a multiple of the find's XP, for the first Local of a family and the first find in an area. */
const NEW_FAMILY_BONUS = 1;
const NEW_AREA_BONUS = 1;

/** The title of a player who hasn't met a Local with a role yet. */
const NO_ROLE_TITLE = "Explorer";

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
export function xpFor({ progression, tier, isNewFamily, isNewArea, repeatsOfSpecies }: XpForInput): number {
  const decayed = progression.xpPerTier[tier]! * progression.repeatDecay ** Math.max(0, repeatsOfSpecies);
  const bonus = 1 + (isNewFamily ? NEW_FAMILY_BONUS : 0) + (isNewArea ? NEW_AREA_BONUS : 0);
  return Math.round(decayed * bonus);
}

export type LevelForInput = {
  /** The level rules (the `Progression` fixture). */
  progression: Progression;
  /** The player's total XP after the find. */
  totalXp: number;
  /** The XP the find just earned (0 when only reading a level). */
  xpGained: number;
};

const levelAt = (thresholds: readonly number[], xp: number) => thresholds.filter((threshold) => threshold <= xp).length;

/** The player's level for their total XP, and whether this find's XP crossed a threshold. */
export function levelFor({ progression, totalXp, xpGained }: LevelForInput): { level: number; levelUp: boolean } {
  const level = Math.max(1, levelAt(progression.levelThresholds, totalXp));
  const before = Math.max(1, levelAt(progression.levelThresholds, totalXp - xpGained));
  return { level, levelUp: level > before };
}

/** The explorer title: the two strongest roles joined ("Naturalist-Architect"), or the only one. Ties go by `Role` order. */
export function titleFor(roleCounts: Partial<Record<Role, number>>): string {
  const strongest = Role.options
    .filter((role) => (roleCounts[role] ?? 0) > 0)
    .sort((a, b) => roleCounts[b]! - roleCounts[a]! || Role.options.indexOf(a) - Role.options.indexOf(b))
    .slice(0, 2);
  return strongest.length > 0 ? strongest.join("-") : NO_ROLE_TITLE;
}
