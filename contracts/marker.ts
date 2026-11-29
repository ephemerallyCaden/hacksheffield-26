import { z } from "zod";
import catalogue from "../catalogue/locals.v1.json" with { type: "json" };

/**
 * A catalogue id in kebab-case (`traffic-cone`). Raw detector class names (`traffic cone`) never cross the API.
 */
export const SpeciesId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "a kebab-case species id");

const MARKER_IDS: ReadonlySet<string> = new Set(
  catalogue.filter((entry) => entry.kind === "species" || entry.kind === "family").map((entry) => entry.id),
);

/** What a "!" can name: a catalogue species or family id (`traffic-cone`, `church-chapel`), never a unique. */
export const MarkerId = SpeciesId.refine((id) => MARKER_IDS.has(id), "a catalogue species or family id");

/** An AR "!" marker (app-only): what the on-device detector saw. */
export const Marker = z.strictObject({
  /** A species or family id from the catalogue. */
  label: MarkerId,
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
  source: z.enum(["detected"]),
});
export type Marker = z.infer<typeof Marker>;
