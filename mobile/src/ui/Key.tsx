import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { UiText } from "./Text";
import { color, line, size } from "./theme";

type Props = {
  icon: IconName;
  /** The label under the ring; a bare key (close, back, the AR journal key) has none and needs `accessibilityLabel`. */
  label?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** 48 dp ring with no label. */
  bare?: boolean;
  /** Over a camera feed or the map: the ring gets a light paper scrim. */
  float?: boolean;
  disabled?: boolean;
};

/** A round 56 dp icon key with its label under it; the whole column is the touch target. */
export function Key({ icon, label, onPress, accessibilityLabel, accessibilityHint, bare = false, float = false, disabled = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      hitSlop={bare ? 4 : 0}
      style={[styles.key, bare && styles.bareKey]}
    >
      {({ pressed }) => (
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
            <Icon name={icon} opacity={disabled ? 0.45 : 1} />
          </View>
          {label && !bare && (
            <UiText variant="label" tone={disabled ? "soft" : "ink"} numberOfLines={1}>
              {label}
            </UiText>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  key: { minWidth: 72, minHeight: size.touchMin, paddingVertical: 4, alignItems: "center", gap: 6 },
  bareKey: { minWidth: size.touchMin, paddingVertical: 0 },
  ring: {
    width: size.key,
    height: size.key,
    borderRadius: size.key / 2,
    borderWidth: line.bold,
    borderColor: color.ink,
    backgroundColor: color.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  bareRing: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2 },
  float: { backgroundColor: color.scrimLight },
  disabled: { borderStyle: "dashed", borderColor: color.inkSoft },
  pressed: { backgroundColor: color.paperDim, transform: [{ scale: 0.94 }] },
});
