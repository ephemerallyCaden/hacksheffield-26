import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { LocalCatalogue } from "../contracts/local-catalogue";
import { parseCatalogue } from "@/server/catalogue";

const raw: unknown = JSON.parse(readFileSync(path.join(process.cwd(), "catalogue", "locals.v1.json"), "utf8"));

describe("shipped catalogue", () => {
  test("validates against LocalCatalogue, every id is unique, and every species' family has a family entry", () => {
    expect(LocalCatalogue.safeParse(raw).success).toBe(true);
    const catalogue = parseCatalogue(raw);

    const ids = catalogue.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);

    const families = catalogue.filter((entry) => entry.kind === "family").map((entry) => entry.family);
    const species = catalogue.filter((entry) => entry.kind === "species");
    expect(species.length).toBeGreaterThan(0);
    for (const entry of species) expect(families, `${entry.id} names family ${entry.family}`).toContain(entry.family);
  });
});
