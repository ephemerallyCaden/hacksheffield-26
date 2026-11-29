import React from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Progress } from "./Loading";
import { UiText } from "./Text";
import { TextButton } from "./TextButton";
import { color, space } from "./theme";
import { useEnter } from "./useMotion";
import { WaypointsText } from "./WaypointsText";

const SETTLE = 16;

type Props = {
  title: string;
  detail?: string;
  /** At most one action, in amber ("Try again"). */
  action?: { label: string; onPress: () => void };
  /** A progress line under the copy while something retries. */
  working?: boolean;
};

/**
 * Transient news on ink, with at most one action and no shadow. It settles in from above and is announced politely. A
 * Waypoints amount in its title shows as the star and the number ("12 Waypoints left" → ✦ 12 left).
 */
export function Snackbar({ title, detail, action, working = false }: Props) {
  const enter = useEnter("base");
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [-SETTLE, 0] });
  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] });
  return (
    <Animated.View
      style={[styles.snack, { opacity: enter, transform: [{ translateY }, { scale }] }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.copy} accessible accessibilityLabel={detail ? `${title}. ${detail}` : title}>
        <WaypointsText variant="controlSmall" tone="onInk">
          {title}
        </WaypointsText>
        {detail && (
          <UiText variant="caption" tone="onInk">
            {detail}
          </UiText>
        )}
        {working && (
          <View style={styles.progress}>
            <Progress tint={color.onInk} />
          </View>
        )}
      </View>
      {action && <TextButton label={action.label} onPress={action.onPress} onInk />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  snack: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingVertical: 10,
    paddingLeft: 18,
    paddingRight: space.sm,
    borderRadius: 16,
    backgroundColor: color.ink,
  },
  copy: { flex: 1 },
  progress: { marginTop: space.sm },
});
