import type { PoppedLocal } from "../find/drop";
import { revealSteps, type RevealStep } from "./steps";

/** A beat the reveal shows on screen. The reward burst has already flown the XP in, so never "+N XP". */
export type RevealBeat = Exclude<RevealStep, { kind: "xp" }>;

/** One beat and when it shows, in ms after the reward burst hands over. */
export type RevealCue = { beat: RevealBeat; at: number };

/** What the reveal has shown so far: its beats, and the level and title the HUD ends on once their beats show. */
export type Revealed = { beats: RevealBeat[]; level: number | undefined; title: string | undefined };

/** Each beat shows this long after the last: its 400 ms rise (`motion.duration.base`), then a moment to read it. */
const BEAT_GAP_MS = 800;

/** The reveal after the burst (#69): a level-up, "+1 <Role>", then a new title, the first as the burst hands over. */
export function revealPlan(local: PoppedLocal): RevealCue[] {
  return revealSteps(local)
    .filter((step): step is RevealBeat => step.kind !== "xp")
    .map((beat, i) => ({ beat, at: i * BEAT_GAP_MS }));
}

/** What has shown `t` ms after the burst handed over; before it does (`t < 0`), nothing. */
export function revealedBy(plan: readonly RevealCue[], t: number): Revealed {
  const beats = plan.filter(({ at }) => at <= t).map(({ beat }) => beat);
  let level: number | undefined;
  let title: string | undefined;
  for (const beat of beats) {
    if (beat.kind === "levelUp") level = beat.level;
    if (beat.kind === "title") title = beat.title;
  }
  return { beats, level, title };
}
