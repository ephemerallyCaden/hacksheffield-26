import type { PublicArea, PublicBadge, PublicProfile } from "../../../contracts/public-profile";
import type { Tier } from "../../../contracts/tier";
import type { ApiClient } from "../api/client";
import type { ApiError } from "../api/request";
import type { PlayerFetch } from "../api/social";
import { tier as tierTokens } from "../ui/theme";
import { standingOf } from "./leaderboard";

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

const MISSING_MESSAGE = "This player isn’t on the leaderboard any more.";

const ERROR_MESSAGES: Record<ApiError["kind"], string> = {
  unauthorized: "The server didn’t accept this phone.",
  server: "Their profile had a problem.",
  timeout: "Their profile took too long to answer.",
  network: "Couldn’t reach their profile.",
  invalid: "Their profile couldn’t be read.",
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function viewOf(profile: PublicProfile): PlayerView {
  const finds = profile.areas.reduce((sum, area) => sum + area.finds, 0);
  return {
    playerId: profile.playerId,
    displayName: profile.displayName,
    level: profile.level,
    title: profile.title,
    xp: `${profile.xp} XP`,
    localStatus: profile.localStatus,
    standing: standingOf(profile.localStatus),
    locals: profile.localsMet.map((local) => ({
      speciesId: local.speciesId,
      name: local.name,
      tier: local.tier,
      tierName: tierTokens[local.tier].name,
      timesMet: local.timesMet === 1 ? "Met once" : `Met ${local.timesMet} times`,
    })),
    badges: profile.badges,
    areas: profile.areas,
    explored: `${plural(profile.areas.length, "area")} · ${plural(finds, "find")}`,
  };
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "loaded": {
      const { player } = action;
      if (player.kind === "missing") return { status: "missing", message: MISSING_MESSAGE };
      if (player.kind !== "player") return { status: "error", message: ERROR_MESSAGES[player.kind] };
      return { status: "ready", player: viewOf(player.profile) };
    }
    default:
      return state;
  }
}

export async function loadPlayer(_client: ApiClient, _playerId: string): Promise<PlayerAction> {
  throw new Error("not implemented");
}
