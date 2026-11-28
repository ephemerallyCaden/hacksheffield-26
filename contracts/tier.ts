import { z } from "zod";

/** Rarity tier of a hex or a find, lowest first (SPEC "Game rules"). */
export const Tier = z.enum(["common", "uncommon", "rare", "legendary"]);
export type Tier = z.infer<typeof Tier>;

/** A tier with the border colour its pins are drawn with. */
export const TierStyle = z.object({
  tier: Tier,
  border: z.string().regex(/^#[0-9a-f]{6}$/, "a lowercase #rrggbb colour"),
});
export type TierStyle = z.infer<typeof TierStyle>;

/** Every tier exactly once, in order. */
export const TierStyles = z
  .array(TierStyle)
  .length(Tier.options.length)
  .refine((styles) => styles.every((style, i) => style.tier === Tier.options[i]), "one entry per tier, in Tier order");
