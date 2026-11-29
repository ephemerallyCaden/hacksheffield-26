import type { ViroDetectionEvent } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import type { DetectedMarker, Point } from "./markers";

/** A world position in metres, as `performARHitTestWithPoint` reports it. */
export type Anchor = Marker["anchor"];

/** A touch point in dp, with its time in ms. */
export type TouchPoint = Point & { time: number };

/** How far above its anchor a "!" floats, in metres (SPEC → AR). */
export const MARKER_LIFT = 0.15;

/** How close (in dp) a tap must land to a "!" on screen to count as a tap on it. */
export const MARKER_TAP_RADIUS = 48;

/** Where a marker's "!" renders: `MARKER_LIFT` above its anchor. */
export function markerPosition(anchor: Anchor): Anchor {
  void anchor;
  throw new Error("not implemented");
}

/** The position of the first (nearest) result of `performARHitTestWithPoint`, or `null` when it hit nothing. */
export function anchorFromHitTest(results: unknown): Anchor | null {
  void results;
  throw new Error("not implemented");
}

export interface PlacementQueue {
  /** Takes the tracker's new markers for `event`; returns the waiting markers to hit-test now, each with its box from `event`. */
  next(event: ViroDetectionEvent, created: DetectedMarker[]): DetectedMarker[];
  /** Ends a label's hit test: a placed marker leaves the queue, a miss waits for the label's next detection. */
  settle(label: string, placed: boolean): void;
}

/** Detected markers waiting for a surface: the tracker emits each label once, so a missed hit test retries on the label's next detection. */
export function createPlacementQueue(): PlacementQueue {
  throw new Error("not implemented");
}

/** A `tapped` marker: labelled by `labelForTap`, with that species' latest box, or `unknown` with a zero-size box at the tap. */
export function tappedMarker(tap: Point, recentDetections: ViroDetectionEvent[], anchor: Anchor): Marker {
  void tap;
  void recentDetections;
  void anchor;
  throw new Error("not implemented");
}

/** Adds a marker unless its object already has one; returns the same array when nothing is added. */
export function addMarker(markers: Marker[], marker: Marker): Marker[] {
  void markers;
  void marker;
  throw new Error("not implemented");
}

/** The marker whose "!" projects nearest the tap within `radius`, from `project()` results (tap, radius and projections in px), or `null`. */
export function markerAtTap<M>(tap: Point, projected: { marker: M; projection: unknown }[], radius: number): M | null {
  void tap;
  void projected;
  void radius;
  throw new Error("not implemented");
}

/** Whether a touch from `start` to `end` is a tap: short and still, not a drag or a long press. */
export function isTap(start: TouchPoint, end: TouchPoint): boolean {
  void start;
  void end;
  throw new Error("not implemented");
}
