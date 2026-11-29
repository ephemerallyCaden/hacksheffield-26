import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isARSupportedOnDevice,
  requestRequiredPermissions,
  ViroARScene,
  ViroARSceneNavigator,
  ViroObjectDetector,
  ViroTrackingStateConstants,
  type ViroDetectionEvent,
} from "@reactvision/react-viro";
import { randomUUID } from "expo-crypto";
import Storage from "expo-sqlite/kv-store";
import { Button, PixelRatio, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import catalogue from "../../../catalogue/locals.v1.json";
import type { Marker } from "../../../contracts/marker";
import type { ApiClient } from "../api/client";
import { submitFind, type FindScreen } from "../api/finds";
import { candidatesBySpecies, createMarkerTracker, hitTestPoint, screenBox, selectMarker, type DetectedMarker, type Point } from "../ar/markers";
import { MarkerScene, MarkerSceneContext, type PoppedLocal } from "../ar/MarkerScene";
import {
  addMarker,
  anchorFromHitTest,
  createPlacementQueue,
  interactMarker,
  isTap,
  MARKER_TAP_RADIUS,
  markerAtTap,
  markerPosition,
  tappedMarker,
  type TouchPoint,
} from "../ar/placement";
import { createSurfaceWatch } from "../ar/surface";
import { developFind } from "../find/develop";
import { DevelopPrint } from "../find/DevelopPrint";
import { FindNotice } from "../find/FindNotice";
import { FlatPopout } from "../find/FlatPopout";
import { grabSnapshot, type Snapshot } from "../find/grab";
import { LootDrop } from "../find/LootDrop";
import { currentHex } from "../map/current";
import { modelSource } from "../models";
import { useFirstInteractNotice } from "../notices/useFirstInteractNotice";
import type { Navigate } from "../route";
import { localSprite } from "../ui/sprites";

type Props = { navigate: Navigate };

type Gate = "checking" | "ready" | "no-camera";

/** How many recent detection events a tap is labelled from (1 s at the detector's 5 fps). */
const TAP_EVENTS = 5;

/** How often AR checks which "!" is in view (for Interact) and hit-tests the centre for a surface (for the fallback). */
const POLL_MS = 500;

/** How long after the settle the loot drops in by itself (motion.md §3, "Name"); a tap drops it at once. */
const LOOT_DELAY_MS = 1_400;

/** The gentle miss stays this long, then the markers come back (motion.md §2). */
const MISS_MS = 2_500;

const GRAB_FAILED_TEXT = "Couldn't grab the view. Try again.";

const API: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

const CATALOGUE = catalogue as readonly { id: string; model: string; sprite: string }[];

type Local = Extract<FindScreen, { screen: "popout" }>["local"];

/** What Interact acts on: a marker's label and anchor, or (with no surface) a detection's label and screen position. */
type Target = { label: string; anchor: Marker["anchor"] | null; at: Point };

/** The find flow: grab (markers hidden) → develop → pop-out and loot, or a notice. */
type Find =
  | { step: "idle" }
  | { step: "grab"; target: Target }
  | { step: "develop"; id: string; target: Target; snapshot: Snapshot; still: boolean; local?: Local }
  | { step: "popout"; target: Target; local: Local; settled: boolean; open: boolean }
  | { step: "notice"; text: string; autoDismissMs?: number };

const IDLE: Find = { step: "idle" };

const touchPoint = (e: GestureResponderEvent): TouchPoint => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, time: e.nativeEvent.timestamp });

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** The Local's bundled GLB (#37); a Local without one pops out as a stand-in shape, logged (C2). */
function modelFor(localId: string): number | undefined {
  const model = CATALOGUE.find((entry) => entry.id === localId)?.model ?? localId;
  const source = modelSource(model);
  if (source === undefined) console.log(`AR-FIND no bundled model for ${localId} (${model}); using a stand-in shape`);
  return source;
}

const spriteFor = (localId: string) => localSprite(CATALOGUE.find((entry) => entry.id === localId)?.sprite ?? localId);

