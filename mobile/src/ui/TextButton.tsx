import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { feel } from "../feel/device";
import { UiText } from "./Text";
import { Texture } from "./Texture";
import { color, radius, size, withAlpha } from "./theme";

type Props = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  /** On ink (a snackbar) the label is amber and the press wash is light. */
  onInk?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** The quiet secondary action beside a pill ("Not now", "Journal"), or a snackbar's action. 48 dp tall, hatched when pressed. */
export function TextButton({ label, onPress, disabled = false, onInk = false, accessibilityLabel, accessibilityHint }: Props) {
  return (
    <Pressable
      onPressIn={() => feel.press("key")}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.button, pressed && !disabled && onInk && styles.pressedOnInk]}
    >
      {({ pressed }) => (
        <>
          {pressed && !disabled && !onInk && <Texture name="hatch" radius={radius.pill} />}
          <UiText
            variant={onInk ? "controlSmall" : disabled ? "body" : "bodyStrong"}
            tone={disabled ? "pencil" : onInk ? "accent" : "ink"}
            numberOfLines={1}
          >
            {label}
          </UiText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.touchMin,
    minWidth: 64,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressedOnInk: { backgroundColor: withAlpha(color.paper, 0.14) },
});
