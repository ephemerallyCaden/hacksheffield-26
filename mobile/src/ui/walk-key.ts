/** The map sheet's small Walk key beside the AR disc (#505): the demo's quick walk, off while one is running. */
export type WalkKey = { icon: "walk"; label: string; accessibilityLabel: string; disabled: boolean };

/** The Walk key, `walking` or not. */
export function walkKey(walking: boolean): WalkKey {
  return { icon: "walk", label: "Walk", accessibilityLabel: "Simulate walk", disabled: walking };
}
