import { z } from "zod";
import { Tier } from "./tier";

/** A badge dropped by a new Local. `tier` is set from phase 2. Items were replaced by Waypoints (SPEC.md → Economy). */
export const Loot = z.strictObject({
  kind: z.enum(["badge"]),
  id: z.string().min(1),
  name: z.string().min(1),
  tier: Tier.optional(),
});
export type Loot = z.infer<typeof Loot>;
