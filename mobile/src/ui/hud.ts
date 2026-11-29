import type { PlayerProfile } from "../../../contracts/player-profile";

/**
 * What the one-line HUD shows: the level, the title, the XP figure, how full the XP rule is (0 to 1) and the Waypoints
 * balance. During a find (#69) it also shows the find's "+N XP" (`gained`) and the share of the rule that XP has filled
 * so far (`gain`, in amber after the ink).
 */
export type Hud = { level: number; title: string; figure: string; fill: number; waypoints: number; label: string; gain?: number; gained?: string };

/** `n` held to 0…1, for fills. */
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** The title before the player has one; phase 1 profiles carry no XP, level, title or Waypoints. */
const NO_TITLE = "Explorer";

/**
 * The HUD for a profile. `levelThresholds` is the total XP each level starts at (`Progression.levelThresholds`),
 * so the bar fills with the share of the current level earned. At the top level the bar is full and shows the total.
 */
export function hudModel(
  profile: Pick<PlayerProfile, "xp" | "level" | "title" | "waypoints">,
  levelThresholds: readonly number[],
): Hud {
  const level = profile.level ?? 1;
  const title = profile.title ?? NO_TITLE;
  const xp = profile.xp ?? 0;
  const waypoints = profile.waypoints ?? 0;
  const start = levelThresholds[level - 1] ?? 0;
  const next = levelThresholds[level];
  if (next === undefined) {
    return { level, title, figure: `${xp} XP`, fill: 1, waypoints, label: `Level ${level}, ${title}, ${xp} XP, ${waypoints} Waypoints` };
  }
  const fill = clamp01((xp - start) / (next - start));
  return {
    level,
    title,
    figure: `${xp} / ${next} XP`,
    fill,
    waypoints,
    label: `Level ${level}, ${title}, ${xp} of ${next} XP, ${waypoints} Waypoints`,
  };
}

/**
 * The HUD during a find (#69): `hudModel` of the player `now`, its XP rule split into the ink earned before the find
 * (`xpBefore`) and, in amber, what the find's `xpGained` has added so far, with "+N XP".
 */
export function findHud(
  now: Pick<PlayerProfile, "xp" | "level" | "title" | "waypoints">,
  xpBefore: number,
  xpGained: number,
  levelThresholds: readonly number[],
): Hud {
  const hud = hudModel(now, levelThresholds);
  if (xpGained <= 0) return hud;
  const earned = hudModel({ ...now, xp: xpBefore }, levelThresholds).fill;
  const gained = `+${xpGained} XP`;
  return { ...hud, fill: earned, gain: hud.fill - earned, gained, label: `${hud.label}, ${gained}` };
}
