/** A clip AR plays on a Local's GLB once its pop-out has landed (design/creatures/README.md → The clip library). */
export type Clip = "idle" | "happy";

/** Time, injected so tests don't wait on a real clock (T2). */
export type Clock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

/** A Local's clips in AR (#496): `idle` once its pop-out has landed, and now and then `happy` once, then `idle` again. */
export interface LocalClips {
  /** The pop-out has landed. `hasHappy`: its GLB has the `happy` clip, and the `idle` it returns to. */
  landed(hasHappy: boolean): void;
  /** Viro's `onFinish` for the clip playing. */
  finished(): void;
  /** The system's reduce-motion setting: on, the Local plays no `happy`. */
  setReduceMotion(on: boolean): void;
  /** The Local has gone. */
  stop(): void;
}

/**
 * Plays a Local's clips through `play` (`null`: none). Each wait for `happy` is drawn afresh from 4–10 s with `random`,
 * so each Local keeps its own time. A Local whose GLB has no `happy` keeps idling, logged once (C2).
 */
export function createLocalClips(deps: {
  localId: string;
  clock: Clock;
  random: () => number;
  play: (clip: Clip | null) => void;
}): LocalClips {
  void deps;
  throw new Error("not implemented");
}
