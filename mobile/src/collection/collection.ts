import catalogue from "../../../catalogue/locals.v1.json";
import type { Loot } from "../../../contracts/loot";
import type { PlayerProfile } from "../../../contracts/player-profile";
import type { ProfileError, ProfileFetch } from "../api/me";

/** One met Local as the collection lists it. */
export type LocalRow = { key: string; name: string; family: string; stamp: string };

/** One badge or item, with how many times it dropped. */
export type LootRow = { key: string; name: string; count: number };

export type CollectionView = { locals: LocalRow[]; badges: LootRow[]; items: LootRow[] };

/** What the collection screen shows. */
export type CollectionState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "ready"; view: CollectionView }
  | { status: "error"; message: string };

export type CollectionAction = { type: "settled"; result: ProfileFetch } | { type: "retry" };

/** The screen opens loading. */
export const initialCollection: CollectionState = { status: "loading" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ERROR_MESSAGES: Record<ProfileError["kind"], string> = {
  unauthorized: "The server didn't accept this phone.",
  server: "The server had a problem.",
  timeout: "The server took too long to answer.",
  network: "Couldn't reach the server.",
  invalid: "The server's answer couldn't be read.",
};

/** Each category's family name from the shipped catalogue, e.g. `street-furniture` → Kerbkin. */
const FAMILY_NAMES: ReadonlyMap<string, string> = new Map(
  (catalogue as readonly { kind: string; family: string; name: string }[])
    .filter((entry) => entry.kind === "family")
    .map((entry) => [entry.family, entry.name]),
);

/** `2026-11-28` → `28 Nov 2026`, read from the string so the phone's time zone can't shift the day. */
function displayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function lootRows(loot: Loot[], kind: Loot["kind"]): LootRow[] {
  const rows = new Map<string, LootRow>();
  for (const drop of loot) {
    if (drop.kind !== kind) continue;
    const row = rows.get(drop.id);
    if (row) row.count += 1;
    else rows.set(drop.id, { key: drop.id, name: drop.name, count: 1 });
  }
  return [...rows.values()];
}

/** Turns a profile into the rows the collection lists. */
export function collectionView(profile: PlayerProfile): CollectionView {
  return {
    locals: profile.locals.map((local) => ({
      key: local.localId,
      name: local.name,
      family: FAMILY_NAMES.get(local.family) ?? local.family,
      stamp: `${displayDate(local.stamp.date)} · ${local.stamp.gridRef}`,
    })),
    badges: lootRows(profile.loot, "badge"),
    items: lootRows(profile.loot, "item"),
  };
}

export function collectionReducer(state: CollectionState, action: CollectionAction): CollectionState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "settled": {
      const { result } = action;
      if (result.kind !== "profile") return { status: "error", message: ERROR_MESSAGES[result.kind] };
      const { locals, loot } = result.profile;
      if (locals.length === 0 && loot.length === 0) return { status: "empty" };
      return { status: "ready", view: collectionView(result.profile) };
    }
    default:
      return state;
  }
}
