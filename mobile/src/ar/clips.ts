/** A clip AR plays on a Local's GLB once its pop-out has landed (design/creatures/README.md → The clip library). */
export type Clip = "idle" | "happy";

/** Time, injected so tests don't wait on a real clock (T2). */
export type Clock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

/** A Local idles this long (ms) before each `happy`, drawn afresh each time. */
const WAIT_MS = { min: 4_000, max: 10_000 };

/**
 * Viro sends the 3D object's `onFinish` for whichever clip ends (`VRTManagedAnimation` in
 * https://github.com/ReactVision/viro), and `happy` starts by cutting `idle` short, so an end sooner than this (ms)
 * after `happy` starts isn't `happy`'s: the shortest library `happy` lasts 0.63 s.
 */
const HAPPY_EARLIEST_END_MS = 400;

/** If Viro never reports `happy`'s end, as when the clip didn't load, the Local goes back to `idle` after this (ms). */
const HAPPY_LATEST_END_MS = 3_000;

/** A Local's clips in AR (#496): `idle` once its pop-out has landed, and now and then `happy` once, then `idle` again. */
export interface LocalClips {
  /** The pop-out has landed. `hasHappy`: its GLB has the `happy` clip, and the `idle` it returns to. */
  landed(hasHappy: boolean): void;
  /** Viro's `onFinish` for the clip playing. */
  finished(): void;
  /**
   * The system's reduce-motion setting: on, the Local plays no `happy` (one under way finishes first), nor the `idle`
   * loop, as every loop stops (design/motion.md → Reduced motion).
   */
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
  const { localId, clock, random, play } = deps;
  /** `waiting` for the pop-out to land, `live` once it has with its clips, `off` without them or once stopped. */
  let state: "waiting" | "live" | "off" = "waiting";
  let reduceMotion = false;
  let showing: Clip | null = null;
  let happySince = 0;
  let timer: unknown;

  function cancel() {
    if (timer !== undefined) clock.clearTimeout(timer);
    timer = undefined;
  }

  function show(clip: Clip | null) {
    if (clip === showing) return;
    showing = clip;
    play(clip);
  }

  /** `idle`, then the wait for the next `happy`; with reduce motion, no clip at all. */
  function idle() {
    cancel();
    if (state !== "live") return;
    if (reduceMotion) {
      show(null);
      return;
    }
    show("idle");
    timer = clock.setTimeout(happy, Math.round(WAIT_MS.min + random() * (WAIT_MS.max - WAIT_MS.min)));
  }

  function happy() {
    happySince = clock.now();
    show("happy");
    console.log(`AR-ALIVE ${localId} happy`);
    timer = clock.setTimeout(() => {
      console.log(`AR-ALIVE ${localId} happy never reported its end: back to idle`);
      idle();
    }, HAPPY_LATEST_END_MS);
  }

  return {
    landed(hasHappy) {
      if (state !== "waiting") return;
      if (!hasHappy) {
        state = "off";
        console.log(`AR-ALIVE ${localId} has no happy clip: it keeps idling`);
        return;
      }
      state = "live";
      idle();
    },
    finished() {
      if (showing === "happy" && clock.now() - happySince >= HAPPY_EARLIEST_END_MS) idle();
    },
    setReduceMotion(on) {
      if (on === reduceMotion) return;
      reduceMotion = on;
      if (showing !== "happy") idle();
    },
    stop() {
      state = "off";
      cancel();
    },
  };
}
