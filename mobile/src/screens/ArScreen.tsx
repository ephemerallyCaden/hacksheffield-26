import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isARSupportedOnDevice,
  requestRequiredPermissions,
  ViroARScene,
  ViroARSceneNavigator,
  ViroObjectDetector,
  ViroTrackingStateConstants,
  type ViroDetectionEvent,
  type ViroTrackingReason,
  type ViroTrackingState,
} from "@reactvision/react-viro";
import { randomUUID } from "expo-crypto";
import { Linking, PixelRatio, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import catalogue from "../../../catalogue/locals.v1.json";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import type { FindScreen } from "../api/finds";
import { demoBang, demoMarker, demoTarget, forDemoMarker } from "../ar/demo-marker";
import { MarkerBoxes, type MarkerBoxesHandle } from "../ar/MarkerBoxes";
import { createMarkerTracker, hitTestPoint, type DetectedMarker, type Point } from "../ar/markers";
import { MarkerScene, MarkerSceneContext, type PoppedLocal } from "../ar/MarkerScene";
import {
  addMarker,
  anchorFromHitTest,
  cameraPosition,
  createPlacementQueue,
  distance,
  flatTarget,
  interactMarker,
  interactTarget,
  isTap,
  LOCAL_SIZE,
  markerPosition,
  popoutSpot,
  restCentre,
  screenPoint,
  tapTarget,
  type TouchPoint,
} from "../ar/placement";
import { createSurfaceWatch } from "../ar/surface";
import { createInteractWake } from "../ar/wake";
import { feel } from "../feel/device";
import { voiceFor } from "../feel/sounds";
import { DevelopPrint } from "../find/DevelopPrint";
import { FindNotice } from "../find/FindNotice";
import { FlatPopout } from "../find/FlatPopout";
import { grabSnapshot } from "../find/grab";
import { LootDrop } from "../find/LootDrop";
import { developOrSave } from "../find/offline";
import { LOOT_DELAY_MS } from "../find/popout";
import { mapSession } from "../map/current";
import { modelSource } from "../models";
import { apiClient, netState, offlineQueue, reconnect, snapshotFile } from "../queue/current";
import type { Navigate } from "../route";
import { ArChrome, ArGate } from "../ui/ArChrome";
import { music } from "../feel/music";
import { spriteForLocal } from "../ui/sprites";
import { GentleMiss, NOTICE_MS, SavedOffGrid } from "../ui/states";

type Props = { navigate: Navigate };

type Gate = "checking" | "ready" | "no-camera";

/** How often AR checks which "!" is in view (for Interact) and hit-tests the centre for a surface (for the fallback). */
const POLL_MS = 250;

/**
 * How long the grab waits after the hidden "!"s are committed: Viro draws on its own GL thread, and `takeScreenshot`
 * copies whatever frame it last drew. On the demo phone two animation frames weren't enough; the "!" was in the grab.
 */
const GRAB_DELAY_MS = 250;

const GRAB_FAILED_TEXT = "Couldn't grab the view. Try again.";

const CATALOGUE = catalogue as readonly CatalogueEntry[];

const entryFor = (localId: string) => CATALOGUE.find((entry) => entry.id === localId);

/** The Local's voice on the pop-out (#497): its model's, else its family's. */
const voiceOf = (localId: string) => {
  const entry = entryFor(localId);
  return voiceFor(entry?.model ?? localId, entry?.family);
};

type Local = Extract<FindScreen, { screen: "popout" }>["local"];

/** What Interact acts on: a marker's label and anchor, or (with no surface) a detection's label and screen position. */
type Target = { label: string; anchor: Marker["anchor"] } | { label: string; anchor: null; at: Point };

/**
 * The find flow: grab (markers hidden) → develop → pop-out and loot, or a notice. With no signal it ends at the grab:
 * the snapshot is saved undeveloped (#60, #443).
 */
type Find =
  | { step: "idle" }
  | { step: "grab" }
  | { step: "develop"; id: string; target: Target; uri: string; still: boolean; local?: Local }
  /** `popping` until the settle, then `settled` (the name shows), then `open` (the loot drops in). */
  | { step: "popout"; target: Target; local: Local; stage: "popping" | "settled" | "open" }
  | { step: "notice"; text: string };

const IDLE: Find = { step: "idle" };

/** Module scope: a new object each render would make the navigator re-render its scene. */
const INITIAL_SCENE = { scene: MarkerScene };

const touchPoint = (e: GestureResponderEvent): TouchPoint => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, time: e.nativeEvent.timestamp });

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A world position for the log lines, in metres to the centimetre. */
const metres = (v: readonly number[]) => `[${v.map((n) => n.toFixed(2)).join(", ")}]`;

