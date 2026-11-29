import type { LocalCatalogue } from "../../../contracts/local-catalogue";
import type { PlayerProfile } from "../../../contracts/player-profile";

/** A badge still to earn: how to earn it, and how far the player has got. */
type EmptyBadge = {
  status: "empty";
  id: string;
  name: string;
  /** `Meet any Kerbkin. They live in post boxes, …`, from the family's catalogue entry. */
  hint: string;
  /** `0 of 1 Kerbkin met`. */
  progress: string;
};

/** A badge the player holds: what earned it, and when and where, when the profile knows. */
type EarnedBadge = {
  status: "earned";
  id: string;
  name: string;
  /** `Earned when you met Conekin.` */
  earned: string;
  /** `28 Nov 2026 · SK 35 87`, then the place name when there is one. */
  stamp?: string;
};

export type BadgeCard = EmptyBadge | EarnedBadge;

/**
 * Every badge the journal shows: each catalogue family's badge, earned or empty, then the place badges the player
 * has earned. The phone doesn't know the named places, so a place badge shows only once it is earned.
 */
export function buildBadges(catalogue: LocalCatalogue, profile: Pick<PlayerProfile, "locals" | "loot">): BadgeCard[] {
  throw new Error("not implemented");
}
