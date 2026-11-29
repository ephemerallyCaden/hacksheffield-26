import React from "react";
import { Animated, Easing, type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { color as palette } from "./theme";
import { useLoop } from "./useMotion";

const TWINKLE_MS = 1600;
const easeInOut = Easing.inOut(Easing.ease);

type Props = { size?: number; color?: ColorValue; twinkle?: boolean; style?: StyleProp<ViewStyle> };

/** The four-point star: it marks what is new or what wakes, never decoration at rest. Twinkles unless motion is reduced. */
export function Sparkle({ size = 14, color = palette.accent, twinkle = false, style }: Props) {
  const t = useLoop(TWINKLE_MS, twinkle, easeInOut);
  const scale = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.6, 1] });
  const opacity = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.5, 1] });
  return (
    <Animated.View style={[{ transform: [{ scale }], opacity }, style]} pointerEvents="none">
      <Icon name="sparkle" size={size} color={color} />
    </Animated.View>
  );
}
