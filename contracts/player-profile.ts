import { z } from "zod";
import { Stamp } from "./find-result";
import { ItemCategory } from "./item-category";
import { LocalKind } from "./local-catalogue";
import { Loot } from "./loot";

/** A Local the player has met, as the collection lists it. */
export const MetLocal = z.strictObject({
  localId: z.string().min(1),
  kind: LocalKind,
  name: z.string().min(1),
  family: ItemCategory,
  stamp: Stamp,
});
export type MetLocal = z.infer<typeof MetLocal>;

/** A player's collection, as returned by GET /api/me. */
export const PlayerProfile = z.strictObject({
  id: z.string().min(1),
  displayName: z.string().min(1),
  locals: z.array(MetLocal),
  loot: z.array(Loot),
});
export type PlayerProfile = z.infer<typeof PlayerProfile>;
