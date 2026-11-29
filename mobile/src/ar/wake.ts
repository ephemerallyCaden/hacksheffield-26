/** Whether Interact is awake: a "!" was on screen within the last second. */
export interface InteractWake {
  /** One check at `now` (ms): is any "!" on screen? Returns whether Interact is awake. */
  update(inView: boolean, now: number): boolean;
}

/** Projections and detections drop out for a frame or two, so Interact stays awake this long after the last sighting. */
const HOLD_MS = 1_000;

export function createInteractWake(): InteractWake {
  let lastSeen = -Infinity;
  return {
    update(inView, now) {
      if (inView) lastSeen = now;
      return now - lastSeen <= HOLD_MS;
    },
  };
}
