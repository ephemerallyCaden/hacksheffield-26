import shippedCatalogue from "../../../catalogue/locals.v1.json";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import type { ProfileError, ProfileFetch } from "../api/me";
import { buildBadges, type BadgeCard } from "../journal/badges";
import { buildJournal, type Journal } from "../journal/journal";

/** What the field journal screen shows. `empty` still carries the journal and badges, so a new player sees every silhouette and every badge to earn. */
export type CollectionState =
  | { status: "loading" }
  | { status: "empty" | "ready"; journal: Journal; badges: BadgeCard[] }
  | { status: "error"; message: string };

export type CollectionAction = { type: "settled"; result: ProfileFetch } | { type: "retry" };

/** The screen opens loading. */
export const initialCollection: CollectionState = { status: "loading" };

const ERROR_MESSAGES: Record<ProfileError["kind"], string> = {
  unauthorized: "The server didn't accept this phone.",
  server: "The server had a problem.",
  timeout: "The server took too long to answer.",
  network: "Couldn't reach the server.",
  invalid: "The server's answer couldn't be read.",
};

/** The catalogue shipped in the app, validated once. */
export const catalogue = LocalCatalogue.parse(shippedCatalogue);

export function collectionReducer(state: CollectionState, action: CollectionAction): CollectionState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "settled": {
      const { result } = action;
      if (result.kind !== "profile") return { status: "error", message: ERROR_MESSAGES[result.kind] };
      const journal = buildJournal(catalogue, result.profile);
      const nothingYet = result.profile.locals.length === 0 && journal.badges.length === 0;
      return { status: nothingYet ? "empty" : "ready", journal, badges: buildBadges(catalogue, result.profile) };
    }
    default:
      return state;
  }
}
