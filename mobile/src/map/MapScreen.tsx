import { useImage } from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, PanResponder, PixelRatio, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { DemoTrack, type TrackPosition } from "../../../contracts/track";
import walkJson from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import atlasJson from "../../assets/map/tiles.json";
import sheetJson from "../../assets/sprites/player-sprites.json";
import { locate, type Atlas, type Board } from "./board";
import { drawBoard } from "./draw";
import { fileStore } from "./fileStore";
import { MapBoard } from "./MapBoard";
import { facing, pose, type Direction, type PlayerSheet } from "./player";
import { createRevealer, loadRevealed, saveRevealed, type Revealer } from "./reveal";
import { simulateWalk, systemClock } from "./walk";

const board = boardJson as Board;
const atlas = atlasJson as Atlas;
const sheet = sheetJson as PlayerSheet;
const track = DemoTrack.parse(walkJson);
const BACKGROUND = atlasJson.background;
// Every clip is drawn at the idle clip's scale, so the adventurer keeps its size as it starts and stops, and stands
// pixel for pixel on the board while it rests.
const PLAYER_SCALE = sheet.clips.idle.pixelsPerMetre ?? sheet.pixelsPerMetre;
/** About this many hex columns across the screen, at a whole number of device pixels per board pixel. */
const COLUMNS = 5;

type Point = { lat: number; lng: number };
/** The player gliding from one position to the next. */
type Glide = { from: Point; to: Point; start: number; ms: number; direction: Direction };

function positionAt({ from, to, start, ms }: Glide, now: number): { position: Point; moving: boolean } {
  const t = Math.min(1, Math.max(0, (now - start) / ms));
  const position = { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t };
  return { position, moving: t < 1 && (from.lat !== to.lat || from.lng !== to.lng) };
}

/** Where the player is at `now`, and its sprite frame: running while it glides, idle once it stands. */
function poseAt(glide: Glide, now: number) {
  const { position, moving } = positionAt(glide, now);
  return { position, moving, frame: pose(sheet, { moving, direction: glide.direction, elapsedMs: moving ? now - glide.start : now }) };
}

/**
 * The map (#16): the demo area's hex board in fog, the player's hex glowing and the adventurer standing on it. The
 * player can pan the board, and "Simulate walk" walks the demo track, revealing each hex as the adventurer enters it.
 * Revealed hexes are saved on the phone and never sent anywhere (P1).
 */
export default function MapScreen() {
  const [failed, setFailed] = useState(false);
  const tiles = useImage(require("../../assets/map/tiles.png"), () => setFailed(true));
  const figure = useImage(require("../../assets/sprites/player-sprites.png"), () => setFailed(true));
  // The revealed hexes, or null until the saved ones are read.
  const [revealed, setRevealed] = useState<ReadonlySet<string> | null>(null);
  const [walking, setWalking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const revealer = useRef<Revealer | null>(null);
  const glide = useRef<Glide>({ from: track[0], to: track[0], start: 0, ms: 1, direction: "s" });
  const mounted = useRef(true);

  // The hexes revealed before, saved on the phone.
  useEffect(() => {
    mounted.current = true;
    loadRevealed(fileStore).then((saved) => {
      if (!mounted.current) return;
      revealer.current = createRevealer(saved);
      setRevealed(new Set(saved));
    });
    return () => {
      mounted.current = false;
    };
  }, []);

  // Each frame: move the player on, reveal and save a hex the moment the adventurer enters it, and redraw only when
  // the adventurer has moved or turned to its next frame.
  useEffect(() => {
    let shown = "";
    let frame = requestAnimationFrame(function tick() {
      const time = Date.now();
      const { position, moving, frame: sprite } = poseAt(glide.current, time);
      const current = revealer.current;
      if (current && (moving || current.current === null) && current.visit(position)) {
        setRevealed(new Set(current.revealed));
        saveRevealed(fileStore, current.revealed).catch((error: unknown) => console.log("could not save the revealed hexes", error));
      }
      const seen = `${position.lat},${position.lng},${sprite.rect.x},${sprite.rect.y}`;
      if (seen !== shown) {
        shown = seen;
        setNow(time);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const zoom = Math.max(1, Math.round((viewport.width * PixelRatio.get()) / (COLUMNS * atlas.board.column))) / PixelRatio.get();
  const { position, frame } = poseAt(glide.current, now);
  const at = locate(board, position);
  const current = revealer.current?.current ?? null;
  // The board changes only when a hex is revealed, the player's hex changes or the player passes a row of hexes.
  const split = board.hexes.findIndex((hex) => hex.base > at.base);
  const layers = useMemo(() => {
    const base = split === -1 ? Infinity : board.hexes[split].base - 0.5;
    return drawBoard(board, atlas, { revealed: revealed ?? new Set(), current, player: { base } });
  }, [revealed, current, split]);
  const scale = PLAYER_SCALE && frame.pixelsPerMetre ? PLAYER_SCALE / frame.pixelsPerMetre : 1;
  const player = { rect: frame.rect, x: Math.round(at.x - frame.anchor[0] * scale), y: Math.round(at.y - frame.anchor[1] * scale), scale };

  // The camera follows the player, plus however far the board has been dragged, kept over the board.
  const clamp = (value: number, size: number) => Math.min(size, Math.max(0, value));
  const camera = { x: clamp(at.x + drag.x, board.size[0]), y: clamp(at.y + drag.y, board.size[1]) };
  const offset = {
    x: PixelRatio.roundToNearestPixel(viewport.width / 2 - camera.x * zoom),
    y: PixelRatio.roundToNearestPixel(viewport.height / 2 - camera.y * zoom),
  };

  const dragged = useRef(drag);
  dragged.current = drag;
  const pan = useMemo(() => {
    let start = { x: 0, y: 0 };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.hypot(dx, dy) > 4,
      onPanResponderGrant: () => {
        start = dragged.current;
      },
      onPanResponderMove: (_, { dx, dy }) => setDrag({ x: start.x - dx / zoom, y: start.y - dy / zoom }),
    });
  }, [zoom]);

  async function walk() {
    setWalking(true);
    setDrag({ x: 0, y: 0 });
    let previous: TrackPosition | null = null;
    try {
      for await (const next of simulateWalk(track, systemClock)) {
        if (!mounted.current) break;
        const time = Date.now();
        const from = previous ? positionAt(glide.current, time).position : next;
        const [a, b] = [locate(board, from), locate(board, next)];
        const ms = previous ? Math.max(1, next.offsetMs - previous.offsetMs) : 1;
        glide.current = { from, to: next, start: time, ms, direction: facing(b.x - a.x, b.y - a.y, glide.current.direction) };
        previous = next;
      }
    } finally {
      if (mounted.current) setWalking(false);
    }
  }

  function measure({ nativeEvent }: LayoutChangeEvent) {
    setViewport({ width: nativeEvent.layout.width, height: nativeEvent.layout.height });
  }

  const ready = tiles && figure && revealed && viewport.width > 0;
  return (
    <View style={styles.screen}>
      <View style={styles.map} onLayout={measure} {...pan.panHandlers}>
        {ready ? (
          <MapBoard style={styles.map} tiles={tiles} figure={figure} layers={layers} player={player} background={BACKGROUND} zoom={zoom} offset={offset} />
        ) : (
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {failed ? "The map could not be loaded." : "Loading the map…"}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        <Button title="Simulate walk" onPress={walk} disabled={!ready || walking} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BACKGROUND },
  map: { flex: 1 },
  status: { margin: 24, textAlign: "center" },
  actions: { padding: 16, paddingBottom: 32 },
});
