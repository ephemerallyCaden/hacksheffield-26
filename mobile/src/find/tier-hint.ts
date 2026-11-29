import type { Tier } from "../../../contracts/tier";
import { clamp01 } from "../ui/hud";
import { motion, tier as tierTokens } from "../ui/theme";

/** How the develop hints at a find's tier before the reveal (#290). */
export type TierHint = {
  /** The tier's `glow` (the theme's `tier.<name>.glow`), bled into the print's silver stage once the answer is in. */
  glow: string;
  /** How many times the resolve's haptic pulses: once per tier step. */
  pulses: number;
  /** How much longer the print holds before it resolves, in ms. */
  holdMs: number;
};

const HINTS: Record<Tier, TierHint> = {
  common: { glow: tierTokens.common.glow, pulses: 1, holdMs: 0 },
  uncommon: { glow: tierTokens.uncommon.glow, pulses: 2, holdMs: 0 },
  rare: { glow: tierTokens.rare.glow, pulses: 3, holdMs: 0 },
  legendary: { glow: tierTokens.legendary.glow, pulses: 4, holdMs: 400 },
};

/** A find's tier hint; a Local with no tier (phase 1) is common. */
export function tierHint(tier: Tier = "common"): TierHint {
  return HINTS[tier];
}

/** motion.md §0: the print reaches its silver stage at 60% of the develop. */
const SILVER_AT = 0.6;
/** The glow comes in over this long after the answer (`motion.duration.base`), so it never pops in. */
const BLEED_IN_MS = motion.duration.base;
/** At its strongest the glow tones the print this much: the silver still shows through. */
const BLEED_MAX = 0.55;

/**
 * How strongly the tier's glow tones the print, as the opacity of a `glow` layer over its well: none before the server
 * has answered (the tier isn't known), then coming up with the silver stage over the 400 ms after the answer, and
 * draining as the print runs to colour, so none is left at the full reveal. `p` is the develop's progress (0 to 1),
 * `sinceAnswer` the ms since the answer (undefined before it), `reveal` how far the run to colour has gone (0 to 1).
 */
export function glowBleed(p: number, sinceAnswer: number | undefined, reveal: number): number {
  if (sinceAnswer === undefined) return 0;
  return BLEED_MAX * clamp01(sinceAnswer / BLEED_IN_MS) * clamp01(p / SILVER_AT) * (1 - clamp01(reveal));
}
