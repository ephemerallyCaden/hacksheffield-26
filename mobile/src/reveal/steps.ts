import type { FindScreen } from "../api/finds";
import type { Role } from "../../../contracts/role";

/** The Local a find popped out, as the server answered it. */
type PoppedLocal = Extract<FindScreen, { screen: "popout" }>["local"];

/** One beat of the progress reveal that follows the badges and Waypoints drop. */
export type RevealStep =
  | { kind: "xp"; text: string; gained: number; totalXp: number | undefined; level: number | undefined }
  | { kind: "levelUp"; text: string; level: number }
  | { kind: "role"; text: string; role: Role; roleCount: number | undefined }
  | { kind: "title"; text: string; title: string };

/**
 * The beats after a pop-out's badges and Waypoints (#69), in the order they play: "+N XP" fills the bar, a level-up when
 * `levelUp`, "+1 <Role>", then the new title when `titleChanged`. A repeat meeting, or a result with no progress fields, gives none.
 */
export function revealSteps(local: PoppedLocal): RevealStep[] {
  if (local.repeat === true) return [];
  const steps: RevealStep[] = [];
  const gained = local.xpGained ?? 0;
  if (gained > 0) steps.push({ kind: "xp", text: `+${gained} XP`, gained, totalXp: local.totalXp, level: local.level });
  if (local.levelUp === true && local.level !== undefined) steps.push({ kind: "levelUp", text: `Level ${local.level}`, level: local.level });
  if (local.role !== undefined) steps.push({ kind: "role", text: `+1 ${local.role}`, role: local.role, roleCount: local.roleCount });
  if (local.titleChanged === true && local.title !== undefined) steps.push({ kind: "title", text: local.title, title: local.title });
  return steps;
}
