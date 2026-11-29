import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Camera,
  type CircleLayerSpecification,
  type FillLayerSpecification,
  type InitialViewState,
  GeoJSONSource,
  Layer,
  type LineLayerSpecification,
  Map,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import Storage from "expo-sqlite/kv-store";
import type { Feature, Point } from "geojson";
import { Button, ScrollView, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { DebugPanel } from "../DebugPanel";
import { boardCells, DEMO_BOUNDS, hexOverlay } from "../map/board";
import { createMapSession } from "../map/session";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

const { ink, ramps } = mapPalette;

/** No tiles and no glyphs: the map works offline and draws no labels. */
const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "paper", type: "background", paint: { "background-color": ramps.fog.light } }],
};

const BOARD = boardCells(DEMO_BOUNDS);

const CAMERA: InitialViewState = { bounds: DEMO_BOUNDS, padding: { top: 120, right: 16, bottom: 120, left: 16 } };

const HEX_FILL: FillLayerSpecification["paint"] = {
  "fill-color": ["case", ["get", "revealed"], ramps.grass.base, ramps.fog.base],
  "fill-antialias": false,
};

const HEX_BORDER: LineLayerSpecification["paint"] = { "line-color": ink, "line-width": 1, "line-dasharray": [3, 2] };

const PLAYER: CircleLayerSpecification["paint"] = {
  "circle-radius": 9,
  "circle-color": ramps.highlight.base,
  "circle-stroke-color": ink,
  "circle-stroke-width": 2,
};

/** Module scope, not component state: the shell unmounts the map when it opens AR, and the walk must survive that. */
const session = createMapSession({
  store: Storage,
  clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
  track: demoWalk,
});
void session.load();

/** The demo-area map: the res-9 hex board, the revealed hexes, the player, and "Simulate walk". */
export function MapScreen({ navigate }: Props) {
  const { player, revealed, stirring, walking } = useSyncExternalStore(session.subscribe, session.state);
  const [debug, setDebug] = useState(false);
  const hexes = useMemo(() => hexOverlay(BOARD, revealed), [revealed]);
  const playerPoint = useMemo<Feature<Point>>(
    () => ({ type: "Feature", geometry: { type: "Point", coordinates: [player.lng, player.lat] }, properties: {} }),
    [player],
  );

  function openAr() {
    session.answerStir();
    navigate({ type: "openAr" });
  }

  return (
    <View style={styles.screen}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLE}
        touchRotate={false}
        touchPitch={false}
        compass={false}
        logo={false}
        attribution={false}
      >
        <Camera initialViewState={CAMERA} maxBounds={DEMO_BOUNDS} />
        <GeoJSONSource id="hexes" data={hexes}>
          <Layer type="fill" id="hex-fill" paint={HEX_FILL} />
          <Layer type="line" id="hex-border" paint={HEX_BORDER} />
        </GeoJSONSource>
        <GeoJSONSource id="player" data={playerPoint}>
          <Layer type="circle" id="player-dot" paint={PLAYER} />
        </GeoJSONSource>
      </Map>

      {stirring !== null && (
        <View style={styles.stir}>
          <Text style={styles.stirText} accessibilityLiveRegion="polite">Something stirs here</Text>
          <Button title="Open AR" onPress={openAr} />
        </View>
      )}

      {debug && (
        <ScrollView style={styles.debug} contentContainerStyle={styles.debugContent}>
          <DebugPanel />
          <Button title="Open AR mode" onPress={() => navigate({ type: "openAr" })} />
          <Button title="Forget revealed hexes" onPress={() => void session.forgetRevealed()} disabled={walking} />
        </ScrollView>
      )}

      <View style={styles.actions}>
        <Button title="Simulate walk" onPress={() => void session.simulateWalk()} disabled={walking} />
        <Button title="Collection" onPress={() => navigate({ type: "openCollection" })} />
        <Button title={debug ? "Hide debug" : "Debug"} onPress={() => setDebug(!debug)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ramps.fog.light },
  stir: {
    position: "absolute",
    top: 56,
    left: 16,
    right: 16,
    gap: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: ink,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  stirText: { fontSize: 20, fontWeight: "bold", color: ink, textAlign: "center" },
  debug: {
    position: "absolute",
    top: 48,
    left: 8,
    right: 8,
    bottom: 96,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  debugContent: { gap: 12, padding: 8 },
  actions: { position: "absolute", left: 16, right: 16, bottom: 32, flexDirection: "row", justifyContent: "space-between" },
});
