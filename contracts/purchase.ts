import { z } from "zod";

/** A request to buy a cosmetic, from inside its district. Not implemented yet (#230). */
export const PurchaseRequest: z.ZodType = z.never();

/** The server's answer to a purchase. Not implemented yet (#230). */
export const PurchaseResult: z.ZodType = z.never();
