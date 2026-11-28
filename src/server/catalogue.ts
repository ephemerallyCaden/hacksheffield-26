import "server-only";
import type { LocalCatalogue } from "../../contracts/local-catalogue";

/** Validates raw catalogue data against `LocalCatalogue` and the cross-entry rules; throws naming the bad id. */
export function parseCatalogue(data: unknown): LocalCatalogue {
  void data;
  throw new Error("not implemented");
}

/** Loads and validates the shipped `catalogue/locals.v1.json`. */
export async function loadCatalogue(): Promise<LocalCatalogue> {
  throw new Error("not implemented");
}
