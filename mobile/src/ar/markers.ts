import type { ViroDetectionEvent } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";

/** A "!" the tracker has decided to place; #19 adds `anchor` from `performARHitTestWithPoint`. */
export type DetectedMarker = Omit<Marker, "anchor">;

export type Box = Marker["box"];
export type Point = { x: number; y: number };
export type ScreenSize = { width: number; height: number };

export interface MarkerTracker {
  /** Feed one `onDetections` event; returns only the markers this event newly created. */
  push(event: ViroDetectionEvent): DetectedMarker[];
}

/** Debounces detections: a species gets one marker once seen in 3 of the last 5 events. */
export function createMarkerTracker(): MarkerTracker {
  throw new Error("not implemented");
}

/** Maps a detector class name to a catalogue species id, or `null` when no species lives in it. */
export function speciesIdForClass(className: string): string | null {
  void className;
  throw new Error("not implemented");
}

/** The box's bottom-centre in physical pixels, rounded, for `performARHitTestWithPoint`. Returns `[x, y]`. */
export function hitTestPoint(box: Box, pixelRatio: number): [number, number] {
  void box;
  void pixelRatio;
  throw new Error("not implemented");
}

/** The marker whose box centre is nearest the screen centre (ties: highest confidence), or `null` if none. */
export function selectMarker<M extends Pick<Marker, "box" | "confidence">>(markers: M[], screenSize: ScreenSize): M | null {
  void markers;
  void screenSize;
  throw new Error("not implemented");
}

/** The species id whose most recent box contains the tap (dp), else `"unknown"`. */
export function labelForTap(point: Point, recentDetections: ViroDetectionEvent[]): string {
  void point;
  void recentDetections;
  throw new Error("not implemented");
}
