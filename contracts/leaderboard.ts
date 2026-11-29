import { z } from "zod";

/**
 * One player on the XP leaderboard (#370). Public, so it carries no device id, no hex finer than a res-7 area and no
 * position (AGENTS.md P1): only counts.
 */
export const LeaderboardEntry = z.strictObject({
  /** The player's opaque public id, for GET /api/players/:playerId. Never their device id. */
  playerId: z.string().min(1),
  displayName: z.string().min(1),
  level: z.number().int().min(1),
  title: z.string().min(1),
  xp: z.number().int().min(0),
  /** How many different Locals the player has met. */
  localsMet: z.number().int().min(0),
  /** How many res-7 areas the player has met a Local in. */
  areasExplored: z.number().int().min(0),
  /** The label `Progression.localStatus` gives `areasExplored`, e.g. "Newcomer", "Sheffield Local", "Sheffield Legend". */
  localStatus: z.string().min(1),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntry>;

/** GET /api/leaderboard: players ranked by XP, highest first; equal XP goes to the player who started first. */
export const Leaderboard = z.strictObject({
  entries: z.array(LeaderboardEntry),
});
export type Leaderboard = z.infer<typeof Leaderboard>;
