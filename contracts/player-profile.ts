import { z } from "zod";
import { CosmeticSlot } from "./cosmetic";
import { Stamp } from "./find-result";
import { ItemCategory } from "./item-category";
import { LocalKind } from "./local-catalogue";
import { Loot } from "./loot";
import { Role } from "./role";
import { Tier } from "./tier";

/** A Local the player has met, as the collection lists it. */
export const MetLocal = z.strictObject({
  localId: z.string().min(1),
  kind: LocalKind,
  name: z.string().min(1),
  family: ItemCategory,
  /** The tier it was first met at. */
  tier: Tier,
  stamp: Stamp,
  /** How many times the player has met this Local. */
  timesMet: z.number().int().min(1),
  /** The Local's line about the real place, from the find that first met it. */
  placeLore: z.string().min(1).optional(),
});
export type MetLocal = z.infer<typeof MetLocal>;

/** A player's collection, as returned by GET /api/me. */
export const PlayerProfile = z.strictObject({
  id: z.string().min(1),
  displayName: z.string().min(1),
  locals: z.array(MetLocal),
  loot: z.array(Loot),
  /** Phase 3: progression. */
  xp: z.number().int().min(0).optional(),
  level: z.number().int().min(1).optional(),
  title: z.string().min(1).optional(),
  roleCounts: z.record(Role, z.number().int().min(0)).optional(),
  /** Phase 3: the player's Waypoints balance. */
  waypoints: z.number().int().min(0).optional(),
  /** Phase 3: the ids of the cosmetics the player owns. */
  cosmetics: z.array(z.string().min(1)).optional(),
  /** Phase 3: the cosmetic id worn in each slot; an empty slot is absent. */
  equipped: z.partialRecord(CosmeticSlot, z.string().min(1)).optional(),
});
export type PlayerProfile = z.infer<typeof PlayerProfile>;
