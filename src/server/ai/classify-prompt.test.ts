import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { classifyPrompt, classifySchema } from "../../../contracts/classify-prompt";
import { HexInfoSample } from "../../../contracts/hex-info";
import { ItemCategory } from "../../../contracts/item-category";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import { classifySnapshot } from "@/server/ai/classify";

const ROOT = path.join(import.meta.dirname, "..", "..", "..");
const read = (relativePath: string): string => readFileSync(path.join(ROOT, relativePath), "utf8");

const catalogue = LocalCatalogue.parse(JSON.parse(read("catalogue/locals.v1.json")));
const species = catalogue.filter((entry) => entry.kind === "species");
const facts = HexInfoSample.parse(JSON.parse(read("fixtures/rarity/sample.v1.json"))).find(
  (hex) => hex.h3 === "8919420cbb7ffff",
)!.placeFacts!;

/** The Gemini request params the server sends for a snapshot, with or without place facts. */
async function serverRequest(placeFacts: typeof facts) {
  let sent: Record<string, unknown> | undefined;
  await classifySnapshot(
    { base64: "AAAA", mimeType: "image/jpeg" },
    {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      placeFacts,
      providers: {
        gemini: async (params) => {
          sent = params;
          return JSON.parse(read("fixtures/ai/gemini/traffic-cone.json"));
        },
        groq: async () => {
          throw new Error("not called");
        },
      },
    },
  );
  const request = sent as { input: { type: string; text?: string }[]; response_format: { schema: unknown } };
  return { text: request.input.find((part) => part.type === "text")?.text, schema: request.response_format.schema };
}

describe("one classify prompt and schema (#122)", () => {
  test("The recorder and the server build the prompt and schema from one module", async () => {
    for (const placeFacts of [[], facts]) {
      const { text, schema } = await serverRequest(placeFacts);
      expect(text).toBe(classifyPrompt(species, ItemCategory.options, placeFacts));
      expect(schema).toEqual(classifySchema(species, ItemCategory.options, placeFacts.length > 0));
    }

    const recorder = read("pipeline/record-ai-fixtures.mjs");
    expect(recorder).toMatch(/import \{[^}]*classifyPrompt[^}]*classifySchema[^}]*\} from "\.\.\/contracts\/classify-prompt\.ts"/);
    expect(recorder, "the recorder keeps no copy of the prompt").not.toContain("You identify the main real-world object");
    expect(recorder, "the recorder keeps no copy of the schema").not.toContain("additionalProperties");
  });
});
