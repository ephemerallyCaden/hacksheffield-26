import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { GeminiInteraction, GroqChatCompletion } from "./ai-response";
import { HexInfoSample } from "./hex-info";

const ROOT = path.join(import.meta.dirname, "..");
const read = (relativePath: string): string => readFileSync(path.join(ROOT, relativePath), "utf8");

// The Diamond's hex, where the demo table is (design/map/DEMO-AREA.md).
const DEMO_TABLE_HEX = "8919420cbb7ffff";
const LORE_FIXTURE = "traffic-cone-place-lore.json";

const sample = () => HexInfoSample.parse(JSON.parse(read("fixtures/rarity/sample.v1.json")));
const withFacts = () => sample().filter((hex) => (hex.placeFacts ?? []).length > 0);

describe("sourced place facts for the demo hexes (#73)", () => {
  test("Each of up to 15 demo hexes (including the demo table's) has up to 3 facts with a source in the rarity data's placeFacts, and the data validates against HexInfo", () => {
    const hexes = withFacts();
    expect(hexes.length).toBeGreaterThan(0);
    expect(hexes.length).toBeLessThanOrEqual(15);
    expect(hexes.map((hex) => hex.h3)).toContain(DEMO_TABLE_HEX);
    for (const hex of hexes) {
      expect(hex.placeFacts!.length).toBeLessThanOrEqual(3);
      for (const fact of hex.placeFacts!) expect(fact.source).toMatch(/^https:\/\//);
    }
  });

  test("Each source (Wikipedia, Geograph captions, OSM names) is listed in ATTRIBUTION.md", () => {
    const attribution = read("ATTRIBUTION.md");
    const sources = new Set(withFacts().flatMap((hex) => hex.placeFacts!.map((fact) => fact.source)));
    expect(sources.size).toBeGreaterThan(0);
    for (const source of sources) expect(attribution, source).toContain(source);
  });

  test("fixtures/ai/{gemini,groq}/ gains one real recorded response with placeLore per provider, for the demo hex", () => {
    const geminiFile = `fixtures/ai/gemini/${LORE_FIXTURE}`;
    const groqFile = `fixtures/ai/groq/${LORE_FIXTURE}`;
    expect(existsSync(path.join(ROOT, geminiFile)), geminiFile).toBe(true);
    expect(existsSync(path.join(ROOT, groqFile)), groqFile).toBe(true);

    const gemini = JSON.parse(GeminiInteraction.parse(JSON.parse(read(geminiFile))).output_text);
    const groq = JSON.parse(GroqChatCompletion.parse(JSON.parse(read(groqFile))).choices[0]!.message.content);
    for (const answer of [gemini, groq]) {
      expect(typeof answer.placeLore).toBe("string");
      expect(answer.placeLore.length).toBeGreaterThan(0);
    }
  });
});
