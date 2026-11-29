import React from "react";
import { Animated, StyleSheet, View, type ColorValue } from "react-native";
import { UiText } from "./Text";
import { color, space } from "./theme";
import { easeOut, useLoop, useMotion } from "./useMotion";

const SWEEP_MS = 1600;
const BAR = 0.36;
/** The kit's `.progress` track (ui.css): a mid tone that reads on paper and on ink. */
const TRACK = "rgba(128, 118, 104, 0.35)";

/** An indeterminate 2 dp line. Always beside words saying what's happening; with reduce motion it holds still. */
export function Progress({ width = 120, tint = color.ink }: { width?: number; tint?: ColorValue }) {
  const { loops } = useMotion();
  const sweep = useLoop(SWEEP_MS, true, easeOut);
  const translateX = loops ? sweep.interpolate({ inputRange: [0, 1], outputRange: [-BAR * width, width] }) : 0;
  return (
    <View style={[styles.track, { width }]} accessible={false}>
      <Animated.View style={[styles.bar, { width: BAR * width, backgroundColor: tint, transform: [{ translateX }] }]} />
    </View>
  );
}

/** The loading state: what's happening, in words, over the progress line. Centred in its space. */
export function Loading({ label }: { label: string }) {
  return (
    <View
      style={styles.loading}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
    >
      <UiText variant="body" style={styles.label}>
        {label}
      </UiText>
      <Progress />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 2, overflow: "hidden", borderRadius: 1, backgroundColor: TRACK },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  label: { textAlign: "center" },
});
