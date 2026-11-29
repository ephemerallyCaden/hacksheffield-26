import { Canvas, Path, Skia, type SkPath } from "@shopify/react-native-skia";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import type { PublicArea } from "../../../contracts/public-profile";
import mapPalette from "../../../design/map/map-style.json";
import type { ScreenBox } from "../map/labels";
import { useBoxSize } from "../ui/Ink";
import { Figures, UiText } from "../ui/Text";
import { elevation, radius } from "../ui/theme";
import { areaMap, type CanvasPoint, type MapArea } from "./area-map";

const { ink, ramps } = mapPalette;

const HEIGHT = 240;
/** A district's name label: a box this wide, centred over or under its hex, wrapping to two lines. */
const NAME_WIDTH = 136;
const NAME_HEIGHT = 40;
/** A find count's box, centred on its hex. */
const COUNT = 24;
/** Room between a label and the canvas edge. */
const EDGE = 4;
/** An area with the player's most finds is washed this strongly; one with a single find, the least. */
const WASH = { least: 0.35, most: 0.9 };

const overlaps = (a: ScreenBox, b: ScreenBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function pathOf(rings: CanvasPoint[][]): SkPath {
  const builder = Skia.PathBuilder.Make();
  for (const ring of rings) builder.addPoly(ring, true);
  return builder.build();
}

/**
 * Each named area's label box, over its hex or, where that would cover another label, under it; kept on the canvas. A
 * name with no room either way goes unlabelled (the map's accessibility label still names it).
 */
function nameBoxes(areas: readonly MapArea[], width: number): { area: MapArea; box: ScreenBox }[] {
  const placed: { area: MapArea; box: ScreenBox }[] = [];
  for (const area of areas) {
    if (!area.name) continue;
    const ys = area.outline.map((point) => point.y);
    const left = Math.min(Math.max(EDGE, area.centre.x - NAME_WIDTH / 2), width - NAME_WIDTH - EDGE);
    const over = Math.max(EDGE, Math.min(...ys) - NAME_HEIGHT);
    const under = Math.min(HEIGHT - NAME_HEIGHT - EDGE, Math.max(...ys));
    const boxAt = (top: number): ScreenBox => ({ left, top, right: left + NAME_WIDTH, bottom: top + NAME_HEIGHT });
    const box = [boxAt(over), boxAt(under)].find((candidate) => !placed.some((other) => overlaps(candidate, other.box)));
    if (box) placed.push({ area, box });
  }
  return placed;
}

type Props = {
  /** The player's res-7 areas, straight from their `PublicProfile` (P1). */
  areas: readonly PublicArea[];
  /** What the map shows, for accessibility. */
  label: string;
};

/**
 * A small map of the res-7 areas a player has met Locals in: each a hex outline washed by how many finds it holds,
 * with that count, over a faint outline of Sheffield, centred on the city centre. The named districts are labelled.
 */
export function ExploredMap({ areas, label }: Props) {
  const [box, onLayout] = useBoxSize();
  const width = box?.width ?? 0;
  const drawn = useMemo(() => {
    if (width === 0) return null;
    const map = areaMap(areas, { width, height: HEIGHT });
    const most = Math.max(1, ...map.areas.map((area) => area.finds));
    return {
      city: pathOf(map.city),
      areas: map.areas.map((area) => ({
        ...area,
        path: pathOf([area.outline]),
        wash: most === 1 ? WASH.most : WASH.least + ((WASH.most - WASH.least) * (area.finds - 1)) / (most - 1),
      })),
      names: nameBoxes(map.areas, width),
    };
  }, [areas, width]);

  return (
    <View style={styles.frame} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label}>
      {drawn && (
        <>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path path={drawn.city} color={ramps.fog.base} opacity={0.6} />
            <Path path={drawn.city} color={ink} opacity={0.3} style="stroke" strokeWidth={1.5} strokeJoin="round" />
            {drawn.areas.map(({ h3, path, wash }) => (
              <React.Fragment key={h3}>
                <Path path={path} color={ramps.highlight.base} opacity={wash} />
                <Path path={path} color={ink} style="stroke" strokeWidth={2} strokeJoin="round" />
              </React.Fragment>
            ))}
          </Canvas>
          {drawn.areas.map(({ h3, finds, centre }) => (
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
    height: HEIGHT,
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
