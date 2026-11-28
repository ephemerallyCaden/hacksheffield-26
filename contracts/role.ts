import { z } from "zod";
import type { ItemCategory } from "./item-category";

/** The 5 explorer roles (SPEC "Item categories and Local families"). */
export const Role = z.enum(["Architect", "Artist", "Naturalist", "Engineer", "Wanderer"]);
export type Role = z.infer<typeof Role>;

/** The role each item category's Locals give, one per category. */
export const CATEGORY_ROLE: Readonly<Record<ItemCategory, Role>> = {} as Record<ItemCategory, Role>;
