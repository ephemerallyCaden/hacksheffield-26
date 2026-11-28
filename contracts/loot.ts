import { z } from "zod";

/** A badge or item dropped by a new Local. */
export const Loot = z.strictObject({
  kind: z.enum(["badge", "item"]),
  id: z.string().min(1),
  name: z.string().min(1),
});
export type Loot = z.infer<typeof Loot>;
