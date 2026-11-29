// The classify prompt and response schema, shared by src/server/ai/classify.ts and
// pipeline/record-ai-fixtures.mjs (#122), so a recorded fixture always answers the request the server sends.
// No imports: the recorder loads this file with Node's built-in type stripping.

/** A catalogue species as the classify prompt names it. */
export type PromptSpecies = { id: string; matchHint: string };

/** The longest `placeLore` the model may write. */
export const MAX_LORE_WORDS = 20;

/**
 * The classify prompt for the given species and item categories. With place facts it also asks for a
 * `placeLore` written from those facts only; without, nothing about the place is said.
 */
export function classifyPrompt(
  species: readonly PromptSpecies[],
  categories: readonly string[],
  facts: readonly { text: string }[],
): string {
  return [
    "You identify the main real-world object in a snapshot taken from a phone's AR view.",
    "Answer only with JSON that matches the given schema.",
    "",
    'Species (pick the one that matches the main object, or "none"):',
    ...species.map((entry) => `- ${entry.id}: ${entry.matchHint}`),
    "",
    `Families (the category of the main object, or "none"): ${categories.join(", ")}.`,
    "",
    "Rules:",
    '- speciesId must be "none" unless the main object clearly is that species. Never guess a species.',
    '- If the image shows a screen (a monitor, phone or TV displaying something), set isScreen true, and speciesId and family "none".',
    '- If there is no clear object (a blank wall, a blur, darkness), set speciesId and family "none".',
    '- contentFlag is "people" if a person is the main subject, "unsafe" for unsafe content, otherwise "ok".',
    "- confidence is 0 to 1. evidence is one short sentence.",
    ...(facts.length === 0
      ? []
      : [
          `- placeLore is one line, at most ${MAX_LORE_WORDS} words, that the creature living in this object says about where it was found.`,
          "  Use only the place facts below. Never add anything that isn't in them.",
          "",
          "Place facts:",
          ...facts.map((fact) => `- ${fact.text}`),
        ]),
  ].join("\n");
}

/**
 * ClassifyResult (contracts/classify-result.ts) without `provider`, which the server adds after the call, as a
 * JSON schema. `placeLore` is asked for only when there are place facts to write it from.
 */
export function classifySchema(
  species: readonly PromptSpecies[],
  categories: readonly string[],
  withLore: boolean,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    object: { type: "string", description: "What the main object is, in at most 4 words" },
    speciesId: { type: "string", enum: ["none", ...species.map((entry) => entry.id)] },
    family: { type: "string", enum: ["none", ...categories] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    evidence: { type: "string", description: "One short sentence: what in the image supports the answer" },
    isScreen: { type: "boolean" },
    contentFlag: { type: "string", enum: ["ok", "people", "unsafe"] },
  };
  const required = ["object", "speciesId", "family", "confidence", "evidence", "isScreen", "contentFlag"];
  if (withLore) {
    properties.placeLore = {
      type: "string",
      description: `The creature's line about the place, at most ${MAX_LORE_WORDS} words`,
    };
    required.push("placeLore");
  }
  return { type: "object", properties, required, additionalProperties: false };
}
