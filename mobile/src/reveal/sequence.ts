import type { PoppedLocal } from "../find/drop";
import type { RevealStep } from "./steps";

/** A beat the reveal shows on screen. The reward burst has already flown the XP in, so never "+N XP". */
export type RevealBeat = Exclude<RevealStep, { kind: "xp" }>;

/** One beat and when it shows, in ms after the reward burst hands over. */
export type RevealCue = { beat: RevealBeat; at: number };

/** What the reveal has shown so far: its beats, and the level and title the HUD ends on once their beats show. */
export type Revealed = { beats: RevealBeat[]; level: number | undefined; title: string | undefined };

export function revealPlan(_local: PoppedLocal): RevealCue[] {
  throw new Error("not implemented");
}

export function revealedBy(_plan: readonly RevealCue[], _t: number): Revealed {
  throw new Error("not implemented");
}
