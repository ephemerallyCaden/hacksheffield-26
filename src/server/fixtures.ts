import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { type EnvSource, isDemoMode } from "@/server/env";

const FIXTURES_DIR = path.join(process.cwd(), "fixtures");

/** The log label for a path relative to `fixtures/`, with `/` on every OS. */
export function fixtureLabel(relative: string, sep: string = path.sep): string {
  return `fixtures/${relative.split(sep).join("/")}`;
}

/**
 * Loads `fixtures/<relativePath>` and validates it against its contract, when `DEMO_MODE=fixtures`.
 * Returns null when demo mode is off, so callers fall through to the real service. Logs every use (AGENTS.md C2).
 */
export async function loadFixture<T>(
  relativePath: string,
  schema: z.ZodType<T>,
  source: EnvSource = process.env,
): Promise<T | null> {
  if (!isDemoMode(source)) return null;
  const file = path.resolve(FIXTURES_DIR, relativePath);
  if (!file.startsWith(FIXTURES_DIR + path.sep) || !file.endsWith(".json")) {
    throw new Error(`Not a fixture path: ${relativePath}`);
  }
  const data = schema.parse(JSON.parse(await readFile(file, "utf8")));
  console.info(`[demo] using fixture data: ${fixtureLabel(path.relative(FIXTURES_DIR, file))}`);
  return data;
}
