import type { PlayerProfile } from "../../../contracts/player-profile";
import type { ProfileFetch } from "../api/me";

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

/** Turns a profile into the rows the collection lists. */
export function collectionView(profile: PlayerProfile): CollectionView {
  void profile;
  throw new Error("not implemented");
}

export function collectionReducer(state: CollectionState, action: CollectionAction): CollectionState {
  void state;
  void action;
  throw new Error("not implemented");
}
