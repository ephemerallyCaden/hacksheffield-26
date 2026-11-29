import "server-only";
import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import type { ChatCompletionCreateParamsNonStreaming } from "groq-sdk/resources/chat/completions";
import { GeminiInteraction, GroqChatCompletion, ModelClassification } from "../../../contracts/ai-response";
import { classifyPrompt, classifySchema, MAX_LORE_WORDS } from "../../../contracts/classify-prompt";
import type { ClassifyResult } from "../../../contracts/classify-result";
import type { PlaceFact } from "../../../contracts/hex-info";
import { ItemCategory } from "../../../contracts/item-category";
import type { LocalCatalogue } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import { type EnvSource, loadEnv } from "@/server/env";
import { loadFixture } from "@/server/fixtures";

/** An in-app grab of the AR view (P2), base64-encoded. */
export type Snapshot = { base64: string; mimeType: "image/jpeg" | "image/png" };

/**
 * One provider call: the SDK request params in (`ai.interactions.create` for Gemini, `chat.completions.create`
 * for Groq), the raw SDK response out. It throws the SDK's error, which carries an HTTP `status`, on failure.
 */
export type ProviderCall = (params: Record<string, unknown>) => Promise<unknown>;
export type Providers = { gemini: ProviderCall; groq: ProviderCall };

export type ClassifyOptions = {
  catalogue: LocalCatalogue;
  marker: Pick<Marker, "label">;
  env?: EnvSource;
  /** The real SDK clients by default. */
  providers?: Providers;
  /** Per provider; 8 s by default. */
  timeoutMs?: number;
  /** The hex's sourced facts (#73); the model writes `placeLore` from these only. */
  placeFacts?: PlaceFact[];
};

/** A classification, or "developing" when both providers failed or timed out: never a guess. */
export type ClassifyOutcome = { status: "classified"; result: ClassifyResult } | { status: "developing" };

export const PROVIDER_TIMEOUT_MS = 8000;

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GROQ_MODEL = "qwen/qwen3.8-27b";
const DEVELOPING: ClassifyOutcome = { status: "developing" };

type Species = { id: string; family: ItemCategory; matchHint: string };

/**
 * Parses the model's JSON answer. A `placeLore` that is missing, unasked for or over the word limit is dropped
 * (the find then falls back to a fact), so a long line never costs the player their Local.
 */
function parseAnswer(text: string, withLore: boolean): ModelClassification {
  const { placeLore, ...rest } = JSON.parse(text) as Record<string, unknown>;
  const fits = typeof placeLore === "string" && placeLore.trim().split(/\s+/).length <= MAX_LORE_WORDS;
  if (withLore && !fits) console.warn("[ai] placeLore missing or over the word limit: dropped");
  return ModelClassification.parse(withLore && fits ? { ...rest, placeLore } : rest);
}

