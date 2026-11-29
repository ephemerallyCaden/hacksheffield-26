/** Whether Interact is awake: a "!" was on screen within the last second. */
export interface InteractWake {
  /** One check at `now` (ms): is any "!" on screen? Returns whether Interact is awake. */
  update(inView: boolean, now: number): boolean;
}

export function createInteractWake(): InteractWake {
  throw new Error("not implemented");
}
