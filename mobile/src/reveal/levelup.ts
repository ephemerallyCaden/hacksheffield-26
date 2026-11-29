import type { PoppedLocal } from "../find/drop";
import { hudModel } from "../ui/hud";
import { revealSteps } from "./steps";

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
export function levelUpMoment(local: PoppedLocal, titleBefore: string | undefined, levelThresholds: readonly number[]): LevelUpMoment | null {
  const steps = revealSteps(local);
  const levelUp = steps.find((step) => step.kind === "levelUp");
  if (!levelUp) return null;
  const { level } = levelUp;
  const gained = `+${local.xpGained ?? 0} XP`;
  const start = levelThresholds[level - 1] ?? 0;
  const next = levelThresholds[level];
  const total = local.totalXp ?? start;
  let figure = `${total} XP`;
  let spokenFigure = figure;
  if (next !== undefined) {
    const into = Math.max(0, total - start);
    figure = `${into} / ${next - start} to level ${level + 1}`;
    spokenFigure = `${into} of ${next - start} XP to level ${level + 1}`;
  }
  const { fill } = hudModel({ xp: total, level }, levelThresholds);
  const role = steps.find((step) => step.kind === "role")?.text;
  const newTitle = steps.find((step) => step.kind === "title")?.text;
  const title = newTitle === undefined ? undefined : { now: newTitle, was: titleBefore !== newTitle ? titleBefore : undefined };
  const label = [
    `Level up: Level ${level}`,
    `${gained}, ${spokenFigure}`,
    title && `New title: ${title.now}${title.was ? `, was ${title.was}` : ""}`,
    role,
  ]
    .filter(Boolean)
    .join(". ");
  return { level, gained, figure, fill, role, title, label };
}
