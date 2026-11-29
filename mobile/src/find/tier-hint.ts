import type { Tier } from "../../../contracts/tier";

/** How the develop hints at a find's tier before the reveal (#290). */
export type TierHint = {
  /** The tier's `glow` (the theme's `tier.<name>.glow`), bled into the print's silver stage once the answer is in. */
  glow: string;
  /** How many times the resolve's haptic pulses: once per tier step. */
  pulses: number;
  /** How much longer the print holds before it resolves, in ms. */
  holdMs: number;
};

/** A find's tier hint; a Local with no tier (phase 1) is common. */
export function tierHint(tier: Tier = "common"): TierHint {
  throw new Error(`not implemented: tierHint(${tier})`);
}

/**
 * How strongly the tier's glow tones the print at develop progress `p`, `sinceAnswer` ms after the server answered
 * (undefined before it) and `reveal` (0 to 1) of the way through its run to colour.
 */
export function glowBleed(p: number, sinceAnswer: number | undefined, reveal: number): number {
  throw new Error(`not implemented: glowBleed(${p}, ${sinceAnswer}, ${reveal})`);
}
