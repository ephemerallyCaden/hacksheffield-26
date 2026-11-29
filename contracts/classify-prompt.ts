/** A catalogue species as the classify prompt names it. */
export type PromptSpecies = { id: string; matchHint: string };

/** The classify prompt (#122): what the server and pipeline/record-ai-fixtures.mjs both send. */
export function classifyPrompt(
  _species: readonly PromptSpecies[],
  _categories: readonly string[],
  _facts: readonly { text: string }[],
): string {
  throw new Error("not implemented");
}

/** The classify response schema (#122): ClassifyResult without `provider`, as a JSON schema. */
export function classifySchema(
  _species: readonly PromptSpecies[],
  _categories: readonly string[],
  _withLore: boolean,
): Record<string, unknown> {
  throw new Error("not implemented");
}
