import { TierStyles, type Tier } from "../../../contracts/tier";
import stylesJson from "../../../fixtures/tier/styles.v1.json";
import { elevation, tier as tierTokens } from "./theme";

/** A Local's halo in AR: a hard-edged disc of its tier's `glow` behind it. `size` is its diameter in Local heights. */
export type Halo = { color: string; size: number; alpha: number };

/** How a Local's tier shows: its card's border colour, and its halo in AR (`null`: none). */
export type TierLook = { border: string; halo: Halo | null };

/** A tier's border is drawn at 3 dp, twice the print's ink outline, so its colour reads at a glance. */
export const TIER_BORDER_WIDTH = 2 * elevation.print.outline;

const borders = new Map(TierStyles.parse(stylesJson).map((style) => [style.tier, style.border]));

/**
 * The halos grow with rarity and stay hard-edged, never bloom (motion.md §4). Common has none; uncommon's barely clears
 * the Local, a faint rim; rare's glows; legendary's is the largest and full strength.
 */
const halos: Record<Tier, Omit<Halo, "color"> | null> = {
  common: null,
  uncommon: { size: 1.3, alpha: 0.45 },
  rare: { size: 1.6, alpha: 0.85 },
  legendary: { size: 2, alpha: 1 },
};

/**
 * A tier's look: the border from `fixtures/tier/styles.v1.json`, the halo in the theme's `tier.<name>.glow`. A Local with
 * no tier (phase 1) is common.
 */
export function tierLook(tier: Tier = "common"): TierLook {
  const halo = halos[tier];
  return { border: borders.get(tier)!, halo: halo && { color: tierTokens[tier].glow, ...halo } };
}

/** The flat pop-out's halo as an image style: the AR halo's texture, tinted and placed in the Local's box. */
type FlatHalo = { position: "absolute"; left: number; top: number; width: number; height: number; tintColor: string; opacity: number };

/**
 * The halo behind a flat Local `height` dp tall, standing in a box `height` dp square (#413): sized in Local heights as
 * in AR and centred on the Local's middle, in its tier's glow; `null` for common.
 */
export function flatHalo(tier: Tier | undefined, height: number): FlatHalo | null {
  const { halo } = tierLook(tier);
  if (!halo) return null;
  const side = halo.size * height;
  const offset = (height - side) / 2;
  return { position: "absolute", left: offset, top: offset, width: side, height: side, tintColor: halo.color, opacity: halo.alpha };
}
