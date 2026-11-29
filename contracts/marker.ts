import { z } from "zod";

/**
 * A catalogue species id in kebab-case (`traffic-cone`), or `unknown` for a tapped marker with no detection.
 * Raw detector class names (`traffic cone`) never cross the API.
 */
export const SpeciesId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "a kebab-case species id");

/** An AR "!" marker (app-only): what the detector saw, or where the player tapped. */
export const Marker = z.strictObject({
  /** A species id from the catalogue. */
  label: SpeciesId,
  confidence: z.number().min(0).max(1),
  /** The detector's screen bounding box, in dp. */
  box: z.strictObject({
    x: z.number(),
    y: z.number(),
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
  }),
  /** The world position from the AR hit test, in metres. */
  anchor: z.tuple([z.number(), z.number(), z.number()]),
  source: z.enum(["detected", "tapped"]),
});
export type Marker = z.infer<typeof Marker>;
