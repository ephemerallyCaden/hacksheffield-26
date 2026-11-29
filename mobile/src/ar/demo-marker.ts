import type { ViroDetectionEvent } from "@reactvision/react-viro";
import type { ScreenSize } from "./markers";

/** A Local Debug can force AR's "!" to (#475): the marker id Interact sends, and the Local's catalogue name. */
export type DemoMarkerChoice = { id: string; name: string };

/** One choice per marker id the detector can name (`MARKER_CANDIDATES`), each named from the catalogue. */
export const DEMO_MARKERS: readonly DemoMarkerChoice[] = [];

/** Debug's demo marker choice: a marker id, or `null` for Off. */
export interface DemoMarker {
  /** The chosen marker id, or `null` when Off. */
  current(): string | null;
  /** Switches the demo marker to `id`, or Off with `null`. */
  choose(id: string | null): void;
  /** Interact is acting on the "!" labelled `label`: logs it when that's the demo marker. */
  used(label: string): void;
}

export function createDemoMarker(): DemoMarker {
  throw new Error("not implemented");
}

/** `event`, plus (while `id` is on) a detection of it on the centre of the `view` (dp), as the detector reports one. */
export function withDemoMarker(event: ViroDetectionEvent, id: string | null, view: ScreenSize): ViroDetectionEvent {
  throw new Error(`not implemented: ${event.detections.length} ${id} ${view.width}`);
}
