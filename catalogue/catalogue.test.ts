import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { ItemCategory } from "../contracts/item-category";
import { LocalCatalogue } from "../contracts/local-catalogue";
import { parseCatalogue } from "@/server/catalogue";

const read = (...parts: string[]): string => readFileSync(path.join(process.cwd(), ...parts), "utf8");
const raw: unknown = JSON.parse(read("catalogue", "locals.v1.json"));

/** The ids of the creature GLBs shipped in the app (`mobile/assets/models/<id>.glb`). */
const glbIds = readdirSync(path.join(process.cwd(), "mobile", "assets", "models"))
  .filter((file) => file.endsWith(".glb"))
  .map((file) => path.basename(file, ".glb"));

/** The `- Key: value` fields of each `## <id>` brief under "# Later creatures" in creatures.md. */
function laterBriefs(markdown: string): Map<string, Record<string, string>> {
  const later = markdown.split(/^# Later creatures.*$/m)[1] ?? "";
  const briefs = new Map<string, Record<string, string>>();
  for (const section of later.split(/^## /m).slice(1)) {
    const [heading = "", ...lines] = section.split("\n");
    const fields: Record<string, string> = {};
    for (const line of lines) {
      const match = /^- ([^:]+):\s*(.*)$/.exec(line);
      if (match) fields[match[1]] = match[2].trim();
    }
    briefs.set(heading.trim(), fields);
  }
  return briefs;
}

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

  // The families with their own creature model, and that model's id; publish writes `<model>.glb` for each.
  const FAMILY_MODELS: Record<string, string> = {
    "street-furniture": "street-furniture",
    oddity: "oddity",
    "flower-plant": "flower-plant",
    "church-chapel": "cathedral-golem",
    "street-piano": "street-piano",
  };

  test("each family entry's id is its family, and a family with its own model uses that model for its model and sprite, not a shared family-fallback", () => {
    const families = parseCatalogue(raw).filter((entry) => entry.kind === "family");
    for (const [id, model] of Object.entries(FAMILY_MODELS)) {
      const entry = families.find((family) => family.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.family, `${id} family`).toBe(id);
      expect(entry?.model, `${id} model`).toBe(model);
    }
    for (const entry of families) {
      expect(entry.id, `${entry.id} id`).toBe(entry.family);
      expect(entry.sprite, `${entry.id} sprite`).toBe(entry.model === "family-fallback" ? entry.id : entry.model);
    }
  });

  test("no two family entries share a model", () => {
    const models = parseCatalogue(raw)
      .filter((entry) => entry.kind === "family")
      .map((entry) => entry.model)
      .filter((model) => model !== "family-fallback");
    expect(models.length).toBeGreaterThan(1);
    expect(new Set(models).size, `family models: ${models.join(", ")}`).toBe(models.length);
  });

  test("has exactly one family entry for each of the 22 ItemCategory values, and families without their own model use the shared fallback model", () => {
    const catalogue = parseCatalogue(raw);
    const families = catalogue.filter((entry) => entry.kind === "family");
    for (const category of ItemCategory.options) {
      expect(families.filter((entry) => entry.family === category), category).toHaveLength(1);
    }
    expect(families).toHaveLength(ItemCategory.options.length);

    for (const entry of families) {
      if (!(entry.id in FAMILY_MODELS)) {
        expect(entry.model, `${entry.id} model`).toBe("family-fallback");
      }
    }
  });

  test("every Local in mobile/assets/models/ has exactly one catalogue entry that uses its model and sprite, and every catalogue model other than family-fallback has a GLB in mobile/assets/models/", () => {
    const catalogue = parseCatalogue(raw);
    expect(glbIds.length).toBeGreaterThan(0);
    for (const id of glbIds) {
      const users = catalogue.filter((entry) => entry.model === id);
      expect(
        users.map((entry) => entry.id),
        `entries using ${id}.glb`,
      ).toHaveLength(1);
      expect(users[0]?.sprite, `${id} sprite`).toBe(id);
    }
    for (const entry of catalogue) {
      if (entry.model === "family-fallback") continue;
      expect(glbIds, `${entry.id} model ${entry.model}.glb`).toContain(entry.model);
    }
  });

  test("adds the gallery species Twinkle, Mochi, Seraphine, Belle, Daffy, Dandy, Foxy and Pip, each with lore and a matchHint naming its specific object", () => {
    const NEW_SPECIES = [
      { id: "christmas-lights", name: "Twinkle", family: "street-furniture", object: /christmas lights/i },
      { id: "cat", name: "Mochi", family: "wildlife", object: /\bcat\b/i },
      { id: "cathedral-angel", name: "Seraphine", family: "statue-monument", object: /stone angel statue/i },
      { id: "flower-bluebell", name: "Belle", family: "flower-plant", object: /bluebell/i },
      { id: "flower-daffodil", name: "Daffy", family: "flower-plant", object: /daffodil/i },
      { id: "flower-dandelion", name: "Dandy", family: "flower-plant", object: /dandelion/i },
      { id: "flower-foxglove", name: "Foxy", family: "flower-plant", object: /foxglove/i },
      { id: "flower-poppy", name: "Pip", family: "flower-plant", object: /poppy/i },
    ] as const;
    const catalogue = parseCatalogue(raw);
    for (const expected of NEW_SPECIES) {
      const entry = catalogue.find((e) => e.id === expected.id);
      expect(entry, expected.id).toBeDefined();
      expect(entry?.kind, `${expected.id} kind`).toBe("species");
      expect(entry?.name, `${expected.id} name`).toBe(expected.name);
      expect(entry?.family, `${expected.id} family`).toBe(expected.family);
      expect(entry?.model, `${expected.id} model`).toBe(expected.id);
      expect(entry?.sprite, `${expected.id} sprite`).toBe(expected.id);
      expect(entry?.matchHint, `${expected.id} matchHint`).toMatch(expected.object);
    }
  });

  test("the church-chapel family is Gargle, using the cathedral-golem model (it replaces Belfrey)", () => {
    const entry = parseCatalogue(raw).find((e) => e.kind === "family" && e.family === "church-chapel");
    expect(entry?.name).toBe("Gargle");
    expect(entry?.model).toBe("cathedral-golem");
    expect(entry?.sprite).toBe("cathedral-golem");
  });

  test("the street-piano family is Plinkle, using its own street-piano model", () => {
    const entry = parseCatalogue(raw).find((e) => e.kind === "family" && e.family === "street-piano");
    expect(entry?.name).toBe("Plinkle");
    expect(entry?.model).toBe("street-piano");
    expect(entry?.sprite).toBe("street-piano");
  });

  test("the remaining families keep family-fallback, are rewritten with a name for one specific object, and each has a design brief under Later creatures in creatures.md", () => {
    // The #71 placeholder names the art owner retired (Plinkle stays).
    const RETIRED = [
      "Mortarling",
      "Gablewick",
      "Belfrey",
      "Plinthkin",
      "Waystick",
      "Plaquelet",
      "Spraylet",
      "Tesselkin",
      "Knockwhistle",
      "Tillbit",
      "Barkling",
      "Scurrit",
      "Ripplet",
      "Archling",
      "Forgekin",
      "Clanklet",
      "Lookling",
      "Ginnelkin",
    ];
    const TEMPLATE = ["Kind", "Object", "Family", "Name", "Personality", "Look", "Must have", "Avoid", "Notes"];
    const briefs = laterBriefs(read("design", "creatures", "input", "creatures.md"));
    const placeholders = parseCatalogue(raw).filter((e) => e.kind === "family" && e.model === "family-fallback");
    expect(placeholders.map((e) => e.id).sort()).toEqual(ItemCategory.options.filter((c) => !(c in FAMILY_MODELS)).sort());

    for (const entry of placeholders) {
      expect(RETIRED, `${entry.id} name`).not.toContain(entry.name);
      const brief = briefs.get(entry.id);
      expect(brief, `${entry.id} brief`).toBeDefined();
      for (const key of TEMPLATE) expect(brief?.[key], `${entry.id} brief ${key}`).toBeTruthy();
      expect(brief?.Kind, `${entry.id} brief Kind`).toBe("family");
      expect(brief?.Name, `${entry.id} brief Name`).toBe(entry.name);
      expect(brief?.Object, `${entry.id} brief Object names one specific object`).toMatch(/^an? /);
      expect(brief?.Object, `${entry.id} brief Object names one specific object`).not.toMatch(/\bany\b/);
    }
  });

  test("LocalCatalogue family entries no longer carry a loot list, and catalogue/locals.v1.json drops them", () => {
    const entries = raw as Array<Record<string, unknown>>;
    const families = entries.filter((entry) => entry.kind === "family");
    expect(families.length).toBeGreaterThan(0);
    for (const family of families) expect(Object.keys(family), `${String(family.id)} has no loot`).not.toContain("loot");

    const withLoot = entries.map((entry) =>
      entry.kind === "family" ? { ...entry, loot: [{ id: "hi-vis-sash", name: "Hi-Vis Sash", icon: "icons/hi-vis-sash.png" }] } : entry,
    );
    expect(LocalCatalogue.safeParse(withLoot).success, "a family entry with loot fails").toBe(false);
  });
});
