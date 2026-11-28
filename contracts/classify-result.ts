import { z } from "zod";
import { ItemCategory } from "./item-category";

/** What the AI identified in a snapshot (server-only). */
export const ClassifyResult = z.strictObject({
  object: z
    .string()
    .min(1)
    .refine((text) => text.trim().split(/\s+/).length <= 4, "at most 4 words"),
  /** A candidate species id from the catalogue, or "none". */
  speciesId: z.string().min(1),
  family: z.union([ItemCategory, z.literal("none")]),
  /** For UX only, never a gate. */
  confidence: z.number().min(0).max(1),
  evidence: z.string(),
  provider: z.enum(["gemini", "groq"]),
  isScreen: z.boolean(),
  contentFlag: z.enum(["ok", "people", "unsafe"]),
  /** Phase 3: the Local's line about the real place. */
  placeLore: z
    .string()
    .min(1)
    .refine((text) => text.trim().split(/\s+/).length <= 20, "at most 20 words")
    .optional(),
});
export type ClassifyResult = z.infer<typeof ClassifyResult>;
