/** What a find paid, to burst out of the Local. */
export type Rewards = { xp: number; waypoints: number };

/** One orb or coin: its share of the reward, when it leaves the Local, starts for the HUD, and lands there (ms). */
export type Flight = { kind: "xp" | "waypoints"; value: number; launch: number; magnet: number; land: number; rate: number };

/** The whole burst: each flight, how long it runs, and how many sounds it plays. */
export type BurstPlan = { flights: Flight[]; totalMs: number; sounds: number; rewards: Rewards };

/** Splits `total` into at most `cap` shares of about `unit` each, largest first, that sum to exactly `total`. */
export function splitReward(total: number, unit: number, cap: number): number[] {
  void total;
  void unit;
  void cap;
  throw new Error("not implemented");
}

/** The burst for `rewards`: orbs into the XP bar, then coins into Waypoints, landing one after another. */
export function burstPlan(rewards: Rewards, reduceMotion: boolean): BurstPlan {
  void rewards;
  void reduceMotion;
  throw new Error("not implemented");
}

/** How much has landed `t` ms into the burst: the HUD's XP and Waypoints count up by exactly this. */
export function landedBy(plan: BurstPlan, t: number): Rewards {
  void plan;
  void t;
  throw new Error("not implemented");
}