/** AR mode: asks for the camera, then runs the detector and places a "!" over each object with a Local in it. */
export function ArScreen({ navigate }: Props) {
  const [gate, setGate] = useState<Gate>("checking");

  useEffect(() => {
    let live = true;
    isARSupportedOnDevice().then(
      ({ isARSupported }) => console.log(`AR-FIND ARCore ${isARSupported ? "supported" : "not supported: no AR view to grab, so no find to pop out"}`),
      (error: unknown) => console.log(`AR-FIND ARCore check failed ${String(error)}`),
    );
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
        <MarkerAr navigate={navigate} />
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

/**
 * The running AR session: detector → 3-of-5 debounce → bottom-centre hit test → a "!" locked to that first hit.
 * Interact (or a tap on a "!") grabs the AR view in place, develops it and pops the object's Local out at its anchor.
 */
function MarkerAr({ navigate }: Props) {
  const navigatorRef = useRef<ViroARSceneNavigator>(null);
  const sceneRef = useRef<ViroARScene>(null);
  const [tracker] = useState(createMarkerTracker);
  const [queue] = useState(createPlacementQueue);
  const [surface] = useState(createSurfaceWatch);
  const recent = useRef<ViroDetectionEvent[]>([]);
  const touchStart = useRef<TouchPoint | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [locals, setLocals] = useState<PoppedLocal[]>([]);
  const [find, setFind] = useState<Find>(IDLE);
  const [inView, setInView] = useState(false);
  const [noSurface, setNoSurface] = useState(false);
  const busy = useRef(false);
  const findRef = useRef(find);
  const screen = useWindowDimensions();
  const screenRef = useRef(screen);
  useEffect(() => {
    findRef.current = find;
    screenRef.current = screen;
  }, [find, screen]);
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
  const hitTest = useCallback(
    async ([x, y]: [number, number], what: string) => {
      let anchor: ReturnType<typeof anchorFromHitTest> = null;
      try {
        anchor = anchorFromHitTest(await sceneRef.current?.performARHitTestWithPoint(x, y));
      } catch (error) {
        console.log(`AR-MARKERS hit-test-error ${String(error)}`);
      }
      if (anchor) surface.found();
      else console.log(`AR-MARKERS no-surface ${what}`);
      return anchor;
    },
    [surface],
  );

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

  /** Each marker's "!" projected onto the screen now (px). */
  const project = useCallback(async () => {
    const navigator = navigatorRef.current?.arSceneNavigator;
    if (!navigator) return [];
    return Promise.all(
      markersRef.current.map(async (marker) => ({
        marker,
        projection: await navigator.project(markerPosition(marker.anchor)).catch(() => null),
      })),
    );
  }, []);

  const finish = useCallback(() => {
    busy.current = false;
    setFind(IDLE);
  }, []);

  /**
   * After the one-time Gemini notice (#64), hides the markers, grabs the AR view one rendered frame later, and
   * develops it into a screen.
   */
  const interact = useCallback(async (target: Target) => {
    if (busy.current) return;
    busy.current = true;
    await beforeInteract();
    const id = randomUUID();
    const h3 = currentHex();
    const takenAt = new Date().toISOString();
    console.log(`AR-FIND interact ${target.label} ${target.anchor ? "at its anchor" : "flat"} in ${h3} (simulated position)`);
    setFind({ step: "grab", target });
    await nextFrame();
    await nextFrame();
    const navigator = navigatorRef.current?.arSceneNavigator;
    const snapshot = navigator ? await grabSnapshot(navigator, `find-${id}`) : null;
    if (!snapshot) {
      setFind({ step: "notice", text: GRAB_FAILED_TEXT });
      return;
    }
    setFind({ step: "develop", id, target, snapshot, still: false });
    const developed = await developFind(
      { clientId: id, snapshot: { uri: snapshot.uri, name: "snapshot.jpg", type: "image/jpeg" }, marker: target.label, h3, takenAt, simulated: true },
      {
        submit: (input) => submitFind(input, API),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        onDeveloping: () => setFind((f) => (f.step === "develop" ? { ...f, still: true } : f)),
      },
    );
    console.log(`AR-FIND ${id} developed: ${developed.screen}`);
    if (developed.screen === "popout") {
      const { local } = developed;
      setFind((f) => (f.step === "develop" ? { ...f, local } : f));
    } else {
      setFind({ step: "notice", text: developed.text, autoDismissMs: developed.screen === "miss" ? MISS_MS : undefined });
    }
  }, [beforeInteract]);

  const settle = useCallback(() => setFind((f) => (f.step === "popout" ? { ...f, settled: true } : f)), []);

  /** The print has run up to colour: the Local pops out of its object (in AR at the anchor, else flat). */
  const popOut = useCallback(() => {
    const f = findRef.current;
    if (f.step !== "develop" || !f.local) return;
    const { id, target, local } = f;
    if (target.anchor) {
      const anchor = target.anchor;
      markersRef.current = markersRef.current.filter((m) => m.anchor !== anchor);
      setMarkers(markersRef.current);
      setLocals((ls) => [...ls, { key: id, localId: local.localId, anchor, model: modelFor(local.localId), onSettled: settle }]);
    } else {
      console.log(`AR-FIND no surface: flat pop-out for ${local.localId}`);
    }
    setFind({ step: "popout", target, local, settled: false, open: false });
  }, [settle]);

  const onTap = useCallback(
    async (tap: Point) => {
      const f = findRef.current;
      if (f.step === "popout") {
        if (f.settled && !f.open) setFind({ ...f, open: true });
        return;
      }
      if (busy.current) return;
      const ratio = PixelRatio.get();
      const tapPx = hitTestPoint({ ...tap, width: 0, height: 0 }, ratio);
      const onMarker = markerAtTap({ x: tapPx[0], y: tapPx[1] }, await project(), MARKER_TAP_RADIUS * ratio);
      if (onMarker) {
        console.log(`AR-MARKERS marker-tap ${onMarker.label}`);
        void interact({ label: onMarker.label, anchor: onMarker.anchor, at: tap });
        return;
      }
      const anchor = await hitTest(tapPx, "tap");
      if (anchor) show(tappedMarker(tap, recent.current, anchor));
    },
    [hitTest, interact, project, show],
  );

  /** Interact: the "!" nearest the screen centre; with no surface, the detection nearest it (or `unknown`), popped out flat. */
  const onInteract = useCallback(async () => {
    const { width, height } = screenRef.current;
    const centre = { x: width / 2, y: height / 2 };
    const marker = interactMarker(await project(), screenRef.current, PixelRatio.get());
    if (marker) {
      void interact({ label: marker.label, anchor: marker.anchor, at: centre });
      return;
    }
    if (!noSurface) return;
    const latest = recent.current[recent.current.length - 1];
    const detected: DetectedMarker[] = latest
      ? [...candidatesBySpecies(latest)].flatMap(([label, d]) => {
          const box = screenBox(d);
          return box ? [{ label, confidence: d.confidence, box, source: "detected" as const }] : [];
        })
      : [];
    const nearest = selectMarker(detected, screenRef.current);
    const at = nearest ? { x: nearest.box.x + nearest.box.width / 2, y: nearest.box.y + nearest.box.height } : centre;
    void interact({ label: nearest?.label ?? "unknown", anchor: null, at });
  }, [interact, noSurface, project]);

  // Every POLL_MS while idle: is a "!" in view (Interact wakes), and has the centre hit a surface yet (else, after 8 s
  // of NORMAL tracking, the flat fallback)?
  useEffect(() => {
    let polling = false;
    let fellBack = false;
    const timer = setInterval(() => {
      if (polling || busy.current) return;
      polling = true;
      void (async () => {
        try {
          if (!fellBack && surface.expired(Date.now())) {
            fellBack = true;
            console.log("AR-FIND no surface after 8 s of NORMAL tracking: Interact works without a \"!\" and pops out flat");
            setNoSurface(true);
          }
          if (!fellBack) {
            const { width, height } = screenRef.current;
            const ratio = PixelRatio.get();
            const centre = await sceneRef.current?.performARHitTestWithPoint(Math.round((width / 2) * ratio), Math.round((height / 2) * ratio)).catch(() => null);
            if (anchorFromHitTest(centre)) surface.found();
          }
          setInView(interactMarker(await project(), screenRef.current, PixelRatio.get()) !== null);
        } finally {
          polling = false;
        }
      })();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [project, surface]);

  // After the settle, the loot drops in by itself (a tap drops it sooner).
  const awaitingLoot = find.step === "popout" && find.settled && !find.open;
  useEffect(() => {
    if (!awaitingLoot) return;
    const timer = setTimeout(() => setFind((f) => (f.step === "popout" ? { ...f, open: true } : f)), LOOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [awaitingLoot]);

  const scene = useMemo(() => ({ markers, markersVisible: find.step === "idle", locals, sceneRef }), [markers, find.step, locals]);

  return (
    <View style={styles.screen}>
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
            onTrackingUpdated={(state, reason) => {
              console.log(`AR-MARKERS tracking ${state} ${reason}`);
              surface.tracking(state === ViroTrackingStateConstants.TRACKING_NORMAL, Date.now());
            }}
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
      </View>

      {find.step === "idle" && (
        <View style={styles.interact}>
          <Button title="Interact" onPress={() => void onInteract()} disabled={!inView && !noSurface} />
        </View>
      )}
      {find.step === "develop" && (
        <DevelopPrint
          uri={find.snapshot.uri}
          caption={find.still ? "Still developing…" : "Developing…"}
          resolved={find.local !== undefined}
          onResolved={popOut}
        />
      )}
      {find.step === "popout" && !find.target.anchor && (
        <FlatPopout sprite={spriteFor(find.local.localId)} at={find.target.at} onSettled={settle} />
      )}
      {find.step === "popout" && find.settled && (
        <LootDrop local={find.local} open={find.open} onDone={finish} onCollection={() => navigate({ type: "openCollection" })} />
      )}
      {find.step === "notice" && <FindNotice text={find.text} autoDismissMs={find.autoDismissMs} onDone={finish} />}
      {notice}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  message: { fontSize: 18, textAlign: "center" },
  actions: { position: "absolute", left: 24, right: 24, bottom: 48 },
  interact: { position: "absolute", left: 24, right: 24, bottom: 112 },
  detector: { position: "absolute", width: 0, height: 0 },
});
