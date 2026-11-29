import React from "react";
import { StyleSheet, View } from "react-native";
import { UiText } from "../ui/Text";
import { color, line, radius, space } from "../ui/theme";

type Props = {
  /** "Sheffield Local". */
  label: string;
  /** `LeaderboardRow.standing`: 0 is a Newcomer, in plain words; 1 is stamped in ink; 2 and up are stamped solid. */
  standing: number;
};

/** A player's local status, inked on like a passport stamp once they're a Sheffield Local. */
export function StatusStamp({ label, standing }: Props) {
  if (standing === 0) return <UiText variant="label">{label}</UiText>;
  const solid = standing >= 2;
  return (
    <View style={[styles.stamp, solid && styles.solid]} accessible accessibilityRole="text" accessibilityLabel={label}>
      <UiText variant="tag" tone={solid ? "onInk" : "ink"} numberOfLines={1} style={styles.words}>
        {label.toUpperCase()}
      </UiText>
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderWidth: line.bold,
    borderColor: color.ink,
    borderRadius: radius.print,
    transform: [{ rotate: "-3deg" }],
  },
  solid: { backgroundColor: color.ink },
  words: { letterSpacing: 1.2 },
});
