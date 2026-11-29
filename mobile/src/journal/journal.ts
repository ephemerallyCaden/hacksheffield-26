import type { ItemCategory } from "../../../contracts/item-category";
import type { LocalCatalogue, LocalKind } from "../../../contracts/local-catalogue";
import type { Loot } from "../../../contracts/loot";
import type { MetLocal } from "../../../contracts/player-profile";
import type { Tier } from "../../../contracts/tier";

/** A met Local as the journal reads it; `tier` and `placeLore` show once `GET /api/me` carries them. */
export type JournalLocal = MetLocal & { tier?: Tier; placeLore?: string };

/** The parts of a `PlayerProfile` the journal reads; `waypoints` and `cosmetics` (owned ids) show once `GET /api/me` carries them (#230). */
export type JournalProfile = {
  locals: JournalLocal[];
  loot: Loot[];
  waypoints?: number;
  cosmetics?: string[];
};

/** A Local the player has met: its card. */
export type MetEntry = {
  status: "met";
  id: string;
  kind: LocalKind;
  sprite: string;
  name: string;
  lore: string;
  /** `28 Nov 2026 · SK 35 87`, then the place name when there is one. */
  stamp: string;
  tier?: Tier;
  placeLore?: string;
};

/** A Local still to find: a silhouette and "???". */
export type UnmetEntry = { status: "unmet"; id: string; kind: LocalKind; sprite: string; name: "???" };

export type JournalEntry = MetEntry | UnmetEntry;

/** One family's page: its Locals in catalogue order, and how many of them the player has met. */
export type JournalFamily = { family: ItemCategory; name: string; met: number; total: number; entries: JournalEntry[] };

export type JournalBadge = { id: string; name: string };

/** The whole field journal. */
export type Journal = {
  families: JournalFamily[];
  badges: JournalBadge[];
  waypoints?: number;
  cosmetics?: string[];
};

/** Every catalogue Local by family, met or a silhouette, with each family's progress and the player's badges. */
export function buildJournal(catalogue: LocalCatalogue, profile: JournalProfile): Journal {
  void catalogue;
  void profile;
  throw new Error("not implemented");
}
