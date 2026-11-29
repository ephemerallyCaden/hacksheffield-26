import React from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { feel } from "../feel/device";
import { Icon, type IconName } from "./Icon";
import { Ink } from "./Ink";
import { inkDisc, inkRing } from "./wobble";
import { Sparkle } from "./Sparkle";
import { UiText } from "./Text";
import { color, line, size } from "./theme";
import { useLoop } from "./useMotion";

const SPIN_MS = 1200;
const RING = line.focus;
/** The busy ring sits 7 dp outside the disc and the wake ring 8 dp (ui.css `.disc.is-busy`, `.disc.is-awake`). */
const BUSY_GAP = 7;
const AWAKE_GAP = 8;

const busySize = size.disc + 2 * BUSY_GAP;
const awakeSize = size.disc + 2 * AWAKE_GAP;

type Props = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** A hidden second action on a long press, such as the map's debug panel. */
  onLongPress?: () => void;
  accessibilityHint?: string;
  /** Working ("Walking"): an ink arc runs round the disc and it takes no presses. */
  busy?: boolean;
  /** The thing to press next ("Open AR"): an amber ring and three twinkling sparkles. */
  awake?: boolean;
};

/** The round 88 dp primary on the map (Walk, Open AR): hand-inked, with its icon and label inside. */
export function Disc({ icon, label, onPress, onLongPress, accessibilityHint, busy = false, awake = false }: Props) {
  const spin = useLoop(SPIN_MS, busy);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <View style={styles.slot}>
      {awake && (
        <>
          <View style={styles.awake} pointerEvents="none" collapsable={false}>
            <Ink width={awakeSize} height={awakeSize} paths={INK.awake} />
          </View>
          <Sparkle size={14} twinkle style={styles.sparkleA} />
          <Sparkle size={12} twinkle style={styles.sparkleB} />
          <Sparkle size={14} twinkle style={styles.sparkleC} />
        </>
      )}
      {busy && (
        <Animated.View style={[styles.busy, { transform: [{ rotate }] }]} pointerEvents="none">
          <Ink width={busySize} height={busySize} paths={INK.busy} />
        </Animated.View>
      )}
      <Pressable
        onPressIn={() => feel.press("disc")}
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ busy, disabled: busy }}
        style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
      >
        <Ink width={size.disc} height={size.disc} paths={INK.disc} />
        <Icon name={icon} size={28} color={color.onInk} />
        <UiText variant="controlSmall" tone="onInk" numberOfLines={1}>
          {label}
        </UiText>
      </Pressable>
    </View>
  );
}

/** The disc's ink, worked out once: its fill, the busy ring (a paper-dim track under a quarter of ink) and the wake ring. */
const INK = {
  disc: [inkDisc(size.disc, color.ink, { seed: 9 })],
  busy: [inkRing(busySize, RING, color.paperDim, { seed: 21 }), inkRing(busySize, RING, color.ink, { seed: 21, end: 0.25 })],
  awake: [inkRing(awakeSize, RING, color.accent, { seed: 33 })],
};

const styles = StyleSheet.create({
  slot: { width: size.disc, height: size.disc, alignItems: "center", justifyContent: "center" },
  disc: { width: size.disc, height: size.disc, alignItems: "center", justifyContent: "center", gap: 2 },
  pressed: { transform: [{ scale: 0.95 }] },
  busy: { position: "absolute", width: busySize, height: busySize },
  awake: { position: "absolute", width: awakeSize, height: awakeSize },
  sparkleA: { position: "absolute", left: -18, top: 6 },
  sparkleB: { position: "absolute", right: -14, top: -6 },
  sparkleC: { position: "absolute", right: -20, bottom: 10 },
});
