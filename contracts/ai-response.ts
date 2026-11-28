import { z } from "zod";
import { ClassifyResult } from "./classify-result";

/** What the model returns: a ClassifyResult without `provider`, which the server adds after the call. */
export const ModelClassification = ClassifyResult.omit({ provider: true });
export type ModelClassification = z.infer<typeof ModelClassification>;

/** A model's text output that must be JSON matching ModelClassification. */
const ClassificationText = z.string().superRefine((text, ctx) => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    ctx.addIssue({ code: "custom", message: "model output is not JSON" });
    return;
  }
  const parsed = ModelClassification.safeParse(value);
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: `model output is not a classification: ${parsed.error.message}` });
  }
});

/**
 * A raw `ai.interactions.create()` response from @google/genai (v1beta), as recorded in fixtures/ai/gemini/.
 * Loose: only the fields the server reads are checked; the answer is the JSON in `output_text`.
 */
export const GeminiInteraction = z.looseObject({
  object: z.literal("interaction"),
  status: z.literal("completed"),
  model: z.string().min(1),
  output_text: ClassificationText,
});
export type GeminiInteraction = z.infer<typeof GeminiInteraction>;

/**
 * A raw `chat.completions.create()` response from groq-sdk, as recorded in fixtures/ai/groq/.
 * Loose: only the fields the server reads are checked; the answer is the JSON in `choices[0].message.content`.
 */
export const GroqChatCompletion = z.looseObject({
  object: z.literal("chat.completion"),
  model: z.string().min(1),
  choices: z
    .array(z.looseObject({ message: z.looseObject({ content: ClassificationText }), finish_reason: z.string() }))
    .min(1),
});
export type GroqChatCompletion = z.infer<typeof GroqChatCompletion>;

/**
 * A provider's HTTP error, hand-written (synthetic) in fixtures/ai/errors/: the status the SDK throws with and
 * the error body. Used to test the Gemini → Groq fallback on a 429 and the "developing" result when both fail.
 */
export const ProviderError = z.strictObject({
  synthetic: z.string().min(1),
  provider: z.enum(["gemini", "groq"]),
  status: z.number().int().min(400).max(599),
  body: z.looseObject({ error: z.looseObject({ message: z.string().min(1) }) }),
});
export type ProviderError = z.infer<typeof ProviderError>;
