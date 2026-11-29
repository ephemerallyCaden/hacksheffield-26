import { z } from "zod";
import { H3Cell } from "./h3-cell";

/** Where a cosmetic is worn on the character. */
export const CosmeticSlot = z.enum(["hat", "outfit", "accessory"]);
export type CosmeticSlot = z.infer<typeof CosmeticSlot>;

/** A cosmetic sold in a district's shop, priced in Waypoints. It never changes gameplay. */
export const Cosmetic = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  slot: CosmeticSlot,
  /** The res-7 district whose shop sells it. */
  district: H3Cell(7),
  price: z.number().int().positive(),
  sprite: z.string().min(1),
});
export type Cosmetic = z.infer<typeof Cosmetic>;
