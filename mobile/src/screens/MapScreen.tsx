import { useImage } from "@shopify/react-native-skia";
import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PanResponder, PixelRatio, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import type { MapLayers } from "../../../contracts/map-layers";
import type { PlayerProfile } from "../../../contracts/player-profile";
import { Progression } from "../../../contracts/progression";
import mapPalette from "../../../design/map/map-style.json";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import boardJson from "../../assets/map/demo-board.json";
import atlasJson from "../../assets/map/tiles.json";
import sheetJson from "../../assets/sprites/player-sprites.json";
import type { ApiClient } from "../api/client";
import { cachedProfile, loadProfile } from "../api/profile-cache";
import { useWorn } from "../character/useWorn";
import { wear } from "../character/worn";
import { DebugPanel } from "../DebugPanel";
import { resetToDemoStart } from "../demo-reset";
import { feel } from "../feel/device";
import { footstepFor } from "../feel/sounds";
import { boardBounds, locate, type Atlas, type Board } from "../map/board";
import { showBubbles, visibleBubbles, type BubbleTimes } from "../map/bubbles";
import { defaultZoom, pinchZoom, zoomAbout } from "../map/camera";
import { mapSession as session } from "../map/current";
import { declutter, type Placeable } from "../map/declutter";
import { followStep, followTarget, type Follow, type Manual, type Point } from "../map/follow";
import { DEMO_DISTRICTS, districtCentre, districtCompletion } from "../map/districts";
import { hintBubbles } from "../map/hint-bubbles";
import { clearOfPlayer, type ScreenBox } from "../map/labels";
import { drawBoard } from "../map/draw";
import { cachedHints, loadHints, NO_HINTS } from "../map/hints";
import { MapBoard } from "../map/MapBoard";
import { SHEFFIELD, cityCompletion } from "../map/city";
import { nextGoal } from "../map/nextGoal";
import { facing, pose, type Direction, type PlayerSheet } from "../map/player";
import { glidePose, positionAt, type Glide } from "../map/glide";
import { MapNotices } from "../notices/MapNotices";
import { clearPrints } from "../queue/current";
import { artPixelSize, snapToArtPixel } from "../render/post";
import { useReleaseOnUnmount } from "../render/release";
import type { Navigate } from "../route";
import { useShopHere } from "../shop/useShopHere";
import { Chip } from "../ui/Chip";
import { Hud } from "../ui/HudBar";
import { hudModel, type Hud as HudModel } from "../ui/hud";
import { useInsets } from "../ui/insets";
import { useMotion } from "../ui/useMotion";
import { Loading } from "../ui/Loading";
import { mapChrome } from "../ui/map-chrome";
import { Paper } from "../ui/Paper";
import { Key } from "../ui/Key";
import { mapKeys } from "../ui/map-keys";
import { Pill } from "../ui/Pill";
import { MapSheet, ServerUnreachable, StirsSheet } from "../ui/states";
import { UiText } from "../ui/Text";
import { layout, space } from "../ui/theme";

type Props = { navigate: Navigate };

const { ink, ramps } = mapPalette;

/** The level thresholds the server levels players with (`src/server/progression.ts`), for the HUD's XP rule. */
const { levelThresholds } = Progression.parse(progressionJson);