/** The real SDK clients, created on first use with the server-only keys (C1). */
function sdkProviders(env: EnvSource): Providers {
  const { GEMINI_API_KEY, GROQ_API_KEY } = loadEnv(env);
  return {
    gemini: async (params) => {
      if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
      // Image input to interactions.create is only accepted on v1beta.
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY, apiVersion: "v1beta" });
      return ai.interactions.create(params as Parameters<typeof ai.interactions.create>[0]);
    },
    groq: async (params) => {
      if (!GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");
      const groq = new Groq({ apiKey: GROQ_API_KEY });
      return groq.chat.completions.create(params as unknown as ChatCompletionCreateParamsNonStreaming);
    },
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Turns the model's answer into a result: ids only from the given catalogue, families from the catalogue. */
function toResult(answer: ModelClassification, species: Species[], provider: ClassifyResult["provider"]): ClassifyResult {
  const result: ClassifyResult = { ...answer, provider };
  if (answer.isScreen || answer.contentFlag !== "ok") return { ...result, speciesId: "none", family: "none" };
  if (answer.speciesId === "none") return result;
  const match = species.find((entry) => entry.id === answer.speciesId);
  if (!match) throw new Error(`model returned a species outside the catalogue: ${answer.speciesId}`);
  return { ...result, family: match.family };
}

function errorStatus(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? `HTTP ${status}` : error instanceof Error ? error.message : "unknown error";
}

function isMissingFile(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "ENOENT";
}

/** What a marker with no recorded fixture classifies as in demo mode: nothing in the catalogue, so a miss (#178). */
function demoMiss(label: string): ClassifyOutcome {
  console.info(`[demo] no fixture matched marker "${label}": miss`);
  const result: ClassifyResult = {
    object: "unrecorded object",
    speciesId: "none",
    family: "none",
    confidence: 0,
    evidence: "No demo fixture is recorded for this marker.",
    provider: "gemini",
    isScreen: false,
    contentFlag: "ok",
  };
  return { status: "classified", result };
}

/**
 * The recorded Gemini answer for a marker in demo mode. With place facts it prefers the placeLore recording
 * (`<marker>-place-lore.json`, recorded at the demo table's hex, #73), and falls back to the plain one.
 */
async function demoFixture(label: string, withLore: boolean, env: EnvSource): Promise<GeminiInteraction | null> {
  let loreMissing = false;
  if (withLore) {
    try {
      return await loadFixture(`ai/gemini/${label}-place-lore.json`, GeminiInteraction, env);
    } catch {
      loreMissing = true;
    }
  }
  const fixture = await loadFixture(`ai/gemini/${label}.json`, GeminiInteraction, env);
  if (loreMissing) console.info(`[demo] no place-lore fixture for "${label}": using the plain classify fixture`);
  return fixture;
}

/** Identifies the object in an AR snapshot as a catalogue species, or "none": Gemini first, then Groq on a 429. */
export async function classifySnapshot(snapshot: Snapshot, options: ClassifyOptions): Promise<ClassifyOutcome> {
  const env = options.env ?? process.env;
  const species: Species[] = options.catalogue.filter((entry) => entry.kind === "species");
  const facts = options.placeFacts ?? [];
  const withLore = facts.length > 0;

  if (loadEnv(env).DEMO_MODE === "fixtures") {
    try {
      const fixture = await demoFixture(options.marker.label, withLore, env);
      if (!fixture) return DEVELOPING;
      const answer = parseAnswer(fixture.output_text, withLore);
      return { status: "classified", result: toResult(answer, species, "gemini") };
    } catch (error) {
      if (isMissingFile(error)) return demoMiss(options.marker.label);
      console.warn(`[demo] no usable classify fixture for "${options.marker.label}" (${errorStatus(error)}): developing`);
      return DEVELOPING;
    }
  }

  const providers = options.providers ?? sdkProviders(env);
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  const text = classifyPrompt(species, ItemCategory.options, facts);
  const schema = classifySchema(species, ItemCategory.options, withLore);

  const attempts: { provider: ClassifyResult["provider"]; run: () => Promise<string> }[] = [
    {
      provider: "gemini",
      run: async () => {
        const response = await providers.gemini({
          model: GEMINI_MODEL,
          input: [
            { type: "text", text },
            { type: "image", mime_type: snapshot.mimeType, data: snapshot.base64 },
          ],
          response_format: { type: "text", mime_type: "application/json", schema },
        });
        return GeminiInteraction.parse(response).output_text;
      },
    },
    {
      provider: "groq",
      run: async () => {
        const response = await providers.groq({
          model: GROQ_MODEL,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text },
                { type: "image_url", image_url: { url: `data:${snapshot.mimeType};base64,${snapshot.base64}` } },
              ],
            },
          ],
          response_format: { type: "json_schema", json_schema: { name: "classify_result", schema, strict: true } },
          // Groq's free tier counts an unset max as the model's whole default against ~1000 output tokens a minute.
          max_completion_tokens: 300,
          reasoning_effort: "none",
        });
        return GroqChatCompletion.parse(response).choices[0].message.content;
      },
    },
  ];

  for (const attempt of attempts) {
    try {
      const output = await withTimeout(attempt.run(), timeoutMs);
      const answer = parseAnswer(output, withLore);
      return { status: "classified", result: toResult(answer, species, attempt.provider) };
    } catch (error) {
      console.warn(`[ai] ${attempt.provider} classify failed (${errorStatus(error)})`);
    }
  }
  console.warn("[ai] both providers failed: the snapshot stays developing");
  return DEVELOPING;
}
