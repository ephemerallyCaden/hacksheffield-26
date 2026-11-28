import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { LocalCatalogue } from "../../contracts/local-catalogue";

const CATALOGUE_FILE = path.join(process.cwd(), "catalogue", "locals.v1.json");

/** Validates raw catalogue data against `LocalCatalogue` and the cross-entry rules; throws naming the bad id. */
export function parseCatalogue(data: unknown): LocalCatalogue {
  const result = LocalCatalogue.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid catalogue: ${problems.join("; ")}`);
  }
  const catalogue = result.data;
  const families = new Set(catalogue.filter((entry) => entry.kind === "family").map((entry) => entry.family));
  const orphans = catalogue.filter((entry) => entry.kind === "species" && !families.has(entry.family));
  if (orphans.length > 0) {
    const names = orphans.map((entry) => `${entry.id} (family ${entry.family})`);
    throw new Error(`Invalid catalogue: species with no family entry: ${names.join(", ")}`);
  }
  return catalogue;
}

/** Loads and validates the shipped `catalogue/locals.v1.json`. */
export async function loadCatalogue(): Promise<LocalCatalogue> {
  return parseCatalogue(JSON.parse(await readFile(CATALOGUE_FILE, "utf8")));
}
