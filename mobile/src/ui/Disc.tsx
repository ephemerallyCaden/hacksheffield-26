import React from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Sparkle } from "./Sparkle";
import { UiText } from "./Text";
import { color, size } from "./theme";
import { useLoop } from "./useMotion";

const SPIN_MS = 1200;
const RING = 3;
const BUSY_INSET = 7;
const AWAKE_GAP = 5;

type Props = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Working ("Walking"): a ring spins round the disc and it takes no presses. */
  busy?: boolean;
  /** The thing to press next ("Open AR"): an amber ring and three twinkling sparkles. */
  awake?: boolean;
};

/** The round 88 dp primary on the map (Walk, Open AR): ink, with its icon and label inside. */
export function Disc({ icon, label, onPress, accessibilityLabel, accessibilityHint, busy = false, awake = false }: Props) {
  const spin = useLoop(SPIN_MS, busy);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <View style={styles.slot}>
      {awake && (
        <>
          <View style={styles.awakeRing} pointerEvents="none" />
          <Sparkle size={14} twinkle style={styles.sparkleA} />
          <Sparkle size={12} twinkle style={styles.sparkleB} />
          <Sparkle size={14} twinkle style={styles.sparkleC} />
        </>
      )}
      {busy && <Animated.View style={[styles.busyRing, { transform: [{ rotate }] }]} pointerEvents="none" />}
      <Pressable
        onPress={onPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ busy, disabled: busy }}
        style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
      >
        <Icon name={icon} size={28} color={color.onInk} />
        <UiText variant="title" tone="onInk" style={styles.label} numberOfLines={1}>
          {label}
        </UiText>
      </Pressable>
    </View>
  );
}

const busySize = size.disc + 2 * BUSY_INSET;
const awakeSize = size.disc + 2 * (AWAKE_GAP + RING);

const styles = StyleSheet.create({
  slot: { width: size.disc, height: size.disc, alignItems: "center", justifyContent: "center" },
  disc: {
    width: size.disc,
    height: size.disc,
    borderRadius: size.disc / 2,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  pressed: { transform: [{ scale: 0.95 }] },
  label: { fontSize: 16, lineHeight: 20 },
  busyRing: {
    position: "absolute",
    width: busySize,
    height: busySize,
    borderRadius: busySize / 2,
    borderWidth: RING,
    borderColor: color.paperDim,
    borderTopColor: color.ink,
  },
  awakeRing: {
    position: "absolute",
    width: awakeSize,
    height: awakeSize,
    borderRadius: awakeSize / 2,
    borderWidth: RING,
    borderColor: color.accent,
  },
  sparkleA: { position: "absolute", left: -18, top: 6 },
  sparkleB: { position: "absolute", right: -14, top: -6 },
  sparkleC: { position: "absolute", right: -20, bottom: 10 },
});
