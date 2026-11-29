import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { feel } from "../feel/device";
import { Icon, type IconName } from "./Icon";
import { Ink } from "./Ink";
import { inkRing, seedFor } from "./wobble";
import { UiText } from "./Text";
import { Texture } from "./Texture";
import { color, line, size } from "./theme";

type Props = {
  icon: IconName;
  /** The label under the ring. Without one the key is bare (close, back, the AR journal key): a 48 dp ring that needs `accessibilityLabel`. */
  label?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Over a camera feed or the map: the ring gets a light paper scrim. */
  float?: boolean;
  disabled?: boolean;
  /** A state shown as a key, not a control (the map's off-grid mark): no press, and read out as an image. */
  status?: boolean;
};

/**
 * A round 56 dp icon key with its hand-inked ring and its label under it; the whole column is the touch target. As a
 * `status`, it's the same mark with no press.
 */
export function Key(props: Props) {
  const { icon, label, onPress, accessibilityLabel, accessibilityHint, float = false, disabled = false, status = false } = props;
  const bare = label === undefined;
  const ring = bare ? size.touchMin : size.key;
  const ink = useMemo(() => [inkRing(ring, line.bold, color.ink, { seed: seedFor(icon) })], [icon, ring]);
  const face = (pressed: boolean) => (
    <>
      <View
        style={[
          styles.ring,
          bare && styles.bareRing,
          float && styles.float,
          disabled && styles.disabled,
          pressed && !disabled && styles.pressed,
        ]}
      >
        {pressed && !disabled && <Texture name="hatch" radius={ring / 2} />}
        {!disabled && <Ink width={ring} height={ring} paths={ink} />}
        <Icon name={icon} opacity={disabled ? 0.45 : 1} />
      </View>
      {label && (
        <UiText variant="label" tone={disabled ? "pencil" : "ink"} numberOfLines={1}>
          {label}
        </UiText>
      )}
    </>
  );
  if (status) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        style={[styles.key, bare && styles.bareKey]}
      >
        {face(false)}
      </View>
    );
  }
  return (
    <Pressable
      onPressIn={() => feel.press("key")}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      hitSlop={bare ? 4 : 0}
      style={[styles.key, bare && styles.bareKey]}
    >
      {({ pressed }) => face(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  key: { minWidth: 72, minHeight: size.touchMin, paddingVertical: 4, alignItems: "center", gap: 6 },
  bareKey: { minWidth: size.touchMin, paddingVertical: 0 },
  ring: { width: size.key, height: size.key, borderRadius: size.key / 2, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  bareRing: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2 },
  float: { backgroundColor: color.scrimLight },
  disabled: { borderWidth: line.bold, borderStyle: "dashed", borderColor: color.inkSoft },
  pressed: { transform: [{ scale: 0.94 }] },
});
