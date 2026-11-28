import { z } from "zod";

/** The 22 item categories, one Local family each (SPEC "Item categories and Local families"). */
export const ItemCategory = z.enum(["not implemented"]);
export type ItemCategory = z.infer<typeof ItemCategory>;
