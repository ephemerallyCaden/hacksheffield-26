import { z } from "zod";
import { H3Cell } from "./hex-info";

/**
 * The public map overlays (phase 2): hidden-gem hint hexes and dead-zone hint hexes.
 * Strict, so rarity, items, gem flags and Uniques can never leak through it.
 */
export const MapLayers = z.strictObject({
  hints: z.array(H3Cell),
  deadZones: z.array(H3Cell),
});
export type MapLayers = z.infer<typeof MapLayers>;
