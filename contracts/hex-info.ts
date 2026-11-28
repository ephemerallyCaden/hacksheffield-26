import { z } from "zod";

/** Server-only facts about one H3 hex (SPEC "Contracts", phase 2). Not implemented yet (#52). */
export const HexInfo: z.ZodType = z.never();
export type HexInfo = z.infer<typeof HexInfo>;