/** The Local's bundled GLB (#37); a Local without one pops out as a stand-in shape, logged (C2). */
function modelFor(localId: string): number | undefined {
  const model = entryFor(localId)?.model ?? localId;
  const source = modelSource(model);
  if (source === undefined) console.log(`AR-FIND no bundled model for ${localId} (${model}); using a stand-in shape`);
  return source;
}

/** AR mode: asks for the camera, then runs the detector and places a "!" over each object with a Local in it. */
export function ArScreen({ navigate }: Props) {
  const [gate, setGate] = useState<Gate>("checking");
  /** Bumped by the no-camera sheet's Allow, to ask again; a second refusal opens the app's settings. */
  const [asks, setAsks] = useState(0);

  useEffect(() => {
    let live = true;
    isARSupportedOnDevice().then(
      ({ isARSupported }) => console.log(`AR-FIND ARCore ${isARSupported ? "supported" : "not supported: no AR view to grab, so no find to pop out"}`),
      (error: unknown) => console.log(`AR-FIND ARCore check failed ${String(error)}`),
    );
    requestRequiredPermissions(["camera"]).then(
      (result) => {
        console.log(`AR-MARKERS camera ${result.camera === false ? "denied" : "granted"}`);
        if (result.camera === false && asks > 0) void Linking.openSettings();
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
  }, [asks]);

  return (
    <View style={styles.screen}>
      {gate === "ready" ? (
        <MarkerAr navigate={navigate} />
      ) : (
        <ArGate
          camera={gate === "checking" ? "checking" : "denied"}
          onClose={() => navigate({ type: "backToMap" })}
          onAllowCamera={() => {
            setGate("checking");
            setAsks((n) => n + 1);
          }}
        />
      )}
    </View>
  );
}

/**
 * The running AR session: detector → 3-of-5 debounce → bottom-centre hit test → a "!" locked to that first hit,
 * removed once its species goes unseen for 2 s (#310). Interact (or a tap on a "!") grabs the AR view in place,
 * develops it and pops the object's Local out at its anchor.
 */
function MarkerAr({ navigate }: Props) {
  const navigatorRef = useRef<ViroARSceneNavigator>(null);
  const sceneRef = useRef<ViroARScene>(null);
  const [tracker] = useState(createMarkerTracker);
  const [queue] = useState(createPlacementQueue);
  const [surface] = useState(createSurfaceWatch);
  const latestDetection = useRef<ViroDetectionEvent | null>(null);
  const boxes = useRef<MarkerBoxesHandle>(null);
  const touchStart = useRef<TouchPoint | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [locals, setLocals] = useState<PoppedLocal[]>([]);
  const [find, setFind] = useState<Find>(IDLE);
  const [wake] = useState(createInteractWake);
  const [awake, setAwake] = useState(false);
  const [notice, setNotice] = useState<"miss" | "undeveloped" | null>(null);
  const [noSurface, setNoSurface] = useState(false);
  const busy = useRef(false);
  /**
   * The label whose "!" the find in progress keeps from expiring, released when the find ends; `null` once its Local
   * has popped out at the anchor, which keeps it held for good, so no new "!" appears over the Local.
   */
  const held = useRef<string | null>(null);
  /** Resolves the grab's wait once React has committed the hidden markers. */
  const markersHidden = useRef<(() => void) | null>(null);
  /** Aborted when AR mode closes, so a find still developing stops retrying. */
  const leaving = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    leaving.current = controller;
    return () => {
      controller.abort();
      reconnect.setBusy(false);
    };
  }, []);
  const findRef = useRef(find);
  const screen = useWindowDimensions();
  const screenRef = useRef(screen);
  /** Debug's demo marker "!" (#493), on the centre of the view while it's on; Debug can't change it while AR is open. */
  const demo = useMemo(() => demoBang(demoMarker.current(), screen), [screen]);
  useEffect(() => {
    findRef.current = find;
    screenRef.current = screen;
  }, [find, screen]);

  /** Starts a find on `label`: AR is busy (the saved prints' sheet waits, #443), and its "!" is kept from expiring until `finish`. */
  const claim = useCallback(
    (label: string) => {
      busy.current = true;
      reconnect.setBusy(true);
      held.current = label;
      tracker.hold(label);
    },
    [tracker],
  );

  /** Once a label has a "!", the queue stops hit-testing it. */
  const show = useCallback(
    (marker: Marker) => {
      queue.settle(marker.label, true);
      const next = addMarker(markersRef.current, marker);
      if (next === markersRef.current) return;
      markersRef.current = next;
      setMarkers(next);
      feel.cue("marker-appear.wav");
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

  /** Hit-tests a candidate and shows its "!"; a label that expired while it waited for a surface leaves the queue instead. */
  const place = useCallback(
    async (candidate: DetectedMarker) => {
      const anchor = await hitTest(hitTestPoint(candidate.box, PixelRatio.get()), candidate.label);
      if (!tracker.has(candidate.label)) queue.settle(candidate.label, true);
      else if (anchor) show({ ...candidate, anchor });
      else queue.settle(candidate.label, false);
    },
    [hitTest, queue, show, tracker],
  );

  const onDetection = useCallback(
    (detected: ViroDetectionEvent) => {
      const event = forDemoMarker(detected, demoMarker.current());
      latestDetection.current = event;
      boxes.current?.see(event);
      const created = tracker.push(event);
      const kept = markersRef.current.filter((m) => {
        const live = tracker.has(m.label);
        if (!live) console.log(`AR-MARKERS expired ${m.label}`);
        return live;
      });
      if (kept.length < markersRef.current.length) {
        markersRef.current = kept;
        setMarkers(kept);
      }
      for (const candidate of queue.next(event, created)) void place(candidate);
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
    reconnect.setBusy(false);
    if (held.current !== null) tracker.release(held.current);
    held.current = null;
    setFind(IDLE);
  }, [tracker]);

  /** Hides the markers, grabs the AR view one rendered frame later, and develops it into a screen, or with no signal saves it. */
  const interact = useCallback(async (target: Target) => {
    if (busy.current) return;
    claim(target.label);
    feel.play("interact");
    setNotice(null);
    const id = randomUUID();
    const { h3, simulated } = mapSession.place();
    const takenAt = new Date().toISOString();
    const where = `${h3}${simulated ? " (simulated position)" : ""}`;
    console.log(`AR-FIND interact ${target.label} ${target.anchor ? "at its anchor" : "flat"} in ${where}`);
    demoMarker.used(target.label);
    const hidden = new Promise<void>((resolve) => {
      markersHidden.current = resolve;
    });
    setFind({ step: "grab" });
    await hidden;
    await wait(GRAB_DELAY_MS);
    const navigator = navigatorRef.current?.arSceneNavigator;
    const uri = navigator ? await grabSnapshot(navigator, `find-${id}`) : null;
    if (!uri) {
      feel.cue("error.wav");
      setFind({ step: "notice", text: GRAB_FAILED_TEXT });
      return;
    }
    const developed = await developOrSave(
      { clientId: id, snapshotUri: uri, marker: target.label, h3, takenAt, simulated },
      {
        netState,
        queue: offlineQueue,
        client: apiClient,
        snapshotFile,
        onDevelop: () => {
          setFind({ step: "develop", id, target, uri, still: false });
          music.develop();
        },
        wait,
        onDeveloping: () => setFind((f) => (f.step === "develop" ? { ...f, still: true } : f)),
        signal: leaving.current?.signal,
      },
    );
    console.log(`AR-FIND ${id} developed: ${developed.screen}`);
    if (developed.screen === "popout") {
      const { local } = developed;
      setFind((f) => (f.step === "develop" ? { ...f, local } : f));
    } else if (developed.screen === "miss" || developed.screen === "undeveloped") {
      setNotice(developed.screen);
      finish();
    } else {
      feel.cue("error.wav");
      setFind({ step: "notice", text: developed.text });
    }
  }, [claim, finish]);

  const settle = useCallback(() => setFind((f) => (f.step === "popout" && f.stage === "popping" ? { ...f, stage: "settled" } : f)), []);

  /** Where each Local popped out in this session stands, so the next one keeps its distance. */
  const standing = useRef<Marker["anchor"][]>([]);

  /** Where the settled Local stands on screen, for its rewards to burst out of (#409). */
  const [restAt, setRestAt] = useState<Point | null>(null);
  /** Logs whether a settled Local's resting middle projects onto the screen. */
  const logRest = useCallback(async (localId: string, rest: Marker["anchor"]) => {
    const projection = await navigatorRef.current?.arSceneNavigator.project(rest).catch(() => null);
    const at = screenPoint(projection, screenRef.current, PixelRatio.get());
    setRestAt(at);
    const where = at ? `on screen at ${Math.round(at.x)},${Math.round(at.y)} dp` : `off screen (${JSON.stringify(projection ?? null)} px)`;
    console.log(`AR-FIND popout ${localId} settled: its middle ${metres(rest)} is ${where}`);
  }, []);

  /** The print has run up to colour: the Local pops out of its object (in AR at `popoutSpot`, near the anchor; else flat). */
  const popOut = useCallback(async () => {
    setRestAt(null);
    const f = findRef.current;
    if (f.step !== "develop" || !f.local) return;
    const { id, target, local } = f;
    if (target.anchor) {
      const { anchor } = target;
      // Viro 3.3.0's typings tag this @deprecated through a stray JSDoc left for the removed getCameraPositionAsync, whose
      // warning names this as its replacement (components/AR/ViroARScene.tsx in https://github.com/ReactVision/viro).
      const camera = cameraPosition(await sceneRef.current?.getCameraOrientationAsync().catch(() => null));
      if (findRef.current !== f) return;
      held.current = null;
      const spot = camera ? popoutSpot(anchor, camera, standing.current, LOCAL_SIZE) : anchor;
      if (camera) {
        const away = distance(spot, camera).toFixed(2);
        console.log(`AR-FIND popout ${local.localId} anchor ${metres(anchor)} camera ${metres(camera)} spot ${metres(spot)}, ${away} m away`);
      } else {
        console.log(`AR-FIND popout ${local.localId} at its anchor ${metres(anchor)}: no camera position`);
      }
      standing.current = [...standing.current, spot];
      markersRef.current = markersRef.current.filter((m) => m.anchor !== anchor);
      setMarkers(markersRef.current);
      const onSettled = () => {
        settle();
        if (camera) void logRest(local.localId, restCentre(spot, camera));
      };
      setLocals((ls) => [...ls, { key: id, localId: local.localId, tier: local.tier, anchor: spot, model: modelFor(local.localId), voice: voiceOf(local.localId), onSettled }]);
    } else {
      console.log(`AR-FIND no surface: flat pop-out for ${local.localId}`);
    }
    void offlineQueue.revealed(id);
    setFind({ step: "popout", target, local, stage: "popping" });
  }, [logRest, settle]);

  const onTap = useCallback(
    async (tap: Point) => {
      const f = findRef.current;
      if (f.step === "popout") {
        if (f.stage === "settled") setFind({ ...f, stage: "open" });
        return;
      }
      if (busy.current) return;
      const onMarker = tapTarget(tap, await project(), PixelRatio.get());
      if (!onMarker) return;
      console.log(`AR-MARKERS marker-tap ${onMarker.label}`);
      void interact({ label: onMarker.label, anchor: onMarker.anchor });
    },
    [interact, project],
  );

  /**
   * Interact (or a tap on the hint): the "!" that projects nearest the screen centre now; with no surface, the "!"
   * candidate detected nearest the centre, popped out flat. With neither it does nothing. While Debug's demo marker is
   * on, always its "!" (#493), popping out on the surface under its box, or flat with none.
   */
  const onInteract = useCallback(async () => {
    if (demo) {
      void interact(demoTarget(demo, await hitTest(hitTestPoint(demo.box, PixelRatio.get()), demo.label)));
      return;
    }
    const target = interactTarget(await project(), screenRef.current, PixelRatio.get(), noSurface);
    if (target === null) {
      console.log('AR-FIND interact: no "!" on screen now, so nothing to grab');
      return;
    }
    if (target !== "flat") {
      void interact({ label: target.marker.label, anchor: target.marker.anchor });
      return;
    }
    const flat = flatTarget(latestDetection.current, screenRef.current);
    if (!flat) {
      console.log("AR-FIND no surface and nothing detected: Interact has nothing to act on");
      return;
    }
    void interact({ ...flat, anchor: null });
  }, [demo, hitTest, interact, noSurface, project]);

  // Every POLL_MS while idle: is a "!" in view (Interact wakes)? Until the surface question is decided, also hit-test
  // the centre: a hit means a surface; 8 s of NORMAL tracking without one means the flat fallback, where a detected
  // candidate also wakes Interact.
  useEffect(() => {
    let polling = false;
    let decided = false;
    let flat = false;
    let shown = false;
    const timer = setInterval(() => {
      if (polling || busy.current) return;
      polling = true;
      void (async () => {
        try {
          if (!decided && surface.expired(Date.now())) {
            decided = true;
            flat = true;
            console.log("AR-FIND no surface after 8 s of NORMAL tracking: Interact pops the candidate nearest the centre out flat");
            setNoSurface(true);
            return;
          }
          const ratio = PixelRatio.get();
          const { width, height } = screenRef.current;
          const [x, y] = hitTestPoint({ x: width / 2, y: height / 2, width: 0, height: 0 }, ratio);
          const [centre, projected] = await Promise.all([
            decided ? null : sceneRef.current?.performARHitTestWithPoint(x, y).catch(() => null),
            project(),
          ]);
          if (anchorFromHitTest(centre)) {
            decided = true;
            surface.found();
          }
          const target =
            demo !== null ||
            interactMarker(projected, screenRef.current, ratio) !== null ||
            (flat && flatTarget(latestDetection.current, screenRef.current) !== null);
          const now = wake.update(target, Date.now());
          if (now !== shown) {
            shown = now;
            if (now) feel.play("wake");
            const first = projected[0]?.projection;
            console.log(
              `AR-FIND interact ${now ? "awake" : "asleep"}: ${projected.length} "!", the first projects to ${JSON.stringify(first)} px; screen ${width}x${height} dp at ${ratio}x`,
            );
          }
          setAwake(now);
        } finally {
          polling = false;
        }
      })();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [demo, project, surface, wake]);

  // The gentle miss, or "Saved off the grid", shows over the chrome for 2.5 s, with the markers back.
  useEffect(() => {
    if (!notice) return;
    feel.cue(notice === "miss" ? "miss.wav" : "saved.wav");
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // A Local met before says so once it has settled (#497).
  const metAgain = find.step === "popout" && find.stage !== "popping" && find.local.repeat === true;
  useEffect(() => {
    if (metAgain) feel.cue("already-met.wav");
  }, [metAgain]);

  // After the settle, the loot drops in by itself (a tap drops it sooner).
  const awaitingLoot = find.step === "popout" && find.stage === "settled";
  useEffect(() => {
    if (!awaitingLoot) return;
    const timer = setTimeout(() => setFind((f) => (f.step === "popout" && f.stage === "settled" ? { ...f, stage: "open" } : f)), LOOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [awaitingLoot]);

  /** The "!" markers are up whenever no find is running, signal or not: detection runs on the phone. */
  const markersVisible = find.step === "idle";
  /** Interact and the hint wake together: a "!" on screen, or with no surface a candidate to pop out flat (held through 1 s gaps). */
  const interactEnabled = markersVisible && awake;
  useEffect(() => {
    if (markersVisible) return;
    markersHidden.current?.();
    markersHidden.current = null;
  }, [markersVisible]);
  const scene = useMemo(() => ({ markers, markersVisible, locals, sceneRef }), [markers, markersVisible, locals]);

  /** Whether tracking was last NORMAL, so losing it plays its sound once (#497). */
  const tracked = useRef(false);
  const onTrackingUpdated = useCallback(
    (state: ViroTrackingState, reason: ViroTrackingReason) => {
      console.log(`AR-MARKERS tracking ${state} ${reason}`);
      const normal = state === ViroTrackingStateConstants.TRACKING_NORMAL;
      if (tracked.current && !normal) feel.cue("tracking-lost.wav");
      tracked.current = normal;
      surface.tracking(normal, Date.now());
    },
    [surface],
  );

  return (
    <>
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
            depthEnabled={false}
            initialScene={INITIAL_SCENE}
            onTrackingUpdated={onTrackingUpdated}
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
      <MarkerBoxes ref={boxes} markers={markers} markersVisible={markersVisible} demo={demo} />

      <ArChrome
        markers={markers.length}
        interactEnabled={interactEnabled}
        onInteract={() => void onInteract()}
        onHint={interactEnabled ? () => void onInteract() : undefined}
        notice={notice === "miss" ? <GentleMiss /> : notice && <SavedOffGrid />}
        onClose={() => navigate({ type: "backToMap" })}
        onJournal={() => navigate({ type: "openCollection" })}
      >
        {find.step === "idle" ? null : find.step === "grab" ? (
          <View />
        ) : find.step === "develop" ? (
          <DevelopPrint
            uri={find.uri}
            caption={find.still ? "Still developing…" : "Developing…"}
            resolved={find.local !== undefined}
            tier={find.local?.tier}
            onResolved={popOut}
          />
        ) : find.step === "popout" ? (
          <>
            {find.target.anchor === null && <FlatPopout sprite={spriteForLocal(find.local.localId)} tier={find.local.tier} at={find.target.at} voice={voiceOf(find.local.localId)} onSettled={settle} />}
            {find.stage !== "popping" && (
              <LootDrop
                local={find.local}
                open={find.stage === "open"}
                onDone={finish}
                onCollection={() => navigate({ type: "openCollection" })}
                origin={find.target.anchor === null ? find.target.at : (restAt ?? undefined)}
              />
            )}
          </>
        ) : (
          <FindNotice text={find.text} onDone={finish} />
        )}
      </ArChrome>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  detector: { position: "absolute", width: 0, height: 0 },
});
