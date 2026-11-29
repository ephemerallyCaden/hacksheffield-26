import { z } from "zod";

const Point = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);

/** A real street's kind, from its OpenStreetMap `highway` tag. */
export const StreetKind = z.enum(["primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "pedestrian", "footway", "path", "steps"]);

/** One way's run through the board: its kind, whether it has a name (explored hexes show those, #332), and its points as [lat, lng]. */
export const StreetWay = z.strictObject({ kind: StreetKind, named: z.boolean(), points: z.array(Point).min(2) });
export type StreetWay = z.infer<typeof StreetWay>;

/**
 * The demo board's real streets (`pipeline/map-streets.mjs`, #312), from OpenStreetMap: `map:demo` draws them into the
 * fog's street mask, so the way shows through the fog of war. Public roads, not anyone's trail, so it isn't secret (P1).
 */
export const StreetPack = z.strictObject({
  source: z.string().min(1),
  queried: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ways: z.array(StreetWay).min(1),
});
export type StreetPack = z.infer<typeof StreetPack>;
