import { z } from "zod";
import { H3Cell } from "./h3-cell";
import { LeaderboardEntry } from "./leaderboard";
import { Tier } from "./tier";

/** A Local a player has met, as other players see it. */
export const PublicLocal = z.strictObject({
  /** The Local's catalogue id. */
  speciesId: z.string().min(1),
  name: z.string().min(1),
  /** The tier it was first met at. */
  tier: Tier,
  timesMet: z.number().int().min(1),
});
export type PublicLocal = z.infer<typeof PublicLocal>;

/** A badge a player has earned. */
export const PublicBadge = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
});
export type PublicBadge = z.infer<typeof PublicBadge>;

/** A res-7 area (~1.2 km) a player has met Locals in: never the res-9 hex of a find, nor any revealed hex (P1). */
export const PublicArea = z.strictObject({
  h3: H3Cell(7),
  /** The area's name: a named district's, or that of the place (a city or neighbourhood) at its centre (#494). */
  name: z.string().min(1).optional(),
  /** How many of the player's finds are in this area. */
  finds: z.number().int().min(1),
});
export type PublicArea = z.infer<typeof PublicArea>;

/** GET /api/players/:playerId: a player's public profile (#370). No device id, res-9 hex or position (AGENTS.md P1). */
export const PublicProfile = LeaderboardEntry.pick({
  playerId: true,
  displayName: true,
  level: true,
  title: true,
  xp: true,
  localStatus: true,
}).extend({
  /** Every Local the player has met, in the order they first met them. */
  localsMet: z.array(PublicLocal),
  /** Every badge the player has earned, oldest first. */
  badges: z.array(PublicBadge),
  /** The res-7 areas of the player's finds, with the most finds first. */
  areas: z.array(PublicArea),
});
export type PublicProfile = z.infer<typeof PublicProfile>;
