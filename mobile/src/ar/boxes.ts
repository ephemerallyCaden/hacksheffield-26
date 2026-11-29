import type { ViroDetectionEvent } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import type { Box } from "./markers";

/** A species' box stays drawn this long (ms) after its last "!" candidate. */
export const BOX_HOLD_MS = 1_000;

/** Each species' latest "!" candidate box (dp), and when it was seen (ms). */
export type Sightings = ReadonlyMap<string, { box: Box; at: number }>;

/** A box to draw around a "!"'s object, in dp. */
export type MarkerBox = { label: string; box: Box };

/** The sightings after one `onDetection` event at `now` (ms). */
export function seeBoxes(_sightings: Sightings, _event: ViroDetectionEvent, _now: number): Sightings {
  throw new Error("not implemented");
}

/** The boxes to draw at `now` (ms) around the scene's "!"s. */
export function markerBoxes(_scene: { markers: readonly Marker[]; markersVisible: boolean }, _sightings: Sightings, _now: number): MarkerBox[] {
  throw new Error("not implemented");
}
