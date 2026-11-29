import { z } from "zod";
import { Cosmetic } from "./cosmetic";
import { District } from "./district";

/** The district and cosmetics returned by GET /api/shop, including player ownership. */
export const Shop = z.strictObject({
  district: District,
  cosmetics: z.array(Cosmetic.extend({ owned: z.boolean() })),
});
export type Shop = z.infer<typeof Shop>;
