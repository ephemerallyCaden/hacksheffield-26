import type { PublicArea, PublicBadge } from "../../../contracts/public-profile";
import type { Tier } from "../../../contracts/tier";
import type { PlayerFetch } from "../api/social";

/** A Local the player has met, as their profile lists it. */
export type PlayerLocal = {
  speciesId: string;
  name: string;
  tier: Tier;
  /** "Uncommon". */
  tierName: string;
  /** "Met once", "Met 4 times". */
  timesMet: string;
};

/** A player's public profile as the screen shows it. */
export type PlayerView = {
  playerId: string;
  displayName: string;
  level: number;
  title: string;
  /** "823 XP". */
  xp: string;
  localStatus: string;
  /** As `LeaderboardRow.standing`. */
  standing: number;
  locals: PlayerLocal[];
  badges: PublicBadge[];
  areas: PublicArea[];
  /** "8 areas · 15 finds". */
  explored: string;
};

/** What the player screen shows. */
export type PlayerState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "missing"; message: string }
  | { status: "ready"; player: PlayerView };

export type PlayerAction = { type: "loaded"; player: PlayerFetch } | { type: "retry" };

/** The screen opens loading. */
export const initialPlayer: PlayerState = { status: "loading" };

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  void state;
  void action;
  throw new Error("not implemented");
}