const API: ApiClient = { baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000", fetch, store: Storage };

const board = boardJson as Board;
const atlas = atlasJson as Atlas;
const sheet = sheetJson as PlayerSheet;
const BACKGROUND = atlasJson.background;
// Every clip is drawn at the idle clip's scale, so the adventurer keeps its size as it starts and stops, and stands
// pixel for pixel on the board while it rests (MAP-STYLE.md rule 9).
const PLAYER_SCALE = sheet.clips.idle.pixelsPerMetre ?? sheet.pixelsPerMetre;
// The sheet's frames were drawn for a 128 px hex; the board's hexes are larger, drawn smooth for the post-process.
const SHEET_HEX = 128;
/**
 * The adventurer at about a two-storey house's height (#344): at the sheet's own scale its idle frame stands about
 * 170 board px tall, a town house about 75.
 */
const PLAYER_SIZE = 0.45;
/**
 * How long the adventurer takes to run to the walk's next position, at most: the track's step. A faster stretch (the run
 * to the first new hex, #291) runs in the time between its positions.
 */
const STEP_MS = 2000;

/** The board's res-9 cells: what a district's completion counts, and what "Reveal the board" reveals. */
const BOARD_CELLS = board.hexes.map((hex) => hex.h3);
const BOARD_BOUNDS = boardBounds(board);
const HEXES = new Map(board.hexes.map((hex) => [hex.h3, hex]));
/** The hexes whose tall grass rustles as the adventurer runs into them (#241, #497). */
const GRASS_CELLS = new Set((board.grass ?? []).map((clump) => clump.h3));
/** A footstep on each run cycle (8 frames at 20 fps), on the hex's ground (#497). */
const FOOTSTEP_MS = 400;

/** Each district with the board point its label stands on; a district with no board cells gets no label. */
const DISTRICT_LABELS = DEMO_DISTRICTS.flatMap((district) => {
  const centre = districtCentre(district.cell, BOARD_CELLS);
  if (!centre) return [];
  const [lng, lat] = centre;
  const { x, y } = locate(board, { lat, lng });
  return [{ ...district, x, y }];
});
/** A district label's box, centred on its point; a longer name wraps. */
const LABEL_WIDTH = 200;
/** About how tall a district label stands (two lines in a bordered box), and its flag once charted. */
const LABEL_HEIGHT = 40;
const FLAG_HEIGHT = 26;
/** How far a hint's speech bubble stands above its hex, its tail included, and about how tall its box is. */
const BUBBLE_TAIL = 6;
const BUBBLE_HEIGHT = 30;
/** District labels win the space over hint bubbles (#344). */
const PRIORITY = { district: 2, bubble: 1 };

/** About how wide a label's box draws: its longest line at about 0.6 em a character, plus its padding and border. */
const boxWidth = (lines: string[], fontSize: number, padding: number) =>
  Math.min(LABEL_WIDTH, Math.max(...lines.map((line) => line.length)) * fontSize * 0.6 + 2 * padding + 4);
/** A box `width` wide, centred on `x`, standing on `bottom`. */
const standing = (x: number, bottom: number, width: number, height: number): ScreenBox => ({
  left: x - width / 2,
  right: x + width / 2,
  top: bottom - height,
  bottom,
});

/** The hints last shown (on a cold start, the cached ones until the fetch answers), so a remount draws them at once. */
let lastHints: MapLayers = NO_HINTS;
/** When each hint's speech bubble appeared, so a remount (back from AR) doesn't show the bubbles again (#62). */
let bubbleTimes: BubbleTimes = new Map();

/** The stir and the count of revealed hexes last heard, so coming back from AR doesn't play them again (#497). */
const heard = { stirring: null as string | null, revealed: -1 };

/** The HUD last drawn, so coming back from AR or the journal shows it at once while the profile reloads. */
let lastHud: HudModel | undefined;

/** Where the adventurer is at `now`, and its sprite frame, on the shipped sheet. */
const poseAt = (glide: Glide, now: number) => glidePose(sheet, glide, now);

/**
 * The demo-area map (#16): the hand-drawn hex board, its unrevealed hexes in fog, the hint and dead-zone hexes washed
 * over it, and the adventurer on the glowing hex it stands in. The player pans the board; the sheet's round disc opens
 * AR. In the demo controls (the corner's info key, #486), "Simulate walk" walks the demo track, and a hex entered for the
 * first time is revealed and stirs ("Something stirs here", then AR). Each district is labelled on the board with how
 * much of it is explored, and a flag once it is charted (#236).
 */
export function MapScreen({ navigate }: Props) {
  const { player: walker, revealed, stirring, walking, realLocation, locationError, demoRoute } = useSyncExternalStore(
    session.subscribe,
    session.state,
  );
  const [debug, setDebug] = useState(false);
  const insets = useInsets();
  const [hud, setHud] = useState(lastHud);
  const [server, setServer] = useState<"loading" | "ok" | "unreachable">(lastHud ? "ok" : "loading");
  const [attempt, setAttempt] = useState(0);
  const districts = useMemo(
    () => DISTRICT_LABELS.map((district) => ({ ...district, ...districtCompletion(revealed, district.cell, BOARD_CELLS) })),
    [revealed],
  );
  const [layers, setLayers] = useState(lastHints);
  const hinted = useMemo(() => ({ hints: new Set(layers.hints), deadZones: new Set(layers.deadZones) }), [layers]);
  const [failed, setFailed] = useState(false);
  const tiles = useImage(require("../../assets/map/tiles.png"), () => setFailed(true));
  const figure = useImage(require("../../assets/sprites/player-sprites.png"), () => setFailed(true));
  useReleaseOnUnmount(tiles, figure);
  const [now, setNow] = useState(() => Date.now());
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  // The camera eases after the adventurer (#386); a drag or pinch holds it where the player put it for a few seconds,
  // and a finger on the board or reduce motion moves it without easing.
  const manual = useRef<Manual | null>(null);
  const touching = useRef(false);
  const follow = useRef<Follow | null>(null);
  const [view, setView] = useState<Point | null>(null);
  const cutCamera = useRef(false);
  cutCamera.current = !useMotion().loops;
  // The zoom a pinch has chosen; until then, about six hexes across, centred on the player (#344).
  const [pinched, setPinched] = useState<number | null>(null);
  // Where the chrome sits, so labels on the map keep clear of it (#344).
  const [chromeBoxes, setChromeBoxes] = useState({
    hud: 0,
    sheet: Infinity,
    above: 0,
    chip: null as ScreenBox | null,
    keys: null as ScreenBox | null,
  });
  const boxed = (key: "hud" | "sheet" | "above", value: number) =>
    setChromeBoxes((boxes) => (boxes[key] === value ? boxes : { ...boxes, [key]: value }));
  const glide = useRef<Glide>({ from: walker, to: walker, start: 0, ms: 1, direction: "s" });

  useEffect(() => {
    const show = (loaded: MapLayers) => {
      lastHints = loaded;
      setLayers(loaded);
    };
    void cachedHints(API.store).then((cached) => {
      if (cached && lastHints === NO_HINTS) show(cached);
    });
    void loadHints(API, BOARD_BOUNDS).then(show);
  }, [attempt]);

  // The HUD shows the profile saved on the phone at once, then the server's when it answers, so it stays up with no
  // signal (#60, #61). "Can't reach the server" only when there's neither.
  useEffect(() => {
    let active = true;
    const show = (profile: PlayerProfile) => {
      wear(profile.equipped);
      lastHud = hudModel(profile, levelThresholds);
      setHud(lastHud);
      setServer("ok");
    };
    void cachedProfile(API.store).then((saved) => {
      if (active && saved && !lastHud) show(saved);
    });
    void loadProfile(API).then((result) => {
      if (!active) return;
      if ("error" in result) setServer("unreachable");
      else show(result.profile);
    });
    return () => {
      active = false;
    };
  }, [attempt]);


  // During a walk, or following the phone's location (#326), the adventurer runs from where it stands to each new
  // position; any other move (a reset) is instant.
  useEffect(() => {
    const time = Date.now();
    const current = glide.current;
    if (current.to.lat === walker.lat && current.to.lng === walker.lng) return;
    if (!walking && !realLocation) {
      glide.current = { from: walker, to: walker, start: time, ms: 1, direction: current.direction };
      return;
    }
    const { position } = positionAt(current, time);
    const [a, b] = [locate(board, position), locate(board, walker)];
    const ms = Math.min(STEP_MS, Math.max(1, time - current.start));
    glide.current = { from: position, to: walker, start: time, ms, direction: facing(b.x - a.x, b.y - a.y, current.direction) };
  }, [walker, walking, realLocation]);

  // Each frame, ease the camera, and redraw only when the adventurer or the camera has moved, or the adventurer turned
  // to its next frame.
  useEffect(() => {
    let shown = "";
    let last = Date.now();
    let stepAt = 0;
    let stepCell = "";
    let frame = requestAnimationFrame(function tick() {
      const time = Date.now();
      const { position, moving, frame: sprite } = poseAt(glide.current, time);
      const spot = locate(board, position);
      if (moving && time - stepAt >= FOOTSTEP_MS) {
        stepAt = time;
        feel.cue(footstepFor(HEXES.get(spot.cell)?.terrain ?? ""));
      }
      if (moving && spot.cell !== stepCell && GRASS_CELLS.has(spot.cell)) feel.cue("rustle.wav");
      stepCell = spot.cell;
      const target = followTarget(spot, manual.current, time);
      const eased = followStep(follow.current, target, (time - last) / 1000, touching.current || cutCamera.current);
      follow.current = eased;
      last = time;
      const seen = `${position.lat},${position.lng},${sprite.rect.x},${sprite.rect.y},${Math.round(eased.x * 2)},${Math.round(eased.y * 2)}`;
      if (seen !== shown) {
        shown = seen;
        setNow(time);
        setView({ x: eased.x, y: eased.y });
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // "Something stirs here" and a newly revealed hex each have a sound; the explored hexes a launch starts with don't.
  useEffect(() => {
    if (stirring !== null && stirring !== heard.stirring) feel.cue("stirs.wav");
    heard.stirring = stirring;
  }, [stirring]);
  useEffect(() => {
    if (heard.revealed >= 0 && revealed.size > heard.revealed) feel.cue("reveal.wav");
    heard.revealed = revealed.size;
  }, [revealed]);

  const zoom = pinched ?? defaultZoom(viewport.width, atlas.board);
  const ratio = PixelRatio.get();
  const pixelSize = artPixelSize(atlasJson.hex.width * zoom, ratio);
  const { position, frame } = poseAt(glide.current, now);
  const at = locate(board, position);
  // The board changes only when a hex is revealed, the hints change, the adventurer's hex changes or it passes a row.
  const split = board.hexes.findIndex((hex) => hex.base > at.base);
  const sprites = useMemo(() => {
    const base = split === -1 ? Infinity : board.hexes[split].base - 0.5;
    return drawBoard(board, atlas, { revealed, current: at.cell, player: { base }, ...hinted });
  }, [revealed, at.cell, split, hinted]);
  // One goal at a time (#292), from what the phone already has (P1).
  const goal = useMemo(
    () => nextGoal({ cell: at.cell, stirring, revealed, hints: layers.hints, districts: DEMO_DISTRICTS, board }),
    [at.cell, stirring, revealed, layers],
  );
  // One speech bubble per connected group of hint or dead-zone hexes (MAP-STYLE rule 7, #344), on the group's hex
  // nearest the adventurer, at the top of the hex, drawn crisp over the post-processed world. Each shows briefly when
  // its hint first appears on the map, then fades, leaving the hex's wash over the art (#62).
  const bubbles = useMemo(() => {
    const place = (cells: ReadonlySet<string>, kind: string, label: string) =>
      hintBubbles(cells, at.cell).flatMap(({ id, cell }) => {
        const hex = HEXES.get(cell);
        return hex ? [{ id: `${kind}:${id}`, label, x: hex.x, y: hex.y - atlas.board.row / 2 }] : [];
      });
    return [...place(hinted.hints, "hint", "✦ Uncharted?"), ...place(hinted.deadZones, "dead-zone", "No signal")];
  }, [hinted, at.cell]);

  // Once the board is drawn, a hint seen for the first time gets its bubble; each frame while any bubble shows, redraw
  // only when one of them fades further or goes.
  const [bubbleOpacity, setBubbleOpacity] = useState<ReadonlyMap<string, number>>(() => new Map());
  const drawn = Boolean(tiles && figure) && viewport.width > 0;
  useEffect(() => {
    if (!drawn) return;
    bubbleTimes = showBubbles(bubbleTimes, bubbles.map(({ id }) => id), Date.now());
    let lastKey: string | null = null;
    let frame = requestAnimationFrame(function tick() {
      const visible = visibleBubbles(bubbleTimes, Date.now());
      const key = [...visible].join();
      if (key !== lastKey) {
        lastKey = key;
        setBubbleOpacity((current) => (current.size === 0 && visible.size === 0 ? current : visible));
      }
      if (visible.size > 0) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [drawn, bubbles]);
  const shopHere = useShopHere(API, at.cell);
  const scale =
    PLAYER_SIZE * (atlasJson.hex.width / SHEET_HEX) * (PLAYER_SCALE && frame.pixelsPerMetre ? PLAYER_SCALE / frame.pixelsPerMetre : 1);
  // The adventurer steps in whole art pixels, so the post-process pixelates its frame the same way at every step and it
  // doesn't shimmer as it runs.
  const onGrid = (value: number) => snapToArtPixel(value * zoom, pixelSize, ratio) / zoom;
  const player = { rect: frame.rect, x: onGrid(at.x - frame.anchor[0] * scale), y: onGrid(at.y - frame.anchor[1] * scale), scale };
  const worn = useWorn(player, frame);

  // The camera follows the adventurer, plus however far the board has been dragged, kept over the board, in whole
  // art pixels.
  const clamp = (value: number, size: number) => Math.min(size, Math.max(0, value));
  const looking = view ?? at;
  const camera = { x: clamp(looking.x, board.size[0]), y: clamp(looking.y, board.size[1]) };
  const offset = {
    x: snapToArtPixel(viewport.width / 2 - camera.x * zoom, pixelSize, ratio),
    y: snapToArtPixel(viewport.height / 2 - camera.y * zoom, pixelSize, ratio),
  };

  // The adventurer's sprite on screen, in dp, for keeping labels off it.
  const playerBox = {
    left: offset.x + player.x * zoom,
    top: offset.y + player.y * zoom,
    right: offset.x + (player.x + frame.rect.w * scale) * zoom,
    bottom: offset.y + (player.y + frame.rect.h * scale) * zoom,
  };

  // One finger drags the board; two pinch its zoom about their midpoint. A pinch's last finger doesn't drag, so the
  // board doesn't jump. Either holds the camera there for a few seconds (#386).
  const live = useRef({ camera, zoom, width: viewport.width, height: viewport.height });
  live.current = { camera, zoom, width: viewport.width, height: viewport.height };
  const pan = useMemo(() => {
    let start = { x: 0, y: 0 };
    let pinch: { spread: number; zoom: number; camera: Point; mid: Point } | null = null;
    const spread = (touches: readonly { pageX: number; pageY: number }[]) =>
      Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY);
    const hold = (at: Point) => {
      manual.current = { at, since: Date.now() };
    };
    const letGo = () => {
      touching.current = false;
      if (manual.current) hold(manual.current.at);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy, numberActiveTouches }) => numberActiveTouches === 2 || Math.hypot(dx, dy) > 4,
      onPanResponderGrant: () => {
        start = live.current.camera;
        pinch = null;
        touching.current = true;
      },
      onPanResponderMove: ({ nativeEvent: { touches } }, { dx, dy }) => {
        const { zoom: now, width, height, camera: looking } = live.current;
        if (touches.length >= 2) {
          const [a, b] = [touches[0]!, touches[1]!];
          if (!pinch) {
            const mid = { x: (a.pageX + b.pageX) / 2 - width / 2, y: (a.pageY + b.pageY) / 2 - height / 2 };
            pinch = { spread: spread(touches), zoom: now, camera: looking, mid };
            return;
          }
          const zoomed = pinchZoom(pinch.zoom, pinch.spread, spread(touches), width, atlas.board);
          setPinched(zoomed);
          hold(zoomAbout(pinch.camera, pinch.mid, pinch.zoom, zoomed));
          return;
        }
        if (!pinch) hold({ x: start.x - dx / now, y: start.y - dy / now });
      },
      onPanResponderRelease: letGo,
      onPanResponderTerminate: letGo,
    });
  }, []);

  function measure({ nativeEvent }: LayoutChangeEvent) {
    setViewport({ width: nativeEvent.layout.width, height: nativeEvent.layout.height });
  }

  function walk() {
    manual.current = null;
    void session.simulateWalk();
  }

  function openAr() {
    session.answerStir();
    navigate({ type: "openAr" });
  }

  function retry() {
    setServer("loading");
    setAttempt((n) => n + 1);
  }

  // Debug → Reset to demo start (#510): the map then starts over as a relaunch does.
  async function resetToDemo() {
    const outcome = await resetToDemoStart({ client: API, clearPrints, forgetRevealed: session.forgetRevealed });
    if (outcome.kind === "reset") {
      lastHud = undefined;
      bubbleTimes = new Map();
      setHud(undefined);
      setDebug(false);
      retry();
    }
    return outcome;
  }

  // The map works with no signal once its art has loaded and a hint layer is saved on the phone (#61 adds AR's models).
  const offlineReady = tiles !== null && figure !== null && layers !== NO_HINTS;
  const chrome = mapChrome({ walking, stirring: stirring !== null, server, offlineReady });
  const city = useMemo(() => cityCompletion(revealed, SHEFFIELD), [revealed]);
  // Above the sheet: "Can't reach the server", then the one goal (#292). While something stirs, the sheet itself says
  // so, with Open AR.
  const above = (
    <View style={styles.above} pointerEvents="box-none" onLayout={({ nativeEvent: { layout: box } }) => boxed("above", box.height)}>
      {chrome.unreachable && <ServerUnreachable onRetry={retry} retrying={false} />}
      {chrome.sheet !== "stirs" && (
        <View style={styles.goal} accessibilityLiveRegion="polite">
          <Chip label={goal.kind === "hint" ? `${goal.arrow} ${goal.text}` : goal.text} accessibilityLabel={goal.text} />
        </View>
      )}
    </View>
  );
  const openJournal = () => navigate({ type: "openCollection" });

  // Every label on the map, placed so none overlaps another, the chrome or the adventurer (#344). District labels lift
  // off the adventurer first, then win their space over the bubbles; a label with nowhere to go is hidden.
  const districtLabels = districts.map((district) => {
    const x = offset.x + district.x * zoom;
    const status = district.charted ? "Charted" : `${district.percent}% explored`;
    const width = boxWidth([district.name, status], 12, 6);
    const height = LABEL_HEIGHT + (district.charted ? FLAG_HEIGHT : 0);
    const ground = offset.y + district.y * zoom;
    const bottom = ground + clearOfPlayer(standing(x, ground, width, height), playerBox);
    return { ...district, id: `district:${district.cell}`, status, x, bottom, rect: standing(x, bottom, width, height) };
  });
  const shownBubbles = bubbles
    .filter(({ id }) => bubbleOpacity.has(id))
    .map((bubble) => {
      const x = offset.x + bubble.x * zoom;
      const bottom = offset.y + bubble.y * zoom - BUBBLE_TAIL;
      return { ...bubble, x, bottom, rect: standing(x, bottom, boxWidth([bubble.label], 13, 10), BUBBLE_HEIGHT) };
    });
  const chromeInTheWay = [
    { left: 0, right: viewport.width, top: -Infinity, bottom: chromeBoxes.hud },
    { left: 0, right: viewport.width, top: chromeBoxes.sheet - space.md - chromeBoxes.above, bottom: Infinity },
    ...(chrome.offGrid && chromeBoxes.chip ? [chromeBoxes.chip] : []),
    ...(chromeBoxes.keys ? [chromeBoxes.keys] : []),
    playerBox,
  ];
  const placeables: Placeable[] = [
    ...districtLabels.map(({ id, rect }) => ({ id, rect, priority: PRIORITY.district })),
    ...shownBubbles.map(({ id, rect }) => ({ id, rect, priority: PRIORITY.bubble })),
  ];
  const shifts = declutter(placeables, chromeInTheWay, viewport.width);
  const placed = (key: "chip" | "keys") => ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const box = { left: layout.x, top: layout.y, right: layout.x + layout.width, bottom: layout.y + layout.height };
    setChromeBoxes((boxes) => (JSON.stringify(boxes[key]) === JSON.stringify(box) ? boxes : { ...boxes, [key]: box }));
  };
  const chipBox = placed("chip");
  const keysBox = placed("keys");

  return (
    <View style={styles.screen}>
      <View style={StyleSheet.absoluteFill} onLayout={measure} {...pan.panHandlers}>
        {tiles && figure && viewport.width > 0 ? (
          <>
            <MapBoard
              style={StyleSheet.absoluteFill}
              tiles={tiles}
              figure={figure}
              layers={sprites}
              player={player}
              worn={worn}
              walker={at}
              revealed={revealed}
              background={BACKGROUND}
              zoom={zoom}
              offset={offset}
              size={viewport}
              pixelSize={pixelSize}
              ink={ink}
            />
            {districtLabels.map(({ id, cell, name, status, charted, x, bottom }) => {
              const shift = shifts.get(id);
              if (!shift) return null;
              return (
                <View
                  key={cell}
                  style={[styles.district, { left: x + shift.dx - LABEL_WIDTH / 2, bottom: viewport.height - (bottom + shift.dy) }]}
                  accessible
                >
                  {charted && (
                    <View style={styles.flag}>
                      <View style={styles.flagCloth} />
                    </View>
                  )}
                  <View style={styles.districtLabel}>
                    <Text style={styles.districtName}>{name}</Text>
                    <Text style={styles.districtPercent}>{status}</Text>
                  </View>
                </View>
              );
            })}
            {shownBubbles.map(({ id, label, x, bottom }) => {
              const shift = shifts.get(id);
              if (!shift) return null;
              return (
                <View
                  key={id}
                  pointerEvents="none"
                  style={[
                    styles.bubbleAt,
                    {
                      opacity: bubbleOpacity.get(id),
                      left: x + shift.dx - LABEL_WIDTH / 2,
                      bottom: viewport.height - (bottom + shift.dy),
                    },
                  ]}
                >
                  <View style={styles.bubble}>
                    <Text style={styles.bubbleText}>{label}</Text>
                  </View>
                  <View style={styles.bubbleTail} />
                </View>
              );
            })}
          </>
        ) : failed ? (
          <UiText variant="body" style={styles.status} accessibilityLiveRegion="polite">
            The map could not be loaded.
          </UiText>
        ) : (
          <Loading label="Loading the map…" />
        )}
      </View>

      {hud && <Hud hud={hud} onLayout={({ nativeEvent: { layout: box } }) => boxed("hud", box.y + box.height)} />}
      {chrome.offGrid && (
        <View style={[styles.offGrid, { top: insets.top + layout.hudHeight + space.xxl }]} onLayout={chipBox}>
          <Key icon="offlineReady" float status accessibilityLabel="Off-grid ready" accessibilityHint="This map works with no signal" />
        </View>
      )}
      <View style={[styles.keys, { top: insets.top + layout.hudHeight + space.xxl }]} onLayout={keysBox}>
        {mapKeys(shopHere).map((key) => (
          <Key
            key={key.id}
            icon={key.icon}
            float
            accessibilityLabel={key.label}
            accessibilityHint={key.hint}
            onPress={() => navigate(key.id === "shop" ? { type: "openShop", h3: at.cell } : { type: "openLeaderboard" })}
          />
        ))}
        <Key
          icon="info"
          float
          accessibilityLabel="Demo controls"
          accessibilityHint="Simulate walk, real location, Go to and the other demo tools"
          onPress={() => setDebug(true)}
        />
      </View>

      {chrome.sheet === "stirs" ? (
        <StirsSheet
          onOpenAr={openAr}
          onJournal={openJournal}
          onNotNow={() => session.answerStir()}
          notice={above}
          onLayout={({ nativeEvent: { layout: box } }) => boxed("sheet", box.y)}
        />
      ) : (
        <MapSheet
          onJournal={openJournal}
          onAr={() => navigate({ type: "openAr" })}
          onWalk={walk}
          walking={chrome.sheet === "walking"}
          caption={`${SHEFFIELD.name} · ${city.label} explored`}
          progress={city.share}
          notice={above}
          onLayout={({ nativeEvent: { layout: box } }) => boxed("sheet", box.y)}
        />
      )}

      {debug && (
        <Paper style={[styles.debug, { top: insets.top + space.sm, bottom: insets.bottom + space.sm }]}>
          <ScrollView contentContainerStyle={styles.debugContent}>
            <Pill
              wide
              label={walking ? "Walking…" : "Simulate walk"}
              disabled={walking}
              accessibilityHint="Walks the demo track; the panel closes so you can watch"
              onPress={() => {
                walk();
                setDebug(false);
              }}
            />
            <DebugPanel
              store={API.store}
              realLocation={realLocation}
              locationError={locationError}
              onRealLocation={(on) => void session.setRealLocation(on)}
              route={demoRoute}
              onRoute={(id) => void session.chooseRoute(id)}
              onGoTo={(id) => void session.goTo(id).then(() => navigate({ type: "openAr" }))}
              walking={walking}
              onResetToDemoStart={resetToDemo}
            />
            <Pill variant="secondary" wide label="Reset the walk" onPress={() => void session.resetWalk()} disabled={walking} />
            <Pill variant="secondary" wide label="Forget revealed hexes" onPress={() => void session.forgetRevealed()} disabled={walking} />
            <Pill variant="secondary" wide label="Clear saved prints" onPress={() => void clearPrints()} />
            <Pill variant="secondary" wide label="Reveal the board" onPress={() => void session.revealBoard(BOARD_CELLS)} disabled={walking} />
            <Pill variant="secondary" wide label="Credits" onPress={() => navigate({ type: "openCredits" })} />
            <Pill variant="secondary" wide label="Close demo controls" onPress={() => setDebug(false)} />
          </ScrollView>
        </Paper>
      )}

      <MapNotices cell={at.cell} {...hinted} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BACKGROUND },
  status: { margin: space.xl, marginTop: 96, textAlign: "center" },
  offGrid: { position: "absolute", left: layout.margin - space.xs },
  keys: { position: "absolute", right: layout.margin - space.xs, flexDirection: "row", gap: space.sm },
  district: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
  flag: { width: 20, height: 26, borderLeftWidth: 2, borderColor: ink },
  flagCloth: { width: 16, height: 12, borderWidth: 2, borderColor: ink, backgroundColor: ramps.highlight.base },
  districtLabel: {
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 2,
    borderColor: ink,
    borderRadius: 6,
    backgroundColor: ramps.render.light,
  },
  districtName: { fontSize: 12, fontWeight: "bold", color: ink },
  districtPercent: { fontSize: 11, color: ink },
  above: { gap: space.sm },
  goal: { alignItems: "center" },
  bubbleAt: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
  bubble: { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 2, borderColor: ink, borderRadius: 14, backgroundColor: ramps.render.light },
  bubbleText: { fontSize: 13, fontWeight: "600", color: ink },
  bubbleTail: {
    width: 10,
    height: 10,
    marginTop: -6,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: ink,
    backgroundColor: ramps.render.light,
    transform: [{ rotate: "45deg" }],
  },
  debug: { position: "absolute", left: space.sm, right: space.sm, borderRadius: space.lg, overflow: "hidden" },
  debugContent: { gap: space.md, padding: space.lg },
});
