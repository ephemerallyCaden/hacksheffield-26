import React, { useMemo } from "react";
import { StyleSheet, View, type ColorValue, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { Figures, toneColor, UiText, type Tone } from "./Text";
import { space, type TypeStyle } from "./theme";
import { WAYPOINTS_LABEL, waypointsRuns } from "./waypoints";

type Props = {
  /** The text as it reads: "15 Waypoints", "You bought the hat. 12 Waypoints left." */
  children: string;
  variant?: TypeStyle;
  tone?: Tone;
  /** Over the variant's style, for each stretch of text. */
  textStyle?: StyleProp<TextStyle>;
  /** The star's size in dp, and its colour (the tone's by default). */
  iconSize?: number;
  iconColor?: ColorValue;
  /** Standing alone, it reads as written ("15 Waypoints"); inside a control or row, that reads the amount out. */
  accessible?: boolean;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
};

/** Text with each Waypoints amount drawn as the star and its number ("✦ 15", #440); a screen reader hears it as written. */
export function WaypointsText({ children, variant, tone = "ink", textStyle, iconSize = 18, iconColor, accessible = false, numberOfLines, style }: Props) {
  const runs = useMemo(() => waypointsRuns(children), [children]);
  const words = { variant, tone, style: textStyle, numberOfLines };
  return (
    <View
      style={[styles.line, style]}
      accessible={accessible}
      accessibilityRole={accessible ? "text" : undefined}
      accessibilityLabel={accessible ? children : undefined}
    >
      {runs.map((run, i) =>
        run.waypoints ? (
          <View key={i} style={styles.amount}>
            <Icon name="waypoints" size={iconSize} color={iconColor ?? toneColor[tone]} accessibilityLabel={WAYPOINTS_LABEL} />
            <Figures {...words}>{run.text}</Figures>
          </View>
        ) : (
          <UiText key={i} {...words}>
            {run.text}
          </UiText>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.xs },
  amount: { flexDirection: "row", alignItems: "center", gap: space.xs },
});
