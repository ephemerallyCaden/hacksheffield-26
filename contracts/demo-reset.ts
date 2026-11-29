import { z } from "zod";

/**
 * The server's answer to Debug's Reset to demo start (`POST /api/demo/reset`, #510): what re-seeding the caller's own
 * player wrote, its past finds, the badges they dropped and the Waypoints they paid (#398). It never names a device or a
 * player (AGENTS.md C1).
 */
export const DemoReset = z.strictObject({
  finds: z.number().int().min(0),
  badges: z.number().int().min(0),
  waypoints: z.number().int().min(0),
});
export type DemoReset = z.infer<typeof DemoReset>;
