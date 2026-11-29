import { z } from "zod";
import { H3Cell } from "./hex-info";

const Share = z.number().min(0).max(1);

/**
 * One hex's ground cover from OpenStreetMap (`pipeline/map-cover.mjs`, #16), as shares of the hex: under `buildings`;
 * `green` space (parks, gardens, grass, pitches, woods, cemeteries); `trees` (woods); and `paved` open space (squares,
 * pedestrian areas, car parks). `streets` is its metres of street centreline. Like terrain, it isn't secret and ships
 * in the app's map pack, where it picks each hex's tile.
 */
export const HexCover = z.strictObject({
  h3: H3Cell.refine((cell) => cell.startsWith("89"), "an H3 res-9 cell"),
  buildings: Share,
  green: Share,
  trees: Share,
  paved: Share,
  streets: z.number().int().min(0),
});
export type HexCover = z.infer<typeof HexCover>;

/** A cover pack: each hex of the area once. */
export const CoverPack = z
  .array(HexCover)
  .min(1)
  .superRefine((hexes, ctx) => {
    const seen = new Set<string>();
    hexes.forEach((hex, i) => {
      if (seen.has(hex.h3)) ctx.addIssue({ code: "custom", path: [i, "h3"], message: `duplicate hex ${hex.h3}` });
      seen.add(hex.h3);
    });
  });
export type CoverPack = z.infer<typeof CoverPack>;
