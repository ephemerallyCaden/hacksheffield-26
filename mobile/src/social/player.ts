import type { PublicArea, PublicBadge, PublicProfile } from "../../../contracts/public-profile";
import type { Tier } from "../../../contracts/tier";
import type { ApiClient } from "../api/client";
import { cachedProfile } from "../api/profile-cache";
import type { ApiError } from "../api/request";
import type { Equipped } from "../api/shop";
import { fetchPlayer, type PlayerFetch } from "../api/social";
import { tier as tierTokens } from "../ui/theme";
import { avatarOf, type AvatarSpec } from "./avatar";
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
  /** Their bust (#439), dressed as on the leaderboard. */
  avatar: AvatarSpec;
};

/** What the player screen shows. */
export type PlayerState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "missing"; message: string }
  | { status: "ready"; player: PlayerView };

/** `me` and `equipped` are the phone's own player and what they're wearing, as `LeaderboardAction`'s. */
export type PlayerAction = { type: "loaded"; player: PlayerFetch; me?: string; equipped?: Equipped } | { type: "retry" };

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

function viewOf(profile: PublicProfile, me?: string, equipped?: Equipped): PlayerView {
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
    avatar: avatarOf(profile.playerId, me, equipped),
  };
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "loaded": {
      const { player, me, equipped } = action;
      if (player.kind === "missing") return { status: "missing", message: MISSING_MESSAGE };
      if (player.kind !== "player") return { status: "error", message: ERROR_MESSAGES[player.kind] };
      return { status: "ready", player: viewOf(player.profile, me, equipped) };
    }
    default:
      return state;
  }
}

/**
 * Fetches `playerId`'s public profile, with the phone's own player from the profile the map saved (`GET /api/me`), so
 * their own profile shows what they're wearing. Never throws.
 */
export async function loadPlayer(client: ApiClient, playerId: string): Promise<PlayerAction> {
  const [player, profile] = await Promise.all([fetchPlayer(client, playerId), cachedProfile(client.store)]);
  return { type: "loaded", player, me: profile?.id, equipped: profile?.equipped };
}
