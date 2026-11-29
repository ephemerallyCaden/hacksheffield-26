import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  requestRequiredPermissions,
  ViroARScene,
  ViroARSceneNavigator,
  ViroObjectDetector,
  type ViroDetectionEvent,
} from "@reactvision/react-viro";
import { Button, PixelRatio, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import type { Marker } from "../../../contracts/marker";
import { createMarkerTracker, hitTestPoint, type DetectedMarker, type Point } from "../ar/markers";
import { MarkerScene, MarkerSceneContext } from "../ar/MarkerScene";
import {
  addMarker,
  anchorFromHitTest,
  createPlacementQueue,
  isTap,
  MARKER_TAP_RADIUS,
  markerAtTap,
  markerPosition,
  tappedMarker,
  type TouchPoint,
} from "../ar/placement";
import { useFirstInteractNotice } from "../notices/useFirstInteractNotice";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

type Gate = "checking" | "ready" | "no-camera";

/** How many recent detection events a tap is labelled from (1 s at the detector's 5 fps). */
const TAP_EVENTS = 5;

const touchPoint = (e: GestureResponderEvent): TouchPoint => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, time: e.nativeEvent.timestamp });

/** AR mode: asks for the camera, then runs the detector and places a "!" over each object with a Local in it. */
export function ArScreen({ navigate }: Props) {
  const [gate, setGate] = useState<Gate>("checking");

  useEffect(() => {
    let live = true;
    requestRequiredPermissions(["camera"]).then(
      (result) => {
        console.log(`AR-MARKERS camera ${result.camera === false ? "denied" : "granted"}`);
        if (live) setGate(result.camera === false ? "no-camera" : "ready");
      },
      (error: unknown) => {
        console.log(`AR-MARKERS camera-error ${String(error)}`);
        if (live) setGate("no-camera");
      },
    );
    return () => {
      live = false;
    };
  }, []);

  return (
    <View style={styles.screen}>
      {gate === "ready" ? (
        <MarkerAr />
      ) : (
        <View style={styles.center}>
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {gate === "checking" ? "Starting AR…" : "AR mode needs camera access."}
          </Text>
        </View>
      )}
      <View style={styles.actions}>
        <Button title="Back to map" onPress={() => navigate({ type: "backToMap" })} />
      </View>
    </View>
  );
}

/** The running AR session: detector → 3-of-5 debounce → bottom-centre hit test → a "!" locked to that first hit. */
function MarkerAr() {
  const navigatorRef = useRef<ViroARSceneNavigator>(null);
  const sceneRef = useRef<ViroARScene>(null);
  const [tracker] = useState(createMarkerTracker);
  const [queue] = useState(createPlacementQueue);
  const recent = useRef<ViroDetectionEvent[]>([]);
  const touchStart = useRef<TouchPoint | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const { beforeInteract, notice } = useFirstInteractNotice();

  /** Once a label has a "!" (detected or tapped), the queue stops hit-testing it. */
  const show = useCallback(
    (marker: Marker) => {
      queue.settle(marker.label, true);
      const next = addMarker(markersRef.current, marker);
      if (next === markersRef.current) return;
      markersRef.current = next;
      setMarkers(next);
      console.log(`AR-MARKERS marker ${marker.label} ${marker.source}`);
    },
    [queue],
  );

  /** Hit-tests a point in integer physical px (from `hitTestPoint`), resolving to the anchor or `null`. */
  const hitTest = useCallback(async ([x, y]: [number, number], what: string) => {
    let anchor: ReturnType<typeof anchorFromHitTest> = null;
    try {
      anchor = anchorFromHitTest(await sceneRef.current?.performARHitTestWithPoint(x, y));
    } catch (error) {
      console.log(`AR-MARKERS hit-test-error ${String(error)}`);
    }
    if (!anchor) console.log(`AR-MARKERS no-surface ${what}`);
    return anchor;
  }, []);

  const place = useCallback(
    async (candidate: DetectedMarker) => {
      const anchor = await hitTest(hitTestPoint(candidate.box, PixelRatio.get()), candidate.label);
      if (anchor) show({ ...candidate, anchor });
      else queue.settle(candidate.label, false);
    },
    [hitTest, queue, show],
  );

  const onDetection = useCallback(
    (event: ViroDetectionEvent) => {
      recent.current = [...recent.current.slice(1 - TAP_EVENTS), event];
      for (const candidate of queue.next(event, tracker.push(event))) void place(candidate);
    },
    [place, queue, tracker],
  );

  const onTap = useCallback(
    async (tap: Point) => {
      const ratio = PixelRatio.get();
      const tapPx = hitTestPoint({ ...tap, width: 0, height: 0 }, ratio);
      const navigator = navigatorRef.current?.arSceneNavigator;
      if (navigator) {
        const projected = await Promise.all(
          markersRef.current.map(async (marker) => ({
            marker,
            projection: await navigator.project(markerPosition(marker.anchor)).catch(() => null),
          })),
        );
        const onMarker = markerAtTap({ x: tapPx[0], y: tapPx[1] }, projected, MARKER_TAP_RADIUS * ratio);
        if (onMarker) {
          await beforeInteract();
          console.log(`AR-MARKERS marker-tap ${onMarker.label}`);
          return;
        }
      }
      const anchor = await hitTest(tapPx, "tap");
      if (anchor) show(tappedMarker(tap, recent.current, anchor));
    },
    [beforeInteract, hitTest, show],
  );

  const scene = useMemo(() => ({ markers, markersVisible: true, sceneRef }), [markers]);

  return (
    <View
      style={styles.screen}
      onTouchStart={(e) => {
        touchStart.current = e.nativeEvent.touches.length === 1 ? touchPoint(e) : null;
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        touchStart.current = null;
        const end = touchPoint(e);
        if (start && isTap(start, end)) void onTap(end);
      }}
    >
      <MarkerSceneContext.Provider value={scene}>
        <ViroARSceneNavigator
          ref={navigatorRef}
          autofocus
          depthEnabled
          initialScene={{ scene: MarkerScene }}
          onTrackingUpdated={(state, reason) => console.log(`AR-MARKERS tracking ${state} ${reason}`)}
          style={styles.screen}
        />
      </MarkerSceneContext.Provider>
      <ViroObjectDetector
        style={styles.detector}
        model="yoloe-26n-demo"
        mode="prompt-free"
        maxFPS={5}
        confidenceThreshold={0.25}
        onReady={() => console.log("AR-MARKERS detector-ready")}
        onError={({ error }) => console.log(`AR-MARKERS detector-error ${error}`)}
        onDetection={onDetection}
      />
      {notice}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  message: { fontSize: 18, textAlign: "center" },
  actions: { position: "absolute", left: 24, right: 24, bottom: 48 },
  detector: { position: "absolute", width: 0, height: 0 },
});
