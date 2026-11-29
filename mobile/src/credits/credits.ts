import type { Progression } from "../../../contracts/progression";
import type { Tier } from "../../../contracts/tier";

/** A run of credit text; a Markdown link keeps its target. */
export type Span = { text: string; url?: string };

/** One block of an `ATTRIBUTION.md` section, in file order: a paragraph, or a table with its header. */
export type CreditBlock = { kind: "text"; spans: Span[] } | { kind: "table"; columns: string[]; rows: Span[][][] };

/** One `## ` section of `ATTRIBUTION.md`. */
export type CreditSection = { heading: string; blocks: CreditBlock[] };

export function parseAttribution(_markdown: string): CreditSection[] {
  throw new Error("not implemented");
}

/** The Waypoints fields #230 adds to `Progression`. */
type Economy = { waypointsPerTier?: Record<Tier, number>; offGridMultiplier?: number };

export type OddsView = {
  tiers: Tier[];
  bands: { label: string; odds: string[] }[];
  rules: string[];
  waypoints: { tiers: string[]; offGrid: string } | null;
};

export function oddsView(_progression: Pick<Progression, "bands" | "categoryNudge" | "offlineBonus"> & Economy): OddsView {
  throw new Error("not implemented");
}
