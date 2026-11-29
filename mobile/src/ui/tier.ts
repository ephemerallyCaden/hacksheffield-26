import type { Tier } from "../../../contracts/tier";

/** A Local's halo in AR: a hard-edged disc of its tier's `glow` behind it. `size` is its diameter in Local heights. */
export type Halo = { color: string; size: number; alpha: number };

/** How a Local's tier shows: its card's border colour, and its halo in AR (`null`: none). */
export type TierLook = { border: string; halo: Halo | null };

/** A tier's look. A Local with no tier (phase 1) is common. */
export function tierLook(tier: Tier = "common"): TierLook {
  throw new Error(`not implemented: tierLook(${tier})`);
}
