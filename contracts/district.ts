import { z } from "zod";
import { H3Cell } from "./h3-cell";

/** A district: a res-7 H3 cell with a name and the shop that sells its cosmetics. */
export const District = z.strictObject({
  h3: H3Cell(7),
  name: z.string().min(1),
  shopId: z.string().min(1),
});
export type District = z.infer<typeof District>;
