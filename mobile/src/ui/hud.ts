import type { PlayerProfile } from "../../../contracts/player-profile";

export type Hud = { level: number; title: string; figure: string; fill: number; label: string };

export function hudModel(_profile: Pick<PlayerProfile, "xp" | "level" | "title">, _levelThresholds: readonly number[]): Hud {
  throw new Error("not implemented");
}
