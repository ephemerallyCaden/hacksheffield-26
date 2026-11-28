import "server-only";
import type { ClassifyResult } from "../../../contracts/classify-result";
import type { LocalCatalogue } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import type { EnvSource } from "@/server/env";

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
};

/** A classification, or "developing" when both providers failed or timed out: never a guess. */
export type ClassifyOutcome = { status: "classified"; result: ClassifyResult } | { status: "developing" };

export const PROVIDER_TIMEOUT_MS = 8000;

/** Identifies the object in an AR snapshot as a catalogue species, or "none": Gemini first, then Groq on a 429. */
export async function classifySnapshot(snapshot: Snapshot, options: ClassifyOptions): Promise<ClassifyOutcome> {
  void snapshot;
  void options;
  throw new Error("not implemented");
}
