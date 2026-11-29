import React from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Sparkle } from "./Sparkle";
import { toneColor, UiText, type Tone } from "./Text";
import { color, line, radius, size } from "./theme";

export type PillVariant = "primary" | "secondary" | "paper";

type Props = {
  label: string;
  onPress?: () => void;
  /** `primary` is the one thing to do on a screen (ink); `secondary` is its outlined sibling; `paper` sits on ink or a feed. */
  variant?: PillVariant;
  /** Disabled reads as "not yet": a dashed outline and a soft label, still in place so the thumb doesn't move. */
  disabled?: boolean;
  large?: boolean;
  wide?: boolean;
  /** A trailing icon, such as `next`. */
  icon?: IconName;
  /** The amber "!" before the label: Interact's mark. */
  bang?: boolean;
  /** A twinkling sparkle after the label: this wakes now. */
  sparkle?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

const LABEL_TONE: Record<PillVariant, Tone> = { primary: "onInk", secondary: "ink", paper: "ink" };

/** The pill button: 56 dp tall (64 large), never under 48. Pressed, it shrinks a little. */
export function Pill({ label, onPress, variant = "primary", disabled = false, large, wide, icon, bang, sparkle, ...a11y }: Props) {
  const tone: Tone = disabled ? "soft" : LABEL_TONE[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y.accessibilityLabel ?? label}
      accessibilityHint={a11y.accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.pill,
        large && styles.large,
        wide && styles.wide,
        disabled ? styles.disabled : FACES[variant],
        pressed && !disabled && (variant === "primary" ? styles.pressed : [styles.pressed, styles.pressedLight]),
        a11y.style,
      ]}
    >
      {bang && !disabled && (
        <View style={styles.bang}>
          <UiText variant="title" tone="onAccent" style={styles.bangText}>!</UiText>
        </View>
      )}
      <UiText variant={disabled ? "bodyStrong" : "title"} tone={tone} style={[styles.label, large && styles.labelLarge]} numberOfLines={1}>
        {label}
      </UiText>
      {icon && <Icon name={icon} color={toneColor[tone]} />}
      {sparkle && !disabled && <Sparkle color={variant === "primary" ? color.onInk : color.ink} twinkle />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: size.pill,
    minWidth: 156,
    paddingHorizontal: 28,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  large: { minHeight: size.pillLarge, paddingHorizontal: 32 },
  wide: { alignSelf: "stretch" },
  disabled: { backgroundColor: color.scrimLight, borderWidth: line.bold, borderStyle: "dashed", borderColor: color.inkSoft },
  pressed: { transform: [{ scale: 0.97 }] },
  pressedLight: { backgroundColor: color.paperDim },
  label: { fontSize: 17, lineHeight: 22 },
  labelLarge: { fontSize: 19, lineHeight: 24 },
  bang: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.accent, alignItems: "center", justifyContent: "center" },
  bangText: { fontSize: 18, lineHeight: 22 },
});

const FACES = StyleSheet.create({
  primary: { backgroundColor: color.ink },
  secondary: { borderWidth: line.bold, borderColor: color.ink },
  paper: { backgroundColor: color.paperBright },
});
