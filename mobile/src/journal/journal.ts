import type { Stamp } from "../../../contracts/find-result";
import type { ItemCategory } from "../../../contracts/item-category";
import type { LocalCatalogue, LocalKind } from "../../../contracts/local-catalogue";
import type { MetLocal, PlayerProfile } from "../../../contracts/player-profile";

/** The parts of a `PlayerProfile` the journal reads. */
export type JournalProfile = Pick<PlayerProfile, "locals" | "loot" | "waypoints" | "cosmetics">;

/** A Local the player has met: its card, with the tier and place line from `GET /api/me`. */
type MetEntry = Pick<MetLocal, "tier" | "placeLore"> & {
  status: "met";
  id: string;
  kind: LocalKind;
  sprite: string;
  name: string;
  lore: string;
  /** `28 Nov 2026 · SK 35 87`, then the place name when there is one. */
  stamp: string;
  /** `×3` once the player has met this Local more than once; absent after one meeting. */
  count?: string;
};

/** A Local still to find: a silhouette and "???". */
type UnmetEntry = { status: "unmet"; id: string; kind: LocalKind; sprite: string; name: "???" };

export type JournalEntry = MetEntry | UnmetEntry;

/** One family's page: its Locals in catalogue order, and how many of them the player has met. */
type JournalFamily = { family: ItemCategory; name: string; met: number; total: number; entries: JournalEntry[] };

type JournalBadge = { id: string; name: string };

/** The whole field journal, with the profile's Waypoints balance and owned cosmetic ids when it carries them. */
export type Journal = Pick<PlayerProfile, "waypoints" | "cosmetics"> & {
  families: JournalFamily[];
  badges: JournalBadge[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-11-28` → `28 Nov 2026`, read from the string so the phone's time zone can't shift the day. */
function displayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** `28 Nov 2026 · SK 35 87`, then the place name when there is one. */
export function stampLine({ date, gridRef, place }: Stamp): string {
  return [displayDate(date), gridRef, place].filter(Boolean).join(" · ");
}

/** Every catalogue Local by family, met or a silhouette, with each family's progress and the player's badges. */
export function buildJournal(catalogue: LocalCatalogue, profile: JournalProfile): Journal {
  const met = new Map(profile.locals.map((local) => [local.localId, local]));
  const pages = new Map<ItemCategory, { name: string; entries: JournalEntry[] }>();

  for (const entry of catalogue) {
    const page = pages.get(entry.family) ?? { name: entry.family, entries: [] };
    pages.set(entry.family, page);
    if (entry.kind === "family") page.name = entry.name;

    const local = met.get(entry.id);
    const { id, kind, sprite } = entry;
    if (!local) {
      page.entries.push({ status: "unmet", id, kind, sprite, name: "???" });
      continue;
    }
    page.entries.push({
      status: "met",
      id,
      kind,
      sprite,
      name: entry.name,
      lore: entry.lore,
      stamp: stampLine(local.stamp),
      tier: local.tier,
      placeLore: local.placeLore,
      count: local.timesMet > 1 ? `×${local.timesMet}` : undefined,
    });
  }

  const badges = new Map<string, JournalBadge>();
  for (const drop of profile.loot) {
    if (!badges.has(drop.id)) badges.set(drop.id, { id: drop.id, name: drop.name });
  }

  return {
    families: [...pages].map(([family, { name, entries }]) => ({
      family,
      name,
      met: entries.filter((entry) => entry.status === "met").length,
      total: entries.length,
      entries,
    })),
    badges: [...badges.values()],
    waypoints: profile.waypoints,
    cosmetics: profile.cosmetics,
  };
}
