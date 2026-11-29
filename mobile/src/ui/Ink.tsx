import { Canvas, Group, Path, Skia } from "@shopify/react-native-skia";
import React, { memo, useCallback, useMemo, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { elevation } from "./theme";
import { inkRule, seedFor, type InkPath } from "./wobble";

/** Room round a box for a stroke that wavers or sits outside it. */
const INK_PAD = 4;
const PADDED = [{ translateX: INK_PAD }, { translateY: INK_PAD }];

type Props = {
  /** The box the paths were drawn for; their coordinates are relative to its top-left corner. */
  width: number;
  height: number;
  /** Pre-drawn paths (`wobble.ts`). Pass a stable array: the canvas records them once and stays still. */
  paths: InkPath[];
};

/**
 * Pre-drawn ink on a Skia canvas laid over its box, `INK_PAD` dp bigger all round. Its paths are parsed once and the
 * canvas only redraws when its box or paths change. It takes no touches and is hidden from accessibility.
 */
export const Ink = memo(function Ink({ width, height, paths }: Props) {
  const parsed = useMemo(() => paths.map((path) => ({ ...path, path: Skia.Path.MakeFromSVGString(path.d) })), [paths]);
  const style = useMemo(
    () => ({ position: "absolute" as const, left: -INK_PAD, top: -INK_PAD, width: width + 2 * INK_PAD, height: height + 2 * INK_PAD }),
    [height, width],
  );
  return (
    <Canvas pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Group transform={PADDED}>
        {parsed.map(({ path, color, strokeWidth, end = 1, opacity = 1 }, i) =>
          path ? (
            <Path
              key={i}
              path={path}
              color={color}
              opacity={opacity}
              end={end}
              style={strokeWidth === undefined ? "fill" : "stroke"}
              strokeWidth={strokeWidth}
              strokeJoin="round"
              strokeCap="round"
            />
          ) : null,
        )}
      </Group>
    </Canvas>
  );
});

/** A box's measured size, for ink drawn to fit it; `undefined` until the first layout. */
export function useBoxSize(): [{ width: number; height: number } | undefined, (event: LayoutChangeEvent) => void] {
  const [box, setBox] = useState<{ width: number; height: number }>();
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);
  return [box, onLayout];
}

/** Rules are drawn at the print outline's 1.5 dp (DESIGN.md → Shapes). */
const RULE = elevation.print.outline;

type RuleProps = {
  color: string;
  opacity?: number;
  /** How far in from each side of the parent it starts and stops. */
  inset?: number;
  /** Its length, when the parent's width is known; otherwise it is measured. */
  width?: number;
  /** Names the rule, so each one wavers its own way. */
  seed: string;
};

/** A hand-inked rule along the inside of its parent's bottom edge: under a ruled row, or a journal tile's baseline. */
export function Rule({ color, opacity, inset = 0, width, seed }: RuleProps) {
  const [box, onLayout] = useBoxSize();
  const length = width ?? box?.width;
  const paths = useMemo(
    () => (length === undefined ? undefined : [{ d: inkRule(length, -RULE / 2, { seed: seedFor(seed) }), color, opacity, strokeWidth: RULE }]),
    [color, length, opacity, seed],
  );
  return (
    <View
      pointerEvents="none"
      onLayout={width === undefined ? onLayout : undefined}
      style={{ position: "absolute", left: inset, right: inset, bottom: 0, height: 0 }}
    >
      {length !== undefined && paths && <Ink width={length} height={0} paths={paths} />}
    </View>
  );
}
