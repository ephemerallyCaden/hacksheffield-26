import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Progression } from "../../../contracts/progression";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import bundled from "./attribution.json";
import { oddsView, parseAttribution, type CreditSection } from "./credits";

const markdown = readFileSync(new URL("../../../ATTRIBUTION.md", import.meta.url), "utf8");
const progression = Progression.parse(progressionJson);
const credits = bundled as CreditSection[];

const urls = (sections: CreditSection[]) =>
  sections.flatMap((section) =>
    section.blocks.flatMap((block) => (block.kind === "text" ? [block.spans] : block.rows.flat())).flat().flatMap((span) => span.url ?? []),
  );

describe("Credits (#64)", () => {
  it("lists every source in ATTRIBUTION.md: the bundled list matches the file", () => {
    expect(credits, "mobile/src/credits/attribution.json is out of date: regenerate it from ATTRIBUTION.md with parseAttribution").toEqual(
      parseAttribution(markdown),
    );
    const headings = (markdown.match(/^## .+$/gm) ?? []).map((line) => line.slice(3).replace(/\s*\(.*\)$/, ""));
    expect(credits.map((section) => section.heading)).toEqual(headings);
    const linked = [...markdown.matchAll(/\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g)].map((match) => match[1]);
    expect(urls(credits)).toEqual(linked);
  });

  it("shows the tier odds of each rarity band from Progression, and Waypoints per tier only when Progression has them", () => {
    const view = oddsView(progression);
    expect(view.tiers).toEqual(["common", "uncommon", "rare", "legendary"]);
    expect(view.bands).toEqual([
      { label: "Rarity 0–39", odds: ["70%", "25%", "5%", "0%"] },
      { label: "Rarity 40–69", odds: ["40%", "40%", "17%", "3%"] },
      { label: "Rarity 70–89", odds: ["15%", "35%", "40%", "10%"] },
      { label: "Rarity 90–100", odds: ["5%", "20%", "50%", "25%"] },
    ]);
    const up = view.rules.find((rule) => rule.includes("street piano"));
    for (const kind of ["ornate door window", "industrial relic", "old transport", "hidden path", "oddity"]) expect(up).toContain(kind);
    const down = view.rules.find((rule) => rule.includes("street furniture"));
    for (const kind of ["buildings", "signposts", "tree", "flower plant"]) expect(down).toContain(kind);
    expect(view.rules.some((rule) => rule.includes("Off the Grid"))).toBe(true);
    expect(view.waypoints).toBeNull();

    const economy = { ...progression, waypointsPerTier: { common: 5, uncommon: 10, rare: 25, legendary: 60 }, offGridMultiplier: 2 };
    expect(oddsView(economy).waypoints).toEqual({ perTier: ["5", "10", "25", "60"], offGrid: "Off the Grid finds earn 2× Waypoints." });
  });
});
