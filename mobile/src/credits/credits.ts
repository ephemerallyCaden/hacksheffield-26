import type { ItemCategory } from "../../../contracts/item-category";
import type { Progression } from "../../../contracts/progression";
import { Tier } from "../../../contracts/tier";

/** A run of credit text; a Markdown link keeps its target. */
export type Span = { text: string; url?: string };

/** One block of an `ATTRIBUTION.md` section, in file order: a paragraph, or a table with its header. */
export type CreditBlock = { kind: "text"; spans: Span[] } | { kind: "table"; columns: string[]; rows: Span[][][] };

/** One `## ` section of `ATTRIBUTION.md`. */
export type CreditSection = { heading: string; blocks: CreditBlock[] };

/** `[text](url)`, where the url may hold one level of parentheses, as Wikipedia's do. */
const LINK = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

/** A line of Markdown as spans: links keep their url, and code backticks are dropped. */
function spans(markdown: string): Span[] {
  const out: Span[] = [];
  const text = (raw: string) => {
    const plain = raw.replaceAll("`", "");
    if (plain) out.push({ text: plain });
  };
  let at = 0;
  for (const match of markdown.matchAll(LINK)) {
    text(markdown.slice(at, match.index));
    out.push({ text: match[1].replaceAll("`", ""), url: match[2] });
    at = match.index + match[0].length;
  }
  text(markdown.slice(at));
  return out;
}

const cells = (row: string) =>
  row
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

/**
 * The `## ` sections of `ATTRIBUTION.md`, each heading without its trailing `(…)` note of where in the repo the data is
 * used. `attribution.json` is this for the current file, bundled because Metro can't import Markdown; `credits.test.ts`
 * fails when the two differ.
 */
export function parseAttribution(markdown: string): CreditSection[] {
  const sections: CreditSection[] = [];
  let open: CreditBlock | null = null;
  for (const line of markdown.split("\n").map((raw) => raw.trim())) {
    if (line.startsWith("## ")) {
      sections.push({ heading: line.slice(3).replace(/\s*\(.*\)$/, ""), blocks: [] });
      open = null;
      continue;
    }
    const section = sections.at(-1);
    if (!section || line === "") {
      open = null;
      continue;
    }
    if (line.startsWith("|")) {
      const row = cells(line);
      if (open?.kind !== "table") {
        open = { kind: "table", columns: row.map((cell) => cell.replaceAll("`", "")), rows: [] };
        section.blocks.push(open);
      } else if (!row.every((cell) => /^:?-+:?$/.test(cell))) {
        open.rows.push(row.map(spans));
      }
      continue;
    }
    if (open?.kind === "text") {
      open.spans.push({ text: " " }, ...spans(line));
    } else {
      open = { kind: "text", spans: spans(line) };
      section.blocks.push(open);
    }
  }
  return sections;
}

/** The Waypoints fields #230 adds to `Progression`. */
type Economy = { waypointsPerTier?: Record<Tier, number>; offGridMultiplier?: number };

/** The odds page of Credits, as the text it shows. */
export type OddsView = {
  tiers: Tier[];
  /** Each rarity band's odds, one per tier in `tiers` order. */
  bands: { label: string; odds: string[] }[];
  rules: string[];
  /** Waypoints per tier in `tiers` order, once `Progression` has them (#230). */
  waypoints: { perTier: string[]; offGrid: string } | null;
};

const percent = (p: number) => `${Number((p * 100).toFixed(1))}%`;

const kinds = (nudge: Record<ItemCategory, number>, by: number) =>
  Object.entries(nudge)
    .filter(([, step]) => step === by)
    .map(([category]) => category.replaceAll("-", " "))
    .join(", ");

/** The tier odds by rarity band, the category nudge and the Off the Grid bonus from `Progression`, as Credits shows them. */
export function oddsView({
  bands,
  categoryNudge,
  waypointsPerTier,
  offGridMultiplier,
}: Pick<Progression, "bands" | "categoryNudge"> & Economy): OddsView {
  const tiers = [...Tier.options];
  return {
    tiers,
    bands: bands.map((band, i) => {
      const next = bands[i + 1];
      return {
        label: `Rarity ${band.minRarity}–${next ? next.minRarity - 1 : 100}`,
        odds: tiers.map((tier) => percent(band.odds[tier])),
      };
    }),
    rules: [
      "A hex's rarity, from 0 to 100, is how little the internet documents it.",
      `One tier up for rarer kinds of object: ${kinds(categoryNudge, 1)}.`,
      `One tier down for the commonest kinds: ${kinds(categoryNudge, -1)}.`,
      "One tier up for an Off the Grid find, made with no signal.",
      "No find goes above legendary.",
    ],
    waypoints:
      waypointsPerTier && offGridMultiplier
        ? {
            perTier: tiers.map((tier) => String(waypointsPerTier[tier])),
            offGrid: `Off the Grid finds earn ${offGridMultiplier}× Waypoints.`,
          }
        : null,
  };
}
