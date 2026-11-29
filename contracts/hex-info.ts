import { z } from "zod";
import { ItemCategory } from "./item-category";
import { Tier } from "./tier";

/** An H3 cell index. */
export const H3Cell = z.string().regex(/^[0-9a-f]{15}$/, "an H3 cell index");

/** A fact about a real place, with where it came from (phase 3). */
export const PlaceFact = z.strictObject({
  text: z.string().min(1),
  source: z.string().min(1),
});
export type PlaceFact = z.infer<typeof PlaceFact>;

/**
 * What the pipeline knows about one hex (phase 2). Server-only: rarity, items and gem flags never reach a client.
 * `placeName` is null for a hex with no named place.
 */
export const HexInfo = z.strictObject({
  h3: H3Cell,
  rarity: z.number().min(0).max(100),
  tier: Tier,
  items: z.array(ItemCategory).min(2).max(6),
  placeName: z.string().min(1).nullable(),
  gem: z.boolean(),
  deadZoneHint: z.boolean(),
  placeFacts: z.array(PlaceFact).max(3).optional(),
});
export type HexInfo = z.infer<typeof HexInfo>;

/** The pipeline's rarity sample (`fixtures/rarity/`): one `HexInfo` per demo-area hex. */
export const HexInfoSample = z.array(HexInfo);