import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { z } from "zod";
import type { Marker } from "../../../contracts/marker";
import { candidatesBySpecies, detectionAtTap, screenBox, selectMarker, type DetectedMarker, type Point, type ScreenSize } from "./markers";

/** A world position in metres, as `performARHitTestWithPoint` reports it. */
type Anchor = Marker["anchor"];

/** A touch point in dp, with its time in ms. */
export type TouchPoint = Point & { time: number };

/** How far above its anchor a "!" floats, in metres (SPEC → AR). */
const MARKER_LIFT = 0.15;

/** How close (in dp) a tap must land to a "!" on screen to count as a tap on it. */
export const MARKER_TAP_RADIUS = 48;

/** An `unknown` tap this close (in metres) to an existing marker's anchor is a repeat tap, not a new object. */
const MIN_GAP = 0.1;

/** A touch that moves more than this (dp) or lasts longer than this (ms) isn't a tap. */
const TAP_SLOP = 10;
const TAP_MAX_MS = 500;

const Vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** The fields we read from Viro's hit-test results; the Android bridge also sends `type`, `rotation`, `scale` and `_hitResultId`. */
const HitTestResults = z.array(z.object({ transform: z.object({ position: Vec3 }) }));

/** What `arSceneNavigator.project(point)` resolves to on Android: the point on screen, in px. */
const Projection = z.object({ screenPosition: z.tuple([z.number(), z.number()]) });

/** Where a marker's "!" renders: `MARKER_LIFT` above its anchor. */
export function markerPosition(anchor: Anchor): Anchor {
  return [anchor[0], anchor[1] + MARKER_LIFT, anchor[2]];
}

/** The position of the first (nearest) result of `performARHitTestWithPoint`, or `null` when it hit nothing. */
export function anchorFromHitTest(results: unknown): Anchor | null {
  const parsed = HitTestResults.safeParse(results);
  return parsed.success && parsed.data.length > 0 ? parsed.data[0].transform.position : null;
}

interface PlacementQueue {
  /** Takes the tracker's new markers for `event`; returns the waiting markers to hit-test now, each with its box from `event`. */
  next(event: ViroDetectionEvent, created: DetectedMarker[]): DetectedMarker[];
  /** Ends a label's hit test, or its wait once any "!" covers it: placed leaves the queue, a miss waits for the label's next candidate. */
  settle(label: string, placed: boolean): void;
}

/** Detected markers waiting for a surface: the tracker emits each label once, so a missed hit test retries on the label's next candidate. */
export function createPlacementQueue(): PlacementQueue {
  const waiting = new Set<string>();
  const inFlight = new Set<string>();
  return {
    next(event, created) {
      for (const m of created) waiting.add(m.label);
      if (waiting.size === 0) return [];
      const seen = candidatesBySpecies(event);
      const ready: DetectedMarker[] = [];
      for (const label of waiting) {
        const d = seen.get(label);
        const box = d && screenBox(d);
        if (inFlight.has(label) || !d || !box) continue;
        inFlight.add(label);
        ready.push({ label, confidence: d.confidence, box, source: "detected" });
      }
      return ready;
    },
    settle(label, placed) {
      inFlight.delete(label);
      if (placed) waiting.delete(label);
    },
  };
}

/** A `tapped` marker: labelled as `labelForTap` labels it, with that species' latest box, or `unknown` with a zero-size box at the tap. */
export function tappedMarker(tap: Point, recentDetections: ViroDetectionEvent[], anchor: Anchor): Marker {
  const hit = detectionAtTap(tap, recentDetections);
  if (!hit) return { label: "unknown", confidence: 0, box: { ...tap, width: 0, height: 0 }, anchor, source: "tapped" };
  return { label: hit.species, confidence: hit.detection.confidence, box: hit.box, anchor, source: "tapped" };
}

const distance = (a: Anchor, b: Anchor) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Adds a marker unless its object already has one; returns the same array when nothing is added. */
export function addMarker(markers: Marker[], marker: Marker): Marker[] {
  const covered =
    marker.label === "unknown"
      ? markers.some((m) => distance(m.anchor, marker.anchor) < MIN_GAP)
      : markers.some((m) => m.label === marker.label);
  return covered ? markers : [...markers, marker];
}

/** The marker whose "!" projects nearest the tap within `radius`, from `project()` results (tap, radius and projections in px), or `null`. */
export function markerAtTap<M>(tap: Point, projected: { marker: M; projection: unknown }[], radius: number): M | null {
  let best: M | null = null;
  let bestDistance = radius;
  for (const { marker, projection } of projected) {
    const parsed = Projection.safeParse(projection);
    if (!parsed.success) continue;
    const [x, y] = parsed.data.screenPosition;
    const d = Math.hypot(x - tap.x, y - tap.y);
    if (d <= bestDistance) {
      best = marker;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * The marker Interact acts on: of the markers whose "!" projects onto the screen now (`project()` results, px),
 * the one `selectMarker` picks as nearest the screen centre (dp), or `null` when none is in view.
 */
export function interactMarker<M extends Pick<Marker, "confidence">>(
  projected: { marker: M; projection: unknown }[],
  screen: ScreenSize,
  pixelRatio: number,
): M | null {
  const inView: { marker: M; confidence: number; box: Marker["box"] }[] = [];
  for (const { marker, projection } of projected) {
    const parsed = Projection.safeParse(projection);
    if (!parsed.success) continue;
    const [x, y] = parsed.data.screenPosition.map((px) => px / pixelRatio);
    if (x < 0 || y < 0 || x > screen.width || y > screen.height) continue;
    inView.push({ marker, confidence: marker.confidence, box: { x, y, width: 0, height: 0 } });
  }
  return selectMarker(inView, screen)?.marker ?? null;
}

/**
 * What a press of Interact or a tap on the hint acts on now: the "!" that projects nearest the screen centre, else
 * (with no surface found) the flat pop-out, else nothing. A "!" off screen is never chosen: its first-detection box
 * says nothing about where the phone points now, so the grab would show the wrong view.
 */
export function interactTarget<M extends Pick<Marker, "confidence">>(
  projected: { marker: M; projection: unknown }[],
  screen: ScreenSize,
  pixelRatio: number,
  noSurface: boolean,
): { marker: M } | "flat" | null {
  const marker = interactMarker(projected, screen, pixelRatio);
  if (marker) return { marker };
  return noSurface ? "flat" : null;
}

/** Whether a touch from `start` to `end` is a tap: short and still, not a drag or a long press. */
export function isTap(start: TouchPoint, end: TouchPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_SLOP && end.time - start.time <= TAP_MAX_MS;
}
