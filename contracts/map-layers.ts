import { z } from "zod";

/** The public map overlays (SPEC "Contracts", phase 2). Not implemented yet (#52). */
export const MapLayers: z.ZodType = z.never();
export type MapLayers = z.infer<typeof MapLayers>;
