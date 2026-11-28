import { z } from "zod";
import { ItemCategory } from "./item-category";

/** What a Local is: a category's fallback family, a pre-made species, or a one-of-a-kind unique. */
export const LocalKind = z.enum(["family", "species", "unique"]);
export type LocalKind = z.infer<typeof LocalKind>;

function atMostWords(max: number) {
  return z
    .string()
    .min(1)
    .refine((text) => text.trim().split(/\s+/).length <= max, `at most ${max} words`);
}

/** One entry of a family's loot list. */
export const LootItem = z.strictObject({ id: z.string().min(1), name: z.string().min(1), icon: z.string().min(1) });
export type LootItem = z.infer<typeof LootItem>;

const entryFields = {
  id: z.string().min(1),
  name: z.string().min(1),
  family: ItemCategory,
  model: z.string().min(1),
  sprite: z.string().min(1),
  lore: atMostWords(40),
  matchHint: atMostWords(12),
};

/** A catalogue entry. Strict, so no location field can slip in: where a Unique lives is server-only. */
export const CatalogueEntry = z.discriminatedUnion("kind", [
  z.strictObject({ ...entryFields, kind: z.literal("family"), loot: z.array(LootItem).min(1) }),
  z.strictObject({ ...entryFields, kind: z.literal("species") }),
  z.strictObject({ ...entryFields, kind: z.literal("unique") }),
]);
export type CatalogueEntry = z.infer<typeof CatalogueEntry>;

/** The catalogue shipped in the app. Phase 1 allows at most one family entry per category. */
export const LocalCatalogue = z.array(CatalogueEntry).superRefine((entries, ctx) => {
  const ids = new Set<string>();
  const families = new Set<ItemCategory>();
  entries.forEach((entry, i) => {
    if (ids.has(entry.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: `duplicate id ${entry.id}` });
    ids.add(entry.id);
    if (entry.kind !== "family") return;
    if (families.has(entry.family)) {
      ctx.addIssue({ code: "custom", path: [i, "family"], message: `more than one family entry for ${entry.family}` });
    }
    families.add(entry.family);
  });
});
export type LocalCatalogue = z.infer<typeof LocalCatalogue>;
