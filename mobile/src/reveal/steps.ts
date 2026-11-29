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

export function revealSteps(_local: PoppedLocal): RevealStep[] {
  throw new Error("not implemented");
}
