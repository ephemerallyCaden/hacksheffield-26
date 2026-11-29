import { Canvas, Path, Skia, type SkPath } from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useState } from "react";
import { PanResponder, StyleSheet, useWindowDimensions, View } from "react-native";
import type { PublicArea } from "../../../contracts/public-profile";
import mapPalette from "../../../design/map/map-style.json";
import { useBoxSize } from "../ui/Ink";
import { Figures, UiText } from "../ui/Text";
import { elevation, radius } from "../ui/theme";
import {
  areaMap,
  clampCamera,
  NAME_HEIGHT,
  NAME_WIDTH,
  nameBoxes,
  onCanvas,
  panBy,
  ukCamera,
  widthOf,
  zoomAbout,
  type Camera,
  type CanvasPoint,
} from "./area-map";

const { ink, ramps } = mapPalette;

/** The map is at least this tall, or half the screen, whichever is more (#451). */
const LEAST_HEIGHT = 320;
/** A find count's box, centred on its hex. */
const COUNT = 24;
/** A hex shows its count once it's this wide (dp). */
const COUNTED_FROM = 26;
/** An area with the player's most finds is washed this strongly; one with a single find, the least. */
const WASH = { least: 0.35, most: 0.9 };

function pathOf(rings: CanvasPoint[][]): SkPath {
  const builder = Skia.PathBuilder.Make();
  for (const ring of rings) builder.addPoly(ring, true);
  return builder.build();
}

type Props = {
  /** The player's res-7 areas, straight from their `PublicProfile` (P1). */
  areas: readonly PublicArea[];
  /** What the map shows, for accessibility. */
  label: string;
};

/**
 * The map of the res-7 areas a player has met Locals in (#371, #451): each a hex washed by how many finds it holds,
 * over the coast of the UK, Ireland and Western Europe. It opens on the UK and Ireland; one finger drags it and two
 * pinch it, from a city's streets out to Western Europe. Close in, the hexes show their finds and their places' names.
 */
export function ExploredMap({ areas, label }: Props) {
  const [box, onLayout] = useBoxSize();
  const width = box?.width ?? 0;
  const height = Math.max(LEAST_HEIGHT, Math.round(useWindowDimensions().height * 0.5));
  const size = useMemo(() => ({ width, height }), [width, height]);
  const [moved, setMoved] = useState<Camera | null>(null);
  const camera = moved ?? (width > 0 ? ukCamera(size) : null);

  // One finger drags the map; two pinch it about their midpoint. Each move applies only what changed since the last.
  // The handlers keep their own note of the canvas and the areas (for the bounds), so they need no refs.
  const [gestures] = useState(() => {
    let canvas = { width: 0, height: 0 };
    let bounded: readonly PublicArea[] = [];
    let last = { dx: 0, dy: 0 };
    let spreadWas: number | null = null;
    const spread = (touches: readonly { locationX: number; locationY: number }[]) =>
      Math.hypot(touches[0]!.locationX - touches[1]!.locationX, touches[0]!.locationY - touches[1]!.locationY);
    const move = (next: (camera: Camera) => Camera) =>
      setMoved((was) => (canvas.width > 0 ? clampCamera(next(was ?? ukCamera(canvas)), canvas, bounded) : was));
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        last = { dx: 0, dy: 0 };
        spreadWas = null;
      },
      onPanResponderMove: ({ nativeEvent: { touches } }, { dx, dy }) => {
        if (touches.length >= 2) {
          const [a, b] = [touches[0]!, touches[1]!];
          const now = spread(touches);
          const was = spreadWas;
          spreadWas = now;
          if (was === null || was === 0) return;
          const at = { x: (a.locationX + b.locationX) / 2 - canvas.width / 2, y: (a.locationY + b.locationY) / 2 - canvas.height / 2 };
          move((c) => zoomAbout(c, now / was, at));
          return;
        }
        if (spreadWas !== null) return;
        const step = { dx: dx - last.dx, dy: dy - last.dy };
        last = { dx, dy };
        move((c) => panBy(c, step.dx, step.dy));
      },
    });
    return {
      handlers: responder.panHandlers,
      note: (size: { width: number; height: number }, areas: readonly PublicArea[]) => {
        canvas = size;
        bounded = areas;
      },
    };
  });
  useEffect(() => gestures.note(size, areas), [areas, gestures, size]);

  const drawn = useMemo(() => {
    if (!camera || width === 0) return null;
    const map = areaMap(areas, size, camera);
    const most = Math.max(1, ...map.areas.map((area) => area.finds));
    return {
      coast: pathOf(map.coast),
      areas: map.areas.map((area) => ({
        ...area,
        path: pathOf([area.outline]),
        counted: widthOf(area.outline) >= COUNTED_FROM && onCanvas(area.centre, width, height),
        wash: most === 1 ? WASH.most : WASH.least + ((WASH.most - WASH.least) * (area.finds - 1)) / (most - 1),
      })),
      names: nameBoxes(map.areas, width, height),
    };
  }, [areas, camera, height, size, width]);

  return (
    <View
      style={[styles.frame, { height }]}
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityHint="Drag to move the map; pinch to zoom"
      {...gestures.handlers}
    >
      {drawn && (
        <>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path path={drawn.coast} color={ramps.render.light} />
            <Path path={drawn.coast} color={ink} opacity={0.45} style="stroke" strokeWidth={1.2} strokeJoin="round" />
            {drawn.areas.map(({ h3, path, wash }) => (
              <React.Fragment key={h3}>
                <Path path={path} color={ramps.highlight.base} opacity={wash} />
                <Path path={path} color={ink} style="stroke" strokeWidth={1.5} strokeJoin="round" />
              </React.Fragment>
            ))}
          </Canvas>
          {drawn.areas
            .filter(({ counted }) => counted)
            .map(({ h3, finds, centre }) => (
              <View key={h3} pointerEvents="none" style={[styles.count, { left: centre.x - COUNT / 2, top: centre.y - COUNT / 2 }]}>
                <Figures variant="figureSmall" style={styles.countText}>{`${finds}`}</Figures>
              </View>
            ))}
          {drawn.names.map(({ area, box: name }) => (
            <View key={area.h3} pointerEvents="none" style={[styles.name, { left: name.left, top: name.top }]}>
              <View style={styles.nameBox}>
                <UiText variant="tag" numberOfLines={2} style={styles.nameText}>
                  {area.name}
                </UiText>
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
    borderWidth: elevation.print.outline,
    borderColor: ink,
    borderRadius: radius.print,
    backgroundColor: ramps.fog.light,
  },
  count: { position: "absolute", width: COUNT, height: COUNT, alignItems: "center", justifyContent: "center" },
  countText: { color: ink, textAlign: "center" },
  name: { position: "absolute", width: NAME_WIDTH, height: NAME_HEIGHT, alignItems: "center", justifyContent: "center" },
  nameBox: { paddingHorizontal: 6, paddingVertical: 2, borderWidth: 2, borderColor: ink, borderRadius: 6, backgroundColor: ramps.render.light },
  nameText: { color: ink, textAlign: "center" },
});
