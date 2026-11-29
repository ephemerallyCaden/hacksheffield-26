import React from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Progress } from "./Loading";
import { UiText } from "./Text";
import { TextButton } from "./TextButton";
import { color, shadow, space } from "./theme";
import { useEnter } from "./useMotion";

const SETTLE = 16;

type Props = {
  title: string;
  detail?: string;
  /** At most one action, in amber ("Try again"). */
  action?: { label: string; onPress: () => void };
  /** A progress line under the copy while something retries. */
  working?: boolean;
};

/** Transient news on ink, with at most one action. It settles in from above and is announced politely. */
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
        <UiText variant="controlSmall" tone="onInk">
          {title}
        </UiText>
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
    boxShadow: shadow.print,
  },
  copy: { flex: 1 },
  progress: { marginTop: space.sm },
});
