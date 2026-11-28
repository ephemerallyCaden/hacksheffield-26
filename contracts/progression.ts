import { z } from "zod";

/** Tier-roll rules (SPEC "Contracts", phase 2). Not implemented yet (#52). */
export const Progression: z.ZodType = z.never();
export type Progression = z.infer<typeof Progression>;
