import { z } from "zod";
import { H3Cell } from "./h3-cell";

/**
 * A request to buy a cosmetic, from inside its district. Strict, and with no coordinates:
 * the server only ever sees the player's res-9 H3 cell (AGENTS.md P1).
 */
export const PurchaseRequest = z.strictObject({
  clientId: z.uuid(),
  cosmeticId: z.string().min(1),
  h3: H3Cell(9),
});
export type PurchaseRequest = z.infer<typeof PurchaseRequest>;

/** The server's answer to a purchase: the outcome, the player's new Waypoints balance and the cosmetics they own. */
export const PurchaseResult = z.strictObject({
  status: z.enum(["bought", "owned", "too-poor", "wrong-district"]),
  waypoints: z.number().int().min(0),
  cosmetics: z.array(z.string().min(1)),
});
export type PurchaseResult = z.infer<typeof PurchaseResult>;
