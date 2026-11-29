import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import catalogue from "../../catalogue/locals.v1.json";

const require = createRequire(import.meta.url);
const { DESIGNS } = require("./designs.mjs") as { DESIGNS: Record<string, unknown> };
const catalogueBadges = new Set(
  catalogue.filter(({ kind }) => kind === "family").map(({ family }) => `${family}-badge`),
);

describe("family badge art", () => {
  it("only keeps designs for catalogue family badges", () => {
    const obsoleteDesigns = Object.keys(DESIGNS).filter((id) => !catalogueBadges.has(id));
    expect(obsoleteDesigns).toEqual([]);
  });

  it("ships the designed family badge PNGs and their contact sheet", () => {
    const assets = new URL("../../mobile/assets/icons/", import.meta.url);
    const pngs = readdirSync(assets).filter((name) => name.endsWith(".png"));
    const expected = ["_contact.png", ...Object.keys(DESIGNS).map((badge) => `${badge}.png`)];
    expect(pngs.sort()).toEqual(expected.sort());
  });
});
