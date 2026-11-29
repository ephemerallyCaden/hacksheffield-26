import type { PoppedLocal } from "../find/drop";

/** What the level-up moment shows (motion.md §6, `design/screens/progress-levelup`) after a find that levelled the player up. */
export type LevelUpMoment = {
  level: number;
  /** "+60 XP": all the XP the find paid. */
  gained: string;
  /** "40 / 500 to level 8": the XP into the new level, of what the level takes; at the top level, the total. */
  figure: string;
  /** How far the find's XP has filled the new level's bar, 0 to 1, in amber. */
  fill: number;
  /** "+1 Engineer". */
  role: string | undefined;
  /** The new title when it changed, and the one it replaces when the phone knew it. */
  title: { now: string; was: string | undefined } | undefined;
  /** What TalkBack reads. */
  label: string;
};

/** The level-up moment for a find, or `null` when it didn't level the player up. */
export function levelUpMoment(_local: PoppedLocal, _titleBefore: string | undefined, _levelThresholds: readonly number[]): LevelUpMoment | null {
  throw new Error("not implemented");
}
