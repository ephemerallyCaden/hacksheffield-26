import type { LocalCatalogue } from "../../../contracts/local-catalogue";
import type { MetLocal, PlayerProfile } from "../../../contracts/player-profile";
import { stampLine } from "./journal";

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

/** How the server names badges: `<family>-badge` (`src/server/loot.ts`), `place-<slug>` (`src/server/finds.ts`), `<name> Badge`. */
const FAMILY_SUFFIX = "-badge";
const PLACE_PREFIX = "place-";
const NAME_SUFFIX = " Badge";

/** The first meeting among these Locals, the one that earned the badge: the earliest day, then profile order. */
function firstMet(locals: readonly MetLocal[]): MetLocal | undefined {
  return locals.reduce<MetLocal | undefined>((first, local) => (!first || local.stamp.date < first.stamp.date ? local : first), undefined);
}

/**
 * Every badge the journal shows: each catalogue family's badge, earned or empty, then the player's other badges, their
 * place badges. The phone doesn't know the named places, so a place badge shows only once it is earned.
 */
export function buildBadges(catalogue: LocalCatalogue, profile: Pick<PlayerProfile, "locals" | "loot">): BadgeCard[] {
  const held = new Map(profile.loot.map((drop) => [drop.id, drop.name]));

  const families = catalogue
    .filter((entry) => entry.kind === "family")
    .map((entry): BadgeCard => {
      const id = `${entry.family}${FAMILY_SUFFIX}`;
      const name = `${entry.name}${NAME_SUFFIX}`;
      const met = profile.locals.filter((local) => local.family === entry.family);
      if (!held.has(id)) {
        const hint = `Meet any ${entry.name}. They live in ${entry.matchHint}.`;
        return { status: "empty", id, name, hint, progress: `${Math.min(met.length, 1)} of 1 ${entry.name} met` };
      }
      const first = firstMet(met);
      const earned = first ? `Earned when you met ${first.name}.` : `Earned for your first ${entry.name}.`;
      return { status: "earned", id, name, earned, stamp: first && stampLine(first.stamp) };
    });

  const shown = new Set(families.map((badge) => badge.id));
  const others = [...held]
    .filter(([id]) => !shown.has(id))
    .map(([id, name]): BadgeCard => {
      if (!id.startsWith(PLACE_PREFIX) || !name.endsWith(NAME_SUFFIX)) return { status: "earned", id, name, earned: "Earned." };
      const place = name.slice(0, -NAME_SUFFIX.length);
      const first = firstMet(profile.locals.filter((local) => local.stamp.place === place));
      return { status: "earned", id, name, earned: `Earned for your first Local in ${place}.`, stamp: first && stampLine(first.stamp) };
    });

  return [...families, ...others];
}
