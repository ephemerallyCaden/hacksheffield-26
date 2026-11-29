import React, { useMemo } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { feel } from "../feel/device";
import { Icon, type IconName } from "./Icon";
import { Ink, useBoxSize } from "./Ink";
import { inkPill, seedFor, type InkPath } from "./wobble";
import { Sparkle } from "./Sparkle";
import { toneColor, UiText, type Tone } from "./Text";
import { Texture } from "./Texture";
import { color, line, radius, size } from "./theme";
import { WaypointsText } from "./WaypointsText";

type PillVariant = "primary" | "secondary" | "paper";

type Props = {
  label: string;
  onPress?: () => void;
  /** `primary` is the one thing to do on a screen (ink); `secondary` is its outlined sibling; `paper` sits on ink or a feed. */
  variant?: PillVariant;
  /** Disabled reads as "not yet": a dashed pencil outline and pencil words, still in place so the thumb doesn't move. */
  disabled?: boolean;
  large?: boolean;
  wide?: boolean;
  /** A trailing icon, such as `next`. */
  icon?: IconName;
  /** A price after the label, in Waypoints: "15 Waypoints" shows as the star and the number ("Buy ✦ 15"). */
  price?: string;
  /** The amber "!" before the label: Interact's mark. */
  bang?: boolean;
  /** A twinkling sparkle after the label: this wakes now. */
  sparkle?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

const LABEL_TONE: Record<PillVariant, Tone> = { primary: "onInk", secondary: "ink", paper: "ink" };

/** The hand-inked pill: a filled face for `primary` and `paper`, a 2 dp outline for `secondary`. */
function pillInk(variant: PillVariant, label: string, width: number, height: number): InkPath[] {
  const look = variant === "secondary" ? { outline: line.bold } : { fill: variant === "primary" ? color.ink : color.paperBright };
  return [inkPill(width, height, look, { seed: seedFor(label) })];
}

/** The pill button: 56 dp tall (64 large), never under 48. Pressed, it shrinks a little; the outlined one hatches. */
export function Pill({ label, onPress, variant = "primary", disabled = false, large, wide, icon, price, bang, sparkle, ...a11y }: Props) {
  const tone: Tone = disabled ? "pencil" : LABEL_TONE[variant];
  const labelVariant = disabled ? "bodyStrong" : large ? "controlLarge" : "control";
  const [box, onLayout] = useBoxSize();
  const ink = useMemo(() => (box && !disabled ? pillInk(variant, label, box.width, box.height) : undefined), [box, disabled, label, variant]);
  return (
    <Pressable
      onPressIn={() => feel.press("pill")}
      onPress={onPress}
      onLayout={onLayout}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y.accessibilityLabel ?? label}
      accessibilityHint={a11y.accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.pill,
        large && styles.large,
        wide && styles.wide,
        disabled ? styles.disabled : !ink && UNINKED[variant],
        pressed && !disabled && styles.pressed,
        a11y.style,
      ]}
    >
      {({ pressed }) => (
        <>
          {pressed && variant === "secondary" && !disabled && <Texture name="hatch" radius={radius.pill} />}
          {box && ink && <Ink width={box.width} height={box.height} paths={ink} />}
          {bang && !disabled && (
            <View style={styles.bang}>
              <UiText variant="controlLarge" tone="onAccent">
                !
              </UiText>
            </View>
          )}
          <UiText variant={labelVariant} tone={tone} numberOfLines={1}>
            {label}
          </UiText>
          {price && (
            <WaypointsText variant={labelVariant} tone={tone} numberOfLines={1}>
              {price}
            </WaypointsText>
          )}
          {icon && <Icon name={icon} color={toneColor[tone]} />}
          {sparkle && !disabled && <Sparkle color={variant === "primary" ? color.onInk : color.ink} twinkle />}
        </>
      )}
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
  bang: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.accent, alignItems: "center", justifyContent: "center" },
});

/** Each face drawn plainly for the one frame before the pill is measured and its ink drawn. */
const UNINKED = StyleSheet.create({
  primary: { backgroundColor: color.ink },
  secondary: { borderWidth: line.bold, borderColor: color.ink },
  paper: { backgroundColor: color.paperBright },
});
