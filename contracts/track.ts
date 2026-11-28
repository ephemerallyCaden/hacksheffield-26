import { z } from "zod";

/** One faked position on the demo walk: `offsetMs` from the start of the walk, and a latitude and longitude. */
export const TrackPosition = z.strictObject({
  offsetMs: z.number().int().min(0),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type TrackPosition = z.infer<typeof TrackPosition>;

/**
 * The app's "Simulate walk" track (#158, design/map/DEMO-AREA.md → Simulated walk). App-only data bundled to fake a
 * position: it is never sent to the server, which only ever sees H3 cells (P1).
 */
export const DemoTrack = z
  .array(TrackPosition)
  .min(2)
  .superRefine((positions, ctx) => {
    positions.forEach((position, i) => {
      if (i > 0 && position.offsetMs <= positions[i - 1].offsetMs) {
        ctx.addIssue({ code: "custom", path: [i, "offsetMs"], message: "offsets must be strictly increasing" });
      }
    });
  });
export type DemoTrack = z.infer<typeof DemoTrack>;
