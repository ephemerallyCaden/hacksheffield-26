import { z } from "zod";
import { MarkerId } from "./marker";

/**
 * The fields of a find upload; the snapshot travels alongside as the multipart JPEG (≤ 1 MB).
 * Strict, and with no coordinates: the server only ever sees the H3 cell (AGENTS.md P1).
 */
export const FindRequest = z.strictObject({
  clientId: z.uuid(),
  h3: z.string().regex(/^[0-9a-f]{15}$/, "an H3 cell index"),
  takenAt: z.iso.datetime({ offset: true }),
  simulated: z.boolean(),
  /** The marker's label (a catalogue species or family id). */
  marker: MarkerId,
  /** Made with no signal (phase 2): the find earns +1 tier. */
  offline: z.boolean().default(false),
});
export type FindRequest = z.infer<typeof FindRequest>;
