import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FIXTURE_CONTRACTS } from "../../contracts/registry";
import { loadEnv } from "@/server/env";

const ROOT = path.join(import.meta.dirname, "..", "..");
const exists = (relativePath: string): boolean => existsSync(path.join(ROOT, relativePath));
const read = (relativePath: string): string => readFileSync(path.join(ROOT, relativePath), "utf8");

describe("No AI in the app: the dead find-path AI pieces are removed (#415)", () => {
  test("The classify code, its contracts and its provider clients are gone, and the app no longer depends on @google/genai or groq-sdk", () => {
    for (const file of [
      "src/server/ai",
      "contracts/ai-response.ts",
      "contracts/classify-result.ts",
      "contracts/classify-prompt.ts",
      "pipeline/record-ai-fixtures.mjs",
    ]) {
      expect(exists(file), file).toBe(false);
    }
    const { dependencies = {}, devDependencies = {} } = JSON.parse(read("package.json"));
    const packages = Object.keys({ ...dependencies, ...devDependencies });
    expect(packages).not.toContain("@google/genai");
    expect(packages).not.toContain("groq-sdk");
  });

  test("Its fixtures are gone: fixtures/ai/ and fixtures/classify-result/ no longer exist, and contracts/registry.ts has no ai/* or classify-result entry", () => {
    expect(exists("fixtures/ai"), "fixtures/ai").toBe(false);
    expect(exists("fixtures/classify-result"), "fixtures/classify-result").toBe(false);
    const dirs = FIXTURE_CONTRACTS.map(({ dir }) => dir);
    expect(dirs.filter((dir) => dir.startsWith("ai/") || dir === "classify-result")).toEqual([]);
  });

  test("The server no longer reads GEMINI_API_KEY or GROQ_API_KEY: loadEnv drops them, and .env.example doesn't list them", () => {
    const env = loadEnv({ GEMINI_API_KEY: "not-a-real-key", GROQ_API_KEY: "not-a-real-key" });
    expect(env).not.toHaveProperty("GEMINI_API_KEY");
    expect(env).not.toHaveProperty("GROQ_API_KEY");
    expect(read(".env.example")).not.toMatch(/GEMINI_API_KEY|GROQ_API_KEY/);
  });
});
